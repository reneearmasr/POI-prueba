-- poi_prueba.tg_historial()
CREATE OR REPLACE FUNCTION poi_prueba.tg_historial()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare
  o   jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  n   jsonb := to_jsonb(new);
  usr text  := coalesce(nullif(current_setting('poi_prueba.usuario', true), ''), 'Carga directa');
  acc text  := coalesce(nullif(current_setting('poi_prueba.accion', true), ''), 'directo');
  per int;
  sec text; reg text; des text; nue text := '';
  k text; lbl text; i int;
  mes text[] := array['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Set','Oct','Nov','Dic'];
begin
  if acc = 'nuevoPeriodo' then return null; end if;
  per := coalesce(nullif(n ->> 'periodo', '')::int, poi_prueba.per_activo());
  case tg_table_name
    when 'ao' then
      sec := 'PM1 · Ficha'; reg := n ->> 'id_ao'; des := n ->> 'nombre_ao';
    when 'partida' then
      sec := 'APM'; reg := n ->> 'llave'; des := coalesce(n ->> 'clasificador', '') || ' · FF ' || split_part(coalesce(n ->> 'ff', ''), '-', 1);
      nue := 'Techo ' || per || ': S/ ' || coalesce(n ->> 'apm_a1', '0');
    when 'pm2_tarea' then
      sec := 'PM2 · Tareas'; reg := n ->> 'id_tarea'; des := coalesce(n ->> 'codigo', '') || ' ' || coalesce(n ->> 'nombre', '');
      nue := 'Meta ' || per || ': ' || coalesce(n ->> 'total_a1', '0') || ' ' || coalesce(n ->> 'um', '');
    when 'pm3_recurso' then
      sec := 'PM3 · Recursos'; reg := n ->> 'id_rec';
      des := coalesce(n ->> 'recurso', '') || ' (tarea ' || coalesce(n ->> 'codigo_tarea', '') || ', ' || coalesce(n ->> 'clasificador', '') || ')';
      nue := case when n ->> 'estado' = 'DEMANDA ADICIONAL' then 'No priorizada · ' else '' end || per || ': S/ ' || coalesce(n ->> 'total_a1', '0');
    when 'nmp' then
      sec := 'NMP'; reg := n ->> 'numero'; des := coalesce(n ->> 'clasificador', '') || ' · FF ' || split_part(coalesce(n ->> 'ff', ''), '-', 1);
      nue := 'Crédito S/ ' || coalesce(n ->> 'credito', '0') || ' · Anulación S/ ' || coalesce(n ->> 'anulacion', '0');
    else sec := tg_table_name; reg := ''; des := '';
  end case;

  if tg_op = 'INSERT' then
    insert into poi_prueba.historial (usuario, accion, origen, centro_costo, periodo, id_ao, seccion, registro, descripcion, operacion, campo, antes, despues)
    values (usr, acc, n ->> 'origen', n ->> 'centro_costo', per, n ->> 'id_ao', sec, reg, des, 'Nuevo', null, null, nue);
    return null;
  end if;

  for k in select jsonb_object_keys(n) loop
    continue when (o -> k) is not distinct from (n -> k);
    lbl := poi_prueba.hist_campo(k, per);
    continue when lbl is null;
    continue when jsonb_typeof(o -> k) = 'number' and jsonb_typeof(n -> k) = 'number' and (o ->> k)::numeric = (n ->> k)::numeric;
    continue when poi_prueba.hist_val(k, o -> k) = poi_prueba.hist_val(k, n -> k); -- de vacío a vacío (nulo y texto en blanco) no es un cambio
    if jsonb_typeof(n -> k) = 'array' or jsonb_typeof(o -> k) = 'array' then
      for i in 1..greatest(coalesce(jsonb_array_length(case when jsonb_typeof(n -> k) = 'array' then n -> k end), 0),
                           coalesce(jsonb_array_length(case when jsonb_typeof(o -> k) = 'array' then o -> k end), 0)) loop
        if (o -> k -> (i - 1)) is distinct from (n -> k -> (i - 1))
           and coalesce((o -> k ->> (i - 1))::numeric, 0) is distinct from coalesce((n -> k ->> (i - 1))::numeric, 0) then
          insert into poi_prueba.historial (usuario, accion, origen, centro_costo, periodo, id_ao, seccion, registro, descripcion, operacion, campo, antes, despues)
          values (usr, acc, n ->> 'origen', n ->> 'centro_costo', per, n ->> 'id_ao', sec, reg, des, 'Cambio',
                  lbl || ' ' || coalesce(mes[i], i::text), coalesce(o -> k ->> (i - 1), '0'), coalesce(n -> k ->> (i - 1), '0'));
        end if;
      end loop;
    else
      insert into poi_prueba.historial (usuario, accion, origen, centro_costo, periodo, id_ao, seccion, registro, descripcion, operacion, campo, antes, despues)
      values (usr, acc, n ->> 'origen', n ->> 'centro_costo', per, n ->> 'id_ao', sec, reg, des, 'Cambio',
              lbl, poi_prueba.hist_val(k, o -> k), poi_prueba.hist_val(k, n -> k));
    end if;
  end loop;
  return null;
end $function$;
