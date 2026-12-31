-- Eliminar una actividad o meta creada por error. Se puede volver a ejecutar.
begin;
set local role poi_pruebas_dev;
-- Elimina una actividad creada con «+ Actividad nueva» (aoi) o una meta creada con «+ Meta nueva» (id_ao), con sus tareas y recursos.
-- Nunca toca lo que vino de la Ley ni lo que ya tiene trámites, seguimiento o versión cerrada. Queda en el historial.
create or replace function poi_prueba.eliminar_nueva(s jsonb, cc text, b jsonb) returns jsonb language plpgsql as $$
declare
  per int := poi_prueba.per_activo(); v_aoi text := upper(poi_prueba.t(b ->> 'aoi', 30)); v_ao text := poi_prueba.t(b ->> 'id_ao', 20);
  ids text[]; tareas text[]; nom text; est text; r record; hay boolean; nt int; nr int; det text;
begin
  if coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = per) is distinct from 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado: solo se puede consultar.'); end if;
  if s ->> 'r' is distinct from 'OPP' then
    est := poi_prueba.registro_estado(per, cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar.'); end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('poi_prueba.crear_meta'));
  if v_ao <> '' then
    select a.aoi_codigo, coalesce(nullif(a.nombre_ao, ''), a.id_ao) into v_aoi, nom from poi_prueba.ao a where a.id_ao = v_ao and a.periodo = per and a.centro_costo = cc;
    if not found then perform poi_prueba.falla('La meta no pertenece a ' || cc || '.'); end if;
    if not exists (select 1 from poi_prueba.ao a where a.periodo = per and a.aoi_codigo = v_aoi and a.id_ao <> v_ao) then perform poi_prueba.falla('Es la única meta de la actividad: usa «Eliminar actividad».'); end if;
    ids := array[v_ao];
  else
    select x.nombre into nom from poi_prueba.aoi x where x.periodo = per and x.codigo = v_aoi and x.centro_costo = cc for update;
    if not found then perform poi_prueba.falla('La actividad no pertenece a ' || cc || '.'); end if;
    select array_agg(a.id_ao order by a.id_ao) into ids from poi_prueba.ao a where a.periodo = per and a.aoi_codigo = v_aoi;
  end if;
  perform 1 from poi_prueba.ao a where a.id_ao = any(ids) for update;
  if ids is null or exists (select 1 from poi_prueba.ao a where a.id_ao = any(ids) and coalesce(a.cu_efp, '') not like 'NUEVA-%') then
    perform poi_prueba.falla('Solo se elimina lo creado en el portal. Esta actividad viene de la Ley o del POI cargado.');
  end if;
  if s ->> 'r' is distinct from 'OPP' and exists (select 1 from unnest(ids) i where not poi_prueba.sf_pend(i)) then
    perform poi_prueba.falla('Presupuesto ya confirmó su sec_func: pide a OPP que la elimine.');
  end if;
  select coalesce(array_agg(t.id_tarea), '{}') into tareas from poi_prueba.pm2_tarea t where t.id_ao = any(ids);
  -- Cualquier otra tabla que la mencione impide eliminarla: solicitudes, saldos, plan de gestión, seguimiento, versiones…
  for r in
    select c.relname t, a.attname::text col from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relnamespace = 'poi_prueba'::regnamespace and c.relkind = 'r' and c.relname !~ '^bk_'
       and c.relname not in ('ao', 'aoi', 'pm2_tarea', 'pm3_recurso', 'sec_func_pend', 'historial') and a.attname in ('id_ao', 'id_tarea', 'aoi')
  loop
    continue when r.col = 'aoi' and v_ao <> '';
    execute format('select exists (select 1 from poi_prueba.%I x where x.%I::text = any($1))', r.t, r.col) into hay
      using case r.col when 'id_ao' then ids when 'id_tarea' then tareas else array[v_aoi] end;
    if hay then
      perform poi_prueba.falla('No se puede eliminar «' || nom || '»: ya tiene ' || case
        when r.t like 'nmp%' then 'una nota de modificación' when r.t like 'cert%' or r.t = 'ccp' then 'una solicitud de certificación'
        when r.t = 'alta' then 'una solicitud de alta' when r.t like 'version%' then 'una versión cerrada del POI' when r.t like 'plan%' then 'un vínculo con el Plan de Gestión'
        when r.t like 'sm%' or r.t like 'contribucion%' then 'seguimiento físico o reprogramación' else 'información presupuestal registrada' end || '.');
    end if;
  end loop;
  if exists (select 1 from poi_prueba.nmp_borrador x cross join unnest(ids) i where position('"' || i || '"' in x.datos::text) > 0)
     or exists (select 1 from poi_prueba.cert_borrador x cross join unnest(ids) i where position('"' || i || '"' in x.datos::text) > 0) then
    perform poi_prueba.falla('No se puede eliminar «' || nom || '»: está en un borrador de nota o de certificación. Elimina primero el borrador.');
  end if;
  det := (select string_agg(a.id_ao || ' · sec_func ' || a.sec_func_2027, ', ' order by a.id_ao) from poi_prueba.ao a where a.id_ao = any(ids));
  delete from poi_prueba.pm3_recurso where id_ao = any(ids); get diagnostics nr = row_count;
  delete from poi_prueba.pm2_tarea where id_ao = any(ids); get diagnostics nt = row_count;
  delete from poi_prueba.ao where id_ao = any(ids);
  if v_ao = '' then delete from poi_prueba.aoi where periodo = per and codigo = v_aoi and centro_costo = cc; end if;
  det := case when v_ao = '' then 'la actividad operativa ' || v_aoi else 'la meta de la AOI ' || v_aoi end || ' «' || nom || '» (' || det || '; ' || nt || ' tareas, ' || nr || ' recursos)';
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'eliminarNueva', cc || ' · ' || det);
  perform poi_prueba.hist_evento(s ->> 'u', 'eliminarNueva', cc, per, 'Eliminó ' || det);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function poi_prueba.eliminar_nueva(jsonb, text, jsonb) from public, anon, authenticated;
do $do$
declare d text;
begin
  d := pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
  if position('eliminarNueva' in d) = 0 then
    if position($x$    when 'codigoAOI'        then return poi_prueba.codigo_aoi(s, cc, p);$x$ in d) = 0 then raise exception 'No se pudo ajustar poi_prueba.api'; end if;
    execute replace(d, $x$    when 'codigoAOI'        then return poi_prueba.codigo_aoi(s, cc, p);$x$, $x$    when 'codigoAOI'        then return poi_prueba.codigo_aoi(s, cc, p);
    when 'eliminarNueva'    then return poi_prueba.eliminar_nueva(s, cc, p);$x$);
  end if;
  d := pg_get_functiondef('poi_prueba.roles_accion(text,text,text)'::regprocedure);
  if position('eliminarNueva' in d) = 0 then
    if position($x$'crearActividad','codigoAOI',$x$ in d) = 0 then raise exception 'No se pudo ajustar poi_prueba.roles_accion'; end if;
    execute replace(d, $x$'crearActividad','codigoAOI',$x$, $x$'crearActividad','codigoAOI','eliminarNueva',$x$);
  end if;
end $do$;
commit;
