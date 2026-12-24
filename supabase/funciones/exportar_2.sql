-- poi_prueba.exportar(jsonb,integer)
CREATE OR REPLACE FUNCTION poi_prueba.exportar(s jsonb, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare cols jsonb := '{}'; h text; vista text;
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede descargar la base completa.'); end if;
  per := coalesce(per, poi_prueba.per_activo());
  foreach h in array array['PA1_AO:x_pa1_ao', 'PA3_Recursos:x_pa3_recursos', 'PM2_Tareas:x_pm2_tareas', 'PM3_Recursos:x_pm3_recursos', 'Saldos_POI:x_saldos', 'NMP_Registro:x_nmp'] loop
    vista := split_part(h, ':', 2);
    cols := cols || jsonb_build_object(split_part(h, ':', 1),
      (select to_jsonb(array_agg(attname order by attnum)) from pg_attribute where attrelid = ('poi_prueba.' || vista)::regclass and attnum > 0));
  end loop;
  return jsonb_build_object('ok', true, 'anios', to_jsonb(poi_prueba.ys(per)), 'columnas', cols, 'hojas', jsonb_build_array(
    jsonb_build_object('nombre', 'PA1_AO',       'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.x_pa1_ao v where v."Periodo" = per)),
    jsonb_build_object('nombre', 'PA3_Recursos', 'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.x_pa3_recursos v where v."Periodo" = per)),
    jsonb_build_object('nombre', 'PM2_Tareas',   'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.x_pm2_tareas v where v."Periodo" = per)),
    jsonb_build_object('nombre', 'PM3_Recursos', 'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.x_pm3_recursos v where v."Periodo" = per)),
    jsonb_build_object('nombre', 'Saldos_POI',   'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.x_saldos v where v."Periodo" = per)),
    jsonb_build_object('nombre', 'NMP_Registro', 'filas', (select coalesce(json_agg(v), '[]')::jsonb from poi_prueba.x_nmp v where v."Periodo" = per))
  ));
end $function$;
