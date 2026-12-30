import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec(`
create schema poi_prueba;
create table poi_prueba.periodo(anio_ini int primary key,estado text);
insert into poi_prueba.periodo values(2027,'VIGENTE'),(2028,'CERRADO');
create table poi_prueba.nmp(numero text,centro_costo text,periodo int,estado text,fecha date,credito numeric,solicitante text);
insert into poi_prueba.nmp values
 ('N-1','DAAS',2027,'EN REVISIÓN',current_date,600,'Unidad'),
 ('N-2','OTRA',2027,'EN REVISIÓN',current_date,900,'Otra'),
 ('N-3','DAAS',2028,'EN REVISIÓN',current_date,800,'Unidad'),
 ('N-4','DAAS',2027,'EN REVISIÓN',current_date,11,'Unidad'),
 ('N-4','OTRA',2027,'EN REVISIÓN',current_date,11,'Otra');
create table poi_prueba.cert(id int primary key,numero text,centro_costo text,periodo int,estado text);
insert into poi_prueba.cert values(1,'C-1','DAAS',2027,'ENVIADO'),(2,'C-2','OTRA',2027,'ENVIADO'),(3,'C-3','DAAS',2027,'POR DERIVAR');
create function poi_prueba.t(v text, m int default 1000) returns text language sql as $$select left(btrim(v),m)$$;
create function poi_prueba.falla(v text) returns void language plpgsql as $$ begin raise exception '%',v; end $$;
create function poi_prueba.nmp_avisos(v text) returns jsonb language sql as $$select '[]'::jsonb$$;
create function poi_prueba.cert_json(w text,p int) returns jsonb language sql as $$
 select coalesce(jsonb_agg(jsonb_build_object('numero',numero,'cc',centro_costo,'estado',estado)),'[]'::jsonb)
 from poi_prueba.cert where centro_costo=w and periodo=p$$;
create function poi_prueba.resolver_nmp(s jsonb,p jsonb) returns jsonb language sql as $$
 update poi_prueba.nmp set estado=p->>'estado' where numero=p->>'numero'
 returning jsonb_build_object('ok',true,'actor',s->>'u','interno',s->>'r')$$;
create function poi_prueba.resolver_cert(s jsonb,p jsonb) returns jsonb language sql as $$
 update poi_prueba.cert set estado=p->>'estado' where numero=p->>'numero'
 returning jsonb_build_object('ok',true,'actor',s->>'u','interno',s->>'r')$$;
create function poi_prueba.roles_accion(r text,a text,o text) returns boolean language sql as $$select a='enviarCert'$$;
create function poi_prueba.api(p jsonb) returns jsonb language plpgsql as $$
declare s jsonb:=jsonb_build_object('u','up.nominal','r','AREA');
 rol_poi text:=p->>'testRol'; cc text:='DAAS'; accion text:=p->>'accion'; per int; v2 bool:=true;
begin
    if accion not in ('reporteGerencial','sm1Datos','sm1Guardar','sm1Descargar','contribucionDatos','contribucionGuardar') and accion<>'corteMensual' and not poi_prueba.roles_accion(rol_poi, case when accion='borradorCert' then 'enviarCert' else accion end, p->>'op') then
      perform poi_prueba.falla('Sin permiso.');
    end if;
  per := case when coalesce(p ->> 'periodo', '') ~ '^\\d{4}$' then (p ->> 'periodo')::int else null end;
  return jsonb_build_object('ok',true);
end $$;
`);
const sql=readFileSync('Instalacion_bandeja_procesos.sql','utf8');
await db.exec(sql);await db.exec(sql);
const call=async (testRol,op,numero='',periodo=2027,accion='bandejaProcesos')=>(await db.query('select poi_prueba.api($1::jsonb) r',[{accion,testRol,op,numero,periodo,estado:'OBSERVADO'}])).rows[0].r;
const l=await call('SEC_UP','presupuesto');
assert.deepEqual(l.nmp.map(x=>x.numero),['N-1']);assert.deepEqual(l.cert.map(x=>x.numero),['C-1']);assert.equal(l.puedeAtender,true);
assert.equal((await call('JEFE_OPP','presupuesto')).puedeAtender,false);
await assert.rejects(call('SEC_UPO','resolverNMP','N-1'),/rol/);
await assert.rejects(call('JEFE_UP','resolverCert','C-1'),/rol/);
await assert.rejects(call('SEC_UP','resolverNMP','N-2'),/no disponible/);
await assert.rejects(call('SEC_UP','resolverNMP','N-4'),/no disponible/);
await assert.rejects(call('SEC_UP','resolverNMP','N-3',2028),/cerrado/);
await assert.rejects(call('SEC_UP','resolverCert','C-2'),/no disponible/);
await assert.rejects(call('SEC_UP','resolverCert','C-3'),/no disponible/);
assert.deepEqual(await call('SEC_UP','resolverNMP','N-1'),{ok:true,actor:'up.nominal',interno:'OPP'});
assert.deepEqual(await call('SEC_UP','resolverCert','C-1'),{ok:true,actor:'up.nominal',interno:'OPP'});
assert.equal((await call('UNIDAD','x','',2027,'borradorCert')).ok,true);
assert.equal((await call('SEC_UP','x','',2027,'corteMensual')).ok,true);
await assert.rejects(call('UNIDAD','presupuesto'),/Perfil/);
await db.close();
console.log('OK: centro y periodo delimitados, jefaturas sin escritura, flujo de certificación intacto');
