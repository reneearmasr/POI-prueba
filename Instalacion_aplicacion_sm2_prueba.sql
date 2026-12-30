-- SOLO POI-PRUEBA. Requiere SM2 multimes, metas SM1 y corte mensual.
-- Instalar no altera las metas; la conformidad técnica no activa una versión.
begin;
do $$ begin
 perform 'poi_prueba.sm2_lote_api(text,jsonb,jsonb)'::regprocedure;
 perform 'poi_prueba.sm1_meta_mes(jsonb,text[],text,integer)'::regprocedure;
 perform 'poi_prueba.corte_mensual'::regclass;
 perform 'poi_prueba.sm1_ficha'::regclass;
 perform 'poi_prueba.tot(numeric[],boolean)'::regprocedure;
end $$;
-- Usa Repr. cuando está presente. Contribuye solo es el respaldo de cargas antiguas.
-- Se reemplaza exclusivamente el selector de la función activa, sin tocar los cortes.
do $repr$
declare
 f text:=pg_get_functiondef('poi_prueba.sm1_nodos(jsonb,text,integer)'::regprocedure);
 anterior text:=$s$case when z ? 'contribuye' then z->>'contribuye' else z->>'repr' end$s$;
 vigente text:=$s$case when z ? 'repr' then z->>'repr' else z->>'contribuye' end$s$;
begin
 if position(vigente in f)=0 then
   if position(anterior in f)=0 then
      raise exception 'Regla de jerarquía SM1 incompatible; no se instaló el ajuste SM2.';
   end if;
   execute replace(f,anterior,vigente);
 end if;
end $repr$;

create table if not exists poi_prueba.sm2_aplicacion_prueba(
 folio bigint primary key references poi_prueba.sm2_lote(folio),
 version integer not null, referencia text not null, vigencia date not null,
 aplicado timestamptz not null default clock_timestamp(), actor text not null, plan jsonb not null
);
alter table poi_prueba.sm2_aplicacion_prueba enable row level security;
revoke all on poi_prueba.sm2_aplicacion_prueba from public, anon, authenticated;

create or replace function poi_prueba.sm2_aplicacion_api(s jsonb, perfil jsonb, centro text, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $fn$
declare
 op text:=p->>'op'; actor text:=nullif(s->>'u',''); ref text:=btrim(coalesce(p->>'referencia',''));
 f poi_prueba.sm2_lote; aplicada poi_prueba.sm2_aplicacion_prueba; vigencia date;
 nd jsonb; nuevo jsonb; verificado jsonb; directos text[]; item jsonb; k text; m int; meses int[];
 vieja numeric; prevista numeric; base numeric; escribe bool; es_directa bool;
 plan jsonb:='[]'; obs jsonb:='[]'; claves jsonb:='{}'; cod_nivel text; idao text; n int;
begin
 if actor is null or (perfil->>'rol_poi') is distinct from 'ADMIN' or coalesce(centro,'')=''
    or not coalesce((perfil->'centros_poi') ? centro,false) or p->>'periodo' is distinct from '2027'
    or coalesce(op,'') not in ('prevalidar','aplicar') or coalesce(p->>'folio','') !~ '^[1-9][0-9]{0,17}$' then
   perform poi_prueba.falla('Solo ADMIN puede preparar o aplicar un folio de POI-prueba 2027 en su ámbito autorizado.');
 end if;
 if op='aplicar' then
   select * into f from poi_prueba.sm2_lote x where x.folio=(p->>'folio')::bigint and x.cc=centro and x.periodo=2027 for update;
 else
   select * into f from poi_prueba.sm2_lote x where x.folio=(p->>'folio')::bigint and x.cc=centro and x.periodo=2027;
 end if;
 if f.folio is null or f.estado<>'CONFORME' then perform poi_prueba.falla('El folio no está disponible o no tiene conformidad técnica.'); end if;
 select * into aplicada from poi_prueba.sm2_aplicacion_prueba a where a.folio=f.folio;
 if aplicada.folio is not null then
   if op='aplicar' then perform poi_prueba.falla('El folio ya se aplicó.'); end if;
   return jsonb_build_object('ok',true,'estado','APLICADO','aplicacion',to_jsonb(aplicada)-'plan');
 end if;
 if not exists(select 1 from poi_prueba.periodo q where q.anio_ini=2027 and q.estado='ACTIVO' for share)
   then perform poi_prueba.falla('El periodo está cerrado.'); end if;
 if coalesce(p->>'vigencia','') !~ '^2027-[0-9]{2}-[0-9]{2}$' then
    perform poi_prueba.falla('Indica la fecha de vigencia de la versión de prueba en 2027.');
 end if;
 vigencia:=(p->>'vigencia')::date;
 if vigencia<f.fecha_sim then perform poi_prueba.falla('La vigencia es anterior a la fecha simulada de la solicitud.'); end if;
 if jsonb_typeof(f.cambios) is distinct from 'array' then perform poi_prueba.falla('El folio no contiene cambios válidos.'); end if;
 if jsonb_array_length(f.cambios) not between 1 and 400 then perform poi_prueba.falla('El folio no contiene cambios válidos.'); end if;
 for item in select value from jsonb_array_elements(f.cambios) loop
   k:=item->>'nivel';
   if coalesce(k,'') !~ '^(seq:[^:]+|tar:[^:]+:[0-9]+([.][0-9]+)*)$' or length(k)>180
      or coalesce(item->>'mes','') !~ '^([1-9]|1[0-2])$'
      or coalesce(item->>'base','') !~ '^[0-9]{1,12}([.][0-9]+)?$'
      or coalesce(item->>'meta','') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$'
      or claves ? jsonb_build_array(k,item->>'mes')::text then
      perform poi_prueba.falla('El folio contiene niveles, valores o meses incompatibles.');
   end if;
   claves:=claves||jsonb_build_object(jsonb_build_array(k,item->>'mes')::text,true);
 end loop;
 select array_agg(distinct (z->>'mes')::int order by (z->>'mes')::int) into meses from jsonb_array_elements(f.cambios) z;
 if op='aplicar' then
   if coalesce(p->>'version','')<>f.version::text or length(ref) not between 3 and 300 then
      perform poi_prueba.falla('Confirma la versión revisada e indica la referencia de aprobación de prueba.');
   end if;
   -- Mismo bloqueo que el corte y el registro SM1, en orden cronológico.
   foreach m in array meses loop perform pg_advisory_xact_lock(27101,202700+m); end loop;
   lock table poi_prueba.ao,poi_prueba.aoi,poi_prueba.pm2_tarea in share row exclusive mode;
 end if;
 foreach m in array meses loop
   if m<extract(month from vigencia) then
     obs:=obs||jsonb_build_array(jsonb_build_object('tipo','ANTERIOR','mes',m,'mensaje','Mes anterior a la vigencia indicada.'));
   end if;
   if exists(select 1 from poi_prueba.corte_mensual x where x.periodo=2027 and x.mes=m) then
     obs:=obs||jsonb_build_array(jsonb_build_object('tipo','CONGELADO','mes',m,'mensaje','La meta de ese corte ya está congelada.'));
   end if;
   if exists(select 1 from poi_prueba.sm1_ficha x where x.periodo=2027 and x.mes=m and x.cc=centro and x.aoi=f.aoi) then
     obs:=obs||jsonb_build_array(jsonb_build_object('tipo','CON_FICHA','mes',m,'mensaje','El mes ya registra una ficha SM1/SM4 para el AOI.'));
   end if;
 end loop;
 nd:=poi_prueba.sm1_nodos(poi_prueba.datos_ext(poi_prueba.datos(s,centro,2027),centro,2027),f.aoi,2027);
 if jsonb_typeof(nd) is distinct from 'object' or not (nd ? ('aoi:'||f.aoi)) then
    perform poi_prueba.falla('No hay programación física verificable para este folio.');
 end if;
 directos:=poi_prueba.sm1_directos(nd); nuevo:=nd;
 for item in select value from jsonb_array_elements(f.cambios) loop
   k:=item->>'nivel';m:=(item->>'mes')::int;
   if nd->k is null or coalesce(nd->k->>'um','')='' then
      obs:=obs||jsonb_build_array(jsonb_build_object('tipo','NIVEL','codigo',item->>'codigo','mes',m,'mensaje','Nivel no disponible o sin unidad de medida.'));
      continue;
   end if;
   vieja:=case when nd->k->'metas'->>(m-1) ~ '^[0-9]+([.][0-9]+)?$' then (nd->k->'metas'->>(m-1))::numeric end;
   if vieja is distinct from (item->>'base')::numeric then
      obs:=obs||jsonb_build_array(jsonb_build_object('tipo','BASE','codigo',item->>'codigo','mes',m,'vigente',vieja,'base',item->'base','mensaje','El valor base no coincide con el PA2 actual.'));
      continue;
   end if;
   if k=any(directos) then nuevo:=jsonb_set(nuevo,array[k,'metas',(m-1)::text],item->'meta',false); end if;
 end loop;
 for item in select value from jsonb_array_elements(f.cambios) loop
   k:=item->>'nivel';m:=(item->>'mes')::int;
   if not (nd ? k) or k=any(directos) then continue; end if;
   prevista:=poi_prueba.sm1_meta_mes(nuevo,directos,k,m-1);
   if prevista is distinct from (item->>'meta')::numeric then
      obs:=obs||jsonb_build_array(jsonb_build_object('tipo','CONTRIBUCION','codigo',item->>'codigo','mes',m,'propuesto',item->'meta','calculado',prevista,
       'mensaje','La propuesta no coincide con la suma de componentes contribuyentes de la misma unidad de medida.'));
   end if;
 end loop;
 foreach m in array meses loop
   for k in select key from jsonb_each(nd) order by key loop
     vieja:=poi_prueba.sm1_meta_mes(nd,directos,k,m-1); prevista:=poi_prueba.sm1_meta_mes(nuevo,directos,k,m-1);
     if vieja is not distinct from prevista then continue; end if;
     if prevista is null or vieja is null then
       obs:=obs||jsonb_build_array(jsonb_build_object('tipo','META_INCOMPLETA','codigo',k,'mes',m,'mensaje','Hay metas no informadas en la jerarquía afectada.'));
       continue;
     end if;
     base:=case when nd->k->'metas'->>(m-1) ~ '^[0-9]+([.][0-9]+)?$' then (nd->k->'metas'->>(m-1))::numeric end;
     es_directa:=k=any(directos);
     -- AOI se calcula desde las tareas contribuyentes. El folio no cambia su cabecera.
     escribe:=k not like 'aoi:%' and (es_directa or base is not null);
     cod_nivel:=coalesce((select z->>'codigo' from jsonb_array_elements(f.cambios) z where z->>'nivel'=k limit 1),
       case when k like 'aoi:%' then f.aoi
            when k like 'seq:%' then (select a.sec_func_2027 from poi_prueba.ao a where a.id_ao=split_part(k,':',2) and a.periodo=2027 and a.centro_costo=centro limit 1)
            when k like 'tar:%' then (select a.sec_func_2027||'.'||split_part(k,':',3) from poi_prueba.ao a where a.id_ao=split_part(k,':',2) and a.periodo=2027 and a.centro_costo=centro limit 1)
       end,k);
     plan:=plan||jsonb_build_array(jsonb_build_object('nivel',k,'codigo',cod_nivel,'mes',m,'antes',vieja,'despues',prevista,'base_guardada',base,
       'escribe',escribe,'derivada',not es_directa));
   end loop;
 end loop;
 if op='prevalidar' then return jsonb_build_object('ok',true,'estado',case when obs='[]' and plan<>'[]' then 'LISTO' else 'BLOQUEADO' end,
    'version',f.version,'vigencia',vigencia,'diferencias',obs,'plan',plan); end if;
 if obs<>'[]' or plan='[]' then perform poi_prueba.falla('El folio tiene diferencias o no presenta cambios aplicables; vuelve a prevalidar.'); end if;
 if p->'plan' is distinct from plan then perform poi_prueba.falla('La programación cambió. Prevalida de nuevo antes de aplicar.'); end if;
 for item in select value from jsonb_array_elements(plan) where (value->>'escribe')::boolean loop
   k:=item->>'nivel';m:=(item->>'mes')::int;prevista:=(item->>'despues')::numeric; idao:=split_part(k,':',2);cod_nivel:=split_part(k,':',3);
   if k like 'tar:%' then
     update poi_prueba.pm2_tarea t set m_a1[m]=prevista,actualizado=now(),actualizado_por=actor
       where t.periodo=2027 and t.centro_costo=centro and t.id_ao=idao and t.codigo=cod_nivel and upper(t.estado)<>'ELIMINADA';
     get diagnostics n=row_count;
     if n<>1 then perform poi_prueba.falla('No se encontró una única tarea o acción para actualizar.'); end if;
     update poi_prueba.pm2_tarea t set total_a1=poi_prueba.tot(t.m_a1,t.acum)
       where t.periodo=2027 and t.centro_costo=centro and t.id_ao=idao and t.codigo=cod_nivel and upper(t.estado)<>'ELIMINADA';
   elsif k like 'seq:%' then
     update poi_prueba.ao a set pa_m[m]=prevista,actualizado=now(),actualizado_por=actor
       where a.periodo=2027 and a.centro_costo=centro and a.id_ao=idao and coalesce(nullif(a.aoi_codigo,''),a.id_ao)=f.aoi;
     get diagnostics n=row_count;
     if n<>1 then perform poi_prueba.falla('No se encontró una única secuencia para actualizar.'); end if;
     update poi_prueba.ao a set meta_a1=poi_prueba.tot(a.pa_m,coalesce(a.pa_acum,true))
       where a.periodo=2027 and a.centro_costo=centro and a.id_ao=idao;
   else perform poi_prueba.falla('Nivel incompatible con la aplicación.'); end if;
 end loop;
 verificado:=poi_prueba.sm1_nodos(poi_prueba.datos_ext(poi_prueba.datos(s,centro,2027),centro,2027),f.aoi,2027);
 for item in select value from jsonb_array_elements(plan) loop
   if poi_prueba.sm1_meta_mes(verificado,poi_prueba.sm1_directos(verificado),item->>'nivel',(item->>'mes')::int-1)
      is distinct from (item->>'despues')::numeric then perform poi_prueba.falla('La lectura de SM1 no coincide con la meta esperada. No se aplicó.'); end if;
 end loop;
 insert into poi_prueba.sm2_aplicacion_prueba(folio,version,referencia,vigencia,actor,plan)
  values(f.folio,f.version,ref,vigencia,actor,plan) returning * into aplicada;
 return jsonb_build_object('ok',true,'estado','APLICADO','aplicacion',to_jsonb(aplicada)-'plan');
exception when datetime_field_overflow or invalid_datetime_format then
 return jsonb_build_object('ok',false,'error','La fecha de vigencia no es válida.');
end $fn$;
revoke all on function poi_prueba.sm2_aplicacion_api(jsonb,jsonb,text,jsonb) from public, anon, authenticated;

do $router$
declare api text:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
 lote text:=pg_get_functiondef('poi_prueba.sm2_lote_api(text,jsonb,jsonb)'::regprocedure);
 punto text:=$q$  per := case when coalesce(p ->> 'periodo', '') ~ '^\d{4}$' then (p ->> 'periodo')::int else null end;$q$;
 cierre text:=$q$'historial',eventos,$q$;
begin
 if strpos(api,'-- SM2_APLICACION_PRUEBA_V1')=0 then
   if strpos(api,punto)=0 then raise exception 'Router incompatible; no se instaló la aplicación SM2.'; end if;
   api:=replace(api,punto,punto||$add$
   -- SM2_APLICACION_PRUEBA_V1
   if accion='sm2AplicacionPrueba' then
     if not v2 or rol_poi is distinct from 'ADMIN' then perform poi_prueba.falla('Aplicación SM2 reservada a ADMIN.'); end if;
     return poi_prueba.sm2_aplicacion_api(s,perfil,cc,p);
   end if;
$add$);
   execute api;
 end if;
 if strpos(lote,'poi_prueba.sm2_aplicacion_prueba')=0 then
   if strpos(lote,cierre)=0 then raise exception 'Detalle SM2 incompatible; no se instaló la aplicación SM2.'; end if;
   execute replace(lote,cierre,cierre||$add$
   'aplicacion',(select to_jsonb(a)-'plan' from poi_prueba.sm2_aplicacion_prueba a where a.folio=solicitud.folio),
   'puede_preparar_aplicacion',rol='ADMIN' and abierto and solicitud.estado='CONFORME',
$add$);
 end if;
end $router$;
commit;
