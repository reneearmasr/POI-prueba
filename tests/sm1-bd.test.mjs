import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
const db=await PGlite.create({extensions:{pgcrypto}});
const read=path=>readFileSync(new URL('../supabase/'+path,import.meta.url),'utf8');
await db.exec(`
create role anon;
create schema extensions;
create extension pgcrypto with schema extensions;
create schema poi_prueba;
create table poi_prueba.usuario(usuario text primary key,nombre text,centro_costo text not null,organo text,rol text,hash text,activo boolean,creado timestamptz default now());
create table poi_prueba.bitacora(usuario text,accion text,detalle text,fecha timestamptz default now());
create table poi_prueba.config(clave text primary key,valor text);
insert into poi_prueba.config values ('secret','fixture local sm1'),('sesion_horas','1');
create table poi_prueba.periodo(anio_ini int primary key,estado text);
insert into poi_prueba.periodo values(2027,'ACTIVO');
create table poi_prueba.nmp(numero text,centro_costo text);
create table poi_prueba.ao(id_ao text,aoi_codigo text,periodo int,centro_costo text);
insert into poi_prueba.ao values('A1','ACT-A',2027,'A'),('B1','ACT-B',2027,'B');
create function poi_prueba.hash(text,text) returns text language sql as 'select $1 || chr(58) || $2';
create function poi_prueba.datos(s jsonb, cc text, per int) returns jsonb language sql as $$
 with x as (select id_ao as id, aoi_codigo as k from poi_prueba.ao where centro_costo=cc and periodo=per),
 j as (select '[0,0,0,42,0,0,0,0,0,0,0,0]'::jsonb m)
 select jsonb_build_object('ok',true,'sesion',jsonb_build_object('rol',s->>'r','cc',cc),
 'aos',jsonb_build_array(jsonb_build_object('id_ao',id,'aoi',k,'pa_m',m,'pa_um','DOCUMENTO','pa_repr',true)),
 'aoi',jsonb_build_array(jsonb_build_object('codigo',k,'unidad_medida','DOCUMENTO','pa_m',null)),
 'tareas',jsonb_build_array(jsonb_build_object('id_ao',id,'codigo','1','um','DOCUMENTO','contribuye','SI','propio',true,'y',jsonb_build_object(per,m)),
 jsonb_build_object('id_ao',id,'codigo','1.1','um','DOCUMENTO','repr',true,'y',jsonb_build_object(per,'[0,0,0,35]'::jsonb)),
 jsonb_build_object('id_ao',id,'codigo','1.2','um','DOCUMENTO','repr',true,'y',jsonb_build_object(per,'[0,0,0,4]'::jsonb)),
 jsonb_build_object('id_ao',id,'codigo','1.3','um','DOCUMENTO','repr',true,'y',jsonb_build_object(per,'[0,0,0,0]'::jsonb)),
 jsonb_build_object('id_ao',id,'codigo','1.4','um','ACCION','repr',true,'contribuye','NO','y',jsonb_build_object(per,m)))) from x,j; $$;
create function poi_prueba.datos_ext(jsonb,text,int) returns jsonb language sql as 'select $1';
insert into poi_prueba.usuario(usuario,nombre,centro_costo,rol,hash,activo)
select u,u,c,r,u||':nominal',true from (values('admin','','OPP'),('uno','A','AREA'),('dos','B','AREA'),('sector','A','AREA'),('presupuesto','A','AREA')) q(u,c,r);
`);
await db.exec(read('roles/control.sql'));
for(const name of ['falla','cfg','nnorm','token','login','sesion'])await db.exec(read('funciones/'+name+'.sql'));
await db.exec(read('seguimiento_fisico/sm1.sql'));
await db.exec(readFileSync(new URL('../Instalacion_metas_contribucion_sm1.sql',import.meta.url),'utf8'));
for(const name of ['api','poi_api_prueba'])await db.exec(read('funciones/'+name+'.sql'));
await db.exec("insert into poi_prueba.rol_poi_centro values ('A'),('B'); select poi_prueba.roles_activar('admin');");
const rpc=async p=>(await db.query('select public.poi_api_prueba($1::jsonb) j',[JSON.stringify(p)])).rows[0].j;
const login=async usuario=>(await rpc({accion:'login',usuario,clave:'nominal'})).token;
const adm=await login('admin');
assert.equal((await rpc({accion:'guardarRol',token:adm,usuario:'sector',rol:'SEC_UPO',centros:['A'],activo:true})).ok,true);
assert.equal((await rpc({accion:'guardarRol',token:adm,usuario:'presupuesto',rol:'SEC_UP',centros:['A'],activo:true})).ok,true);
const [a,b,s,up]=await Promise.all(['uno','dos','sector','presupuesto'].map(login));
const base={periodo:2027,mes:4,cc:'A',ficha:'ACT-A'};
const datos=(token,r={})=>rpc({...base,accion:'sm1Datos',token,...r});
const guardar=(token,version,op,r={})=>rpc({...base,accion:'sm1Guardar',token,version,op,...r});
assert.equal((await datos(a)).fichas[0].puede_editar,false);
assert.equal((await guardar(a,0,'guardar',{valores:{}})).ok,false);
await db.exec("insert into poi_prueba.sm1_corte values(2027,4,true);");
assert.equal((await datos(a)).fichas[0].puede_editar,true);
assert.equal((await datos(b)).ok,false);
assert.equal((await datos(b,{cc:'B'})).fichas[0].aoi,'ACT-B');
const pdf=Buffer.from('%PDF-1.4\n%%EOF\n').toString('base64');
assert.equal((await datos(a)).metas_contribucion,true);
const metas=(await db.query(`
 with x as (select poi_prueba.sm1_nodos(poi_prueba.datos('{}','A',2027),'ACT-A',2027) n),
 y as (select n,poi_prueba.sm1_directos(n) d from x)
 select id,poi_prueba.sm1_meta_mes(n,d,id,3)::float8 meta,poi_prueba.sm1_meta_mes(n,d,id,4)::float8 mayo
 from y cross join (values ('aoi:ACT-A'),('seq:A1'),('tar:A1:1')) v(id)`)).rows;
assert.deepEqual(metas.map(x=>[x.meta,x.mayo]),[[39,null],[39,null],[39,null]]);
assert.equal((await guardar(a,0,'guardar',{valores:{'tar:A1:1':42}})).ok,false);
const valores={'tar:A1:1.1':35,'tar:A1:1.2':4,'tar:A1:1.3':0,'tar:A1:1.4':1};
assert.equal((await guardar(a,0,'guardar',{valores,pdf})).estado,'BORRADOR');
assert.equal((await guardar(a,0,'guardar',{valores})).ok,false);
assert.equal((await guardar(a,1,'remitir',{valores:{'tar:A1:1.1':2}})).ok,false);
assert.equal((await guardar(a,1,'remitir',{valores,evidencia:'Referencia'})).estado,'REMITIDO');
assert.equal((await guardar(up,2,'validar')).ok,false);
assert.equal((await guardar(s,2,'observar')).ok,false);
assert.equal((await guardar(s,2,'observar',{observacion:'Corregir sustento'})).estado,'OBSERVADO');
assert.equal((await guardar(a,3,'remitir',{valores,sustento:'Análisis corregido',evidencia:'Referencia',medidas:'Medida',respuesta:'Corregido'})).estado,'SUBSANADO');
assert.equal((await guardar(s,4,'validar',{observacion:'No debe validar'})).ok,false);
assert.equal((await guardar(s,4,'validar')).estado,'VALIDADO');
const f=(await datos(a)).fichas[0];
assert.deepEqual(f.validado['4'],valores);
assert.equal((await rpc({...base,accion:'sm1Descargar',token:a})).pdf.replace(/\s/g,''),pdf);
assert.equal((await rpc({...base,accion:'sm1Descargar',token:b})).ok,false);
assert.equal(f.puede_editar,false);
assert.equal((await guardar(a,5,'guardar',{valores})).ok,false);
assert.equal((await db.query('select count(*)::int as n from poi_prueba.sm1_historial')).rows[0].n,5);
// La migración también muestra movimientos guardados antes de instalarla.
await db.exec(readFileSync(new URL('../Instalacion_historial_sm1.sql',import.meta.url),'utf8'));
const hist=await datos(a,{historialFicha:'ACT-A'});
assert.deepEqual(hist.historial.map(x=>[x.evento,x.estado,x.actor]),[
 ['guardar','BORRADOR','uno'],['remitir','REMITIDO','uno'],['observar','OBSERVADO','sector'],
 ['remitir','SUBSANADO','uno'],['validar','VALIDADO','sector']]);
for(const ev of hist.historial){
 assert.ok(Number.isFinite(Date.parse(ev.fecha)));
 assert.deepEqual(Object.keys(ev).sort(),ev.evento==='observar'?['actor','estado','evento','fecha','motivo']:['actor','estado','evento','fecha']);
 if(ev.evento==='observar')assert.equal(ev.motivo,'Corregir sustento');
}
assert.deepEqual((await datos(s,{historialFicha:'ACT-A'})).historial,hist.historial);
assert.equal((await datos(b,{cc:'B',historialFicha:'ACT-A'})).ok,false);
assert.equal((await datos(b,{cc:'A',historialFicha:'ACT-A'})).ok,false);
assert.deepEqual((await datos(a,{mes:3,historialFicha:'ACT-A'})).historial,[]);
assert.equal((await datos(a)).metas_contribucion,true);

await db.exec("update poi_prueba.periodo set estado='CERRADO';");
assert.equal((await datos(a)).abierto,false);
await db.close();
console.log('SM1: 20 controles de ciclo, ámbitos, roles, concurrencia e historial conformes en PostgreSQL local.');
