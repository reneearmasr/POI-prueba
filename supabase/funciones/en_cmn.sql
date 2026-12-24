-- poi_prueba.en_cmn(text)
CREATE OR REPLACE FUNCTION poi_prueba.en_cmn(c text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select (poi_prueba.clasif_key(c) like '23%' or poi_prueba.clasif_key(c) like '26%') and poi_prueba.clasif_key(c) not like '2328%'
$function$;
