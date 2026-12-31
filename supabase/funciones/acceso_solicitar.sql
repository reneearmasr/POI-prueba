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
  if not (fun in ('UNIDAD', 'JEFE_UO') or (cen = 'UP' and fun in ('ASIS_UP', 'SEC_UP', 'JEFE_UP')) or (cen = 'UPO' and fun in ('ASIS_UPO', 'SEC_UPO', 'JEFE_UPO')) or (cen = 'OPP' and fun = 'JEFE_OPP')) then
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
