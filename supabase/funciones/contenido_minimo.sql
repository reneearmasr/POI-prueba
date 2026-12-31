-- poi_prueba.contenido_minimo(jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.contenido_minimo(s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  with a as (select x.* from poi_prueba.ao x where x.periodo = per and (coalesce(cc, '') = '' or x.centro_costo = cc)),
  r as (
    select r.*, a.centro_costo cca, coalesce(nullif(r.ff, ''), p.ff, '') ffx, coalesce(nullif(r.rubro, ''), p.rubro::text, '') rbx,
           split_part(r.clasificador, '.', 1) || '.' || split_part(r.clasificador, '.', 2) gen
      from poi_prueba.pm3_recurso r join a on a.id_ao = r.id_ao left join poi_prueba.partida p on p.llave = r.llave
     where r.estado in ('ACTIVA', 'DEMANDA ADICIONAL')
  ),
  agg as (
    select k, d,
           sum(case when estado = 'ACTIVA' then total_a1 else 0 end) p1, sum(case when estado <> 'ACTIVA' then total_a1 else 0 end) n1,
           sum(case when estado = 'ACTIVA' then total_a2 else 0 end) p2, sum(case when estado <> 'ACTIVA' then total_a2 else 0 end) n2,
           sum(case when estado = 'ACTIVA' then total_a3 else 0 end) p3, sum(case when estado <> 'ACTIVA' then total_a3 else 0 end) n3, t
      from (select 'gen' t, gen k, case gen when '2.1' then 'Personal y obligaciones sociales' when '2.2' then 'Pensiones y otras prestaciones sociales'
                                     when '2.3' then 'Bienes y servicios' when '2.4' then 'Donaciones y transferencias' when '2.5' then 'Otros gastos'
                                     when '2.6' then 'Adquisición de activos no financieros' when '2.7' then 'Adquisición de activos financieros'
                                     when '2.8' then 'Servicio de la deuda pública' else '' end d, estado, total_a1, total_a2, total_a3 from r
            union all
            select 'rub', coalesce(nullif(ffx, ''), 'Sin fuente') || case when rbx <> '' then ' · rubro ' || lpad(rbx, 2, '0') else '' end, '', estado, total_a1, total_a2, total_a3 from r
            union all
            select 'cc', cca, (select min(unidad_organica) from a where a.centro_costo = r.cca), estado, total_a1, total_a2, total_a3 from r) u
     group by t, k, d
  )
  select jsonb_build_object('ok', true,
    'presentacion', jsonb_build_object(
      'periodo', per || '–' || (per + 2),
      'pei', coalesce((select valor from poi_prueba.config where clave = 'pei_periodo'), ''),
      'oei', (select count(distinct cod_oei) from a), 'aei', (select count(distinct cod_aei) from a),
      'aos', (select count(*) from a), 'ccs', (select count(distinct case when cca in ('UP', 'UPO') then 'OPP' else cca end) from r where estado = 'ACTIVA' and coalesce(total_a1, 0) + coalesce(total_a2, 0) + coalesce(total_a3, 0) > 0),
      'inversiones', (select count(*) from a where tipo = 'Inversiones'),
      'prio_a1', (select coalesce(sum(total_a1), 0) from r where estado = 'ACTIVA'),
      'nopri_a1', (select coalesce(sum(total_a1), 0) from r where estado <> 'ACTIVA'),
      'prio_a2', (select coalesce(sum(total_a2), 0) from r where estado = 'ACTIVA'),
      'prio_a3', (select coalesce(sum(total_a3), 0) from r where estado = 'ACTIVA')),
    'filas', coalesce((select jsonb_agg(jsonb_build_object('t', t, 'k', k, 'd', d, 'p1', p1, 'n1', n1, 'p2', p2, 'n2', n2, 'p3', p3, 'n3', n3) order by t, k) from agg), '[]'))
$function$;
