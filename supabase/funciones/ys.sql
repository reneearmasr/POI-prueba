-- poi_prueba.ys(integer)
CREATE OR REPLACE FUNCTION poi_prueba.ys(per integer)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$ select array[per::text, (per + 1)::text, (per + 2)::text] $function$;
