-- poi_prueba.cargar_cmn(jsonb,integer,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.cargar_cmn(s jsonb, per integer, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  ys text[]; v_carga bigint; e jsonb; n int := 0; tot numeric := 0; v_cc text; v_anio int; m numeric[];
  combos text[] := '{}'; malos text[] := '{}';
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede cargar el Cuadro Multianual de Necesidades.'); end if;
  per := coalesce(per, poi_prueba.per_activo());
  if (select estado from poi_prueba.periodo where anio_ini = per) <> 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado.'); end if;
  ys := poi_prueba.ys(per);
  if jsonb_typeof(p -> 'filas') <> 'array' or jsonb_array_length(p -> 'filas') = 0 then perform poi_prueba.falla('El archivo no tiene ítems del CMN.'); end if;
  if jsonb_array_length(p -> 'filas') > 20000 then perform poi_prueba.falla('El archivo tiene más de 20 000 ítems.'); end if;
  insert into poi_prueba.cmn_carga (periodo, usuario, archivo, formato) values (per, s ->> 'u', poi_prueba.t(p ->> 'archivo', 200), poi_prueba.t(p ->> 'formato', 40))
  returning id into v_carga;
  for e in select value from jsonb_array_elements(p -> 'filas') loop
    v_cc := upper(poi_prueba.t(e ->> 'cc', 40));
    -- Reporte plano del SIGA: sin centro de costo, se asigna por la meta (sec_func)
    if v_cc = '' and coalesce(e ->> 'meta', '') ~ '\d' then
      select min(x.centro_costo) into v_cc from poi_prueba.ao x
       where x.periodo = per and lpad(coalesce(nullif(x.sec_func_2027, ''), x.sec_func_2026, ''), 4, '0') = lpad(regexp_replace(e ->> 'meta', '\D', '', 'g'), 4, '0');
      v_cc := coalesce(v_cc, 'META ' || lpad(regexp_replace(e ->> 'meta', '\D', '', 'g'), 4, '0'));
    end if;
    v_anio := case when coalesce(e ->> 'anio', '') ~ '^\d{4}$' then (e ->> 'anio')::int end;
    if v_anio is null or v_anio::text <> all (ys) then perform poi_prueba.falla('Año ' || coalesce(e ->> 'anio', '(vacío)') || ' fuera del periodo ' || ys[1] || '–' || ys[3] || '.'); end if;
    if not exists (select 1 from poi_prueba.ao where periodo = per and centro_costo = v_cc) then
      if v_cc <> all (malos) then malos := malos || v_cc; end if;
      continue;
    end if;
    m := poi_prueba.arr(e -> 'm');
    if (v_cc || '|' || v_anio) <> all (combos) then
      combos := combos || (v_cc || '|' || v_anio);
      update poi_prueba.cmn set vigente = false where periodo = per and centro_costo = v_cc and anio = v_anio and vigente;
    end if;
    insert into poi_prueba.cmn (carga, periodo, anio, centro_costo, meta, ff, rubro, clasificador, clasif_key, clasificador_desc,
                         item_codigo, item_desc, unidad, tipo, cantidad, m, total)
    values (v_carga, per, v_anio, v_cc, nullif(poi_prueba.t(e ->> 'meta', 10), ''), poi_prueba.t(e ->> 'ff', 60), poi_prueba.t(e ->> 'rubro', 60),
            regexp_replace(poi_prueba.t(e ->> 'clasificador', 40), '[.[:space:]]+', '.', 'g'), poi_prueba.clasif_key(e ->> 'clasificador'), poi_prueba.t(e ->> 'clasificador_desc', 200),
            poi_prueba.t(e ->> 'item', 20), poi_prueba.t(e ->> 'desc', 300), poi_prueba.t(e ->> 'unidad', 60), poi_prueba.t(e ->> 'tipo', 30),
            case when coalesce(e ->> 'cant', '') ~ '^-?\d+(\.\d+)?$' then (e ->> 'cant')::numeric end,
            m, round(coalesce(nullif(e ->> 'total', '')::numeric, poi_prueba.suma(m)), 2));
    n := n + 1; tot := tot + round(coalesce(nullif(e ->> 'total', '')::numeric, poi_prueba.suma(m)), 2);
  end loop;
  if n = 0 then perform poi_prueba.falla('Ningún ítem corresponde a un centro de costo del POI' || case when array_length(malos, 1) > 0 then ' (no existen: ' || array_to_string(malos[1:5], ', ') || ')' else '' end || '.'); end if;
  update poi_prueba.cmn_carga set filas = n, total = tot where id = v_carga;
  perform poi_prueba.hist_evento(s ->> 'u', 'cargarCMN', case when array_length(combos, 1) = 1 then split_part(combos[1], '|', 1) end, per,
    'Cargó el CMN ' || coalesce(nullif(poi_prueba.t(p ->> 'formato', 40), ''), '') || ' (' || n || ' ítems, S/ ' || poi_prueba.fmt(tot) || '): ' || array_to_string(combos, ', '));
  return jsonb_build_object('ok', true, 'items', n, 'total', tot, 'grupos', to_jsonb(combos), 'omitidos', to_jsonb(malos));
end $function$;
