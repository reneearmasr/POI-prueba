-- Roles Asistente UP, Asistente UPO y Administrador 2 en poi_prueba. Se puede volver a ejecutar.
-- Va después de Instalacion_alta_usuarios.sql y Instalacion_solicitud_acceso.sql.
-- ASIS_UP y ASIS_UPO: solo consulta de los centros asignados.
-- ADMIN2: facultades de ADMIN, salvo nombrar o cambiar administradores.
begin;
do $$ begin
  if to_regrole('poi_pruebas_dev') is not null then set local role poi_pruebas_dev; end if;
end $$;

alter table poi_prueba.rol_poi_usuario drop constraint if exists rol_poi_usuario_rol_check;
alter table poi_prueba.rol_poi_usuario add constraint rol_poi_usuario_rol_check
  check (rol in ('ADMIN','ADMIN2','UNIDAD','SEC_UPO','SEC_UP','ASIS_UPO','ASIS_UP','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP'));
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='poi_prueba.rol_poi_usuario'::regclass and contype='c'
     and pg_get_constraintdef(oid) ilike '%cardinality%' loop
    execute format('alter table poi_prueba.rol_poi_usuario drop constraint %I', c);
  end loop;
end $$;
alter table poi_prueba.rol_poi_usuario add constraint rol_poi_usuario_check
  check (case when rol in ('UNIDAD','JEFE_UO') then cardinality(centros)=1
              when rol in ('SEC_UPO','SEC_UP','ASIS_UPO','ASIS_UP') then cardinality(centros)>0
              else cardinality(centros)=0 end);

create or replace function poi_prueba.roles_principal(identidad text) returns boolean language sql stable
set search_path = pg_catalog as $$
  select exists(select 1 from poi_prueba.rol_poi_usuario a join poi_prueba.usuario u using(usuario)
                 where a.usuario=identidad and a.rol='ADMIN' and u.activo)
$$;
revoke all on function poi_prueba.roles_principal(text) from public;
do $$ declare m text; begin
  for m in select rolname from pg_roles where rolname in ('anon','authenticated','service_role') loop
    execute format('revoke all on function poi_prueba.roles_principal(text) from %I', m);
  end loop;
end $$;

create or replace function poi_prueba.roles_perfil(identidad text) returns jsonb language sql stable
set search_path = pg_catalog as $$
  select jsonb_build_object('rol_poi',q.rol,'centros_poi',poi_prueba.roles_centros(q.rol,q.centros))
    from (select case when a.rol='ADMIN2' then 'ADMIN' else coalesce(a.rol,case when u.rol='AREA' then 'UNIDAD' end) end rol,
                 coalesce(a.centros,array[u.centro_costo]) centros
            from poi_prueba.usuario u left join poi_prueba.rol_poi_usuario a using(usuario)
           where u.usuario=identidad and u.activo) q
$$;

do $inst$
declare x record; f oid; d text;
begin
  for x in select * from (values
    ('roles_centro', $p$rol_poi not in ('ADMIN','UNIDAD',$p$, $p$rol_poi not in ('ASIS_UPO','ASIS_UP','ADMIN','UNIDAD',$p$),
    ('roles_accion', $p$when rol_poi in ('UNIDAD','SEC_UPO',$p$, $p$when rol_poi in ('ASIS_UPO','ASIS_UP','UNIDAD','SEC_UPO',$p$),
    ('roles_guardar', $p$rol_poi not in ('ADMIN','UNIDAD',$p$, $p$rol_poi not in ('ASIS_UPO','ASIS_UP','ADMIN2','ADMIN','UNIDAD',$p$),
    ('roles_guardar', $p$(rol_poi in ('SEC_UPO','SEC_UP') and$p$, $p$(rol_poi in ('ASIS_UPO','ASIS_UP','SEC_UPO','SEC_UP') and$p$),
    ('roles_guardar', $p$(rol_poi in ('ADMIN','JEFE_OPP',$p$, $p$(rol_poi in ('ADMIN2','ADMIN','JEFE_OPP',$p$),
    ('roles_guardar', $p$if cuenta=actor and (rol_poi<>'ADMIN' or$p$, $p$if cuenta=actor and (rol_poi is distinct from (select x.rol from poi_prueba.rol_poi_usuario x where x.usuario=actor) or$p$),
    ('roles_guardar', $p$  if anterior_rol='ADMIN' and (rol_poi<>'ADMIN'$p$, $p$  if cuenta<>actor and not poi_prueba.roles_principal(actor) and (coalesce(anterior_rol,'') in ('ADMIN','ADMIN2') or rol_poi in ('ADMIN','ADMIN2')) then perform poi_prueba.falla('Solo el administrador principal nombra o cambia administradores.'); end if;
  if anterior_rol='ADMIN' and (rol_poi<>'ADMIN'$p$),
    ('bandeja_procesos', $p$rol not in ('SEC_UP','SEC_UPO','JEFE_UO',$p$, $p$rol not in ('ASIS_UPO','ASIS_UP','SEC_UP','SEC_UPO','JEFE_UO',$p$),
    ('bandeja_procesos', $p$(rol not in ('SEC_UPO','SEC_UP') or$p$, $p$(rol not in ('ASIS_UPO','ASIS_UP','SEC_UPO','SEC_UP') or$p$),
    ('sm2_atencion_prueba', $p$rol not in ('UNIDAD','SEC_UPO',$p$, $p$rol not in ('ASIS_UPO','UNIDAD','SEC_UPO',$p$),
    ('sm2_lote_api', $p$rol not in ('UNIDAD','SEC_UPO',$p$, $p$rol not in ('ASIS_UPO','UNIDAD','SEC_UPO',$p$),
    ('sm2_prueba_api', $p$rol not in ('UNIDAD','SEC_UPO',$p$, $p$rol not in ('ASIS_UPO','UNIDAD','SEC_UPO',$p$),
    ('crear_usuario', $p$rol NOT IN ('JEFE_OPP',$p$, $p$rol NOT IN ('ADMIN2','ASIS_UPO','ASIS_UP','JEFE_OPP',$p$),
    ('crear_usuario', $p$Este formulario solo admite los cinco roles de jefatura y sectorista.$p$, $p$Elige un rol de la lista.$p$),
    ('crear_usuario', $p$  IF jsonb_typeof(p->'clave') IS DISTINCT$p$, $p$  IF rol='ADMIN2' AND NOT poi_prueba.roles_principal(actor) THEN PERFORM poi_prueba.falla('Solo el administrador principal nombra o cambia administradores.'); END IF;
  IF jsonb_typeof(p->'clave') IS DISTINCT$p$),
    ('crear_usuario', $p$(rol IN ('JEFE_OPP',$p$, $p$(rol IN ('ADMIN2','JEFE_OPP',$p$),
    ('crear_usuario', $p$(rol IN ('SEC_UPO','SEC_UP') AND$p$, $p$(rol IN ('ASIS_UPO','ASIS_UP','SEC_UPO','SEC_UP') AND$p$),
    ('acceso_revisar', $p$r not in ('UNIDAD', 'JEFE_UO',$p$, $p$r not in ('ADMIN2', 'ASIS_UPO', 'ASIS_UP', 'UNIDAD', 'JEFE_UO',$p$),
    ('acceso_revisar', $p$elsif r in ('SEC_UPO', 'SEC_UP') then$p$, $p$elsif r in ('ASIS_UPO', 'ASIS_UP', 'SEC_UPO', 'SEC_UP') then$p$),
    ('acceso_revisar', $p$  if r in ('UNIDAD', 'JEFE_UO') then cs := array[c];$p$, $p$  if r = 'ADMIN2' and not poi_prueba.roles_principal(actor) then perform poi_prueba.falla('Solo el administrador principal nombra o cambia administradores.'); end if;
  if r in ('UNIDAD', 'JEFE_UO') then cs := array[c];$p$),
    ('acceso_revisar', $p$return jsonb_build_object('ok', true, 'solicitudes',$p$, $p$return jsonb_build_object('ok', true, 'principal', poi_prueba.roles_principal(actor), 'solicitudes',$p$),
    ('acceso_solicitar', $p$fun in ('SEC_UP', 'JEFE_UP')$p$, $p$fun in ('ASIS_UP', 'SEC_UP', 'JEFE_UP')$p$),
    ('acceso_solicitar', $p$fun in ('SEC_UPO', 'JEFE_UPO')$p$, $p$fun in ('ASIS_UPO', 'SEC_UPO', 'JEFE_UPO')$p$)
  ) v(fn, antes, despues) loop
    select p.oid into f from pg_proc p where p.pronamespace='poi_prueba'::regnamespace and p.proname=x.fn;
    if f is null then raise notice 'No existe %, se omite', x.fn; continue; end if;
    d := pg_get_functiondef(f);
    if strpos(d, x.despues) > 0 then continue; end if;
    if (length(d) - length(replace(d, x.antes, ''))) / length(x.antes) <> 1 then
      raise exception 'Revisar % : no se ubicó una sola vez "%"', x.fn, x.antes;
    end if;
    execute replace(d, x.antes, x.despues);
  end loop;
end $inst$;
commit;
