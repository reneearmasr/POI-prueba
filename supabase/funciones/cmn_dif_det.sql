-- poi_prueba.cmn_dif_det(integer,text)
CREATE OR REPLACE FUNCTION poi_prueba.cmn_dif_det(per integer, ccf text DEFAULT NULL::text)
 RETURNS TABLE(centro_costo text, id_ao text, clasificador text, notas text)
 LANGUAGE sql
 STABLE
AS $function$
  with cg as (
    select m.centro_costo, max(c.fecha) fecha from poi_prueba.cmn m join poi_prueba.cmn_carga c on c.id = m.carga
     where m.periodo = per and m.vigente and m.anio = per and (ccf is null or m.centro_costo = ccf) group by 1
  ),
  n as (
    select x.id_ao, poi_prueba.clasif_key(x.clasificador) ck,
           sum(x.credito - x.anulacion) tot, string_agg(distinct x.numero, ', ') notas,
           coalesce(sum(x.credito - x.anulacion) filter (where x.resuelto > cg.fecha), 0) post,
           string_agg(distinct x.numero, ', ') filter (where x.resuelto > cg.fecha) notas_post
      from poi_prueba.nmp x join cg on cg.centro_costo = x.centro_costo
     where x.periodo = per and x.estado = 'APROBADO' group by 1, 2
  )
  -- «notas» lleva las NMP que explican la diferencia: sin ellas, el PA 3 cuadraría con el CMN
  select q.centro_costo, q.id_ao, q.clasificador,
         case when n.post <> 0 and (abs(q.cmn - (q.prio - n.post)) <= 1 or abs(q.cmn - (q.prio + q.nopri - n.post)) <= 1) then n.notas_post
              when n.tot <> 0 and (abs(q.cmn - (q.prio - n.tot)) <= 1 or abs(q.cmn - (q.prio + q.nopri - n.tot)) <= 1) then n.notas end
    from poi_prueba.cmn_cuadre(per, ccf) q
    join cg on cg.centro_costo = q.centro_costo
    left join n on n.id_ao = q.id_ao and n.ck = poi_prueba.clasif_key(q.clasificador)
   where q.anio = per
     and not (abs(q.cmn - (q.prio + q.nopri)) <= 1 or abs(q.cmn - q.prio) <= 1)
$function$;
