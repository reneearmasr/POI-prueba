-- poi_prueba.datos_ext(jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.datos_ext(r jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare aos jsonb; rec jsonb; cm jsonb; rg jsonb;
begin
  if coalesce((r ->> 'ok')::boolean, false) is false then return r; end if;
  per := coalesce((r -> 'periodo' ->> 'anio_ini')::int, per, poi_prueba.per_activo());
  if coalesce(cc, '') = '' then
    if r -> 'sesion' ->> 'rol' = 'OPP' then
      return r || jsonb_build_object('plan', poi_prueba.plan_json(per, cc), 'pei', poi_prueba.pei_json(per), 'calidad', poi_prueba.calidad(per), 'prelacion', poi_prueba.prelacion(per));
    end if;
    return r;
  end if;
  select coalesce(jsonb_agg(e.v || jsonb_build_object(
           'efp', jsonb_build_object('programa', coalesce(a.programa, ''), 'producto', concat_ws('. ', nullif(a.cod_producto, ''), nullif(a.producto, '')), 'actividad', coalesce(a.actividad_efp, ''), 'funcion', coalesce(a.funcion, ''), 'div_fun', coalesce(a.div_fun, ''), 'grp_fun', coalesce(a.grp_fun, ''), 'finalidad', coalesce(a.finalidad, ''), 'unidad_organica', coalesce(a.unidad_organica, '')), 'prioridad', coalesce(a.prioridad, ''), 'departamento', coalesce(a.departamento, ''), 'provincia', coalesce(a.provincia, ''),
           'distrito', coalesce(a.distrito, ''), 'cod_oei', coalesce(a.cod_oei, ''), 'cod_aei', coalesce(a.cod_aei, ''),
           'cui', coalesce(poi_prueba.cui(a.tipo, a.cod_producto), ''), 'programa', coalesce(a.programa, ''), 'aoi', coalesce(a.aoi_codigo, ''), 'pa_repr', a.pa_repr, 'pa_acum', a.pa_acum, 'pa_um', coalesce(a.pa_um, ''), 'pa_m', to_jsonb(a.pa_m), 'pa_propio', a.pa_propio, 'cod_producto', coalesce(a.cod_producto, ''),
           'um_otras', coalesce((select jsonb_agg(distinct upper(trim(o.unidad_medida))) from poi_prueba.ao o
                                  where o.periodo = a.periodo and o.id_ao <> a.id_ao and coalesce(o.unidad_medida, '') <> ''
                                    and poi_prueba.nnorm(coalesce(nullif(o.nombre_ao, ''), o.finalidad)) = poi_prueba.nnorm(coalesce(nullif(a.nombre_ao, ''), a.finalidad))
                                    and upper(trim(o.unidad_medida)) <> upper(trim(coalesce(a.unidad_medida, '')))), '[]')
         ) order by e.o), '[]')
    into aos
    from jsonb_array_elements(r -> 'aos') with ordinality e(v, o) left join poi_prueba.ao a on a.id_ao = e.v ->> 'id_ao';
  select coalesce(jsonb_agg(e.v || jsonb_build_object('item', coalesce(x.item_codigo, ''), 'concepto', coalesce(x.concepto, ''), 'num', x.num) order by e.o), '[]')
    into rec
    from jsonb_array_elements(r -> 'recursos') with ordinality e(v, o) left join poi_prueba.pm3_recurso x on x.id_rec = e.v ->> 'id';
  select jsonb_build_object(
           'anios', coalesce((select jsonb_agg(distinct m.anio) from poi_prueba.cmn m where m.periodo = per and m.vigente and m.centro_costo = cc), '[]'),
           'fecha', (select to_char(max(c.fecha) at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI') from poi_prueba.cmn m join poi_prueba.cmn_carga c on c.id = m.carga
                      where m.periodo = per and m.vigente and m.centro_costo = cc),
           'nmp_aos', coalesce((select jsonb_agg(jsonb_build_object('id_ao', z.id_ao, 'notas', z.notas)) from (select v.id_ao, string_agg(distinct v.notas, ', ') notas from poi_prueba.cmn_dif_det(per, cc) v where v.centro_costo = cc and v.notas is not null group by 1) z), '[]'),
           'dif_aos', coalesce((select jsonb_agg(distinct d.id_ao) from poi_prueba.cmn_dif_det(per, cc) d where d.notas is null and d.id_ao is not null), '[]'))
    into cm;
  select jsonb_build_object('estado', poi_prueba.registro_estado(per, cc), 'observacion', coalesce(g.observacion, ''),
                            'fecha', coalesce(to_char(g.actualizado at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), ''), 'por', coalesce(g.actualizado_por, ''))
    into rg
    from (select 1) one left join poi_prueba.registro_cc g on g.periodo = per and g.centro_costo = cc;
  return r || jsonb_build_object('plan', poi_prueba.plan_json(per, cc), 'pei', poi_prueba.pei_json(per), 'aos', aos, 'recursos', rec, 'cmn', cm, 'registro', rg, 'aoi', coalesce((select jsonb_agg(to_jsonb(x) order by x.codigo) from poi_prueba.aoi x where x.periodo = per and x.centro_costo = cc), '[]'));
end $function$;
