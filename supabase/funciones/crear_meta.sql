-- poi_prueba.crear_meta(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.crear_meta(s jsonb, cc text, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  v_aoi text := poi_prueba.t(b ->> 'aoi');
  v_nom text := poi_prueba.t(b ->> 'nombre', 500);
  v_um  text := poi_prueba.t(b ->> 'unidad_medida', 100);
  per int := poi_prueba.per_activo();
  base poi_prueba.ao; n int; k int; v_id text; v_sf text; est text;
begin
  if coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if v_nom = '' then perform poi_prueba.falla('Escribe el nombre de la meta.'); end if;
  if v_um = '' then perform poi_prueba.falla('Escribe la unidad de medida de la meta.'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = per) <> 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado: solo se puede consultar.'); end if;
  if s ->> 'r' <> 'OPP' then
    est := poi_prueba.registro_estado(per, cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then
      perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar. Si necesitas corregir algo, pide a OPP que lo habilite.');
    end if;
  end if;
  select * into base from poi_prueba.ao where centro_costo = cc and periodo = per and aoi_codigo = v_aoi order by orden, id_ao limit 1;
  if not found then perform poi_prueba.falla('La AOI ' || v_aoi || ' no tiene metas en el centro de costo ' || cc || '.'); end if;

  perform pg_advisory_xact_lock(hashtext('poi_prueba.crear_meta'));
  select coalesce(max(substring(id_ao from '(\d+)$')::int), 0) + 1 into n from poi_prueba.ao where periodo = per;
  v_id := 'AO' || right(per::text, 2) || '-' || lpad(n::text, greatest(3, length(n::text)), '0');
  select coalesce(max(substring(sec_func_2027 from '^N(\d+)$')::int), 0) + 1 into k from poi_prueba.ao where periodo = per;
  v_sf := 'N' || lpad(k::text, greatest(3, length(k::text)), '0');

  insert into poi_prueba.ao (id_ao, orden, cu_efp, sec_func_2027, organo, centro_costo, unidad_organica, cod_oei, oei, cod_aei, aei,
                      tipo, cod_producto, producto, programa, actividad_efp, funcion, div_fun, grp_fun,
                      nombre_ao, unidad_medida, departamento, provincia, distrito, periodo, aoi_codigo,
                      pa_repr, pa_acum, pa_um, pa_propio, actualizado, actualizado_por)
  values (v_id, coalesce((select max(orden) from poi_prueba.ao where periodo = per), 0) + 1, 'NUEVA-' || v_id, v_sf, base.organo, cc, base.unidad_organica,
          base.cod_oei, base.oei, base.cod_aei, base.aei, base.tipo, base.cod_producto, base.producto, base.programa, base.actividad_efp,
          base.funcion, base.div_fun, base.grp_fun, v_nom, v_um, base.departamento, base.provincia, base.distrito, per, v_aoi,
          false, true, v_um, false, now(), s ->> 'u');

  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'crearMeta', v_id || ' · ' || v_sf || ' · AOI ' || v_aoi || ' · ' || v_nom);
  perform poi_prueba.hist_evento(s ->> 'u', 'crearMeta', cc, per, 'Creó la meta nueva ' || v_sf || ' «' || v_nom || '» (sin techo) en la AOI ' || v_aoi);
  return jsonb_build_object('ok', true, 'id_ao', v_id, 'sec_func', v_sf);
end $function$;
