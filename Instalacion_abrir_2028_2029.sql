-- Solo para POI-prueba. 2028 y 2029 se programan en pantalla; 2027 sigue bloqueado. Va después de Instalacion_montos_solo_con_nota.sql. Re-ejecutable.
begin;
set local role poi_pruebas_dev;
-- El primer año sigue bloqueado: solo cambia con nota de modificación. Los otros dos respetan el techo APM de cada partida.
create or replace function pg_temp.parche(fn regprocedure, marca text, v text[]) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(fn); i int;
begin
  if strpos(d, marca) > 0 then return; end if;
  for i in 1..array_length(v, 1) by 2 loop
    if length(d) - length(replace(d, v[i], '')) <> length(v[i]) then raise exception '% (%)', fn, (i + 1) / 2; end if;
    d := replace(d, v[i], v[i + 1]);
  end loop;
  execute d;
end $f$;
select pg_temp.parche('poi_prueba.guardar_ao(jsonb,text,jsonb)', '60_abrir_anios', array[
$q$(59_montos_solo_con_nota.sql)$q$, $q$(59_montos_solo_con_nota.sql); solo el primer año (60_abrir_anios_2_y_3.sql)$q$,
$q$coalesce(poi_prueba.suma(q.m_a1), 0) + coalesce(poi_prueba.suma(q.m_a2), 0) + coalesce(poi_prueba.suma(q.m_a3), 0) hay$q$, $q$coalesce(poi_prueba.suma(q.m_a1), 0) hay$q$,
$q$
                              or abs(coalesce(z.m2[i], 0) - coalesce(q.m_a2[i], 0)) > 0.01 or abs(coalesce(z.m3[i], 0) - coalesce(q.m_a3[i], 0)) > 0.01) cambia$q$, $q$) cambia$q$,
$q$Los montos no se modifican en Programación (recurso "' || r.nom$q$, $q$Los montos de ' || ys[1] || ' no se modifican en Programación (recurso "' || r.nom$q$,
$q$set m1 = coalesce(q.m_a1, poi_prueba.ceros()), m2 = coalesce(q.m_a2, poi_prueba.ceros()), m3 = coalesce(q.m_a3, poi_prueba.ceros()) from$q$, $q$set m1 = coalesce(q.m_a1, poi_prueba.ceros()) from$q$]);
select pg_temp.parche('poi_prueba.alta_fila(poi_prueba.ao,text,jsonb,text)', 'entra con S/ 0 en ', array[
$q$if poi_prueba.suma(poi_prueba.arr(an -> '1')) + poi_prueba.suma(poi_prueba.arr(an -> '2')) + poi_prueba.suma(poi_prueba.arr(an -> '3')) <> 0 then$q$, $q$if poi_prueba.suma(poi_prueba.arr(an -> '1')) <> 0 then$q$,
$q$entra con S/ 0: su monto$q$, $q$entra con S/ 0 en ' || ys[1] || ': su monto$q$]);
commit;
