-- poi_prueba.clasif_key(text)
CREATE OR REPLACE FUNCTION poi_prueba.clasif_key(c text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$ select regexp_replace(coalesce(c, ''), '[^0-9]', '', 'g') $function$;
