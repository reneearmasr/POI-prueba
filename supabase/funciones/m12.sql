-- poi_prueba.m12(jsonb,text)
CREATE OR REPLACE FUNCTION poi_prueba.m12(j jsonb, etq text)
 RETURNS numeric[]
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare a numeric[] := '{}'; v numeric; x jsonb;
begin
  if j is null or jsonb_typeof(j) <> 'array' or jsonb_array_length(j) <> 12 then perform poi_prueba.falla(etq || ': se esperan los 12 meses.'); end if;
  for x in select value from jsonb_array_elements(j) loop
    v := poi_prueba.n(x);
    if v is null or v < 0 then perform poi_prueba.falla(etq || ': hay un valor no válido.'); end if;
    a := a || round(v, 2);
  end loop;
  return a;
end $function$;
