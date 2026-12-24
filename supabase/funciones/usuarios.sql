-- poi_prueba.usuarios(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.usuarios(s jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede ver los usuarios.'); end if;
  return jsonb_build_object('ok', true, 'usuarios', coalesce((
    select jsonb_agg(jsonb_build_object('usuario', u.usuario, 'nombre', coalesce(u.nombre, ''), 'cc', coalesce(u.centro_costo, ''),
                                        'organo', coalesce(u.organo, ''), 'rol', u.rol, 'activo', u.activo,
                                        'creado', to_char(u.creado at time zone 'America/Lima', 'DD/MM/YYYY'))
                     order by u.rol desc, u.centro_costo, u.usuario)
      from poi_prueba.usuario u), '[]'));
end $function$;
