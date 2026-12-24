-- poi_prueba.altas_json(text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.altas_json(cc text, per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'numero', x.numero, 'cc', x.centro_costo, 'id_ao', x.id_ao, 'sec_func', coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')), 'aoi', coalesce(a.aoi_codigo, ''),
           'tipo', x.tipo, 'estado', x.estado, 'fila', x.fila, 'sustento', coalesce(x.sustento, ''), 'solicitante', coalesce(x.solicitante, ''),
           'fecha', to_char(x.registrado at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), 'observacion', coalesce(x.observacion, ''),
           'resuelto_por', coalesce(x.resuelto_por, ''), 'aplicado_id', coalesce(x.aplicado_id, ''))
         order by (x.estado = 'ENVIADO') desc, x.registrado desc), '[]')
  from poi_prueba.alta x join poi_prueba.ao a on a.id_ao = x.id_ao
  where x.periodo = per and (cc = '*' or x.centro_costo = cc)
$function$;
