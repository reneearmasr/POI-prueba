-- poi_prueba.enviar_nmp(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.enviar_nmp(s jsonb, cc text, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  per int := poi_prueba.per_activo();
  sust_c text := poi_prueba.t(b ->> 'sustento_credito', 4000);
  v_exc text := case when poi_prueba.nmp_excepcion(b ->> 'excepcion') is not null then b ->> 'excepcion' end;
  sust_a text := poi_prueba.t(b ->> 'sustento_anulacion', 4000);
  errores text[] := '{}'; usados text[] := '{}';
  e jsonb; i int; m numeric[]; x record; pr poi_prueba.partida; r record; disp numeric; d int; maxd int;
  v_cant text; v_id text;
  v_num text; v_max int; v_total numeric; ahora timestamp := now() at time zone 'America/Lima';
begin
  if (select estado from poi_prueba.periodo where anio_ini = per) <> 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado.'); end if;
  if length(sust_c) < 20 then perform poi_prueba.falla('Escribe la justificación y sustento técnico del crédito (mínimo 20 caracteres).'); end if;
  if length(sust_a) < 20 then perform poi_prueba.falla('Escribe la justificación y sustento técnico de la anulación (mínimo 20 caracteres).'); end if;

  perform pg_advisory_xact_lock(2027001);
  -- ===== Anexo 03: recursos =====
  create temp table if not exists _nr (orden int, id_rec text, id_ao text, codigo_tarea text, tarea_nombre text, recurso text, um text,
                        ff text, rubro int, clasificador text, llave text, cant_antes text, cant_despues text,
                        antes numeric[], despues numeric[]) on commit drop;
  for e, i in select value, ordinality from jsonb_array_elements(case when jsonb_typeof(b -> 'recursos') = 'array' then b -> 'recursos' else '[]' end) with ordinality loop
    v_id := poi_prueba.t(e ->> 'id_rec');
    select q.*, t.nombre tarea_nombre into x
      from poi_prueba.pm3_recurso q
      join poi_prueba.ao a on a.id_ao = q.id_ao
      left join poi_prueba.pm2_tarea t on t.id_ao = q.id_ao and t.codigo = q.codigo_tarea and t.estado <> 'ELIMINADA'
     where q.id_rec = v_id and a.centro_costo = cc and a.periodo = per and q.estado = 'ACTIVA' limit 1;
    if not found then errores := errores || ('Recurso ' || v_id || ': no pertenece a tu centro de costo o no está activo.'); continue; end if;
    if v_id = any (usados) then errores := errores || ('El recurso "' || x.recurso || '" está repetido.'); continue; end if;
    usados := usados || v_id;
    m := poi_prueba.m12(e -> 'm', 'Recurso "' || x.recurso || '"');
    v_cant := case when e ? 'cant' then poi_prueba.t(e ->> 'cant', 20) else coalesce(x.cant_a1, '') end;
    if m = coalesce(x.m_a1, poi_prueba.ceros()) and v_cant = coalesce(x.cant_a1, '') then continue; end if;
    disp := (select sum(ci.monto) from poi_prueba.cert_item ci join poi_prueba.cert c on c.id = ci.cert_id where ci.id_rec = x.id_rec and (c.estado = 'APROBADO' or (c.estado in ('POR DERIVAR', 'ENVIADO') and ci.monto > 0)));
    if disp > poi_prueba.suma(m) then errores := errores || ('Recurso "' || x.recurso || '": tiene S/ ' || poi_prueba.fmt(disp) || ' certificado o en trámite; no puede quedar en S/ ' || poi_prueba.fmt(poi_prueba.suma(m)) || '.'); end if;
    select * into pr from poi_prueba.partida where llave = x.llave;
    insert into _nr values (i, x.id_rec, x.id_ao, x.codigo_tarea, coalesce(x.tarea_nombre, ''), x.recurso, coalesce(x.um, ''),
                            coalesce(pr.ff, x.ff), coalesce(pr.rubro, nullif(x.rubro, '')::int), coalesce(pr.clasificador, x.clasificador), x.llave,
                            coalesce(x.cant_a1, ''), v_cant, coalesce(x.m_a1, poi_prueba.ceros()), m);
  end loop;
  for e, i in select value, ordinality from jsonb_array_elements(case when jsonb_typeof(b -> 'nuevos') = 'array' then b -> 'nuevos' else '[]' end) with ordinality loop
    select p.* into pr from poi_prueba.partida p join poi_prueba.ao a on a.id_ao = p.id_ao
     where p.llave = poi_prueba.t(e ->> 'llave') and p.id_ao = poi_prueba.t(e ->> 'id_ao') and a.centro_costo = cc and a.periodo = per;
    if not found then errores := errores || ('Recurso nuevo ' || i || ': elige una partida de la actividad.'); continue; end if;
    if poi_prueba.t(e ->> 'nombre', 300) = '' then errores := errores || ('Recurso nuevo ' || i || ' (' || pr.clasificador || '): escribe la descripción.'); continue; end if;
    select t.nombre into v_id from poi_prueba.pm2_tarea t where t.id_ao = pr.id_ao and t.codigo = poi_prueba.t(e ->> 'tarea') and t.estado <> 'ELIMINADA' limit 1;
    if not found then errores := errores || ('Recurso nuevo "' || poi_prueba.t(e ->> 'nombre', 300) || '": elige una tarea de la actividad.'); continue; end if;
    m := poi_prueba.m12(e -> 'm', 'Recurso nuevo "' || poi_prueba.t(e ->> 'nombre', 300) || '"');
    if poi_prueba.suma(m) = 0 then errores := errores || ('Recurso nuevo "' || poi_prueba.t(e ->> 'nombre', 300) || '": programa al menos un mes.'); continue; end if;
    insert into _nr values (1000 + i, null, pr.id_ao, poi_prueba.t(e ->> 'tarea'), v_id, poi_prueba.t(e ->> 'nombre', 300), poi_prueba.t(e ->> 'um', 60),
                            pr.ff, pr.rubro, pr.clasificador, pr.llave, '', poi_prueba.t(e ->> 'cant', 20), poi_prueba.ceros(), m);
  end loop;

  -- ===== Anexo 01: crédito o anulación por partida = cambio neto de sus recursos =====
  create temp table if not exists _np (llave text, net numeric) on commit drop;
  insert into _np select llave, round(sum(poi_prueba.suma(despues) - poi_prueba.suma(antes)), 2) from _nr group by llave;
  for r in select n.llave, n.net, p.clasificador, p.ff, sd.saldo,
                  coalesce((select sum(q.anulacion) from poi_prueba.nmp q where q.llave = n.llave and q.estado like 'EN REVISI%'), 0) + sd.cert_pend pend
             from _np n join poi_prueba.partida p on p.llave = n.llave join poi_prueba.saldo_m sd on sd.llave = n.llave
            where n.net <> 0 order by p.orden, n.llave loop
    if r.net <> trunc(r.net) then
      errores := errores || (r.clasificador || ' (FF' || split_part(r.ff, '-', 1) || '): la variación de S/ ' || poi_prueba.fmt(r.net) || ' debe ser un monto entero.');
    end if;
    if r.net < 0 and -r.net > coalesce(r.saldo, 0) - r.pend then
      errores := errores || (r.clasificador || ' (FF' || split_part(r.ff, '-', 1) || '): la anulación S/ ' || poi_prueba.fmt(-r.net) || ' supera el saldo por certificar disponible S/ ' || poi_prueba.fmt(coalesce(r.saldo, 0) - r.pend) || '.');
    end if;
  end loop;
  if not exists (select 1 from _np where net > 0) or not exists (select 1 from _np where net < 0) then
    errores := errores || 'La NMP necesita al menos una partida con crédito y una con anulación: modifica los recursos del Anexo 03.'::text;
  end if;
  for r in select p.rubro, min(p.ff) ff, sum(greatest(n.net, 0)) c, sum(greatest(-n.net, 0)) a
             from _np n join poi_prueba.partida p on p.llave = n.llave group by p.rubro order by p.rubro loop
    if r.c <> r.a then
      errores := errores || ('Fuente ' || r.ff || ': créditos S/ ' || poi_prueba.fmt(r.c) || ' y anulaciones S/ ' || poi_prueba.fmt(r.a) || ' deben ser iguales (PIM inicial = PIM final).');
    end if;
  end loop;

  for r in select min(p.ff) ff, coalesce(sum(n.net) filter (where p.clasificador ~ '^2\.[67]\.'), 0) cap,
                  coalesce(sum(n.net) filter (where a.programa = '0148'), 0) pp, coalesce(sum(n.net) filter (where a.programa = '9001'), 0) ac
             from _np n join poi_prueba.partida p on p.llave = n.llave join poi_prueba.ao a on a.id_ao = p.id_ao group by p.rubro order by p.rubro loop
    if r.cap < 0 then
      errores := errores || ('Fuente ' || r.ff || ': S/ ' || poi_prueba.fmt(-r.cap) || ' de gasto de capital financian gasto corriente; no está permitido (D. Leg. 1440, art. 48.1).');
    end if;
    if r.pp < 0 and r.ac > 0 then
      errores := errores || ('Fuente ' || r.ff || ': S/ ' || poi_prueba.fmt(least(-r.pp, r.ac)) || ' del programa 0148 habilitan Acciones Centrales (9001); no está permitido.');
    end if;
  end loop;

  errores := errores || poi_prueba.reglas_ley((select coalesce(jsonb_agg(jsonb_build_object('ff', p.ff, 'clas', p.clasificador, 'net', n.net)), '[]')
                                          from _np n join poi_prueba.partida p on p.llave = n.llave), per, v_exc);

  -- ===== Anexo 02: reprogramación física =====
  create temp table if not exists _nf (id_tarea text, id_ao text, codigo text, nombre text, repr boolean, acum boolean, um text, tipo text,
                        propio boolean, padre text, prof int, antes numeric[], despues numeric[]) on commit drop;
  for e in select value from jsonb_array_elements(case when jsonb_typeof(b -> 'fisica') = 'array' then b -> 'fisica' else '[]' end) loop
    select t.id_ao into v_id from poi_prueba.pm2_tarea t join poi_prueba.ao a on a.id_ao = t.id_ao
     where t.id_tarea = poi_prueba.t(e ->> 'id_tarea') and a.centro_costo = cc and a.periodo = per and t.estado <> 'ELIMINADA';
    if not found then errores := errores || ('Tarea ' || poi_prueba.t(e ->> 'id_tarea') || ': no pertenece a tu centro de costo.'); continue; end if;
    if not exists (select 1 from _nf where id_ao = v_id) then
      insert into _nf select t.id_tarea, t.id_ao, t.codigo, t.nombre, t.repr, t.acum, coalesce(t.um, ''), '', t.propio, poi_prueba.padre(t.codigo),
                             coalesce(array_length(string_to_array(t.codigo, '.'), 1), 0), coalesce(t.m_a1, poi_prueba.ceros()), coalesce(t.m_a1, poi_prueba.ceros())
                        from poi_prueba.pm2_tarea t where t.id_ao = v_id and t.estado <> 'ELIMINADA';
    end if;
    update _nf set despues = poi_prueba.m12(e -> 'm', 'Tarea ' || codigo), tipo = poi_prueba.t(e ->> 'tipo', 40) where id_tarea = poi_prueba.t(e ->> 'id_tarea');
  end loop;
  select max(prof) into maxd from _nf;
  for d in reverse (coalesce(maxd, 1) - 1)..1 loop
    update _nf p set despues = (select array_agg(round(sm, 2) order by k) from (select k, sum(c.despues[k]) sm from _nf c cross join generate_series(1, 12) k
                                where c.id_ao = p.id_ao and c.padre = p.codigo group by k) z)
     where not p.propio and p.prof = d and exists (select 1 from _nf c where c.id_ao = p.id_ao and c.padre = p.codigo);
  end loop;
  delete from _nf where id_ao in (select id_ao from _nf group by id_ao having bool_and(antes = despues) and max(tipo) = '');

  if array_length(errores, 1) > 0 then perform poi_prueba.falla('La NMP tiene observaciones.', to_jsonb(errores)::text); end if;

  perform pg_advisory_xact_lock(2027001);
  select coalesce(max(substring(numero from '(\d+)$')::int), 0) into v_max from poi_prueba.nmp where numero like 'NMP-' || per || '-%';
  v_num := 'NMP-' || per || '-' || lpad((v_max + 1)::text, 4, '0');

  insert into poi_prueba.nmp (numero, fecha, centro_costo, id_ao, cu_efp, ff, rubro, clasificador, llave, credito, anulacion,
                       meta_antes, meta_despues, sustento, sustento_credito, sustento_anulacion, estado, observacion, solicitante, periodo,
                       pim, certificado, saldo, sec_func, categoria, producto, actividad, excepcion)
  select v_num, ahora::date, cc, p.id_ao, p.cu_efp, p.ff, p.rubro, p.clasificador, p.llave, greatest(n.net, 0), greatest(-n.net, 0),
         coalesce(trim_scale(a.meta_a1)::text, ''),
         coalesce((select trim_scale(poi_prueba.tot(poi_prueba.fila_meta(a.pa_m, array_agg(f.ma order by f.k), array_agg(f.md order by f.k)), coalesce(a.pa_acum, true)))::text
                     from (select k, sum(q.antes[k]) ma, sum(q.despues[k]) md from _nf q cross join generate_series(1, 12) k
                            where q.id_ao = p.id_ao and q.repr and q.prof = 1 group by k) f where a.pa_propio and a.pa_m is not null having count(*) > 0),
                  (select trim_scale(round(sum(poi_prueba.tot(f.despues, f.acum)), 2))::text from _nf f where f.id_ao = p.id_ao and f.repr and f.prof = 1),
                  coalesce(trim_scale(a.meta_a1)::text, '')),
         'CRÉDITO: ' || sust_c || ' | ANULACIÓN: ' || sust_a, sust_c, sust_a, 'EN REVISIÓN OPP',
         'Registrado desde el portal ' || to_char(ahora, 'DD/MM/YYYY HH24:MI') || '. Cuadra por fuente y respeta saldos.', s ->> 'u', per,
         sd.programado_vigente, sd.certificado, sd.saldo,
         coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')), coalesce(a.programa, ''), coalesce(a.cod_producto, ''),
         split_part(coalesce(a.actividad_efp, ''), '.', 1), v_exc
    from _np n join poi_prueba.partida p on p.llave = n.llave join poi_prueba.ao a on a.id_ao = p.id_ao join poi_prueba.saldo_m sd on sd.llave = n.llave
   where n.net <> 0 order by p.rubro, p.orden, p.llave;

  insert into poi_prueba.nmp_recurso (numero, periodo, id_ao, id_rec, codigo_tarea, tarea_nombre, recurso, um, ff, rubro, clasificador, llave,
                               cant_antes, cant_despues, antes, despues)
  select v_num, per, id_ao, id_rec, codigo_tarea, tarea_nombre, recurso, um, ff, rubro, clasificador, llave, cant_antes, cant_despues, antes, despues
    from _nr order by orden;
  insert into poi_prueba.nmp_fisica (numero, periodo, id_ao, id_tarea, codigo, nombre, repr, acum, um, tipo_medida, antes, despues)
  select v_num, per, id_ao, id_tarea, codigo, nombre, repr, acum, um, tipo, antes, despues from _nf;

  select sum(greatest(net, 0)) into v_total from _np;
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'enviarNMP', v_num || ' · ' || cc || ' · S/ ' || poi_prueba.fmt(v_total));
  return jsonb_build_object('ok', true, 'numero', v_num, 'total', v_total);
end $function$;
