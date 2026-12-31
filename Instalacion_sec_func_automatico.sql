-- Sec_func automático de las metas nuevas y su confirmación por el sectorista de Presupuesto. Se puede volver a ejecutar.
begin;
set local role poi_pruebas_dev;

-- Metas nuevas cuyo sec_func se numeró solo y falta confirmar. Al confirmarlo sale de la lista; queda en el historial.
create table if not exists poi_prueba.sec_func_pend (
  id_ao text primary key references poi_prueba.ao(id_ao) on delete cascade,
  creado timestamptz not null default now()
);
alter table poi_prueba.sec_func_pend enable row level security;
revoke all on poi_prueba.sec_func_pend from public, anon, authenticated;

-- El siguiente al último sec_func del año: data SIAF de ese año o, si aún no hay corte, las metas de la Ley cargadas en el POI
create or replace function poi_prueba.sec_func_sig(per int) returns text language sql stable as $$
  select lpad((greatest(
    (select max(s.sec_func::int) from poi_prueba.siaf s where s.anio = per and s.sec_func ~ '^\d{1,4}$'),
    (select max(a.sec_func_2027::int) from poi_prueba.ao a where a.periodo = per and a.sec_func_2027 ~ '^\d{1,4}$'), 0) + 1)::text, 4, '0')
$$;
create or replace function poi_prueba.sf_pend(id text) returns boolean language sql stable as $$
  select exists (select 1 from poi_prueba.sec_func_pend p where p.id_ao = id)
$$;
-- Cambia el número de una meta y el de sus solicitudes
create or replace function poi_prueba.sec_func_cambia(v_id text, nuevo text, u text) returns void language plpgsql as $$
declare ant text;
begin
  select sec_func_2027 into ant from poi_prueba.ao where id_ao = v_id;
  if ant = nuevo then return; end if;
  update poi_prueba.ao set sec_func_2027 = nuevo, actualizado = now(), actualizado_por = u where id_ao = v_id;
  update poi_prueba.nmp n set sec_func = nuevo where n.id_ao = v_id and n.sec_func = ant;
  update poi_prueba.cert_item i set sec_func = nuevo,
         tarea = case when left(i.tarea, length(ant) + 1) = ant || '.' then nuevo || substr(i.tarea, length(ant) + 1) else i.tarea end,
         recurso = case when left(i.recurso, length(ant) + 1) = ant || '.' then nuevo || substr(i.recurso, length(ant) + 1) else i.recurso end
   where i.id_ao = v_id and i.sec_func = ant;
end $$;
-- El sectorista de Presupuesto (SEC_UP) o ADMIN confirma el número o escribe el que asignó el SIAF
create or replace function poi_prueba.confirmar_sec_func(s jsonb, rol_poi text, cc text, b jsonb) returns jsonb language plpgsql as $$
declare
  per int := poi_prueba.per_activo(); a poi_prueba.ao; o poi_prueba.ao; v_sf text := poi_prueba.t(b ->> 'sec_func', 10); v_otro text;
begin
  if coalesce(rol_poi, '') not in ('ADMIN', 'SEC_UP') then perform poi_prueba.falla('El sec_func lo confirma el sectorista de Presupuesto (UP).'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = per) is distinct from 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado: solo se puede consultar.'); end if;
  if v_sf !~ '^\d{1,4}$' or v_sf::int = 0 then perform poi_prueba.falla('Escribe el sec_func con números, por ejemplo 0202.'); end if;
  v_sf := lpad(v_sf, 4, '0');
  perform pg_advisory_xact_lock(hashtext('poi_prueba.crear_meta'));
  select * into a from poi_prueba.ao where id_ao = poi_prueba.t(b ->> 'id_ao') and periodo = per and (coalesce(cc, '') = '' and rol_poi = 'ADMIN' or centro_costo = cc) for update;
  if not found then perform poi_prueba.falla('La meta no pertenece al centro de costo seleccionado.'); end if;
  if not poi_prueba.sf_pend(a.id_ao) then perform poi_prueba.falla('El sec_func ' || a.sec_func_2027 || ' ya está confirmado.'); end if;
  select * into o from poi_prueba.ao where periodo = per and id_ao <> a.id_ao and sec_func_2027 ~ '^\d{1,4}$' and sec_func_2027::int = v_sf::int limit 1;
  if found and not poi_prueba.sf_pend(o.id_ao) then
    perform poi_prueba.falla('El sec_func ' || v_sf || ' ya es de otra meta (' || o.centro_costo || ' · ' || coalesce(nullif(o.nombre_ao, ''), o.finalidad, o.id_ao) || ').');
  elsif found then
    -- Otra meta por confirmar tenía ese número: toma el siguiente libre
    v_otro := poi_prueba.sec_func_sig(per);
    perform poi_prueba.sec_func_cambia(o.id_ao, v_otro, s ->> 'u');
    perform poi_prueba.hist_evento(s ->> 'u', 'confirmarSecFunc', o.centro_costo, per, 'El sec_func por confirmar ' || v_sf || ' de la meta ' || o.id_ao || ' pasó a ' || v_otro);
  end if;
  perform poi_prueba.sec_func_cambia(a.id_ao, v_sf, s ->> 'u');
  delete from poi_prueba.sec_func_pend where id_ao = a.id_ao;
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'confirmarSecFunc', a.id_ao || ' · ' || a.sec_func_2027 || ' → ' || v_sf);
  perform poi_prueba.hist_evento(s ->> 'u', 'confirmarSecFunc', a.centro_costo, per, 'Confirmó el sec_func ' || v_sf || ' de la meta «' || coalesce(nullif(a.nombre_ao, ''), a.id_ao) || '»' || case when a.sec_func_2027 <> v_sf then ' (era ' || a.sec_func_2027 || ')' else '' end);
  return jsonb_build_object('ok', true, 'sec_func', v_sf);
end $$;
revoke all on function poi_prueba.sec_func_sig(int), poi_prueba.sf_pend(text), poi_prueba.sec_func_cambia(text, text, text), poi_prueba.confirmar_sec_func(jsonb, text, text, jsonb) from public, anon, authenticated;

do $do$
declare r record; d text; n int;
begin
  for r in select * from (values
    ('crear_meta', 1, $x$select coalesce(max(substring(sec_func_2027 from '^N(\d+)$')::int), 0) + 1 into k from poi_prueba.ao where periodo = per;$x$,
      $x$v_sf := poi_prueba.sec_func_sig(per);$x$),
    ('crear_meta', 1, $x$  v_sf := 'N' || lpad(k::text, greatest(3, length(k::text)), '0');
$x$,
      $x$$x$),
    ('crear_meta', 1, $x$  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'crearMeta'$x$,
      $x$  insert into poi_prueba.sec_func_pend (id_ao) values (v_id);
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'crearMeta'$x$),
    ('crear_actividad', 1, $x$select coalesce(max(substring(sec_func_2027 from '^N(\d+)$')::int), 0) + 1 into k from poi_prueba.ao where periodo = per;$x$,
      $x$v_sf := poi_prueba.sec_func_sig(per);$x$),
    ('crear_actividad', 1, $x$  v_sf := 'N' || lpad(k::text, greatest(3, length(k::text)), '0');
$x$,
      $x$$x$),
    ('crear_actividad', 1, $x$  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'crearActividad'$x$,
      $x$  insert into poi_prueba.sec_func_pend (id_ao) values (v_id);
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'crearActividad'$x$),
    ('seguimiento', 1, $x$else o.sec_func_2026 end ~ '^\d+$' group by 1$x$,
      $x$else o.sec_func_2026 end ~ '^\d+$' and not (a = per and poi_prueba.sf_pend(o.id_ao)) group by 1$x$),
    ('seguimiento', 1, $x$o.sec_func_2027 ~ '^\d+$' group by 1, 2, 3, 4$x$,
      $x$o.sec_func_2027 ~ '^\d+$' and not poi_prueba.sf_pend(o.id_ao) group by 1, 2, 3, 4$x$),
    ('seg_recursos', 1, $x$o.sec_func_2027 ~ '^\d+$' and (($x$,
      $x$o.sec_func_2027 ~ '^\d+$' and not poi_prueba.sf_pend(o.id_ao) and (($x$),
    ('reporte_gerencial', 2, $x$a.sec_func_2027 ~ '^[0-9]+$'$x$,
      $x$a.sec_func_2027 ~ '^[0-9]+$' and not poi_prueba.sf_pend(a.id_ao)$x$),
    ('alertas_poi', 1, $x$from x join cm using (id_ao)
$x$,
      $x$from x join cm using (id_ao)
    union all select 'sf_conf', a.id_ao, a.centro_costo, coalesce(nullif(a.nombre_ao, ''), a.finalidad), null, a.sec_func_2027 from poi_prueba.ao a join poi_prueba.sec_func_pend p on p.id_ao = a.id_ao where a.periodo = per and (ccf is null or a.centro_costo = ccf)
$x$),
    ('roles_accion', 1, $x$(accion='registro' and op='enviar')))$x$,
      $x$(accion='registro' and op='enviar')))
          or (rol_poi='SEC_UP' and accion='confirmarSecFunc')$x$),
    ('api', 1, $x$    when 'codigoAOI'        then return poi_prueba.codigo_aoi(s, cc, p);$x$,
      $x$    when 'codigoAOI'        then return poi_prueba.codigo_aoi(s, cc, p);
    when 'confirmarSecFunc' then return poi_prueba.confirmar_sec_func(s, case when v2 then rol_poi when s ->> 'r' = 'OPP' then 'ADMIN' end, cc, p);$x$),
    ('api', 1, $x$      return r || jsonb_build_object('leido', now(), 'accesos_poi',$x$,
      $x$      r := r || jsonb_build_object('sf_pend', coalesce((select jsonb_agg(q.id_ao) from poi_prueba.sec_func_pend q join poi_prueba.ao a on a.id_ao = q.id_ao where coalesce(cc, '') = '' or a.centro_costo = cc), '[]'::jsonb),
        'sf_confirma', case when v2 then coalesce(rol_poi, '') in ('ADMIN', 'SEC_UP') else s ->> 'r' = 'OPP' end);
      return r || jsonb_build_object('leido', now(), 'accesos_poi',$x$)
  ) v(fn, veces, de, a) loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p join pg_namespace x on x.oid = p.pronamespace where x.nspname = 'poi_prueba' and p.proname = r.fn;
    continue when r.a <> '' and position(r.a in d) > 0;
    n := (length(d) - length(replace(d, r.de, ''))) / length(r.de);
    continue when r.a = '' and n = 0;
    if n <> r.veces then raise exception 'No se pudo ajustar % (%)', r.fn, n; end if;
    execute replace(d, r.de, r.a);
  end loop;
end $do$;

-- Las metas nuevas que ya tenían un número temporal (N001, N002…) toman el siguiente y quedan por confirmar
do $do$
declare r record;
begin
  for r in select id_ao, periodo from poi_prueba.ao where sec_func_2027 ~ '^N\d+$' order by periodo, substring(sec_func_2027 from 2)::int loop
    insert into poi_prueba.sec_func_pend (id_ao) values (r.id_ao) on conflict do nothing;
    perform poi_prueba.sec_func_cambia(r.id_ao, poi_prueba.sec_func_sig(r.periodo), 'instalación');
  end loop;
end $do$;
commit;
