-- poi_prueba.hist_filtro(jsonb,text,integer,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.hist_filtro(s jsonb, cc text, per integer, p jsonb)
 RETURNS SETOF poi_prueba.historial
 LANGUAGE sql
 STABLE
AS $function$
  select h.* from poi_prueba.historial h
   where (h.periodo = per or h.periodo is null)
     and case when s ->> 'r' = 'OPP' then coalesce(cc, '') = '' or h.centro_costo = cc
              else h.centro_costo = cc or (h.centro_costo is null and h.usuario = s ->> 'u') end
     and (coalesce(p ->> 'desde', '') !~ '^\d{4}-\d{2}-\d{2}$' or h.fecha >= ((p ->> 'desde')::date::timestamp at time zone 'America/Lima'))
     and (coalesce(p ->> 'hasta', '') !~ '^\d{4}-\d{2}-\d{2}$' or h.fecha < (((p ->> 'hasta')::date + 1)::timestamp at time zone 'America/Lima'))
     and (poi_prueba.t(p ->> 'usuario', 60) = '' or h.usuario = poi_prueba.t(p ->> 'usuario', 60))
     and (poi_prueba.t(p ->> 'q', 100) = '' or h.lote in (select q.lote from poi_prueba.historial q -- todo lo que se guardó junto
          where lower(concat_ws(' ', q.usuario, q.id_ao, q.centro_costo, q.registro, q.descripcion, q.campo, q.antes, q.despues, q.seccion)) like '%' || lower(poi_prueba.t(p ->> 'q', 100)) || '%'))
$function$;
