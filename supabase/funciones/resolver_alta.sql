-- poi_prueba.resolver_alta(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.resolver_alta(s jsonb, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare x poi_prueba.alta; a poi_prueba.ao; v_est text := upper(poi_prueba.t(p ->> 'estado', 20)); v_obs text := poi_prueba.t(p ->> 'observacion', 1000);
        b jsonb; o jsonb; r jsonb; nid text;
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP resuelve las altas.'); end if;
  if v_est not in ('APROBADO', 'OBSERVADO', 'RECHAZADO') then perform poi_prueba.falla('Estado no válido.'); end if;
  select * into x from poi_prueba.alta where numero = poi_prueba.t(p ->> 'numero', 30) for update;
  if not found then perform poi_prueba.falla('No existe el alta ' || coalesce(p ->> 'numero', '') || '.'); end if;
  if x.estado <> 'ENVIADO' then perform poi_prueba.falla('El alta ' || x.numero || ' ya está ' || lower(x.estado) || '.'); end if;
  if v_est <> 'APROBADO' and v_obs = '' then perform poi_prueba.falla('Escribe el motivo para el área.'); end if;
  if v_est = 'APROBADO' then
    select * into a from poi_prueba.ao where id_ao = x.id_ao;
    if (select estado from poi_prueba.periodo where anio_ini = a.periodo) <> 'ACTIVO' then perform poi_prueba.falla('El periodo de esta alta está cerrado.'); end if;
    o := poi_prueba.alta_fila(a, x.tipo, x.fila, x.numero);
    b := poi_prueba.alta_payload(x.id_ao);
    if x.tipo = 'TAREA' then
      b := jsonb_set(b, '{pm2}', coalesce((select jsonb_agg(case when e ->> 'codigo' = poi_prueba.padre(o ->> 'codigo') then e || '{"propio": true}' else e end)
                                    from jsonb_array_elements(b -> 'pm2') e), '[]') || jsonb_build_array(o));
    else b := jsonb_set(b, '{pm3}', (b -> 'pm3') || jsonb_build_array(o)); end if;
    r := poi_prueba.guardar_ao(s, x.centro_costo, b);
    if x.tipo = 'TAREA' then
      select id_tarea into nid from poi_prueba.pm2_tarea where id_ao = x.id_ao and codigo = o ->> 'codigo' and estado = 'ACTIVA' limit 1;
    else
      select id_rec into nid from poi_prueba.pm3_recurso where id_ao = x.id_ao and estado = 'ACTIVA' and recurso = o ->> 'nombre'
       order by substring(id_rec from '-R(\d+)$')::int desc limit 1;
    end if;
  end if;
  update poi_prueba.alta set estado = v_est, observacion = nullif(v_obs, ''), resuelto = now(), resuelto_por = s ->> 'u', aplicado_id = nid
   where id = x.id;
  perform poi_prueba.hist_evento(s ->> 'u', 'resolverAlta', x.centro_costo, x.periodo,
    initcap(lower(v_est)) || ' el alta ' || x.numero || ' (' || lower(x.tipo) || ' en ' || x.id_ao || ')' || case when v_obs <> '' then ': ' || v_obs else '' end);
  return jsonb_build_object('ok', true, 'numero', x.numero, 'estado', v_est, 'id', nid, 'avisos', coalesce(r -> 'avisos', '[]'));
end $function$;
