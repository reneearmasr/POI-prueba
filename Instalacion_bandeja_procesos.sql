-- Instalar únicamente en POI-prueba. No sustituye la API desplegada ni cambia trámites.
begin;
create or replace function poi_prueba.bandeja_procesos(s jsonb, rol text, cc text, per int, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $b$
declare op text:=p->>'op'; folio text:=p->>'numero'; elevado jsonb;
begin
  if rol is null or rol not in ('SEC_UP','SEC_UPO','JEFE_UO','JEFE_OPP','JEFE_UPO','JEFE_UP') or nullif(cc,'') is null
     or per is null or not exists (select from poi_prueba.periodo where anio_ini=per) then
    perform poi_prueba.falla('Perfil, ámbito o periodo no autorizado para esta bandeja.');
  end if;
  if op='presupuesto' then
    return jsonb_build_object('ok',true,'puedeAtender',rol='SEC_UP' and exists (
        select from poi_prueba.periodo where anio_ini=per and estado<>'CERRADO'),
      'nmp',coalesce((select jsonb_agg(to_jsonb(q) order by q.numero desc) from (
        select n.numero,cc as cc,to_char(max(n.fecha),'DD/MM/YYYY') fecha,sum(n.credito) credito,
               min(n.estado) estado,min(n.solicitante) solicitante,poi_prueba.nmp_avisos(n.numero) avisos
          from poi_prueba.nmp n where n.centro_costo=cc and n.periodo=per
          and not exists (select from poi_prueba.nmp z where z.numero=n.numero and (z.centro_costo is distinct from cc or z.periodo is distinct from per))
         group by n.numero having bool_and(coalesce(n.estado like 'EN REVISI%',false))
      ) q),'[]'::jsonb),
      'cert',coalesce((select jsonb_agg(x) from jsonb_array_elements(poi_prueba.cert_json(cc,per)) x
                        where x->>'cc'=cc and (rol not in ('SEC_UPO','SEC_UP') or x->>'estado'='ENVIADO')),'[]'::jsonb));
  end if;
  if rol<>'SEC_UP' or op is null or op not in ('resolverNMP','resolverCert') or nullif(btrim(folio),'') is null then
    perform poi_prueba.falla('Tu rol no permite atender esta solicitud.');
  end if;
  perform 1 from poi_prueba.periodo where anio_ini=per and estado<>'CERRADO' for share;
  if not found then perform poi_prueba.falla('Periodo cerrado. Solo consulta.'); end if;
  -- El adaptador habilita un solo trámite después de validar el centro, periodo y estado;
  -- los procedimientos vigentes conservan las validaciones y la auditoría del usuario nominal.
  elevado:=s||jsonb_build_object('r','OPP');
  perform set_config('poi_prueba.usuario',s->>'u',true), set_config('poi_prueba.accion',op,true);
  if op='resolverNMP' then
    if folio is distinct from poi_prueba.t(folio) then perform poi_prueba.falla('Número de nota no válido.'); end if;
    perform pg_advisory_xact_lock(2027001);
    perform 1 from poi_prueba.nmp n where n.numero=folio for update;
    if not found or exists (select from poi_prueba.nmp n where n.numero=folio
      and (n.centro_costo is distinct from cc or n.periodo is distinct from per or not coalesce(n.estado like 'EN REVISI%',false))) then
      perform poi_prueba.falla('Nota no disponible para revisión en este centro y periodo.');
    end if;
    return poi_prueba.resolver_nmp(elevado,p||jsonb_build_object('numero',folio));
  end if;
  if folio is distinct from poi_prueba.t(folio,30) then
    perform poi_prueba.falla('Folio de certificación no válido.');
  end if;
  perform 1 from poi_prueba.cert c where c.numero=folio and c.periodo=per and c.centro_costo=cc and c.estado='ENVIADO'
    and not exists (select from poi_prueba.cert z where z.numero=folio and z.id<>c.id) for update;
  if not found then perform poi_prueba.falla('Certificación no disponible para revisión en este centro y periodo.'); end if;
  return poi_prueba.resolver_cert(elevado,p);
end $b$;

do $inst$
declare d text; a text:=$sql$  per := case when coalesce(p ->> 'periodo', '') ~ '^\d{4}$' then (p ->> 'periodo')::int else null end;$sql$;
 g text:=$re$and[[:space:]]+not[[:space:]]+poi_prueba\.roles_accion\(rol_poi,[^\n]+\)[[:space:]]+then$re$; m text[];
begin
 d:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
 if strpos(d,'-- BANDEJA_PROCESOS_V1')>0 then return; end if;
 select array_agg(r[1]) into m from regexp_matches(d,g,'g') r;
 if strpos(d,a)=0 or cardinality(m) is distinct from 1 or strpos(d,m[1])>strpos(d,a) then
   raise exception 'API no compatible; no se instaló el servicio de bandeja.';
 end if;
 d:=replace(d,m[1],$r$and accion<>'bandejaProcesos' $r$||m[1]);
 execute replace(d,a,a||$route$
  -- BANDEJA_PROCESOS_V1
  if accion='bandejaProcesos' then
    if not v2 then perform poi_prueba.falla('La bandeja requiere una cuenta nominal.'); end if;
    return poi_prueba.bandeja_procesos(s,rol_poi,cc,per,p);
  end if;
$route$);
end $inst$;
revoke all on function poi_prueba.bandeja_procesos(jsonb,text,text,integer,jsonb) from public;
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated'] loop
   if exists(select from pg_roles where rolname=r) then
     execute format('revoke all on function poi_prueba.bandeja_procesos(jsonb,text,text,integer,jsonb) from %I',r);
   end if;
 end loop;
end $$;
commit;
