-- poi_prueba.restablecer_clave(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.restablecer_clave(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO pg_catalog
AS $function$
declare u poi_prueba.usuario; nueva text := b ->> 'nueva'; objetivo text := btrim(coalesce(b ->> 'usuario','')); actor text := s ->> 'u';
begin
  -- Serializa con las altas/bajas de roles y vuelve a verificar al operador.
  perform 1 from poi_prueba.rol_poi_config where unica for update;
  if not poi_prueba.roles_habilitados() or (poi_prueba.roles_perfil(actor)->>'rol_poi') is distinct from 'ADMIN' then
    perform poi_prueba.falla('Solo ADMIN puede restablecer contraseñas.');
  end if;
  if jsonb_typeof(b->'nueva') is distinct from 'string' or length(nueva) not between 16 and 128 or btrim(nueva)='' then
    perform poi_prueba.falla('La contraseña debe tener entre 16 y 128 caracteres.');
  end if;
  select * into u from poi_prueba.usuario q where q.usuario=objetivo and q.activo for update;
  if not found then perform poi_prueba.falla('No se encontró una cuenta activa con ese usuario.'); end if;
  if (poi_prueba.roles_perfil(u.usuario)->>'rol_poi') is not distinct from 'ADMIN' or u.usuario=actor then
    perform poi_prueba.falla('Esta opción no puede cambiar contraseñas de administradores.');
  end if;
  if u.hash=poi_prueba.hash(u.usuario,nueva) then perform poi_prueba.falla('Elige una contraseña diferente.'); end if;
  update poi_prueba.usuario q set hash=poi_prueba.hash(u.usuario,nueva) where q.usuario=u.usuario;
  delete from poi_prueba.bitacora where accion='login_fallido' and usuario=lower(u.usuario);
  insert into poi_prueba.rol_poi_auditoria(actor,usuario,nuevo)
    values(actor,u.usuario,jsonb_build_object('evento','restablecer_clave'));
  return jsonb_build_object('ok',true,'usuario',u.usuario);
end $function$;
