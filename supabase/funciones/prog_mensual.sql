-- poi_prueba.prog_mensual(integer)
CREATE OR REPLACE FUNCTION poi_prueba.prog_mensual(per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  -- Programación financiera mensual del año 1 (recursos priorizados del PA 3) por centro de costo y genérica de gasto
  select coalesce(jsonb_agg(jsonb_build_object('cc', y.cc, 'gen', y.gen, 'm', to_jsonb(y.m), 'total', y.total) order by y.cc, y.gen), '[]')
    from (select x.cc, x.gen, array_agg(x.v order by x.i) m, sum(x.v) total
            from (select r.centro_costo cc, left(coalesce(r.clasificador, ''), 3) gen, i, sum(coalesce(r.m_a1[i], 0)) v
                    from poi_prueba.pm3_recurso r cross join generate_series(1, 12) i
                   where r.periodo = per and r.estado = 'ACTIVA'
                   group by 1, 2, 3) x
           group by x.cc, x.gen) y
$function$;
