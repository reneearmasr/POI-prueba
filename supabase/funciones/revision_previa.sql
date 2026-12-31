create or replace function poi_prueba.revision_marca(tipo text, ref text, cc text, per int) returns text
 language sql stable set search_path to 'pg_catalog'
as $function$
  -- Identifica el envío pendiente. Si la unidad corrige y reenvía, la marca cambia y la revisión previa anterior deja de mostrarse.
  select case tipo
    when 'NMP' then (select max(n.registrado)::text from poi_prueba.nmp n where n.numero = ref and n.centro_costo = cc and n.periodo = per
                      having count(*) > 0 and bool_and(coalesce(n.estado like 'EN REVISI%', false)))
    when 'CERT' then (select concat_ws('|', c.registrado, c.derivado) from poi_prueba.cert c where c.numero = ref and c.centro_costo = cc and c.periodo = per and c.estado = 'ENVIADO')
    when 'SM1' then (select f.version::text from poi_prueba.sm1_ficha f where ref ~ '^([1-9]|1[0-2])[|]' and f.mes::text = split_part(ref, '|', 1) and f.aoi = split_part(ref, '|', 2)
                      and f.cc = revision_marca.cc and f.periodo = per and f.estado in ('REMITIDO', 'SUBSANADO'))
    when 'SM2' then (select l.version::text from poi_prueba.sm2_lote l where l.folio::text = ref and l.cc = revision_marca.cc and l.periodo = per and l.estado = 'EN_REVISION')
  end
$function$;
create or replace function poi_prueba.revision_previa(actor text, rol_poi text, perfil jsonb, p jsonb) returns jsonb
 language plpgsql set search_path to 'pg_catalog'
as $function$
declare op text := coalesce(p ->> 'op', 'listar'); t text := p ->> 'tipo'; r text := p ->> 'ref'; sug text := p ->> 'sugerencia'; com text := btrim(coalesce(p ->> 'comentario', ''));
  c text; per int := case when coalesce(p ->> 'periodo', '') ~ '^\d{4}$' then (p ->> 'periodo')::int end; m text; lado text := case when t in ('NMP', 'CERT') then 'UP' when t in ('SM1', 'SM2') then 'UPO' end;
begin
  if lado is null or per is null or not (coalesce(rol_poi, '') in ('ADMIN', 'JEFE_OPP') or rol_poi in ('SEC_' || lado, 'ASIS_' || lado, 'JEFE_' || lado)) then
    perform poi_prueba.falla('Tu rol no permite ver esta revisión previa.');
  end if;
  c := poi_prueba.roles_centro(perfil, p ->> 'cc');
  if op = 'listar' then
    return jsonb_build_object('ok', true, 'puede', rol_poi = 'ASIS_' || lado, 'notas', coalesce((select jsonb_agg(jsonb_build_object('ref', q.ref, 'cc', q.cc, 'sugerencia', q.sugerencia,
        'comentario', q.comentario, 'por', coalesce((select u.nombre from poi_prueba.usuario u where u.usuario = q.actor), q.actor), 'fecha', to_char(q.fecha at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI')))
      from (select distinct on (v.cc, v.ref) v.* from poi_prueba.revision_previa_nota v where v.tipo = t and v.periodo = per and (c = '' or v.cc = c) order by v.cc, v.ref, v.id desc) q
      where q.marca = poi_prueba.revision_marca(t, q.ref, q.cc, per)), '[]'));
  end if;
  if op <> 'guardar' then perform poi_prueba.falla('Operación no reconocida.'); end if;
  if rol_poi <> 'ASIS_' || lado then perform poi_prueba.falla('La revisión previa la prepara el asistente de ' || lado || '.'); end if;
  if coalesce(sug, '') not in ('CONFORME', 'OBSERVAR') then perform poi_prueba.falla('Elige «Conforme» u «Observar».'); end if;
  if length(com) > 600 or (sug = 'OBSERVAR' and length(com) < 10) then perform poi_prueba.falla('Escribe qué se debe observar (de 10 a 600 caracteres).'); end if;
  m := poi_prueba.revision_marca(t, r, c, per);
  if m is null then perform poi_prueba.falla('La solicitud ya fue atendida o no pertenece a este centro de costo.'); end if;
  insert into poi_prueba.revision_previa_nota (tipo, ref, cc, periodo, marca, sugerencia, comentario, actor) values (t, r, c, per, m, sug, com, actor);
  return jsonb_build_object('ok', true);
end $function$;
