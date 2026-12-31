-- poi_prueba.login(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.login(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare u poi_prueba.usuario; nombre_u text := lower(trim(coalesce(p ->> 'usuario', ''))); fallos int;
begin
  select count(*) into fallos from poi_prueba.bitacora
   where accion = 'login_fallido' and usuario = nombre_u and fecha > now() - interval '15 minutes';
  if fallos >= 8 then
    return jsonb_build_object('ok', false, 'error', 'Demasiados intentos fallidos. Espera 15 minutos o pide a OPP que restablezca tu contraseña.');
  end if;
  select * into u from poi_prueba.usuario where lower(usuario) = nombre_u;
  if not found or not u.activo or (u.hash <> poi_prueba.hash(u.usuario, coalesce(p ->> 'clave', '')) and (poi_prueba.roles_habilitados() or coalesce(poi_prueba.cfg('clave_unica'), '') <> poi_prueba.hash('clave-unica', coalesce(p ->> 'clave', '')))) then
    if u.usuario is null and poi_prueba.acceso_estado(nombre_u, p ->> 'clave') is not null then
      return jsonb_build_object('ok', false, 'error', poi_prueba.acceso_estado(nombre_u, p ->> 'clave'));
    end if;
    insert into poi_prueba.bitacora (usuario, accion, detalle) values (nombre_u, 'login_fallido', null);
    return jsonb_build_object('ok', false, 'error', 'Usuario o contraseña incorrectos.');
  end if;
  if poi_prueba.roles_habilitados() then
    perform poi_prueba.roles_centro(poi_prueba.roles_perfil(u.usuario), '');
  end if;
  insert into poi_prueba.bitacora (usuario, accion) values (u.usuario, 'login');
  return jsonb_build_object('ok', true, 'token', poi_prueba.token(u), 'usuario', u.usuario, 'nombre', u.nombre,
                            'centro_costo', u.centro_costo, 'rol', u.rol);
end $function$;
