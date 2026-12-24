-- poi_prueba.cargar_siaf(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.cargar_siaf(s jsonb, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare a int; c timestamptz; n int; m int; k int; prev poi_prueba.siaf_corte;
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo la OPP puede cargar el SIAF.'); end if;
  if coalesce(p ->> 'anio', '') !~ '^20\d{2}$' or coalesce(p ->> 'corte', '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' or jsonb_typeof(p -> 'filas') is distinct from 'array' then
    perform poi_prueba.falla('La carga del SIAF no tiene año, corte o filas.'); end if;
  a := (p ->> 'anio')::int; c := left(p ->> 'corte', 16)::timestamp at time zone 'America/Lima'; n := jsonb_array_length(p -> 'filas');
  perform pg_advisory_xact_lock(2027051);
  select * into prev from poi_prueba.siaf_corte where anio = a;
  if prev.corte > c then perform poi_prueba.falla('Ya hay un corte más reciente del SIAF ' || a || '.'); end if;
  if n = 0 or n < coalesce(prev.filas, 0) * 0.5 then perform poi_prueba.falla('El archivo trae ' || n || ' filas y el corte anterior tenía ' || coalesce(prev.filas, 0) || ': no se reemplazó.'); end if;
  create temp table _sf on commit drop as
    select ltrim(f ->> 'sf', '0') sf, (f ->> 'rb')::int rb, f ->> 'cl' cl, f,
           array(select x::numeric from jsonb_array_elements_text(f -> 'dev') x) dev, array(select x::numeric from jsonb_array_elements_text(f -> 'gir') x) gir,
           case when jsonb_typeof(f -> 'prg') = 'array' then array(select x::numeric from jsonb_array_elements_text(f -> 'prg') x) end prg
      from jsonb_array_elements(p -> 'filas') f;
  select count(distinct (sf, rb, cl)), count(*) filter (where cardinality(dev) <> 12 or cardinality(gir) <> 12 or cardinality(prg) <> 12 or coalesce(sf, '') = '' or cl !~ '^\d(\.\d+){5}$')
    into m, k from _sf;
  if m <> n then perform poi_prueba.falla('Hay partidas repetidas en el archivo del SIAF.'); end if;
  if k > 0 then perform poi_prueba.falla(k || ' filas del SIAF tienen un formato inesperado.'); end if;
  delete from poi_prueba.siaf where anio = a;
  insert into poi_prueba.siaf
    select a, sf, rb, cl, poi_prueba.t(f ->> 'uo', 40), poi_prueba.t(f ->> 'aei', 20), poi_prueba.t(f ->> 'pg', 200), poi_prueba.t(f ->> 'pp', 300), poi_prueba.t(f ->> 'fin', 300), poi_prueba.t(f ->> 'gen', 120), poi_prueba.t(f ->> 'det', 200), poi_prueba.t(f ->> 'tipo', 20),
           (f ->> 'pia')::numeric, (f ->> 'pim')::numeric, (f ->> 'cert')::numeric, (f ->> 'comp')::numeric, dev, gir, prg from _sf;
  if jsonb_typeof(p -> 'ccp') = 'array' then
    delete from poi_prueba.siaf_ccp where anio = a;
    insert into poi_prueba.siaf_ccp
      select a, ltrim(x ->> 0, '0'), ltrim(x ->> 1, '0'), (x ->> 2)::int, x ->> 3, sum((x ->> 4)::numeric), sum((x ->> 5)::numeric), sum((x ->> 6)::numeric), sum((x ->> 7)::numeric)
        from jsonb_array_elements(p -> 'ccp') x group by 2, 3, 4, 5;
  end if;
  insert into poi_prueba.siaf_corte values (a, c, n, now(), s ->> 'u', coalesce((p ->> 'simulado')::boolean, false))
    on conflict (anio) do update set corte = excluded.corte, filas = excluded.filas, cargado = now(), usuario = excluded.usuario, simulado = excluded.simulado;
  drop table _sf;
  return jsonb_build_object('ok', true, 'filas', n);
end $function$;
