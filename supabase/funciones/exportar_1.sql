-- poi_prueba.exportar(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.exportar(s jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede descargar la base completa.'); end if;
  return jsonb_build_object('ok', true, 'hojas', jsonb_build_array(
    jsonb_build_object('nombre', 'PA1_AO',       'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.v_pa1_ao v)),
    jsonb_build_object('nombre', 'PA3_Recursos', 'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.v_pa3_recursos v)),
    jsonb_build_object('nombre', 'PM2_Tareas',   'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.v_pm2_tareas v)),
    jsonb_build_object('nombre', 'PM3_Recursos', 'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.v_pm3_recursos v)),
    jsonb_build_object('nombre', 'Saldos_POI',   'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.v_saldos_poi v)),
    jsonb_build_object('nombre', 'NMP_Registro', 'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.v_nmp_registro v))
  ), 'columnas', jsonb_build_object(
    'PA1_AO',       (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = 'poi_prueba.v_pa1_ao'::regclass and attnum > 0),
    'PA3_Recursos', (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = 'poi_prueba.v_pa3_recursos'::regclass and attnum > 0),
    'PM2_Tareas',   (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = 'poi_prueba.v_pm2_tareas'::regclass and attnum > 0),
    'PM3_Recursos', (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = 'poi_prueba.v_pm3_recursos'::regclass and attnum > 0),
    'Saldos_POI',   (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = 'poi_prueba.v_saldos_poi'::regclass and attnum > 0),
    'NMP_Registro', (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = 'poi_prueba.v_nmp_registro'::regclass and attnum > 0)
  ));
end $function$;
