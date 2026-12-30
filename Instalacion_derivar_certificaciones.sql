-- Instalacion_derivar_certificaciones.sql · OA, UA y OGRH vuelven a recibir su bandeja y a derivar certificaciones a OPP
-- (aprobado por Renee, 29/12/2026). Re-ejecutable. Base de prueba (esquema poi_prueba). No modifica ninguna solicitud.
-- resolver_cert ya comprueba el área con cert_revisa: las demás unidades siguen sin poder derivar.
set role poi_pruebas_dev;
do $do$
declare d text; v text;
begin
  d := pg_get_functiondef('poi_prueba.roles_accion(text,text,text)'::regprocedure); v := $q$'enviarNMP','enviarCert')$q$;
  if strpos(d, 'resolverCert') = 0 then
    if length(d) - length(replace(d, v, '')) <> length(v) then raise exception 'roles_accion: no se encontró el punto de cambio'; end if;
    execute replace(d, v, $q$'enviarNMP','enviarCert','resolverCert')$q$);
  end if;
  d := pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure); v := $q$if rol_poi<>'ADMIN' then r := r - 'cert_visto'; end if;$q$;
  if strpos(d, $q$in ('OA','UA','OGRH')) then r := r - 'cert_visto'$q$) = 0 then
    if length(d) - length(replace(d, v, '')) <> length(v) then raise exception 'api: no se encontró el punto de cambio'; end if;
    execute replace(d, v, $q$if rol_poi<>'ADMIN' and not (rol_poi='UNIDAD' and coalesce(cc,'') in ('OA','UA','OGRH')) then r := r - 'cert_visto'; end if;$q$);
  end if;
end $do$;
reset role;
-- Para volver atrás: repetir los dos reemplazos al revés (los textos anteriores son los valores de v).
