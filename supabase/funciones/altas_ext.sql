-- poi_prueba.altas_ext(jsonb,jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.altas_ext(r jsonb, s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
begin
  if coalesce((r ->> 'ok')::boolean, false) is false then return r; end if;
  per := coalesce((r -> 'periodo' ->> 'anio_ini')::int, per, poi_prueba.per_activo());
  if coalesce(cc, '') = '' then
    if s ->> 'r' = 'OPP' then
      return r || jsonb_build_object('altas', poi_prueba.altas_json('*', per),
        'sf_cc', coalesce((select jsonb_agg(jsonb_build_object('sf', x.sf, 'cc', x.centro_costo, 'id', x.id_ao) order by x.sf)
                             from (select coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')) sf, a.centro_costo, a.id_ao
                                     from poi_prueba.ao a where a.periodo = per) x
                            where x.sf ~ '^\d+$'), '[]'));
    end if;
    return r;
  end if;
  return r || jsonb_build_object('altas', poi_prueba.altas_json(cc, per));
end $function$;
