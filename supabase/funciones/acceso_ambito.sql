create or replace function poi_prueba.acceso_ambito(rol_poi text, perfil jsonb, cc text, rol text) returns boolean
 language sql immutable set search_path to 'pg_catalog'
as $function$
  select coalesce(rol_poi = 'ADMIN' or (rol in ('UNIDAD', 'JEFE_UO') and (rol_poi in ('JEFE_UP', 'JEFE_UPO') or (rol_poi in ('SEC_UP', 'SEC_UPO') and (perfil -> 'centros_poi') ? cc))), false)
$function$;
