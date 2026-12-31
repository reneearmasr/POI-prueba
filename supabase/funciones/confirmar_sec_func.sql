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
