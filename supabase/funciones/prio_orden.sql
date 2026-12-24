-- poi_prueba.prio_orden(text)
CREATE OR REPLACE FUNCTION poi_prueba.prio_orden(p text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
AS $function$ select case p when 'MUY ALTA' then 1 when 'ALTA' then 2 when 'MEDIA' then 3 else 4 end $function$;
