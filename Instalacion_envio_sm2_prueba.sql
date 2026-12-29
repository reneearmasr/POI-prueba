BEGIN;
-- Solo POI-prueba: caso DAAS / 0089.1.2 / junio 2027 / fecha simulada 22.
-- Aísla la solicitud. No escribe en PA2, ejecución, cortes, ni presupuesto.
create table if not exists poi_prueba.sm2_prueba_control(
 unica boolean primary key default true check(unica),
 habilitado_hasta timestamptz not null
);
insert into poi_prueba.sm2_prueba_control values (true, now()+interval '48 hours')
on conflict (unica) do nothing;
create table if not exists poi_prueba.sm2_prueba_solicitud(
 folio text primary key default 'SM2-PRUEBA-2027-06-DAAS-001' check(folio='SM2-PRUEBA-2027-06-DAAS-001'),
 solicitante text not null, fecha_envio timestamptz not null default now(),
 meta_vigente numeric not null, meta_propuesta numeric not null,
 anual_vigente numeric not null, anual_propuesta numeric not null,
 sustento text not null
);
create or replace function poi_prueba.sm2_prueba_api(actor text, perfil jsonb, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $fn$
declare
 rol text := perfil->>'rol_poi';
 op text := p->>'op';
  lectura boolean;
  abierto boolean;
  origen jsonb;
  acumulacion text;
  mes numeric;
  anual numeric;
  propuesta numeric;
  sustento text := btrim(coalesce(p->>'sustento',''));
  ficha poi_prueba.sm2_prueba_solicitud;
begin
 if rol is null or rol not in ('UNIDAD','SEC_UPO','JEFE_UPO','JEFE_OPP','ADMIN')
    or not coalesce((perfil->'centros_poi') ? 'DAAS',false) then
   return jsonb_build_object('ok',false,'error','El caso SM2 de prueba no pertenece a tu ámbito.');
 end if;
 if op is null or op not in ('consultar','enviar') then
   return jsonb_build_object('ok',false,'error','Operación SM2 no disponible.');
 end if;
 lectura := op='consultar';
 if not lectura and rol <> 'UNIDAD' then
   return jsonb_build_object('ok',false,'error','Solo la unidad DAAS puede enviar este caso de prueba.');
 end if;
 select habilitado_hasta > clock_timestamp() into abierto from poi_prueba.sm2_prueba_control where unica for share;
 select * into ficha from poi_prueba.sm2_prueba_solicitud s where rol <> 'UNIDAD' or s.solicitante=actor;
 if lectura then
   return jsonb_build_object('ok',true,'habilitado',coalesce(abierto,false),
     'solicitud',case when ficha.folio is not null then to_jsonb(ficha) end);
 end if;
 if ficha.folio is not null then
   return jsonb_build_object('ok',true,'solicitud',to_jsonb(ficha),'existente',true);
 end if;
 if not coalesce(abierto,false)
    or (p->>'fecha') is distinct from '2027-06-22'
    or (p->>'aoi') is distinct from 'AOI00171700169'
    or (p->>'accion_sm2') is distinct from '0089.1.2'
    or not exists (select 1 from poi_prueba.periodo where anio_ini=2027 and estado<>'CERRADO') then
   return jsonb_build_object('ok',false,'error','El corte reservado para este envío de prueba no está disponible.');
 end if;
 if jsonb_typeof(p->'meta') is distinct from 'number'
    or coalesce(p->>'meta','') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$'
    or jsonb_typeof(p->'sustento') is distinct from 'string'
    or length(sustento) not between 1 and 2500 then
   return jsonb_build_object('ok',false,'error','Indica una meta válida y su sustento.');
 end if;
 propuesta := (p->>'meta')::numeric;

 -- Lee la meta desde la programación de DAAS. Si cambia la base de la prueba,
 -- no usa cifras del navegador ni reemplaza el registro ya enviado.
 select to_jsonb(t.m_a1), lower(btrim(t.acum::text)) into strict origen, acumulacion
 from poi_prueba.ao a join poi_prueba.pm2_tarea t on t.id_ao=a.id_ao
 where a.periodo=2027 and a.centro_costo='DAAS' and a.aoi_codigo='AOI00171700169'
   and coalesce(nullif(a.sec_func_2027,''),lpad(coalesce(a.sec_func_2026,''),4,'0')) ~ '^0*89$'
   and t.codigo='1.2' and upper(t.estado)<>'ELIMINADA';
 if jsonb_typeof(origen) is distinct from 'array' or jsonb_array_length(origen)<>12
    or acumulacion is null or acumulacion not in ('si','sí','true','1','x')
    or exists (select 1 from jsonb_array_elements_text(origen) x(v) where v is null or v !~ '^[0-9]+([.][0-9]{1,2})?$') then
   return jsonb_build_object('ok',false,'error','La meta base de la acción no es compatible con el caso de prueba.');
 end if;
 mes := (origen->>5)::numeric;
 select sum(v::numeric) into anual from jsonb_array_elements_text(origen) x(v);
 if mes<>33 or anual<>76 or propuesta<>35 then
   return jsonb_build_object('ok',false,'error','Este caso de prueba exige la base 33/76 y la propuesta de junio 35.');
 end if;
 insert into poi_prueba.sm2_prueba_solicitud(solicitante,meta_vigente,meta_propuesta,anual_vigente,anual_propuesta,sustento)
 values(actor,mes,propuesta,anual,anual-mes+propuesta,sustento)
 on conflict (folio) do nothing;
 select * into ficha from poi_prueba.sm2_prueba_solicitud s where s.solicitante=actor;
 if ficha.folio is null then
   return jsonb_build_object('ok',false,'error','El folio de prueba ya fue usado. No se generó otro envío.');
 end if;
 return jsonb_build_object('ok',true,'solicitud',to_jsonb(ficha));
exception when no_data_found or too_many_rows then
 return jsonb_build_object('ok',false,'error','No se pudo identificar de forma única la acción 0089.1.2 en la base de prueba.');
end
$fn$;

alter table poi_prueba.sm2_prueba_control enable row level security;
alter table poi_prueba.sm2_prueba_solicitud enable row level security;
revoke all on poi_prueba.sm2_prueba_control, poi_prueba.sm2_prueba_solicitud from public;
revoke all on function poi_prueba.sm2_prueba_api(text,jsonb,jsonb) from public;
do $permisos$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
   if exists(select 1 from pg_roles where rolname=r) then
     execute format('revoke all on poi_prueba.sm2_prueba_control, poi_prueba.sm2_prueba_solicitud from %I',r);
     execute format('revoke all on function poi_prueba.sm2_prueba_api(text,jsonb,jsonb) from %I',r);
   end if;
 end loop;
end
$permisos$;
-- Inserta el handler después de la validación de sesión y perfil nominal. Preserva otras migraciones.
do $router$
declare
 id regprocedure := to_regprocedure('poi_prueba.api(jsonb)');
 ddl text;
 punto text := $$rol_poi := perfil->>'rol_poi';$$;
 nuevo text := $$if accion='sm2Prueba' then return poi_prueba.sm2_prueba_api(s->>'u',perfil,p); end if;$$;
begin
 if id is null then raise exception 'Falta el enrutador de POI-prueba'; end if;
 ddl := pg_get_functiondef(id);
 if strpos(ddl,nuevo)>0 then return; end if;
 if length(ddl)-length(replace(ddl,punto,''))<>length(punto)
    or strpos(ddl,'iat_poi')=0 or strpos(ddl,'roles_perfil')=0 then
   raise exception 'Enrutador no compatible: se cancela toda la migración SM2';
 end if;
 execute replace(ddl,punto,punto||chr(10)||'    '||nuevo);
end
$router$;
COMMIT;
