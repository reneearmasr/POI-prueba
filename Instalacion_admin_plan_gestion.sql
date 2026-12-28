-- Solo para POI-prueba. Amplía el permiso existente de Plan de Gestión a ADMIN nominal.
-- No reinstala el enrutador ni cambia datos, roles, usuarios o permisos de edición.
-- Ejecutar como propietario de poi_prueba.api(jsonb), después de la migración de permisos.
do $migracion$
declare
  id oid := to_regprocedure('poi_prueba.api(jsonb)');
  ddl text;
  retirar text := $sql$if not v2 or coalesce(rol_poi,'') not in ('JEFE_OPP','JEFE_UPO') then r := r - 'plan'; end if;$sql$;
  bandera text := $sql$jsonb_build_object('plan_gestion',v2 and coalesce(rol_poi,'') in ('JEFE_OPP','JEFE_UPO'))$sql$;
  retirar_admin text := replace(retirar, '(''JEFE_OPP'',''JEFE_UPO'')','(''ADMIN'',''JEFE_OPP'',''JEFE_UPO'')');
  bandera_admin text := replace(bandera, '(''JEFE_OPP'',''JEFE_UPO'')','(''ADMIN'',''JEFE_OPP'',''JEFE_UPO'')');
begin
  if id is null or to_regprocedure('poi_prueba.roles_habilitados()') is null then
    raise exception 'Falta la API o el control de roles de POI-prueba.';
  end if;
  ddl := pg_get_functiondef(id);
  if strpos(ddl,retirar_admin)>0 and strpos(ddl,bandera_admin)>0
     and strpos(ddl,retirar)=0 and strpos(ddl,bandera)=0 then
    raise notice 'ADMIN ya está habilitado para Plan de Gestión.';
    return;
  end if;
  if strpos(ddl,retirar_admin)>0 or strpos(ddl,bandera_admin)>0
     or length(ddl)-length(replace(ddl,retirar,'')) <> length(retirar)
     or length(ddl)-length(replace(ddl,bandera,'')) <> length(bandera) then
    raise exception 'La API no coincide con la versión esperada de permisos de Plan de Gestión. No se aplicaron cambios.';
  end if;
  execute replace(replace(ddl,retirar,retirar_admin),bandera,bandera_admin);
end
$migracion$;
