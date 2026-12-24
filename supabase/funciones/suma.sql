-- poi_prueba.suma(numeric[])
CREATE OR REPLACE FUNCTION poi_prueba.suma(m numeric[])
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
AS $function$ select round(coalesce((select sum(x) from unnest(m) x), 0), 2) $function$;
