-- poi_prueba.nmp_anexos(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.nmp_anexos(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare v_num text := poi_prueba.t(b ->> 'numero'); v_cc text; per int;
begin
  select min(centro_costo), min(periodo) into v_cc, per from poi_prueba.nmp where numero = v_num;
  if v_cc is null then perform poi_prueba.falla('No existe la solicitud ' || v_num || '.'); end if;
  if s ->> 'r' <> 'OPP' and v_cc <> s ->> 'cc' then perform poi_prueba.falla('La solicitud ' || v_num || ' no es de tu centro de costo.'); end if;
  return jsonb_build_object('ok', true, 'numero', v_num, 'cc', v_cc, 'anio', per::text, 'excepcion', (select coalesce(poi_prueba.nmp_excepcion(max(excepcion)), '') from poi_prueba.nmp where numero = v_num),
    'uo', (select coalesce(max(a.unidad_organica), '') from poi_prueba.ao a where a.centro_costo = v_cc and a.periodo = per),
    'aprobado', (select coalesce(to_char(max(resuelto) at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), '') from poi_prueba.nmp where numero = v_num and estado = 'APROBADO'),
    'aprobado_por', (select coalesce(max(coalesce(u.nombre, n.resuelto_por)), '') from poi_prueba.nmp n left join poi_prueba.usuario u on u.usuario = n.resuelto_por where n.numero = v_num and n.estado = 'APROBADO'),
    'version', (select coalesce(max(version_poi), '') from poi_prueba.nmp where numero = v_num),
    'fecha', (select to_char(min(fecha), 'DD/MM/YYYY') from poi_prueba.nmp where numero = v_num),
    'exc_cod', (select coalesce(max(excepcion), '') from poi_prueba.nmp where numero = v_num),
    'estado', (select min(estado) from poi_prueba.nmp where numero = v_num),
    'sustento_credito', (select coalesce(min(sustento_credito), min(substring(sustento from 'CRÉDITO: (.*) \| ANULACIÓN')), '') from poi_prueba.nmp where numero = v_num),
    'sustento_anulacion', (select coalesce(min(sustento_anulacion), min(substring(sustento from '\| ANULACIÓN: (.*)$')), '') from poi_prueba.nmp where numero = v_num),
    'filas', (select coalesce(jsonb_agg(jsonb_build_object(
                'id_ao', n.id_ao, 'ff', n.ff, 'rubro', n.rubro, 'clasificador', n.clasificador,
                'sec_func', coalesce(n.sec_func, nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0')),
                'categoria', coalesce(n.categoria, a.programa, ''), 'producto', coalesce(n.producto, a.cod_producto, ''),
                'actividad', coalesce(n.actividad, split_part(coalesce(a.actividad_efp, ''), '.', 1)),
                'producto_nombre', coalesce(a.producto, ''), 'actividad_nombre', coalesce(substring(a.actividad_efp from '\.(.*)$'), ''),
                'finalidad', coalesce(a.finalidad, ''), 'um', coalesce(a.unidad_medida, ''),
                'meta_antes', coalesce(n.meta_antes, ''), 'meta_despues', coalesce(n.meta_despues, ''),
                'pim', n.pim, 'certificado', n.certificado, 'saldo', n.saldo, 'credito', n.credito, 'anulacion', n.anulacion,
                'restringida', poi_prueba.restringida(n.clasificador, per)) order by n.id), '[]')
              from poi_prueba.nmp n left join poi_prueba.ao a on a.id_ao = n.id_ao where n.numero = v_num),
    'aos', (select coalesce(jsonb_agg(jsonb_build_object('id_ao', a.id_ao, 'nombre', coalesce(nullif(a.nombre_ao, ''), a.finalidad, ''),
                                                         'um', coalesce(a.unidad_medida, '')) order by a.orden, a.id_ao), '[]')
              from poi_prueba.ao a where a.id_ao in (select id_ao from poi_prueba.nmp where numero = v_num
                                              union select id_ao from poi_prueba.nmp_fisica where numero = v_num
                                              union select id_ao from poi_prueba.nmp_recurso where numero = v_num)),
    'fisica', (select coalesce(jsonb_agg(jsonb_build_object('id_ao', id_ao, 'id', id_tarea, 'codigo', codigo, 'nombre', nombre, 'repr', repr, 'acum', acum,
                                                            'um', um, 'tipo', coalesce(tipo_medida, ''), 'antes', antes, 'despues', despues) order by id), '[]')
                 from poi_prueba.nmp_fisica where numero = v_num),
    'recursos', (select coalesce(jsonb_agg(jsonb_build_object('id_ao', id_ao, 'id_rec', coalesce(id_rec, ''), 'llave', llave, 'tarea', codigo_tarea, 'tarea_nombre', tarea_nombre, 'nombre', recurso,
                                                              'um', um, 'ff', ff, 'clasificador', clasificador, 'cant_antes', coalesce(cant_antes, ''),
                                                              'cant_despues', coalesce(cant_despues, ''), 'antes', antes, 'despues', despues) order by id), '[]')
                   from poi_prueba.nmp_recurso where numero = v_num));
end $function$;
