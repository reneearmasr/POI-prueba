-- poi_prueba.restablecer_clave(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.restablecer_clave(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare u poi_prueba.usuario; nueva text := coalesce(b ->> 'nueva', '');
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede restablecer contraseñas.'); end if;
  select * into u from poi_prueba.usuario where lower(usuario) = lower(poi_prueba.t(b ->> 'usuario'));
  if not found then perform poi_prueba.falla('No existe el usuario ' || poi_prueba.t(b ->> 'usuario') || '.'); end if;
  if length(nueva) < 8 then perform poi_prueba.falla('La nueva contraseña debe tener al menos 8 caracteres.'); end if;
  update poi_prueba.usuario set hash = poi_prueba.hash(u.usuario, nueva) where usuario = u.usuario;
  delete from poi_prueba.bitacora where accion = 'login_fallido' and usuario = lower(u.usuario);
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'restablecerClave', u.usuario);
  return jsonb_build_object('ok', true, 'usuario', u.usuario);
end $function$;
