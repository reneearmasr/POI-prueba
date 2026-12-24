-- poi_prueba.cerrar_version(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.cerrar_version(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare v int; per int := poi_prueba.per_activo();
        v_nom text := poi_prueba.t(b ->> 'nombre', 120); v_eta text := coalesce(nullif(poi_prueba.t(b ->> 'etapa', 60), ''), 'Proyecto de ley');
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede cerrar versiones.'); end if;
  if length(v_nom) < 3 then perform poi_prueba.falla('Escribe un nombre para la versión.'); end if;
  insert into poi_prueba.version (nombre, etapa, creada_por, periodo) values (v_nom, v_eta, s ->> 'u', per) returning id into v;
  insert into poi_prueba.version_ao      select v, a.* from poi_prueba.ao a where a.periodo = per;
  insert into poi_prueba.version_partida select v, p.* from poi_prueba.partida p where p.periodo = per;
  insert into poi_prueba.version_pm2     select v, t.* from poi_prueba.pm2_tarea t where t.estado <> 'ELIMINADA' and t.periodo = per;
  insert into poi_prueba.version_pm3     select v, r.* from poi_prueba.pm3_recurso r where r.estado <> 'ELIMINADA' and r.periodo = per;
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'cerrarVersion', v || ' · ' || v_nom);
  return jsonb_build_object('ok', true, 'id', v, 'nombre', v_nom);
end $function$;
