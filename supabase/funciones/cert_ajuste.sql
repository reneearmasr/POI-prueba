-- poi_prueba.cert_ajuste(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.cert_ajuste(s jsonb, cc text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  per int := poi_prueba.per_activo(); b poi_prueba.cert; bi poi_prueba.cert_item; v_tipo text := upper(coalesce(poi_prueba.t(p ->> 'tipo', 20), '')); v_nom text; v_id int; v_num text; v_est text;
  e jsonb; m numeric; vig numeric; tot numeric := 0; n int := 0; errs text[] := '{}'; v_pend text;
begin
  if v_tipo not in ('AMPLIACION', 'REBAJA') then perform poi_prueba.falla('Indica si es ampliación o rebaja.'); end if;
  v_nom := case v_tipo when 'REBAJA' then 'rebaja' else 'ampliación' end;
  if jsonb_typeof(p -> 'items') is distinct from 'array' then perform poi_prueba.falla('Escribe el monto en al menos una línea.'); end if;
  if length(coalesce(poi_prueba.t(p ->> 'justificacion', 3000), '')) < 20 then perform poi_prueba.falla('Escribe la justificación de la ' || v_nom || ' (mínimo 20 caracteres).'); end if;
  perform pg_advisory_xact_lock(2027001);
  select * into b from poi_prueba.cert where numero = poi_prueba.t(p ->> 'base', 30);
  if b.id is null or b.centro_costo <> cc or b.periodo <> per then perform poi_prueba.falla('La certificación no pertenece a ' || cc || '.'); end if;
  if b.tipo <> 'INICIAL' then perform poi_prueba.falla('El ajuste se pide sobre la certificación inicial (' || b.base || ').'); end if;
  if b.estado <> 'APROBADO' then perform poi_prueba.falla('Solo se amplía o rebaja una certificación aprobada.'); end if;
  select numero into v_pend from poi_prueba.cert where base = b.numero and estado in ('POR DERIVAR', 'ENVIADO') limit 1;
  if v_pend is not null then perform poi_prueba.falla(b.numero || ' ya tiene un ajuste en trámite (' || v_pend || '). Espera a que se resuelva.'); end if;
  insert into poi_prueba.cert (periodo, centro_costo, asunto, justificacion, solicitante, tipo, base, siaf, via, previo)
  values (per, cc, b.asunto, poi_prueba.t(p ->> 'justificacion', 3000), s ->> 'u', v_tipo, b.numero, b.siaf, b.via,
    -- Monto vigente de cada partida de la CCP antes de este ajuste (columna «a» del Anexo N° 04)
    (select jsonb_agg(jsonb_build_object('sec_func', x.sec_func, 'fuente', x.fuente, 'clasificador', x.clasificador, 'monto', x.monto))
       from (select i.sec_func, i.fuente, i.clasificador, sum(i.monto) monto from poi_prueba.cert_item i join poi_prueba.cert c on c.id = i.cert_id
              where c.id = b.id or (c.base = b.numero and c.estado = 'APROBADO') group by 1, 2, 3) x))
  returning id into v_id;
  for e in select value from jsonb_array_elements(p -> 'items') loop
    select * into bi from poi_prueba.cert_item where cert_id = b.id and item = case when coalesce(e ->> 'item', '') ~ '^\d{1,5}$' then (e ->> 'item')::int end;
    if not found then errs := errs || ('La línea ' || coalesce(e ->> 'item', '?') || ' no existe en ' || b.numero || '.'); continue; end if;
    if exists (select 1 from poi_prueba.cert_item where cert_id = v_id and item_base = bi.item) then errs := errs || ('Línea ' || bi.item || ': está repetida.'); continue; end if;
    m := case when coalesce(e ->> 'monto', '') ~ '^\d+(\.\d+)?$' then round((e ->> 'monto')::numeric, 2) end;
    if m is null or m <= 0 then errs := errs || ('Línea ' || bi.item || ': el monto debe ser mayor que 0.'); continue; end if;
    vig := bi.monto + coalesce((select sum(i.monto) from poi_prueba.cert_item i join poi_prueba.cert c on c.id = i.cert_id where c.base = b.numero and c.estado = 'APROBADO' and i.item_base = bi.item), 0);
    if v_tipo = 'REBAJA' and m > vig then errs := errs || ('Línea ' || bi.item || ': se rebaja S/ ' || poi_prueba.fmt(m) || ' y lo certificado vigente es S/ ' || poi_prueba.fmt(vig) || '.'); continue; end if;
    if v_tipo = 'AMPLIACION' and not exists (select 1 from poi_prueba.pm3_recurso r where r.id_rec = bi.id_rec and r.estado = 'ACTIVA') then
      errs := errs || ('Línea ' || bi.item || ': el recurso ' || bi.recurso || ' ya no está priorizado en el PA 3.'); continue; end if;
    n := n + 1;
    insert into poi_prueba.cert_item (cert_id, item, item_base, id_ao, id_rec, sec_func, tarea, tarea_nombre, recurso, recurso_nombre, fuente, rubro, clasificador,
                               item_siga, item_desc, organo, objeto, armadas, plazo, nombre, ruc, telefono, correo, dni, monto, llave)
    values (v_id, n, bi.item, bi.id_ao, bi.id_rec, bi.sec_func, bi.tarea, bi.tarea_nombre, bi.recurso, bi.recurso_nombre, bi.fuente, bi.rubro, bi.clasificador,
            bi.item_siga, bi.item_desc, bi.organo, bi.objeto, bi.armadas, bi.plazo, bi.nombre, bi.ruc, bi.telefono, bi.correo, bi.dni,
            case v_tipo when 'REBAJA' then -m else m end, bi.llave);
    tot := tot + m;
  end loop;
  if n = 0 and array_length(errs, 1) is null then errs := errs || 'Escribe el monto en al menos una línea.'::text; end if;
  if v_tipo = 'AMPLIACION' then
    -- Mismos topes que una solicitud nueva: saldo del recurso (PA 3) y de la partida
    select errs || coalesce(array_agg('Recurso ' || x.recurso || ' (' || x.recurso_nombre || '): se amplía S/ ' || poi_prueba.fmt(x.pide) || ' y el saldo por certificar es S/ ' || poi_prueba.fmt(x.saldo) || '.'), '{}')
      into errs
      from (select ci.id_rec, min(ci.recurso) recurso, min(ci.recurso_nombre) recurso_nombre, sum(ci.monto) pide,
                   least(coalesce(max(r.total_a1), 0), (select min(poi_prueba.suma(nr.despues)) from poi_prueba.nmp_recurso nr where nr.id_rec = ci.id_rec
                     and exists (select 1 from poi_prueba.nmp q where q.numero = nr.numero and q.estado like 'EN REVISI%')))
                   - coalesce((select sum(o.monto) from poi_prueba.cert_item o join poi_prueba.cert c on c.id = o.cert_id
                                where o.id_rec = ci.id_rec and c.id <> v_id and (c.estado = 'APROBADO' or (c.estado in ('POR DERIVAR', 'ENVIADO') and o.monto > 0))), 0) saldo
              from poi_prueba.cert_item ci left join poi_prueba.pm3_recurso r on r.id_rec = ci.id_rec
             where ci.cert_id = v_id group by ci.id_rec) x
     where x.pide > x.saldo;
    select errs || coalesce(array_agg('Partida ' || x.clasificador || ' (meta ' || x.sec_func || '): se amplía S/ ' || poi_prueba.fmt(x.pide) || ' y el saldo de la partida es S/ ' || poi_prueba.fmt(x.disp) || '.'), '{}')
      into errs
      from (select min(ci.clasificador) clasificador, min(ci.sec_func) sec_func, sum(ci.monto) pide,
                   max(sd.saldo - sd.cert_pend) - coalesce((select sum(q.anulacion) from poi_prueba.nmp q where q.llave = ci.llave and q.estado like 'EN REVISI%'), 0) disp
              from poi_prueba.cert_item ci join poi_prueba.saldo_m sd on sd.llave = ci.llave where ci.cert_id = v_id group by ci.llave) x
     where x.pide > x.disp;
  end if;
  if array_length(errs, 1) > 0 then
    delete from poi_prueba.cert where id = v_id;
    return jsonb_build_object('ok', false, 'error', 'La ' || v_nom || ' tiene observaciones; no se envió.', 'detalle', to_jsonb(errs));
  end if;
  v_est := case when poi_prueba.cert_revisa(cc, b.via) then 'ENVIADO' else 'POR DERIVAR' end;
  v_num := 'CERT-' || per || '-' || lpad((select count(*) from poi_prueba.cert where periodo = per and numero is not null)::int + 1 || '', 4, '0');
  update poi_prueba.cert set numero = v_num, estado = v_est,
         derivado = case when v_est = 'ENVIADO' then now() end, derivado_por = case when v_est = 'ENVIADO' then s ->> 'u' end where id = v_id;
  perform poi_prueba.hist_evento(s ->> 'u', 'enviarCert', cc, per, 'Envió la ' || v_nom || ' ' || v_num || ' de ' || b.numero || ' por S/ ' || poi_prueba.fmt(tot));
  return jsonb_build_object('ok', true, 'numero', v_num, 'total', tot, 'lineas', n, 'via', b.via, 'estado', v_est, 'tipo', v_tipo, 'base', b.numero);
end $function$;
