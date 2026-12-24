-- poi_prueba.alta_payload(text)
CREATE OR REPLACE FUNCTION poi_prueba.alta_payload(v_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare a poi_prueba.ao; ys text[];
begin
  select * into a from poi_prueba.ao where id_ao = v_id;
  ys := poi_prueba.ys(a.periodo);
  return jsonb_build_object(
    'id_ao', v_id,
    'pa1', jsonb_strip_nulls(jsonb_build_object(
      'nombre_ao', a.nombre_ao, 'descripcion', coalesce(a.descripcion, ''), 'beneficiarios', coalesce(a.beneficiarios, ''),
      'indicador', coalesce(a.indicador, ''), 'medio', coalesce(a.medio_verificacion, ''), 'unidad_medida', a.unidad_medida,
      'prioridad', a.prioridad, 'departamento', a.departamento, 'provincia', a.provincia, 'distrito', a.distrito)),
    'pm2', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id_tarea, 'codigo', t.codigo, 'nombre', t.nombre, 'repr', t.repr, 'acum', t.acum, 'um', t.um, 'propio', t.propio,
        'y', jsonb_build_object(ys[1], to_jsonb(t.m_a1), ys[2], to_jsonb(t.m_a2), ys[3], to_jsonb(t.m_a3)))
        order by t.codigo)
      from poi_prueba.pm2_tarea t where t.id_ao = v_id and t.estado <> 'ELIMINADA'), '[]'),
    'pm3', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id_rec, 'tarea', r.codigo_tarea, 'nombre', r.recurso, 'um', coalesce(r.um, ''), 'llave', coalesce(r.llave, ''),
        'prev', coalesce(r.n_prevision, ''), 'item', coalesce(r.item_codigo, ''), 'concepto', coalesce(r.concepto, ''), 'num', r.num,
        'cant', jsonb_build_object(ys[1], coalesce(r.cant_a1, ''), ys[2], coalesce(r.cant_a2, ''), ys[3], coalesce(r.cant_a3, '')),
        'y', jsonb_build_object(ys[1], to_jsonb(r.m_a1), ys[2], to_jsonb(r.m_a2), ys[3], to_jsonb(r.m_a3)),
        'demanda', r.estado = 'DEMANDA ADICIONAL', 'ff', coalesce(r.ff, ''), 'clasificador', coalesce(r.clasificador, ''))
        order by r.id_rec)
      from poi_prueba.pm3_recurso r where r.id_ao = v_id and r.estado <> 'ELIMINADA'), '[]'));
end $function$;
