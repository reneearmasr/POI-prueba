import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const sql=f=>readFileSync(f,'utf8');
await db.exec(`
create schema poi_prueba; create schema extensions;
create table poi_prueba.periodo(anio_ini int,nombre text,estado text);
create table poi_prueba.version(id int,nombre text,etapa text,creada timestamptz,periodo int);
create table poi_prueba.ao(id_ao text,centro_costo text,aoi_codigo text,periodo int,sec_func_2027 text,actualizado timestamptz,nombre_ao text,finalidad text,pa_um text,unidad_medida text,pa_repr bool,pa_m numeric[]);
create table poi_prueba.aoi(codigo text,periodo int,centro_costo text,nombre text,unidad_medida text,pa_m numeric[]);
create table poi_prueba.pm2_tarea(id_ao text,periodo int,centro_costo text,codigo text,um text,propio bool,repr bool,m_a1 numeric[],estado text);
create table poi_prueba.pm3_recurso(id_ao text,periodo int,centro_costo text,rubro text,clasificador text,m_a1 numeric[],estado text);
create table poi_prueba.siaf(anio int,sec_func text,rubro int,clasificador text,pim numeric,comp numeric,dev numeric[]);
create table poi_prueba.siaf_corte(anio int,corte timestamptz,cargado timestamptz,simulado bool);
create table poi_prueba.sm1_ficha(periodo int,mes int,cc text,aoi text,estado text,sustento text,medidas text,validado jsonb);
create table poi_prueba.rol_poi_auditoria(usuario text,nuevo jsonb,fecha timestamptz);
create table poi_prueba.rol_poi_usuario(usuario text,revision timestamptz);
create table poi_prueba.nmp(numero text,centro_costo text);
create function poi_prueba.roles_habilitados() returns bool language sql as $$ select true $$;
create function poi_prueba.roles_accion(text,text,text) returns bool language sql as $$ select false $$;
create function poi_prueba.roles_perfil(actor text) returns jsonb language sql as $$
  select jsonb_build_object('rol_poi',case actor when 'jefe' then 'JEFE_OPP' when 'unidad' then 'UNIDAD' else 'SEC_UP' end,'centros_poi',jsonb_build_array('DAAS'))
$$;
create function poi_prueba.roles_centro(jsonb,text) returns text language plpgsql as $$
begin if coalesce($2,'') not in ('','DAAS') then perform poi_prueba.falla('Centro fuera de ámbito.'); end if; return 'DAAS'; end
$$;
create function poi_prueba.sesion(actor text) returns jsonb language sql as $$ select jsonb_build_object('u',actor,'iat_poi',1) $$;
create function poi_prueba.sm1_si(text) returns bool language sql as $$ select coalesce(lower($1) in ('true','si','sí','1','x'),false) $$;
create function poi_prueba.nnorm(text) returns text language sql as $$ select upper($1) $$;
insert into poi_prueba.periodo values(2027,'POI 2027–2029','ACTIVO');
insert into poi_prueba.version values(1,'Archivo 1','Aprobado','2027-01-02 15:00Z',2027);
insert into poi_prueba.ao values
 ('S1','DAAS','X',2027,'0089',now(),'Primer ejemplo',null,'Documento','Documento',true,null),
 ('S2','DAAS','Z',2027,'0090',now(),'Con meta cero',null,'Informe','Informe',true,null),
 ('S3','OTRA','Y',2027,'0091',now(),'Otra unidad',null,'Persona','Persona',true,null),
 ('S4','OTRA','Y',2027,'0099',now(),'Seq compartida',null,'Persona','Persona',false,null),
 ('S5','DAAS','X',2027,'0099',now(),'Otra seq compartida',null,'Documento','Documento',false,null);
insert into poi_prueba.aoi values ('X',2027,'DAAS','Actividad X','Documento',null),
 ('Y',2027,'OTRA','Actividad Y','Persona',array[10,10]),('Z',2027,'DAAS','Actividad Z','Informe',array[0,0]);
insert into poi_prueba.pm2_tarea values
 ('S1',2027,'DAAS','1','Documento',false,true,array[8,8],'ACTIVA'),
 ('S1',2027,'DAAS','1.1','Documento',false,true,array[4,5],'ACTIVA'),
 ('S1',2027,'DAAS','1.2','Persona',false,false,array[900,900],'ACTIVA');
insert into poi_prueba.sm1_ficha values
 (2027,1,'DAAS','X','VALIDADO','razón previa','medida previa','{"tar:S1:1.1":1}'),
 (2027,2,'DAAS','X','VALIDADO','razón redactada','medida adoptada','{"tar:S1:1.1":0}'),
 (2027,2,'OTRA','Y','REMITIDO','texto privado no validado',null,'{"aoi:Y":30}');
insert into poi_prueba.pm3_recurso values ('S1',2027,'DAAS','0','2.3.1.1.1.1',array[70,80],'ACTIVA'),
 ('S2',2027,'DAAS','0','2.3.1.1.1.1',array[5,7],'ACTIVA'),
 ('S3',2027,'OTRA','0','2.3.1.1.1.1',array[100,20],'ACTIVA');
insert into poi_prueba.siaf values
 (2027,'89',0,'2.3.1.1.1.1',1000,200,array[50,25]),
 (2027,'91',0,'2.3.1.1.1.1',200,100,array[25,70]),
 (2027,'99',0,'2.3.1.1.1.1',30,5,array[3,2]),
 (2027,'100',0,'2.3.1.1.1.1',30,6,array[4,2]);
insert into poi_prueba.siaf_corte values(2027,'2027-02-28 23:59-05','2027-03-01 14:00Z',true);
`);
await db.exec(sql('supabase/funciones/falla.sql'));
const sm=sql('Instalacion_metas_contribucion_sm1.sql');
await db.exec(sm.slice(sm.indexOf('create or replace function'),sm.indexOf('create or replace function poi_prueba.sm1_api')));
const actua=sql('supabase/funciones/api.sql');
const i=actua.indexOf("  if accion='reporteGerencial'"),j=actua.indexOf("  if accion in ('sm1Datos','sm1Guardar','sm1Descargar') then");
assert(i>=0&&j>i);
await db.exec((actua.slice(0,i)+actua.slice(j)).replace("'reporteGerencial','sm1Datos'","'sm1Datos'"));
await db.exec(sql('Instalacion_reporte_gerencial.sql'));
await db.exec(sql('Instalacion_reporte_gerencial.sql'));
await db.exec(sql('Instalacion_dashboard_gerencial.sql'));
await db.exec(sql('Instalacion_dashboard_gerencial.sql'));
const leer=async (token='unidad',extra={})=>(await db.query('select poi_prueba.api($1::jsonb) r',[{accion:'reporteGerencial',periodo:2027,token,cc:'DAAS',...extra}])).rows[0].r;
let a=await leer();
assert(a.ok,JSON.stringify(a));
assert.equal(a.mes,2);
assert.equal(a.fisica.length,2);
let x=a.fisica.find(f=>f.aoi==='X');
assert.equal(x.meta,5);assert.equal(x.avance,0);assert.equal(x.metaAnterior,4);assert.equal(x.avanceAnterior,1);
assert.equal(a.fisica.find(f=>f.aoi==='Z').meta,0);
assert.equal(x.medidas,'medida adoptada');
assert.equal(a.financiera.simulado,true);
assert.equal(a.financiera.unidades[0].pim,1000);assert.equal(a.financiera.unidades[0].dev,75);
assert.equal(a.financiera.unidades[0].pendiente,125);
assert.equal(a.financiera.unidades[0].prg_par,150);
assert.equal(a.financiera.soloPA3,1);
assert.equal(a.financiera.unidades[0].solo_pa3,1);
assert.deepEqual(a.evolucion.fisica.map(i=>[i.m,i.esperadas,i.validadas,i.evaluadas,i.cumplen]),[[1,2,1,1,0],[2,2,1,1,0]]);
assert.deepEqual(a.evolucion.financiera.map(i=>[i.m,i.devengado,i.dev_par,i.prg_par]),[[1,50,50,70],[2,25,25,80]]);
assert.equal((await leer('unidad',{institucional:true})).ok,false);
assert.equal((await leer('sector',{cc:'OTRA'})).ok,false);
let b=await leer('jefe',{institucional:true});
assert.equal(b.fisica.length,3);
assert.equal(b.fisica.find(f=>f.aoi==='Y').avance,null);
assert.equal(b.fisica.find(f=>f.aoi==='Y').sustento,null);
assert.equal(b.financiera.unidades.find(u=>u.cc===null).partidas,2);
const enero=await leer('jefe',{institucional:true,mes:1});
assert.equal(enero.financiera.estado,'otro_mes');
assert.equal(enero.evolucion.financiera.length,1);
assert.equal(enero.evolucion.financiera[0].devengado,82);
await db.exec("update poi_prueba.siaf_corte set corte='2027-02-25 16:00Z'");
a=await leer();
assert.equal(a.financiera.finMes,false);
assert.equal(a.evolucion.financiera[1].parcial,true);
assert.equal(a.evolucion.financiera[1].prg_par,null);
assert.equal(a.evolucion.financiera[0].prg_par,70);
assert.equal(a.financiera.unidades[0].comparadas,0);
assert.equal(a.financiera.unidades[0].dev,75);
await db.exec("update poi_prueba.siaf set dev=array[50,null]::numeric[] where sec_func='89'");
assert.equal((await leer()).financiera.unidades[0].dev,null);
await db.exec("delete from poi_prueba.siaf_corte");
const sin=await leer();
assert.equal(sin.financiera.estado,'sin_corte');
assert.equal(sin.evolucion.financiera.length,0);
await db.close();
console.log('Reporte gerencial: corte SIAF, conciliación, ámbitos, SM1 por contribución, cero y faltantes conformes.');
