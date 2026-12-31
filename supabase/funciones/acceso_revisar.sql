create or replace function poi_prueba.acceso_revisar(actor text, rol_poi text, perfil jsonb, p jsonb) returns jsonb
 language plpgsql set search_path to 'pg_catalog'
as $function$
declare a poi_prueba.acceso_solicitud; op text := coalesce(p ->> 'op', 'listar'); r text := p ->> 'rol'; c text := btrim(coalesce(p ->> 'centro', '')); cs text[]; mot text;
begin
  if coalesce(rol_poi, '') not in ('ADMIN', 'JEFE_UP', 'JEFE_UPO', 'SEC_UP', 'SEC_UPO') then perform poi_prueba.falla('Las solicitudes de acceso las atiende la OPP.'); end if;
  if op = 'listar' then
    return jsonb_build_object('ok', true, 'principal', poi_prueba.roles_principal(actor), 'solicitudes', coalesce((select jsonb_agg(jsonb_build_object('numero', 'ACC-' || lpad(q.id::text, 4, '0'), 'nombres', q.nombres, 'apellidos', q.apellidos,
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
  if r is null or r not in ('ADMIN2', 'ASIS_UPO', 'ASIS_UP', 'UNIDAD', 'JEFE_UO', 'SEC_UPO', 'SEC_UP', 'JEFE_OPP', 'JEFE_UPO', 'JEFE_UP') or not poi_prueba.acceso_ambito(rol_poi, perfil, c, r) then
    perform poi_prueba.falla('No puedes otorgar ese rol o ese centro de costo.');
  end if;
  if r = 'ADMIN2' and not poi_prueba.roles_principal(actor) then perform poi_prueba.falla('Solo el administrador principal nombra o cambia administradores.'); end if;
  if r in ('UNIDAD', 'JEFE_UO') then cs := array[c];
  elsif r in ('ASIS_UPO', 'ASIS_UP', 'SEC_UPO', 'SEC_UP') then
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
