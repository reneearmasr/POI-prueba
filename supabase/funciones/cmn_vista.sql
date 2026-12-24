-- poi_prueba.cmn_vista(jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.cmn_vista(s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
begin
  per := coalesce(per, poi_prueba.per_activo());
  if coalesce(cc, '') = '' then
    if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
    return jsonb_build_object('ok', true,
      'nmp', coalesce((select jsonb_agg(jsonb_build_object('cc', v.centro_costo, 'id_ao', v.id_ao, 'clasificador', v.clasificador, 'notas', v.notas)) from poi_prueba.cmn_dif_det(per) v where v.notas is not null), '[]'),
      'resumen', coalesce((
        select jsonb_agg(jsonb_build_object('cc', z.cc, 'poi', z.poi, 'prio', z.prio, 'cmn', z.cmn, 'cargado', z.cargado, 'fecha', z.fecha,
                                            'difs', (select count(distinct d.id_ao) from poi_prueba.cmn_dif(per) d where d.centro_costo = z.cc and d.id_ao is not null),
                                            'sin_vinculo', (select count(*) from poi_prueba.cmn_cuadre(per) q where q.centro_costo = z.cc and q.id_ao is null))
                         order by z.cc)
          from (select a.centro_costo cc,
                       (select coalesce(sum(q.prio + q.nopri), 0) from poi_prueba.cmn_cuadre(per) q where q.centro_costo = a.centro_costo and q.anio = per) poi,
                       (select coalesce(sum(q.prio), 0) from poi_prueba.cmn_cuadre(per) q where q.centro_costo = a.centro_costo and q.anio = per) prio,
                       (select coalesce(sum(m.total), 0) from poi_prueba.cmn m where m.periodo = per and m.vigente and m.centro_costo = a.centro_costo and m.anio = per) cmn,
                       exists (select 1 from poi_prueba.cmn m where m.periodo = per and m.vigente and m.centro_costo = a.centro_costo) cargado,
                       (select to_char(max(c.fecha) at time zone 'America/Lima', 'DD/MM/YYYY') from poi_prueba.cmn m join poi_prueba.cmn_carga c on c.id = m.carga
                         where m.periodo = per and m.vigente and m.centro_costo = a.centro_costo) fecha
                  from (select distinct centro_costo from poi_prueba.ao where periodo = per) a) z), '[]'),
      'cargas', coalesce((select jsonb_agg(jsonb_build_object('fecha', to_char(c.fecha at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'),
                                    'usuario', c.usuario, 'archivo', c.archivo, 'formato', c.formato, 'filas', c.filas, 'total', c.total) order by c.id desc)
                            from (select * from poi_prueba.cmn_carga where periodo = per order by id desc limit 10) c), '[]'));
  end if;
  return jsonb_build_object('ok', true,
    'nmp', coalesce((select jsonb_agg(jsonb_build_object('cc', v.centro_costo, 'id_ao', v.id_ao, 'clasificador', v.clasificador, 'notas', v.notas)) from poi_prueba.cmn_dif_det(per, cc) v where v.notas is not null), '[]'),
    'filas', coalesce((select jsonb_agg(jsonb_build_object('id_ao', q.id_ao, 'meta', q.meta, 'clasificador', q.clasificador,
                                'desc', coalesce(q.clasificador_desc, ''), 'anio', q.anio, 'prio', q.prio, 'nopri', q.nopri, 'cmn', q.cmn, 'items', q.items)
                              order by q.id_ao nulls last, q.anio, q.clasificador)
                         from poi_prueba.cmn_cuadre(per, cc) q), '[]'),
    'anios', coalesce((select jsonb_agg(distinct m.anio) from poi_prueba.cmn m where m.periodo = per and m.vigente and m.centro_costo = cc), '[]'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('anio', m.anio, 'meta', m.meta, 'clasificador', m.clasificador, 'item', m.item_codigo,
                                'desc', m.item_desc, 'unidad', m.unidad, 'tipo', m.tipo, 'total', m.total) order by m.anio, m.clasif_key, m.item_codigo)
                         from poi_prueba.cmn m where m.periodo = per and m.vigente and m.centro_costo = cc), '[]'));
end $function$;
