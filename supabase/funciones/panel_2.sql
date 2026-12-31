-- poi_prueba.panel(integer)
CREATE OR REPLACE FUNCTION poi_prueba.panel(per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  with pp as (
    select p.id_ao, p.apm_a1 + coalesce((select sum(m.credito - m.anulacion) from poi_prueba.nmp m where m.llave = p.llave and m.estado = 'APROBADO'), 0) apm_a1, p.apm_a2, p.apm_a3,
           coalesce(g.g1, 0) g1, coalesce(g.g2, 0) g2, coalesce(g.g3, 0) g3
      from poi_prueba.partida p
      left join (select llave, sum(total_a1) g1, sum(total_a2) g2, sum(total_a3) g3
                   from poi_prueba.pm3_recurso where estado = 'ACTIVA' group by llave) g on g.llave = p.llave
     where p.periodo = per
  ),
  dets as materialized (select * from poi_prueba.cmn_dif_det(per)),
  difs as (select t.centro_costo, t.id_ao from dets t where t.notas is null),
  cmncc as (select centro_costo, max(c.fecha) fecha from poi_prueba.cmn m join poi_prueba.cmn_carga c on c.id = m.carga
             where m.periodo = per and m.vigente group by centro_costo),
  aoc as (
    select a.id_ao, coalesce(nullif(a.aoi_codigo, ''), a.id_ao) aoi, a.centro_costo, a.unidad_organica, a.actualizado,
           exists (select 1 from poi_prueba.pm3_recurso r
                    where r.id_ao = a.id_ao and r.estado = 'ACTIVA'
                      and coalesce(r.total_a1, 0) + coalesce(r.total_a2, 0) + coalesce(r.total_a3, 0) > 0) as cargada,
           (coalesce(a.descripcion, '') <> '' and coalesce(a.indicador, '') <> '' and coalesce(a.medio_verificacion, '') <> '') as ficha,
           (a.meta_a1 > 0) as fisica,
           coalesce((select bool_and(abs(round(g1, 2) - round(apm_a1, 2)) <= 1)
                       from pp where pp.id_ao = a.id_ao), true) as cuadra,
           not exists (select 1 from difs d where d.id_ao = a.id_ao) as cmn_ok,
           a.prioridad is null as sin_pri,
           coalesce((select sum(apm_a1) from pp where pp.id_ao = a.id_ao), 0) as apm1,
           coalesce((select sum(g1) from pp where pp.id_ao = a.id_ao), 0) as prog1
      from poi_prueba.ao a where a.periodo = per
  ),
  dem as (select centro_costo, sum(total_a1) d1 from poi_prueba.pm3_recurso where estado = 'DEMANDA ADICIONAL' and periodo = per group by centro_costo),
  nmp as (select centro_costo, count(distinct numero) n from poi_prueba.nmp where estado like 'EN REVISI%' and periodo = per group by centro_costo)
  select coalesce(jsonb_agg(jsonb_build_object(
           'cc', x.centro_costo, 'uo', x.uo, 'aos', x.aos, 'cargadas', x.cargadas, 'completas', x.completas, 'aois', x.aois, 'aois_carg', x.aois - x.aois_falta, 'metas_ley', x.metas_ley, 'metas_ley_carg', x.metas_ley_carg, 'falta_ficha', x.falta_ficha, 'falta_fisica', x.falta_fisica, 'falta_cuadre', x.falta_cuadre, 'falta_cmn', x.falta_cmn,
           'apm_a1', x.apm1, 'apm_carg_a1', x.apm_carg1, 'prog_a1', x.prog1, 'demanda_a1', coalesce(dem.d1, 0),
           'nmp_pendientes', coalesce(nmp.n, 0), 'actualizado', to_char(x.ult at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'),
           'cmn', case when cmncc.centro_costo is null then 'sin'
                       when x.aos_dif > 0 or exists (select 1 from difs d where d.centro_costo = x.centro_costo and d.id_ao is null) then 'dif'
                       else 'ok' end,
           'cmn_difs', x.aos_dif, 'cmn_nmp', (select count(distinct t.id_ao) from dets t where t.centro_costo = x.centro_costo and t.notas is not null), 'sin_prioridad', x.sin_pri,
           'cmn_fecha', to_char(cmncc.fecha at time zone 'America/Lima', 'DD/MM/YYYY'),
           'registro', poi_prueba.registro_estado(per, x.centro_costo),
           'registro_fecha', (select to_char(r.actualizado at time zone 'America/Lima', 'DD/MM/YYYY') from poi_prueba.registro_cc r where r.periodo = per and r.centro_costo = x.centro_costo)
         ) order by x.centro_costo), '[]')
    from (select centro_costo, min(unidad_organica) uo, count(*) aos,
                 count(*) filter (where cargada) cargadas,
                 count(*) filter (where cargada and ficha and fisica and cuadra and cmn_ok) completas,
                 count(*) filter (where not cmn_ok) aos_dif,
                 count(*) filter (where cargada and not ficha) falta_ficha, count(*) filter (where cargada and fisica is not true) falta_fisica,
                 count(*) filter (where cargada and not cuadra) falta_cuadre, count(*) filter (where cargada and not cmn_ok) falta_cmn,
                 count(distinct aoi) filter (where apm1 > 0 or cargada) aois,
                 count(distinct aoi) filter (where apm1 > 0 and not cargada) aois_falta,
                 count(*) filter (where apm1 > 0 or cargada) metas_ley,
                 count(*) filter (where cargada) metas_ley_carg,
                 count(*) filter (where sin_pri and (apm1 > 0 or cargada)) sin_pri,
                 sum(apm1) apm1, sum(apm1) filter (where cargada) apm_carg1, sum(prog1) prog1, max(actualizado) ult
            from aoc group by centro_costo) x
    left join dem on dem.centro_costo = x.centro_costo
    left join nmp on nmp.centro_costo = x.centro_costo
    left join cmncc on cmncc.centro_costo = x.centro_costo
$function$;
