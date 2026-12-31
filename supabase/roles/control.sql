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
          or (rol_poi='UNIDAD' and (accion in ('guardarAO','guardarAOI','crearMeta','crearActividad','codigoAOI','eliminarNueva','enviarAlta','enviarNMP','enviarCert','resolverCert')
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
