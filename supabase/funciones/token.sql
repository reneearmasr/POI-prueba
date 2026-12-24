-- poi_prueba.token(poi_prueba.usuario)
CREATE OR REPLACE FUNCTION poi_prueba.token(u poi_prueba.usuario)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
AS $function$
declare payload text;
begin
  payload := replace(encode(convert_to(jsonb_build_object(
      'u', u.usuario, 'cc', u.centro_costo, 'r', u.rol, 'n', u.nombre,
      'iat_poi', case when poi_prueba.roles_habilitados() then extract(epoch from clock_timestamp()) end,
      'exp', floor(extract(epoch from now()) * 1000 + poi_prueba.cfg('sesion_horas')::numeric * 3600000))::text, 'UTF8'), 'base64'), E'\n', '');
  return payload || '~' || encode(extensions.hmac(payload, poi_prueba.cfg('secret'), 'sha256'), 'hex');
end $function$;
