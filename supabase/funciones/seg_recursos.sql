-- poi_prueba.seg_recursos(jsonb,text,integer,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.seg_recursos(s jsonb, cc text, per0 integer, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare per int := coalesce(per0, poi_prueba.per_activo()); r jsonb; l jsonb;
begin
  r := poi_prueba.seguimiento(s, cc, per, jsonb_build_object('anio', per::text));
  if jsonb_array_length(r -> 'filas') = 0 then return jsonb_build_object('ok', true, 'filas', '[]'::jsonb); end if;
  l := poi_prueba.seg_locadores(per, r -> 'filas');
  with f as materialized (
    select x ->> 'sf' sf, (x ->> 'rb')::int rb, x ->> 'cl' cl, (x ->> 'cert')::numeric cert, (x ->> 'comp')::numeric comp,
           case when jsonb_typeof(x -> 'dev') = 'array' then (select sum(v::numeric) from jsonb_array_elements_text(x -> 'dev') v) else 0 end dev,
           case when jsonb_typeof(x -> 'gir') = 'array' then (select sum(v::numeric) from jsonb_array_elements_text(x -> 'gir') v) else 0 end gir
      from jsonb_array_elements(r -> 'filas') x
  ), it as materialized (  -- certificado neto del portal por recurso y CCP
    select ltrim(i.sec_func, '0') sf, coalesce(nullif(i.rubro, ''), '0')::int rb, i.clasificador cl, i.id_rec, case when c.siaf ~ '^\d{1,10}$' then ltrim(c.siaf, '0') end ccp, sum(i.monto) m
      from poi_prueba.cert c join poi_prueba.cert_item i on i.cert_id = c.id
     where c.periodo = per and c.estado = 'APROBADO' group by 1, 2, 3, 4, 5
  ), q as materialized (
    select ltrim(o.sec_func_2027, '0') sf, coalesce(nullif(q.rubro, ''), '0')::int rb, q.clasificador cl, q.id_rec, q.codigo_tarea ta, q.num, q.recurso nom, q.concepto, case when q.estado = 'ACTIVA' then q.total_a1 else 0 end prg,
           (select min(t.nombre) from poi_prueba.pm2_tarea t where t.id_ao = q.id_ao and t.codigo = q.codigo_tarea and t.estado = 'ACTIVA') tn
      from poi_prueba.pm3_recurso q join poi_prueba.ao o using (id_ao)
     where o.periodo = per and o.sec_func_2027 ~ '^\d+$' and not poi_prueba.sf_pend(o.id_ao) and ((q.estado = 'ACTIVA' and q.total_a1 > 0) or exists (select 1 from it where it.id_rec = q.id_rec and it.m > 0))
  ), n as (select sf, rb, cl, count(*) n from q group by 1, 2, 3
  ), lk as (select sf, rb, cl, ccp, array_agg(distinct id_rec order by id_rec) ids from it where ccp is not null and m > 0 group by 1, 2, 3, 4
  ), x as materialized (
    select c.sec_func sf, c.rubro rb, c.clasificador cl, c.ccp, c.cert, c.comp, c.dev, c.gir, lk.ids
      from poi_prueba.siaf_ccp c join lk on lk.sf = c.sec_func and lk.rb = c.rubro and lk.cl = c.clasificador and lk.ccp = c.ccp where c.anio = per
  ), rc as (
    select q.*, f.cert fc, f.comp fo, f.dev fd, f.gir fg, n.n, e.*, (select sum(m) from it where it.id_rec = q.id_rec and (it.sf, it.rb, it.cl) = (q.sf, q.rb, q.cl)) cp,
           (select jsonb_agg(distinct it.ccp) from it where it.id_rec = q.id_rec and it.m > 0 and it.ccp is not null) ccps,
           (select jsonb_agg(distinct it.ccp) from it where it.id_rec = q.id_rec and (it.sf, it.rb, it.cl) = (q.sf, q.rb, q.cl) and it.m > 0 and it.ccp is not null
               and not exists (select 1 from poi_prueba.siaf_ccp z where z.anio = per and z.ccp = it.ccp and z.sec_func = it.sf and z.rubro = it.rb and z.clasificador = it.cl)) nohay
      from q join f using (sf, rb, cl) join n using (sf, rb, cl)
      left join lateral (select sum(x.cert) c, sum(x.comp) o, sum(x.dev) d, sum(x.gir) g from x where (x.sf, x.rb, x.cl) = (q.sf, q.rb, q.cl) and x.ids = array[q.id_rec]) e on true
  ), u as (
    select sf, rb, cl, 1 o, 'rec' t, id_rec id, ta, tn, num, nom, concepto, prg, coalesce(cp, 0) cp, ccps, nohay, case when n = 1 then 'unico' when c is not null then 'ccp' end modo,
           case when n = 1 then fc else coalesce(c, 0) end cert, case when n = 1 then fo else coalesce(rc.o, 0) end comp, case when n = 1 then fd else coalesce(d, 0) end dev, case when n = 1 then fg else coalesce(g, 0) end gir from rc
    union all
    select sf, rb, cl, 2, 'comp', array_to_string(ids, ', '), null, null, null, null, null, 0, 0, jsonb_build_array(x.ccp), null, null, x.cert, x.comp, x.dev, x.gir from x join f using (sf, rb, cl) join n using (sf, rb, cl) where cardinality(ids) > 1 and n.n > 1
  ), v as (
    select * from u union all
    select f.sf, f.rb, f.cl, 3, 'sin', null, null, null, null, null, null, 0, 0, null, null, null, f.cert - coalesce(z.c, 0), f.comp - coalesce(z.o, 0), f.dev - coalesce(z.d, 0), f.gir - coalesce(z.g, 0)
      from f left join (select sf, rb, cl, sum(cert) c, sum(comp) o, sum(dev) d, sum(gir) g from u group by 1, 2, 3) z using (sf, rb, cl)
     where (f.cert, f.comp, f.dev, f.gir) is distinct from (coalesce(z.c, 0), coalesce(z.o, 0), coalesce(z.d, 0), coalesce(z.g, 0))
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('sf', sf, 'rb', rb, 'cl', cl, 't', t, 'id', id, 'ta', ta, 'tn', tn, 'num', num, 'nom', nom, 'con', concepto, 'prg', prg, 'cp', cp, 'ccps', ccps, 'no', nohay, 'modo', modo,
           'cert', cert, 'comp', comp, 'dev', dev, 'gir', gir)) order by lpad(sf, 4, '0'), rb, cl, o, id) into r from v;
  return jsonb_build_object('ok', true, 'filas', coalesce(r, '[]'::jsonb), 'loc', l);
end $function$;
