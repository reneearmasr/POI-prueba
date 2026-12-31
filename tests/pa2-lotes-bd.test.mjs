import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const sql=(f)=>readFileSync(f,'utf8');
await db.exec(`
  create schema poi_prueba; create schema extensions;
  create table poi_prueba.periodo (anio_ini int primary key,estado text);
  create table poi_prueba.registro_cc (periodo int,centro_costo text,estado text,primary key(periodo,centro_costo));
  create table poi_prueba.aoi (codigo text,periodo int,centro_costo text);
  create table poi_prueba.ao (id_ao text primary key, orden int, cu_efp text, sec_func_2027 text, organo text, centro_costo text, unidad_organica text,
    cod_oei text,oei text,cod_aei text,aei text,tipo text,cod_producto text,producto text,programa text,actividad_efp text,
    funcion text,div_fun text,grp_fun text,nombre_ao text,unidad_medida text,departamento text,provincia text,distrito text,periodo int,
    aoi_codigo text,pa_repr bool,pa_acum bool,pa_um text,pa_propio bool,actualizado timestamptz,actualizado_por text);
  create table poi_prueba.pm2_tarea (id_tarea text primary key,id_ao text,centro_costo text,codigo text,nombre text,repr bool,acum bool,um text,
    m_a1 numeric[],m_a2 numeric[],m_a3 numeric[],total_a1 numeric,total_a2 numeric,total_a3 numeric,estado text,origen text,
    actualizado timestamptz,actualizado_por text,propio bool,periodo int);
  create table poi_prueba.alta (id_ao text,tipo text,estado text,fila jsonb);
  create table poi_prueba.bitacora (usuario text,accion text,detalle text);
  create table poi_prueba.nmp(numero text,centro_costo text);
  create table poi_prueba.siaf(anio int,sec_func text);
  create table poi_prueba.sec_func_pend(id_ao text primary key,creado timestamptz default now());
  create table poi_prueba.rol_poi_auditoria(usuario text,nuevo jsonb,fecha timestamptz);
  create table poi_prueba.rol_poi_usuario(usuario text,revision timestamptz);
  create function poi_prueba.hist_evento(text,text,text,int,text) returns void language sql as $$ select null::void $$;
  create function poi_prueba.roles_habilitados() returns boolean language sql as $$ select true $$;
  create function poi_prueba.roles_perfil(text) returns jsonb language sql as $$ select jsonb_build_object('rol_poi',case $1 when 'unidad' then 'UNIDAD' when 'otra' then 'UNIDAD' when 'upo' then 'SEC_UPO' when 'sin-ambito' then 'SEC_UPO' else 'JEFE_UO' end,'cc',case when $1 in ('otra','sin-ambito') then 'B' else 'A' end) $$;
  create function poi_prueba.roles_accion(text,text,text) returns boolean language sql as $$ select true $$;
  create function poi_prueba.roles_centro(jsonb,text) returns text language sql as $$ select case when $1->>'cc'=$2 then $2 else '' end $$;
  create function poi_prueba.sesion(text) returns jsonb language sql as $$ select case when $1='' then null else jsonb_build_object('u',$1,'r','AREA','iat_poi',1) end $$;
  insert into poi_prueba.periodo values (2027,'ACTIVO');
  insert into poi_prueba.registro_cc values(2027,'A','EN REGISTRO'),(2027,'B','EN REGISTRO');
  insert into poi_prueba.aoi values ('X',2027,'A'),('Y',2027,'B');
  insert into poi_prueba.ao (id_ao,orden,sec_func_2027,aoi_codigo,periodo,centro_costo,nombre_ao,unidad_medida,pa_um)
    values ('AO27-001',1,'0089','X',2027,'A','Base','Documento','Documento');
  insert into poi_prueba.pm2_tarea(id_tarea,id_ao,centro_costo,codigo,nombre,um,estado,periodo,m_a1)
    values('AO27-001-T01','AO27-001','A','1','Tarea vigente','Documento','ACTIVA',2027,array[9]::numeric[]);
`);
const secFunc=sql('supabase/funciones/confirmar_sec_func.sql');
await db.exec(secFunc.slice(secFunc.indexOf('create or replace function poi_prueba.sec_func_sig'),secFunc.indexOf('-- Cambia el número')));
for(const f of ['t','falla','ys','anios_2','arr','n','ceros','tot','padre','per_activo','registro_estado','crear_meta']) await db.exec(sql('supabase/funciones/'+f+'.sql'));
// Reproduce el router previo, para ensayar la migración sin depender del historial Git.
const actual=sql('supabase/funciones/api.sql');
const inicio=actual.indexOf("  if accion in ('pa2AltaLote'");
const fin=actual.indexOf("  perform set_config('poi_prueba.usuario', coalesce");
assert(inicio>=0 && fin>inicio);
const previous=(actual.slice(0,inicio)+actual.slice(fin))
  .replace(",'pa2AltaLote','pa2AltasRevision','pa2ResolverLote'","")
  .replace(",'pa2_lotes',true","");

const migracion=sql('Instalacion_altas_multiples_pa2.sql');
const router=async()=>(await db.query("select pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure) as ddl")).rows[0].ddl;
const incompat=previous.replace("'contribucionGuardar') and not poi_prueba.roles_accion(", "'contribucionGuardar') and (not poi_prueba.roles_accion(")
  .replace("rol_poi, accion, p->>'op') then", "rol_poi, accion, p->>'op')) then");
assert.notEqual(incompat,previous);
await db.exec(incompat);
const sinInstalar=await router();
await assert.rejects(db.exec(migracion), /router instalado no es compatible/);
await db.exec('rollback');
assert.equal(await router(),sinInstalar);
assert.equal((await db.query("select to_regclass('poi_prueba.pa2_lote_revision') as tabla")).rows[0].tabla,null);
const compatible=previous.replace("rol_poi, accion, p->>'op') then", "rol_poi, case when accion='borradorCert' then 'enviarCert' else accion end, p->>'op') then");
assert.notEqual(compatible,previous);
await db.exec(compatible);
await db.exec(migracion);
const instalado=await router();
assert.match(instalado,/accion not in \('reporteGerencial','sm1Datos'/);
assert.match(instalado,/case when accion='borradorCert' then 'enviarCert' else accion end/);
await db.exec(migracion);
assert.equal(await router(),instalado);
const act=async (accion,extra={},token='unidad',cc='A')=>(await db.query('select poi_prueba.api($1::jsonb) as res',[JSON.stringify({accion,aoi:'X',periodo:2027,cc,token,destino:'EDICION',...extra})])).rows[0].res;
const rows=async(q)=>(await db.query(q)).rows;
const falla=async(p,re)=>{const r=await p;assert.equal(r.ok,false);assert.match(r.error,re);};
const metas=Object.fromEntries([2027,2028,2029].map(a=>[a,Array(12).fill(1)]));
const fila=(nombre,hijos=[],um='Documento')=>({nombre,um,repr:true,acum:true,y:metas,hijos});
const niveles=[fila('Secuencia A',[fila('Tarea A',[fila('Acción A'),fila('Acción B')]),fila('Tarea B')]),fila('Secuencia B')];
let r=await act('pa2AltaLote',{nivel:'secuencia',filas:niveles});
assert.deepEqual(r,{ok:true,filas:6,remitido:false});
// Cada secuencia nueva toma el sec_func siguiente al último y queda por confirmar
assert.deepEqual((await rows('select a.sec_func_2027 sf from poi_prueba.ao a join poi_prueba.sec_func_pend using(id_ao) order by 1')).map(x=>x.sf),['0090','0091']);
assert.deepEqual((await rows("select codigo from poi_prueba.pm2_tarea where id_ao='AO27-002' order by codigo")).map(x=>x.codigo),['1','1.1','1.2','2']);
assert.equal((await rows('select count(*)::int as n from poi_prueba.ao'))[0].n,3);
await falla(act('pa2AltaLote',{nivel:'secuencia',filas:[fila('No persiste'),fila('Incorrecta',[fila('Tarea',[],'Persona')])]}),/misma unidad/);
assert.equal((await rows('select count(*)::int as n from poi_prueba.ao'))[0].n,3);
await falla(act('pa2AltaLote',{nivel:'accion',id_ao:'AO27-001',padre:'2',filas:[fila('Sin padre')]}),/tarea padre/);
await falla(act('pa2AltaLote',{nivel:'tarea',id_ao:'AO27-001',filas:[fila('No autorizada')]},'upo'),/Solo la unidad/);
await db.exec("update poi_prueba.registro_cc set estado='VALIDADO' where centro_costo='A'");
const antes=await rows('select * from poi_prueba.pm2_tarea order by id_tarea');
const altas={destino:'REVISION',nivel:'accion',id_ao:'AO27-001',padre:'1',filas:[fila('Propuesta A'),fila('Propuesta B')]};
await falla(act('pa2AltaLote',{...altas,destino:'EDICION'}),/Cambió el estado/);
r=await act('pa2AltaLote',altas);
assert.equal(r.remitido,true);
assert.deepEqual(await rows('select * from poi_prueba.pm2_tarea order by id_tarea'),antes);
await falla(act('pa2AltaLote',altas),/solicitud pendiente/);
await falla(act('enviarAlta',{tipo:' TAREA '}),/UPO revisará/);
assert.equal((await act('pa2AltasRevision',{},'upo')).lotes.length,1);
await falla(act('pa2AltasRevision',{},'sin-ambito'),/ámbito/);
await falla(act('pa2ResolverLote',{id:r.id,estado:'CONFORME'}),/corresponde a UPO/);
await falla(act('pa2ResolverLote',{id:r.id,estado:'OBSERVADO',comentario:''},'upo'),/motivo/);
assert.deepEqual(await act('pa2ResolverLote',{id:r.id,estado:'OBSERVADO',comentario:'Aclarar unidad'},'upo'),{ok:true});
assert.equal((await act('pa2AltasRevision')).lotes[0].comentario,'Aclarar unidad');
await falla(act('pa2ResolverLote',{id:r.id,estado:'CONFORME'},'upo'),/ya fue revisado/);
assert.deepEqual(await rows('select * from poi_prueba.pm2_tarea order by id_tarea'),antes);
await db.exec("update poi_prueba.periodo set estado='CERRADO'");
await falla(act('pa2AltaLote',altas),/solo consulta/);
await db.close();
console.log('Lotes PA2, jerarquía, transacción, revisión UPO por ámbito y programación vigente intacta.');
