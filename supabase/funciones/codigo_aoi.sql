-- Cambia el código provisional (AOI-N001) por el que asigna CEPLAN. Los códigos definitivos no se cambian aquí.
create or replace function poi_prueba.codigo_aoi(s jsonb, cc text, b jsonb) returns jsonb
language plpgsql as $$
declare
  v_ant text := upper(poi_prueba.t(b ->> 'codigo', 30));
  v_cod text := upper(poi_prueba.t(b ->> 'nuevo', 30));
  per int := poi_prueba.per_activo(); est text; otro text;
begin
  if coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = per) is distinct from 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado: solo se puede consultar.'); end if;
  if s ->> 'r' is distinct from 'OPP' then
    est := poi_prueba.registro_estado(per, cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar.'); end if;
  end if;
  if v_ant !~ '^AOI-N\d{3,}$' then perform poi_prueba.falla('Solo se cambia el código provisional de una actividad nueva.'); end if;
  if v_cod !~ '^AOI\d{6,}$' then perform poi_prueba.falla('El código de la AOI debe tener la forma AOI00171700016.'); end if;
  perform pg_advisory_xact_lock(hashtext('poi_prueba.crear_meta'));
  perform 1 from poi_prueba.aoi where periodo = per and codigo = v_ant and centro_costo = cc for update;
  if not found then perform poi_prueba.falla('La actividad ' || v_ant || ' no pertenece a ' || cc || '.'); end if;
  select centro_costo into otro from poi_prueba.aoi where periodo = per and codigo = v_cod;
  if found then perform poi_prueba.falla('La AOI ' || v_cod || ' ya está registrada en ' || otro || '.'); end if;
  if exists (select 1 from poi_prueba.sm1_ficha where aoi = v_ant) or exists (select 1 from poi_prueba.sm1_historial where aoi = v_ant) or exists (select 1 from poi_prueba.sm1_pdf where aoi = v_ant) or exists (select 1 from poi_prueba.sm2_lote where aoi = v_ant) then
    perform poi_prueba.falla('La actividad ' || v_ant || ' ya tiene seguimiento físico o reprogramación. Pide a OPP que cambie el código.');
  end if;
  update poi_prueba.aoi set codigo = v_cod, actualizado = now(), actualizado_por = s ->> 'u' where periodo = per and codigo = v_ant and centro_costo = cc;
  update poi_prueba.ao set aoi_codigo = v_cod, actualizado = now(), actualizado_por = s ->> 'u' where periodo = per and aoi_codigo = v_ant and centro_costo = cc;
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'codigoAOI', v_ant || ' → ' || v_cod || ' · ' || cc);
  perform poi_prueba.hist_evento(s ->> 'u', 'codigoAOI', cc, per, 'Asignó el código ' || v_cod || ' a la actividad operativa ' || v_ant);
  return jsonb_build_object('ok', true, 'codigo', v_cod);
end $$;
