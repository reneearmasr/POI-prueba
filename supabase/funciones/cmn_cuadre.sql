-- poi_prueba.cmn_cuadre(integer,text)
CREATE OR REPLACE FUNCTION poi_prueba.cmn_cuadre(per integer, ccf text DEFAULT NULL::text)
 RETURNS TABLE(centro_costo text, id_ao text, meta text, clasificador text, clasificador_desc text, anio integer, prio numeric, nopri numeric, cmn numeric, items integer)
 LANGUAGE sql
 STABLE
AS $function$
  with a as (
    select x.id_ao, x.centro_costo, lpad(coalesce(nullif(x.sec_func_2027, ''), x.sec_func_2026, ''), 4, '0') meta
      from poi_prueba.ao x where x.periodo = per and (ccf is null or x.centro_costo = ccf)
  ),
  p as (
    select r.centro_costo, r.id_ao, poi_prueba.clasif_key(r.clasificador) ck, min(r.clasificador) cl, per + v.k - 1 anio,
           coalesce(sum(case when r.estado = 'ACTIVA' then v.t end), 0) prio,
           coalesce(sum(case when r.estado = 'DEMANDA ADICIONAL' then v.t end), 0) nopri
      from poi_prueba.pm3_recurso r
      cross join lateral (values (1, r.total_a1), (2, r.total_a2), (3, r.total_a3)) v(k, t)
     where r.periodo = per and (ccf is null or r.centro_costo = ccf) and r.estado in ('ACTIVA', 'DEMANDA ADICIONAL') and poi_prueba.en_cmn(r.clasificador)
     group by 1, 2, 3, 5
  ),
  c as (
    select m.centro_costo, a.id_ao, lpad(coalesce(m.meta, ''), 4, '0') meta, m.clasif_key ck, min(m.clasificador) cl,
           min(m.clasificador_desc) cd, m.anio, sum(m.total) cmn, count(*)::int items
      from poi_prueba.cmn m
      left join a on a.centro_costo = m.centro_costo and a.meta = lpad(coalesce(m.meta, ''), 4, '0')
     where m.periodo = per and m.vigente and (ccf is null or m.centro_costo = ccf)
     group by 1, 2, 3, 4, 7
  )
  select coalesce(p.centro_costo, c.centro_costo), coalesce(p.id_ao, c.id_ao),
         coalesce(c.meta, (select a.meta from a where a.id_ao = p.id_ao)),
         coalesce(p.cl, c.cl), c.cd, coalesce(p.anio, c.anio),
         round(coalesce(p.prio, 0), 2), round(coalesce(p.nopri, 0), 2), round(coalesce(c.cmn, 0), 2), coalesce(c.items, 0)
    from p full join c on c.centro_costo = p.centro_costo and c.id_ao = p.id_ao and c.ck = p.ck and c.anio = p.anio
$function$;
