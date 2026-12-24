-- poi_prueba.cert_via(text)
CREATE OR REPLACE FUNCTION poi_prueba.cert_via(clas text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when replace(coalesce(clas, ''), ' ', '') ~ '^2\.(1|2|3\.2\.7\.7|5\.6\.1)(\.|$)' then 'OGRH' else 'OA' end
$function$;
