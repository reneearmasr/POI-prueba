const {PGlite}=require('@electric-sql/pglite');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
const db=new PGlite();
await db.exec(`
create schema poi_prueba;
create role anon; create role authenticated;
create table poi_prueba.periodo(anio_ini int,estado text);
insert into poi_prueba.periodo values(2027,'ACTIVO');
create table poi_prueba.envios_mock(id int);
create function poi_prueba.per_activo() returns int language sql as 'select 2027';
create function poi_prueba.falla(t text) returns void language plpgsql as $$begin raise exception using errcode='PT400',message=t;end$$;
create function poi_prueba.roles_centro(perfil jsonb, cc text) returns text language plpgsql as $$begin
if cc is distinct from perfil->>'cc' then perform poi_prueba.falla('Fuera de ámbito'); end if; return cc;
end$$;
create function poi_prueba.roles_accion(rol text, a text, op text) returns boolean language sql as $$select rol in ('ADMIN','UNIDAD') and a='enviarNMP'$$;
create function poi_prueba.enviar_nmp(s jsonb,cc text,p jsonb) returns jsonb language plpgsql as $$begin
if p->>'fallar'='true' then return '{"ok":false}'::jsonb; end if;
insert into poi_prueba.envios_mock values(1); return '{"ok":true}'::jsonb;
end$$;
create function poi_prueba.api(p jsonb) returns jsonb language plpgsql as $$
declare s jsonb := jsonb_build_object('u',p->>'actor'); perfil jsonb := jsonb_build_object('rol_poi', p->>'rol','cc',p->>'centro_autorizado');
v2 boolean := true; per int := (p->>'periodo')::int; cc text; r jsonb; accion text := p->>'accion'; rol_poi text;
begin
rol_poi := perfil->>'rol_poi';
cc := poi_prueba.roles_centro(perfil,p->>'cc');
case accion
when 'enviarNMP' then return poi_prueba.enviar_nmp(s, cc, p);
else return '{"ok":false}'::jsonb;
end case;
exception when sqlstate 'PT400' then return jsonb_build_object('ok',false,'error',sqlerrm);
end$$;
`);
const sql=readFileSync('Instalacion_avance_nmp.sql','utf8');
await db.exec(sql);await db.exec(sql);
const call=async x=>(await db.query('select poi_prueba.api($1::jsonb) as r',[JSON.stringify({accion:'borradorNMP',actor:'unidad-a',rol:'UNIDAD',centro_autorizado:'A',cc:'A',periodo:2027,...x})])).rows[0].r;
const datos={aos:[{id_ao:'AO-1'}],recursos:[],fisica:[],credito:45,anulacion:45};
const saved=await call({op:'guardar',datos});assert.equal(saved.ok,true);
const id=saved.id, marca=saved.marca;
assert.equal((await call({op:'listar'})).borradores.length,1);
assert.deepEqual((await call({op:'leer',id})).datos,datos);
assert.equal((await call({op:'leer',id,actor:'unidad-b'})).ok,false);
assert.equal((await call({op:'listar',actor:'unidad-b'})).borradores.length,0);
assert.equal((await call({op:'leer',id,rol:'JEFE_UP'})).ok,false);
assert.equal((await call({op:'leer',id,cc:'B'})).ok,false);
assert.equal((await call({op:'leer',id,periodo:2028})).ok,false);
assert.equal((await call({op:'borrar',id,marca:'antigua'})).ok,false);
assert.equal((await call({op:'prepararEnvio',id,marca})).ok,false);
assert.equal((await call({accion:'enviarNMP',borrador:id,borrador_marca:marca,fallar:true})).ok,false);
assert.equal((await call({op:'leer',id})).ok,true);
assert.equal((await call({accion:'enviarNMP',borrador:id,borrador_marca:marca,actor:'unidad-b'})).ok,false);
assert.equal((await call({accion:'enviarNMP',borrador:id,borrador_marca:'anterior'})).ok,false);
assert.equal((await call({accion:'enviarNMP',borrador:id,borrador_marca:marca})).ok,true);
assert.equal((await call({op:'listar'})).borradores.length,0);
assert.equal((await call({accion:'enviarNMP',borrador:id,borrador_marca:marca})).ok,false);
assert.equal((await db.query('select count(*)::int n from poi_prueba.envios_mock')).rows[0].n,1);
assert.equal((await db.query("select has_table_privilege('anon','poi_prueba.nmp_borrador','select') p")).rows[0].p,false);
assert.equal((await db.query("select has_function_privilege('authenticated','poi_prueba.nmp_borrador_op(jsonb,text,int,jsonb)','execute') p")).rows[0].p,false);
await db.exec("update poi_prueba.periodo set estado='CERRADO'");
assert.equal((await call({op:'guardar',datos})).ok,false);
await db.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
