-- poi_prueba.registro_estado(integer,text)
CREATE OR REPLACE FUNCTION poi_prueba.registro_estado(per integer, cc text)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce((select estado from poi_prueba.registro_cc where periodo = per and centro_costo = cc), 'EN REGISTRO')
$function$;
