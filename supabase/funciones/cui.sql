-- poi_prueba.cui(text,text)
CREATE OR REPLACE FUNCTION poi_prueba.cui(tipo text, cod text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when tipo = 'Inversiones' and coalesce(cod, '') ~ '^\d{7}$' then cod end
$function$;
