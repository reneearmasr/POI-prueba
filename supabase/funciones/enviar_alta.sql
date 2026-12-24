-- poi_prueba.enviar_alta(jsonb,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.enviar_alta(s jsonb, cc text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare a poi_prueba.ao; v_tipo text := upper(poi_prueba.t(p ->> 'tipo', 10)); est text; o jsonb; ap jsonb; n int; v_num text;
begin
  if s ->> 'r' = 'OPP' then perform poi_prueba.falla('OPP edita el PA 2 y el PA 3 directamente: las altas son para las áreas.'); end if;
  if v_tipo not in ('TAREA', 'RECURSO') then perform poi_prueba.falla('Tipo de alta no válido.'); end if;
  select * into a from poi_prueba.ao where id_ao = poi_prueba.t(p ->> 'id_ao');
  if not found or a.centro_costo <> cc then perform poi_prueba.falla('La actividad no pertenece a tu centro de costo.'); end if;
  if (select estado from poi_prueba.periodo where anio_ini = a.periodo) <> 'ACTIVO' then
    perform poi_prueba.falla('El periodo ' || a.periodo || '–' || (a.periodo + 2) || ' está cerrado: solo se puede consultar.');
  end if;
  est := poi_prueba.registro_estado(a.periodo, cc);
  if est in ('EN REGISTRO', 'OBSERVADO') then
    perform poi_prueba.falla(case est when 'EN REGISTRO' then 'Tu registro aún no se envía a OPP' else 'Tu registro está observado' end
                      || ': agrega la fila directamente en el PA y guarda la actividad.');
  end if;
  if est = 'CERRADO' then perform poi_prueba.falla('Tu registro está cerrado: pide a OPP que lo habilite.'); end if;

  o := poi_prueba.alta_fila(a, v_tipo, coalesce(p -> 'fila', '{}'), null);
  ap := poi_prueba.aplicar_alta(s, cc, a.id_ao, v_tipo, o);

  select count(*) + 1 into n from poi_prueba.alta where periodo = a.periodo;
  v_num := 'ALT-' || a.periodo || '-' || lpad(n::text, 4, '0');
  while exists (select 1 from poi_prueba.alta where numero = v_num) loop n := n + 1; v_num := 'ALT-' || a.periodo || '-' || lpad(n::text, 4, '0'); end loop;
  insert into poi_prueba.alta (numero, periodo, centro_costo, id_ao, tipo, estado, fila, sustento, solicitante, resuelto, resuelto_por, aplicado_id)
  values (v_num, a.periodo, cc, a.id_ao, v_tipo, 'REGISTRADO', o, nullif(poi_prueba.t(p ->> 'sustento', 2000), ''), s ->> 'u', now(), s ->> 'u', ap ->> 'id');

  perform poi_prueba.hist_evento(s ->> 'u', 'enviarAlta', cc, a.periodo,
    'Registró el alta ' || v_num || ' (' || lower(v_tipo) || ' «' || coalesce(o ->> 'codigo', o ->> 'nombre') || '» en ' || a.id_ao || ')');
  return jsonb_build_object('ok', true, 'numero', v_num, 'id', ap ->> 'id', 'avisos', ap -> 'avisos');
end $function$;
