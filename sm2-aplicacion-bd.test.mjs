import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInContext} from 'node:vm';
import {JSDOM} from 'jsdom';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(), read=f=>readFileSync(f,'utf8');
try{
const schema=read('tests/reporte-gerencial-bd.test.mjs').split('await db.exec(`')[1].split('insert into poi_prueba.periodo')[0]
 .split('\n').filter(l=>!l.includes('create table poi_prueba.sm1_ficha')&&!l.includes('create function poi_prueba.sm1_si')).join('\n');
await db.exec(schema);
await db.exec(`
 create role anon; create role authenticated;
 alter table poi_prueba.ao add column pa_acum bool default true, add column meta_a1 numeric, add column actualizado_por text, add column sec_func_2026 text;
 alter table poi_prueba.pm2_tarea add column acum bool default true, add column total_a1 numeric, add column actualizado timestamptz, add column actualizado_por text;
 create or replace function poi_prueba.t(v text,long int default 2000) returns text language sql as $$ select left(v,long) $$;
 create or replace function poi_prueba.roles_perfil(actor text) returns jsonb language sql as $$
 select jsonb_build_object('rol_poi',case actor when 'admin' then 'ADMIN' when 'revisor' then 'SEC_UPO' else 'UNIDAD' end,'centros_poi',jsonb_build_array('DFS'))
 $$;
 create or replace function poi_prueba.roles_accion(text,text,text) returns bool language sql as $$ select $1='ADMIN' or $2='sm2Prueba' $$;
 create or replace function poi_prueba.roles_centro(jsonb,text) returns text language plpgsql as $$
 begin if coalesce($2,'') not in ('','DFS') then perform poi_prueba.falla('Centro fuera de ámbito.'); end if;return $2;end $$;
 create function poi_prueba.datos(s jsonb,cc text,y int) returns jsonb language sql as $$
 select jsonb_build_object('aos',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('aoi',a.aoi_codigo)) from poi_prueba.ao a where a.centro_costo=cc and a.periodo=y),
 'aoi',(select jsonb_agg(to_jsonb(x)) from poi_prueba.aoi x where x.centro_costo=cc and x.periodo=y),
 'tareas',(select jsonb_agg(to_jsonb(t)||jsonb_build_object('y',jsonb_build_object(y::text,t.m_a1))) from poi_prueba.pm2_tarea t where t.centro_costo=cc and t.periodo=y))
 $$;
 create function poi_prueba.datos_ext(jsonb,text,int) returns jsonb language sql as $$ select $1 $$;
 insert into poi_prueba.periodo values(2027,'Prueba','ACTIVO');
 insert into poi_prueba.ao(id_ao,centro_costo,aoi_codigo,periodo,sec_func_2027,pa_um,pa_repr,pa_m,meta_a1)
 values('S1','DFS','AOI00171700041',2027,'0023','Resolución',true,array_fill(430::numeric,array[12]),5160);
 insert into poi_prueba.aoi values ('AOI00171700041',2027,'DFS','Fiscalización','Resolución',null);
 insert into poi_prueba.pm2_tarea(id_ao,periodo,centro_costo,codigo,um,propio,repr,m_a1,estado)
 select 'S1',2027,'DFS',k,um,propio,repr,array_fill(meta::numeric,array[12]),'ACTIVA' from (values
   ('2','Resolución',true,true,430),('2.1','Resolución',false,true,400),('2.2','Resolución',false,true,30),
   ('2.3','Resolución',false,false,99),('3','Informe',true,false,10)) v(k,um,propio,repr,meta);
 update poi_prueba.pm2_tarea set m_a1[11]=432,m_a1[12]=433 where codigo='2';
 update poi_prueba.pm2_tarea set m_a1[11]=401 where codigo='2.1';
 update poi_prueba.ao set pa_m[11]=432,pa_m[12]=433 where id_ao='S1';
 `);
for(const name of ['falla','tot'])await db.exec(read('supabase/funciones/'+name+'.sql'));
await db.exec(read('supabase/seguimiento_fisico/sm1.sql'));
await db.exec(read('Instalacion_metas_contribucion_sm1.sql'));
await db.exec(read('supabase/funciones/api.sql'));
await db.exec(read('supabase/funciones/reporte_gerencial.sql'));
await db.exec(read('Instalacion_corte_mensual.sql'));
const lote=read('Instalacion_envio_multimes_sm2_prueba.sql');
// Instala las mismas tablas y función que en el módulo de origen; el router del caso no necesita el legado.
await db.exec(lote.slice(lote.indexOf('create table'),lote.indexOf('do $router$')));
const sql=read('Instalacion_aplicacion_sm2_prueba.sql');
await db.exec(sql);await db.exec(sql);
const ficha='AOI00171700041', fecha='2027-01-21', vigencia='2027-01-21';
const c=(nivel,mes,base,meta,codigo)=>({nivel:'tar:S1:'+nivel,mes,base,meta,codigo});
const al100=c('2.1',12,400,100,'0023.2.1');
const historial=await db.query(`insert into poi_prueba.sm2_lote(cc,periodo,aoi,fecha_sim,solicitante,estado,version,clave,entrada,cambios,sustento)
 values ('DFS',2027,$1,$2,'unidad','CONFORME',2,'00000000-0000-0000-0000-000000000001','[]',$3,'Prueba')
 returning folio`,[ficha,fecha,[c('2',11,432,406,'0023.2'),c('2',12,433,410,'0023.2'),al100]]);
const folio=historial.rows[0].folio;
const call=async(extra={})=>(await db.query('select poi_prueba.api($1::jsonb) r',[{accion:'sm2AplicacionPrueba',token:'admin',cc:'DFS',periodo:2027,op:'prevalidar',vigencia,folio,...extra}])).rows[0].r;
const apply=(plan,e={})=>call({op:'aplicar',version:2,referencia:'VERSION-POI-PRUEBA-01',plan,...e});
let r=await call();
assert.equal(r.estado,'BLOQUEADO');
assert.deepEqual(r.diferencias.filter(x=>x.tipo==='CONTRIBUCION').map(x=>[x.mes,x.propuesto,x.calculado]),[[11,406,431],[12,410,130]]);
assert.equal((await apply(r.plan)).ok,false);
assert.equal((await call({token:'unidad'})).ok,false);
assert.equal((await call({token:'revisor'})).ok,false);
assert.equal((await call({cc:'OTRA'})).ok,false);
assert.equal((await call({vigencia:'2027-02-30'})).ok,false);
assert.equal((await db.query('select count(*)::int n from poi_prueba.sm2_aplicacion_prueba')).rows[0].n,0);
// Otro folio conforme: la prueba nunca reescribe un folio observado/inconsistente.
const okfolio=(await db.query(`insert into poi_prueba.sm2_lote(cc,periodo,aoi,fecha_sim,solicitante,estado,version,clave,entrada,cambios,sustento)
 values ('DFS',2027,$1,$2,'unidad','CONFORME',2,'00000000-0000-0000-0000-000000000002','[]',$3,'Prueba corregida') returning folio`,[ficha,fecha,[al100]])).rows[0].folio;
r=await call({folio:okfolio});
assert.equal(r.estado,'LISTO');
assert.deepEqual(r.plan.map(v=>[v.nivel,v.antes,v.despues]),[['aoi:'+ficha,430,130],['seq:S1',430,130],['tar:S1:2',430,130],['tar:S1:2.1',400,100]]);
await db.exec("insert into poi_prueba.corte_mensual(periodo,mes,version_meta,actor) values(2027,12,'CERRADO','admin')");
assert.equal((await call({folio:okfolio})).diferencias[0].tipo,'CONGELADO');
assert.equal((await apply(r.plan,{folio:okfolio})).ok,false);
await db.exec("delete from poi_prueba.corte_mensual; insert into poi_prueba.sm1_corte values(2027,12,true); insert into poi_prueba.sm1_ficha values(2027,12,'DFS','AOI00171700041',1,'BORRADOR','{}',null,'','','','','',now(),'unidad')");
assert.equal((await call({folio:okfolio})).diferencias[0].tipo,'CON_FICHA');
await db.exec("delete from poi_prueba.sm1_ficha;");
assert.equal((await apply(r.plan,{folio:okfolio,version:1})).ok,false);
assert.equal((await apply(r.plan.slice(1),{folio:okfolio})).ok,false);
const applied=await apply(r.plan,{folio:okfolio});
assert.equal(applied.estado,'APLICADO',JSON.stringify(applied));
assert.equal((await apply(r.plan,{folio:okfolio})).ok,false);
assert.deepEqual((await db.query("select codigo,m_a1[11] nov,m_a1[12] dic from poi_prueba.pm2_tarea where codigo like '2%' order by codigo")).rows.map(x=>[x.codigo,+x.nov,+x.dic]),[['2',432,130],['2.1',401,100],['2.2',30,30],['2.3',99,99]]);
assert.equal(Number((await db.query("select meta_a1 from poi_prueba.ao where id_ao='S1'")).rows[0].meta_a1),4862);
const ger=(await db.query("select poi_prueba.reporte_gerencial(2027,'DFS',false,'12') j")).rows[0].j;
assert.equal(ger.fisica[0].meta,130);
const portalDatos=(await db.query("select poi_prueba.datos('{}','DFS',2027) j")).rows[0].j;
const dom=new JSDOM('<main id="poiFisico"></main>',{runScripts:'outside-only'});
const w=dom.window;
runInContext(read('poimat.js'),dom.getInternalVMContext());
runInContext(read('seguimiento-fisico.js'),dom.getInternalVMContext());
w.YS=[2027];portalDatos.aos.forEach(a=>{a.sec_func=a.sec_func_2027;});
w.$=id=>w.document.getElementById(id);w.esc=String;w.fmt2=String;
w.S={token:'prueba',data:portalDatos,cc:'DFS',per:2027,periodo:{anio_ini:2027,estado:'ACTIVO'},sesion:{usuario:'prueba'}};
w.eval('SM1.mes=11; SM1.ficha="AOI00171700041"; pintarSeguimientoFisico();');
assert.match(w.document.body.textContent,/Diciembre 2027/);
const row=k=>[...w.document.querySelectorAll('tr')].find(x=>x.textContent.includes(k));
assert.match(row('Secuencia 0023').cells[3].textContent,/130/);
assert.match(row('Tarea 0023.2').cells[3].textContent,/130/);
assert.match(row('Acción 0023.2.1').cells[3].textContent,/100/);
w.eval('SM1.mes=10; pintarSeguimientoFisico();');
assert.match(row('Secuencia 0023').cells[3].textContent,/431/);
dom.window.close();
assert.equal((await db.query("select poi_prueba.sm2_lote_api('unidad',poi_prueba.roles_perfil('unidad'),$1::jsonb) j",[{op:'loteVer',folio:okfolio,cc:'DFS',periodo:2027}])).rows[0].j.aplicacion.referencia,'VERSION-POI-PRUEBA-01');
assert.equal((await db.query("select has_table_privilege('anon','poi_prueba.sm2_aplicacion_prueba','select') p")).rows[0].p,false);
console.log('SM2: 410 vs 130 y 406 vs 431 bloqueados; versión consistente aplicada al PA2; SM1 y reporte usan 130 sin alterar noviembre.');
}finally{await db.close();}
