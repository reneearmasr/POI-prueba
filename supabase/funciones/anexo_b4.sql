-- poi_prueba.anexo_b4(jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.anexo_b4(s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  with a as (
    select x.* from poi_prueba.ao x where x.periodo = per and (coalesce(cc, '') = '' or x.centro_costo = cc)
  ),
  fis as (
    select t.id_ao, v.k,
           array(select coalesce(sum(t2.m[i]), 0) from poi_prueba.pm2_tarea q
                   cross join lateral (select case v.k when 1 then q.m_a1 when 2 then q.m_a2 else q.m_a3 end m) t2
                   cross join generate_series(1, 12) i
                  where q.id_ao = t.id_ao and q.estado = 'ACTIVA' and q.repr and position('.' in q.codigo) = 0
                  group by i order by i) m
      from (select distinct id_ao from poi_prueba.pm2_tarea where estado = 'ACTIVA') t cross join (values (1), (2), (3)) v(k)
  ),
  cos as (
    select r.id_ao, v.k, array(select coalesce(sum(case v.k when 1 then r2.m_a1[i] when 2 then r2.m_a2[i] else r2.m_a3[i] end), 0)
                                 from poi_prueba.pm3_recurso r2 cross join generate_series(1, 12) i
                                where r2.id_ao = r.id_ao and r2.estado in ('ACTIVA', 'DEMANDA ADICIONAL') group by i order by i) m
      from (select distinct id_ao from poi_prueba.pm3_recurso where estado in ('ACTIVA', 'DEMANDA ADICIONAL')) r cross join (values (1), (2), (3)) v(k)
  )
  select jsonb_build_object('ok', true, 'filas', coalesce(jsonb_agg(jsonb_build_object(
           'cod_oei', coalesce(a.cod_oei, ''), 'oei', coalesce(a.oei, ''), 'cod_aei', coalesce(a.cod_aei, ''), 'aei', coalesce(a.aei, ''),
           'cc', a.centro_costo, 'id_ao', a.id_ao,
           'ao', coalesce(nullif(a.nombre_ao, ''), a.finalidad, '') || coalesce(' - CUI ' || poi_prueba.cui(a.tipo, a.cod_producto), ''),
           'ubigeo', concat_ws(' / ', nullif(a.departamento, ''), nullif(a.provincia, ''), nullif(a.distrito, '')),
           'um', coalesce(a.unidad_medida, ''), 'prioridad', coalesce(a.prioridad, ''), 'anio', per + v.k - 1,
           'fisico', to_jsonb(coalesce(f.m, array_fill(0::numeric, array[12]))),
           'meta', case v.k when 1 then a.meta_a1 when 2 then a.meta_a2 else a.meta_a3 end,
           'costeo', to_jsonb(coalesce(c.m, array_fill(0::numeric, array[12])))
         ) order by a.cod_oei, a.cod_aei, a.orden, a.id_ao, v.k), '[]'))
    from a cross join (values (1), (2), (3)) v(k)
    left join fis f on f.id_ao = a.id_ao and f.k = v.k
    left join cos c on c.id_ao = a.id_ao and c.k = v.k
$function$;
