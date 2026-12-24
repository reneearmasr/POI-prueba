-- poi_prueba.cert_json(text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.cert_json(w text, per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'numero', c.numero, 'tipo', c.tipo, 'base', coalesce(c.base, ''), 'previo', c.previo,
           'ajustes', (select coalesce(jsonb_agg(jsonb_build_object('numero', x.numero, 'tipo', x.tipo, 'estado', x.estado, 'total', (select sum(i.monto) from poi_prueba.cert_item i where i.cert_id = x.id)) order by x.id), '[]') from poi_prueba.cert x where x.base = c.numero and x.numero is not null), 'cc', c.centro_costo, 'estado', c.estado, 'asunto', coalesce(c.asunto, ''), 'solicitante', coalesce(c.solicitante, ''),
           'via', coalesce(c.via, ''), 'justificacion', coalesce(c.justificacion, ''), 'siaf', coalesce(c.siaf, ''), 'observado_por', coalesce(c.observado_por, ''),
           'derivado', coalesce(to_char(c.derivado at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), ''), 'derivado_por', coalesce(c.derivado_por, ''),
           'uo', (select coalesce(max(a.unidad_organica), '') from poi_prueba.ao a where a.centro_costo = c.centro_costo and a.periodo = c.periodo),
           'cui', (select coalesce(string_agg(distinct a.cod_producto, ', '), '') from poi_prueba.cert_item i join poi_prueba.ao a on a.id_ao = i.id_ao where i.cert_id = c.id and a.cod_producto like '2%'),
           'anio', c.periodo::text,
           'fecha', to_char(c.registrado at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), 'observacion', coalesce(c.observacion, ''),
           'resuelto', coalesce(to_char(c.resuelto at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), ''), 'resuelto_por', coalesce(c.resuelto_por, ''),
           'total', (select coalesce(sum(i.monto), 0) from poi_prueba.cert_item i where i.cert_id = c.id),
           'items', (select coalesce(jsonb_agg((to_jsonb(i) - 'cert_id' - 'id') || case when c.tipo = 'INICIAL' then jsonb_build_object('vigente', i.monto + coalesce((select sum(j.monto) from poi_prueba.cert_item j join poi_prueba.cert x on x.id = j.cert_id where x.base = c.numero and x.estado = 'APROBADO' and j.item_base = i.item), 0)) else '{}'::jsonb end order by i.item), '[]') from poi_prueba.cert_item i where i.cert_id = c.id))
         order by c.registrado desc), '[]')
    from poi_prueba.cert c
   where c.periodo = per and c.numero is not null and (w = '*' or c.centro_costo = w or 'via:' || c.via = w)
$function$;
