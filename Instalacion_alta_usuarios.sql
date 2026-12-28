BEGIN;
-- Aplicar exclusivamente en POI-prueba. Requiere roles, SM1, claves y contribuciones (PR #10).
-- No modifica ni crea cuentas al instalar.
DO $pre$
BEGIN
  IF to_regprocedure('poi_prueba.contribucion_api(jsonb,text,text,integer,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Aplica primero Instalacion_permisos_contribucion.sql.';
  END IF;
END $pre$;

-- poi_prueba.crear_usuario(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.crear_usuario(s jsonb, p jsonb)
RETURNS jsonb LANGUAGE plpgsql
SET search_path TO pg_catalog
AS $alta$
DECLARE
  actor text := s->>'u';
  cuenta text := lower(btrim(coalesce(p->>'usuario','')));
  nombre text := btrim(coalesce(p->>'nombre',''));
  rol text := p->>'rol';
  clave text := p->>'clave';
  centros text[];
  hash_cuenta text;
BEGIN
  -- Misma exclusión mutua que roles_guardar y restablecer_clave.
  PERFORM 1 FROM poi_prueba.rol_poi_config WHERE unica FOR UPDATE;
  IF NOT poi_prueba.roles_habilitados() OR (poi_prueba.roles_perfil(actor)->>'rol_poi') IS DISTINCT FROM 'ADMIN' THEN
    PERFORM poi_prueba.falla('Solo ADMIN puede crear usuarios.');
  END IF;
  IF jsonb_typeof(p->'usuario') IS DISTINCT FROM 'string' OR
     cuenta !~ '^[a-z0-9][a-z0-9._-]{2,63}$' THEN
    PERFORM poi_prueba.falla('Indica un usuario nominal válido de 3 a 64 caracteres.');
  END IF;
  IF jsonb_typeof(p->'nombre') IS DISTINCT FROM 'string' OR nombre ~ '[[:cntrl:]]' OR
     length(nombre) NOT BETWEEN 1 AND 120 THEN
    PERFORM poi_prueba.falla('Indica el nombre de la persona (hasta 120 caracteres).');
  END IF;
  IF jsonb_typeof(p->'rol') IS DISTINCT FROM 'string' OR
     rol NOT IN ('JEFE_OPP','JEFE_UPO','JEFE_UP','SEC_UPO','SEC_UP') THEN
    PERFORM poi_prueba.falla('Este formulario solo admite los cinco roles de jefatura y sectorista.');
  END IF;
  IF jsonb_typeof(p->'clave') IS DISTINCT FROM 'string' OR
     length(clave) NOT BETWEEN 16 AND 128 OR clave !~ '[^[:space:]]' THEN
    PERFORM poi_prueba.falla('La contraseña debe tener entre 16 y 128 caracteres.');
  END IF;
  IF jsonb_typeof(p->'centros') IS DISTINCT FROM 'array' THEN
    PERFORM poi_prueba.falla('Indica la lista de centros de costo.');
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p->'centros') v WHERE jsonb_typeof(v) <> 'string') THEN
    PERFORM poi_prueba.falla('Indica códigos de centros válidos.');
  END IF;
  SELECT coalesce(array_agg(DISTINCT btrim(v) ORDER BY btrim(v)), '{}'::text[]) INTO centros
    FROM jsonb_array_elements_text(p->'centros') v;
  IF (rol IN ('JEFE_OPP','JEFE_UPO','JEFE_UP') AND cardinality(centros) <> 0) OR
     (rol IN ('SEC_UPO','SEC_UP') AND cardinality(centros) = 0) OR
     EXISTS (SELECT 1 FROM unnest(centros) c WHERE NOT EXISTS (
       SELECT 1 FROM poi_prueba.rol_poi_centro r WHERE r.codigo=c)) THEN
    PERFORM poi_prueba.falla('La asignación de centros no corresponde al rol o al catálogo.');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM poi_prueba.rol_poi_centro) THEN
    PERFORM poi_prueba.falla('El catálogo de centros está vacío. No se creó la cuenta.');
  END IF;
  IF EXISTS (SELECT 1 FROM poi_prueba.usuario u WHERE lower(u.usuario)=cuenta) THEN
    PERFORM poi_prueba.falla('Ya existe una cuenta con ese usuario.');
  END IF;
  hash_cuenta := poi_prueba.hash(cuenta,clave);
  IF nullif(hash_cuenta,'') IS NULL THEN
    PERFORM poi_prueba.falla('No se pudo generar la credencial. No se creó la cuenta.');
  END IF;
  -- AREA sin ámbito legado evita asignar facultades fuera de la política nominal.
  INSERT INTO poi_prueba.usuario (usuario,nombre,centro_costo,organo,rol,hash,activo)
    VALUES (cuenta,nombre,'','','AREA',hash_cuenta,true)
    ON CONFLICT (usuario) DO NOTHING;
  IF NOT FOUND THEN PERFORM poi_prueba.falla('Ya existe una cuenta con ese usuario.'); END IF;
  INSERT INTO poi_prueba.rol_poi_usuario (usuario,rol,centros) VALUES (cuenta,rol,centros);
  INSERT INTO poi_prueba.rol_poi_auditoria (actor,usuario,nuevo)
    VALUES (actor,cuenta,jsonb_build_object('evento','crear_usuario','rol',rol,'centros',centros,'activo',true));
  RETURN jsonb_build_object('ok',true,'usuario',cuenta);
END $alta$;

REVOKE ALL ON FUNCTION poi_prueba.crear_usuario(jsonb,jsonb) FROM PUBLIC;
DO $permisos$
DECLARE r text;
BEGIN
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION poi_prueba.crear_usuario(jsonb,jsonb) FROM %I',r);
  END LOOP;
END $permisos$;

-- poi_prueba.api(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.api(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'poi_prueba', 'extensions', 'public'
AS $function$
declare accion text := coalesce(p ->> 'accion', ''); s jsonb; cc text; det text; r jsonb; per int; nue int; est text; perfil jsonb; rol_poi text; v2 boolean := poi_prueba.roles_habilitados();
begin
  if accion = 'ping' then insert into poi_prueba.latido(aos) select count(*) from poi_prueba.ao; return jsonb_build_object('ok', true, 'hora', now(), 'aos', (select count(*) from poi_prueba.ao)); end if;
  if accion = 'login' then
    if not v2 and exists (select 1 from poi_prueba.rol_poi_auditoria a
      where a.usuario=lower(btrim(coalesce(p->>'usuario',''))) and a.nuevo->>'evento'='crear_usuario') then
      return jsonb_build_object('ok', false, 'error', 'Usuario o contraseña incorrectos.');
    end if;
    return poi_prueba.login(p);
  end if;
  if accion = 'claveUnica' then
    if v2 then perform poi_prueba.falla('Usa una cuenta nominal.'); end if;
    if not exists (select 1 from poi_prueba.usuario where usuario = 'prueba.admin' and hash = poi_prueba.hash(usuario, coalesce(p ->> 'maestra', ''))) then return jsonb_build_object('ok', false, 'error', 'No autorizado.'); end if;
    if length(coalesce(p ->> 'clave', '')) < 10 then return jsonb_build_object('ok', false, 'error', 'La clave debe tener al menos 10 caracteres.'); end if;
    insert into poi_prueba.config(clave, valor) values ('clave_unica', poi_prueba.hash('clave-unica', p ->> 'clave')) on conflict (clave) do update set valor = excluded.valor;
    return jsonb_build_object('ok', true);
  end if;
  s := poi_prueba.sesion(p ->> 'token');
  if not v2 and accion in ('usuarios','guardarRol','restablecerClave','crearUsuario') then
    perform poi_prueba.falla('Gestión reservada a ADMIN nominal.');
  end if;
  if not v2 and exists (select 1 from poi_prueba.rol_poi_auditoria a
     where a.usuario=s->>'u' and a.nuevo->>'evento'='crear_usuario') then
    raise exception using errcode='PT401', message='Sesión no disponible. Vuelve a ingresar.';
  end if;
  if accion in ('cambiarClave', 'nuevoPeriodo') then return jsonb_build_object('ok', false, 'error', 'No disponible en la copia de prueba.'); end if;
  if v2 then
    if s->>'iat_poi' is null or exists (
      select 1 from poi_prueba.rol_poi_usuario a
       where a.usuario=s->>'u' and extract(epoch from a.revision) > (s->>'iat_poi')::numeric
    ) or exists (
      select 1 from poi_prueba.rol_poi_auditoria a where a.usuario=s->>'u'
        and a.nuevo->>'evento'='restablecer_clave' and extract(epoch from a.fecha) >= (s->>'iat_poi')::numeric
    ) then raise exception using errcode='PT401', message='La sesión cambió. Vuelve a ingresar.'; end if;
    perfil := poi_prueba.roles_perfil(s->>'u');
    rol_poi := perfil->>'rol_poi';
    if accion not in ('sm1Datos','sm1Guardar','sm1Descargar','contribucionDatos','contribucionGuardar') and not poi_prueba.roles_accion(rol_poi, accion, p->>'op') then
      perform poi_prueba.falla('Tu rol no permite esta operación.');
    end if;
    cc := poi_prueba.roles_centro(perfil, p->>'cc');
    -- Las funciones antiguas reciben un perfil interno; nunca se confía en un rol del cliente.
    s := s || jsonb_build_object('r',case when rol_poi='ADMIN' then 'OPP' else 'AREA' end,'cc',cc);
    if accion='usuarios' then return poi_prueba.roles_listar(); end if;
    if accion='guardarRol' then return poi_prueba.roles_guardar(s->>'u',p); end if;
    if accion='crearUsuario' then return poi_prueba.crear_usuario(s,p); end if;
    if accion='nmpAnexos' and rol_poi<>'ADMIN' and
       (not exists (select 1 from poi_prueba.nmp n where n.numero=p->>'numero' and n.centro_costo=cc)
        or exists (select 1 from poi_prueba.nmp n where n.numero=p->>'numero' and n.centro_costo is distinct from cc)) then
      perform poi_prueba.falla('La solicitud no pertenece al ámbito seleccionado.');
    end if;
  else
    cc := s ->> 'cc';
    if s ->> 'r' = 'OPP' then cc := poi_prueba.t(p ->> 'cc'); end if;
  end if;
  per := case when coalesce(p ->> 'periodo', '') ~ '^\d{4}$' then (p ->> 'periodo')::int else null end;
  if accion in ('sm1Datos','sm1Guardar','sm1Descargar') then
    if not v2 then perform poi_prueba.falla('Seguimiento físico no habilitado en la base.'); end if;
    return poi_prueba.sm1_api(s,rol_poi,cc,per,p);
  end if;
  if accion in ('contribucionDatos','contribucionGuardar') then
    if not v2 then perform poi_prueba.falla('Contribuciones requieren una cuenta nominal con rol activo.'); end if;
    return poi_prueba.contribucion_api(s,rol_poi,cc,per,p);
  end if;
  perform set_config('poi_prueba.usuario', coalesce(s ->> 'u', ''), true), set_config('poi_prueba.accion', accion, true);
  if accion in ('guardarAO', 'guardarAOI', 'enviarNMP', 'enviarCert', 'enviarAlta') and coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if accion = 'guardarAO' and s ->> 'r' <> 'OPP' then
    est := poi_prueba.registro_estado((select a.periodo from poi_prueba.ao a where a.id_ao = poi_prueba.t(p ->> 'id_ao')), cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then
      perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar. Si necesitas corregir algo, pide a OPP que lo habilite.');
    end if;
  end if;
  case accion
    when 'datos' then
      r := poi_prueba.datos(s, cc, per);
      if s ->> 'r' = 'OPP' and coalesce(cc, '') = '' then r := r || jsonb_build_object('versiones', poi_prueba.versiones((r -> 'periodo' ->> 'anio_ini')::int)); end if;
      r := poi_prueba.altas_ext(poi_prueba.cert_ext(poi_prueba.datos_ext(r, cc, per), s, cc, per), s, cc, per);
      if v2 then
        if rol_poi<>'ADMIN' then r := r - 'cert_visto'; end if;
        r := r || jsonb_build_object('sesion',(r->'sesion') || jsonb_build_object('rol',rol_poi),
            'centros',perfil->'centros_poi','roles_v2',true,'sm1_disponible',true,'contribucion_disponible',true,'restablecer_disponible',rol_poi='ADMIN',
            'crear_usuario_disponible',rol_poi='ADMIN');
      end if;
      -- Solo etiquetas de vínculo en la matriz PA2, sin los datos del Plan.
      if v2 then
        r := r || jsonb_build_object('vinculos_accion',coalesce((
          select jsonb_agg(jsonb_build_object('id_ao',v->>'id_ao','codigo',v->>'codigo','pg',true,
            'pei',lower(coalesce(v->>'pei','')) in ('sí','si','true','1','x')))
          from jsonb_array_elements(coalesce(r->'plan','[]'::jsonb)) v
          where v->>'estado'='OK' and coalesce(v->>'id_ao','')<>'' and coalesce(v->>'codigo','')<>''
        ),'[]'::jsonb));
      end if;
      -- El permiso del módulo incluye el acceso a su conjunto de datos y su descarga.
      if not v2 or coalesce(rol_poi,'') not in ('JEFE_OPP','JEFE_UPO') then r := r - 'plan'; end if;
      return r || jsonb_build_object('leido', now(), 'accesos_poi',
        jsonb_build_object('plan_gestion',v2 and coalesce(rol_poi,'') in ('JEFE_OPP','JEFE_UPO')));
    when 'guardarAO'        then return poi_prueba.guardar_ao(s, cc, p);
    when 'guardarAOI'       then return poi_prueba.guardar_aoi(s, cc, p);
    when 'crearMeta'        then return poi_prueba.crear_meta(s, cc, p);
    when 'enviarNMP'        then return poi_prueba.enviar_nmp(s, cc, p);
    when 'resolverNMP'      then return poi_prueba.resolver_nmp(s, p);
    when 'nmpAnexos'        then return poi_prueba.nmp_anexos(s, p);
    when 'cargarAPM'        then return poi_prueba.cargar_apm(s, per, p);
    when 'cambiarClave'     then
      r := poi_prueba.cambiar_clave(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then perform poi_prueba.hist_evento(s ->> 'u', accion, null, null, 'Cambió su contraseña'); end if;
      return r;
    when 'restablecerClave' then
      if not v2 or rol_poi is distinct from 'ADMIN' then perform poi_prueba.falla('Solo ADMIN puede restablecer contraseñas.'); end if;
      return poi_prueba.restablecer_clave(s,p);
    when 'exportar'         then return poi_prueba.exportar(s, per);
    when 'usuarios'         then return poi_prueba.usuarios(s);
    when 'progDetalle'      then return poi_prueba.prog_detalle(s, per);
    when 'enviarCert'       then return poi_prueba.enviar_cert(s, cc, p);
    when 'resolverCert'     then return poi_prueba.resolver_cert(s, p);
    when 'enviarAlta'       then return poi_prueba.enviar_alta(s, cc, p);
    when 'resolverAlta'     then return poi_prueba.resolver_alta(s, p);
    when 'cerrarVersion'    then
      r := poi_prueba.cerrar_version(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then
        perform poi_prueba.hist_evento(s ->> 'u', accion, null, coalesce(per, poi_prueba.per_activo()),
          'Cerró la versión "' || poi_prueba.t(p ->> 'nombre', 120) || '" (' || coalesce(nullif(poi_prueba.t(p ->> 'etapa', 60), ''), 'Proyecto de ley') || ')');
      end if;
      return r;
    when 'nuevoPeriodo'     then
      r := poi_prueba.nuevo_periodo(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then
        nue := (p ->> 'anio_ini')::int;
        update poi_prueba.ao n set prioridad = o.prioridad
          from poi_prueba.ao o where n.periodo = nue and o.periodo = nue - 1 and o.prioridad is not null
           and substr(n.id_ao, 5) = substr(o.id_ao, 5) and n.centro_costo = o.centro_costo;
        update poi_prueba.pm3_recurso n set item_codigo = o.item_codigo
          from poi_prueba.pm3_recurso o where n.periodo = nue and o.periodo = nue - 1 and o.item_codigo is not null
           and substr(n.id_rec, 5) = substr(o.id_rec, 5);
        perform poi_prueba.hist_evento(s ->> 'u', accion, null, nue,
          'Abrió el periodo ' || nue || '–' || (nue + 2) || ' (copió actividades y programación; cerró el periodo anterior)');
      end if;
      return r;
    when 'historial'        then
      if s ->> 'r' <> 'OPP' and coalesce(cc, '') = '' then perform poi_prueba.falla('Tu usuario no tiene centro de costo.'); end if;
      return poi_prueba.historial(s, cc, per, p);
    when 'seguimiento'      then return poi_prueba.seguimiento(s, cc, per, p);
    when 'segRecursos'      then return poi_prueba.seg_recursos(s, cc, per, p);
    when 'cargarSiaf'       then return poi_prueba.cargar_siaf(s, p);
    when 'cmn'              then return poi_prueba.cmn_vista(s, cc, per);
    when 'cargarCMN'        then return poi_prueba.cargar_cmn(s, per, p);
    when 'cmnPOI'           then return poi_prueba.cmn_poi(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'anexoB4'          then return poi_prueba.anexo_b4(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'contenidoMinimo'  then return poi_prueba.contenido_minimo(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'registro'         then return poi_prueba.registro_accion(s, cc, per, p);
    else perform poi_prueba.falla('Acción no reconocida.');
  end case;
  return null;
exception
  when sqlstate 'PT401' then
    return jsonb_build_object('ok', false, 'error', sqlerrm, 'relogin', true);
  when sqlstate 'PT400' then
    get stacked diagnostics det = pg_exception_detail;
    return jsonb_build_object('ok', false, 'error', sqlerrm)
        || case when coalesce(det, '') <> '' then jsonb_build_object('detalle', det::jsonb) else '{}'::jsonb end;
end $function$;

COMMIT;
