-- poi_prueba.aplicar_alta(jsonb,text,text,text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.aplicar_alta(s jsonb, cc text, v_id text, v_tipo text, o jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare b jsonb; r jsonb; nid text;
begin
  b := poi_prueba.alta_payload(v_id);
  if v_tipo = 'TAREA' then
    b := jsonb_set(b, '{pm2}', coalesce((select jsonb_agg(case when e ->> 'codigo' = poi_prueba.padre(o ->> 'codigo') then e || '{"propio": true}' else e end)
                                  from jsonb_array_elements(b -> 'pm2') e), '[]') || jsonb_build_array(o));
  else
    b := jsonb_set(b, '{pm3}', (b -> 'pm3') || jsonb_build_array(o));
  end if;
  r := poi_prueba.guardar_ao(s, cc, b);
  if v_tipo = 'TAREA' then
    select id_tarea into nid from poi_prueba.pm2_tarea where id_ao = v_id and codigo = o ->> 'codigo' and estado = 'ACTIVA' limit 1;
  else
    select id_rec into nid from poi_prueba.pm3_recurso where id_ao = v_id and estado = 'ACTIVA' and recurso = o ->> 'nombre'
     order by substring(id_rec from '-R(\d+)$')::int desc limit 1;
  end if;
  return jsonb_build_object('id', nid, 'avisos', coalesce(r -> 'avisos', '[]'));
end $function$;
