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
     rol NOT IN ('ADMIN2','ASIS_UPO','ASIS_UP','JEFE_OPP','JEFE_UPO','JEFE_UP','SEC_UPO','SEC_UP') THEN
    PERFORM poi_prueba.falla('Elige un rol de la lista.');
  END IF;
  IF rol='ADMIN2' AND NOT poi_prueba.roles_principal(actor) THEN PERFORM poi_prueba.falla('Solo el administrador principal nombra o cambia administradores.'); END IF;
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
  IF (rol IN ('ADMIN2','JEFE_OPP','JEFE_UPO','JEFE_UP') AND cardinality(centros) <> 0) OR
     (rol IN ('ASIS_UPO','ASIS_UP','SEC_UPO','SEC_UP') AND cardinality(centros) = 0) OR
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
