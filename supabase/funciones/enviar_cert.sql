-- poi_prueba.enviar_cert(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.enviar_cert(s jsonb, cc text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  per int := poi_prueba.per_activo(); v_id int; v_num text; e jsonb; i int := 0; rec poi_prueba.pm3_recurso; a poi_prueba.ao; t poi_prueba.pm2_tarea; v_ff text;
  m numeric; dni text; ruc text; v_via text; v_est text; errs text[] := '{}'; tot numeric := 0;
begin
  if coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if coalesce(p ->> 'base', '') <> '' then return poi_prueba.cert_ajuste(s, cc, p); end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then perform poi_prueba.falla('Agrega al menos una línea a la solicitud.'); end if;
  if jsonb_array_length(p -> 'items') > 500 then perform poi_prueba.falla('Máximo 500 líneas por solicitud.'); end if;
  if length(coalesce(poi_prueba.t(p ->> 'justificacion', 3000), '')) < 20 then perform poi_prueba.falla('Escribe la justificación de la certificación (mínimo 20 caracteres).'); end if;
  perform pg_advisory_xact_lock(2027001);
  insert into poi_prueba.cert (periodo, centro_costo, asunto, justificacion, solicitante) values (per, cc, poi_prueba.t(p ->> 'asunto', 300), poi_prueba.t(p ->> 'justificacion', 3000), s ->> 'u') returning id into v_id;
  for e in select value from jsonb_array_elements(p -> 'items') loop
    i := i + 1;
    select * into rec from poi_prueba.pm3_recurso where id_rec = poi_prueba.t(e ->> 'id_rec');
    if not found or rec.centro_costo <> cc or rec.periodo <> per then errs := errs || ('Línea ' || i || ': el recurso no pertenece a ' || cc || '.'); continue; end if;
    if rec.estado is distinct from 'ACTIVA' then errs := errs || ('Línea ' || i || ': el recurso es propuesta no priorizada; no se puede certificar.'); continue; end if;
    m := case when coalesce(e ->> 'monto', '') ~ '^\d+(\.\d+)?$' then round((e ->> 'monto')::numeric, 2) end;
    if m is null or m <= 0 then errs := errs || ('Línea ' || i || ': el valor de la cuantía debe ser mayor que 0.'); continue; end if;
    dni := regexp_replace(coalesce(e ->> 'dni', ''), '\s', '', 'g'); ruc := regexp_replace(coalesce(e ->> 'ruc', ''), '\s', '', 'g');
    if dni <> '' and dni !~ '^\d{8}$' then errs := errs || ('Línea ' || i || ': el DNI debe tener 8 dígitos.'); end if;
    if ruc <> '' and ruc !~ '^\d{11}$' then errs := errs || ('Línea ' || i || ': el RUC debe tener 11 dígitos.'); end if;
    select * into a from poi_prueba.ao where id_ao = rec.id_ao;
    select * into t from poi_prueba.pm2_tarea where id_ao = rec.id_ao and codigo = rec.codigo_tarea and coalesce(estado, 'ACTIVA') <> 'ELIMINADA' limit 1;
    select ff into v_ff from poi_prueba.partida where llave = rec.llave;
    insert into poi_prueba.cert_item (cert_id, item, id_ao, id_rec, sec_func, tarea, tarea_nombre, recurso, recurso_nombre, fuente, rubro, clasificador,
                               item_siga, item_desc, organo, objeto, armadas, plazo, nombre, ruc, telefono, correo, dni, monto, llave)
    values (v_id, i, rec.id_ao, rec.id_rec, coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')),
            coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')) || '.' || rec.codigo_tarea, coalesce(t.nombre, ''),
            coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')) || '.' || rec.codigo_tarea || '.' || coalesce(rec.num::text, '?'), rec.recurso,
            poi_prueba.fuente_corta(coalesce(v_ff, rec.ff)), lpad(coalesce(rec.rubro, ''), 2, '0'), rec.clasificador,
            coalesce(nullif(poi_prueba.t(e ->> 'item_siga', 20), ''), rec.item_codigo), poi_prueba.t(e ->> 'item_desc', 300), poi_prueba.t(e ->> 'organo', 200), poi_prueba.t(e ->> 'objeto', 1000),
            case when coalesce(e ->> 'armadas', '') ~ '^\d+$' then (e ->> 'armadas')::int end, case when coalesce(e ->> 'plazo', '') ~ '^\d+$' then (e ->> 'plazo')::int end,
            upper(poi_prueba.t(e ->> 'nombre', 200)), nullif(ruc, ''), poi_prueba.t(e ->> 'telefono', 30), lower(poi_prueba.t(e ->> 'correo', 120)), nullif(dni, ''), m, rec.llave);
    tot := tot + m;
  end loop;
  select errs || coalesce(array_agg('Recurso ' || x.recurso || ' (' || x.recurso_nombre || '): se pide S/ ' || to_char(x.pide, 'FM999,999,999,990.00')
                                    || ' y el saldo por certificar es S/ ' || to_char(x.saldo, 'FM999,999,999,990.00') || '.'), '{}')
    into errs
    from (select ci.id_rec, min(ci.recurso) recurso, min(ci.recurso_nombre) recurso_nombre, sum(ci.monto) pide,
                 least(coalesce(max(r.total_a1), 0), (select min(poi_prueba.suma(nr.despues)) from poi_prueba.nmp_recurso nr where nr.id_rec = ci.id_rec
                   and exists (select 1 from poi_prueba.nmp q where q.numero = nr.numero and q.estado like 'EN REVISI%'))) - coalesce((select sum(o.monto) from poi_prueba.cert_item o join poi_prueba.cert c on c.id = o.cert_id
                                                           where o.id_rec = ci.id_rec and c.id <> v_id and (c.estado = 'APROBADO' or (c.estado in ('POR DERIVAR', 'ENVIADO') and o.monto > 0))), 0) saldo
            from poi_prueba.cert_item ci left join poi_prueba.pm3_recurso r on r.id_rec = ci.id_rec
           where ci.cert_id = v_id group by ci.id_rec) x
   where x.pide > x.saldo;
  -- Saldo de la partida (PIM menos certificado, en trámite y anulaciones de NMP en revisión)
  select errs || coalesce(array_agg('Partida ' || x.clasificador || ' (meta ' || x.sec_func || '): se pide S/ ' || poi_prueba.fmt(x.pide) || ' y el saldo de la partida es S/ ' || poi_prueba.fmt(x.disp) || '.'), '{}')
    into errs
    from (select min(ci.clasificador) clasificador, min(ci.sec_func) sec_func, sum(ci.monto) pide,
                 max(sd.saldo - sd.cert_pend) - coalesce((select sum(q.anulacion) from poi_prueba.nmp q where q.llave = ci.llave and q.estado like 'EN REVISI%'), 0) disp
            from poi_prueba.cert_item ci join poi_prueba.saldo_m sd on sd.llave = ci.llave where ci.cert_id = v_id group by ci.llave) x
   where x.pide > x.disp;
  -- Quién la solicita a la UP: una sola vía por solicitud
  select min(poi_prueba.cert_via(clasificador)) into v_via from poi_prueba.cert_item where cert_id = v_id;
  if exists (select 1 from poi_prueba.cert_item where cert_id = v_id and poi_prueba.cert_via(clasificador) <> v_via) then
    errs := errs || 'Separa la solicitud en dos: una con los gastos de personal (van por OGRH) y otra con los bienes, servicios y activos (van por OA).'::text;
  end if;
  v_est := case when poi_prueba.cert_revisa(cc, v_via) then 'ENVIADO' else 'POR DERIVAR' end;
  if array_length(errs, 1) > 0 then
    delete from poi_prueba.cert where id = v_id;
    return jsonb_build_object('ok', false, 'error', 'La solicitud tiene observaciones; no se envió.', 'detalle', to_jsonb(errs));
  end if;
  v_num := 'CERT-' || per || '-' || lpad((select count(*) from poi_prueba.cert where periodo = per and numero is not null)::int + 1 || '', 4, '0');
  update poi_prueba.cert set numero = v_num, via = v_via, estado = v_est,
         derivado = case when v_est = 'ENVIADO' then now() end, derivado_por = case when v_est = 'ENVIADO' then s ->> 'u' end where id = v_id;
  perform poi_prueba.hist_evento(s ->> 'u', 'enviarCert', cc, per, 'Envió la solicitud de certificación ' || v_num || ' por S/ ' || to_char(tot, 'FM999,999,999,990.00'));
  return jsonb_build_object('ok', true, 'numero', v_num, 'total', tot, 'lineas', i, 'via', v_via, 'estado', v_est);
end $function$;
