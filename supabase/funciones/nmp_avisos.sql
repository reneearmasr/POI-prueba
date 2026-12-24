-- poi_prueba.nmp_avisos(text)
CREATE OR REPLACE FUNCTION poi_prueba.nmp_avisos(num text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select to_jsonb(array_remove(array[
    (select poi_prueba.nmp_excepcion(max(excepcion)) from poi_prueba.nmp where numero = num),
    (select 'Anula recursos de proyectos: requiere opinión previa de la OPMI y de la oficina de presupuesto (Ley 32750, art. 11.1 y 11.2)' from poi_prueba.nmp where numero = num and anulacion > 0 and producto like '2%' limit 1),
    (select 'Habilita proyectos con recursos de otros proyectos: requiere opinión de la DGPMI del MEF (Ley 32750, art. 11.3)' from poi_prueba.nmp where numero = num and credito > 0 and producto like '2%'
       and exists (select 1 from poi_prueba.nmp q where q.numero = num and q.anulacion > 0 and q.producto like '2%') limit 1),
    (select 'Anula productos del programa 0148: solo si ya alcanzaron su meta física y para otros productos de programas presupuestales (Ley 32750, art. 37 a)' from poi_prueba.nmp where numero = num and anulacion > 0 and categoria = '0148' and producto like '3%' limit 1)
  ], null))
$function$;
