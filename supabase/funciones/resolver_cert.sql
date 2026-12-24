-- poi_prueba.resolver_cert(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.resolver_cert(s jsonb, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare c poi_prueba.cert; est text := upper(poi_prueba.t(p ->> 'estado', 20)); obs text := poi_prueba.t(p ->> 'observacion', 1000); opp boolean := s ->> 'r' = 'OPP';
begin
  select * into c from poi_prueba.cert where numero = poi_prueba.t(p ->> 'numero', 30) for update;
  if not opp and not coalesce(poi_prueba.cert_revisa(s ->> 'cc', c.via), false) then perform poi_prueba.falla('Tu usuario no puede resolver esta solicitud.'); end if;
  if c.id is null then perform poi_prueba.falla('No existe la solicitud.'); end if;
  if c.estado not in ('POR DERIVAR', 'ENVIADO') then perform poi_prueba.falla('La solicitud ' || c.numero || ' ya está ' || lower(c.estado) || '.'); end if;
  if opp and c.estado = 'POR DERIVAR' then perform poi_prueba.falla('La solicitud ' || c.numero || ' está en ' || c.via || ': todavía no la deriva a OPP.'); end if;
  if not opp and c.estado = 'ENVIADO' then perform poi_prueba.falla('La solicitud ' || c.numero || ' ya está en OPP.'); end if;
  if est not in ('OBSERVADO', case when opp then 'APROBADO' else 'DERIVADO' end) then perform poi_prueba.falla('Estado no válido.'); end if;
  if est = 'OBSERVADO' and coalesce(obs, '') = '' then perform poi_prueba.falla('Escribe la observación para el área.'); end if;
  if est = 'DERIVADO' then
    update poi_prueba.cert set estado = 'ENVIADO', derivado = now(), derivado_por = s ->> 'u', siaf = coalesce(nullif(poi_prueba.t(p ->> 'siaf', 30), ''), c.siaf) where id = c.id;
  else
    update poi_prueba.cert set estado = est, observacion = nullif(obs, ''), resuelto = now(), resuelto_por = s ->> 'u',
           observado_por = case when est = 'OBSERVADO' then case when opp then 'OPP' else c.via end end where id = c.id;
  end if;
  perform poi_prueba.hist_evento(s ->> 'u', 'resolverCert', c.centro_costo, c.periodo,
    (case est when 'APROBADO' then 'Aprobó' when 'DERIVADO' then 'Derivó a OPP' else 'Observó' end) || case c.tipo when 'REBAJA' then ' la rebaja ' when 'AMPLIACION' then ' la ampliación ' else ' la certificación ' end || c.numero || coalesce(' de ' || c.base, ''));
  return jsonb_build_object('ok', true, 'numero', c.numero, 'estado', est);
end $function$;
