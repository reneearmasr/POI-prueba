-- poi_prueba.hash(text,text)
CREATE OR REPLACE FUNCTION poi_prueba.hash(u text, clave text)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select encode(extensions.digest(u || ':' || clave || ':' || poi_prueba.cfg('salt'), 'sha256'), 'hex')
$function$;
