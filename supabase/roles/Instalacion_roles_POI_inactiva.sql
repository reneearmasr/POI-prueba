BEGIN;
-- Fase 1: sólo usuarios existentes; la instalación no activa el cambio.
create table poi_prueba.rol_poi_usuario (
  usuario text primary key references poi_prueba.usuario(usuario) on delete cascade,
  rol text not null check (rol in ('ADMIN','UNIDAD','SEC_UPO','SEC_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP')),
  centros text[] not null default '{}',
  revision timestamptz not null default clock_timestamp(),
  check (array_position(centros, null) is null),
  check (case when rol in ('UNIDAD','JEFE_UO') then cardinality(centros)=1
              when rol in ('SEC_UPO','SEC_UP') then cardinality(centros)>0
              else cardinality(centros)=0 end)
);
create table poi_prueba.rol_poi_config (
  unica boolean primary key default true check (unica),
  habilitado boolean not null default false
);
insert into poi_prueba.rol_poi_config default values;
create table poi_prueba.rol_poi_centro (
  codigo text primary key check (codigo = btrim(codigo) and codigo not in ('','*') and codigo not like 'via:%')
);
create table poi_prueba.rol_poi_auditoria (
  fecha timestamptz not null default clock_timestamp(),
  actor text not null, usuario text not null, anterior jsonb, nuevo jsonb not null
);

create function poi_prueba.roles_habilitados() returns boolean language sql stable
set search_path = pg_catalog as $$
  select coalesce((select habilitado from poi_prueba.rol_poi_config where unica), false)
$$;

-- Catálogo interno, no constituye un padrón oficial ATU. La activación exige su validación.
create function poi_prueba.roles_centros(rol_poi text, asignados text[]) returns text[] language sql stable
set search_path = pg_catalog as $$
  select coalesce(array_agg(codigo order by codigo), '{}'::text[])
  from poi_prueba.rol_poi_centro
  where rol_poi in ('ADMIN','JEFE_OPP','JEFE_UPO','JEFE_UP') or codigo = any(asignados)
$$;

create function poi_prueba.roles_perfil(identidad text) returns jsonb language sql stable
set search_path = pg_catalog as $$
  select jsonb_build_object('rol_poi',coalesce(a.rol,case when u.rol='AREA' then 'UNIDAD' end),
     'centros_poi', poi_prueba.roles_centros(
       coalesce(a.rol,case when u.rol='AREA' then 'UNIDAD' end), coalesce(a.centros,array[u.centro_costo])))
    from poi_prueba.usuario u left join poi_prueba.rol_poi_usuario a using(usuario)
   where u.usuario=identidad and u.activo
$$;

create function poi_prueba.roles_centro(perfil jsonb, solicitado text) returns text language plpgsql stable
set search_path = pg_catalog as $$
declare rol_poi text := perfil->>'rol_poi'; cc text := coalesce(solicitado,'');
begin
  if rol_poi is null or rol_poi not in ('ADMIN','UNIDAD','SEC_UPO','SEC_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP') then
    perform poi_prueba.falla('Tu cuenta no tiene un rol asignado.');
  end if;
  if cc = '' and rol_poi = 'ADMIN' then return ''; end if;
  if cc = '' then cc := perfil->'centros_poi'->>0; end if;
  if cc is null or not coalesce((perfil->'centros_poi') ? cc,false) then
    perform poi_prueba.falla('El centro de costo no pertenece a tu ámbito.');
  end if;
  return cc;
end $$;

-- Permisos explícitos. Los sectoristas consultan: sus facultades de revisión siguen pendientes.
create function poi_prueba.roles_accion(rol_poi text, accion text, op text) returns boolean language sql immutable
set search_path = pg_catalog as $$
  select coalesce(
    case when rol_poi = 'ADMIN' then true
         when rol_poi in ('UNIDAD','SEC_UPO','SEC_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP') then
          accion in ('datos','nmpAnexos','historial','seguimiento','segRecursos','alertasPoi','cmn','cmnPOI','anexoB4','contenidoMinimo')
          or (rol_poi='UNIDAD' and (accion in ('guardarAO','guardarAOI','crearMeta','crearActividad','codigoAOI','eliminarNueva','enviarAlta','enviarNMP','enviarCert')
                or (accion='registro' and op='enviar')))
          or (rol_poi='SEC_UP' and accion='confirmarSecFunc')
         else false end,false)
$$;

create function poi_prueba.roles_listar() returns jsonb language sql stable
set search_path = pg_catalog as $$
  select jsonb_build_object('ok',true,'centros',poi_prueba.roles_centros('ADMIN','{}'),'usuarios',
    coalesce(jsonb_agg(jsonb_build_object('usuario',u.usuario,'nombre',u.nombre,'cc',u.centro_costo,
      'rol',coalesce(a.rol,case when u.rol='AREA' then 'UNIDAD' else 'SIN ASIGNAR' end),
      'centros',coalesce(a.centros,case when u.rol='AREA' and exists(select 1 from poi_prueba.rol_poi_centro c where c.codigo=u.centro_costo)
                                  then array[u.centro_costo] else '{}'::text[] end),
      'activo',u.activo,'creado',to_char(u.creado at time zone 'America/Lima','DD/MM/YYYY')) order by u.usuario),'[]'))
  from poi_prueba.usuario u left join poi_prueba.rol_poi_usuario a using(usuario)
$$;

create function poi_prueba.roles_guardar(actor text, datos jsonb) returns jsonb language plpgsql
set search_path = pg_catalog as $$
declare cuenta text := btrim(coalesce(datos->>'usuario','')); rol_poi text := datos->>'rol';
  centros text[]; nuevo_activo boolean; anterior jsonb; registro poi_prueba.usuario; anterior_rol text;
begin
  -- Serializa los cambios, incluida la comprobación de que queda un administrador.
  perform 1 from poi_prueba.rol_poi_config where unica for update;
  if (poi_prueba.roles_perfil(actor)->>'rol_poi') is distinct from 'ADMIN' then
    perform poi_prueba.falla('Solo ADMIN puede cambiar permisos.');
  end if;
  if rol_poi is null or rol_poi not in ('ADMIN','UNIDAD','SEC_UPO','SEC_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP')
     or jsonb_typeof(datos->'activo') is distinct from 'boolean' or jsonb_typeof(datos->'centros') is distinct from 'array' then
    perform poi_prueba.falla('Indica rol, unidades y estado válidos.');
  end if;
  if exists(select 1 from jsonb_array_elements(datos->'centros') x where jsonb_typeof(x) <> 'string') then
    perform poi_prueba.falla('Indica códigos de centros válidos.');
  end if;
  select coalesce(array_agg(distinct btrim(x) order by btrim(x)),'{}') into centros
    from jsonb_array_elements_text(datos->'centros') x;
  nuevo_activo := (datos->>'activo')::boolean;
  if (rol_poi in ('UNIDAD','JEFE_UO') and cardinality(centros)<>1)
     or (rol_poi in ('SEC_UPO','SEC_UP') and cardinality(centros)=0)
     or (rol_poi in ('ADMIN','JEFE_OPP','JEFE_UPO','JEFE_UP') and cardinality(centros)<>0)
     or exists(select 1 from unnest(centros) x where not exists(select 1 from poi_prueba.rol_poi_centro c where c.codigo=x)) then
    perform poi_prueba.falla('La asignación de centros no corresponde al rol.');
  end if;
  select * into registro from poi_prueba.usuario u where u.usuario=cuenta for update;
  if not found then perform poi_prueba.falla('No existe la cuenta.'); end if;
  if cuenta=actor and (rol_poi<>'ADMIN' or not nuevo_activo) then
    perform poi_prueba.falla('No puedes quitar tu propio acceso de administrador.');
  end if;
  select a.rol, jsonb_build_object('rol',a.rol,'centros',a.centros,'activo',registro.activo)
    into anterior_rol, anterior from poi_prueba.rol_poi_usuario a where a.usuario=cuenta;
  if anterior is null then anterior := jsonb_build_object('rol',case when registro.rol='AREA' then 'UNIDAD' end,'centros',array[registro.centro_costo],'activo',registro.activo); end if;
  if anterior_rol='ADMIN' and (rol_poi<>'ADMIN' or not nuevo_activo) and not exists (
    select 1 from poi_prueba.rol_poi_usuario a join poi_prueba.usuario u using(usuario)
    where a.rol='ADMIN' and u.activo and a.usuario<>cuenta
  ) then perform poi_prueba.falla('Debe quedar al menos un administrador activo.'); end if;
  insert into poi_prueba.rol_poi_usuario(usuario,rol,centros) values(cuenta,rol_poi,centros)
    on conflict(usuario) do update set rol=excluded.rol,centros=excluded.centros,revision=clock_timestamp();
  update poi_prueba.usuario u set activo=nuevo_activo where u.usuario=cuenta;
  insert into poi_prueba.rol_poi_auditoria(actor,usuario,anterior,nuevo)
    values(actor,cuenta,anterior,jsonb_build_object('rol',rol_poi,'centros',centros,'activo',nuevo_activo));
  return jsonb_build_object('ok',true);
end $$;

-- Sólo el propietario puede invocarla; requiere validar el catálogo y nombrar un ADMIN.
create function poi_prueba.roles_activar(administrador text) returns void language plpgsql
set search_path = pg_catalog as $$
begin
  perform 1 from poi_prueba.rol_poi_config where unica for update;
  if poi_prueba.roles_habilitados() then perform poi_prueba.falla('Los roles ya están activos.'); end if;
  if not exists(select 1 from poi_prueba.usuario u where u.usuario=administrador and u.activo and u.rol='OPP')
     or not exists(select 1 from poi_prueba.rol_poi_centro) then
    perform poi_prueba.falla('Indica una cuenta OPP activa y valida el catálogo antes de activar.');
  end if;
  if exists(select 1 from pg_roles r where r.rolname in ('anon','authenticated')
              and has_schema_privilege(r.oid, 'poi_prueba', 'USAGE')) then
    perform poi_prueba.falla('Revisa el acceso web directo al esquema antes de activar los roles.');
  end if;
  insert into poi_prueba.rol_poi_usuario(usuario,rol) values(administrador,'ADMIN');
  insert into poi_prueba.rol_poi_auditoria(actor,usuario,nuevo)
    values(current_user,administrador,jsonb_build_object('rol','ADMIN','centros','[]'::jsonb,'activo',true));
  update poi_prueba.rol_poi_config set habilitado=true where unica;
end $$;

revoke all on poi_prueba.rol_poi_usuario, poi_prueba.rol_poi_config, poi_prueba.rol_poi_centro, poi_prueba.rol_poi_auditoria from public;
revoke all on function poi_prueba.roles_habilitados(), poi_prueba.roles_centros(text,text[]), poi_prueba.roles_perfil(text),
  poi_prueba.roles_centro(jsonb,text), poi_prueba.roles_accion(text,text,text), poi_prueba.roles_listar(),
  poi_prueba.roles_guardar(text,jsonb), poi_prueba.roles_activar(text) from public;
do $$
declare miembro text;
begin
  foreach miembro in array array['anon','authenticated','service_role'] loop
    if exists(select 1 from pg_roles where rolname=miembro) then
      execute format('revoke all on poi_prueba.rol_poi_usuario, poi_prueba.rol_poi_config, poi_prueba.rol_poi_centro, poi_prueba.rol_poi_auditoria from %I',miembro);
      execute format('revoke all on function poi_prueba.roles_habilitados(), poi_prueba.roles_centros(text,text[]), poi_prueba.roles_perfil(text), poi_prueba.roles_centro(jsonb,text), poi_prueba.roles_accion(text,text,text), poi_prueba.roles_listar(), poi_prueba.roles_guardar(text,jsonb), poi_prueba.roles_activar(text) from %I',miembro);
    end if;
  end loop;
end $$;
-- poi_prueba.token(poi_prueba.usuario)
CREATE OR REPLACE FUNCTION poi_prueba.token(u poi_prueba.usuario)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
AS $function$
declare payload text;
begin
  payload := replace(encode(convert_to(jsonb_build_object(
      'u', u.usuario, 'cc', u.centro_costo, 'r', u.rol, 'n', u.nombre,
      'iat_poi', case when poi_prueba.roles_habilitados() then extract(epoch from clock_timestamp()) end,
      'exp', floor(extract(epoch from now()) * 1000 + poi_prueba.cfg('sesion_horas')::numeric * 3600000))::text, 'UTF8'), 'base64'), E'\n', '');
  return payload || '~' || encode(extensions.hmac(payload, poi_prueba.cfg('secret'), 'sha256'), 'hex');
end $function$;
-- poi_prueba.login(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.login(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare u poi_prueba.usuario; nombre_u text := lower(trim(coalesce(p ->> 'usuario', ''))); fallos int;
begin
  select count(*) into fallos from poi_prueba.bitacora
   where accion = 'login_fallido' and usuario = nombre_u and fecha > now() - interval '15 minutes';
  if fallos >= 8 then
    return jsonb_build_object('ok', false, 'error', 'Demasiados intentos fallidos. Espera 15 minutos o pide a OPP que restablezca tu contraseña.');
  end if;
  select * into u from poi_prueba.usuario where lower(usuario) = nombre_u;
  if not found or not u.activo or (u.hash <> poi_prueba.hash(u.usuario, coalesce(p ->> 'clave', '')) and (poi_prueba.roles_habilitados() or coalesce(poi_prueba.cfg('clave_unica'), '') <> poi_prueba.hash('clave-unica', coalesce(p ->> 'clave', '')))) then
    insert into poi_prueba.bitacora (usuario, accion, detalle) values (nombre_u, 'login_fallido', null);
    return jsonb_build_object('ok', false, 'error', 'Usuario o contraseña incorrectos.');
  end if;
  if poi_prueba.roles_habilitados() then
    perform poi_prueba.roles_centro(poi_prueba.roles_perfil(u.usuario), '');
  end if;
  insert into poi_prueba.bitacora (usuario, accion) values (u.usuario, 'login');
  return jsonb_build_object('ok', true, 'token', poi_prueba.token(u), 'usuario', u.usuario, 'nombre', u.nombre,
                            'centro_costo', u.centro_costo, 'rol', u.rol);
end $function$;
-- poi_prueba.api(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.api(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'poi_prueba', 'extensions', 'public'
AS $function$
declare accion text := coalesce(p ->> 'accion', ''); s jsonb; cc text; det text; r jsonb; per int; nue int; est text; perfil jsonb; rol_poi text; v2 boolean := poi_prueba.roles_habilitados();
begin
  if accion = 'ping' then insert into poi_prueba.latido(aos) select count(*) from poi_prueba.ao; return jsonb_build_object('ok', true, 'hora', now(), 'aos', (select count(*) from poi_prueba.ao)); end if;
  if accion = 'login' then return poi_prueba.login(p); end if;
  if accion = 'claveUnica' then
    if v2 then perform poi_prueba.falla('Usa una cuenta nominal.'); end if;
    if not exists (select 1 from poi_prueba.usuario where usuario = 'prueba.admin' and hash = poi_prueba.hash(usuario, coalesce(p ->> 'maestra', ''))) then return jsonb_build_object('ok', false, 'error', 'No autorizado.'); end if;
    if length(coalesce(p ->> 'clave', '')) < 10 then return jsonb_build_object('ok', false, 'error', 'La clave debe tener al menos 10 caracteres.'); end if;
    insert into poi_prueba.config(clave, valor) values ('clave_unica', poi_prueba.hash('clave-unica', p ->> 'clave')) on conflict (clave) do update set valor = excluded.valor;
    return jsonb_build_object('ok', true);
  end if;
  s := poi_prueba.sesion(p ->> 'token');
  if accion in ('cambiarClave', 'restablecerClave', 'nuevoPeriodo') then return jsonb_build_object('ok', false, 'error', 'No disponible en la copia de prueba.'); end if;
  if v2 then
    if s->>'iat_poi' is null or exists (
      select 1 from poi_prueba.rol_poi_usuario a
       where a.usuario=s->>'u' and extract(epoch from a.revision) > (s->>'iat_poi')::numeric
    ) then raise exception using errcode='PT401', message='Los permisos cambiaron. Vuelve a ingresar.'; end if;
    perfil := poi_prueba.roles_perfil(s->>'u');
    rol_poi := perfil->>'rol_poi';
    if not poi_prueba.roles_accion(rol_poi, accion, p->>'op') then
      perform poi_prueba.falla('Tu rol no permite esta operación.');
    end if;
    cc := poi_prueba.roles_centro(perfil, p->>'cc');
    -- Las funciones antiguas reciben un perfil interno; nunca se confía en un rol del cliente.
    s := s || jsonb_build_object('r',case when rol_poi='ADMIN' then 'OPP' else 'AREA' end,'cc',cc);
    if accion='usuarios' then return poi_prueba.roles_listar(); end if;
    if accion='guardarRol' then return poi_prueba.roles_guardar(s->>'u',p); end if;
    if accion='nmpAnexos' and rol_poi<>'ADMIN' and
       (not exists (select 1 from poi_prueba.nmp n where n.numero=p->>'numero' and n.centro_costo=cc)
        or exists (select 1 from poi_prueba.nmp n where n.numero=p->>'numero' and n.centro_costo is distinct from cc)) then
      perform poi_prueba.falla('La solicitud no pertenece al ámbito seleccionado.');
    end if;
  else
    cc := s ->> 'cc';
    if s ->> 'r' = 'OPP' then cc := poi_prueba.t(p ->> 'cc'); end if;
  end if;
  per := case when coalesce(p ->> 'periodo', '') ~ '^\d{4}$' then (p ->> 'periodo')::int else null end;
  perform set_config('poi_prueba.usuario', coalesce(s ->> 'u', ''), true), set_config('poi_prueba.accion', accion, true);
  if accion in ('guardarAO', 'guardarAOI', 'enviarNMP', 'enviarCert', 'enviarAlta') and coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if accion = 'guardarAO' and s ->> 'r' <> 'OPP' then
    est := poi_prueba.registro_estado((select a.periodo from poi_prueba.ao a where a.id_ao = poi_prueba.t(p ->> 'id_ao')), cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then
      perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar. Si necesitas corregir algo, pide a OPP que lo habilite.');
    end if;
  end if;
  case accion
    when 'datos' then
      r := poi_prueba.datos(s, cc, per);
      if s ->> 'r' = 'OPP' and coalesce(cc, '') = '' then r := r || jsonb_build_object('versiones', poi_prueba.versiones((r -> 'periodo' ->> 'anio_ini')::int)); end if;
      r := poi_prueba.altas_ext(poi_prueba.cert_ext(poi_prueba.datos_ext(r, cc, per), s, cc, per), s, cc, per);
      if v2 then
        if rol_poi<>'ADMIN' then r := r - 'cert_visto'; end if;
        r := r || jsonb_build_object('sesion',(r->'sesion') || jsonb_build_object('rol',rol_poi),
            'centros',perfil->'centros_poi','roles_v2',true);
      end if;
      return r || jsonb_build_object('leido', now());
    when 'guardarAO'        then return poi_prueba.guardar_ao(s, cc, p);
    when 'guardarAOI'       then return poi_prueba.guardar_aoi(s, cc, p);
    when 'crearMeta'        then return poi_prueba.crear_meta(s, cc, p);
    when 'enviarNMP'        then return poi_prueba.enviar_nmp(s, cc, p);
    when 'resolverNMP'      then return poi_prueba.resolver_nmp(s, p);
    when 'nmpAnexos'        then return poi_prueba.nmp_anexos(s, p);
    when 'cargarAPM'        then return poi_prueba.cargar_apm(s, per, p);
    when 'cambiarClave'     then
      r := poi_prueba.cambiar_clave(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then perform poi_prueba.hist_evento(s ->> 'u', accion, null, null, 'Cambió su contraseña'); end if;
      return r;
    when 'restablecerClave' then
      r := poi_prueba.restablecer_clave(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then perform poi_prueba.hist_evento(s ->> 'u', accion, null, null, 'Restableció la contraseña del usuario ' || poi_prueba.t(p ->> 'usuario', 60)); end if;
      return r;
    when 'exportar'         then return poi_prueba.exportar(s, per);
    when 'usuarios'         then return poi_prueba.usuarios(s);
    when 'progDetalle'      then return poi_prueba.prog_detalle(s, per);
    when 'enviarCert'       then return poi_prueba.enviar_cert(s, cc, p);
    when 'resolverCert'     then return poi_prueba.resolver_cert(s, p);
    when 'enviarAlta'       then return poi_prueba.enviar_alta(s, cc, p);
    when 'resolverAlta'     then return poi_prueba.resolver_alta(s, p);
    when 'cerrarVersion'    then
      r := poi_prueba.cerrar_version(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then
        perform poi_prueba.hist_evento(s ->> 'u', accion, null, coalesce(per, poi_prueba.per_activo()),
          'Cerró la versión "' || poi_prueba.t(p ->> 'nombre', 120) || '" (' || coalesce(nullif(poi_prueba.t(p ->> 'etapa', 60), ''), 'Proyecto de ley') || ')');
      end if;
      return r;
    when 'nuevoPeriodo'     then
      r := poi_prueba.nuevo_periodo(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then
        nue := (p ->> 'anio_ini')::int;
        update poi_prueba.ao n set prioridad = o.prioridad
          from poi_prueba.ao o where n.periodo = nue and o.periodo = nue - 1 and o.prioridad is not null
           and substr(n.id_ao, 5) = substr(o.id_ao, 5) and n.centro_costo = o.centro_costo;
        update poi_prueba.pm3_recurso n set item_codigo = o.item_codigo
          from poi_prueba.pm3_recurso o where n.periodo = nue and o.periodo = nue - 1 and o.item_codigo is not null
           and substr(n.id_rec, 5) = substr(o.id_rec, 5);
        perform poi_prueba.hist_evento(s ->> 'u', accion, null, nue,
          'Abrió el periodo ' || nue || '–' || (nue + 2) || ' (copió actividades y programación; cerró el periodo anterior)');
      end if;
      return r;
    when 'historial'        then
      if s ->> 'r' <> 'OPP' and coalesce(cc, '') = '' then perform poi_prueba.falla('Tu usuario no tiene centro de costo.'); end if;
      return poi_prueba.historial(s, cc, per, p);
    when 'seguimiento'      then return poi_prueba.seguimiento(s, cc, per, p);
    when 'segRecursos'      then return poi_prueba.seg_recursos(s, cc, per, p);
    when 'cargarSiaf'       then return poi_prueba.cargar_siaf(s, p);
    when 'cmn'              then return poi_prueba.cmn_vista(s, cc, per);
    when 'cargarCMN'        then return poi_prueba.cargar_cmn(s, per, p);
    when 'cmnPOI'           then return poi_prueba.cmn_poi(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'anexoB4'          then return poi_prueba.anexo_b4(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'contenidoMinimo'  then return poi_prueba.contenido_minimo(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'registro'         then return poi_prueba.registro_accion(s, cc, per, p);
    else perform poi_prueba.falla('Acción no reconocida.');
  end case;
  return null;
exception
  when sqlstate 'PT401' then
    return jsonb_build_object('ok', false, 'error', sqlerrm, 'relogin', true);
  when sqlstate 'PT400' then
    get stacked diagnostics det = pg_exception_detail;
    return jsonb_build_object('ok', false, 'error', sqlerrm)
        || case when coalesce(det, '') <> '' then jsonb_build_object('detalle', det::jsonb) else '{}'::jsonb end;
end $function$;

COMMIT;
