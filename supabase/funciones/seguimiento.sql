-- poi_prueba.seguimiento(jsonb,text,integer,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.seguimiento(s jsonb, cc text, per0 integer, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare per int := coalesce(per0, poi_prueba.per_activo()); a int; r jsonb; k poi_prueba.siaf_corte;
begin
  if s ->> 'r' <> 'OPP' and coalesce(cc, '') = '' then perform poi_prueba.falla('Tu usuario no tiene centro de costo.'); end if;
  select * into k from poi_prueba.siaf_corte where anio in (per, per - 1) and (coalesce(p ->> 'anio', '') = '' or anio::text = p ->> 'anio') order by simulado, anio desc limit 1;
  if k.anio is null then return jsonb_build_object('ok', true, 'filas', '[]'::jsonb); end if;
  a := k.anio;
  with m as (
    select ltrim(case when a = per then o.sec_func_2027 else o.sec_func_2026 end, '0') sf, min(o.centro_costo) uo,
           jsonb_agg(jsonb_build_array(o.id_ao, coalesce(nullif(o.nombre_ao, ''), o.finalidad)) order by o.id_ao) aos,
           min('AEI.' || regexp_replace(o.cod_aei, '^AEI[. ]*', '')) aei,
           jsonb_agg(distinct coalesce(o.aoi_codigo, 'Sin AOI') || ' ' || coalesce(x.nombre, o.nombre_ao, '')) aois
      from poi_prueba.ao o left join poi_prueba.aoi x on x.codigo = o.aoi_codigo and x.periodo = o.periodo where o.periodo = per and case when a = per then o.sec_func_2027 else o.sec_func_2026 end ~ '^\d+$' and not (a = per and poi_prueba.sf_pend(o.id_ao)) group by 1
  ), g as (  -- programado del portal, solo cuando el año del SIAF es el del POI
    select ltrim(o.sec_func_2027, '0') sf, coalesce(nullif(q.rubro, ''), '0')::int rb, q.clasificador cl, i, sum(coalesce(q.m_a1[i], 0)) v
      from poi_prueba.pm3_recurso q join poi_prueba.ao o using (id_ao) cross join generate_series(1, 12) i
     where a = per and o.periodo = per and q.estado = 'ACTIVA' and o.sec_func_2027 ~ '^\d+$' and not poi_prueba.sf_pend(o.id_ao) group by 1, 2, 3, 4
  ), h as (select sf, rb, cl, array_agg(v order by i) prg from g group by 1, 2, 3 having sum(v) <> 0
  ), z as (
    select coalesce(x.sec_func, h.sf) sf, coalesce(x.rubro, h.rb) rb, coalesce(x.clasificador, h.cl) cl, x.uo uo0, x.aei aei0, x.producto pp, x.finalidad fin, x.generica gen, x.detalle det, x.tipo tipo, x.programa pg,
           coalesce(x.pim, 0) pim, coalesce(x.cert, 0) cert, coalesce(x.comp, 0) comp, x.dev, x.gir, case when a = per then h.prg else x.prg end prg, x.sec_func is null nuevo
      from (select * from poi_prueba.siaf where anio = a) x full join h on h.sf = x.sec_func and h.rb = x.rubro and h.cl = x.clasificador
  ), y as (
    select z.*, coalesce(m.uo, case z.uo0 when 'SSTE' then 'SSTEC' when 'SSTR-UFSC' then 'UFSC' when 'UT - UFEC' then 'EC' when 'OPP (Otros)' then 'UP' else z.uo0 end) uo, m.aos, m.aois, coalesce(m.aei, z.aei0) aei
      from z left join m on m.sf = z.sf
  )
  select jsonb_agg(jsonb_build_object('sf', sf, 'rb', rb, 'cl', cl, 'uo', uo, 'aei', aei, 'aos', aos, 'aois', aois, 'pg', left(pg, 4), 'pp', pp, 'fin', fin, 'gen', gen, 'det', det, 'tipo', tipo,
           'pim', pim, 'cert', cert, 'comp', comp, 'dev', dev, 'gir', gir, 'prg', prg, 'sinSiaf', nuevo) order by lpad(sf, 4, '0'), rb, cl)
    into r from y where coalesce(cc, '') = '' or uo = cc;
  return jsonb_build_object('ok', true, 'anio', a, 'corte', k.corte, 'simulado', k.simulado, 'recursos', a = per,
    'anios', (select jsonb_agg(jsonb_build_array(anio, simulado) order by anio) from poi_prueba.siaf_corte where anio in (per, per - 1)), 'filas', coalesce(r, '[]'::jsonb),
    'orgs', (select jsonb_object_agg(u, g) from (select centro_costo u, min(organo) g from poi_prueba.ao where periodo = per and (coalesce(cc, '') = '' or centro_costo = cc) group by 1) w),
    'res', (select coalesce(jsonb_agg(c), '[]') from (select distinct x ->> 'cl' c from jsonb_array_elements(coalesce(r, '[]'::jsonb)) x) w where poi_prueba.restringida(c, per)),
    'aeis', (select jsonb_object_agg(codigo, descripcion) from poi_prueba.pei_elemento where tipo <> 'OEI'));
end $function$;
