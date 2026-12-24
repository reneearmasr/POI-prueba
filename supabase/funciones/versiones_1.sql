-- poi_prueba.versiones()
CREATE OR REPLACE FUNCTION poi_prueba.versiones()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', v.id, 'nombre', v.nombre, 'etapa', coalesce(v.etapa, ''), 'por', coalesce(v.creada_por, ''),
           'fecha', to_char(v.creada at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'),
           'priorizado_2027', coalesce((select sum(total_2027) from poi_prueba.version_pm3 r where r.version_id = v.id and r.estado = 'ACTIVA'), 0),
           'no_priorizado_2027', coalesce((select sum(total_2027) from poi_prueba.version_pm3 r where r.version_id = v.id and r.estado = 'DEMANDA ADICIONAL'), 0)
         ) order by v.id desc), '[]')
    from poi_prueba.version v
$function$;
