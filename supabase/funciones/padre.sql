-- poi_prueba.padre(text)
CREATE OR REPLACE FUNCTION poi_prueba.padre(c text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select coalesce(array_to_string((string_to_array(c, '.'))[1:greatest(array_length(string_to_array(c, '.'), 1) - 1, 0)], '.'), '')
$function$;
