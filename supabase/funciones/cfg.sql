-- poi_prueba.cfg(text)
CREATE OR REPLACE FUNCTION poi_prueba.cfg(k text)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$ select valor from poi_prueba.config where clave = k $function$;
