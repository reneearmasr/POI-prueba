-- poi_prueba.cmn_poi(jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.cmn_poi(s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select jsonb_build_object('ok', true, 'filas', coalesce(jsonb_agg(jsonb_build_object(
           'Año', per + v.k - 1, 'Centro de costo', r.centro_costo,
           'Meta', lpad(coalesce(nullif(a.sec_func_2027, ''), a.sec_func_2026, ''), 4, '0'), 'Actividad operativa', r.id_ao,
           'FF', split_part(coalesce(nullif(r.ff, ''), p.ff, ''), '-', 1), 'Rubro', coalesce(r.rubro, p.rubro::text, ''),
           'Clasificador', r.clasificador, 'Código ítem', coalesce(r.item_codigo, ''), 'Descripción', r.recurso, 'Unidad', coalesce(r.um, ''),
           'Tipo', case when poi_prueba.clasif_key(r.clasificador) like '231%' or poi_prueba.clasif_key(r.clasificador) like '26%' then 'BIEN' else 'SERVICIO' end,
           'Cantidad', case v.k when 1 then r.cant_a1 when 2 then r.cant_a2 else r.cant_a3 end,
           'Ene', v.m[1], 'Feb', v.m[2], 'Mar', v.m[3], 'Abr', v.m[4], 'May', v.m[5], 'Jun', v.m[6],
           'Jul', v.m[7], 'Ago', v.m[8], 'Set', v.m[9], 'Oct', v.m[10], 'Nov', v.m[11], 'Dic', v.m[12],
           'Total', v.t, 'Estado POI', case when r.estado = 'ACTIVA' then 'PRIORIZADO' else 'NO PRIORIZADO' end
         ) order by r.centro_costo, r.id_ao, v.k, r.clasificador, r.id_rec), '[]'))
    from poi_prueba.pm3_recurso r
    join poi_prueba.ao a on a.id_ao = r.id_ao
    left join poi_prueba.partida p on p.llave = r.llave
    cross join lateral (values (1, r.m_a1, r.total_a1), (2, r.m_a2, r.total_a2), (3, r.m_a3, r.total_a3)) v(k, m, t)
   where r.periodo = per and r.estado in ('ACTIVA', 'DEMANDA ADICIONAL') and poi_prueba.en_cmn(r.clasificador) and v.t <> 0
     and (coalesce(cc, '') = '' or r.centro_costo = cc)
$function$;
