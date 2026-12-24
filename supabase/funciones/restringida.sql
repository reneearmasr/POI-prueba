-- poi_prueba.restringida(text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.restringida(clas text, per integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
  select case when per >= 2027 then coalesce(clas, '') ~ '^2\.(1\.1|1\.3|2\.1|3\.2\.7\.1|3\.2\.7\.2|3\.2\.2\.4)\.' or coalesce(clas, '') in ('2.3.2.7.11.99', '2.5.6.1.1.1', '2.5.6.1.1.2')
              else exists (select 1 from poi_prueba.clasif_restringido c where c.clasificador = clas) end
$function$;
