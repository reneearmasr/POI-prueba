-- poi_prueba.t(text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.t(v text, largo integer DEFAULT 2000)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$ select left(trim(coalesce(v, '')), largo) $function$;
