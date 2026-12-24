-- poi_prueba.redaccion_ok(text,text,text)
CREATE OR REPLACE FUNCTION poi_prueba.redaccion_ok(tipo text, cod text, nombre text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when tipo = 'Inversiones' then poi_prueba.cui(tipo, cod) is not null
              else split_part(poi_prueba.nnorm(nombre), ' ', 1) ~ '(cion|sion)$' end
$function$;
