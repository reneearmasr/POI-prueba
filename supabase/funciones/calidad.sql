-- poi_prueba.calidad(integer)
CREATE OR REPLACE FUNCTION poi_prueba.calidad(per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  with a as (select x.*, coalesce(nullif(x.nombre_ao, ''), x.finalidad, '') nom from poi_prueba.ao x where x.periodo = per),
  um as (
    select poi_prueba.nnorm(nom) k, min(nom) nombre, jsonb_agg(distinct upper(trim(unidad_medida))) ums,
           jsonb_agg(jsonb_build_object('id', id_ao, 'cc', centro_costo, 'um', unidad_medida) order by centro_costo, id_ao) aos
      from a where coalesce(unidad_medida, '') <> '' group by 1 having count(distinct upper(trim(unidad_medida))) > 1
  )
  select jsonb_build_object(
    'total', (select count(*) from a),
    'sin_prioridad', (select count(*) from a where prioridad is null),
    'prioridad', (select jsonb_object_agg(k, n) from (select coalesce(prioridad, 'SIN DEFINIR') k, count(*) n from a group by 1) z),
    'redaccion', coalesce((select jsonb_agg(jsonb_build_object('id', id_ao, 'cc', centro_costo, 'nombre', nom) order by centro_costo, id_ao)
                             from a where not poi_prueba.redaccion_ok(tipo, cod_producto, nom)), '[]'),
    'inversiones', coalesce((select jsonb_agg(jsonb_build_object('id', id_ao, 'cc', centro_costo, 'nombre', nom, 'cui', poi_prueba.cui(tipo, cod_producto)) order by id_ao)
                               from a where tipo = 'Inversiones'), '[]'),
    'um', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'ums', ums, 'aos', aos) order by nombre) from um), '[]'))
$function$;
