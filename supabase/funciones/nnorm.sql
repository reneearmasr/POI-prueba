-- poi_prueba.nnorm(text)
CREATE OR REPLACE FUNCTION poi_prueba.nnorm(x text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select trim(regexp_replace(translate(lower(coalesce(x, '')), 'áéíóúüñ', 'aeiouun'), '\s+', ' ', 'g'))
$function$;
