begin;
-- Exclusivamente base POI-prueba. No modifica metas al instalar.
-- Guarda lotes PA2. Los lotes que afectan una programación remitida solo quedan en revisión.
create or replace function poi_prueba.pa2_lote_contar(filas jsonb, nivel int, um_padre text, periodos text[])
returns int language plpgsql set search_path to pg_catalog as $pa2$
declare f jsonb; n int:=0; um text; y jsonb; v jsonb; k text;
begin
  if jsonb_typeof(filas) is distinct from 'array' then raise exception using errcode='PT400', message='Lista de filas no válida.'; end if;
  if jsonb_array_length(filas)>60 or (nivel>2 and jsonb_array_length(filas)>0) then
    raise exception using errcode='PT400', message='El lote excede los niveles o filas permitidos.';
  end if;
  for f in select value from jsonb_array_elements(filas) loop
    um:=btrim(f->>'um');
    if jsonb_typeof(f->'nombre') is distinct from 'string' or length(btrim(f->>'nombre')) not between 1 and 250
       or jsonb_typeof(f->'um') is distinct from 'string' or length(um) not between 1 and 60 then
      raise exception using errcode='PT400', message='Completa el nombre y la unidad de medida de cada fila.';
    end if;
    if nivel>0 then
      if jsonb_typeof(f->'repr') is distinct from 'boolean' or jsonb_typeof(f->'acum') is distinct from 'boolean'
         or jsonb_typeof(f->'y') is distinct from 'object' then raise exception using errcode='PT400', message='Datos de meta física no válidos.'; end if;
      if (f->>'repr')::boolean and
         (um_padre is null or upper(regexp_replace(regexp_replace(um,'^\d+[ _-]+','','g'),'[_[:space:]]+',' ','g'))
         is distinct from upper(regexp_replace(regexp_replace(btrim(um_padre),'^\d+[ _-]+','','g'),'[_[:space:]]+',' ','g'))) then
        raise exception using errcode='PT400', message='Una fila que contribuye debe usar la misma unidad de medida de su nivel superior.';
      end if;
      if not (f->'y' ?& periodos) then raise exception using errcode='PT400', message='Completa los tres años de metas.'; end if;
      for k,y in select key,value from jsonb_each(f->'y') loop
        if not (k=any(periodos)) or jsonb_typeof(y) is distinct from 'array' then raise exception using errcode='PT400', message='Periodo de metas inválido.'; end if;
        if jsonb_array_length(y)<>12 then raise exception using errcode='PT400', message='Indica 12 metas mensuales por año.'; end if;
        for v in select value from jsonb_array_elements(y) loop
          if jsonb_typeof(v)<>'number' then raise exception using errcode='PT400', message='Usa metas numéricas no negativas.'; end if;
          if (v::text)::numeric<0 or scale((v::text)::numeric)>2 or (v::text)::numeric>999999999 then
            raise exception using errcode='PT400', message='Usa metas no negativas de hasta dos decimales.';
          end if;
        end loop;
      end loop;
    end if;
    n:=n+1+poi_prueba.pa2_lote_contar(f->'hijos',nivel+1,um,periodos);
    if n>60 then raise exception using errcode='PT400', message='Agrega como máximo 60 filas por lote.'; end if;
  end loop;
  return n;
end $pa2$;

create table if not exists poi_prueba.pa2_lote_revision(
  id bigint generated always as identity primary key,
  periodo int not null, centro text not null, aoi text not null,
  nivel text not null check (nivel in ('secuencia','tarea','accion')), id_ao text, padre text,
  filas jsonb not null, estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE','CONFORME','OBSERVADO')),
  actor text not null, fecha timestamptz not null default now(),
  revisor text, fecha_revision timestamptz, comentario text
);
create index if not exists pa2_lote_revision_ambito on poi_prueba.pa2_lote_revision(periodo,centro,aoi,id desc);
alter table poi_prueba.pa2_lote_revision enable row level security;
revoke all on poi_prueba.pa2_lote_revision from public;

create or replace function poi_prueba.pa2_lote_insertar(s jsonb, cc text, per int, aoi text, nivel int, id_ao text, padre text, filas jsonb)
returns void language plpgsql set search_path to pg_catalog as $pa2$
declare f jsonb; a text:=id_ao; id_base text; id_nuevo text; codigo_nuevo text; ks text[]:=poi_prueba.ys(per);
        n bigint; an jsonb; m1 numeric[]; m2 numeric[]; m3 numeric[]; acum boolean;
begin
  for f in select value from jsonb_array_elements(filas) loop
    if nivel=0 then
      id_base:=poi_prueba.crear_meta(s,cc,jsonb_build_object('aoi',aoi,'nombre',btrim(f->>'nombre'),'unidad_medida',btrim(f->>'um')))->>'id_ao';
      if id_base is null then raise exception using errcode='PT400', message='La secuencia no se creó.'; end if;
      perform poi_prueba.pa2_lote_insertar(s,cc,per,aoi,1,id_base,null,f->'hijos');
    else
      select greatest(coalesce(max(case when t.codigo ~ '^\d+(\.\d+)*$' then substring(t.codigo from '[0-9]+$')::bigint end),0),
        coalesce((select max(case when (h.fila->>'codigo') ~ '^\d+(\.\d+)*$' then substring(h.fila->>'codigo' from '[0-9]+$')::bigint end)
          from poi_prueba.alta h where h.id_ao=a and h.tipo='TAREA' and h.estado in ('ENVIADO','OBSERVADO') and poi_prueba.padre(h.fila->>'codigo')=coalesce(padre,'')),0))+1
        into n from poi_prueba.pm2_tarea t where t.id_ao=a and poi_prueba.padre(t.codigo)=coalesce(padre,'');
      codigo_nuevo:=case when nivel=1 then n::text else padre||'.'||n end;
      select coalesce(max(substring(t.id_tarea from '-T([0-9]+)$')::bigint),0)+1 into n from poi_prueba.pm2_tarea t where t.id_ao=a;
      id_nuevo:=a||'-T'||lpad(n::text,greatest(2,length(n::text)),'0');
      an:=poi_prueba.anios(f->'y','Meta de '||codigo_nuevo,ks);
      m1:=poi_prueba.arr(an->'1'); m2:=poi_prueba.arr(an->'2'); m3:=poi_prueba.arr(an->'3'); acum:=(f->>'acum')::boolean;
      insert into poi_prueba.pm2_tarea(id_tarea,id_ao,centro_costo,codigo,nombre,repr,acum,um,m_a1,m_a2,m_a3,
        total_a1,total_a2,total_a3,estado,origen,actualizado,actualizado_por,propio,periodo)
      values(id_nuevo,a,cc,codigo_nuevo,btrim(f->>'nombre'),(f->>'repr')::boolean,acum,btrim(f->>'um'),m1,m2,m3,
        poi_prueba.tot(m1,acum),poi_prueba.tot(m2,acum),poi_prueba.tot(m3,acum),'ACTIVA','Portal',now(),s->>'u',false,per);
      if nivel=1 then
        perform poi_prueba.pa2_lote_insertar(s,cc,per,aoi,2,a,codigo_nuevo,f->'hijos');
      end if;
    end if;
  end loop;
end $pa2$;

create or replace function poi_prueba.pa2_lote_api(s jsonb, rol text, cc text, per int, p jsonb)
returns jsonb language plpgsql set search_path to pg_catalog as $pa2$
declare op text:=p->>'accion'; ao_codigo text:=btrim(p->>'aoi'); modo text:=p->>'nivel';
  sec_id text:=nullif(btrim(p->>'id_ao'),''); padre_codigo text:=nullif(btrim(p->>'padre'),'');
  nivel int; cuenta int; um text; est text; id_lote bigint; sig text; nota text; res jsonb;
  centro_estado text; estado_periodo text; ao_base poi_prueba.ao;
begin
  if coalesce(cc,'')='' or per is null or coalesce(ao_codigo,'')='' then raise exception using errcode='PT400', message='Selecciona una actividad y un ámbito válidos.'; end if;
  if coalesce(rol,'') not in ('UNIDAD','SEC_UPO') then raise exception using errcode='PT400', message='Tu rol no permite esta operación.'; end if;
  if not exists(select 1 from poi_prueba.aoi a where a.periodo=per and a.centro_costo=cc and a.codigo=ao_codigo) then
    raise exception using errcode='PT400', message='La actividad no pertenece al ámbito seleccionado.';
  end if;
  if op='pa2AltasRevision' then
    select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc),'[]') into res from (
      select * from poi_prueba.pa2_lote_revision v where v.periodo=per and v.centro=cc and v.aoi=ao_codigo
      and (rol='SEC_UPO' or v.actor=s->>'u') order by (v.estado='PENDIENTE') desc,v.id desc limit 40
    ) l;
    return jsonb_build_object('ok',true,'lotes',res);
  end if;
  select estado into estado_periodo from poi_prueba.periodo where anio_ini=per for share;
  if estado_periodo is distinct from 'ACTIVO' then raise exception using errcode='PT400', message='Periodo no editable: solo consulta.'; end if;
  if op='pa2ResolverLote' then
    if rol<>'SEC_UPO' or coalesce(p->>'id','') !~ '^[1-9][0-9]{0,17}$' then raise exception using errcode='PT400', message='La revisión corresponde a UPO.'; end if;
    sig:=p->>'estado'; nota:=btrim(coalesce(p->>'comentario',''));
    if coalesce(sig,'') not in ('CONFORME','OBSERVADO') or length(nota)>500 or (sig='OBSERVADO' and nota='') then
      raise exception using errcode='PT400', message='Indica el resultado y el motivo de la observación.';
    end if;
    update poi_prueba.pa2_lote_revision set estado=sig,revisor=s->>'u',fecha_revision=now(),comentario=nullif(nota,'')
    where id=(p->>'id')::bigint and periodo=per and centro=cc and aoi=ao_codigo and estado='PENDIENTE' and actor is distinct from s->>'u';
    if not found then raise exception using errcode='PT400', message='El lote ya fue revisado o no pertenece a tu ámbito.'; end if;
    return jsonb_build_object('ok',true);
  end if;
  if op is distinct from 'pa2AltaLote' or rol<>'UNIDAD' then raise exception using errcode='PT400', message='Solo la unidad puede presentar altas en su ámbito.'; end if;
  if octet_length((p->'filas')::text)>100000 then raise exception using errcode='PT400', message='El lote excede el tamaño permitido.'; end if;
  perform pg_advisory_xact_lock(hashtext('poi_prueba.pa2_lote'),per);
  select r.estado into centro_estado from poi_prueba.registro_cc r where r.periodo=per and r.centro_costo=cc for update;
  est:=coalesce(centro_estado,'EN REGISTRO');
  if est not in ('EN REGISTRO','OBSERVADO','ENVIADO','VALIDADO') then raise exception using errcode='PT400', message='Este registro solo admite consultas.'; end if;
  if p->>'destino' is distinct from (case when est in ('ENVIADO','VALIDADO') then 'REVISION' else 'EDICION' end) then
    raise exception using errcode='PT400', message='Cambió el estado del registro. Recarga la página antes de continuar.';
  end if;
  nivel:=case modo when 'secuencia' then 0 when 'tarea' then 1 when 'accion' then 2 end;
  if nivel is null or (nivel=0 and (sec_id is not null or padre_codigo is not null))
     or (nivel=1 and padre_codigo is not null) or (nivel=2 and coalesce(padre_codigo,'') !~ '^\d+$') then raise exception using errcode='PT400', message='Jerarquía no válida.'; end if;
  if nivel>0 then
    select * into ao_base from poi_prueba.ao a where a.id_ao=sec_id and a.periodo=per and a.centro_costo=cc and a.aoi_codigo=ao_codigo for update;
    if not found then raise exception using errcode='PT400', message='La secuencia no pertenece a la actividad.'; end if;
    um:=coalesce(nullif(ao_base.pa_um,''),ao_base.unidad_medida);
  end if;
  if nivel=2 then
    select t.um into um from poi_prueba.pm2_tarea t where t.id_ao=sec_id and t.periodo=per and t.centro_costo=cc and t.codigo=padre_codigo and t.estado='ACTIVA' for update;
    if not found then raise exception using errcode='PT400', message='La acción requiere una tarea padre de la secuencia seleccionada.'; end if;
  end if;
  cuenta:=poi_prueba.pa2_lote_contar(p->'filas',nivel,um,poi_prueba.ys(per));
  if cuenta=0 then raise exception using errcode='PT400', message='Agrega al menos una fila.'; end if;
  if est in ('ENVIADO','VALIDADO') then
    if exists(select 1 from poi_prueba.pa2_lote_revision l where l.periodo=per and l.centro=cc and l.aoi=ao_codigo
      and l.nivel=modo and l.id_ao is not distinct from sec_id and l.padre is not distinct from padre_codigo
      and l.filas=p->'filas' and l.estado='PENDIENTE' and l.actor=s->>'u') then
      raise exception using errcode='PT400', message='Ya existe una solicitud pendiente con estas mismas filas.';
    end if;
    insert into poi_prueba.pa2_lote_revision(periodo,centro,aoi,nivel,id_ao,padre,filas,actor)
    values(per,cc,ao_codigo,modo,sec_id,padre_codigo,p->'filas',s->>'u') returning id into id_lote;
    return jsonb_build_object('ok',true,'filas',cuenta,'remitido',true,'id',id_lote);
  end if;
  if nivel=0 and per is distinct from poi_prueba.per_activo() then raise exception using errcode='PT400', message='Solo puedes crear secuencias en el periodo activo principal.'; end if;
  perform poi_prueba.pa2_lote_insertar(s,cc,per,ao_codigo,nivel,sec_id,padre_codigo,p->'filas');
  perform poi_prueba.hist_evento(s->>'u','pa2AltaLote',cc,per,'Agregó '||cuenta||' fila(s) nuevas al PA2 de '||ao_codigo);
  return jsonb_build_object('ok',true,'filas',cuenta,'remitido',false);
end $pa2$;
revoke all on function poi_prueba.pa2_lote_api(jsonb,text,text,int,jsonb), poi_prueba.pa2_lote_contar(jsonb,int,text,text[]), poi_prueba.pa2_lote_insertar(jsonb,text,int,text,int,text,text,jsonb) from public;
do $acl$
declare r text;
begin
  for r in select rolname from pg_roles where rolname in ('anon','authenticated','service_role') loop
    execute format('revoke all on poi_prueba.pa2_lote_revision from %I',r);
    execute format('revoke all on function poi_prueba.pa2_lote_api(jsonb,text,text,int,jsonb), poi_prueba.pa2_lote_contar(jsonb,int,text,text[]), poi_prueba.pa2_lote_insertar(jsonb,text,int,text,int,text,text,jsonb) from %I',r);
  end loop;
end $acl$;

-- Añade solo las tres operaciones al router instalado. Ante diferencias incompatibles, revierte todo.
do $parche$
declare
  ddl text:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
  permiso_anterior constant text:=$q$'sm1Datos','sm1Guardar','sm1Descargar','contribucionDatos','contribucionGuardar') and not poi_prueba.roles_accion($q$;
  permiso_nuevo constant text:=$q$'sm1Datos','sm1Guardar','sm1Descargar','contribucionDatos','contribucionGuardar','pa2AltaLote','pa2AltasRevision','pa2ResolverLote') and not poi_prueba.roles_accion($q$;
begin
  if strpos(ddl,$q$poi_prueba.pa2_lote_api(s,rol_poi,cc,per,p)$q$)>0 then return; end if;
  -- Se conserva el prefijo completo de excepciones (p. ej. reporteGerencial) y la llamada existente a roles_accion.
  if length(ddl)-length(replace(ddl,permiso_anterior,''))<>length(permiso_anterior)
      or strpos(ddl,$q$  perform set_config('poi_prueba.usuario', coalesce(s ->> 'u', ''), true), set_config('poi_prueba.accion', accion, true);$q$)=0
      or strpos(ddl,$q$'crear_usuario_disponible',rol_poi='ADMIN');$q$)=0 then
    raise exception 'El router instalado no es compatible. No se aplicó el cambio.';
  end if;
  ddl:=replace(ddl,permiso_anterior,permiso_nuevo);
  ddl:=replace(ddl,$q$  perform set_config('poi_prueba.usuario', coalesce(s ->> 'u', ''), true), set_config('poi_prueba.accion', accion, true);$q$,$q$  if accion in ('pa2AltaLote','pa2AltasRevision','pa2ResolverLote') then
    if not v2 then perform poi_prueba.falla('Las altas PA2 requieren una cuenta nominal.'); end if;
    perform set_config('poi_prueba.usuario',coalesce(s->>'u',''),true), set_config('poi_prueba.accion',accion,true);
    return poi_prueba.pa2_lote_api(s,rol_poi,cc,per,p);
  end if;
  if accion='enviarAlta' and upper(poi_prueba.t(p->>'tipo',10))='TAREA' then
    perform poi_prueba.falla('Usa el alta múltiple del PA2; si ya fue remitido, UPO revisará la solicitud.');
  end if;
  perform set_config('poi_prueba.usuario', coalesce(s ->> 'u', ''), true), set_config('poi_prueba.accion', accion, true);$q$);
  ddl:=replace(ddl,$q$'crear_usuario_disponible',rol_poi='ADMIN');$q$,$q$'crear_usuario_disponible',rol_poi='ADMIN','pa2_lotes',true);$q$);
  execute ddl;
end $parche$;
commit;
