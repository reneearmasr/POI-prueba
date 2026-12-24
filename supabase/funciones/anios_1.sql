-- poi_prueba.anios(jsonb,text)
CREATE OR REPLACE FUNCTION poi_prueba.anios(y jsonb, etiqueta text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare o jsonb := '{}'; a text; arr jsonb; vals numeric[]; v numeric; i int;
begin
  foreach a in array array['2027', '2028', '2029'] loop
    arr := case when y is not null and jsonb_typeof(y) = 'object' then y -> a else null end;
    if arr is null or jsonb_typeof(arr) <> 'array' then
      vals := poi_prueba.ceros();
    else
      if jsonb_array_length(arr) <> 12 then perform poi_prueba.falla(etiqueta || ': cada año debe traer 12 meses.'); end if;
      vals := '{}';
      for i in 0..11 loop
        v := poi_prueba.n(arr -> i);
        if v is null or v < 0 then perform poi_prueba.falla(etiqueta || ': los valores deben ser números positivos.'); end if;
        vals := vals || round(v, 2);
      end loop;
    end if;
    o := o || jsonb_build_object(a, to_jsonb(vals));
  end loop;
  return o;
end $function$;
