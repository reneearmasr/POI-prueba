-- poi_prueba.fmt(numeric)
CREATE OR REPLACE FUNCTION poi_prueba.fmt(x numeric)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$ select rtrim(to_char(round(coalesce(x, 0), 2), 'FM999,999,999,999,990.99'), '.') $function$;
