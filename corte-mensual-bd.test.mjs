import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(), src=f=>readFileSync(f,'utf8');
const setup=src('tests/reporte-gerencial-bd.test.mjs').split('await db.exec(`')[1].split('`);')[0];
await db.exec(setup);
await db.exec(src('supabase/funciones/falla.sql'));
await db.exec(`
create table poi_prueba.sec_func_pend(id_ao text primary key,creado timestamptz default now());
create function poi_prueba.sf_pend(id text) returns boolean language sql stable as $$ select exists (select 1 from poi_prueba.sec_func_pend p where p.id_ao=id) $$;
delete from poi_prueba.sm1_ficha;
alter table poi_prueba.sm1_ficha add primary key(periodo,mes,cc,aoi);
alter table poi_prueba.sm1_ficha add column version int default 1, add column reportado jsonb, add column evidencia text,
 add column observacion text, add column respuesta text, add column actualizado timestamptz, add column actor text;
create table poi_prueba.sm1_corte(periodo int,mes int,abierto bool,primary key(periodo,mes));
create unique index uno on poi_prueba.sm1_corte(periodo) where abierto;
create table poi_prueba.sm1_pdf(periodo int,mes int,cc text,aoi text,version int,archivo bytea);
create table poi_prueba.sm1_historial(periodo int,mes int,cc text,aoi text,version int,op text,fila jsonb);
create or replace function poi_prueba.roles_perfil(actor text) returns jsonb language sql as $$
  select jsonb_build_object('rol_poi',case actor when 'admin' then 'ADMIN' when 'upa' then 'SEC_UP'
    when 'jefe' then 'JEFE_UPO' when 'rev' then 'SEC_UPO' else 'UNIDAD' end,
    'centros_poi',case when actor in ('admin','jefe') then '["DAAS","OTRA"]'::jsonb when actor='unidad2' then '["OTRA"]'::jsonb else '["DAAS"]'::jsonb end)
$$;
create or replace function poi_prueba.roles_centro(jsonb,text) returns text language plpgsql as $$
begin
 if $1->>'rol_poi'='ADMIN' and coalesce($2,'')='' then return ''; end if;
 if not ($1->'centros_poi' ? $2) then perform poi_prueba.falla('Centro fuera de ámbito.'); end if;
 return $2;
end
$$;
create function poi_prueba.datos(jsonb, text, int) returns jsonb language sql as $$
 select jsonb_build_object(
 'aos',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('aoi',a.aoi_codigo)) from poi_prueba.ao a where a.centro_costo=$2 and a.periodo=$3),
 'aoi',(select jsonb_agg(to_jsonb(x)) from poi_prueba.aoi x where x.centro_costo=$2 and x.periodo=$3),
 'tareas',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('y',jsonb_build_object($3::text,t.m_a1))) from poi_prueba.pm2_tarea t where t.centro_costo=$2 and t.periodo=$3),'[]'::jsonb))
$$;
create function poi_prueba.datos_ext(jsonb,text,int) returns jsonb language sql as $$ select $1 $$;
`);
const sm=src('Instalacion_metas_contribucion_sm1.sql');
await db.exec(sm.slice(sm.indexOf('create or replace function'),sm.indexOf('revoke all on function')));
await db.exec(src('supabase/funciones/api.sql'));
await db.exec(src('supabase/funciones/reporte_gerencial.sql'));
await db.exec(src('Instalacion_corte_mensual.sql'));
await db.exec(src('Instalacion_corte_mensual.sql'));
await db.exec(src('Instalacion_registro_fisico_independiente.sql'));
await db.exec(src('Instalacion_registro_fisico_independiente.sql'));
const call=async (token,cc,extra={})=>(await db.query('select poi_prueba.api($1::jsonb) r',
 [{accion:'corteMensual',token,cc,periodo:2027,mes:2,referencia:'REF-120',...extra}])).rows[0].r;
const rechazo=async (prom,re)=>{let res;try{res=await prom;}catch(error){assert.match(error.message,re);return;}assert.equal(res.ok,false);assert.match(res.error,re);};
assert.equal((await call('admin','')).activo,false);
await rechazo(call('unidad','DAAS',{op:'cerrarMeta'}),/perfil|ámbito/);
await rechazo(call('unidad','DAAS',{institucional:true}),/institucional/);
await rechazo(call('unidad','OTRA'),/ámbito/);
let a=await call('admin','',{op:'cerrarMeta'});assert.equal(a.unidades.length,2);
assert.deepEqual((await call('unidad','DAAS')).unidades.map(x=>x.cc),['DAAS']);
await db.exec("update poi_prueba.pm2_tarea set m_a1[2]=120 where codigo='1.1'");
await rechazo(call('unidad','DAAS',{accion:'sm1Guardar',op:'guardar',ficha:'X',version:0,valores:{}}),/solo consulta/);
await rechazo(call('unidad','DAAS',{op:'abrirSM1'}),/perfil|ámbito/);
await call('admin','',{op:'abrirSM1'});
const f=await call('unidad','DAAS',{accion:'sm1Datos'});
assert.equal(f.abierto,true);
assert.equal(f.baseCorte.tareas.find(t=>t.codigo==='1.1').m_a1[1],5);
assert.equal((await call('unidad2','OTRA',{accion:'sm1Datos'})).abierto,true);
await rechazo(call('unidad','OTRA',{accion:'sm1Guardar',op:'guardar',ficha:'Y',version:0,valores:{}}),/ámbito/);
const guardado=await call('unidad','DAAS',{accion:'sm1Guardar',op:'guardar',ficha:'X',version:0,valores:{'tar:S1:1.1':4}});
assert.equal(guardado.ok,true);
assert.equal((await call('unidad','DAAS',{accion:'sm1Datos'})).fichas.find(x=>x.aoi==='X').reportado['2']['tar:S1:1.1'],4);
await rechazo(call('unidad','DAAS',{op:'constancia'}),/deben estar validadas/);
await rechazo(call('admin','',{op:'consolidar'}),/Quedan unidades/);
await rechazo(call('upa','DAAS',{op:'fijarSM3',mes:3}),/Primero cierra/);
await db.exec("update poi_prueba.siaf_corte set corte='2027-02-27 23:59-05'");
await rechazo(call('upa','DAAS',{op:'fijarSM3'}),/último día/);
await db.exec("update poi_prueba.siaf_corte set corte='2027-02-28 23:59-05'");
await call('upa','DAAS',{op:'fijarSM3'});
await db.exec("update poi_prueba.siaf_corte set cargado=cargado+interval '1 minute'; update poi_prueba.siaf set pim=9000");
const segundo=await call('admin','OTRA',{op:'fijarSM3'});
assert.equal(segundo.unidades[0].sm3.financiera.unidades[0].pim,200);
assert.equal(segundo.unidades[0].sm3.cargadoSiaf,(await call('unidad','DAAS')).unidades[0].sm3.cargadoSiaf);
await db.exec(`insert into poi_prueba.sm1_ficha(periodo,mes,cc,aoi,estado,validado)
 values (2027,2,'DAAS','X','VALIDADO','{"tar:S1:1.1":4}'),(2027,2,'DAAS','Z','VALIDADO','{"aoi:Z":0}'),
 (2027,2,'OTRA','Y','VALIDADO','{"aoi:Y":8}')
 on conflict(periodo,mes,cc,aoi) do update set estado=excluded.estado,validado=excluded.validado`);
await call('unidad','DAAS',{op:'constancia'});
await rechazo(call('admin','',{op:'consolidar'}),/Quedan unidades/);
await call('unidad2','OTRA',{op:'constancia'});
let cierre=await call('admin','',{op:'consolidar'});
assert.equal(cierre.cerrado,true);
assert.equal(cierre.financieraInstitucional.unidades.find(x=>x.cc===null).partidas,2);
assert.equal((await call('unidad','DAAS')).financieraInstitucional,null);
assert.equal(cierre.abiertoSM1,false);
assert.equal(cierre.consolidado[0].fisica.find(x=>x.aoi==='X').meta,5);
assert.deepEqual((await call('unidad','DAAS')).consolidado.map(x=>x.cc),['DAAS']);
await rechazo(call('unidad','DAAS',{accion:'sm1Guardar'}),/consolidado/);
await rechazo(call('admin','',{op:'consolidar'}),/ya consolidado/);
const ger=await call('jefe','DAAS',{accion:'reporteGerencial',institucional:true});
assert.equal(ger.gestionado,true);
await db.exec("update poi_prueba.siaf set pim=999999; update poi_prueba.pm2_tarea set m_a1[2]=777");
assert.deepEqual((await call('admin','')).consolidado,cierre.consolidado);
console.log('OK: corte completo, roles, cierre, SM3 del mismo mes, metas inmutables y sin mezcla de extractos');
await db.close();
