-- poi_prueba.cargar_siaf_locador(jsonb,jsonb)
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
