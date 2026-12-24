-- poi_prueba.arr(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.arr(j jsonb)
 RETURNS numeric[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select coalesce(array_agg(x::numeric order by o), array_fill(0::numeric, array[12]))
  from jsonb_array_elements_text(j) with ordinality as e(x, o)
$function$;
