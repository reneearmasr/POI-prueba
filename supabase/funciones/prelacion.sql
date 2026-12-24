-- poi_prueba.prelacion(integer)
CREATE OR REPLACE FUNCTION poi_prueba.prelacion(per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id_ao, 'cc', z.centro_costo, 'nombre', z.nom, 'prioridad', coalesce(z.prioridad, ''),
                                               'oei', coalesce(z.cod_oei, ''), 'aei', coalesce(z.cod_aei, ''), 'ruta', z.ruta,
                                               'nopri', z.nopri, 'acum', z.acum) order by z.ord), '[]')
    from (select a.id_ao, a.centro_costo, coalesce(nullif(a.nombre_ao, ''), a.finalidad) nom, a.prioridad, a.cod_oei, a.cod_aei, d.nopri,
                 coalesce(eo.prioridad::text, '–') || '.' || coalesce(ea.prioridad::text, '–') ruta,
                 row_number() over (order by poi_prueba.prio_orden(a.prioridad), coalesce(eo.prioridad, 99), coalesce(ea.prioridad, 99), d.nopri desc, a.id_ao) ord,
                 sum(d.nopri) over (order by poi_prueba.prio_orden(a.prioridad), coalesce(eo.prioridad, 99), coalesce(ea.prioridad, 99), d.nopri desc, a.id_ao) acum
            from poi_prueba.ao a
            join (select id_ao, sum(total_a1) nopri from poi_prueba.pm3_recurso where periodo = per and estado = 'DEMANDA ADICIONAL' group by id_ao having sum(total_a1) > 0) d
              on d.id_ao = a.id_ao
            left join poi_prueba.pei_elemento eo on eo.codigo = a.cod_oei
            left join poi_prueba.pei_elemento ea on ea.codigo = a.cod_aei
           where a.periodo = per) z
$function$;
