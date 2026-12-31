-- poi_prueba.guardar_aoi(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.guardar_aoi(s jsonb, cc text, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  f jsonb := coalesce(b -> 'aoi', '{}');
  v_cod text := upper(poi_prueba.t(f ->> 'codigo', 30));
  v_user text := s ->> 'u';
  metas jsonb := case when jsonb_typeof(b -> 'metas') = 'array' then b -> 'metas' else '[]' end;
  per int; e jsonb; a poi_prueba.ao; otro text; n int := 0; m numeric[];
begin
  per := coalesce((select periodo from poi_prueba.ao where id_ao = poi_prueba.t((metas -> 0) ->> 'id_ao')), poi_prueba.per_activo());
  if (select estado from poi_prueba.periodo where anio_ini = per) is distinct from 'ACTIVO' then
    perform poi_prueba.falla('El periodo ' || per || '–' || (per + 2) || ' está cerrado: solo se puede consultar.');
  end if;
  if s ->> 'r' <> 'OPP' and poi_prueba.registro_estado(per, cc) not in ('EN REGISTRO', 'OBSERVADO') then
    perform poi_prueba.falla('Tu registro está ' || lower(poi_prueba.registro_estado(per, cc)) || ': no se puede modificar.');
  end if;
  if v_cod !~ '^AOI\d{6,}$' and not (v_cod ~ '^AOI-N\d{3,}$' and exists (select 1 from poi_prueba.aoi x where x.periodo = per and x.codigo = v_cod)) then perform poi_prueba.falla('El código de la AOI debe tener la forma AOI00171700016.'); end if;
  if poi_prueba.t(f ->> 'nombre', 500) = '' then perform poi_prueba.falla('Escribe el nombre de la actividad operativa o inversión (PA 1).'); end if;
  select centro_costo into otro from poi_prueba.aoi where periodo = per and codigo = v_cod;
  if otro is not null and otro <> cc then perform poi_prueba.falla('La AOI ' || v_cod || ' ya está registrada en ' || otro || '.'); end if;

  insert into poi_prueba.aoi as q (periodo, codigo, centro_costo, nombre, descripcion, beneficiarios, unidad_medida, indicador, medio_verificacion,
                            departamento, provincia, distrito, cod_oei, oei, cod_aei, aei, cod_inversion, desc_inversion, cod_componente, desc_componente,
                            actualizado, actualizado_por)
  values (per, v_cod, cc, poi_prueba.t(f ->> 'nombre', 500), poi_prueba.t(f ->> 'descripcion', 4000), poi_prueba.t(f ->> 'beneficiarios', 2000), poi_prueba.t(f ->> 'unidad_medida', 100),
          poi_prueba.t(f ->> 'indicador', 1000), poi_prueba.t(f ->> 'medio', 1000), upper(poi_prueba.t(f ->> 'departamento', 60)), upper(poi_prueba.t(f ->> 'provincia', 60)),
          upper(poi_prueba.t(f ->> 'distrito', 60)), poi_prueba.t(f ->> 'cod_oei', 20), poi_prueba.t(f ->> 'oei', 500), poi_prueba.t(f ->> 'cod_aei', 20), poi_prueba.t(f ->> 'aei', 500),
          poi_prueba.t(f ->> 'cod_inversion', 20), poi_prueba.t(f ->> 'desc_inversion', 500), poi_prueba.t(f ->> 'cod_componente', 20), poi_prueba.t(f ->> 'desc_componente', 500),
          now(), v_user)
  on conflict (periodo, codigo) do update set
    nombre = excluded.nombre, descripcion = excluded.descripcion, beneficiarios = excluded.beneficiarios, unidad_medida = excluded.unidad_medida,
    indicador = excluded.indicador, medio_verificacion = excluded.medio_verificacion, departamento = excluded.departamento,
    provincia = excluded.provincia, distrito = excluded.distrito,
    cod_oei = coalesce(nullif(excluded.cod_oei, ''), q.cod_oei), oei = coalesce(nullif(excluded.oei, ''), q.oei),
    cod_aei = coalesce(nullif(excluded.cod_aei, ''), q.cod_aei), aei = coalesce(nullif(excluded.aei, ''), q.aei),
    cod_inversion = excluded.cod_inversion, desc_inversion = excluded.desc_inversion,
    cod_componente = excluded.cod_componente, desc_componente = excluded.desc_componente,
    actualizado = now(), actualizado_por = v_user;

  for e in select value from jsonb_array_elements(metas) loop
    select * into a from poi_prueba.ao where id_ao = poi_prueba.t(e ->> 'id_ao');
    if not found or a.centro_costo <> cc or a.periodo <> per then
      perform poi_prueba.falla('La meta ' || coalesce(e ->> 'id_ao', '') || ' no pertenece a ' || cc || '.');
    end if;
    m := case when jsonb_typeof(e -> 'm') = 'array' then poi_prueba.arr(e -> 'm') end;
    update poi_prueba.ao set aoi_codigo = v_cod,
           nombre_ao = coalesce(nullif(poi_prueba.t(e ->> 'nombre', 500), ''), nombre_ao),
           descripcion = nullif(poi_prueba.t(f ->> 'descripcion', 4000), ''), beneficiarios = nullif(poi_prueba.t(f ->> 'beneficiarios', 2000), ''),
           indicador = nullif(poi_prueba.t(f ->> 'indicador', 1000), ''), medio_verificacion = nullif(poi_prueba.t(f ->> 'medio', 1000), ''),
           unidad_medida = coalesce(nullif(poi_prueba.t(e ->> 'um', 100), ''), nullif(poi_prueba.t(f ->> 'unidad_medida', 100), ''), unidad_medida),
           departamento = coalesce(nullif(upper(poi_prueba.t(f ->> 'departamento', 60)), ''), departamento),
           provincia = coalesce(nullif(upper(poi_prueba.t(f ->> 'provincia', 60)), ''), provincia),
           distrito = coalesce(nullif(upper(poi_prueba.t(f ->> 'distrito', 60)), ''), distrito),
           cod_oei = coalesce(nullif(poi_prueba.t(f ->> 'cod_oei', 20), ''), cod_oei), oei = coalesce(nullif(poi_prueba.t(f ->> 'oei', 500), ''), oei),
           cod_aei = coalesce(nullif(poi_prueba.t(f ->> 'cod_aei', 20), ''), cod_aei), aei = coalesce(nullif(poi_prueba.t(f ->> 'aei', 500), ''), aei),
           pa_repr = case when e ? 'repr' then poi_prueba.b(e -> 'repr') else pa_repr end,
           pa_acum = case when e ? 'acum' then poi_prueba.b(e -> 'acum') else pa_acum end,
           pa_um = case when e ? 'um' then nullif(poi_prueba.t(e ->> 'um', 100), '') else pa_um end,
           pa_m = coalesce(m, pa_m), pa_propio = pa_propio or m is not null,
           meta_a1 = case when m is not null then poi_prueba.tot(m, case when e ? 'acum' then poi_prueba.b(e -> 'acum') else coalesce(pa_acum, true) end) else meta_a1 end,
           actualizado = now(), actualizado_por = v_user
     where id_ao = a.id_ao;
    n := n + 1;
  end loop;
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (v_user, 'guardarAOI', v_cod || ' · ' || cc || ' · ' || n || ' meta(s)');
  return jsonb_build_object('ok', true, 'codigo', v_cod, 'metas', n);
end $function$;
