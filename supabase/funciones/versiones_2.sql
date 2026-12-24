-- poi_prueba.versiones(integer)
CREATE OR REPLACE FUNCTION poi_prueba.versiones(per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', v.id, 'nombre', v.nombre, 'etapa', coalesce(v.etapa, ''), 'por', coalesce(v.creada_por, ''),
           'fecha', to_char(v.creada at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'),
           'priorizado_a1', coalesce((select sum(total_a1) from poi_prueba.version_pm3 r where r.version_id = v.id and r.estado = 'ACTIVA'), 0),
           'no_priorizado_a1', coalesce((select sum(total_a1) from poi_prueba.version_pm3 r where r.version_id = v.id and r.estado = 'DEMANDA ADICIONAL'), 0)
         ) order by v.id desc), '[]')
    from poi_prueba.version v where v.periodo = per
$function$;
