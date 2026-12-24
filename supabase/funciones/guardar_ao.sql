-- poi_prueba.guardar_ao(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.guardar_ao(s jsonb, cc text, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  v_id     text := poi_prueba.t(b ->> 'id_ao');
  a        poi_prueba.ao;
  p1       jsonb := coalesce(b -> 'pa1', '{}');
  v_origen text := case when b ->> 'origen' = 'Importado' and s ->> 'r' = 'OPP' then 'Importado' else 'Portal' end;
  v_user   text := s ->> 'u';
  ys text[]; k int;
  e jsonb; v_tid text; v_rid text; max_t int; max_r int; v_elim boolean; v_dem boolean;
  v_cod text; v_nom text; an jsonb; avisos text[] := '{}'; excesos text[] := '{}';
  tot numeric; d int; maxd int; x text; y2 text;
  pr poi_prueba.partida; hay_p boolean; ex poi_prueba.pm3_recurso; hay_ex boolean;
  r record; apm numeric; prog numeric; ndem int; mdem numeric;
begin
  select * into a from poi_prueba.ao where id_ao = v_id;
  if not found then perform poi_prueba.falla('La actividad operativa ' || v_id || ' no existe.'); end if;
  if a.centro_costo <> cc then perform poi_prueba.falla('La actividad ' || v_id || ' no pertenece a tu centro de costo.'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = a.periodo) <> 'ACTIVO' then
    perform poi_prueba.falla('El periodo ' || a.periodo || '–' || (a.periodo + 2) || ' está cerrado: solo se puede consultar.');
  end if;
  if poi_prueba.t(b ->> 'leido') <> '' and greatest((select max(actualizado) from poi_prueba.pm2_tarea where id_ao = v_id), (select max(actualizado) from poi_prueba.pm3_recurso where id_ao = v_id)) > (b ->> 'leido')::timestamptz then
    perform poi_prueba.falla('Esta actividad cambió después de que abriste la página (por una NMP aprobada u otro usuario). Recarga la página para ver lo vigente y vuelve a hacer tu cambio.');
  end if;
  if poi_prueba.t(p1 ->> 'nombre_ao') = '' then perform poi_prueba.falla('El nombre de la actividad operativa no puede quedar vacío.'); end if;
  ys := poi_prueba.ys(a.periodo);

  create temp table if not exists _t (id text, codigo text, nombre text, repr boolean, acum boolean, um text,
                        m1 numeric[], m2 numeric[], m3 numeric[], elim boolean, padre text, prof int, propio boolean) on commit drop;
  select coalesce(max(substring(id_tarea from '-T(\d+)$')::int), 0) into max_t from poi_prueba.pm2_tarea where id_ao = v_id;
  for e in select value from jsonb_array_elements(case when jsonb_typeof(b -> 'pm2') = 'array' then b -> 'pm2' else '[]' end) loop
    v_tid := poi_prueba.t(e ->> 'id');
    if v_tid <> '' and not exists (select 1 from poi_prueba.pm2_tarea where id_tarea = v_tid and id_ao = v_id) then
      perform poi_prueba.falla('Una de las tareas no pertenece a ' || v_id || '.');
    end if;
    v_elim := poi_prueba.b(e -> 'eliminar');
    if v_tid = '' and v_elim then continue; end if;
    if v_tid = '' then max_t := max_t + 1; v_tid := v_id || '-T' || lpad(max_t::text, greatest(2, length(max_t::text)), '0'); end if;
    v_cod := poi_prueba.t(e ->> 'codigo');
    v_nom := poi_prueba.t(e ->> 'nombre', 500);
    an := poi_prueba.anios(e -> 'y', 'Tarea ' || coalesce(nullif(v_cod, ''), v_nom), ys);
    if not v_elim then
      if v_cod !~ '^\d+(\.\d+)*$' then perform poi_prueba.falla('El código de la tarea "' || v_nom || '" debe ser tipo 1, 1.1, 1.1.1.'); end if;
      if v_nom = '' then perform poi_prueba.falla('Hay una tarea sin nombre (código ' || v_cod || ').'); end if;
      if poi_prueba.t(e ->> 'um') = '' then perform poi_prueba.falla('La tarea ' || v_cod || ' necesita unidad de medida.'); end if;
    end if;
    insert into _t values (v_tid, v_cod, v_nom, poi_prueba.b(e -> 'repr'), poi_prueba.b(e -> 'acum'), poi_prueba.t(e ->> 'um'),
                           poi_prueba.arr(an -> '1'), poi_prueba.arr(an -> '2'), poi_prueba.arr(an -> '3'), v_elim,
                           poi_prueba.padre(v_cod), coalesce(array_length(string_to_array(v_cod, '.'), 1), 0), poi_prueba.b(e -> 'propio'));
  end loop;
  if not exists (select 1 from _t where not elim) then perform poi_prueba.falla('La actividad debe tener al menos una tarea (PM2).'); end if;
  select codigo into x from _t where not elim group by codigo having count(*) > 1 limit 1;
  if x is not null then perform poi_prueba.falla('El código de tarea ' || x || ' está repetido.'); end if;
  select t.codigo, t.padre into x, y2 from _t t
   where not t.elim and t.padre <> '' and not exists (select 1 from _t q where not q.elim and q.codigo = t.padre) limit 1;
  if x is not null then perform poi_prueba.falla('La tarea ' || x || ' no tiene tarea padre ' || y2 || '.'); end if;
  select max(prof) into maxd from _t where not elim;
  for d in reverse (maxd - 1)..1 loop
    update _t p set
      m1 = (select array_agg(round(sm, 2) order by i) from (select i, sum(c.m1[i]) sm from _t c cross join generate_series(1, 12) i where not c.elim and c.padre = p.codigo group by i) z),
      m2 = (select array_agg(round(sm, 2) order by i) from (select i, sum(c.m2[i]) sm from _t c cross join generate_series(1, 12) i where not c.elim and c.padre = p.codigo group by i) z),
      m3 = (select array_agg(round(sm, 2) order by i) from (select i, sum(c.m3[i]) sm from _t c cross join generate_series(1, 12) i where not c.elim and c.padre = p.codigo group by i) z)
    where not p.elim and not p.propio and p.prof = d and exists (select 1 from _t c where not c.elim and c.padre = p.codigo);
  end loop;
  if not exists (select 1 from _t where not elim and repr and prof = 1) then
    -- importar_flexible: al importar solo avisa
    if v_origen = 'Importado' then avisos := avisos || 'Falta marcar como representativa al menos una tarea de primer nivel (1, 2, …) en el PA 2.'::text;
    else perform poi_prueba.falla('Marca como representativa al menos una tarea de primer nivel (1, 2, …) en la PM2.'); end if;
  end if;
  if v_origen = 'Portal' and a.pa_propio and a.pa_m is not null then
    -- la fila de la meta sigue a las tareas representativas que ya lo eran
    select poi_prueba.fila_meta(a.pa_m, array_agg(z.ma order by z.i), array_agg(z.md order by z.i)) into a.pa_m
      from (select i, sum(coalesce(q.m_a1[i], 0)) ma, sum(coalesce(t.m1[i], 0)) md from _t t join poi_prueba.pm2_tarea q on q.id_tarea = t.id cross join generate_series(1, 12) i
             where not t.elim and t.repr and t.prof = 1 and q.repr and q.codigo !~ '\.' and q.estado <> 'ELIMINADA' group by i) z having count(*) > 0;
    if not found or a.pa_m is null then select pa_m into a.pa_m from poi_prueba.ao where id_ao = v_id; end if;
  end if;
  for k in 1..3 loop
    select round(coalesce(sum(poi_prueba.tot(case k when 1 then m1 when 2 then m2 else m3 end, acum)), 0), 2)
      into tot from _t where not elim and repr and prof = 1;
    if tot = 0 then avisos := avisos || ('PM2 ' || ys[k] || ': la actividad no tiene meta física programada.'); end if;
    if k = 1 then a.meta_a1 := case when a.pa_propio and a.pa_m is not null then poi_prueba.tot(a.pa_m, coalesce(a.pa_acum, true)) else tot end; elsif k = 2 then a.meta_a2 := tot; else a.meta_a3 := tot; end if;
  end loop;

  create temp table if not exists _r (id text, tarea text, nombre text, um text, llave text, prev text, cant jsonb,
                        m1 numeric[], m2 numeric[], m3 numeric[], elim boolean, dem boolean,
                        ff text, rubro text, clasificador text, item text, concepto text, num int) on commit drop;
  select coalesce(max(substring(id_rec from '-R(\d+)$')::int), 0) into max_r from poi_prueba.pm3_recurso where id_ao = v_id;
  for e in select value from jsonb_array_elements(case when jsonb_typeof(b -> 'pm3') = 'array' then b -> 'pm3' else '[]' end) loop
    v_rid := poi_prueba.t(e ->> 'id');
    if v_rid <> '' and not exists (select 1 from poi_prueba.pm3_recurso where id_rec = v_rid and id_ao = v_id) then
      perform poi_prueba.falla('Uno de los recursos no pertenece a ' || v_id || '.');
    end if;
    v_elim := poi_prueba.b(e -> 'eliminar');
    if v_rid = '' and v_elim then continue; end if;
    if v_rid = '' then max_r := max_r + 1; v_rid := v_id || '-R' || lpad(max_r::text, greatest(2, length(max_r::text)), '0'); end if;
    v_nom := poi_prueba.t(e ->> 'nombre', 300);
    an := poi_prueba.anios(e -> 'y', 'Recurso ' || v_nom, ys);
    v_dem := poi_prueba.b(e -> 'demanda');
    select * into pr from poi_prueba.partida where id_ao = v_id and llave = poi_prueba.t(e ->> 'llave'); hay_p := found;
    select * into ex from poi_prueba.pm3_recurso where id_rec = v_rid; hay_ex := found;
    if v_dem then
      if not v_elim and v_nom = '' then perform poi_prueba.falla('Hay una propuesta no priorizada sin descripción.'); end if;
      insert into _r values (v_rid, poi_prueba.t(e ->> 'tarea'), coalesce(nullif(v_nom, ''), ex.recurso, ''), poi_prueba.t(e ->> 'um', 60), poi_prueba.t(e ->> 'llave'),
        poi_prueba.t(e ->> 'prev', 60), e -> 'cant', poi_prueba.arr(an -> '1'), poi_prueba.arr(an -> '2'), poi_prueba.arr(an -> '3'), v_elim, true,
        case when hay_p then pr.ff else poi_prueba.t(e ->> 'ff') end,
        case when hay_p then pr.rubro::text else '' end,
        coalesce(nullif(case when hay_p then pr.clasificador else poi_prueba.t(e ->> 'clasificador') end, ''), ex.clasificador, ''), case when e ? 'item' then poi_prueba.t(e ->> 'item', 20) else coalesce(ex.item_codigo, '') end, case when e ? 'concepto' then poi_prueba.t(e ->> 'concepto', 120) else coalesce(ex.concepto, '') end, case when coalesce(e ->> 'num', '') ~ '^\d+$' then (e ->> 'num')::int else ex.num end);
      continue;
    end if;
    if not v_elim then
      if v_nom = '' then perform poi_prueba.falla('Hay un recurso sin descripción.'); end if;
      if not hay_p and (poi_prueba.suma(poi_prueba.arr(an -> '1')) <> 0 or poi_prueba.suma(poi_prueba.arr(an -> '2')) <> 0 or poi_prueba.suma(poi_prueba.arr(an -> '3')) <> 0) then perform poi_prueba.falla('El recurso "' || v_nom || '" debe usar una partida (FF y clasificador) de la APM de esta actividad.'); end if;
      if not exists (select 1 from _t where not elim and codigo = poi_prueba.t(e ->> 'tarea')) then
        perform poi_prueba.falla('El recurso "' || v_nom || '" apunta a la tarea ' || poi_prueba.t(e ->> 'tarea') || ', que no existe.');
      end if;
    end if;
    insert into _r values (v_rid, poi_prueba.t(e ->> 'tarea'), coalesce(nullif(v_nom, ''), ex.recurso, ''), poi_prueba.t(e ->> 'um', 60), poi_prueba.t(e ->> 'llave'),
      poi_prueba.t(e ->> 'prev', 60), e -> 'cant', poi_prueba.arr(an -> '1'), poi_prueba.arr(an -> '2'), poi_prueba.arr(an -> '3'), v_elim, false,
      coalesce(nullif(case when hay_p then pr.ff end, ''), nullif(poi_prueba.t(e ->> 'ff'), ''), ex.ff, ''),
      coalesce(nullif(case when hay_p then pr.rubro::text end, ''), ex.rubro, ''),
      coalesce(nullif(case when hay_p then pr.clasificador end, ''), nullif(poi_prueba.t(e ->> 'clasificador'), ''), ex.clasificador, ''), case when e ? 'item' then poi_prueba.t(e ->> 'item', 20) else coalesce(ex.item_codigo, '') end, case when e ? 'concepto' then poi_prueba.t(e ->> 'concepto', 120) else coalesce(ex.concepto, '') end, case when coalesce(e ->> 'num', '') ~ '^\d+$' then (e ->> 'num')::int else ex.num end);
    update _r set llave = coalesce(nullif(llave, ''), ex.llave, '') where id = v_rid;
  end loop;
  -- meta sin partidas: basta un recurso no priorizado
  if not exists (select 1 from _r where not elim and (not dem or not exists (select 1 from poi_prueba.partida where id_ao = v_id))) then perform poi_prueba.falla('La actividad debe tener al menos un recurso (PM3).'); end if;

  for r in select p.* from poi_prueba.partida p where p.id_ao = v_id order by p.orden, p.llave loop
    for k in 1..3 loop
      apm := round(coalesce(case k when 1 then r.apm_a1 + coalesce((select sum(q.credito - q.anulacion) from poi_prueba.nmp q where q.llave = r.llave and q.estado = 'APROBADO'), 0) when 2 then r.apm_a2 else r.apm_a3 end, 0), 2);
      select round(coalesce(sum(poi_prueba.suma(case k when 1 then m1 when 2 then m2 else m3 end)), 0), 2)
        into prog from _r where not elim and not dem and llave = r.llave;
      if prog > apm then
        excesos := excesos || (coalesce(r.clasificador, '') || ' (FF' || split_part(coalesce(r.ff, ''), '-', 1) || ') ' || ys[k] || ': S/ ' || poi_prueba.fmt(prog) || ' supera la APM de S/ ' || poi_prueba.fmt(apm));
      elsif apm <> prog then
        avisos := avisos || ('PM3 ' || ys[k] || ' ' || coalesce(r.clasificador, '') || ' (' || split_part(coalesce(r.ff, ''), '-', 1) || '): programado S/ ' || poi_prueba.fmt(prog) || ' de S/ ' || poi_prueba.fmt(apm) || '.');
      end if;
    end loop;
  end loop;
  if array_length(excesos, 1) > 0 then
    perform poi_prueba.falla('La programación debe ajustarse a la APM. ' || array_to_string(excesos[1:4], '; ')
      || case when array_length(excesos, 1) > 4 then '; y ' || (array_length(excesos, 1) - 4) || ' más' else '' end
      || '. Registra el exceso como propuesta no priorizada o solicita una NMP.');
  end if;
  for r in select q.recurso, c.mto, coalesce((select poi_prueba.suma(z.m1) from _r z where z.id = q.id_rec and not z.elim and not z.dem), 0) queda
             from poi_prueba.pm3_recurso q cross join lateral (select sum(ci.monto) mto from poi_prueba.cert_item ci join poi_prueba.cert ce on ce.id = ci.cert_id
                    where ci.id_rec = q.id_rec and (ce.estado = 'APROBADO' or (ce.estado in ('POR DERIVAR', 'ENVIADO') and ci.monto > 0))) c
            where q.id_ao = v_id and c.mto > 0 loop
    if r.mto > r.queda then perform poi_prueba.falla('El recurso "' || r.recurso || '" tiene S/ ' || poi_prueba.fmt(r.mto) || ' certificado o en trámite; no puede quedar en S/ ' || poi_prueba.fmt(r.queda) || '.'); end if;
  end loop;
  select count(*), coalesce(sum(poi_prueba.suma(m1)), 0) into ndem, mdem from _r where dem and not elim;
  if ndem > 0 then
    avisos := avisos || ('Propuesta no priorizada (fuera del techo APM): ' || ndem || ' recurso(s), S/ ' || poi_prueba.fmt(mdem) || ' en ' || ys[1] || '.');
  end if;

  update poi_prueba.ao set nombre_ao = poi_prueba.t(p1 ->> 'nombre_ao'), descripcion = poi_prueba.t(p1 ->> 'descripcion'),
         beneficiarios = poi_prueba.t(p1 ->> 'beneficiarios'), indicador = poi_prueba.t(p1 ->> 'indicador'),
         medio_verificacion = poi_prueba.t(p1 ->> 'medio'),
         prioridad = case when upper(poi_prueba.t(p1 ->> 'prioridad')) in ('MUY ALTA', 'ALTA', 'MEDIA') then upper(poi_prueba.t(p1 ->> 'prioridad')) when p1 ? 'prioridad' then null else prioridad end,
         departamento = coalesce(nullif(upper(poi_prueba.t(p1 ->> 'departamento', 60)), ''), departamento),
         provincia = coalesce(nullif(upper(poi_prueba.t(p1 ->> 'provincia', 60)), ''), provincia),
         distrito = coalesce(nullif(upper(poi_prueba.t(p1 ->> 'distrito', 60)), ''), distrito),
         unidad_medida = coalesce(nullif(poi_prueba.t(p1 ->> 'unidad_medida', 100), ''), unidad_medida),
         pa_m = a.pa_m, meta_a1 = a.meta_a1, meta_a2 = a.meta_a2, meta_a3 = a.meta_a3,
         actualizado = now(), actualizado_por = v_user
   where id_ao = v_id;

  insert into poi_prueba.pm2_tarea as q (id_tarea, id_ao, centro_costo, codigo, nombre, repr, acum, um, m_a1, m_a2, m_a3,
                                  total_a1, total_a2, total_a3, estado, origen, actualizado, actualizado_por, propio, periodo)
  select id, v_id, cc, codigo, nombre, repr, acum, um, m1, m2, m3,
         poi_prueba.tot(m1, acum), poi_prueba.tot(m2, acum), poi_prueba.tot(m3, acum),
         case when elim then 'ELIMINADA' else 'ACTIVA' end, v_origen, now(), v_user,
         propio and exists (select 1 from _t c where not c.elim and c.padre = _t.codigo), a.periodo
  from _t
  on conflict (id_tarea) do update set
    codigo = excluded.codigo, nombre = coalesce(nullif(excluded.nombre, ''), q.nombre), repr = excluded.repr, acum = excluded.acum,
    um = excluded.um, m_a1 = excluded.m_a1, m_a2 = excluded.m_a2, m_a3 = excluded.m_a3,
    total_a1 = excluded.total_a1, total_a2 = excluded.total_a2, total_a3 = excluded.total_a3,
    estado = excluded.estado, origen = excluded.origen, actualizado = excluded.actualizado, actualizado_por = excluded.actualizado_por,
    propio = excluded.propio;

  insert into poi_prueba.pm3_recurso as q (id_rec, id_ao, centro_costo, codigo_tarea, recurso, um, ff, rubro, clasificador, llave, n_prevision, item_codigo, concepto, num,
                                    cant_a1, cant_a2, cant_a3, m_a1, m_a2, m_a3, total_a1, total_a2, total_a3,
                                    estado, origen, actualizado, actualizado_por, periodo)
  select id, v_id, cc, tarea, nombre, um, ff, rubro, clasificador, llave, prev, nullif(item, ''), nullif(concepto, ''), num,
         poi_prueba.t(cant ->> ys[1], 20), poi_prueba.t(cant ->> ys[2], 20), poi_prueba.t(cant ->> ys[3], 20),
         m1, m2, m3, poi_prueba.suma(m1), poi_prueba.suma(m2), poi_prueba.suma(m3),
         case when elim then 'ELIMINADA' when dem then 'DEMANDA ADICIONAL' else 'ACTIVA' end, v_origen, now(), v_user, a.periodo
  from _r
  on conflict (id_rec) do update set
    codigo_tarea = excluded.codigo_tarea, recurso = excluded.recurso, um = excluded.um, ff = excluded.ff, rubro = excluded.rubro,
    clasificador = excluded.clasificador, llave = excluded.llave, n_prevision = excluded.n_prevision, item_codigo = excluded.item_codigo, concepto = excluded.concepto, num = excluded.num,
    cant_a1 = excluded.cant_a1, cant_a2 = excluded.cant_a2, cant_a3 = excluded.cant_a3,
    m_a1 = excluded.m_a1, m_a2 = excluded.m_a2, m_a3 = excluded.m_a3,
    total_a1 = excluded.total_a1, total_a2 = excluded.total_a2, total_a3 = excluded.total_a3,
    estado = excluded.estado, origen = excluded.origen, actualizado = excluded.actualizado, actualizado_por = excluded.actualizado_por;

  update poi_prueba.pm2_tarea set estado = 'ELIMINADA', origen = v_origen, actualizado = now(), actualizado_por = v_user
   where id_ao = v_id and estado <> 'ELIMINADA' and id_tarea not in (select id from _t);
  update poi_prueba.pm3_recurso set estado = 'ELIMINADA', origen = v_origen, actualizado = now(), actualizado_por = v_user
   where id_ao = v_id and estado <> 'ELIMINADA' and id_rec not in (select id from _r);

  insert into poi_prueba.bitacora (usuario, accion, detalle)
  values (v_user, 'guardarAO', v_id || ' · ' || v_origen || ' · ' || (select count(*) from _t) || ' tareas, ' || (select count(*) from _r) || ' recursos');

  return jsonb_build_object('ok', true, 'id_ao', v_id, 'avisos', to_jsonb(avisos));
end $function$;
