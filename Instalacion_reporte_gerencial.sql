begin;
-- Exclusivamente POI-prueba. Requiere SM1 con metas por contribución y roles nominales.
do $validar$
begin
  if to_regprocedure('poi_prueba.sm1_meta_mes(jsonb,text[],text,integer)') is null then
    raise exception 'Aplica primero Instalacion_metas_contribucion_sm1.sql.';
  end if;
end $validar$;
-- Reporte gerencial de solo lectura. Reutiliza el cálculo aprobado de SM1.
create or replace function poi_prueba.reporte_gerencial(per int, centro text, institucional boolean, mes_solicitado text)
returns jsonb language plpgsql stable set search_path to pg_catalog as $ger$
declare
  v_mes int; corte poi_prueba.siaf_corte; fecha date; mes_siaf int;
  fis jsonb; fin jsonb; version_arch jsonb; metadata jsonb;
begin
  if per is null or not exists(select 1 from poi_prueba.periodo p where p.anio_ini=per) then
    perform poi_prueba.falla('Selecciona un periodo del POI disponible.');
  end if;
  if not institucional and coalesce(centro,'')='' then perform poi_prueba.falla('Selecciona un centro autorizado.'); end if;
  select * into corte from poi_prueba.siaf_corte c where c.anio=per;
  fecha:=(corte.corte at time zone 'America/Lima')::date;
  if extract(year from fecha)=per then mes_siaf:=extract(month from fecha)::int; end if;
  if coalesce(mes_solicitado,'')='' then
    v_mes:=coalesce(mes_siaf,(select max(f.mes) from poi_prueba.sm1_ficha f
      where f.periodo=per and (institucional or f.cc=centro)),
      case when extract(year from (now() at time zone 'America/Lima'))=per then extract(month from (now() at time zone 'America/Lima'))::int else 1 end);
  elsif mes_solicitado ~ '^([1-9]|1[0-2])$' then v_mes:=mes_solicitado::int;
  else perform poi_prueba.falla('Mes de corte inválido.'); end if;

  select jsonb_build_object('nombre',v.nombre,'etapa',v.etapa,'fecha',v.creada)
    into version_arch from poi_prueba.version v where v.periodo=per order by v.id desc limit 1;
  select jsonb_build_object('nombre',p.nombre,'estado',p.estado,'versionArchivada',version_arch,
    'ultimaAO',(select max(a.actualizado) from poi_prueba.ao a where a.periodo=per and (institucional or a.centro_costo=centro)))
    into metadata from poi_prueba.periodo p where p.anio_ini=per;

  with amb as materialized (
    select a.*,coalesce(nullif(a.aoi_codigo,''),a.id_ao) ficha from poi_prueba.ao a
    where a.periodo=per and (institucional or a.centro_costo=centro)
  ), grupo as (
    select a.centro_costo cc,a.ficha,
      min(coalesce(nullif(a.nombre_ao,''),a.finalidad,a.ficha)) nombre,
      min(coalesce(nullif(a.pa_um,''),a.unidad_medida)) um,
      jsonb_agg(jsonb_build_object('id_ao',a.id_ao,'aoi',a.aoi_codigo,'pa_m',a.pa_m,
       'pa_um',coalesce(a.pa_um,''),'unidad_medida',a.unidad_medida,'pa_repr',a.pa_repr)) aos
    from amb a group by a.centro_costo,a.ficha
  ), tareas as (
    select a.centro_costo cc,a.ficha,jsonb_agg(jsonb_build_object('id_ao',t.id_ao,'codigo',t.codigo,'um',t.um,
      'propio',t.propio,'repr',t.repr,'y',jsonb_build_object(per::text,t.m_a1))) items
    from amb a join poi_prueba.pm2_tarea t on t.id_ao=a.id_ao and t.periodo=per and t.centro_costo=a.centro_costo
    where upper(t.estado)<>'ELIMINADA' group by a.centro_costo,a.ficha
  ), nodos as materialized (
    select g.cc,g.ficha,coalesce(nullif(x.nombre,''),g.nombre) nombre,coalesce(nullif(x.unidad_medida,''),g.um) um,
      poi_prueba.sm1_nodos(jsonb_build_object('aos',g.aos,'tareas',coalesce(t.items,'[]'),'aoi',
        case when x.codigo is null then '[]'::jsonb else jsonb_build_array(to_jsonb(x)) end),g.ficha,per) js
    from grupo g left join tareas t using(cc,ficha)
    left join poi_prueba.aoi x on x.periodo=per and x.centro_costo=g.cc and x.codigo=g.ficha
  ), directo as materialized (
    select n.*,poi_prueba.sm1_directos(n.js) d from nodos n
  ), fila as materialized (
    select n.cc,n.ficha,n.nombre,n.um,f.estado,f.sustento,f.medidas,
      poi_prueba.sm1_meta_mes(n.js,n.d,'aoi:'||n.ficha,v_mes-1) meta,
      case when f.estado='VALIDADO' then poi_prueba.sm1_ejecutado(n.js,n.d,f.validado,'aoi:'||n.ficha) end avance,
      case when prev.estado='VALIDADO' then poi_prueba.sm1_meta_mes(n.js,n.d,'aoi:'||n.ficha,v_mes-2) end meta_anterior,
      case when prev.estado='VALIDADO' then poi_prueba.sm1_ejecutado(n.js,n.d,prev.validado,'aoi:'||n.ficha) end avance_anterior
    from directo n left join poi_prueba.sm1_ficha f on f.periodo=per and f.cc=n.cc and f.aoi=n.ficha and f.mes=v_mes
    left join poi_prueba.sm1_ficha prev on prev.periodo=per and prev.cc=n.cc and prev.aoi=n.ficha and prev.mes=v_mes-1
  )
  select coalesce(jsonb_agg(jsonb_build_object('cc',r.cc,'aoi',r.ficha,'nombre',r.nombre,'um',r.um,'estado',r.estado,
    'meta',r.meta,'avance',r.avance,'metaAnterior',r.meta_anterior,'avanceAnterior',r.avance_anterior,
    'sustento',case when r.avance<r.meta and r.meta>0 then r.sustento end,
    'medidas',case when r.avance<r.meta and r.meta>0 then r.medidas end) order by r.cc,r.ficha),'[]')
  into fis from fila r;

  if mes_siaf is null then
    fin:=jsonb_build_object('estado','sin_corte','unidades','[]'::jsonb);
  elsif mes_siaf<>v_mes then
    fin:=jsonb_build_object('estado','otro_mes','unidades','[]'::jsonb);
  else
    with mapa as materialized (
      select ltrim(a.sec_func_2027,'0') sf,
        case when count(distinct nullif(a.centro_costo,''))=1 and bool_and(coalesce(a.centro_costo,'')<>'')
          then min(a.centro_costo) end cc
      from poi_prueba.ao a where a.periodo=per and a.sec_func_2027 ~ '^[0-9]+$'
      group by 1
    ), program as (
      select ltrim(a.sec_func_2027,'0') sf,
        case when coalesce(r.rubro,'')='' then 0 when r.rubro ~ '^[0-9]{1,6}$' then r.rubro::int end rb,
        r.clasificador cl,
        case when count(*)=count(z.valor) and bool_and(r.centro_costo is not distinct from a.centro_costo)
          then sum(z.valor) end prg
      from poi_prueba.pm3_recurso r join poi_prueba.ao a on a.id_ao=r.id_ao and a.periodo=per
      join mapa m on m.sf=ltrim(a.sec_func_2027,'0') and m.cc=a.centro_costo
      cross join lateral (
        select case when count(*)=count(r.m_a1[i]) then sum(r.m_a1[i]) end valor
        from generate_series(1,v_mes) i
      ) z
      where r.periodo=per and r.estado='ACTIVA' and (institucional or a.centro_costo=centro)
      group by 1,2,3
    ), serie as (
      select m.cc,s.pim,s.comp,z.dev,p.prg,
        fecha=(date_trunc('month',fecha::timestamp)+interval '1 month - 1 day')::date
          and m.cc is not null and z.dev is not null and p.prg is not null pareada
      from poi_prueba.siaf s left join mapa m on m.sf=s.sec_func
      left join program p on s.sec_func=p.sf and s.rubro=p.rb and s.clasificador=p.cl
      cross join lateral (
        select case when count(*)=count(s.dev[i]) then sum(s.dev[i]) end dev from generate_series(1,v_mes) i
      ) z
      where s.anio=per and (institucional or m.cc=centro)
    ), uo as (
      select s.cc,count(*) partidas,count(*) filter(where s.pareada) comparadas,
        case when count(s.pim)=count(*) and count(s.dev)=count(*) then sum(s.pim) end pim,
        case when count(s.dev)=count(*) then sum(s.dev) end dev,
        case when count(s.comp)=count(*) and count(s.dev)=count(*) then sum(s.comp)-sum(s.dev) end pendiente,
        sum(s.dev) filter(where s.pareada) dev_par,
        sum(s.prg) filter(where s.pareada) prg_par
      from serie s group by s.cc
    )
    select jsonb_build_object('estado','disponible',
      'finMes',fecha=(date_trunc('month',fecha::timestamp)+interval '1 month - 1 day')::date,
      'unidades',coalesce(jsonb_agg(to_jsonb(u) order by u.cc),'[]'),
      'soloPA3',(select count(*) from program p where not exists(
        select 1 from poi_prueba.siaf f where f.anio=per and f.sec_func=p.sf and f.rubro=p.rb and f.clasificador=p.cl)))
    into fin from uo u;
  end if;
  return jsonb_build_object('ok',true,'periodo',per,'mes',v_mes,'ambito',case when institucional then null else centro end,
    'poi',metadata,'fisica',fis,'financiera',fin || jsonb_build_object('fecha',fecha,'cargado',corte.cargado,
      'mesSiaf',mes_siaf,'simulado',corte.simulado));
end $ger$;
revoke all on function poi_prueba.reporte_gerencial(int,text,boolean,text) from public;
do $acl$
declare r text;
begin
  for r in select rolname from pg_roles where rolname in ('anon','authenticated','service_role') loop
    execute format('revoke all on function poi_prueba.reporte_gerencial(int,text,boolean,text) from %I',r);
  end loop;
end $acl$;

-- Añade el módulo al router instalado sin sobrescribir otras funcionalidades.
do $parche$
declare ddl text:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
begin
  if strpos(ddl,$q$return poi_prueba.reporte_gerencial(per,cc,$q$)>0 then return; end if;
  if strpos(ddl,$q$if accion not in ('sm1Datos'$q$)=0 or strpos(ddl,$q$  if accion in ('sm1Datos','sm1Guardar','sm1Descargar') then$q$)=0 then
    raise exception 'El router instalado no coincide con los puntos de integración. No se aplicó el cambio.';
  end if;
  ddl:=replace(ddl,$q$if accion not in ('sm1Datos'$q$,$q$if accion not in ('reporteGerencial','sm1Datos'$q$);
  ddl:=replace(ddl,$q$  if accion in ('sm1Datos','sm1Guardar','sm1Descargar') then$q$,$q$  if accion='reporteGerencial' then
    if not v2 then perform poi_prueba.falla('El Reporte Gerencial requiere una cuenta nominal.'); end if;
    if (p->'institucional')='true'::jsonb and coalesce(rol_poi,'') not in ('ADMIN','JEFE_OPP','JEFE_UPO','JEFE_UP') then
      perform poi_prueba.falla('El consolidado institucional corresponde a los perfiles autorizados.');
    end if;
    return poi_prueba.reporte_gerencial(per,cc,coalesce((p->'institucional')='true'::jsonb,false),p->>'mes');
  end if;
  if accion in ('sm1Datos','sm1Guardar','sm1Descargar') then$q$);
  execute ddl;
end $parche$;
commit;
