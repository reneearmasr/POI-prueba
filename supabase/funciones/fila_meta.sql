-- poi_prueba.fila_meta(numeric[],numeric[],numeric[])
CREATE OR REPLACE FUNCTION poi_prueba.fila_meta(pa numeric[], antes numeric[], despues numeric[])
 RETURNS numeric[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when pa is null or antes is not distinct from despues then pa
              when coalesce((select sum(v) from unnest(pa) v), 0) = 0 then despues -- la fila vino vacía en el formato
              else (select array_agg(greatest(0, round(coalesce(pa[k], 0) + coalesce(despues[k], 0) - coalesce(antes[k], 0), 2)) order by k) from generate_series(1, 12) k) end
$function$;
