-- poi_prueba.seg_locadores(integer,jsonb)
create or replace function poi_prueba.seg_locadores(per int, filas jsonb) returns jsonb language sql stable set search_path to 'poi_prueba', 'extensions', 'public' as $f$
  with f as materialized (select distinct x ->> 'sf' sf, (x ->> 'rb')::int rb, x ->> 'cl' cl from jsonb_array_elements(filas) x
  ), it as materialized (
    select ltrim(i.sec_func, '0') sf, coalesce(nullif(i.rubro, ''), '0')::int rb, i.clasificador cl, i.id_rec, case when c.siaf ~ '^\d{1,10}$' then ltrim(c.siaf, '0') end ccp, btrim(i.ruc) ruc,
           (array_agg(i.nombre order by c.id desc))[1] nom, sum(i.monto) m, string_agg(distinct coalesce(c.base, c.numero), ', ') nums
      from poi_prueba.cert c join poi_prueba.cert_item i on i.cert_id = c.id
     where c.periodo = per and c.estado = 'APROBADO' and btrim(coalesce(i.ruc, '')) <> '' group by 1, 2, 3, 4, 5, 6
  ), a as (select it.*, count(*) over (partition by it.sf, it.rb, it.cl, it.ccp, it.ruc) veces from it join f using (sf, rb, cl)
  ), v as (
    select a.sf, a.rb, a.cl, a.id_rec id, a.ccp, a.ruc, a.nom, a.nums, a.m cert, case when a.ccp is null then 'sinccp' when l.ruc is null then 'nohay' when a.veces > 1 then 'div' else 'ok' end e, l.comp, l.dev, l.gir
      from a left join poi_prueba.siaf_locador l on l.anio = per and l.ccp = a.ccp and l.sec_func = a.sf and l.rubro = a.rb and l.clasificador = a.cl and l.ruc = a.ruc
    union all  -- cobró con un CCP del portal, pero su RUC no está en la certificación
    select l.sec_func, l.rubro, l.clasificador, null, l.ccp, l.ruc, null, z.nums, null, 'fuera', l.comp, l.dev, l.gir
      from poi_prueba.siaf_locador l join (select sf, rb, cl, ccp, string_agg(distinct nums, ', ') nums from a where ccp is not null group by 1, 2, 3, 4) z on z.sf = l.sec_func and z.rb = l.rubro and z.cl = l.clasificador and z.ccp = l.ccp
     where l.anio = per and not exists (select 1 from a where a.sf = l.sec_func and a.rb = l.rubro and a.cl = l.clasificador and a.ccp = l.ccp and a.ruc = l.ruc)
  )
  select jsonb_build_object('corte', (select to_char(corte, 'DD/MM/YYYY') from poi_prueba.siaf_locador_corte where anio = per), 'simulado', (select simulado from poi_prueba.siaf_locador_corte where anio = per),
    'filas', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('sf', sf, 'rb', rb, 'cl', cl, 'id', id, 'ccp', ccp, 'ruc', ruc, 'nom', nom, 'num', nums, 'cert', cert, 'e', e, 'comp', case when e <> 'div' then comp end,
             'dev', case when e <> 'div' then to_jsonb(dev) end, 'gir', case when e <> 'div' then to_jsonb(gir) end)) order by id nulls last, ccp, nom, ruc) from v), '[]'::jsonb))
$f$;
