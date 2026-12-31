-- Solicitud de acceso al POI (POI de prueba). Re-ejecutable. No crea cuentas al instalar.
-- La persona se registra sin sesión; queda PENDIENTE hasta que la OPP (ADMIN, UP o UPO) la aprueba. La cuenta nace al aprobar.
-- Datos personales: solo los devuelve acceso_revisar a los perfiles de la OPP. La contraseña se guarda cifrada (hash) y nunca se devuelve.
begin;
set local role poi_pruebas_dev;

create table if not exists poi_prueba.acceso_solicitud (
  id bigint generated always as identity primary key,
  nombres text not null, apellidos text not null, dni text not null, centro_costo text not null, condicion text not null,
  correo text not null, correo_personal text not null, celular text not null, funcion text not null, hash text not null,
  estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE', 'APROBADA', 'NO APROBADA')),
  motivo text, rol text, centros text[], creado timestamptz not null default now(), resuelto timestamptz, resuelto_por text);
create unique index if not exists acceso_pend_dni on poi_prueba.acceso_solicitud (dni) where estado = 'PENDIENTE';
create unique index if not exists acceso_pend_correo on poi_prueba.acceso_solicitud (correo) where estado = 'PENDIENTE';
revoke all on poi_prueba.acceso_solicitud from public;

-- Sin sesión: op 'centros' (solo códigos) o registro de la solicitud.
create or replace function poi_prueba.acceso_solicitar(p jsonb) returns jsonb
 language plpgsql set search_path to 'pg_catalog'
as $function$
declare
  nom text := regexp_replace(btrim(coalesce(p ->> 'nombres', '')), '\s+', ' ', 'g'); ape text := regexp_replace(btrim(coalesce(p ->> 'apellidos', '')), '\s+', ' ', 'g');
  doc text := btrim(coalesce(p ->> 'dni', '')); cen text := btrim(coalesce(p ->> 'centro', '')); con text := coalesce(p ->> 'condicion', '');
  ins text := lower(btrim(coalesce(p ->> 'correo', ''))); per text := lower(btrim(coalesce(p ->> 'correo_personal', '')));
  cel text := regexp_replace(coalesce(p ->> 'celular', ''), '\s', '', 'g'); fun text := coalesce(p ->> 'funcion', ''); cla text := coalesce(p ->> 'clave', ''); usr text; n bigint;
begin
  if not poi_prueba.roles_habilitados() then perform poi_prueba.falla('El registro de personas no está habilitado.'); end if;
  if p ->> 'op' = 'centros' then
    return jsonb_build_object('ok', true, 'centros', (select coalesce(jsonb_agg(c.codigo order by c.codigo), '[]') from poi_prueba.rol_poi_centro c where c.codigo not like '%(%'));
  end if;
  if length(nom) not between 2 and 60 or length(ape) not between 2 and 60 or (nom || ape) ~ '[[:cntrl:]<>0-9]' then perform poi_prueba.falla('Escribe tus nombres y apellidos.'); end if;
  if doc !~ '^[0-9]{8,9}$' then perform poi_prueba.falla('El DNI debe tener 8 dígitos (9 si es carné de extranjería).'); end if;
  if not exists (select 1 from poi_prueba.rol_poi_centro c where c.codigo = cen) then perform poi_prueba.falla('Elige tu centro de costo.'); end if;
  if con not in ('CAS', 'D. Leg. 728', 'Locación de servicios', 'Practicante o Secigra', 'Otra') then perform poi_prueba.falla('Elige tu condición laboral.'); end if;
  if ins <> '' and (length(ins) > 100 or ins !~ '^[a-z0-9][a-z0-9._-]*@atu\.gob\.pe$') then perform poi_prueba.falla('El correo institucional debe terminar en @atu.gob.pe. Si no tienes, déjalo vacío.'); end if;
  if length(per) > 100 or per !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' or per = ins then perform poi_prueba.falla('Escribe un correo personal válido, distinto del institucional.'); end if;
  usr := coalesce(nullif(ins, ''), per); -- El usuario es el correo institucional; si no tiene, el personal.
  if cel !~ '^9[0-9]{8}$' then perform poi_prueba.falla('El celular debe tener 9 dígitos y empezar con 9.'); end if;
  if not (fun in ('UNIDAD', 'JEFE_UO') or (cen = 'UP' and fun in ('SEC_UP', 'JEFE_UP')) or (cen = 'UPO' and fun in ('SEC_UPO', 'JEFE_UPO')) or (cen = 'OPP' and fun = 'JEFE_OPP')) then
    perform poi_prueba.falla('Elige tu función en el POI.');
  end if;
  if length(cla) not between 10 and 128 or btrim(cla) = '' or strpos(cla, doc) > 0 then perform poi_prueba.falla('La contraseña debe tener al menos 10 caracteres y no incluir tu DNI.'); end if;
  if coalesce((p -> 'acepta') = 'true'::jsonb, false) is not true then perform poi_prueba.falla('Marca la casilla sobre el uso de tus datos.'); end if;
  perform pg_advisory_xact_lock(hashtext('poi_prueba.acceso_solicitar'));
  if (select count(*) from poi_prueba.acceso_solicitud where creado > now() - interval '1 hour') >= 60 then perform poi_prueba.falla('Se recibieron muchas solicitudes. Inténtalo dentro de una hora.'); end if;
  if exists (select 1 from poi_prueba.usuario u where lower(u.usuario) = usr)
     or exists (select 1 from poi_prueba.acceso_solicitud a where a.estado = 'PENDIENTE' and (a.dni = doc or a.correo = usr))
     or exists (select 1 from poi_prueba.acceso_solicitud a join poi_prueba.usuario u on u.usuario = a.correo where a.estado = 'APROBADA' and a.dni = doc and u.activo) then
    perform poi_prueba.falla('Ya hay una solicitud o una cuenta con ese correo o DNI. Comunícate con la OPP.');
  end if;
  insert into poi_prueba.acceso_solicitud (nombres, apellidos, dni, centro_costo, condicion, correo, correo_personal, celular, funcion, hash)
  values (nom, ape, doc, cen, con, usr, per, cel, fun, poi_prueba.hash(usr, cla)) returning id into n;
  return jsonb_build_object('ok', true, 'numero', 'ACC-' || lpad(n::text, 4, '0'));
end $function$;

-- Mensaje al intentar ingresar. Solo responde con la contraseña correcta de la solicitud.
create or replace function poi_prueba.acceso_estado(cuenta text, clave text) returns text
 language sql stable set search_path to 'pg_catalog'
as $function$
  select case when a.hash <> poi_prueba.hash(a.correo, coalesce(clave, '')) then null
              when a.estado = 'PENDIENTE' then 'Tu solicitud ACC-' || lpad(a.id::text, 4, '0') || ' está pendiente de aprobación de la OPP.'
              when a.estado = 'NO APROBADA' then 'Tu solicitud ACC-' || lpad(a.id::text, 4, '0') || ' no fue aprobada: ' || a.motivo || ' Puedes enviar una nueva.' end
    from poi_prueba.acceso_solicitud a where a.correo = cuenta order by a.id desc limit 1
$function$;

-- ¿Puede este perfil ver y resolver la solicitud? ADMIN: todas. Jefaturas UP/UPO: unidades. Sectoristas: unidades de sus centros.
create or replace function poi_prueba.acceso_ambito(rol_poi text, perfil jsonb, cc text, rol text) returns boolean
 language sql immutable set search_path to 'pg_catalog'
as $function$
  select coalesce(rol_poi = 'ADMIN' or (rol in ('UNIDAD', 'JEFE_UO') and (rol_poi in ('JEFE_UP', 'JEFE_UPO') or (rol_poi in ('SEC_UP', 'SEC_UPO') and (perfil -> 'centros_poi') ? cc))), false)
$function$;

create or replace function poi_prueba.acceso_revisar(actor text, rol_poi text, perfil jsonb, p jsonb) returns jsonb
 language plpgsql set search_path to 'pg_catalog'
as $function$
declare a poi_prueba.acceso_solicitud; op text := coalesce(p ->> 'op', 'listar'); r text := p ->> 'rol'; c text := btrim(coalesce(p ->> 'centro', '')); cs text[]; mot text;
begin
  if coalesce(rol_poi, '') not in ('ADMIN', 'JEFE_UP', 'JEFE_UPO', 'SEC_UP', 'SEC_UPO') then perform poi_prueba.falla('Las solicitudes de acceso las atiende la OPP.'); end if;
  if op = 'listar' then
    return jsonb_build_object('ok', true, 'solicitudes', coalesce((select jsonb_agg(jsonb_build_object('numero', 'ACC-' || lpad(q.id::text, 4, '0'), 'nombres', q.nombres, 'apellidos', q.apellidos,
        'dni', q.dni, 'cc', q.centro_costo, 'condicion', q.condicion, 'correo', q.correo, 'correo_personal', q.correo_personal, 'celular', q.celular, 'funcion', q.funcion, 'estado', q.estado,
        'motivo', q.motivo, 'rol', q.rol, 'centros', q.centros, 'fecha', to_char(q.creado at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'),
        'resuelto', to_char(q.resuelto at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), 'por', q.resuelto_por) order by q.estado = 'PENDIENTE' desc, case when q.estado = 'PENDIENTE' then q.id end, q.resuelto desc)
      from (select * from poi_prueba.acceso_solicitud z where poi_prueba.acceso_ambito(rol_poi, perfil, z.centro_costo, coalesce(z.rol, z.funcion))
             order by z.estado = 'PENDIENTE' desc, z.id desc limit 200) q), '[]'));
  end if;
  if op not in ('aprobar', 'noAprobar') then perform poi_prueba.falla('Operación no reconocida.'); end if;
  if coalesce(p ->> 'numero', '') !~ '^ACC-[0-9]{4,12}$' then perform poi_prueba.falla('No se encontró la solicitud.'); end if;
  perform 1 from poi_prueba.rol_poi_config where unica for update;
  select * into a from poi_prueba.acceso_solicitud z where z.id = substr(p ->> 'numero', 5)::bigint for update;
  if a.id is null or not poi_prueba.acceso_ambito(rol_poi, perfil, a.centro_costo, a.funcion) then perform poi_prueba.falla('No se encontró la solicitud.'); end if;
  if a.estado <> 'PENDIENTE' then perform poi_prueba.falla('La solicitud ya fue atendida.'); end if;
  if op = 'noAprobar' then
    mot := btrim(coalesce(p ->> 'motivo', ''));
    if length(mot) not between 10 and 300 then perform poi_prueba.falla('Escribe el motivo para la persona (de 10 a 300 caracteres).'); end if;
    if mot !~ '[.!?]$' then mot := mot || '.'; end if;
    update poi_prueba.acceso_solicitud z set estado = 'NO APROBADA', motivo = mot, resuelto = clock_timestamp(), resuelto_por = actor where z.id = a.id;
    return jsonb_build_object('ok', true, 'estado', 'NO APROBADA');
  end if;
  if r is null or r not in ('UNIDAD', 'JEFE_UO', 'SEC_UPO', 'SEC_UP', 'JEFE_OPP', 'JEFE_UPO', 'JEFE_UP') or not poi_prueba.acceso_ambito(rol_poi, perfil, c, r) then
    perform poi_prueba.falla('No puedes otorgar ese rol o ese centro de costo.');
  end if;
  if r in ('UNIDAD', 'JEFE_UO') then cs := array[c];
  elsif r in ('SEC_UPO', 'SEC_UP') then
    if jsonb_typeof(p -> 'centros') is distinct from 'array' then perform poi_prueba.falla('Marca los centros de costo del sectorista.'); end if;
    select coalesce(array_agg(distinct v order by v), '{}') into cs from jsonb_array_elements_text(p -> 'centros') v;
    if cardinality(cs) = 0 then perform poi_prueba.falla('Marca los centros de costo del sectorista.'); end if;
  else cs := '{}'; end if;
  if exists (select 1 from unnest(cs) v where not exists (select 1 from poi_prueba.rol_poi_centro k where k.codigo = v)) then perform poi_prueba.falla('El centro de costo no está en el catálogo.'); end if;
  if exists (select 1 from poi_prueba.usuario u where lower(u.usuario) = a.correo) then perform poi_prueba.falla('Ya existe una cuenta con ese correo.'); end if;
  insert into poi_prueba.usuario (usuario, nombre, centro_costo, organo, rol, hash, activo) values (a.correo, a.nombres || ' ' || a.apellidos, '', '', 'AREA', a.hash, true);
  insert into poi_prueba.rol_poi_usuario (usuario, rol, centros) values (a.correo, r, cs);
  insert into poi_prueba.rol_poi_auditoria (actor, usuario, nuevo)
  values (actor, a.correo, jsonb_build_object('evento', 'crear_usuario', 'solicitud', p ->> 'numero', 'rol', r, 'centros', cs, 'activo', true));
  update poi_prueba.acceso_solicitud z set estado = 'APROBADA', rol = r, centros = cs, resuelto = clock_timestamp(), resuelto_por = actor where z.id = a.id;
  return jsonb_build_object('ok', true, 'estado', 'APROBADA', 'usuario', a.correo);
end $function$;

-- Suma las solicitudes pendientes a «Alertas de hoy», sin datos personales.
create or replace function poi_prueba.acceso_alertas(j jsonb, rol_poi text, perfil jsonb, cc text) returns jsonb
 language sql stable set search_path to 'pg_catalog'
as $function$
  select case when coalesce(rol_poi, '') not in ('ADMIN', 'JEFE_UP', 'JEFE_UPO', 'SEC_UP', 'SEC_UPO') then j else j || jsonb_build_object('alertas', (j -> 'alertas') || coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', 'acceso', 'cc', a.centro_costo, 'id', 'ACC-' || lpad(a.id::text, 4, '0'), 'd', x.d, 'f', case when x.d >= 5 then 1 end)) order by a.id)
      from poi_prueba.acceso_solicitud a cross join lateral (select (now() at time zone 'America/Lima')::date - (a.creado at time zone 'America/Lima')::date d) x
     where a.estado = 'PENDIENTE' and poi_prueba.acceso_ambito(rol_poi, perfil, a.centro_costo, a.funcion)
       and (rol_poi <> 'ADMIN' or coalesce(cc, '') = '' or a.centro_costo = cc)), '[]'::jsonb)) end
$function$;

do $do$
declare r text; f regprocedure; d text; x record;
begin
  foreach f in array array['poi_prueba.acceso_solicitar(jsonb)', 'poi_prueba.acceso_estado(text,text)', 'poi_prueba.acceso_ambito(text,jsonb,text,text)',
    'poi_prueba.acceso_revisar(text,text,jsonb,jsonb)', 'poi_prueba.acceso_alertas(jsonb,text,jsonb,text)']::regprocedure[] loop
    execute format('revoke all on function %s from public', f);
    for r in select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role') loop execute format('revoke all on function %s from %I', f, r); end loop;
  end loop;
  for x in select * from (values
    ('poi_prueba.api(jsonb)', $q$  s := poi_prueba.sesion(p ->> 'token');$q$, $q$  if accion = 'solicitarAcceso' then return poi_prueba.acceso_solicitar(p); end if;
  s := poi_prueba.sesion(p ->> 'token');$q$, 'acceso_solicitar'),
    ('poi_prueba.api(jsonb)', $q$    rol_poi := perfil->>'rol_poi';$q$, $q$    rol_poi := perfil->>'rol_poi';
    if accion = 'accesoSolicitudes' then return poi_prueba.acceso_revisar(s->>'u', rol_poi, perfil, p); end if;$q$, 'acceso_revisar'),
    ('poi_prueba.api(jsonb)', $q$return poi_prueba.alertas_poi(s, cc, per);$q$, $q$return poi_prueba.acceso_alertas(poi_prueba.alertas_poi(s, cc, per), rol_poi, perfil, cc);$q$, 'acceso_alertas'),
    ('poi_prueba.login(jsonb)', $q$    insert into poi_prueba.bitacora (usuario, accion, detalle) values (nombre_u, 'login_fallido', null);$q$,
     $q$    if u.usuario is null and poi_prueba.acceso_estado(nombre_u, p ->> 'clave') is not null then
      return jsonb_build_object('ok', false, 'error', poi_prueba.acceso_estado(nombre_u, p ->> 'clave'));
    end if;
    insert into poi_prueba.bitacora (usuario, accion, detalle) values (nombre_u, 'login_fallido', null);$q$, 'acceso_estado')) v(fn, de, a, marca) loop
    d := pg_get_functiondef(x.fn::regprocedure);
    if strpos(d, x.marca) > 0 then continue; end if;
    if length(d) - length(replace(d, x.de, '')) <> length(x.de) then raise exception '% cambió: revisar %', x.fn, x.marca; end if;
    execute replace(d, x.de, x.a);
  end loop;
end $do$;
commit;
