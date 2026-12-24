-- poi_prueba.sesion(text)
CREATE OR REPLACE FUNCTION poi_prueba.sesion(tok text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare p1 text := split_part(coalesce(tok, ''), '~', 1); f text := split_part(coalesce(tok, ''), '~', 2); s jsonb;
begin
  if p1 = '' or f = '' or encode(extensions.hmac(p1, poi_prueba.cfg('secret'), 'sha256'), 'hex') <> f then
    raise exception using errcode = 'PT401', message = 'Sesión vencida. Vuelve a ingresar.';
  end if;
  s := convert_from(decode(p1, 'base64'), 'UTF8')::jsonb;
  if (s ->> 'exp')::numeric < extract(epoch from now()) * 1000 then
    raise exception using errcode = 'PT401', message = 'Sesión vencida. Vuelve a ingresar.';
  end if;
  if not exists (select 1 from poi_prueba.usuario where usuario = s ->> 'u' and activo) then
    raise exception using errcode = 'PT401', message = 'Usuario desactivado.';
  end if;
  return s;
end $function$;
