-- poi_prueba.registro_accion(jsonb,text,integer,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.registro_accion(s jsonb, cc text, per integer, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  op text := poi_prueba.t(p ->> 'op', 20); obs text := poi_prueba.t(p ->> 'observacion', 1000);
  est text; nuevo text; opp boolean := s ->> 'r' = 'OPP'; n int := 0; c record;
begin
  per := coalesce(per, poi_prueba.per_activo());
  if (select estado from poi_prueba.periodo where anio_ini = per) <> 'ACTIVO' then perform poi_prueba.falla('El periodo está cerrado.'); end if;
  if op = 'cerrarTodos' then
    if not opp then perform poi_prueba.falla('Solo OPP puede cerrar el registro.'); end if;
    for c in select distinct a.centro_costo from poi_prueba.ao a where a.periodo = per
              and poi_prueba.registro_estado(per, a.centro_costo) in ('EN REGISTRO', 'OBSERVADO') loop
      insert into poi_prueba.registro_cc (periodo, centro_costo, estado, observacion, actualizado, actualizado_por)
      values (per, c.centro_costo, 'CERRADO', 'Plazo de registro vencido', now(), s ->> 'u')
      on conflict (periodo, centro_costo) do update set estado = 'CERRADO', observacion = excluded.observacion, actualizado = now(), actualizado_por = s ->> 'u';
      n := n + 1;
    end loop;
    perform poi_prueba.hist_evento(s ->> 'u', 'registro', null, per, 'Cerró el registro de ' || n || ' centros de costo pendientes');
    return jsonb_build_object('ok', true, 'cerrados', n);
  end if;
  if coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  est := poi_prueba.registro_estado(per, cc);
  if op = 'enviar' then
    if est not in ('EN REGISTRO', 'OBSERVADO') then perform poi_prueba.falla('El registro ya está ' || lower(est) || '.'); end if;
    if not exists (select 1 from poi_prueba.ao where periodo = per and centro_costo = cc and actualizado is not null) then
      perform poi_prueba.falla('Guarda al menos una actividad antes de enviar a OPP.');
    end if;
    nuevo := 'ENVIADO'; obs := null;
  elsif not opp then
    perform poi_prueba.falla('Solo OPP puede validar, observar, cerrar o habilitar el registro.');
  elsif op = 'validar' then
    if est <> 'ENVIADO' then perform poi_prueba.falla('Solo se valida un registro enviado por el área.'); end if;
    nuevo := 'VALIDADO'; obs := null;
  elsif op = 'observar' then
    if length(obs) < 10 then perform poi_prueba.falla('Escribe la observación para el área (mínimo 10 caracteres).'); end if;
    nuevo := 'OBSERVADO';
  elsif op = 'cerrar' then
    nuevo := 'CERRADO'; obs := coalesce(nullif(obs, ''), 'Registro cerrado por OPP');
  elsif op = 'habilitar' then
    nuevo := 'EN REGISTRO'; obs := null;
  else
    perform poi_prueba.falla('Operación no reconocida.');
  end if;
  insert into poi_prueba.registro_cc (periodo, centro_costo, estado, observacion, actualizado, actualizado_por)
  values (per, cc, nuevo, obs, now(), s ->> 'u')
  on conflict (periodo, centro_costo) do update set estado = excluded.estado, observacion = excluded.observacion,
    actualizado = now(), actualizado_por = excluded.actualizado_por;
  perform poi_prueba.hist_evento(s ->> 'u', 'registro', cc, per,
    case op when 'enviar' then 'Envió el registro a OPP para validación' when 'validar' then 'Validó el registro'
            when 'observar' then 'Observó el registro: ' || obs when 'cerrar' then 'Cerró el registro' else 'Habilitó el registro para edición' end);
  return jsonb_build_object('ok', true, 'estado', nuevo);
end $function$;
