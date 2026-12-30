-- Instalacion_devengado_locadores.sql · Compromiso, devengado y girado de cada locador, por N° de CCP y RUC (Formato H del HOGI)
-- (aprobado por Renee, 29/12/2026). Re-ejecutable. Base de prueba (esquema poi_prueba). No modifica certificaciones.
-- Guarda solo CCP, partida, RUC y montos del clasificador de locadores: ni nombres ni glosas. Se consulta únicamente con sesión, por segRecursos.
set role poi_pruebas_dev;
create table if not exists poi_prueba.siaf_locador (
  anio int not null, ccp text not null, sec_func text not null, rubro int not null, clasificador text not null, ruc text not null check (ruc ~ '^\d{11}$'),
  comp numeric not null, dev numeric[] not null check (cardinality(dev) = 12), gir numeric[] not null check (cardinality(gir) = 12),
  primary key (anio, ccp, sec_func, rubro, clasificador, ruc));
create table if not exists poi_prueba.siaf_locador_corte (anio int primary key, corte date not null, filas int not null, cargado timestamptz not null default now(), usuario text, simulado boolean not null default false);
alter table poi_prueba.siaf_locador enable row level security;
alter table poi_prueba.siaf_locador_corte enable row level security;

-- filas: [ccp, sec_func, rubro, clasificador, ruc, compromiso, devengado por mes [12], girado por mes [12]]
create or replace function poi_prueba.cargar_siaf_locador(s jsonb, p jsonb) returns jsonb language plpgsql set search_path to 'poi_prueba', 'extensions', 'public' as $f$
declare a int; c date; n int; m int; k int; prev poi_prueba.siaf_locador_corte;
begin
  if s ->> 'r' is distinct from 'OPP' then perform poi_prueba.falla('Solo la OPP puede cargar el Formato H.'); end if;
  if coalesce(p ->> 'anio', '') !~ '^20\d{2}$' or coalesce(p ->> 'corte', '') !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(p -> 'filas') is distinct from 'array' then
    perform poi_prueba.falla('La carga del Formato H no tiene año, corte o filas.'); end if;
  a := (p ->> 'anio')::int; c := (p ->> 'corte')::date; n := jsonb_array_length(p -> 'filas');
  if not exists (select 1 from poi_prueba.ao where periodo = a) then perform poi_prueba.falla('El archivo es del año ' || a || ' y el portal no tiene un POI de ese año: no se cargó.'); end if;
  perform pg_advisory_xact_lock(2027064);
  select * into prev from poi_prueba.siaf_locador_corte where anio = a;
  if prev.corte > c then perform poi_prueba.falla('Ya hay un Formato H más reciente, con corte ' || to_char(prev.corte, 'DD/MM/YYYY') || '.'); end if;
  if n = 0 or (not coalesce(prev.simulado, false) and n < coalesce(prev.filas, 0) * 0.5) then perform poi_prueba.falla('El archivo trae ' || n || ' locadores por CCP y el corte anterior tenía ' || coalesce(prev.filas, 0) || ': no se reemplazó.'); end if;
  select count(*) filter (where not coalesce(jsonb_array_length(f) = 8 and f ->> 0 ~ '^\d{1,10}$' and f ->> 1 ~ '^\d{1,4}$' and f ->> 2 ~ '^\d{1,2}$' and f ->> 3 ~ '^\d(\.\d+){5}$' and f ->> 4 ~ '^\d{11}$'
           and jsonb_typeof(f -> 5) = 'number' and jsonb_array_length(f -> 6) = 12 and jsonb_array_length(f -> 7) = 12, false)),
         count(distinct (ltrim(f ->> 0, '0'), ltrim(f ->> 1, '0'), (f ->> 2)::int, f ->> 3, f ->> 4)) into k, m from jsonb_array_elements(p -> 'filas') f;
  if k > 0 then perform poi_prueba.falla(k || ' filas del Formato H tienen un formato inesperado.'); end if;
  if m <> n then perform poi_prueba.falla('Hay locadores repetidos en la carga del Formato H.'); end if;
  delete from poi_prueba.siaf_locador where anio = a;
  insert into poi_prueba.siaf_locador
    select a, ltrim(f ->> 0, '0'), ltrim(f ->> 1, '0'), (f ->> 2)::int, f ->> 3, f ->> 4, (f ->> 5)::numeric,
           array(select x::numeric from jsonb_array_elements_text(f -> 6) with ordinality t(x, o) order by o), array(select x::numeric from jsonb_array_elements_text(f -> 7) with ordinality t(x, o) order by o)
      from jsonb_array_elements(p -> 'filas') f;
  insert into poi_prueba.siaf_locador_corte values (a, c, n, now(), s ->> 'u', coalesce((p ->> 'simulado')::boolean, false))
    on conflict (anio) do update set corte = excluded.corte, filas = excluded.filas, cargado = now(), usuario = excluded.usuario, simulado = excluded.simulado;
  return jsonb_build_object('ok', true, 'filas', n);
end $f$;

-- Locadores de las certificaciones aprobadas, dentro de las partidas que el usuario ya puede ver (filas = las de seguimiento).
-- Una línea por recurso, CCP y RUC. Si el mismo RUC está en dos recursos del mismo CCP y partida, el SIAF da un solo monto: 'div' y sin montos.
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
revoke all on function poi_prueba.cargar_siaf_locador(jsonb, jsonb), poi_prueba.seg_locadores(int, jsonb) from public;

do $do$
declare d text; v text; w text;
begin
  d := pg_get_functiondef('poi_prueba.seg_recursos(jsonb,text,integer,jsonb)'::regprocedure);
  if strpos(d, 'seg_locadores') = 0 then
    v := 'r jsonb;' || chr(10) || 'begin'; w := $q$  return jsonb_build_object('ok', true, 'filas', coalesce(r, '[]'::jsonb));$q$;
    if length(d) - length(replace(d, v, '')) <> length(v) or length(d) - length(replace(d, w, '')) <> length(w) or strpos(d, '  with f as materialized (') = 0 then raise exception 'seg_recursos: no se encontró el punto de cambio'; end if;
    d := replace(d, v, 'r jsonb; l jsonb;' || chr(10) || 'begin');
    d := replace(d, '  with f as materialized (', $q$  l := poi_prueba.seg_locadores(per, r -> 'filas');$q$ || chr(10) || '  with f as materialized (');
    execute replace(d, w, $q$  return jsonb_build_object('ok', true, 'filas', coalesce(r, '[]'::jsonb), 'loc', l);$q$);
  end if;
  d := pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure); v := $q$    when 'cargarSiaf'       then return poi_prueba.cargar_siaf(s, p);$q$;
  if strpos(d, 'cargarFormatoH') = 0 then
    if length(d) - length(replace(d, v, '')) <> length(v) then raise exception 'api: no se encontró el punto de cambio'; end if;
    execute replace(d, v, v || chr(10) || $q$    when 'cargarFormatoH'   then return poi_prueba.cargar_siaf_locador(s, p);$q$);
  end if;
end $do$;
reset role;
-- Para volver atrás: quitar la línea cargarFormatoH de api y la llamada a seg_locadores de seg_recursos; luego borrar las dos funciones y las dos tablas.
