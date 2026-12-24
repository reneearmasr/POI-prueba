-- poi_prueba.cmn_dif(integer)
CREATE OR REPLACE FUNCTION poi_prueba.cmn_dif(per integer)
 RETURNS TABLE(centro_costo text, id_ao text)
 LANGUAGE sql
 STABLE
AS $function$
  select d.centro_costo, d.id_ao from poi_prueba.cmn_dif_det(per) d where d.notas is null
$function$;
