-- poi_prueba.cert_ext(jsonb,jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.cert_ext(r jsonb, s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
begin
  if coalesce((r ->> 'ok')::boolean, false) is false then return r; end if;
  per := coalesce((r -> 'periodo' ->> 'anio_ini')::int, per, poi_prueba.per_activo());
  if coalesce(cc, '') = '' then
    if s ->> 'r' = 'OPP' then return r || jsonb_build_object('cert_bandeja', poi_prueba.cert_json('*', per), 'prog_mensual', poi_prueba.prog_mensual(per),
      'nmp_enviadas', (select coalesce(jsonb_agg(to_jsonb(x) order by x.cc), '[]') from (select n.centro_costo cc, count(distinct n.numero) n,
          count(distinct n.numero) filter (where n.estado like 'EN REVISI%') pend from poi_prueba.nmp n where n.periodo = per and n.numero is not null group by 1) x)); end if;
    return r;
  end if;
  return r || jsonb_build_object('cert', poi_prueba.cert_json(cc, per))
    || case when cc in ('OA', 'UA') then jsonb_build_object('cert_visto', poi_prueba.cert_json('via:OA', per))
            when cc = 'OGRH' then jsonb_build_object('cert_visto', poi_prueba.cert_json('via:OGRH', per)) else '{}'::jsonb end;
end $function$;
