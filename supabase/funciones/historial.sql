-- poi_prueba.historial(jsonb,text,integer,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.historial(s jsonb, cc text, per integer, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  off  int := greatest(coalesce(nullif(p ->> 'desde_n', '')::int, 0), 0);
  lim  int := 30;
  res  jsonb;
begin
  if per is null then per := poi_prueba.per_activo(); end if;
  if coalesce((p ->> 'todo')::boolean, false) then
    return jsonb_build_object('ok', true, 'filas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'Fecha', to_char(h.fecha at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI:SS'), 'Usuario', h.usuario, 'Acción', h.accion,
               'Origen', h.origen, 'Centro de costo', h.centro_costo, 'Actividad', h.id_ao, 'Sección', h.seccion, 'Registro', h.registro,
               'Descripción', h.descripcion, 'Operación', h.operacion, 'Dato', h.campo, 'Antes', h.antes, 'Después', h.despues
             ) order by h.fecha desc, h.id)
        from (select * from poi_prueba.hist_filtro(s, cc, per, p) order by fecha desc, id limit 20000) h), '[]'::jsonb));
  end if;

  with f as materialized (select * from poi_prueba.hist_filtro(s, cc, per, p)),
  l as (select lote, max(fecha) f from f group by lote order by max(fecha) desc, lote desc offset off limit lim + 1)
  select jsonb_build_object(
    'ok', true,
    'mas', (select count(*) from l) > lim,
    'usuarios', coalesce((select jsonb_agg(distinct usuario) from f), '[]'::jsonb),
    'lotes', coalesce((
      select jsonb_agg(x order by x.f desc, x.lote desc) from (
        select l.lote, l.f,
               to_char(l.f at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI') as fecha,
               (select min(h.usuario) from f h where h.lote = l.lote) as usuario,
               (select min(u.nombre) from f h join poi_prueba.usuario u on u.usuario = h.usuario where h.lote = l.lote) as nombre,
               (select min(h.accion) from f h where h.lote = l.lote) as accion,
               (select max(h.origen) from f h where h.lote = l.lote) as origen,
               (select coalesce(jsonb_agg(distinct h.centro_costo), '[]') from f h where h.lote = l.lote and h.centro_costo is not null) as centros,
               (select coalesce(jsonb_agg(distinct h.id_ao), '[]') from f h where h.lote = l.lote and h.id_ao is not null) as aos,
               (select count(*) from f h where h.lote = l.lote) as n,
               (select count(*) from f h where h.lote = l.lote and h.operacion = 'Nuevo') as nuevos,
               (select count(*) from f h where h.lote = l.lote and h.operacion = 'Cambio') as cambios_n,
               (select coalesce(jsonb_agg(jsonb_build_object('s', c.seccion, 'r', c.registro, 'd', c.descripcion, 'o', c.operacion,
                                                             'c', c.campo, 'a', c.antes, 'v', c.despues, 'ao', c.id_ao) order by c.id), '[]')
                  from (select * from f h where h.lote = l.lote order by h.id limit 400) c) as det
          from (select * from l order by f desc, lote desc limit lim) l
      ) x), '[]'::jsonb)
  ) into res;
  return res;
end $function$;
