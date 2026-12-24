-- poi_prueba.pm3_num()
CREATE OR REPLACE FUNCTION poi_prueba.pm3_num()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.num is null or (tg_op = 'UPDATE' and new.codigo_tarea is distinct from old.codigo_tarea and new.num is not distinct from old.num) then
    select coalesce(max(x.num), 0) + 1 into new.num from poi_prueba.pm3_recurso x
     where x.id_ao = new.id_ao and x.codigo_tarea = new.codigo_tarea and x.id_rec <> new.id_rec;
  end if;
  return new;
end $function$;
