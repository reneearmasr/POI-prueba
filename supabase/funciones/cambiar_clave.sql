-- poi_prueba.cambiar_clave(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.cambiar_clave(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare u poi_prueba.usuario; nueva text := coalesce(b ->> 'nueva', '');
begin
  select * into u from poi_prueba.usuario where usuario = s ->> 'u';
  if u.hash <> poi_prueba.hash(u.usuario, coalesce(b ->> 'actual', '')) then perform poi_prueba.falla('La contraseña actual no es correcta.'); end if;
  if length(nueva) < 8 then perform poi_prueba.falla('La nueva contraseña debe tener al menos 8 caracteres.'); end if;
  update poi_prueba.usuario set hash = poi_prueba.hash(u.usuario, nueva) where usuario = u.usuario;
  insert into poi_prueba.bitacora (usuario, accion) values (u.usuario, 'cambiarClave');
  return jsonb_build_object('ok', true);
end $function$;
