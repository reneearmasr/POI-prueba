import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec(`
 create schema poi_prueba;
 create table poi_prueba.usuario(usuario text primary key, activo bool, rol text, cc text);
 create table poi_prueba.rol_poi_config(unica bool);
 insert into poi_prueba.rol_poi_config values(true);
 create table poi_prueba.periodo(anio_ini integer, estado text);
 create table poi_prueba.ao(periodo int, id_ao text, centro_costo text);
 create table poi_prueba.pm2_tarea(periodo int,id_ao text,centro_costo text,id_tarea text,codigo text,estado text);
 create table poi_prueba.plan_gestion(periodo int,numero text);
 create table poi_prueba.plan_gestion_vinculo(periodo int,numero text,id_ao text,codigo text);
 create table poi_prueba.pei_indicador(codigo text, orden int,nombre text);
 CREATE FUNCTION poi_prueba.roles_habilitados() RETURNS bool LANGUAGE sql AS $$select true$$;
 CREATE FUNCTION poi_prueba.roles_perfil(identidad text) RETURNS jsonb LANGUAGE sql AS $$
 select jsonb_build_object('rol_poi',rol,'centros_poi',jsonb_build_array(cc)) from poi_prueba.usuario where usuario=identidad and activo $$;
 CREATE FUNCTION poi_prueba.roles_centro(perfil jsonb, solicitado text) RETURNS text LANGUAGE sql AS $$
 select solicitado where perfil->'centros_poi' ? solicitado $$;
 CREATE FUNCTION poi_prueba.falla(m text) RETURNS void LANGUAGE plpgsql AS $$ begin raise exception '%',m; end $$;
 insert into poi_prueba.usuario values ('unidad',true,'UNIDAD','A'),('sector',true,'SEC_UPO','A'),
 ('jefe',true,'JEFE_UPO','A'),('otro',true,'UNIDAD','B'),('responsable',true,'UNIDAD','A'),
 ('jefatura_uo',true,'JEFE_UO','A'),('admin',true,'ADMIN','A');
 insert into poi_prueba.periodo values (2027,'ACTIVO');
 insert into poi_prueba.ao values (2027,'AO1','A'),(2027,'AO2','B');
 insert into poi_prueba.pm2_tarea values (2027,'AO1','A','A1','1.1','ACTIVA'),(2027,'AO1','A','R1','1','ACTIVA'),
 (2027,'AO2','B','B1','1.1','ACTIVA'),(2027,'AO1','A','A2','1.2','ACTIVA');
 insert into poi_prueba.plan_gestion values (2027,'1.2'),(2027,'1.3');
 insert into poi_prueba.plan_gestion_vinculo values (2027,'1.2','AO1','1.1'),(2027,'1.3','AO1','1.1');
 insert into poi_prueba.pei_indicador values('AEI.01.01',2,'Ficticio');
`);
await db.exec(await readFile(new URL('../supabase/funciones/contribucion_api.sql',import.meta.url),'utf8'));
await db.exec(`insert into poi_prueba.contribucion_pei_vinculo values (2027,'A1','AEI.01.01',2,'responsable');
 insert into poi_prueba.contribucion_pg_responsable values (2027,'1.2','responsable');`);
const who={unidad:'UNIDAD',sector:'SEC_UPO',jefe:'JEFE_UPO',otro:'UNIDAD',responsable:'UNIDAD',jefatura_uo:'JEFE_UO',admin:'ADMIN'};
async function rpc(user,b,cc='A',role=who[user]){
 const r=await db.query('select poi_prueba.contribucion_api($1::jsonb,$2,$3,2027,$4::jsonb) j',[JSON.stringify({u:user}),role,cc,JSON.stringify({ao:'AO1',codigo:'1.1',...b})]);
 return r.rows[0].j;
}
const read = (u,b={}) => rpc(u,{accion:'contribucionDatos',...b});
const save=(u,op,campo,revision,valor,grupo='PG',referencia='1.2')=>rpc(u,
 {accion:'contribucionGuardar',grupo,referencia,op,campo,revision,...(valor===undefined?{}:{valor})});
assert.equal((await read('unidad')).campos.length,15);
assert.deepEqual((await read('unidad',{codigo:'1.2'})).campos,[]);
await assert.rejects(read('otro'),/autorizado/);
await assert.rejects(rpc('unidad',{accion:'contribucionDatos'},'A','JEFE_UPO'),/autorizado/);
await assert.rejects(read('unidad',{codigo:'1'}),/autorizado/);
await assert.rejects(save('jefe','formular','tipo',0,'No'),/no permite/);
await assert.rejects(save('admin','formular','tipo',0,'No'),/no permite/);
assert.equal((await save('sector','formular','tipo',0,'Directa')).revision,1);
await assert.rejects(save('jefe','validar','tipo',1,'Otro'),/no permite editar/);
assert.equal((await save('jefe','validar','tipo',1)).revision,2);
await assert.rejects(save('jefe','validar','tipo',1),/no permite|cambió/);
assert.equal((await save('unidad','formular','mecanismo',0,'Producto ficticio')).revision,1);
await assert.rejects(save('jefe','validar','mecanismo',1),/no permite/);
await assert.rejects(save('jefatura_uo','validar','mecanismo',1),/no permite/);
assert.equal((await save('sector','validar','mecanismo',1)).revision,2);
assert.equal((await save('unidad','formular','componente',0,'Insumo ficticio')).revision,1);
await assert.rejects(save('sector','validar','componente',1),/no permite/);
await assert.rejects(save('unidad','conformar','componente',1),/no permite/);
assert.equal((await save('responsable','conformar','componente',1)).revision,2);
assert.equal((await save('sector','validar','componente',2)).revision,3);
assert.equal((await save('sector','formular','variable',0,'Variable ficticia','PEI','AEI.01.01:2')).revision,1);
await assert.rejects(save('jefe','validar','variable',1,undefined,'PEI','AEI.01.01:2'),/no permite/);
assert.equal((await save('responsable','conformar','variable',1,undefined,'PEI','AEI.01.01:2')).revision,2);
assert.equal((await save('jefe','validar','variable',2,undefined,'PEI','AEI.01.01:2')).revision,3);
assert.equal((await save('sector','formular','tipo',0,'Indirecta','PEI','AEI.01.01:2')).revision,1);
assert.equal((await save('jefe','validar','tipo',1,undefined,'PEI','AEI.01.01:2')).revision,2);
assert.equal((await read('unidad')).campos.find(x=>x.grupo==='PG'&&x.referencia==='1.3'&&x.campo==='tipo').estado,'Sin registro');
assert.equal((await save('sector','formular','tipo',2,'Nueva propuesta')).revision,3);
assert.equal((await read('jefe')).campos.find(x=>x.grupo==='PG'&&x.referencia==='1.2'&&x.campo==='tipo').estado,'Por validar');
await assert.rejects(save('jefe','validar','tipo',2),/cambió/);
await db.exec("update poi_prueba.periodo set estado='CERRADO'");
await assert.rejects(save('jefe','validar','tipo',3),/no se puede actualizar/i);
await db.close();
console.log('Contribución PG/PEI: permisos, alcance, coformulación, dos vínculos PG, revisiones y periodo cerrado conformes.');
