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
