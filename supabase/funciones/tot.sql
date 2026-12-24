-- poi_prueba.tot(numeric[],boolean)
CREATE OR REPLACE FUNCTION poi_prueba.tot(m numeric[], acum boolean)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when acum then round(coalesce((select sum(x) from unnest(m) x), 0), 2)
              else greatest(0, coalesce((select max(x) from unnest(m) x), 0)) end
$function$;
