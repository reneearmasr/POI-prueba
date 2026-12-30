-- Solo POI-prueba. Ejecutar completo. No abre ni modifica cortes al instalar.
begin;
create table if not exists poi_prueba.corte_mensual (
  periodo integer not null, mes integer not null check(mes between 1 and 12),
  version_meta text not null, creado timestamptz not null default now(), actor text not null,
  cierre timestamptz, informe text, consolidado jsonb, base_financiera jsonb,
  primary key(periodo,mes)
);
create table if not exists poi_prueba.corte_mensual_uo (
  periodo integer not null, mes integer not null, cc text not null,
  base jsonb not null, sm3 jsonb, constancia jsonb,
  primary key(periodo,mes,cc),
  foreign key(periodo,mes) references poi_prueba.corte_mensual(periodo,mes)
);
create table if not exists poi_prueba.corte_mensual_evento (
  id bigint generated always as identity primary key,
  periodo integer not null, mes integer not null, cc text, evento text not null,
  actor text not null, fecha timestamptz not null default clock_timestamp()
);
revoke all on poi_prueba.corte_mensual,poi_prueba.corte_mensual_uo,poi_prueba.corte_mensual_evento from public;
-- La lectura y las transiciones pasan por el API autenticado, nunca por tablas públicas.
create or replace function poi_prueba.corte_mensual_api(s jsonb, rol text, centro text, per integer, p jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $cm$
declare
  op text:=coalesce(p->>'op','estado'); m int; ini date; fin date; corte poi_prueba.corte_mensual;
  u poi_prueba.corte_mensual_uo; fuente poi_prueba.siaf_corte; f jsonb; d jsonb; detalle jsonb; fin_version jsonb;
  ref text:=btrim(coalesce(p->>'referencia','')); actor_actual text:=nullif(s->>'u','');
  institucional boolean:=coalesce(centro,'')='';
  plenaria boolean:=coalesce(rol,'') in ('ADMIN','JEFE_UPO','JEFE_OPP','JEFE_UP');
  esperadas int; validas int; cc_iter text; datos_guardados jsonb;
begin
  if actor_actual is null or rol is null or per is null or per not between 2000 and 2099
     or coalesce(p->>'mes','') !~ '^([1-9]|1[0-2])$' or (institucional and not plenaria) then
    perform poi_prueba.falla('Selecciona un periodo, un mes y un ámbito autorizados.');
  end if;
  m:=(p->>'mes')::int;
  ini:=make_date(per,m,1); fin:=(ini+interval '1 month - 1 day')::date;
  if op not in ('estado','cerrarMeta','fijarSM3','abrirSM1','constancia','consolidar') then perform poi_prueba.falla('Operación de corte no disponible.'); end if;
  if (op in ('cerrarMeta','abrirSM1','consolidar') and (rol<>'ADMIN' or not institucional))
      or (op='fijarSM3' and (institucional or rol not in ('ADMIN','SEC_UP')))
      or (op='constancia' and (institucional or rol not in ('ADMIN','UNIDAD'))) then
    perform poi_prueba.falla('Tu perfil o ámbito no permite realizar este paso.');
  end if;
  if op<>'estado' then
    if not exists(select from poi_prueba.periodo q where q.anio_ini=per and q.estado='ACTIVO' for share) then
      perform poi_prueba.falla('El periodo no está activo.');
    end if;
    perform pg_advisory_xact_lock(27101,per*100+m);
    if op<>'abrirSM1' and (ref='' or length(ref)>300) then perform poi_prueba.falla('Registra una referencia de respaldo de 1 a 300 caracteres.'); end if;
  end if;
  select * into corte from poi_prueba.corte_mensual c where c.periodo=per and c.mes=m;
  if op='cerrarMeta' then
    if corte.periodo is not null then perform poi_prueba.falla('La meta de este corte ya fue congelada.'); end if;
    -- No convertir un ensayo previo en un corte formal ni reinterpretar fichas existentes.
    if exists(select from poi_prueba.sm1_ficha x where x.periodo=per and x.mes=m) then
      perform poi_prueba.falla('Este mes ya tiene fichas del flujo anterior. Selecciona un mes sin registros para el piloto.');
    end if;
    lock table poi_prueba.ao,poi_prueba.aoi,poi_prueba.pm2_tarea in share mode;
    insert into poi_prueba.corte_mensual(periodo,mes,version_meta,actor) values(per,m,ref,actor_actual);
    for cc_iter in select distinct a.centro_costo from poi_prueba.ao a
       where a.periodo=per and coalesce(a.centro_costo,'')<>'' order by 1 loop
      d:=poi_prueba.datos_ext(poi_prueba.datos(s,cc_iter,per),cc_iter,per);
      datos_guardados:=jsonb_build_object('aos',d->'aos','aoi',d->'aoi','tareas',d->'tareas');
      if jsonb_typeof(d->'aos') is distinct from 'array' or jsonb_array_length(d->'aos')=0 then
        perform poi_prueba.falla('No se pudo congelar el universo de la unidad '||cc_iter||'.');
      end if;
      insert into poi_prueba.corte_mensual_uo values(per,m,cc_iter,datos_guardados,null,null);
    end loop;
    if not found then perform poi_prueba.falla('No hay actividades para cerrar en el periodo.'); end if;
  elsif op<>'estado' then
    if corte.periodo is null or corte.cierre is not null then perform poi_prueba.falla('Primero cierra la meta o consulta el corte ya consolidado.'); end if;
    select * into u from poi_prueba.corte_mensual_uo x where x.periodo=per and x.mes=m and x.cc=centro;
    if not institucional and u.cc is null then perform poi_prueba.falla('Esta unidad no forma parte del corte congelado.'); end if;
    if op='fijarSM3' then
      if u.sm3 is not null then perform poi_prueba.falla('El SM3 de la unidad ya fue fijado.'); end if;
      fin_version:=corte.base_financiera;
      if fin_version is null then
        -- Se fija una sola lectura institucional. Futuras cargas no cambian el insumo de ninguna unidad.
        perform pg_advisory_xact_lock(2027051);
        select * into fuente from poi_prueba.siaf_corte x where x.anio=per;
        if (fuente.corte at time zone 'America/Lima')::date is distinct from fin then
          perform poi_prueba.falla('Se requiere el extracto SIAF al último día de este mismo mes.');
        end if;
        f:=poi_prueba.reporte_gerencial(per,'',true,m::text)->'financiera';
        if f->>'estado' is distinct from 'disponible' or f->>'finMes' is distinct from 'true' then
          perform poi_prueba.falla('No hay un cierre financiero válido para este mes.');
        end if;
        fin_version:=jsonb_build_object('corte',fuente.corte::text,'cargado',fuente.cargado::text,'financiera',f);
        update poi_prueba.corte_mensual c set base_financiera=fin_version where c.periodo=per and c.mes=m;
      end if;
      f:=fin_version->'financiera';
      select jsonb_agg(y) into d from jsonb_array_elements(f->'unidades') y where y->>'cc'=centro;
      if d is null then
        perform poi_prueba.falla('El extracto fijado no identifica partidas para esta unidad. No se infirió ejecución cero.');
      end if;
      f:=f||jsonb_build_object('unidades',d,'soloPA3',d->0->'solo_pa3');
      update poi_prueba.corte_mensual_uo x set sm3=jsonb_build_object('referencia',ref,'actor',actor_actual,'fecha',now(),
        'corteSiaf',fin_version->>'corte','cargadoSiaf',fin_version->>'cargado','financiera',f)
        where x.periodo=per and x.mes=m and x.cc=centro;
    elsif op='abrirSM1' then
      if not exists(select from poi_prueba.corte_mensual_uo x where x.periodo=per and x.mes=m and x.sm3 is not null) then
        perform poi_prueba.falla('Fija al menos un SM3 antes de abrir el registro. Las demás unidades seguirán bloqueadas hasta tener su SM3.');
      end if;
      perform pg_advisory_xact_lock(27102,per);
      if exists(select from poi_prueba.sm1_corte x where x.periodo=per and x.mes<>m and x.abierto) then
        perform poi_prueba.falla('Ya hay otra ventana SM1 abierta. No se modificó el otro corte.');
      end if;
      insert into poi_prueba.sm1_corte(periodo,mes,abierto) values(per,m,true)
       on conflict(periodo,mes) do update set abierto=true;
    elsif op='constancia' then
      if u.sm3 is null or u.constancia is not null then perform poi_prueba.falla('Se requiere SM3 y una constancia aún no registrada.'); end if;
      select count(*), count(*) filter(where x.estado='VALIDADO') into esperadas,validas
       from (select distinct coalesce(nullif(a->>'aoi',''),a->>'id_ao') aoi from jsonb_array_elements(u.base->'aos') a) b
       left join poi_prueba.sm1_ficha x on x.periodo=per and x.mes=m and x.cc=centro and x.aoi=b.aoi;
      if esperadas=0 or validas<>esperadas then perform poi_prueba.falla('Todas las fichas SM1/SM4 del ámbito deben estar validadas.'); end if;
      update poi_prueba.corte_mensual_uo x set constancia=jsonb_build_object('referencia',ref,'actor',actor_actual,'fecha',now())
       where x.periodo=per and x.mes=m and x.cc=centro;
    elsif op='consolidar' then
      if exists(select from poi_prueba.corte_mensual_uo x where x.periodo=per and x.mes=m and (x.sm3 is null or x.constancia is null)) then
        perform poi_prueba.falla('Quedan unidades sin SM3 o sin constancia CEPLAN.');
      end if;
      if exists(select from poi_prueba.corte_mensual_uo x
        cross join lateral (select distinct coalesce(nullif(a->>'aoi',''),a->>'id_ao') aoi from jsonb_array_elements(x.base->'aos') a) b
        left join poi_prueba.sm1_ficha v on v.periodo=per and v.mes=m and v.cc=x.cc and v.aoi=b.aoi
        where x.periodo=per and x.mes=m and v.estado is distinct from 'VALIDADO') then
        perform poi_prueba.falla('Hay fichas no validadas; no se consolidó el corte.');
      end if;
      select jsonb_agg(jsonb_build_object('cc',x.cc,'sm3',x.sm3,'ceplan',x.constancia,'fisica',(
        select jsonb_agg(jsonb_build_object('aoi',b.aoi,'um',z.n->('aoi:'||b.aoi)->>'um',
          'meta',poi_prueba.sm1_meta_mes(z.n,k.directos,'aoi:'||b.aoi,m-1),
          'ejecutado',poi_prueba.sm1_ejecutado(z.n,k.directos,v.validado,'aoi:'||b.aoi),
          'fichaVersion',v.version,'sustento',v.sustento,'medidas',v.medidas) order by b.aoi)
        from (select distinct coalesce(nullif(a->>'aoi',''),a->>'id_ao') aoi from jsonb_array_elements(x.base->'aos') a) b
        join poi_prueba.sm1_ficha v on v.periodo=per and v.mes=m and v.cc=x.cc and v.aoi=b.aoi and v.estado='VALIDADO'
        cross join lateral (select poi_prueba.sm1_nodos(x.base,b.aoi,per) n) z
        cross join lateral (select poi_prueba.sm1_directos(z.n) directos) k
      )) order by x.cc) into detalle
      from poi_prueba.corte_mensual_uo x where x.periodo=per and x.mes=m;
      if detalle is null then perform poi_prueba.falla('No hay unidades con las que consolidar.'); end if;
      update poi_prueba.corte_mensual c set cierre=now(),informe=ref,consolidado=detalle where c.periodo=per and c.mes=m;
      update poi_prueba.sm1_corte x set abierto=false where x.periodo=per and x.mes=m;
    end if;
  end if;
  if op<>'estado' then
    insert into poi_prueba.corte_mensual_evento(periodo,mes,cc,evento,actor) values(per,m,nullif(centro,''),op,actor_actual);
  end if;
  select * into corte from poi_prueba.corte_mensual c where c.periodo=per and c.mes=m;
  select coalesce(jsonb_agg(jsonb_build_object('cc',x.cc,'esperadas',coalesce(q.total,0),'validadas',coalesce(q.validas,0),
    'sm3',x.sm3,'ceplan',x.constancia) order by x.cc),'[]'::jsonb) into detalle
    from poi_prueba.corte_mensual_uo x
    cross join lateral (select count(*) total,count(*) filter(where v.estado='VALIDADO') validas
      from (select distinct coalesce(nullif(a->>'aoi',''),a->>'id_ao') aoi from jsonb_array_elements(x.base->'aos') a) b
      left join poi_prueba.sm1_ficha v on v.periodo=per and v.mes=m and v.cc=x.cc and v.aoi=b.aoi) q
    where x.periodo=per and x.mes=m and (institucional or x.cc=centro);
  select to_jsonb(x) into d from poi_prueba.sm1_corte x where x.periodo=per and x.mes=m;
  return jsonb_build_object('ok',true,'activo',corte.periodo is not null,'versionMeta',corte.version_meta,'cerrado',corte.cierre is not null,
    'abiertoSM1',coalesce(d->'abierto','false'::jsonb),'informe',corte.informe,'unidades',detalle,
    'financieraInstitucional',case when institucional and corte.cierre is not null then corte.base_financiera->'financiera' end,
    'consolidado',
    case when institucional then corte.consolidado else
      (select jsonb_agg(z) from jsonb_array_elements(corte.consolidado) z where z->>'cc'=centro) end);
end $cm$;

create or replace function poi_prueba.corte_mensual_base(per integer,m integer,centro text)
returns jsonb language sql stable set search_path=pg_catalog as $b$
 select u.base from poi_prueba.corte_mensual_uo u where u.periodo=per and u.mes=m and u.cc=centro
$b$;

-- Conserva otros módulos instalados. Si los puntos de integración cambiaron, aborta todo.
do $inst$
declare api text; sm text;
 anchor text:='  per := case when coalesce(p ->> ''periodo'', '''') ~ ''^\d{4}$'' then (p ->> ''periodo'')::int else null end;';
 nodos text:='datos:=poi_prueba.datos_ext(poi_prueba.datos(s,ambito,per),ambito,per);';
 geranchor text:='    return poi_prueba.reporte_gerencial(per,cc,coalesce((p->''institucional'')=''true''::jsonb,false),p->>''mes'');';
 universo text:='(select distinct coalesce(nullif(x.aoi_codigo,''''),x.id_ao) k from poi_prueba.ao x where x.periodo=per and x.centro_costo=ambito)';
 valida text:='not exists(select 1 from poi_prueba.ao x where x.periodo=per and x.centro_costo=ambito and coalesce(nullif(x.aoi_codigo,''''),x.id_ao)=a)';
 guard text:='  if accion in (''sm1Datos'',''sm1Guardar'',''sm1Descargar'') then';
 roleanchor text:='and not poi_prueba.roles_accion(rol_poi, accion, p->>''op'') then';
begin
 api:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
 sm:=pg_get_functiondef('poi_prueba.sm1_api(jsonb,text,text,integer,jsonb)'::regprocedure);
 perform 'poi_prueba.sm1_meta_mes(jsonb,text[],text,integer)'::regprocedure;
 if strpos(api,'-- CORTE_MENSUAL_V1')=0 then
   if strpos(api,anchor)=0 or strpos(api,roleanchor)=0 or strpos(api,guard)=0 or strpos(api,geranchor)=0 then raise exception 'Router incompatible; no se instaló el corte mensual.'; end if;
   api:=replace(api,roleanchor,'and accion<>''corteMensual'' '||roleanchor);
   api:=replace(api,anchor,anchor||$router$
  -- CORTE_MENSUAL_V1
  if accion='corteMensual' then
    if not v2 then perform poi_prueba.falla('El corte mensual requiere una cuenta nominal.'); end if;
    if (p->'institucional')='true'::jsonb and rol_poi not in ('ADMIN','JEFE_UPO','JEFE_OPP','JEFE_UP') then
      perform poi_prueba.falla('Vista institucional no autorizada.');
    end if;
    return poi_prueba.corte_mensual_api(s,rol_poi,case when (p->'institucional')='true'::jsonb then '' else cc end,per,p);
  end if;
$router$);
   api:=replace(api,guard,$smguard$
  if accion in ('sm1Datos','sm1Guardar') and coalesce(p->>'mes','') ~ '^([1-9]|1[0-2])$' then
    if accion='sm1Guardar' then perform pg_advisory_xact_lock(27101,per*100+(p->>'mes')::int); end if;
    if exists(select from poi_prueba.corte_mensual c where c.periodo=per and c.mes=(p->>'mes')::int) then
      if accion='sm1Guardar' and not exists(select from poi_prueba.corte_mensual_uo u
         join poi_prueba.corte_mensual c using(periodo,mes)
         where u.periodo=per and u.mes=(p->>'mes')::int and u.cc=(s->>'cc') and u.sm3 is not null and c.cierre is null) then
        perform poi_prueba.falla('El corte está consolidado o falta el SM3 de esta unidad.');
      end if;
      if accion='sm1Datos' and v2 then
        r:=poi_prueba.sm1_api(s,rol_poi,cc,per,p);
        return r||jsonb_build_object('baseCorte',poi_prueba.corte_mensual_base(per,(p->>'mes')::int,cc),
          'gestionado',true,'habilitadoUnidad',exists(
           select from poi_prueba.corte_mensual_uo u join poi_prueba.corte_mensual c using(periodo,mes)
           where u.periodo=per and u.mes=(p->>'mes')::int and u.cc=(s->>'cc') and u.sm3 is not null and c.cierre is null),
          'abierto',coalesce((r->>'abierto')::boolean,false) and exists(
           select from poi_prueba.corte_mensual_uo u join poi_prueba.corte_mensual c using(periodo,mes)
           where u.periodo=per and u.mes=(p->>'mes')::int and u.cc=(s->>'cc') and u.sm3 is not null and c.cierre is null));
      end if;
    end if;
  end if;
$smguard$||guard);
   api:=replace(api,geranchor,$report$
    if coalesce(p->>'mes','') ~ '^([1-9]|1[0-2])$' and exists(
        select from poi_prueba.corte_mensual c where c.periodo=per and c.mes=(p->>'mes')::int) then
      return jsonb_build_object('ok',false,'gestionado',true,'mes',(p->>'mes')::int,'error','Este mes tiene corte mensual. Consulta en Inicio los datos congelados.');
    end if;
    r:=poi_prueba.reporte_gerencial(per,cc,coalesce((p->'institucional')='true'::jsonb,false),p->>'mes');
    if exists(select from poi_prueba.corte_mensual c where c.periodo=per and c.mes=(r->>'mes')::int) then
      return jsonb_build_object('ok',false,'gestionado',true,'mes',(r->>'mes')::int,'error','Este mes tiene corte mensual. Consulta en Inicio los datos congelados.');
    end if;
    if exists(select from poi_prueba.corte_mensual c where c.periodo=per and c.mes<(r->>'mes')::int) then
      return (r-'evolucion')||jsonb_build_object('sinSerieGestionada',true,
        'fisica',coalesce((select jsonb_agg(z-'metaAnterior'-'avanceAnterior') from jsonb_array_elements(r->'fisica') z),'[]'::jsonb));
    end if;
    return r;
$report$);
   execute api;
 end if;
 if strpos(sm,'corte_mensual_base(')=0 then
   if strpos(sm,nodos)=0 or strpos(sm,universo)=0 or strpos(sm,valida)=0 then raise exception 'La función SM1 instalada no es compatible.'; end if;
   sm:=replace(sm,universo,$univ$
     (select distinct coalesce(nullif(z->>'aoi',''),z->>'id_ao') k
       from jsonb_array_elements(poi_prueba.corte_mensual_base(per,m,ambito)->'aos') z
      union select distinct coalesce(nullif(x.aoi_codigo,''),x.id_ao) k from poi_prueba.ao x
       where x.periodo=per and x.centro_costo=ambito and poi_prueba.corte_mensual_base(per,m,ambito) is null)
$univ$);
   sm:=replace(sm,valida,$check$
    (case when poi_prueba.corte_mensual_base(per,m,ambito) is not null then
       not exists(select from jsonb_array_elements(poi_prueba.corte_mensual_base(per,m,ambito)->'aos') z
        where coalesce(nullif(z->>'aoi',''),z->>'id_ao')=a)
      else not exists(select 1 from poi_prueba.ao x where x.periodo=per and x.centro_costo=ambito and coalesce(nullif(x.aoi_codigo,''),x.id_ao)=a) end)
$check$);
   execute replace(sm,nodos,'datos:=coalesce(poi_prueba.corte_mensual_base(per,m,ambito),poi_prueba.datos_ext(poi_prueba.datos(s,ambito,per),ambito,per));');
 end if;
end $inst$;
revoke all on function poi_prueba.corte_mensual_api(jsonb,text,text,integer,jsonb),poi_prueba.corte_mensual_base(integer,integer,text) from public;
do $acl$
declare r text;
begin
 foreach r in array ARRAY['anon','authenticated'] loop
  if exists(select from pg_roles where rolname=r) then
   execute format('revoke all on poi_prueba.corte_mensual,poi_prueba.corte_mensual_uo,poi_prueba.corte_mensual_evento from %I',r);
   execute format('revoke all on function poi_prueba.corte_mensual_api(jsonb,text,text,integer,jsonb),poi_prueba.corte_mensual_base(integer,integer,text) from %I',r);
  end if;
 end loop;
end $acl$;
commit;
