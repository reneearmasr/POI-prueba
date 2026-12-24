-- poi_prueba.periodos()
CREATE OR REPLACE FUNCTION poi_prueba.periodos()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('anio_ini', anio_ini, 'nombre', nombre, 'estado', estado,
           'anios', to_jsonb(poi_prueba.ys(anio_ini))) order by anio_ini desc), '[]') from poi_prueba.periodo
$function$;
