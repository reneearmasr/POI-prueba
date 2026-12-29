-- POI-prueba: borradores privados de modificaciones presupuestarias.
-- Ejecutar como propietario de poi_prueba.api(jsonb), solo en la base de prueba.
begin;
create table if not exists poi_prueba.nmp_borrador (
  id bigint generated always as identity primary key,
  periodo int not null, centro_costo text not null, usuario text not null,
  datos jsonb not null, actualizado timestamptz not null default clock_timestamp()
);
create index if not exists nmp_borrador_ambito
  on poi_prueba.nmp_borrador (centro_costo, periodo, usuario);
alter table poi_prueba.nmp_borrador enable row level security;
revoke all on poi_prueba.nmp_borrador from public, anon, authenticated;

create or replace function poi_prueba.nmp_borrador_op(s jsonb, cc text, per int, p jsonb)
returns jsonb language plpgsql set search_path = pg_catalog as $fn$
declare
  actor text := s->>'u'; op text := p->>'op'; d jsonb := p->'datos';
  v_id bigint; x poi_prueba.nmp_borrador; lista jsonb;
begin
  if nullif(actor,'') is null or nullif(cc,'') is null or per is distinct from poi_prueba.per_activo()
    or (select estado from poi_prueba.periodo where anio_ini=per) is distinct from 'ACTIVO'
  then perform poi_prueba.falla('El borrador requiere un centro seleccionado y el periodo activo.'); end if;

  if op is null or op not in ('listar','leer','guardar','borrar','prepararEnvio') then
    perform poi_prueba.falla('Operación de borrador no reconocida.');
  end if;
  if coalesce(p->>'id','')<>'' then
    if p->>'id' !~ '^\d{1,15}$' then perform poi_prueba.falla('El identificador de borrador no es válido.'); end if;
    v_id := (p->>'id')::bigint;
    select b.* into x from poi_prueba.nmp_borrador b
      where b.id=v_id and b.usuario=actor and b.centro_costo=cc and b.periodo=per for update;
    if not found then perform poi_prueba.falla('El borrador no está disponible en tu cuenta y ámbito.'); end if;
  elsif op in ('leer','borrar','prepararEnvio') then
    perform poi_prueba.falla('Selecciona un borrador.');
  end if;

  if op='leer' then
    return jsonb_build_object('ok',true,'id',x.id,'marca',x.actualizado::text,'datos',x.datos,
      'fecha',to_char(x.actualizado at time zone 'America/Lima','DD/MM/YYYY HH24:MI'));
  end if;
  if v_id is not null and op in ('guardar','borrar','prepararEnvio') and x.actualizado::text is distinct from (p->>'marca') then
    perform poi_prueba.falla('El borrador cambió en otra sesión. Actualiza la lista y vuelve a abrirlo.');
  end if;
  if op='prepararEnvio' then return jsonb_build_object('ok',true,'id',x.id); end if;
  if op='borrar' then
    delete from poi_prueba.nmp_borrador where id=x.id;
  elsif op='guardar' then
    if jsonb_typeof(d) is distinct from 'object' or jsonb_typeof(d->'aos') is distinct from 'array'
      or jsonb_typeof(d->'recursos') is distinct from 'array' or jsonb_typeof(d->'fisica') is distinct from 'array'
      or octet_length(d::text)>1000000
    then perform poi_prueba.falla('El contenido del borrador no es válido o supera el tamaño permitido.'); end if;
    if v_id is null then
      perform pg_advisory_xact_lock(hashtext('poi_prueba.nmp_borrador'), hashtext(actor||':'||cc||':'||per));
      if (select count(*) from poi_prueba.nmp_borrador b where b.usuario=actor and b.centro_costo=cc and b.periodo=per)>=20 then
        perform poi_prueba.falla('Ya tienes 20 borradores en este ámbito. Elimina alguno antes de crear otro.');
      end if;
      insert into poi_prueba.nmp_borrador(periodo,centro_costo,usuario,datos) values(per,cc,actor,d) returning * into x;
    else
      update poi_prueba.nmp_borrador set datos=d, actualizado=clock_timestamp() where id=x.id returning * into x;
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'marca',b.actualizado::text,
      'fecha',to_char(b.actualizado at time zone 'America/Lima','DD/MM/YYYY HH24:MI'),
      'aos',(select coalesce(jsonb_agg(v->>'id_ao'),'[]'::jsonb) from jsonb_array_elements(b.datos->'aos') v),
      'credito',b.datos->'credito','anulacion',b.datos->'anulacion') order by b.actualizado desc,b.id desc),'[]'::jsonb)
    into lista from poi_prueba.nmp_borrador b where b.usuario=actor and b.centro_costo=cc and b.periodo=per;
  return jsonb_build_object('ok',true,'id',x.id,'marca',x.actualizado::text,'borradores',lista);
end $fn$;
revoke all on function poi_prueba.nmp_borrador_op(jsonb,text,int,jsonb) from public, anon, authenticated;

-- Conserva las demás rutas y los permisos instalados. Si el router no coincide, aborta toda la transacción.
do $patch$
declare d text := pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure); i int;
  pasos text[] := array[
    $q$rol_poi := perfil->>'rol_poi';$q$,
    $q$rol_poi := perfil->>'rol_poi';
    if accion='borradorNMP' then
      if rol_poi not in ('ADMIN','UNIDAD') or not coalesce(poi_prueba.roles_accion(rol_poi,'enviarNMP',null),false)
        or coalesce(p->>'op','') not in ('listar','leer','guardar','borrar') then
        perform poi_prueba.falla('Tu rol no permite gestionar borradores de NMP.');
      end if;
      cc := poi_prueba.roles_centro(perfil,p->>'cc');
      per := case when coalesce(p->>'periodo','') ~ '^\d{4}$' then (p->>'periodo')::int end;
      return poi_prueba.nmp_borrador_op(s,cc,per,p);
    end if;$q$,
    $q$then return poi_prueba.enviar_nmp(s, cc, p);$q$,
    $q$then
      if coalesce(p->>'borrador','')='' then return poi_prueba.enviar_nmp(s,cc,p); end if;
      if not v2 or coalesce(rol_poi,'') not in ('ADMIN','UNIDAD') then
        perform poi_prueba.falla('El envío de borradores requiere una cuenta nominal autorizada.');
      end if;
      perform poi_prueba.nmp_borrador_op(s,cc,per,jsonb_build_object('op','prepararEnvio','id',p->>'borrador','marca',p->>'borrador_marca'));
      r := poi_prueba.enviar_nmp(s,cc,p);
      if coalesce((r->>'ok')::boolean,false) then
        delete from poi_prueba.nmp_borrador b where b.id=(p->>'borrador')::bigint and b.periodo=per and b.centro_costo=cc and b.usuario=s->>'u';
      end if;
      return r;$q$
  ];
begin
  if strpos(d,'nmp_borrador_op(s,cc,per,p)')>0 and strpos(d,'borrador_marca')>0 then return; end if;
  for i in 1..array_length(pasos,1) by 2 loop
    if length(d)-length(replace(d,pasos[i],''))<>length(pasos[i]) then
      raise exception 'La API de POI-prueba no coincide con el punto de integración NMP (%). No se aplican cambios.',(i+1)/2;
    end if;
    d := replace(d,pasos[i],pasos[i+1]);
  end loop;
  execute d;
end $patch$;
commit;
