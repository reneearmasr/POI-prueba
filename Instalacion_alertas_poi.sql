-- Alertas del día en Inicio (POI de prueba). Re-ejecutable. Solo agrega una función de lectura y la acción 'alertasPoi'.
begin;
set local role poi_pruebas_dev;
-- poi_prueba.alertas_poi(jsonb,text,integer)
-- Alertas del día por reglas (sin IA). Solo lectura. No devuelve nombres, RUC ni DNI.
-- k: regla (el texto de cada una está en alertas-poi.js) · f: 1 = atender primero · m: monto · d: días de espera
create or replace function poi_prueba.alertas_poi(s jsonb, cc text, per0 int) returns jsonb
 language plpgsql stable set search_path to 'poi_prueba', 'extensions', 'public'
as $function$
#variable_conflict use_column
declare
  per int := coalesce(per0, poi_prueba.per_activo()); ccf text := nullif(cc, ''); hoy date := (now() at time zone 'America/Lima')::date;
  g jsonb; l jsonb; r jsonb; corte date; mes int := 0;
begin
  if s ->> 'r' <> 'OPP' and ccf is null then perform poi_prueba.falla('Tu usuario no tiene centro de costo.'); end if;
  -- 1. Solicitudes. Las observadas se reenvían con otro número: solo avisan 15 días.
  with c as (
    select x.numero, x.centro_costo, x.via, x.estado, (select sum(i.monto) from poi_prueba.cert_item i where i.cert_id = x.id) m,
           greatest(0, hoy - ((case x.estado when 'POR DERIVAR' then x.registrado when 'ENVIADO' then coalesce(x.derivado, x.registrado) else x.resuelto end) at time zone 'America/Lima')::date) d
      from poi_prueba.cert x
     where x.periodo = per and x.numero is not null and x.estado in ('POR DERIVAR', 'ENVIADO', 'OBSERVADO')
       and (ccf is null or x.centro_costo = ccf or (x.estado = 'POR DERIVAR' and coalesce(poi_prueba.cert_revisa(ccf, x.via), false)))
  ), n as (
    select x.numero, min(x.centro_costo) cc, min(x.estado) estado, sum(x.credito) m,
           greatest(0, hoy - (max(case when x.estado = 'OBSERVADO' then x.resuelto else x.registrado end) at time zone 'America/Lima')::date) d
      from poi_prueba.nmp x where x.periodo = per and x.numero is not null and (x.estado like 'EN REVISI%' or x.estado = 'OBSERVADO') and (ccf is null or x.centro_costo = ccf) group by 1
  ), a as (
    select x.numero, x.centro_costo cc, x.estado, greatest(0, hoy - ((case when x.estado = 'OBSERVADO' then x.resuelto else x.registrado end) at time zone 'America/Lima')::date) d
      from poi_prueba.alta x where x.periodo = per and x.estado in ('ENVIADO', 'OBSERVADO') and (ccf is null or x.centro_costo = ccf)
  ), u as (
    select case estado when 'POR DERIVAR' then 'cert_derivar' when 'ENVIADO' then 'cert_revisar' else 'cert_obs' end k, centro_costo cc, numero id, case when estado = 'POR DERIVAR' then 'En ' || via else '' end t, m, d from c
    union all select case when estado = 'OBSERVADO' then 'nmp_obs' else 'nmp_revisar' end, cc, numero, '', m, d from n
    union all select case when estado = 'OBSERVADO' then 'alta_obs' else 'alta_revisar' end, cc, numero, '', null, d from a
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', k, 'cc', cc, 'id', id, 't', nullif(t, ''), 'm', m, 'd', d, 'f', case when d >= 5 then 1 end)) order by d desc, id), '[]')
    into r from u where k not like '%\_obs' or d <= 15;

  -- 2. Programación incompleta: las mismas condiciones de «Metas con programación completa», solo con techo o recursos programados.
  with pp as (
    select p.id_ao, p.apm_a1 + coalesce((select sum(m.credito - m.anulacion) from poi_prueba.nmp m where m.llave = p.llave and m.estado = 'APROBADO'), 0) techo,
           coalesce((select sum(q.total_a1) from poi_prueba.pm3_recurso q where q.llave = p.llave and q.estado = 'ACTIVA'), 0) prog
      from poi_prueba.partida p where p.periodo = per and (ccf is null or p.centro_costo = ccf)
  ), t as (select id_ao, sum(techo) techo, sum(prog) prog, sum(abs(round(prog, 2) - round(techo, 2))) filter (where abs(round(prog, 2) - round(techo, 2)) > 1) dif from pp group by 1
  ), x as materialized (
    select a.*, t.dif, coalesce(nullif(a.nombre_ao, ''), a.finalidad) nom from poi_prueba.ao a left join t using (id_ao)
     where a.periodo = per and (ccf is null or a.centro_costo = ccf) and (coalesce(t.techo, 0) > 0 or coalesce(t.prog, 0) > 0)
  ), cm as materialized (select distinct id_ao from poi_prueba.cmn_dif_det(per, ccf) where notas is null and id_ao is not null
  ), u as (
    select 'sin_aoi' k, x.id_ao, x.centro_costo cc, x.nom, null::numeric m, x.sec_func_2027 sf from x where coalesce(x.aoi_codigo, '') = ''
    union all select 'sin_ficha', x.id_ao, x.centro_costo, x.nom, null, x.sec_func_2027 from x where coalesce(x.descripcion, '') = '' or coalesce(x.indicador, '') = '' or coalesce(x.medio_verificacion, '') = ''
    union all select 'sin_meta', x.id_ao, x.centro_costo, x.nom, null, x.sec_func_2027 from x where coalesce(x.meta_a1, 0) <= 0
    union all select 'pa3_dif', x.id_ao, x.centro_costo, x.nom, x.dif, x.sec_func_2027 from x where x.dif > 0
    union all select 'cmn_dif', x.id_ao, x.centro_costo, x.nom, null, x.sec_func_2027 from x join cm using (id_ao)
  )
  select r || coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', k, 'cc', cc, 'id', coalesce(nullif(sf, ''), id_ao), 't', nom, 'm', m)) order by m desc nulls last, cc, id_ao), '[]') into r from u;

  -- 3. Ejecución: solo con un corte del SIAF del mismo año. Se compara con lo programado hasta el último mes completo.
  g := poi_prueba.seguimiento(s, coalesce(cc, ''), per, jsonb_build_object('anio', per::text));
  if jsonb_array_length(g -> 'filas') > 0 then
    corte := ((g ->> 'corte')::timestamptz at time zone 'America/Lima')::date;
    mes := extract(month from corte)::int - case when corte = (date_trunc('month', corte) + interval '1 month - 1 day')::date then 0 else 1 end;
    l := poi_prueba.seg_locadores(per, g -> 'filas');
    with f as materialized (
      select z ->> 'sf' sf, coalesce(z ->> 'uo', 'Sin unidad') cc, z ->> 'cl' cl, (z ->> 'pim')::numeric pim, (z ->> 'cert')::numeric cert, coalesce((z ->> 'sinSiaf')::boolean, false) nuevo,
             coalesce(z -> 'aos' -> 0 ->> 1, z ->> 'fin') nom,
             case when jsonb_typeof(z -> 'dev') = 'array' then (select sum(v::numeric) from jsonb_array_elements_text(z -> 'dev') v) else 0 end dev,
             case when jsonb_typeof(z -> 'prg') = 'array' then (select coalesce(sum(v::numeric), 0) from jsonb_array_elements_text(z -> 'prg') with ordinality q(v, i) where i <= mes) else 0 end prg,
             case when jsonb_typeof(z -> 'prg') = 'array' then (select coalesce(sum(v::numeric), 0) from jsonb_array_elements_text(z -> 'prg') v) else 0 end anual
        from jsonb_array_elements(g -> 'filas') z
    ), u as (
      select 'dev_bajo' k, cc, sf, min(nom) t, sum(prg) - sum(dev) m, round(100 * sum(dev) / sum(prg), 1) p, 1 f from f where not nuevo group by cc, sf having sum(prg) > 0 and sum(dev) < 0.8 * sum(prg)
      union all select 'sin_cert', cc, sf, min(nom), sum(prg - cert), null, 1 from f where not nuevo and prg - cert > 1 group by cc, sf
      union all select 'cert_pim', cc, sf, cl, cert - pim, null, 1 from f where not nuevo and cert - pim > 1
      union all select 'sin_pim', cc, sf, min(nom), sum(anual), null, null from f where nuevo group by cc, sf
    )
    select r || coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', k, 'cc', cc, 'id', lpad(sf, 4, '0'), 't', t, 'm', m, 'p', p, 'f', f)) order by m desc nulls last, sf), '[]') into r from u;
    select r || coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', k, 'cc', q.cc, 'id', lpad(q.sf, 4, '0'), 't', 'CCP ' || q.ccp || ' · ' || q.num || ' · ' || q.n || case when q.n = 1 then ' locador' else ' locadores' end, 'm', q.m, 'f', case when k = 'loc_fuera' then 1 end))), '[]') into r
      from (select case z ->> 'e' when 'fuera' then 'loc_fuera' else 'loc_nohay' end k, (select min(y ->> 'uo') from jsonb_array_elements(g -> 'filas') y where y ->> 'sf' = z ->> 'sf') cc, z ->> 'sf' sf, z ->> 'ccp' ccp, max(z ->> 'num') num, count(*) n,
                   sum(case when z ->> 'e' = 'nohay' then (z ->> 'cert')::numeric when jsonb_typeof(z -> 'dev') = 'array' then (select sum(v::numeric) from jsonb_array_elements_text(z -> 'dev') v) end) m
              from jsonb_array_elements(l -> 'filas') z where z ->> 'e' in ('fuera', 'nohay') group by 1, 2, 3, 4) q;
    if s ->> 'r' = 'OPP' and not (g ->> 'simulado')::boolean and hoy - corte > 7 then
      r := r || jsonb_build_array(jsonb_build_object('k', 'siaf_viejo', 'cc', 'UP', 'id', 'SIAF', 't', 'Último corte: ' || to_char(corte, 'DD/MM/YYYY'), 'd', hoy - corte));
    end if;
  end if;
  return jsonb_build_object('ok', true, 'hoy', to_char(hoy, 'DD/MM/YYYY'), 'corte', to_char(corte, 'DD/MM/YYYY'), 'mes', mes, 'simulado', coalesce((g ->> 'simulado')::boolean, false), 'alertas', r);
end $function$;
revoke all on function poi_prueba.alertas_poi(jsonb, text, int) from public, anon, authenticated;
do $do$
declare d text; a text;
begin
  d := pg_get_functiondef('poi_prueba.roles_accion(text,text,text)'::regprocedure); a := $q$'segRecursos',$q$;
  if strpos(d, 'alertasPoi') = 0 then
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'La función roles_accion cambió: revisar el punto de inserción.'; end if;
    execute replace(d, a, $q$'segRecursos','alertasPoi',$q$);
  end if;
  d := pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure); a := $q$    when 'segRecursos' $q$;
  if strpos(d, 'alertasPoi') = 0 then
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'La función api cambió: revisar el punto de inserción.'; end if;
    execute replace(d, a, $q$    when 'alertasPoi'       then return poi_prueba.alertas_poi(s, cc, per);
$q$ || a);
  end if;
end $do$;
commit;
