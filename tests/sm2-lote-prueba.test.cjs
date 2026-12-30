const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'), assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 await db.exec('create role anon; create role authenticated; create role service_role;');
 const archivo=f=>fs.readFileSync(f,'utf8');
 await db.exec(archivo('tests/sm2-envio-prueba.sql'));
 await db.exec(`
  alter table poi_prueba.ao add pa_m numeric[],add pa_acum boolean,add pa_um text,add unidad_medida text,add nombre_ao text,add finalidad text;
  alter table poi_prueba.pm2_tarea add centro_costo text,add propio boolean,add repr boolean,add um text,add nombre text;
  update poi_prueba.pm2_tarea set centro_costo='DAAS',propio=false,repr=true,um='BENEFICIARIO',nombre='Acción 1.2';
  insert into poi_prueba.pm2_tarea values ('A','1','ACTIVO',array_fill(1::numeric,array[12]),true,'DAAS',false,true,'BENEFICIARIO','Tarea 1');
  insert into poi_prueba.pm2_tarea values ('A','1.1','ACTIVO',array_fill(1::numeric,array[12]),true,'DAAS',false,true,'BENEFICIARIO','Acción 1.1');
  insert into poi_prueba.ao(id_ao,periodo,centro_costo,aoi_codigo) values ('B',2027,'OTRO','OTRA-AOI');
  insert into poi_prueba.pm2_tarea values ('B','1','ACTIVO',array_fill(1::numeric,array[12]),true,'OTRO',false,true,'INFORME','Otra tarea');
 `);
 await db.exec(archivo('Instalacion_envio_sm2_prueba.sql'));
 await db.exec(archivo('Instalacion_subsanacion_sm2_prueba.sql'));
 await db.exec(archivo('Instalacion_envio_multimes_sm2_prueba.sql'));
 await db.exec(archivo('Instalacion_envio_multimes_sm2_prueba.sql'));
 const unit={rol_poi:'UNIDAD',centros_poi:['DAAS']},sec={rol_poi:'SEC_UPO',centros_poi:['DAAS']};
 const jefe={rol_poi:'JEFE_UPO',centros_poi:['DAAS']};
 const api=async(p,rol=unit,actor='pruebas.daas')=>(await db.query('select poi_prueba.sm2_lote_api($1,$2::jsonb,$3::jsonb) r',[actor,JSON.stringify(rol),JSON.stringify({periodo:2027,cc:'DAAS',...p})])).rows[0].r;
 const cambios=[{nivel:'tar:A:1.1',mes:6,base:1,meta:2},{nivel:'tar:A:1.2',mes:7,base:1,meta:3}];
 const p={op:'loteEnviar',aoi:'AOI00171700169',fecha:'2027-06-21',clave:'e02a0711-9999-4342-8a72-a10000000000',sustento:'Prueba multimes',cambios};
 const errores=[
   {...p,fecha:'2027-02-29'}, {...p,periodo:2028},{...p,cc:'OTRO'}, {...p,sustento:' '},
   {...p,cambios:[{...cambios[0],mes:5}]}, {...p,cambios:[{...cambios[0],base:0}]},
   {...p,cambios:[cambios[0],cambios[0]]}, {...p,cambios:[{...cambios[0],nivel:'tar:B:1'}]},
   {...p,cambios:[{...cambios[0],nivel:'tar:A:1'}]}, {...p,cambios:[{...cambios[0],meta:0.333}]}
 ];
 for(const e of errores)assert.equal((await api(e)).ok,false);
 assert.equal((await api(p,sec,'sector')).ok,false);
 const envia=await api(p);
 assert.equal(envia.ok,true,JSON.stringify(envia));
 const f=envia.solicitud.folio;
 assert.equal(envia.solicitud.cambios.length,2);
 assert.equal((await api(p)).solicitud.folio,f);
 assert.equal((await api({op:'loteListar'},sec,'sector')).solicitudes.length,1);
 assert.equal((await api({op:'loteListar'},unit,'otra')).solicitudes.length,0);
 const solicitud={folio:f,version:1};
 assert.equal((await api({...solicitud,op:'loteObservar',comentario:'Precisa'},jefe,'jefe')).ok,false);
 assert.equal((await api({...solicitud,op:'loteObservar',comentario:'Precisa'},sec)).ok,false);
 const obs=await api({...solicitud,op:'loteObservar',comentario:'Precisa julio'},sec,'sector');
 assert.equal(obs.solicitud.estado,'OBSERVADA');
 assert.equal(obs.historial[1].comentario,'Precisa julio');
 const reenviar={...solicitud,version:2,op:'loteReenviar',sustento:'Ajustado',cambios:[cambios[0],{...cambios[1],meta:4}]};
 assert.equal((await api(reenviar,unit,'otra')).ok,false);
 assert.equal((await api(reenviar)).solicitud.estado,'EN_REVISION');
 assert.equal((await api(reenviar)).ok,false);
 await db.exec("update poi_prueba.periodo set estado='CERRADO'");
 const conforme={...solicitud,version:3,op:'loteConformar'};
 assert.equal((await api(conforme,sec,'sector')).ok,false);
 await db.exec("update poi_prueba.periodo set estado='ACTIVO'");
 const fin=await api(conforme,sec,'sector');
 assert.equal(fin.solicitud.estado,'CONFORME');
 assert.equal(fin.historial[2].cambios[1].meta,4);
 assert.equal(fin.historial.length,4);
 assert.equal((await api({op:'loteListar',solo_conforme:true},jefe,'jefe')).solicitudes[0].folio,f);
 assert.equal((await db.query("select m_a1[7] v from poi_prueba.pm2_tarea where codigo='1.2'")).rows[0].v,'1');
 assert.equal((await db.query("select has_function_privilege('anon','poi_prueba.sm2_lote_api(text,jsonb,jsonb)','execute') a, has_table_privilege('authenticated','poi_prueba.sm2_lote','select') b")).rows[0].a,false);
 const router=async(p)=>(await db.query('select poi_prueba.api($1::jsonb) r',[JSON.stringify({accion:'sm2Prueba',periodo:2027,cc:'DAAS',...p})])).rows[0].r;
 assert.equal((await router({op:'loteEstado'})).enviar,true);
 assert.equal((await router({op:'consultar'})).ok,true);
 // Instalación sobre funciones reales del flujo multimes, legado y aplicación.
 const aplica=archivo('Instalacion_aplicacion_sm2_prueba.sql');
 await db.exec(aplica.slice(aplica.indexOf('create table'),aplica.indexOf('do $router$')));
 const ventana=archivo('Instalacion_ventana_sm2.sql');
 await db.exec(ventana);await db.exec(ventana);
 const estado=async()=>await router({op:'loteEstado'});
 const simular=async(fecha)=>db.query(`insert into poi_prueba.sm2_reloj_prueba values(true,$1)
    on conflict (unico) do update set fecha_simulada=excluded.fecha_simulada`,[fecha]);
 for (const [fecha,abierta,prox] of [
   ['2026-12-25',false,'2027-01-20'],['2027-03-19',false,'2027-03-20'],
   ['2027-03-20',true,'2027-04-20'],['2027-03-25',true,'2027-04-20'],['2027-03-26',false,'2027-04-20'],
   ['2027-12-25',true,null],['2027-12-26',false,null],['2028-01-20',false,null]
 ]){
   await simular(fecha);
   const r=await estado();
   assert.equal(r.version_sm2,2);assert.equal(r.ventana.abierta,abierta,fecha);
   assert.equal(r.enviar,abierta,fecha);assert.equal(r.ventana.proxima_apertura,prox,fecha);
 }
 await simular('2027-03-20');
 const pm={...p,fecha:'2027-03-20',clave:'e02a0711-9999-4342-8a72-a10000000001',
  cambios:[{...cambios[0],mes:3},{...cambios[0],mes:12}]};
 assert.equal((await router({...pm,fecha:'2027-02-20'})).ok,false);
 assert.equal((await router({...pm,cambios:[{...cambios[0],mes:1}]})).ok,false);
 assert.equal((await router({...pm,cambios:[{...cambios[0],mes:2}]})).ok,false);
 const marzo=await router(pm);
 assert.equal(marzo.ok,true,JSON.stringify(marzo));
 const folio=marzo.solicitud.folio;
 await simular('2027-03-26');
 assert.equal((await router({...pm,fecha:'2027-03-26'})).ok,false);
 assert.equal((await api({op:'loteObservar',folio,version:1,comentario:'Revisar metas'},sec,'sector')).ok,true);
 const corregida={op:'loteReenviar',folio,version:2,sustento:'Corregido',cambios:[{...pm.cambios[0],meta:9},pm.cambios[1]]};
 assert.equal((await router(corregida)).ok,false);
 assert.equal((await router({op:'loteVer',folio})).puede_reenviar,false);
 await simular('2027-04-20');
 assert.match((await router({op:'loteVer',folio})).motivo_no_reenviar,/meses vencidos/);
 assert.equal((await router({...corregida,cambios:[pm.cambios[1]]})).ok,false);
 await simular('2027-03-25');
 assert.equal((await router({op:'loteVer',folio})).puede_reenviar,true);
 assert.equal((await router(corregida)).solicitud.version,3);
 assert.match((await router({op:'enviar'})).error,/piloto anterior/);
 assert.equal((await db.query(`select has_table_privilege('anon','poi_prueba.sm2_reloj_prueba','update') as permitido`)).rows[0].permitido,false);
 await simular(null);
 assert.equal((await estado()).ventana.fecha,(await db.query(`select ((clock_timestamp() at time zone 'America/Lima')::date)::text as fecha`)).rows[0].fecha);
 await db.close(); console.log('SM2: 2 meses en el mismo folio, observación, corrección, conformidad, alcance y PA2 intacto.');
})().catch(e=>{console.error(e);process.exitCode=1;});
