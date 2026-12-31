create or replace function poi_prueba.acceso_alertas(j jsonb, rol_poi text, perfil jsonb, cc text) returns jsonb
 language sql stable set search_path to 'pg_catalog'
as $function$
  select case when coalesce(rol_poi, '') not in ('ADMIN', 'JEFE_UP', 'JEFE_UPO', 'SEC_UP', 'SEC_UPO') then j else j || jsonb_build_object('alertas', (j -> 'alertas') || coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', 'acceso', 'cc', a.centro_costo, 'id', 'ACC-' || lpad(a.id::text, 4, '0'), 'd', x.d, 'f', case when x.d >= 5 then 1 end)) order by a.id)
      from poi_prueba.acceso_solicitud a cross join lateral (select (now() at time zone 'America/Lima')::date - (a.creado at time zone 'America/Lima')::date d) x
     where a.estado = 'PENDIENTE' and poi_prueba.acceso_ambito(rol_poi, perfil, a.centro_costo, a.funcion)
       and (rol_poi <> 'ADMIN' or coalesce(cc, '') = '' or a.centro_costo = cc)), '[]'::jsonb)) end
$function$;
