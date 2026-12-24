-- poi_prueba.nuevo_periodo(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.nuevo_periodo(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  old int := poi_prueba.per_activo(); nue int := poi_prueba.per_activo() + 1;
  pre_o text := 'AO' || right(poi_prueba.per_activo()::text, 2) || '-';
  pre_n text := 'AO' || right((poi_prueba.per_activo() + 1)::text, 2) || '-';
  n_ao int; n_t int; n_r int;
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede iniciar un periodo.'); end if;
  if coalesce(b ->> 'anio_ini', '') <> nue::text then perform poi_prueba.falla('El siguiente periodo debe ser ' || nue || '–' || (nue + 2) || '. Recarga la página.'); end if;
  if nue > coalesce(nullif(poi_prueba.cfg('anio_actual'), '')::int, extract(year from now() at time zone 'America/Lima')::int) + 1 then
    perform poi_prueba.falla('El periodo ' || nue || '–' || (nue + 2) || ' se abre a partir de ' || (nue - 1) || '.');
  end if;
  if exists (select 1 from poi_prueba.periodo where anio_ini = nue) then perform poi_prueba.falla('El periodo ' || nue || '–' || (nue + 2) || ' ya existe.'); end if;

  insert into poi_prueba.periodo (anio_ini, nombre, estado, creado_por) values (nue, 'POI Multianual ' || nue || '–' || (nue + 2), 'ACTIVO', s ->> 'u');
  update poi_prueba.periodo set estado = 'CERRADO' where anio_ini = old;

  insert into poi_prueba.ao (id_ao, orden, cu_efp, sec_func_2026, sec_func_2027, organo, centro_costo, unidad_organica, cod_oei, oei, cod_aei, aei,
                      tipo, cod_producto, producto, programa, actividad_efp, funcion, div_fun, grp_fun, finalidad, nombre_ao, descripcion,
                      beneficiarios, indicador, medio_verificacion, departamento, provincia, distrito, unidad_medida,
                      meta_a1, meta_a2, meta_a3, actualizado, actualizado_por, periodo)
  select pre_n || substr(id_ao, length(pre_o) + 1), orden, cu_efp, sec_func_2026, sec_func_2027, organo, centro_costo, unidad_organica, cod_oei, oei, cod_aei, aei,
         tipo, cod_producto, producto, programa, actividad_efp, funcion, div_fun, grp_fun, finalidad, nombre_ao, descripcion,
         beneficiarios, indicador, medio_verificacion, departamento, provincia, distrito, unidad_medida,
         meta_a2, meta_a3, 0, null, null, nue
    from poi_prueba.ao where periodo = old;
  get diagnostics n_ao = row_count;

  insert into poi_prueba.partida (llave, orden, id_ao, cu_efp, centro_costo, ff, rubro, clasificador, clasificador_desc, concepto1, concepto2, reserva,
                           apm_a1, apm_a2, apm_a3, meses, periodo)
  select nue || substr(llave, 5), orden, pre_n || substr(id_ao, length(pre_o) + 1), cu_efp, centro_costo, ff, rubro, clasificador, clasificador_desc,
         concepto1, concepto2, reserva, apm_a2, apm_a3, 0, poi_prueba.ceros(), nue
    from poi_prueba.partida where periodo = old;

  insert into poi_prueba.pm2_tarea (id_tarea, id_ao, centro_costo, codigo, nombre, repr, acum, um, m_a1, m_a2, m_a3, total_a1, total_a2, total_a3,
                             estado, origen, actualizado, actualizado_por, propio, periodo)
  select pre_n || substr(id_tarea, length(pre_o) + 1), pre_n || substr(id_ao, length(pre_o) + 1), centro_costo, codigo, nombre, repr, acum, um,
         m_a2, m_a3, poi_prueba.ceros(), total_a2, total_a3, 0, estado, 'Periodo ' || old, null, null, propio, nue
    from poi_prueba.pm2_tarea where periodo = old and estado <> 'ELIMINADA';
  get diagnostics n_t = row_count;

  insert into poi_prueba.pm3_recurso (id_rec, id_ao, centro_costo, codigo_tarea, recurso, um, ff, rubro, clasificador, llave, n_prevision,
                               cant_a1, cant_a2, cant_a3, m_a1, m_a2, m_a3, total_a1, total_a2, total_a3,
                               estado, origen, actualizado, actualizado_por, periodo)
  select pre_n || substr(id_rec, length(pre_o) + 1), pre_n || substr(id_ao, length(pre_o) + 1), centro_costo, codigo_tarea, recurso, um, ff, rubro,
         clasificador, case when coalesce(llave, '') = '' then llave else nue || substr(llave, 5) end, n_prevision,
         cant_a2, cant_a3, '', m_a2, m_a3, poi_prueba.ceros(), total_a2, total_a3, 0, estado, 'Periodo ' || old, null, null, nue
    from poi_prueba.pm3_recurso where periodo = old and estado <> 'ELIMINADA';
  get diagnostics n_r = row_count;

  insert into poi_prueba.bitacora (usuario, accion, detalle)
  values (s ->> 'u', 'nuevoPeriodo', nue || '–' || (nue + 2) || ' · ' || n_ao || ' AO, ' || n_t || ' tareas, ' || n_r || ' recursos');
  return jsonb_build_object('ok', true, 'periodo', nue, 'nombre', 'POI Multianual ' || nue || '–' || (nue + 2), 'aos', n_ao, 'tareas', n_t, 'recursos', n_r);
end $function$;
