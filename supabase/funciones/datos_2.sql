-- poi_prueba.datos(jsonb,text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.datos(s jsonb, cc text, per integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  ys text[]; pe jsonb;
  centros jsonb; ses jsonb; aos jsonb; partidas jsonb; tareas jsonb; recursos jsonb; nmp jsonb; bandeja jsonb := '[]';
begin
  per := coalesce(per, poi_prueba.per_activo());
  if not exists (select 1 from poi_prueba.periodo where anio_ini = per) then per := poi_prueba.per_activo(); end if;
  ys := poi_prueba.ys(per);
  select jsonb_build_object('anio_ini', anio_ini, 'nombre', nombre, 'estado', estado) into pe from poi_prueba.periodo where anio_ini = per;
  ses := jsonb_build_object('usuario', s ->> 'u', 'nombre', s ->> 'n', 'rol', s ->> 'r', 'cc', cc);
  if s ->> 'r' = 'OPP' then
    select coalesce(jsonb_agg(c order by c), '[]') into centros from (select distinct centro_costo c from poi_prueba.ao where periodo = per) x;
    select coalesce(jsonb_agg(jsonb_build_object('numero', numero, 'cc', cc_, 'fecha', to_char(fecha, 'DD/MM/YYYY'),
             'credito', cred, 'anulacion', anul, 'estado', est, 'solicitante', sol,
             'restringidas', (select coalesce(jsonb_agg(distinct q.clasificador), '[]') from poi_prueba.nmp q where q.numero = b.numero and poi_prueba.restringida(q.clasificador, per)), 'avisos', poi_prueba.nmp_avisos(b.numero)) order by numero), '[]')
      into bandeja
      from (select numero, min(centro_costo) cc_, min(fecha) fecha, sum(credito) cred, sum(anulacion) anul,
                   min(estado) est, min(solicitante) sol
              from poi_prueba.nmp where periodo = per group by numero having min(estado) like 'EN REVISI%') b;
  else
    centros := jsonb_build_array(cc);
  end if;
  if coalesce(cc, '') = '' then
    return jsonb_build_object('ok', true, 'sesion', ses, 'centros', centros, 'aos', '[]'::jsonb, 'partidas', '[]'::jsonb,
                              'tareas', '[]'::jsonb, 'recursos', '[]'::jsonb, 'nmp', '[]'::jsonb, 'bandeja', bandeja,
                              'periodo', pe, 'anios', to_jsonb(ys), 'periodos', poi_prueba.periodos(),
                              'panel', case when s ->> 'r' = 'OPP' then poi_prueba.panel(per) else '[]'::jsonb end);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id_ao', a.id_ao, 'cu_efp', a.cu_efp, 'uo', coalesce(a.unidad_organica, ''), 'oei', coalesce(a.oei, ''), 'aei', coalesce(a.aei, ''),
      'tipo', coalesce(a.tipo, ''), 'producto', coalesce(a.producto, ''), 'actividad_efp', coalesce(a.actividad_efp, ''),
      'finalidad', coalesce(a.finalidad, ''), 'nombre_ao', coalesce(a.nombre_ao, ''), 'descripcion', coalesce(a.descripcion, ''),
      'beneficiarios', coalesce(a.beneficiarios, ''), 'indicador', coalesce(a.indicador, ''), 'medio', coalesce(a.medio_verificacion, ''),
      'unidad_medida', coalesce(a.unidad_medida, ''),
      'meta_' || ys[1], a.meta_a1, 'meta_' || ys[2], a.meta_a2, 'meta_' || ys[3], a.meta_a3,
      'apm_' || ys[1], coalesce(t.a1, 0), 'apm_' || ys[2], coalesce(t.a2, 0), 'apm_' || ys[3], coalesce(t.a3, 0),
      'sec_func', coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0'))
    ) order by a.orden, a.id_ao), '[]') into aos
  from poi_prueba.ao a
  left join (select id_ao, sum(apm_a1) a1, sum(apm_a2) a2, sum(apm_a3) a3 from poi_prueba.partida group by id_ao) t on t.id_ao = a.id_ao
  where a.centro_costo = cc and a.periodo = per;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id_ao', p.id_ao, 'ff', coalesce(p.ff, ''), 'rubro', p.rubro, 'clasificador', coalesce(p.clasificador, ''),
      'clasificador_desc', coalesce(p.clasificador_desc, ''), 'concepto', coalesce(nullif(p.concepto2, ''), p.concepto1, ''),
      'reserva', coalesce(p.reserva, ''), 'apm_' || ys[1], p.apm_a1, 'apm_' || ys[2], p.apm_a2, 'apm_' || ys[3], p.apm_a3,
      'meses', to_jsonb(p.meses), 'llave', p.llave,
      'programado_vigente', s2.programado_vigente, 'credito', s2.credito, 'anulacion', s2.anulacion,
      'certificado', s2.certificado, 'saldo', s2.saldo, 'anulacion_en_revision', coalesce(r.pend, 0), 'cert_pend', s2.cert_pend,
      'restringida', poi_prueba.restringida(p.clasificador, per)
    ) order by p.orden, p.llave), '[]') into partidas
  from poi_prueba.partida p
  join poi_prueba.ao a on a.id_ao = p.id_ao and a.centro_costo = cc and a.periodo = per
  join poi_prueba.saldo_m s2 on s2.llave = p.llave
  left join (select llave, sum(anulacion) pend from poi_prueba.nmp where estado like 'EN REVISI%' group by llave) r on r.llave = p.llave;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id_tarea, 'id_ao', t.id_ao, 'codigo', coalesce(t.codigo, ''), 'nombre', coalesce(t.nombre, ''),
      'repr', t.repr, 'acum', t.acum, 'um', coalesce(t.um, ''), 'propio', t.propio,
      'y', jsonb_build_object(ys[1], to_jsonb(t.m_a1), ys[2], to_jsonb(t.m_a2), ys[3], to_jsonb(t.m_a3))
    ) order by t.id_tarea), '[]') into tareas
  from poi_prueba.pm2_tarea t join poi_prueba.ao a on a.id_ao = t.id_ao and a.centro_costo = cc and a.periodo = per
  where upper(t.estado) <> 'ELIMINADA';

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id_rec, 'demanda', upper(r.estado) = 'DEMANDA ADICIONAL', 'ff', coalesce(r.ff, ''), 'clasificador', coalesce(r.clasificador, ''),
      'id_ao', r.id_ao, 'tarea', coalesce(r.codigo_tarea, ''), 'nombre', coalesce(r.recurso, ''), 'um', coalesce(r.um, ''),
      'llave', coalesce(r.llave, ''), 'prev', coalesce(r.n_prevision, ''),
      'cant', jsonb_build_object(ys[1], coalesce(r.cant_a1, ''), ys[2], coalesce(r.cant_a2, ''), ys[3], coalesce(r.cant_a3, '')),
      'y', jsonb_build_object(ys[1], to_jsonb(r.m_a1), ys[2], to_jsonb(r.m_a2), ys[3], to_jsonb(r.m_a3))
    ) order by r.id_rec), '[]') into recursos
  from poi_prueba.pm3_recurso r join poi_prueba.ao a on a.id_ao = r.id_ao and a.centro_costo = cc and a.periodo = per
  where upper(r.estado) <> 'ELIMINADA';

  select coalesce(jsonb_agg(g order by g ->> 'numero' desc), '[]') into nmp
  from (
    select jsonb_build_object('numero', numero, 'fecha', to_char(min(fecha), 'DD/MM/YYYY'), 'estado', min(estado),
             'observacion', coalesce(min(observacion), ''), 'sustento', coalesce(min(sustento), ''), 'version', coalesce(min(version_poi), ''),
             'credito', sum(credito), 'anulacion', sum(anulacion),
             'filas', jsonb_agg(jsonb_build_object('id_ao', id_ao, 'rubro', rubro, 'clasificador', clasificador, 'credito', credito,
                                                   'anulacion', anulacion, 'meta_antes', coalesce(meta_antes, ''), 'meta_despues', coalesce(meta_despues, '')) order by id)) g
    from poi_prueba.nmp where centro_costo = cc and periodo = per group by numero
  ) x;

  return jsonb_build_object('ok', true, 'sesion', ses, 'centros', centros, 'aos', aos, 'partidas', partidas,
                            'tareas', tareas, 'recursos', recursos, 'nmp', nmp, 'bandeja', bandeja,
                            'periodo', pe, 'anios', to_jsonb(ys), 'periodos', poi_prueba.periodos());
end $function$;
