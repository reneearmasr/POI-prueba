create or replace function poi_prueba.acceso_estado(cuenta text, clave text) returns text
 language sql stable set search_path to 'pg_catalog'
as $function$
  select case when a.hash <> poi_prueba.hash(a.correo, coalesce(clave, '')) then null
              when a.estado = 'PENDIENTE' then 'Tu solicitud ACC-' || lpad(a.id::text, 4, '0') || ' está pendiente de aprobación de la OPP.'
              when a.estado = 'NO APROBADA' then 'Tu solicitud ACC-' || lpad(a.id::text, 4, '0') || ' no fue aprobada: ' || a.motivo || ' Puedes enviar una nueva.' end
    from poi_prueba.acceso_solicitud a where a.correo = cuenta order by a.id desc limit 1
$function$;
