import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const db = await PGlite.create({extensions:{pgcrypto}});
const read = p => readFileSync(new URL(p,import.meta.url),'utf8');
await db.exec(`
 CREATE ROLE anon;
 CREATE SCHEMA poi_prueba;
 CREATE SCHEMA extensions;
 CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
 CREATE TABLE poi_prueba.usuario(usuario text PRIMARY KEY,nombre text NOT NULL,centro_costo text NOT NULL,
   organo text NOT NULL,rol text CHECK(rol IN ('AREA','OPP')),hash text NOT NULL,activo boolean NOT NULL,creado timestamptz DEFAULT now());
 CREATE TABLE poi_prueba.bitacora(usuario text,accion text,detalle text,fecha timestamptz DEFAULT now());
 CREATE TABLE poi_prueba.config(clave text PRIMARY KEY,valor text);
 INSERT INTO poi_prueba.config VALUES ('salt','fixture local salt'),('secret','fixture local signing'),('sesion_horas','1');
 CREATE TABLE poi_prueba.nmp(numero text,centro_costo text);
 CREATE FUNCTION poi_prueba.datos(s jsonb, cc text, per int) RETURNS jsonb LANGUAGE sql
   AS $$ SELECT jsonb_build_object('ok',true,'sesion',jsonb_build_object('rol',s->>'r','cc',cc),'periodo',jsonb_build_object('anio_ini',2027)) $$;
 CREATE FUNCTION poi_prueba.datos_ext(jsonb,text,int) RETURNS jsonb LANGUAGE sql AS 'select $1';
 CREATE FUNCTION poi_prueba.altas_ext(jsonb,jsonb,text,int) RETURNS jsonb LANGUAGE sql AS 'select $1';
 CREATE FUNCTION poi_prueba.cert_ext(jsonb,jsonb,text,int) RETURNS jsonb LANGUAGE sql AS 'select $1';
 CREATE FUNCTION poi_prueba.versiones(int) RETURNS jsonb LANGUAGE sql AS $$ SELECT '[]'::jsonb $$;
`);
await db.exec(read('./control.sql'));
for(const f of ['falla','cfg','hash','token','login','sesion','poi_api_prueba']) await db.exec(read('../funciones/'+f+'.sql'));
await db.exec(read('../../Instalacion_restablecer_claves.sql'));
await db.exec(read('../../Instalacion_permisos_contribucion.sql'));
await db.exec(read('../../Instalacion_alta_usuarios.sql'));
await db.exec(read('../../Instalacion_roles_asistentes.sql'));
await db.exec(`INSERT INTO poi_prueba.usuario(usuario,nombre,centro_costo,organo,rol,hash,activo)
 SELECT u,u,c,'',r,poi_prueba.hash(u,'ficticia-nominal-admin-lab'),true
 FROM (VALUES ('admin','','OPP'),('unidad','A','AREA'),('Existente','A','AREA')) v(u,c,r);`);
const rpc = async p => (await db.query('SELECT public.poi_api_prueba($1::jsonb) j',[JSON.stringify(p)])).rows[0].j;
const inicial='ficticia-cuenta-alta-local';
const login=(usuario,clave=inicial)=>rpc({accion:'login',usuario,clave});
const alta=(token,usuario='user.nuevo',rol='JEFE_OPP',centros=[],extra={})=>rpc({accion:'crearUsuario',token,usuario,nombre:'Persona de laboratorio',rol,centros,clave:inicial,...extra});
const legado=(await login('admin','ficticia-nominal-admin-lab')).token;
assert.equal((await alta(legado)).ok,false);
await db.exec("INSERT INTO poi_prueba.rol_poi_centro VALUES ('A'),('B'),('C'); SELECT poi_prueba.roles_activar('admin');");
const admin=(await login('admin','ficticia-nominal-admin-lab')).token;
const unidad=(await login('unidad','ficticia-nominal-admin-lab')).token;
assert.equal((await rpc({accion:'datos',token:admin})).crear_usuario_disponible,true);
assert.equal((await rpc({accion:'datos',token:unidad})).crear_usuario_disponible,false);
assert.equal((await alta(unidad, 'user.nuevo','JEFE_OPP',[],{actor:'admin',rol_actual:'ADMIN'})).ok,false);
assert.equal((await alta(admin, 'user.root','ADMIN')).ok,false);
assert.equal((await alta(admin, 'user.jefe','JEFE_UPO',['A'])).ok,false);
assert.equal((await alta(admin, 'user.sec','SEC_UP')).ok,false);
assert.equal((await alta(admin, 'user.sec','SEC_UPO',['fuera'])).ok,false);
assert.equal((await alta(admin, 'user.sec','SEC_UP',[null])).ok,false);
assert.equal((await alta(admin, 'user.sec','SEC_UP',['A'],{nombre:' '})).ok,false);
assert.equal((await alta(admin, 'user.sec','SEC_UP',['A'],{clave:'corta'})).ok,false);
assert.equal((await alta(admin, 'user.sec','SEC_UP',['A'],{clave:' '.repeat(16)})).ok,false);
assert.equal((await alta(admin, 'user@mal','JEFE_UP')).ok,false);
assert.equal((await alta(admin,'EXISTENTE','JEFE_OPP')).ok,false);
for(const [rol,ccs,lecturas] of [
 ['JEFE_OPP',[],['A','B','C']],['JEFE_UPO',[],['A','B','C']],['JEFE_UP',[],['A','B','C']],
 ['SEC_UPO',['B','A','B'],['A','B']],['SEC_UP',['C'],['C']],['ASIS_UPO',['A'],['A']],['ASIS_UP',['C'],['C']]
]){
 const usuario='lab.'+rol.toLowerCase();
 assert.deepEqual(await alta(admin,usuario,rol,ccs),{ok:true,usuario});
 assert.equal((await alta(admin,usuario.toUpperCase(),'SEC_UPO',['A'],{clave:'otra-credencial-ficticia'})).ok,false);
 const ingreso=await login(usuario);
 assert.equal(ingreso.ok,true);
 const data=await rpc({accion:'datos',token:ingreso.token});
 assert.equal(data.sesion.rol,rol);
 assert.deepEqual(data.centros,lecturas);
 assert.equal((await rpc({accion:'datos',token:ingreso.token,cc:'C'})).ok,lecturas.includes('C'));
 assert.equal((await alta(ingreso.token,'lab.otro')).ok,false);
 assert.equal((await rpc({accion:'guardarAO',token:ingreso.token})).ok,false);
 assert.equal((await rpc({accion:'exportar',token:ingreso.token})).ok,false);
}
const eventos=(await db.query("SELECT actor, anterior, nuevo FROM poi_prueba.rol_poi_auditoria WHERE nuevo->>'evento'='crear_usuario'")).rows;
assert.equal(eventos.length,7);
for(const e of eventos){assert.equal(e.actor,'admin');assert.deepEqual(Object.keys(e.nuevo).sort(),['activo','centros','evento','rol']);}
const cuenta=(await db.query("SELECT rol, centro_costo, hash FROM poi_prueba.usuario WHERE usuario='lab.jefe_opp'")).rows[0];
assert.match(cuenta.hash,/^[0-9a-f]{64}$/);
assert.equal(cuenta.rol,'AREA');
assert.equal(cuenta.centro_costo,'');
const vigente=(await login('lab.jefe_opp')).token;
await db.exec('UPDATE poi_prueba.rol_poi_config SET habilitado=false');
assert.equal((await login('lab.jefe_opp')).ok,false);
assert.equal((await rpc({accion:'datos',token:vigente})).relogin,true);
await db.exec('GRANT USAGE ON SCHEMA poi_prueba TO anon; SET ROLE anon');
await assert.rejects(db.query("SELECT poi_prueba.crear_usuario('{}','{}')"),/permission denied/);
await db.exec('RESET ROLE');
await db.close();
console.log('Alta nominal: RPC, siete perfiles, permisos, catálogo, duplicados, credencial, auditoría y bloqueo del modo legado conformes.');
