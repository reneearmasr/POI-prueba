-- poi_prueba.hist_evento(text,text,text,integer,text)
CREATE OR REPLACE FUNCTION poi_prueba.hist_evento(usr text, acc text, cc text, per integer, des text)
 RETURNS void
 LANGUAGE sql
AS $function$
  insert into poi_prueba.historial (usuario, accion, centro_costo, periodo, seccion, descripcion, operacion)
  values (usr, acc, nullif(cc, ''), per, 'Sistema', des, 'Evento');
$function$;
