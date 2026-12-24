-- poi_prueba.sf_ao(text)
CREATE OR REPLACE FUNCTION poi_prueba.sf_ao(p_id_ao text)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(nullif(a.sec_func_2027, ''), lpad(coalesce(a.sec_func_2026, ''), 4, '0'))
    from poi_prueba.ao a where a.id_ao = p_id_ao limit 1
$function$;
