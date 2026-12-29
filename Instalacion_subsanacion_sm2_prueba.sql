BEGIN;
-- Solo Supabase de POI-prueba. Requiere Instalacion_envio_sm2_prueba.sql.
-- Incluye atención del PR #43: puede ejecutarse con esa migración aplicada o no.
-- Conserva el folio, los eventos anteriores y la programación vigente.
alter table poi_prueba.sm2_prueba_solicitud
 add column if not exists estado text not null default 'EN_REVISION' check(estado in ('EN_REVISION','OBSERVADA','CONFORME')),
 add column if not exists version integer not null default 1 check(version>=1);
create table if not exists poi_prueba.sm2_prueba_evento(
 folio text not null references poi_prueba.sm2_prueba_solicitud(folio),
 version integer not null check(version>1),
 evento text not null check(evento in ('OBSERVADA','CONFORME','REENVIADA')),
 actor text not null, fecha timestamptz not null default clock_timestamp(), comentario text not null, sustento_anterior text,
 primary key(folio,version)
);

alter table poi_prueba.sm2_prueba_evento add column if not exists cambio_meta jsonb;

create or replace function poi_prueba.sm2_atencion_prueba(actor text, perfil jsonb, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $fn$
declare
 rol text:=perfil->>'rol_poi'; op text:=p->>'op';
 s poi_prueba.sm2_prueba_solicitud;
 evento text; siguiente text;
 comentario text:=btrim(coalesce(p->>'comentario',''));
 v int; r jsonb; corregida numeric; anual_corregido numeric; cambio jsonb;
begin
 if rol is null or rol not in ('UNIDAD','SEC_UPO','JEFE_UPO','JEFE_OPP','ADMIN')
    or not coalesce((perfil->'centros_poi') ? 'DAAS',false) then
   return jsonb_build_object('ok',false,'error','El caso SM2 de prueba no pertenece a tu ámbito.');
 end if;
 if op in ('consultar','enviar') then
   r:=poi_prueba.sm2_prueba_api(actor,perfil,p);
   if not coalesce((r->>'ok')::boolean,false) or r->>'solicitud' is null then return r; end if;
 elsif op in ('observar','conformar','reenviar') then
   if (op='reenviar' and rol<>'UNIDAD') or (op<>'reenviar' and rol<>'SEC_UPO') then
      return jsonb_build_object('ok',false,'error','Tu rol no permite esta acción.');
   end if;
   if coalesce(p->>'version','') !~ '^[1-9][0-9]{0,8}$' then
      return jsonb_build_object('ok',false,'error','Actualiza la solicitud y vuelve a intentar.');
   end if;
   select * into s from poi_prueba.sm2_prueba_solicitud q where q.folio=p->>'folio' for update;
   if not found or (rol='UNIDAD' and s.solicitante is distinct from actor)
                or (rol='SEC_UPO' and s.solicitante=actor) then
      return jsonb_build_object('ok',false,'error','No estás autorizado a atender este folio.');
   end if;
   if s.version<>(p->>'version')::int or s.estado<>(case when op='reenviar' then 'OBSERVADA' else 'EN_REVISION' end) then
      return jsonb_build_object('ok',false,'error','La solicitud cambió de estado. Actualiza la bandeja.');
   end if;
   if not exists(select from poi_prueba.periodo where anio_ini=2027 and estado<>'CERRADO' for share) then
      return jsonb_build_object('ok',false,'error','El periodo está cerrado: solo consulta.');
   end if;
   if length(comentario)>2500 or (op in ('observar','reenviar') and
         (jsonb_typeof(p->'comentario') is distinct from 'string' or comentario='')) then
      return jsonb_build_object('ok',false,'error','Indica el motivo de la observación o el sustento corregido.');
   end if;
   if op='reenviar' then
      if jsonb_typeof(p->'meta') is distinct from 'number' or
         coalesce(p->>'meta','') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$' then
         return jsonb_build_object('ok',false,'error','Ingresa la meta corregida de junio (no negativa, hasta dos decimales).');
      end if;
      corregida:=(p->>'meta')::numeric;
      if corregida=s.meta_vigente then
         return jsonb_build_object('ok',false,'error','La propuesta debe ser distinta de la meta vigente del mes.');
      end if;
      if corregida=s.meta_propuesta and comentario=s.sustento then
         return jsonb_build_object('ok',false,'error','Corrige la meta propuesta o el sustento antes de reenviar.');
      end if;
      -- El piloto conserva la línea base acumulable original; solo cambia junio.
      anual_corregido:=s.anual_vigente-s.meta_vigente+corregida;
      cambio:=jsonb_build_object('mes_anterior',s.meta_propuesta,'mes_nuevo',corregida,
         'anual_anterior',s.anual_propuesta,'anual_nuevo',anual_corregido);
   end if;
   evento:=case op when 'observar' then 'OBSERVADA' when 'conformar' then 'CONFORME' else 'REENVIADA' end;
   siguiente:=case when evento='REENVIADA' then 'EN_REVISION' else evento end;
   update poi_prueba.sm2_prueba_solicitud q set estado=siguiente, version=q.version+1,
       meta_propuesta=coalesce(corregida,q.meta_propuesta), anual_propuesta=coalesce(anual_corregido,q.anual_propuesta),
       sustento=case when op='reenviar' then comentario else q.sustento end
    where q.folio=s.folio returning q.version into v;
   insert into poi_prueba.sm2_prueba_evento(folio,version,evento,actor,comentario,sustento_anterior,cambio_meta)
    values(s.folio,v,evento,actor,comentario,case when op='reenviar' then s.sustento end,cambio);
 else
   return jsonb_build_object('ok',false,'error','Operación SM2 no disponible.');
 end if;

 -- Una sola lectura coherente de ficha, eventos y acciones permitidas.
 select jsonb_build_object('ok',true,'solicitud',to_jsonb(q),
  'historial',jsonb_build_array(jsonb_build_object('evento','ENVIADA','actor',q.solicitante,'fecha',q.fecha_envio)) ||
    coalesce((select jsonb_agg(to_jsonb(h)-'folio' order by h.version)
       from poi_prueba.sm2_prueba_evento h where h.folio=q.folio),'[]'::jsonb),
  'puede_atender',rol='SEC_UPO' and q.solicitante<>actor and q.estado='EN_REVISION' and ab.abierto,
  'subsanacion_meta',true,
  'puede_reenviar',rol='UNIDAD' and q.solicitante=actor and q.estado='OBSERVADA' and ab.abierto)
 into r from poi_prueba.sm2_prueba_solicitud q
 cross join lateral(select exists(select 1 from poi_prueba.periodo where anio_ini=2027 and estado<>'CERRADO') abierto) ab
 where rol<>'UNIDAD' or q.solicitante=actor;
 return coalesce(r,jsonb_build_object('ok',true,'solicitud',null));
end
$fn$;

alter table poi_prueba.sm2_prueba_evento enable row level security;
revoke all on poi_prueba.sm2_prueba_evento from public;
revoke all on function poi_prueba.sm2_atencion_prueba(text,jsonb,jsonb) from public;
do $migration$
declare
 rol text; ddl text;
 antes text := $$if accion='sm2Prueba' then return poi_prueba.sm2_prueba_api(s->>'u',perfil,p); end if;$$;
 despues text := $$if accion='sm2Prueba' then return poi_prueba.sm2_atencion_prueba(s->>'u',perfil,p); end if;$$;
begin
 foreach rol in array array['anon','authenticated','service_role'] loop
    if exists(select 1 from pg_roles where rolname=rol) then
      execute format('revoke all on poi_prueba.sm2_prueba_evento from %I',rol);
      execute format('revoke all on function poi_prueba.sm2_atencion_prueba(text,jsonb,jsonb) from %I',rol);
    end if;
 end loop;
 ddl:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
 if strpos(ddl,despues)>0 and strpos(ddl,antes)=0 then return; end if;
 if strpos(ddl,despues)>0 or length(ddl)-length(replace(ddl,antes,''))<>length(antes) then
   raise exception 'Falta el servicio de envío SM2 del PR #42 o el router no coincide. Migración cancelada.';
 end if;
 execute replace(ddl,antes,despues);
end
$migration$;
COMMIT;
