import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const sql=f=>readFileSync(f,'utf8');
try {
 await db.exec(`
   create schema poi_prueba; create schema extensions;
   create table poi_prueba.nmp(numero text,centro_costo text);
   create table poi_prueba.ao(id_ao text,centro_costo text);
   create table poi_prueba.sec_func_pend(id_ao text primary key,creado timestamptz default now());
   create table poi_prueba.rol_poi_usuario(usuario text, revision timestamptz);
   create table poi_prueba.rol_poi_auditoria(usuario text,nuevo jsonb,fecha timestamptz);
   create function poi_prueba.roles_habilitados() returns bool language sql as $$select true$$;
   create function poi_prueba.sesion(text) returns jsonb language sql as
     $$select jsonb_build_object('u',$1,'r','OPP','iat_poi',1)$$;
   create function poi_prueba.roles_perfil(text) returns jsonb language sql as
     $$select jsonb_build_object('rol_poi',$1,'centros_poi','["DAAS","OTRA"]'::jsonb)$$;
   create function poi_prueba.roles_accion(text,text,text) returns bool language sql as $$select $2='datos'$$;
   create function poi_prueba.roles_centro(jsonb,text) returns text language sql as $$select $2$$;
   create function poi_prueba.t(text) returns text language sql as $$select $1$$;
   create function poi_prueba.t(text,int) returns text language sql as $$select left($1,$2)$$;
   create function poi_prueba.datos(jsonb,text,int) returns jsonb language sql as
     $$select jsonb_build_object('ok',true,'sesion',jsonb_build_object('rol',$1->>'r'),'periodo',jsonb_build_object('anio_ini',$3),'cc',$2)$$;
   create function poi_prueba.versiones(int) returns jsonb language sql as $$select '[]'::jsonb$$;
   create function poi_prueba.datos_ext(jsonb,text,int) returns jsonb language sql as
     $$select $1 || jsonb_build_object('plan',(select jsonb_agg(jsonb_build_object('cc',c,'estado','OK','id_ao',c,'codigo','1'))
         from unnest(array['DAAS','OTRA']) c where $2='' or $2=c))$$;
   create function poi_prueba.cert_ext(jsonb,jsonb,text,int) returns jsonb language sql as $$select $1$$;
   create function poi_prueba.altas_ext(jsonb,jsonb,text,int) returns jsonb language sql as $$select $1$$;
 `);
 const actual=sql('supabase/funciones/api.sql');
 const previo=actual.replaceAll("('ADMIN','JEFE_OPP','JEFE_UPO')","('JEFE_OPP','JEFE_UPO')");
 const migracion=sql('Instalacion_admin_plan_gestion.sql');
 await db.exec(previo);
 const leer=async(rol,cc='DAAS')=>(await db.query('select poi_prueba.api($1::jsonb) r',
   [{accion:'datos',token:rol,cc,periodo:'2027'}])).rows[0].r;
 const definicion=async()=>(await db.query("select pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure) d")).rows[0].d;
 const antes=await definicion();
 assert.equal((await leer('ADMIN')).accesos_poi.plan_gestion,false);
 await db.exec(migracion);
 const despues=await definicion();
 assert.equal(despues.replaceAll("('ADMIN','JEFE_OPP','JEFE_UPO')","('JEFE_OPP','JEFE_UPO')"),antes);
 await db.exec(migracion);
 assert.equal(await definicion(),despues);
 for(const rol of ['ADMIN','UNIDAD','SEC_UPO','SEC_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP']){
   const r=await leer(rol), permitido=['ADMIN','JEFE_OPP','JEFE_UPO'].includes(rol);
   assert.equal(r.accesos_poi.plan_gestion,permitido,rol);
   assert.equal(Object.hasOwn(r,'plan'),permitido,rol);
   if(permitido)assert.deepEqual(r.plan.map(f=>f.cc),['DAAS']);
 }
 assert.deepEqual((await leer('ADMIN','')).plan.map(f=>f.cc),['DAAS','OTRA']);
 await db.exec("create or replace function poi_prueba.roles_habilitados() returns bool language sql as $$select false$$");
 assert.equal((await leer('ADMIN')).accesos_poi.plan_gestion,false);
 assert(!Object.hasOwn(await leer('ADMIN'),'plan'));
 await db.exec(previo.replace("jsonb_build_object('plan_gestion',v2", "jsonb_build_object('plan_gestion',false and v2"));
 const inesperada=await definicion();
 await assert.rejects(db.exec(migracion),/No se aplicaron cambios/);
 assert.equal(await definicion(),inesperada);
 console.log('Plan de Gestión: 8 roles, ámbito ADMIN, migración idempotente y API inesperada sin modificar.');
} finally { await db.close(); }
