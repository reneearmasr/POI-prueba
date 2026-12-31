-- Botón «+ Actividad nueva» en Programación (POI de prueba). Re-ejecutable.
-- crear_actividad: crea la AOI y su primera meta, sin crédito. codigo_aoi: reemplaza el código provisional AOI-N001 por el de CEPLAN.
begin;
set local role poi_pruebas_dev;
create or replace function poi_prueba.crear_actividad(s jsonb, cc text, b jsonb) returns jsonb
language plpgsql as $$
declare
  v_nom text := poi_prueba.t(b ->> 'nombre', 500);
  v_um  text := poi_prueba.t(b ->> 'unidad_medida', 100);
  v_cod text := upper(poi_prueba.t(b ->> 'codigo', 30));
  v_aei text := poi_prueba.t(b ->> 'aei', 20);
  v_base text := poi_prueba.t(b ->> 'base', 20);
  per int := poi_prueba.per_activo();
  ae poi_prueba.pei_elemento; oe poi_prueba.pei_elemento; un poi_prueba.ao; ba poi_prueba.ao;
  est text; otro text; n int; k int; v_id text; v_sf text;
begin
  if coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = per) is distinct from 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado: solo se puede consultar.'); end if;
  if s ->> 'r' is distinct from 'OPP' then
    est := poi_prueba.registro_estado(per, cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then
      perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar. Si necesitas corregir algo, pide a OPP que lo habilite.');
    end if;
  end if;
  if v_nom = '' then perform poi_prueba.falla('Escribe el nombre de la actividad operativa.'); end if;
  if v_um = '' then perform poi_prueba.falla('Escribe la unidad de medida.'); end if;
  select * into ae from poi_prueba.pei_elemento where codigo = v_aei and tipo = 'AEI';
  if not found then perform poi_prueba.falla('Elige la acción estratégica institucional (AEI) a la que contribuye.'); end if;
  select * into oe from poi_prueba.pei_elemento where codigo = ae.oei and tipo = 'OEI';
  -- Órgano, unidad y ubigeo salen de una actividad de la misma unidad; la cadena funcional, solo de la que se eligió
  select * into un from poi_prueba.ao where periodo = per and centro_costo = cc order by orden, id_ao limit 1;
  if not found then perform poi_prueba.falla('No hay actividades cargadas para ' || cc || ' en este periodo. Pide a OPP que revise el centro de costo.'); end if;
  if v_base <> '' then
    select * into ba from poi_prueba.ao where id_ao = v_base and periodo = per and centro_costo = cc;
    if not found then perform poi_prueba.falla('La cadena funcional elegida no pertenece a ' || cc || '.'); end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('poi_prueba.crear_meta'));
  if exists (select 1 from poi_prueba.aoi where periodo = per and centro_costo = cc and poi_prueba.nnorm(nombre) = poi_prueba.nnorm(v_nom)) then
    perform poi_prueba.falla('Ya hay una actividad operativa con ese nombre en ' || cc || '. Si es otra meta de la misma actividad, usa «+ Meta nueva».');
  end if;
  if v_cod = '' then
    select coalesce(max(substring(codigo from '^AOI-N(\d+)$')::int), 0) + 1 into k from poi_prueba.aoi where periodo = per;
    v_cod := 'AOI-N' || lpad(k::text, greatest(3, length(k::text)), '0');
  else
    if v_cod !~ '^AOI\d{6,}$' then perform poi_prueba.falla('El código de la AOI debe tener la forma AOI00171700016. Si todavía no lo tienes, déjalo en blanco.'); end if;
    select centro_costo into otro from poi_prueba.aoi where periodo = per and codigo = v_cod;
    if found then perform poi_prueba.falla('La AOI ' || v_cod || ' ya está registrada en ' || otro || '.'); end if;
  end if;
  select coalesce(max(substring(id_ao from '(\d+)$')::int), 0) + 1 into n from poi_prueba.ao where periodo = per;
  v_id := 'AO' || right(per::text, 2) || '-' || lpad(n::text, greatest(3, length(n::text)), '0');
  select coalesce(max(substring(sec_func_2027 from '^N(\d+)$')::int), 0) + 1 into k from poi_prueba.ao where periodo = per;
  v_sf := 'N' || lpad(k::text, greatest(3, length(k::text)), '0');

  insert into poi_prueba.aoi (periodo, codigo, centro_costo, nombre, unidad_medida, departamento, provincia, distrito, cod_oei, oei, cod_aei, aei, actualizado, actualizado_por)
  values (per, v_cod, cc, v_nom, v_um, un.departamento, un.provincia, un.distrito, ae.oei, oe.descripcion, ae.codigo, ae.descripcion, now(), s ->> 'u');
  insert into poi_prueba.ao (id_ao, orden, cu_efp, sec_func_2027, organo, centro_costo, unidad_organica, cod_oei, oei, cod_aei, aei,
                      tipo, cod_producto, producto, programa, actividad_efp, funcion, div_fun, grp_fun,
                      nombre_ao, unidad_medida, departamento, provincia, distrito, periodo, aoi_codigo,
                      pa_repr, pa_acum, pa_um, pa_propio, actualizado, actualizado_por)
  values (v_id, coalesce((select max(orden) from poi_prueba.ao where periodo = per), 0) + 1, 'NUEVA-' || v_id, v_sf, un.organo, cc, un.unidad_organica,
          ae.oei, oe.descripcion, ae.codigo, ae.descripcion, ba.tipo, ba.cod_producto, ba.producto, ba.programa, ba.actividad_efp,
          ba.funcion, ba.div_fun, ba.grp_fun, v_nom, v_um, un.departamento, un.provincia, un.distrito, per, v_cod,
          true, true, v_um, false, now(), s ->> 'u');

  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'crearActividad', v_cod || ' · ' || cc || ' · ' || v_id || ' · ' || v_sf || ' · ' || v_nom);
  perform poi_prueba.hist_evento(s ->> 'u', 'crearActividad', cc, per, 'Creó la actividad operativa ' || v_cod || ' «' || v_nom || '» con la meta ' || v_sf || ' (sin techo)');
  return jsonb_build_object('ok', true, 'codigo', v_cod, 'id_ao', v_id, 'sec_func', v_sf);
end $$;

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
revoke all on function poi_prueba.crear_actividad(jsonb, text, jsonb), poi_prueba.codigo_aoi(jsonb, text, jsonb) from public, anon, authenticated;

-- guardar_aoi acepta la ficha de una actividad con código provisional; la API y los permisos reciben las dos acciones
do $do$
declare d text;
begin
  d := pg_get_functiondef('poi_prueba.guardar_aoi(jsonb,text,jsonb)'::regprocedure);
  if position('AOI-N' in d) = 0 then
    d := replace(d, $x$if v_cod !~ '^AOI\d{6,}$' then$x$, $x$if v_cod !~ '^AOI\d{6,}$' and not (v_cod ~ '^AOI-N\d{3,}$' and exists (select 1 from poi_prueba.aoi x where x.periodo = per and x.codigo = v_cod)) then$x$);
    if position('AOI-N' in d) = 0 then raise exception 'No se pudo ajustar guardar_aoi'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
  if position('crearActividad' in d) = 0 then
    d := replace(d, $x$    when 'crearMeta'        then return poi_prueba.crear_meta(s, cc, p);$x$, $x$    when 'crearMeta'        then return poi_prueba.crear_meta(s, cc, p);
    when 'crearActividad'   then return poi_prueba.crear_actividad(s, cc, p);
    when 'codigoAOI'        then return poi_prueba.codigo_aoi(s, cc, p);$x$);
    if position('crearActividad' in d) = 0 then raise exception 'No se pudo agregar crearActividad a la API'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('poi_prueba.roles_accion(text,text,text)'::regprocedure);
  if position('crearActividad' in d) = 0 then
    d := replace(d, $x$'crearMeta','enviarAlta'$x$, $x$'crearMeta','crearActividad','codigoAOI','enviarAlta'$x$);
    if position('crearActividad' in d) = 0 then raise exception 'No se pudo ajustar roles_accion'; end if;
    execute d;
  end if;
end $do$;
commit;
