BEGIN;
-- Solo la base de pruebas. Requiere la atención SM2 ya instalada (PR #44).
-- No aplica metas ni cambia estados de PA2, ejecución física, cortes o presupuesto.
create table if not exists poi_prueba.sm2_lote(
 folio bigint generated always as identity primary key,
 cc text not null, periodo int not null check(periodo=2027),
 aoi text not null, fecha_sim date not null check(extract(year from fecha_sim)=2027),
 solicitante text not null, creado timestamptz not null default clock_timestamp(),
 estado text not null default 'EN_REVISION' check(estado in ('EN_REVISION','OBSERVADA','CONFORME')),
 version int not null default 1 check(version>0),
 clave uuid not null, entrada jsonb not null, cambios jsonb not null, sustento text not null,
 unique (solicitante,clave)
);
create index if not exists sm2_lote_ambito on poi_prueba.sm2_lote(cc,periodo,folio desc);
create table if not exists poi_prueba.sm2_lote_evento(
 folio bigint not null references poi_prueba.sm2_lote(folio),
 version int not null, evento text not null check(evento in ('ENVIADA','OBSERVADA','REENVIADA','CONFORME')),
 actor text not null, fecha timestamptz not null default clock_timestamp(), comentario text not null,
 cambios jsonb, sustento text, primary key(folio,version)
);
alter table poi_prueba.sm2_lote enable row level security;
alter table poi_prueba.sm2_lote_evento enable row level security;
revoke all on poi_prueba.sm2_lote, poi_prueba.sm2_lote_evento from public;

-- El servidor identifica el nodo por el PA2 del centro autorizado; no acepta etiquetas ni
-- metas base del cliente como fuente de verdad.
create or replace function poi_prueba.sm2_lote_celdas(centro text, ficha text, corte date, entrada jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $fn$
declare e jsonb; k text; m int; meta numeric; anterior numeric; r record; base jsonb;
 salida jsonb:='[]'; vistos jsonb:='{}'; cc_alias text:=centro;
begin
 if jsonb_typeof(entrada) is distinct from 'array' then return null; end if;
 if jsonb_array_length(entrada) not between 1 and 400 then return null; end if;
 for e in select value from jsonb_array_elements(entrada) loop
   k:=e->>'nivel';
   if length(coalesce(k,'')) not between 5 and 180 or
      coalesce(e->>'mes','') !~ '^([1-9]|1[0-2])$' or
      jsonb_typeof(e->'meta') is distinct from 'number' or
      coalesce(e->>'meta','') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$' or
      jsonb_typeof(e->'base') is distinct from 'number' or
      coalesce(e->>'base','') !~ '^[0-9]{1,12}([.][0-9]+)?$' then return null; end if;
   m:=(e->>'mes')::int; meta:=(e->>'meta')::numeric;
   if m<extract(month from corte) or vistos ? jsonb_build_array(k,m)::text then return null; end if;
   vistos:=vistos || jsonb_build_object(jsonb_build_array(k,m)::text,true);
   select * into strict r from (
     select to_jsonb(t.m_a1) as metas, t.acum::text as acum, t.um as unidad,
       coalesce(t.nombre,'') as nombre,
       concat(coalesce(nullif(a.sec_func_2027,''), nullif(lpad(coalesce(a.sec_func_2026,''),4,'0'),'0000'),a.id_ao),'.',t.codigo) as codigo,
       (lower(coalesce(t.propio::text,'')) in ('si','sí','true','1','x') or not exists(
          select from poi_prueba.pm2_tarea h where h.id_ao=a.id_ao and h.centro_costo=cc_alias and upper(h.estado)<>'ELIMINADA'
          and h.codigo like '%.%' and regexp_replace(h.codigo,'[.][^.]+$','')=t.codigo
          and lower(trim(coalesce(to_jsonb(h)->>'contribuye',h.repr::text,''))) in ('si','sí','true','1','x')
       )) and (t.codigo not like '%.%' or exists(
          select from poi_prueba.pm2_tarea padre where padre.id_ao=a.id_ao and padre.centro_costo=cc_alias
          and upper(padre.estado)<>'ELIMINADA' and padre.codigo=regexp_replace(t.codigo,'[.][^.]+$','')
       )) as directa
     from poi_prueba.ao a join poi_prueba.pm2_tarea t on t.id_ao=a.id_ao and t.centro_costo=cc_alias
     where a.periodo=2027 and a.centro_costo=cc_alias and coalesce(nullif(a.aoi_codigo,''),a.id_ao)=ficha
       and 'tar:'||a.id_ao||':'||t.codigo=k and upper(t.estado)<>'ELIMINADA'
     union all
     select to_jsonb(a.pa_m),a.pa_acum::text,coalesce(nullif(a.pa_um,''),a.unidad_medida),coalesce(a.nombre_ao,a.finalidad,''),
       coalesce(nullif(a.sec_func_2027,''),nullif(lpad(coalesce(a.sec_func_2026,''),4,'0'),'0000'),a.id_ao),
       not exists(select from poi_prueba.pm2_tarea h where h.id_ao=a.id_ao and h.centro_costo=cc_alias and upper(h.estado)<>'ELIMINADA'
          and h.codigo not like '%.%' and lower(trim(coalesce(to_jsonb(h)->>'contribuye',h.repr::text,''))) in ('si','sí','true','1','x'))
     from poi_prueba.ao a
     where a.periodo=2027 and a.centro_costo=cc_alias and coalesce(nullif(a.aoi_codigo,''),a.id_ao)=ficha and 'seq:'||a.id_ao=k
   ) n;
   base:=r.metas;
   if not r.directa or coalesce(trim(r.unidad),'')='' or
      lower(trim(coalesce(r.acum,''))) not in ('si','sí','true','1','x','no','false','0') or
      jsonb_typeof(base) is distinct from 'array' then return null; end if;
   if jsonb_array_length(base)<>12 or exists(select from jsonb_array_elements_text(base) x(v) where coalesce(v,'') !~ '^[0-9]+([.][0-9]+)?$') then
      return null;
   end if;
   anterior:=(base->>(m-1))::numeric;
   if anterior is distinct from (e->>'base')::numeric then return null; end if;
   if anterior<>meta then
      salida:=salida||jsonb_build_array(jsonb_build_object('nivel',k,'mes',m,'base',anterior,'meta',meta,'nombre',r.nombre,'codigo',r.codigo,'um',r.unidad));
   end if;
 end loop;
 if jsonb_array_length(salida)=0 then return null; end if;
 return (select jsonb_agg(x order by x->>'nivel',(x->>'mes')::int) from jsonb_array_elements(salida) x);
exception when no_data_found or too_many_rows then return null;
end
$fn$;

create or replace function poi_prueba.sm2_lote_api(quien text, perfil jsonb, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $fn$
declare
 rol text:=perfil->>'rol_poi'; oper text:=p->>'op'; centro text:=p->>'cc'; ficha text:=p->>'aoi';
 abierto boolean; fecha date; solicitud poi_prueba.sm2_lote;
 detalle jsonb; eventos jsonb; evento text; sust text:=btrim(coalesce(p->>'sustento',''));
 comentario text:=btrim(coalesce(p->>'comentario','')); clave_id uuid;
begin
 if nullif(quien,'') is null or rol is null or rol not in ('UNIDAD','SEC_UPO','JEFE_UPO','JEFE_OPP','ADMIN') or
    coalesce(p->>'periodo','')<>'2027' or nullif(centro,'') is null or not coalesce((perfil->'centros_poi') ? centro,false) then
   return jsonb_build_object('ok',false,'error','Escoge un centro de costo autorizado del POI de prueba 2027.');
 end if;
 select exists(select from poi_prueba.periodo z where z.anio_ini=2027 and z.estado<>'CERRADO' for share) into abierto;
 if oper='loteEstado' then return jsonb_build_object('ok',true,'version_sm2',1,'enviar',rol='UNIDAD' and abierto); end if;
 if oper='loteListar' then
   select coalesce(jsonb_agg(to_jsonb(q) order by q.folio desc),'[]') into detalle
   from (select l.folio,l.aoi,l.estado,l.fecha_sim,l.creado,jsonb_array_length(l.cambios) celdas from poi_prueba.sm2_lote l
       where l.cc=centro and l.periodo=2027 and (rol<>'UNIDAD' or l.solicitante=quien)
         and (ficha is null or l.aoi=ficha) and (p->>'solo_conforme' is distinct from 'true' or l.estado='CONFORME')
         and (case when coalesce(p->>'antes','') ~ '^[1-9][0-9]{0,17}$' then l.folio<(p->>'antes')::bigint else true end)
       order by l.folio desc limit 21) q;
   return jsonb_build_object('ok',true,'solicitudes',detalle);
 end if;
 if oper='loteEnviar' then
   if rol<>'UNIDAD' or not abierto or coalesce(p->>'fecha','') !~ '^2027-[0-9]{2}-[0-9]{2}$' or
      coalesce(p->>'clave','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or
      coalesce(length(ficha),0) not between 1 and 100 or jsonb_typeof(p->'sustento') is distinct from 'string' or
      length(sust) not between 1 and 2500 then
      return jsonb_build_object('ok',false,'error','No se puede enviar: verifica el periodo, la fecha y el sustento.');
   end if;
   fecha:=(p->>'fecha')::date; clave_id:=(p->>'clave')::uuid;
   select * into solicitud from poi_prueba.sm2_lote x where x.solicitante=quien and x.clave=clave_id;
   if not found then
      detalle:=poi_prueba.sm2_lote_celdas(centro,ficha,fecha,p->'cambios');
      if detalle is null then return jsonb_build_object('ok',false,'error','No hay cambios válidos o la programación base cambió. Actualiza y verifica las metas y los meses.'); end if;
      insert into poi_prueba.sm2_lote(cc,periodo,aoi,fecha_sim,solicitante,clave,entrada,cambios,sustento)
       values(centro,2027,ficha,fecha,quien,clave_id,p->'cambios',detalle,sust)
       on conflict(solicitante,clave) do nothing returning * into solicitud;
      if found then
        insert into poi_prueba.sm2_lote_evento(folio,version,evento,actor,comentario,cambios,sustento)
          values(solicitud.folio,1,'ENVIADA',quien,'',detalle,sust);
      else
        select * into strict solicitud from poi_prueba.sm2_lote x where x.solicitante=quien and x.clave=clave_id;
      end if;
   end if;
   if solicitud.cc<>centro or solicitud.aoi<>ficha or solicitud.fecha_sim<>fecha or
      solicitud.entrada is distinct from p->'cambios' or not exists(
        select from poi_prueba.sm2_lote_evento h where h.folio=solicitud.folio and h.version=1 and h.sustento=sust) then
      return jsonb_build_object('ok',false,'error','El identificador ya corresponde a otro envío. Actualiza y reintenta.');
   end if;
 elsif oper in ('loteVer','loteObservar','loteConformar','loteReenviar') then
   if coalesce(p->>'folio','') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok',false,'error','Folio no disponible.'); end if;
   if oper='loteVer' then
     select * into solicitud from poi_prueba.sm2_lote x where x.folio=(p->>'folio')::bigint and x.cc=centro and x.periodo=2027
       and (rol<>'UNIDAD' or x.solicitante=quien);
   else
     select * into solicitud from poi_prueba.sm2_lote x where x.folio=(p->>'folio')::bigint and x.cc=centro and x.periodo=2027
       and (rol<>'UNIDAD' or x.solicitante=quien) for update;
   end if;
   if not found then return jsonb_build_object('ok',false,'error','Folio no disponible.'); end if;
   if oper<>'loteVer' then
     if not abierto or coalesce(p->>'version','')<>solicitud.version::text then
        return jsonb_build_object('ok',false,'error','El folio cambió de versión o está en un periodo cerrado.');
     end if;
     if oper='loteReenviar' then
       if rol<>'UNIDAD' or solicitud.solicitante<>quien or solicitud.estado<>'OBSERVADA' or
          jsonb_typeof(p->'sustento') is distinct from 'string' or length(sust) not between 1 and 2500 then
          return jsonb_build_object('ok',false,'error','No puedes subsanar este folio o falta el sustento.');
       end if;
       detalle:=poi_prueba.sm2_lote_celdas(centro,solicitud.aoi,solicitud.fecha_sim,p->'cambios');
       if detalle is null or (detalle=solicitud.cambios and sust=solicitud.sustento) then
         return jsonb_build_object('ok',false,'error','Corrige al menos una meta o el sustento. Conserva al menos un cambio válido.');
       end if;
       evento:='REENVIADA';
       update poi_prueba.sm2_lote x set estado='EN_REVISION',version=x.version+1,cambios=detalle,sustento=sust
        where x.folio=solicitud.folio returning * into solicitud;
     else
       if rol<>'SEC_UPO' or solicitud.solicitante=quien or solicitud.estado<>'EN_REVISION' or length(comentario)>2500 or
          (oper='loteObservar' and (jsonb_typeof(p->'comentario') is distinct from 'string' or comentario='')) then
        return jsonb_build_object('ok',false,'error','No puedes atender este folio o falta el motivo de observación.');
       end if;
       evento:=case when oper='loteObservar' then 'OBSERVADA' else 'CONFORME' end;
       update poi_prueba.sm2_lote x set estado=evento,version=x.version+1
        where x.folio=solicitud.folio returning * into solicitud;
     end if;
     insert into poi_prueba.sm2_lote_evento(folio,version,evento,actor,comentario,cambios,sustento)
      values(solicitud.folio,solicitud.version,evento,quien,comentario,case when evento='REENVIADA' then detalle end,
       case when evento='REENVIADA' then sust end);
   end if;
 else
   return jsonb_build_object('ok',false,'error','Operación SM2 no disponible.');
 end if;
 select coalesce(jsonb_agg(to_jsonb(h)-'folio' order by h.version),'[]') into eventos
   from poi_prueba.sm2_lote_evento h where h.folio=solicitud.folio;
 return jsonb_build_object('ok',true,'solicitud',to_jsonb(solicitud)-'entrada'-'clave','historial',eventos,
  'puede_atender',abierto and rol='SEC_UPO' and solicitud.estado='EN_REVISION' and quien<>solicitud.solicitante,
  'puede_reenviar',abierto and rol='UNIDAD' and solicitud.estado='OBSERVADA' and quien=solicitud.solicitante);
exception when datetime_field_overflow or invalid_datetime_format then
  return jsonb_build_object('ok',false,'error','Fecha de simulación no válida.');
end
$fn$;

revoke all on function poi_prueba.sm2_lote_celdas(text,text,date,jsonb),poi_prueba.sm2_lote_api(text,jsonb,jsonb) from public;
do $router$
declare ddl text; miembro text;
 punto text:=$$if accion='sm2Prueba' then return poi_prueba.sm2_atencion_prueba(s->>'u',perfil,p); end if;$$;
 agregar text:=$$if accion='sm2Prueba' and p->>'op' in ('loteEstado','loteListar','loteVer','loteEnviar','loteObservar','loteConformar','loteReenviar') then return poi_prueba.sm2_lote_api(s->>'u',perfil,p); end if;$$;
begin
 foreach miembro in array array['anon','authenticated','service_role'] loop
   if exists(select from pg_roles where rolname=miembro) then
     execute format('revoke all on poi_prueba.sm2_lote,poi_prueba.sm2_lote_evento from %I',miembro);
     execute format('revoke all on function poi_prueba.sm2_lote_celdas(text,text,date,jsonb),poi_prueba.sm2_lote_api(text,jsonb,jsonb) from %I',miembro);
   end if;
 end loop;
 ddl:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
 if strpos(ddl,agregar)>0 then return; end if;
 if length(ddl)-length(replace(ddl,punto,''))<>length(punto) or strpos(ddl,'iat_poi')=0 or strpos(ddl,'roles_perfil')=0 then
   raise exception 'Aplica primero el PR #44 en POI-prueba. No se instaló la migración SM2.';
 end if;
 execute replace(ddl,punto,agregar||chr(10)||'    '||punto);
end
$router$;
COMMIT;
