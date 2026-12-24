-- poi_prueba.fuente_corta(text)
CREATE OR REPLACE FUNCTION poi_prueba.fuente_corta(ff text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case left(coalesce(ff, ''), 1) when '1' then 'R.O.' when '2' then 'R.D.R.' when '3' then 'R.O.O.C.' when '4' then 'D. y T.' when '5' then 'R.D.' else coalesce(ff, '') end
$function$;
