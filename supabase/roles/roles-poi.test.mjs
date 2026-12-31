import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const db = await PGlite.create({ extensions:{ pgcrypto } });
const f = (name) => readFileSync(new URL('../funciones/'+name+'.sql',import.meta.url),'utf8');
const test = (name, passed) => { assert.ok(passed,name); console.log('OK '+name); };
await db.exec(`
  create role anon;
  create schema poi_prueba;
  create schema extensions;
  create extension pgcrypto with schema extensions;
  create table poi_prueba.usuario (usuario text primary key,nombre text,centro_costo text not null,
    organo text,rol text check(rol in ('AREA','OPP')),hash text,activo boolean,creado timestamptz default now());
  create table poi_prueba.bitacora(usuario text,accion text,detalle text,fecha timestamptz default now());
  create table poi_prueba.config(clave text primary key,valor text);
  insert into poi_prueba.config values ('secret','fixture local'),('sesion_horas','1');
  create table poi_prueba.nmp(numero text,centro_costo text);
  insert into poi_prueba.nmp values('FICHA-B','B');
  create function poi_prueba.t(text) returns text language sql as 'select coalesce($1, '''')';
  create function poi_prueba.hash(text,text) returns text language sql as 'select $1 || chr(58) || $2';
  -- Simulaciones de funciones de negocio; sesión, login, política, router y RPC son reales.
  create function poi_prueba.datos(s jsonb, cc text, per int) returns jsonb language sql
    as $$ select jsonb_build_object('ok',true,'sesion',jsonb_build_object('rol',s->>'r','cc',cc),
    'aos',jsonb_build_array(jsonb_build_object('nombre',cc)),'periodo',jsonb_build_object('anio_ini',2027)) $$;
  create function poi_prueba.datos_ext(jsonb,text,int) returns jsonb language sql
    as $$ select $1 || jsonb_build_object('plan',jsonb_build_array(jsonb_build_object('centro',$2))) $$;
  create function poi_prueba.altas_ext(jsonb,jsonb,text,int) returns jsonb language sql as 'select $1';
  create function poi_prueba.cert_ext(jsonb,jsonb,text,int) returns jsonb language sql as $$ select $1 || '{"cert_visto":["externa"]}'::jsonb $$;
  create function poi_prueba.versiones(int) returns jsonb language sql as $$ select '[]'::jsonb $$;
  create function poi_prueba.exportar(jsonb,int) returns jsonb language sql as $$ select '{"ok":true}'::jsonb $$;
  create function poi_prueba.anexo_b4(jsonb,text,int) returns jsonb language sql as $$ select jsonb_build_object('ok',true,'centro',$2) $$;
  create function poi_prueba.per_activo() returns int language sql as 'select 2027';
  create function poi_prueba.enviar_alta(jsonb,text,jsonb) returns jsonb language sql as $$ select jsonb_build_object('ok',true,'centro',$2) $$;
  insert into poi_prueba.usuario(usuario,nombre,centro_costo,rol,hash,activo)
    select u,u,c,r,u||':nominal',true from (values
      ('admin','','OPP'),('otro_opp','','OPP'),('unidad','A','AREA'),('sector_u','A','AREA'),('sector_p','A','AREA'),
      ('j_uo','A','AREA'),('j_opp','A','AREA'),('j_upo','A','AREA'),('j_up','A','AREA')) q(u,c,r);
`);
await db.exec(readFileSync(new URL('./control.sql',import.meta.url),'utf8'));
await db.exec(`create function poi_prueba.acceso_estado(text,text) returns text language sql as $$ select null::text $$`); // sin solicitudes de acceso en esta prueba
for(const name of ['falla','cfg','token','login','sesion','poi_api_prueba']) await db.exec(f(name));
await db.exec(readFileSync(new URL('../../Instalacion_restablecer_claves.sql',import.meta.url),'utf8'));
await db.exec(readFileSync(new URL('../../Instalacion_permisos_contribucion.sql',import.meta.url),'utf8'));
for(let i=0;i<2;i++) await db.exec(readFileSync(new URL('../../Instalacion_roles_asistentes.sql',import.meta.url),'utf8'));
const rpc = async p => (await db.query('select public.poi_api_prueba($1::jsonb) as j',[JSON.stringify(p)])).rows[0].j;
const login = async usuario => rpc({accion:'login',usuario,clave:'nominal'});
const {token: anterior} = await login('admin');
test('Instalación inactiva conserva sesión OPP', (await rpc({accion:'datos',token:anterior})).sesion.rol==='OPP');
await db.exec("insert into poi_prueba.rol_poi_centro values ('A'),('B'),('C'); select poi_prueba.roles_activar('admin');");
test('El cliente legado no recibe el Plan ni puede gestionar usuarios', !('plan' in await rpc({accion:'datos',token:anterior})) && !(await rpc({accion:'usuarios',token:anterior})).ok);
test('La activación exige un nuevo inicio de sesión', (await rpc({accion:'datos',token:anterior})).relogin===true);
const {token: admin} = await login('admin');
const asignar = (usuario,rol,centros=[],activo=true) => rpc({accion:'guardarRol',token:admin,usuario,rol,centros,activo});
test('Admin tiene panel y listado con catálogo acotado', (await rpc({accion:'datos',token:admin})).sesion.rol==='ADMIN' &&
  (await rpc({accion:'usuarios',token:admin})).centros.join(',')==='A,B,C');
test('No se convierte el OPP anterior en administrador automáticamente', (await login('otro_opp')).ok===false);
test('No se permite quitar el propio acceso ADMIN', (await asignar('admin','JEFE_OPP')).ok===false);
test('No se aceptan centros ajenos al catálogo', (await asignar('unidad','UNIDAD',['SIN_CATALOGO'])).ok===false);
const {token:unidad} = await login('unidad');
test('Unidad sólo recibe su centro y no certificaciones transversales', (await rpc({accion:'datos',token:unidad})).sesion.cc==='A' &&
  !('cert_visto' in (await rpc({accion:'datos',token:unidad}))));
test('ADMIN y UNIDAD no reciben los datos del Plan', !('plan' in await rpc({accion:'datos',token:admin})) && !('plan' in await rpc({accion:'datos',token:unidad})));
test('La unidad conserva sus altas', (await rpc({accion:'enviarAlta',token:unidad,cc:'A'})).centro==='A');
test('No se habilita administración ni descarga institucional a la unidad', (await rpc({accion:'exportar',token:unidad})).ok===false &&
  (await rpc({accion:'usuarios',token:unidad})).ok===false);
test('Los anexos y reportes mantienen alcance de la sesión', (await rpc({accion:'nmpAnexos',token:unidad,numero:'FICHA-B'})).ok===false &&
 (await rpc({accion:'anexoB4',token:unidad,cc:'A'})).centro==='A' &&
 (await rpc({accion:'anexoB4',token:unidad,cc:'B'})).ok===false);
for(const [u,r,centros,lee] of [['sector_u','SEC_UPO',['A','B'],'B'],['sector_p','SEC_UP',['B'],'B'],['j_uo','JEFE_UO',['A'],'A'],
 ['sector_u','ASIS_UPO',['A','B'],'B'],['sector_p','ASIS_UP',['B'],'B'],
 ['j_opp','JEFE_OPP',[],'C'],['j_upo','JEFE_UPO',[],'C'],['j_up','JEFE_UP',[],'C']]) {
  assert.equal((await asignar(u,r,centros)).ok,true);
  const {token} = await login(u);
  const datos = await rpc({accion:'datos',token,cc:lee});
  test(r+' conserva lectura y no puede modificar fichas',datos.sesion.rol===r && datos.sesion.cc===lee &&
   !(await rpc({accion:'enviarAlta',token,cc:lee})).ok && !(await rpc({accion:'guardarRol',token,usuario:u,rol:'ADMIN',centros:[],activo:true})).ok);
  const vePlan=['JEFE_OPP','JEFE_UPO'].includes(r);
  test(r+' coincide con la política Plan', ('plan' in datos)===vePlan && datos.accesos_poi.plan_gestion===vePlan && (!vePlan || datos.plan[0].centro===lee));
  if (centros.length) assert.equal((await rpc({accion:'datos',token,cc:'C'})).ok,false);
}
assert.equal((await asignar('otro_opp','ADMIN2')).ok,true);
const {token:suplente}=await login('otro_opp');
const comoSuplente=(usuario,rol,centros=[],activo=true)=>rpc({accion:'guardarRol',token:suplente,usuario,rol,centros,activo});
test('Administrador 2 administra las unidades', (await rpc({accion:'datos',token:suplente})).sesion.rol==='ADMIN' &&
  (await rpc({accion:'exportar',token:suplente})).ok && (await comoSuplente('j_up','JEFE_UP')).ok);
test('Administrador 2 no nombra ni cambia administradores', !(await comoSuplente('admin','JEFE_OPP')).ok && !(await comoSuplente('admin','ADMIN',[],false)).ok &&
  !(await comoSuplente('j_up','ADMIN2')).ok && !(await comoSuplente('otro_opp','ADMIN')).ok);
test('El principal retira al Administrador 2', (await asignar('otro_opp','JEFE_OPP')).ok && (await rpc({accion:'datos',token:suplente})).relogin===true);
const claveNueva='clave-ficticia-pruebas-locales';
const reinicio=(token,usuario,nueva=claveNueva)=>rpc({accion:'restablecerClave',token,usuario,nueva});
test('El reinicio se anuncia solo al administrador', (await rpc({accion:'datos',token:admin})).restablecer_disponible===true &&
  (await rpc({accion:'datos',token:unidad})).restablecer_disponible===false);
test('Unidad no puede restablecer claves', (await reinicio(unidad,'unidad')).ok===false);
test('No restablece a otro administrador ni acepta clave corta', (await reinicio(admin,'admin')).ok===false &&
  (await reinicio(admin,'unidad','corta')).ok===false);
test('El administrador restablece una cuenta activa', (await reinicio(admin,'j_uo')).ok===true);
const {token:previoReset}=await login('unidad');
test('Restablecer invalida la sesión previa', (await reinicio(admin,'unidad')).ok===true &&
  (await rpc({accion:'datos',token:previoReset})).relogin===true);
test('Clave anterior rechazada; nueva autentica', !(await login('unidad')).ok &&
  (await rpc({accion:'login',usuario:'unidad',clave:claveNueva})).ok);
test('Auditoría sin credenciales', (await db.query("select nuevo from poi_prueba.rol_poi_auditoria where usuario='unidad' and nuevo->>'evento'='restablecer_clave'")).rows[0].nuevo.evento==='restablecer_clave');
const loginModificado=()=>rpc({accion:'login',usuario:'unidad',clave:claveNueva});
test('El cambio de asignación invalida la sesión anterior', (await asignar('unidad','UNIDAD',['B'])).ok &&
  (await rpc({accion:'datos',token:unidad})).relogin && (await rpc({accion:'datos',token:(await loginModificado()).token})).sesion.cc==='B');
test('Cuenta desactivada no inicia sesión', (await asignar('unidad','UNIDAD',['B'],false)).ok && (await loginModificado()).ok===false);
test('Quedó rastro de los cambios sin hashes', (await db.query('select count(*) n from poi_prueba.rol_poi_auditoria')).rows[0].n>=9);
test('La descarga completa se conserva sólo para ADMIN', (await rpc({accion:'exportar',token:admin})).ok);
await db.exec('grant usage on schema poi_prueba to anon; set role anon');
await assert.rejects(db.query('select poi_prueba.roles_listar()'),/permission denied/);
await db.exec('reset role;');
await db.close();
