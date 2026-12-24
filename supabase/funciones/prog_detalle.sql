-- poi_prueba.prog_detalle(jsonb,integer)
CREATE OR REPLACE FUNCTION poi_prueba.prog_detalle(s jsonb, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede ver el detalle de todas las unidades orgánicas.'); end if;
  per := coalesce(per, poi_prueba.per_activo());
  return jsonb_build_object('ok', true,
    'aos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id_ao,
        'sf', coalesce(nullif(a.sec_func_2027, ''), lpad(a.sec_func_2026, 4, '0')), 'og', a.organo, 'cc', a.centro_costo, 'uo', a.unidad_organica,
        'oei', coalesce(nullif(x.cod_oei, ''), a.cod_oei), 'aei', coalesce(nullif(x.cod_aei, ''), a.cod_aei),
        'aoi', a.aoi_codigo, 'aon', coalesce(x.nombre, a.nombre_ao), 'ti', a.tipo, 'pr', a.programa,
        'cui', a.cod_producto, 'pn', a.producto)
        order by a.orden, a.id_ao), '[]')
      from poi_prueba.ao a left join poi_prueba.aoi x on x.codigo = a.aoi_codigo and x.periodo = a.periodo where a.periodo = per),
    'tar', (select coalesce(jsonb_agg(jsonb_build_array(t.id_ao, t.codigo, t.nombre)), '[]') from poi_prueba.pm2_tarea t where t.periodo = per and t.estado = 'ACTIVA'),
    'par', (select coalesce(jsonb_agg(jsonb_build_array(p.id_ao, p.rubro, p.clasificador, p.clasificador_desc, p.concepto2, p.concepto1, p.apm_a1)), '[]') from poi_prueba.partida p where p.periodo = per),
    'rec', (select coalesce(jsonb_agg(jsonb_build_array(r.id_ao, r.codigo_tarea, r.num, r.recurso, coalesce(p.rubro::text, nullif(r.rubro, ''), ''), r.clasificador, r.cant_a1, r.m_a1, r.total_a1)), '[]')
      from poi_prueba.pm3_recurso r left join poi_prueba.partida p on p.llave = r.llave where r.periodo = per and r.estado = 'ACTIVA'),
    'res', (select coalesce(jsonb_agg(c), '[]') from (select clasificador c from poi_prueba.partida where periodo = per union select clasificador from poi_prueba.pm3_recurso where periodo = per) z where poi_prueba.restringida(c, per)));
end $function$;
