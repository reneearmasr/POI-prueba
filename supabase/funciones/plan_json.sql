-- poi_prueba.plan_json(integer,text)
CREATE OR REPLACE FUNCTION poi_prueba.plan_json(per integer, cc text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('numero', g.numero, 'asunto', g.asunto, 'descripcion', g.descripcion, 'cc', a.centro_costo, 'id_ao', v.id_ao,
           'actividad', coalesce(nullif(a.nombre_ao, ''), a.finalidad, ''), 'sec_func', coalesce(a.sec_func_2027, ''), 'aoi', coalesce(a.aoi_codigo, ''),
           'codigo', coalesce(t.codigo, v.codigo), 'accion', coalesce(t.nombre, v.nombre), 'accion_ref', v.nombre, 'um', coalesce(t.um, ''), 'meta', coalesce(t.total_a1, 0), 'm', to_jsonb(coalesce(t.m_a1, poi_prueba.ceros())),
           'aei', coalesce(x.cod, ''), 'aei_nombre', coalesce(e.descripcion, ''), 'pei', v.contribuye_pei,
           'tarea', coalesce(p.codigo, ''), 'tarea_nombre', coalesce(p.nombre, ''), 'monto', coalesce(r.monto, 0),
           'estado', case when t.id_tarea is null then 'SIN VINCULO' when poi_prueba.nnorm(t.nombre) = poi_prueba.nnorm(v.nombre) then 'OK' else 'REVISAR' end)
         order by string_to_array(split_part(g.numero, ',', 1), '.')::int[], a.sec_func_2027, string_to_array(v.codigo, '.')::int[]), '[]')
    from poi_prueba.plan_gestion g join poi_prueba.plan_gestion_vinculo v using (periodo, numero) left join poi_prueba.ao a on a.id_ao = v.id_ao
    left join lateral (select 'AEI.' || regexp_replace(nullif(a.cod_aei, ''), '^AEI[. ]*', '') cod) x on true
    left join poi_prueba.pei_elemento e on e.codigo = x.cod
    left join lateral (select q.* from poi_prueba.pm2_tarea q where q.id_ao = v.id_ao and q.estado <> 'ELIMINADA' and (poi_prueba.nnorm(q.nombre) = poi_prueba.nnorm(v.nombre) or q.codigo = v.codigo)
                        order by (poi_prueba.nnorm(q.nombre) = poi_prueba.nnorm(v.nombre)) desc, (q.codigo = v.codigo) desc limit 1) t on true
    left join lateral (select q.codigo, q.nombre from poi_prueba.pm2_tarea q where q.id_ao = v.id_ao and q.estado <> 'ELIMINADA' and q.codigo = split_part(t.codigo, '.', 1) limit 1) p on true
    left join lateral (select sum(q.total_a1) monto from poi_prueba.pm3_recurso q where q.id_ao = v.id_ao and q.estado = 'ACTIVA' and split_part(q.codigo_tarea, '.', 1) = split_part(t.codigo, '.', 1)) r on true
   where g.periodo = per and (coalesce(cc, '') = '' or a.centro_costo = cc)
$function$;
