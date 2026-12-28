BEGIN;
-- Aplicar solo en poi_prueba luego de roles, SM1 y restablecimiento de claves.
-- Requires the role-based API and current PA2. Apply in the transaction of the API migration.
CREATE TABLE IF NOT EXISTS poi_prueba.contribucion_pei_vinculo (
  periodo integer NOT NULL, id_tarea text NOT NULL,
  codigo_pei text NOT NULL, orden_indicador integer NOT NULL,
  responsable text NULL,
  PRIMARY KEY (periodo,id_tarea,codigo_pei,orden_indicador)
);
COMMENT ON TABLE poi_prueba.contribucion_pei_vinculo IS
  'Padrón autorizado UPO: vincular las acciones PA2 a fichas PEI por código y orden. No se infiere a partir de la AEI.';
CREATE TABLE IF NOT EXISTS poi_prueba.contribucion_pg_responsable (
  periodo integer NOT NULL, numero text NOT NULL, usuario text NOT NULL,
  PRIMARY KEY (periodo,numero)
);
COMMENT ON TABLE poi_prueba.contribucion_pg_responsable IS
  'Responsable nominal autorizado por intervención del Plan de Gestión.';
CREATE TABLE IF NOT EXISTS poi_prueba.contribucion_campo (
  periodo integer NOT NULL, id_tarea text NOT NULL, grupo text NOT NULL CHECK(grupo IN ('PG','PEI')),
  referencia text NOT NULL, campo text NOT NULL, revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  valor text NOT NULL CHECK(length(btrim(valor)) BETWEEN 1 AND 2000),
  formulador text NOT NULL, conformidad_por text, validado_por text,
  actualizado timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (periodo,id_tarea,grupo,referencia,campo)
);
CREATE TABLE IF NOT EXISTS poi_prueba.contribucion_evento (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  periodo integer NOT NULL, id_tarea text NOT NULL, grupo text NOT NULL,
  referencia text NOT NULL, campo text NOT NULL, revision integer NOT NULL,
  operacion text NOT NULL CHECK(operacion IN ('formular','conformar','validar')),
  actor text NOT NULL, fecha timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE OR REPLACE FUNCTION poi_prueba.contribucion_api(s jsonb, rol text, ambito text, per int, p jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
DECLARE
  actor text := s->>'u'; a_id text := p->>'ao'; cod text := p->>'codigo'; id_accion text;
  es_activo boolean; salida jsonb; d record; f poi_prueba.contribucion_campo%ROWTYPE;
  op text:=p->>'op'; valor_nuevo text:=btrim(coalesce(p->>'valor','')); rev int; hay boolean;
BEGIN
  -- Serialize with role updates and recheck scope from server-owned data.
  PERFORM 1 FROM poi_prueba.rol_poi_config WHERE unica FOR SHARE;
  IF NOT poi_prueba.roles_habilitados() OR
     NOT EXISTS(SELECT 1 FROM poi_prueba.usuario u WHERE u.usuario=actor AND u.activo)
     OR rol IS DISTINCT FROM (poi_prueba.roles_perfil(actor)->>'rol_poi')
     OR nullif(ambito,'') IS NULL OR
     poi_prueba.roles_centro(poi_prueba.roles_perfil(actor),ambito) IS DISTINCT FROM ambito
     OR per IS NULL OR a_id IS NULL OR length(a_id)>120 OR cod IS NULL OR length(cod)>80
     OR cod !~ '^[0-9]+(\.[0-9]+)+$' THEN
    PERFORM poi_prueba.falla('Selecciona una acción vigente en tu ámbito autorizado.');
  END IF;
  SELECT q.estado='ACTIVO' INTO es_activo FROM poi_prueba.periodo q WHERE q.anio_ini=per FOR SHARE;
  IF NOT FOUND THEN PERFORM poi_prueba.falla('Periodo no disponible.'); END IF;
  SELECT min(t.id_tarea) INTO id_accion
  FROM poi_prueba.pm2_tarea t
  JOIN poi_prueba.ao a ON a.id_ao=t.id_ao AND a.periodo=t.periodo AND a.centro_costo=t.centro_costo
  WHERE a.periodo=per AND t.codigo=cod AND t.id_ao=a_id AND a.centro_costo=ambito AND t.estado='ACTIVA'
  HAVING count(*)=1;
  IF id_accion IS NULL THEN PERFORM poi_prueba.falla('No existe un vínculo PA2 único para esta acción.'); END IF;

  WITH objetivos AS (
    SELECT DISTINCT 'PG'::text grupo, v.numero::text referencia, v.numero::text nombre,
      r.usuario::text responsable
      FROM poi_prueba.plan_gestion_vinculo v
      JOIN poi_prueba.plan_gestion g ON g.periodo=v.periodo AND g.numero=v.numero
      LEFT JOIN poi_prueba.contribucion_pg_responsable r ON r.periodo=v.periodo AND r.numero=v.numero
      WHERE v.periodo=per AND v.id_ao=a_id AND v.codigo=cod
    UNION ALL
    SELECT DISTINCT 'PEI', l.codigo_pei || ':' || l.orden_indicador::text, i.nombre::text, l.responsable
      FROM poi_prueba.contribucion_pei_vinculo l
      JOIN poi_prueba.pei_indicador i ON i.codigo=l.codigo_pei AND i.orden=l.orden_indicador
      WHERE l.periodo=per AND l.id_tarea=id_accion
  ), definiciones(grupo,campo,etiqueta,formula,valida,coformula,orden) AS (VALUES
    ('PG','tipo','Tipo de contribución PG','SEC_UPO','JEFE_UPO',false,1),
    ('PG','mecanismo','Mecanismo de contribución PG','UNIDAD','SEC_UPO',false,2),
    ('PG','producto','Producto o resultado esperado PG','UNIDAD','SEC_UPO',false,3),
    ('PG','componente','Componente de la intervención PG','UNIDAD','SEC_UPO',true,4),
    ('PG','medio','Medio de verificación PG','UNIDAD','SEC_UPO',false,5),
    ('PEI','tipo','Tipo de contribución PEI','SEC_UPO','JEFE_UPO',false,1),
    ('PEI','mecanismo','Mecanismo de contribución PEI','UNIDAD','SEC_UPO',false,2),
    ('PEI','producto','Producto o resultado esperado PEI','UNIDAD','SEC_UPO',false,3),
    ('PEI','variable','Variable del indicador PEI','SEC_UPO','JEFE_UPO',true,4),
    ('PEI','medio','Medio de verificación PEI','UNIDAD','SEC_UPO',false,5)
  ), estado AS (
    SELECT o.grupo,o.referencia,o.nombre,x.campo,x.etiqueta,x.orden,
           coalesce(c.valor,'') valor,coalesce(c.revision,0) revision,
           CASE WHEN c.validado_por IS NOT NULL THEN 'Validado'
                WHEN c.formulador IS NULL THEN 'Sin registro'
                WHEN x.coformula AND c.conformidad_por IS NULL THEN 'Pendiente de conformidad'
                ELSE 'Por validar' END estado,
           es_activo IS TRUE AND rol=x.formula puede_formular,
           es_activo IS TRUE AND rol IN ('UNIDAD','SEC_UPO','SEC_UP') AND x.coformula AND o.responsable=actor AND c.formulador IS DISTINCT FROM actor
             AND c.formulador IS NOT NULL AND c.conformidad_por IS NULL AND c.validado_por IS NULL puede_conformar,
           es_activo IS TRUE AND rol=x.valida AND c.formulador IS NOT NULL AND c.formulador IS DISTINCT FROM actor
             AND c.validado_por IS NULL AND (NOT x.coformula OR (o.responsable IS NOT NULL AND c.conformidad_por=o.responsable)) puede_validar,
           x.coformula AND o.responsable IS NULL responsable_pendiente
      FROM objetivos o JOIN definiciones x USING (grupo)
      LEFT JOIN poi_prueba.contribucion_campo c ON c.periodo=per AND c.id_tarea=id_accion AND c.grupo=o.grupo
           AND c.referencia=o.referencia AND c.campo=x.campo
  )
  SELECT coalesce(jsonb_agg(to_jsonb(e)-'orden' ORDER BY e.grupo,e.referencia,e.orden),'[]') INTO salida FROM estado e;
  IF p->>'accion'='contribucionDatos' THEN
    RETURN jsonb_build_object('ok',true,'campos',salida);
  END IF;
  IF p->>'accion' IS DISTINCT FROM 'contribucionGuardar' OR es_activo IS NOT TRUE OR
     coalesce(p->>'revision','') !~ '^[0-9]{1,9}$' THEN
    PERFORM poi_prueba.falla('No se puede actualizar la contribución.');
  END IF;
  rev := (p->>'revision')::int;
  SELECT * INTO d FROM jsonb_to_recordset(salida) AS e(
    grupo text, referencia text, campo text, puede_formular boolean, puede_conformar boolean, puede_validar boolean, revision integer
  ) WHERE e.grupo=p->>'grupo' AND e.referencia=p->>'referencia' AND e.campo=p->>'campo';
  IF NOT FOUND OR NOT (
    CASE op WHEN 'formular' THEN d.puede_formular IS TRUE
            WHEN 'conformar' THEN d.puede_conformar IS TRUE
            WHEN 'validar' THEN d.puede_validar IS TRUE ELSE false END
  ) THEN PERFORM poi_prueba.falla('Tu rol o la asignación nominativa no permite esta operación.'); END IF;
  SELECT * INTO f FROM poi_prueba.contribucion_campo c
    WHERE (c.periodo,c.id_tarea,c.grupo,c.referencia,c.campo)=(per,id_accion,d.grupo,d.referencia,d.campo) FOR UPDATE;
  hay:=FOUND;
  IF coalesce(f.revision,0)<>rev OR d.revision<>rev THEN
    PERFORM poi_prueba.falla('La contribución cambió. Vuelve a abrir la ficha.');
  END IF;
  IF op='formular' THEN
    IF jsonb_typeof(p->'valor') IS DISTINCT FROM 'string' OR length(valor_nuevo) NOT BETWEEN 1 AND 2000 THEN
      PERFORM poi_prueba.falla('Ingresa un valor de 1 a 2000 caracteres.');
    END IF;
    IF hay THEN
      IF f.valor=valor_nuevo THEN PERFORM poi_prueba.falla('No hay cambios en el valor.'); END IF;
      UPDATE poi_prueba.contribucion_campo c
         SET valor=valor_nuevo,formulador=actor,conformidad_por=NULL,validado_por=NULL,revision=rev+1,actualizado=clock_timestamp()
       WHERE (c.periodo,c.id_tarea,c.grupo,c.referencia,c.campo)=(per,id_accion,d.grupo,d.referencia,d.campo);
    ELSE
      INSERT INTO poi_prueba.contribucion_campo(periodo,id_tarea,grupo,referencia,campo,valor,formulador)
        VALUES(per,id_accion,d.grupo,d.referencia,d.campo,valor_nuevo,actor) ON CONFLICT DO NOTHING;
      IF NOT FOUND THEN PERFORM poi_prueba.falla('La contribución cambió. Vuelve a abrir la ficha.'); END IF;
    END IF;
  ELSE
    IF NOT hay OR jsonb_exists(p,'valor') THEN PERFORM poi_prueba.falla('La revisión no permite editar el valor formulado.'); END IF;
    UPDATE poi_prueba.contribucion_campo c
       SET conformidad_por=CASE WHEN op='conformar' THEN actor ELSE c.conformidad_por END,
           validado_por=CASE WHEN op='validar' THEN actor ELSE c.validado_por END,
           revision=rev+1,actualizado=clock_timestamp()
     WHERE (c.periodo,c.id_tarea,c.grupo,c.referencia,c.campo)=(per,id_accion,d.grupo,d.referencia,d.campo);
  END IF;
  INSERT INTO poi_prueba.contribucion_evento(periodo,id_tarea,grupo,referencia,campo,revision,operacion,actor)
     VALUES(per,id_accion,d.grupo,d.referencia,d.campo,rev+1,op,actor);
  RETURN jsonb_build_object('ok',true,'revision',rev+1);
END;
$$;
REVOKE ALL ON FUNCTION poi_prueba.contribucion_api(jsonb,text,text,integer,jsonb) FROM PUBLIC;
REVOKE ALL ON TABLE poi_prueba.contribucion_pei_vinculo, poi_prueba.contribucion_pg_responsable,
  poi_prueba.contribucion_campo, poi_prueba.contribucion_evento FROM PUBLIC;
DO $$DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('revoke all on function poi_prueba.contribucion_api(jsonb,text,text,integer,jsonb) from %I',r);
      EXECUTE format('revoke all on table poi_prueba.contribucion_pei_vinculo,poi_prueba.contribucion_pg_responsable,poi_prueba.contribucion_campo,poi_prueba.contribucion_evento from %I',r);
    END IF;
  END LOOP;
END$$;

-- poi_prueba.api(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.api(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'poi_prueba', 'extensions', 'public'
AS $function$
declare accion text := coalesce(p ->> 'accion', ''); s jsonb; cc text; det text; r jsonb; per int; nue int; est text; perfil jsonb; rol_poi text; v2 boolean := poi_prueba.roles_habilitados();
begin
  if accion = 'ping' then insert into poi_prueba.latido(aos) select count(*) from poi_prueba.ao; return jsonb_build_object('ok', true, 'hora', now(), 'aos', (select count(*) from poi_prueba.ao)); end if;
  if accion = 'login' then return poi_prueba.login(p); end if;
  if accion = 'claveUnica' then
    if v2 then perform poi_prueba.falla('Usa una cuenta nominal.'); end if;
    if not exists (select 1 from poi_prueba.usuario where usuario = 'prueba.admin' and hash = poi_prueba.hash(usuario, coalesce(p ->> 'maestra', ''))) then return jsonb_build_object('ok', false, 'error', 'No autorizado.'); end if;
    if length(coalesce(p ->> 'clave', '')) < 10 then return jsonb_build_object('ok', false, 'error', 'La clave debe tener al menos 10 caracteres.'); end if;
    insert into poi_prueba.config(clave, valor) values ('clave_unica', poi_prueba.hash('clave-unica', p ->> 'clave')) on conflict (clave) do update set valor = excluded.valor;
    return jsonb_build_object('ok', true);
  end if;
  s := poi_prueba.sesion(p ->> 'token');
  if not v2 and accion in ('usuarios','guardarRol','restablecerClave') then
    perform poi_prueba.falla('Gestión reservada a ADMIN nominal.');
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
            'centros',perfil->'centros_poi','roles_v2',true,'sm1_disponible',true,'contribucion_disponible',true,'restablecer_disponible',rol_poi='ADMIN');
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


-- El RPC controla la entrega del Plan; no se expone el ayudante de forma directa.
DO $pg$
DECLARE r text;
BEGIN
 IF to_regprocedure('poi_prueba.plan_json(integer,text)') IS NOT NULL THEN
   EXECUTE 'REVOKE ALL ON FUNCTION poi_prueba.plan_json(integer,text) FROM PUBLIC';
   FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') LOOP
     EXECUTE format('REVOKE ALL ON FUNCTION poi_prueba.plan_json(integer,text) FROM %I',r);
   END LOOP;
 END IF;
END $pg$;
COMMIT;
