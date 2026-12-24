-- poi_prueba.ceros()
CREATE OR REPLACE FUNCTION poi_prueba.ceros()
 RETURNS numeric[]
 LANGUAGE sql
 IMMUTABLE
AS $function$ select array_fill(0::numeric, array[12]) $function$;
