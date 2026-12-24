-- poi_prueba.falla(text,text)
CREATE OR REPLACE FUNCTION poi_prueba.falla(msg text, det text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
begin
  if det is null then raise exception using errcode = 'PT400', message = msg;
  else raise exception using errcode = 'PT400', message = msg, detail = det; end if;
end $function$;
