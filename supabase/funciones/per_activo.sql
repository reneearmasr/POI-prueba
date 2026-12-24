-- poi_prueba.per_activo()
CREATE OR REPLACE FUNCTION poi_prueba.per_activo()
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$ select coalesce((select max(anio_ini) from poi_prueba.periodo where estado = 'ACTIVO'), (select max(anio_ini) from poi_prueba.periodo)) $function$;
