-- poi_prueba.cert_revisa(text,text)
CREATE OR REPLACE FUNCTION poi_prueba.cert_revisa(cc text, via text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select coalesce((via = 'OA' and cc in ('OA', 'UA')) or (via = 'OGRH' and cc = 'OGRH'), false)
$function$;
