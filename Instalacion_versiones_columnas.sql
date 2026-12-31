-- «Cerrar versión» fallaba: a las tablas de versiones les faltaban columnas. Se puede volver a ejecutar.
-- cerrar_version copia las filas completas (select v, a.*). Si se agrega una columna a ao, partida, pm2_tarea o pm3_recurso, volver a ejecutar este archivo.
begin;
set local role poi_pruebas_dev;
do $do$
declare r record;
begin
  for r in
    select m.v, a.attname c, format_type(a.atttypid, a.atttypmod) ty
      from (values ('version_ao', 'ao'), ('version_partida', 'partida'), ('version_pm2', 'pm2_tarea'), ('version_pm3', 'pm3_recurso')) m(v, t)
      join pg_attribute a on a.attrelid = ('poi_prueba.' || m.t)::regclass and a.attnum > 0 and not a.attisdropped
     where not exists (select 1 from pg_attribute b where b.attrelid = ('poi_prueba.' || m.v)::regclass and b.attname = a.attname and not b.attisdropped)
     order by m.v, a.attnum
  loop
    execute format('alter table poi_prueba.%I add column %I %s', r.v, r.c, r.ty);
  end loop;
end $do$;
commit;
