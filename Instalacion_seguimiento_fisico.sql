BEGIN;
-- Instalar primero PR #6. Sin una ventana aprobada no se permiten escrituras.
create table poi_prueba.sm1_corte(
 periodo integer not null, mes integer not null check(mes between 1 and 12),
 abierto boolean not null default false, primary key(periodo,mes)
);
create unique index sm1_un_corte_abierto on poi_prueba.sm1_corte(periodo) where abierto;
create table poi_prueba.sm1_ficha(
 periodo integer not null, mes integer not null, cc text not null, aoi text not null,
 version integer not null, estado text not null check(estado in ('BORRADOR','REMITIDO','OBSERVADO','EN_CORRECCION','SUBSANADO','VALIDADO')),
 reportado jsonb not null, validado jsonb, sustento text not null, evidencia text not null,
 medidas text not null, observacion text not null, respuesta text not null, actualizado timestamptz not null default now(), actor text not null,
 primary key(periodo,mes,cc,aoi), foreign key(periodo,mes) references poi_prueba.sm1_corte(periodo,mes)
);
create table poi_prueba.sm1_pdf(
 periodo integer not null, mes integer not null, cc text not null, aoi text not null, version integer not null,
 archivo bytea not null check(octet_length(archivo) between 5 and 4194304),
 primary key(periodo,mes,cc,aoi,version)
);
create table poi_prueba.sm1_historial(
 periodo integer not null, mes integer not null, cc text not null, aoi text not null, version integer not null,
 evento text not null, registro jsonb not null, primary key(periodo,mes,cc,aoi,version)
);

create function poi_prueba.sm1_si(x text) returns boolean language sql immutable set search_path=pg_catalog as $$
 select lower(btrim(coalesce(x,''))) in ('si','sí','true','1','x')
$$;

-- Misma estructura PA2 que recibe el portal. Se reconstruye del lado servidor.
create function poi_prueba.sm1_nodos(datos jsonb, ficha text, per int) returns jsonb
language sql stable set search_path=pg_catalog as $$
 with aos as (
  select a from jsonb_array_elements(datos->'aos') a where coalesce(nullif(a->>'aoi',''),a->>'id_ao')=ficha
 ), cab as (
  select x from jsonb_array_elements(datos->'aoi') x where x->>'codigo'=ficha
 ), t as (
  select a->>'id_ao' ao, z, z->>'codigo' cod from aos, lateral jsonb_array_elements(datos->'tareas') z
   where z->>'id_ao'=a->>'id_ao'
 ), nodos as (
  select 'aoi:'||ficha id, null::text padre, true aplica, false propio,
   coalesce((select x->>'unidad_medida' from cab limit 1),(select coalesce(a->>'aoi_um',a->>'unidad_medida') from aos limit 1),'') um,
   (select coalesce(x->'y'->per::text,x->'pa_m') from cab limit 1) metas
  union all
  select 'seq:'||(a->>'id_ao'),'aoi:'||ficha,
   poi_prueba.sm1_si(a->>'pa_repr') or not exists(select 1 from aos s where poi_prueba.sm1_si(s.a->>'pa_repr')),
   false, coalesce(nullif(a->>'pa_um',''),a->>'unidad_medida',''),coalesce(a->'pa_y'->per::text,a->'pa_m') from aos
  union all
  select 'tar:'||ao||':'||cod,
   case when position('.' in cod)=0 or not exists(select 1 from t p where p.ao=t.ao and p.cod=regexp_replace(t.cod,'[.][^.]+$',''))
     then 'seq:'||ao else 'tar:'||ao||':'||regexp_replace(cod,'[.][^.]+$','') end,
   (position('.' in cod)=0 or exists(select 1 from t p where p.ao=t.ao and p.cod=regexp_replace(t.cod,'[.][^.]+$','')))
     and poi_prueba.sm1_si(case when z ? 'contribuye' then z->>'contribuye' else z->>'repr' end),
   poi_prueba.sm1_si(z->>'propio'), coalesce(z->>'um',''),z->'y'->per::text from t
 )
 select jsonb_object_agg(id,jsonb_build_object('padre',padre,'aplica',aplica,'propio',propio,
  'um',regexp_replace(poi_prueba.nnorm(regexp_replace(um,'^[0-9]+[ _-]+','')),'[_[:space:]]+',' ','g'),'metas',metas))
 from nodos
$$;

create function poi_prueba.sm1_metas(x jsonb) returns boolean language sql immutable set search_path=pg_catalog as $$
 select case when coalesce(jsonb_typeof(x),'')<>'array' then false
 else jsonb_array_length(x)=12 and not exists(select 1 from jsonb_array_elements_text(x) z
  where z is null or z !~ '^[0-9]+([.][0-9]+)?$') end
$$;

create function poi_prueba.sm1_directos(nodos jsonb) returns text[]
language sql immutable set search_path=pg_catalog as $$
 select coalesce(array_agg(p.key order by p.key),'{}') from jsonb_each(nodos) p
 where (p.value->>'propio')::boolean
 or not poi_prueba.sm1_metas(p.value->'metas')
 or coalesce(p.value->>'um','')=''
 or not exists (select 1 from jsonb_each(nodos) h where h.value->>'padre'=p.key and (h.value->>'aplica')::boolean)
 or exists (select 1 from jsonb_each(nodos) h where h.value->>'padre'=p.key and (h.value->>'aplica')::boolean
       and (h.value->>'um' is distinct from p.value->>'um' or not poi_prueba.sm1_metas(h.value->'metas')))
 or exists(
    select 1 from generate_series(0,11) m
    where case when poi_prueba.sm1_metas(p.value->'metas') then round((p.value->'metas'->>m)::numeric,2) end
       is distinct from (select sum(case when poi_prueba.sm1_metas(h.value->'metas') then round((h.value->'metas'->>m)::numeric,2) end)
           from jsonb_each(nodos) h where h.value->>'padre'=p.key and (h.value->>'aplica')::boolean))
$$;

-- Cantidad reportada en el nodo: suma exclusivamente hijos automáticos aplicables.
create function poi_prueba.sm1_ejecutado(nodos jsonb, directos text[], valores jsonb, id text) returns numeric
language plpgsql immutable set search_path=pg_catalog as $$
declare resultado numeric:=0; parte numeric; k text;
begin
 if id=any(directos) then return (valores->>id)::numeric; end if;
 for k in select h.key from jsonb_each(nodos) h where h.value->>'padre'=id and (h.value->>'aplica')::boolean loop
  parte:=poi_prueba.sm1_ejecutado(nodos,directos,valores,k);
  if parte is null then return null; end if;
  resultado:=resultado+parte;
 end loop;
 return round(resultado,2);
end $$;

create function poi_prueba.sm1_api(s jsonb, rol text, ambito text, per int, p jsonb) returns jsonb
language plpgsql set search_path=pg_catalog as $$
declare m int; abierta boolean; op text:=p->>'op'; a text:=p->>'ficha';
 f poi_prueba.sm1_ficha; actual int; proxima text; v jsonb:=p->'valores';
 just text:=btrim(coalesce(p->>'sustento','')); ev text:=btrim(coalesce(p->>'evidencia',''));
 med text:=btrim(coalesce(p->>'medidas','')); obs text:=btrim(coalesce(p->>'observacion',''));
 datos jsonb; nodos jsonb; requeridos text[]; hecho jsonb; fila jsonb; meta numeric; ejecutado numeric;
 resp text:=btrim(coalesce(p->>'respuesta','')); bin bytea; pdf_rev int;
 adjunto text:=nullif(p->>'pdf','');
begin
 if coalesce(ambito,'')='' or rol is null or per is null or coalesce(p->>'mes','') !~ '^([1-9]|1[0-2])$' then
   perform poi_prueba.falla('Selecciona un centro autorizado y un mes válido.');
 end if;
 m:=(p->>'mes')::integer;
 if not exists(select 1 from poi_prueba.periodo x where x.anio_ini=per) then perform poi_prueba.falla('Periodo no disponible.'); end if;
 select coalesce((select c.abierto from poi_prueba.sm1_corte c join poi_prueba.periodo x on x.anio_ini=c.periodo
                 where c.periodo=per and c.mes=m and x.estado<>'CERRADO' for share of c,x),false) into abierta;
 if p->>'accion'='sm1Datos' then
  return jsonb_build_object('ok',true,'abierto',abierta,'fichas',coalesce((
    select jsonb_agg(jsonb_build_object('aoi',g.k,'estado',f1.estado,'version',coalesce(f1.version,0),
      'sustento',f1.sustento,'evidencia',f1.evidencia,'medidas',f1.medidas,'observacion',f1.observacion,'respuesta',f1.respuesta,'actualizado',f1.actualizado,
      'tiene_pdf',exists(select 1 from poi_prueba.sm1_pdf d where d.periodo=per and d.mes=m and d.cc=ambito and d.aoi=g.k),
      'puede_editar', abierta and rol in ('ADMIN','UNIDAD') and (f1.estado is null or f1.estado in ('BORRADOR','OBSERVADO','EN_CORRECCION')),
      'puede_revisar', abierta and rol in ('ADMIN','SEC_UPO') and coalesce(f1.estado in ('REMITIDO','SUBSANADO') and f1.actor is distinct from s->>'u',false),
      'reportado',coalesce((select jsonb_object_agg(h.mes,h.reportado) from poi_prueba.sm1_ficha h
        where h.cc=ambito and h.periodo=per and h.aoi=g.k),'{}'),
      'validado',coalesce((select jsonb_object_agg(h.mes,h.validado) from poi_prueba.sm1_ficha h
        where h.cc=ambito and h.periodo=per and h.aoi=g.k and h.estado='VALIDADO'),'{}')
    ) order by g.k) from
    (select distinct coalesce(nullif(x.aoi_codigo,''),x.id_ao) k from poi_prueba.ao x where x.periodo=per and x.centro_costo=ambito) g
    left join poi_prueba.sm1_ficha f1 on f1.cc=ambito and f1.periodo=per and f1.mes=m and f1.aoi=g.k
   ),'[]'));
 end if;
 if not exists(select 1 from poi_prueba.ao x where x.periodo=per and x.centro_costo=ambito and coalesce(nullif(x.aoi_codigo,''),x.id_ao)=a) then
   perform poi_prueba.falla('Ficha no disponible en este ámbito.');
 end if;
 if p->>'accion'='sm1Descargar' then
   select d.archivo into bin from poi_prueba.sm1_pdf d where d.periodo=per and d.mes=m and d.cc=ambito and d.aoi=a order by d.version desc limit 1;
   if bin is null then perform poi_prueba.falla('No hay evidencia PDF disponible.'); end if;
   return jsonb_build_object('ok',true,'pdf',encode(bin,'base64'));
 end if;
 if p->>'accion' is distinct from 'sm1Guardar' or not abierta then perform poi_prueba.falla('El corte es de solo consulta.'); end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(per,m,ambito,a)::text,0));
 select * into f from poi_prueba.sm1_ficha x where x.periodo=per and x.mes=m and x.cc=ambito and x.aoi=a for update;
 actual:=coalesce(f.version,0);
 if coalesce(p->>'version','') !~ '^[0-9]{1,9}$' or (p->>'version')::integer<>actual then
   perform poi_prueba.falla('La ficha cambió. Vuelve a consultarla antes de guardar.');
 end if;
 if op in ('guardar','remitir') and rol in ('ADMIN','UNIDAD') and coalesce(f.estado,'BORRADOR') in ('BORRADOR','OBSERVADO','EN_CORRECCION') then
   if jsonb_typeof(v) is distinct from 'object' or length(just)>1800 or length(ev)>2500 or length(med)>1800 or length(resp)>600 then
     perform poi_prueba.falla('Revisa los valores y la longitud del sustento.');
   end if;
   datos:=poi_prueba.datos_ext(poi_prueba.datos(s,ambito,per),ambito,per);
   nodos:=poi_prueba.sm1_nodos(datos,a,per); requeridos:=poi_prueba.sm1_directos(nodos);
   if exists(select 1 from jsonb_each(v) q where not (q.key=any(requeridos)) or
       case when jsonb_typeof(q.value)='number' then (q.value::text)::numeric<0 or
         (q.value::text)::numeric>999999999999 or round((q.value::text)::numeric,2)<>(q.value::text)::numeric else true end) then
     perform poi_prueba.falla('Registra solo niveles directos, con números no negativos de hasta dos decimales.');
   end if;
   if adjunto is not null then
     if length(adjunto)>5592408 or adjunto !~ '^[A-Za-z0-9+/]+={0,2}$' or length(adjunto)%4<>0 then
       perform poi_prueba.falla('Adjunta un PDF de hasta 4 MiB.');
     end if;
     bin:=decode(adjunto,'base64');
     if octet_length(bin)<5 or octet_length(bin)>4194304 or substring(bin for 5)<>decode('255044462d','hex') then
       perform poi_prueba.falla('El archivo no tiene una cabecera PDF válida.');
     end if;
   end if;
   if op='remitir' then
     select max(d.version) into pdf_rev from poi_prueba.sm1_pdf d where d.periodo=per and d.mes=m and d.cc=ambito and d.aoi=a;
     if pdf_rev is null and bin is null then perform poi_prueba.falla('Adjunta el PDF de evidencia antes de remitir.'); end if;
     if cardinality(requeridos)=0 or not (v ?& requeridos) then
       perform poi_prueba.falla('Completa las ejecuciones directas. Registra cero cuando corresponda.');
     end if;
     if f.estado in ('OBSERVADO','EN_CORRECCION') and resp='' then
       perform poi_prueba.falla('Responde la observación antes de reenviar.');
     end if;
     ejecutado:=poi_prueba.sm1_ejecutado(nodos,requeridos,v,'aoi:'||a);
     if nodos->('aoi:'||a)->'metas'->>(m-1) ~ '^[0-9]+([.][0-9]+)?$' then
       meta:=(nodos->('aoi:'||a)->'metas'->>(m-1))::numeric;
     end if;
     if ejecutado is null then perform poi_prueba.falla('No hay una ejecución de actividad verificable.'); end if;
     if ejecutado is distinct from meta and (just='' or med='') then
       perform poi_prueba.falla('Explica la desviación y registra las medidas en SM4.');
     end if;
   end if;
   proxima:=case when op='remitir' then case when f.estado in ('OBSERVADO','EN_CORRECCION') then 'SUBSANADO' else 'REMITIDO' end
     when f.estado in ('OBSERVADO','EN_CORRECCION') then 'EN_CORRECCION' else 'BORRADOR' end;
   obs:=coalesce(f.observacion,''); hecho:=null;
 elsif op in ('observar','validar') and rol in ('ADMIN','SEC_UPO') and f.estado in ('REMITIDO','SUBSANADO') then
   if f.actor=s->>'u' then perform poi_prueba.falla('Otra cuenta debe revisar este envío.'); end if;
   if (op='observar' and (obs='' or length(obs)>600)) or (op='validar' and obs<>'') then
     perform poi_prueba.falla('Escribe la observación para devolver o déjala vacía para validar.');
   end if;
   resp:=case when op='observar' then '' else f.respuesta end;
   v:=f.reportado; just:=f.sustento; ev:=f.evidencia; med:=f.medidas;
   proxima:=case when op='observar' then 'OBSERVADO' else 'VALIDADO' end;
   hecho:=case when op='validar' then f.reportado else null end;
 else
   perform poi_prueba.falla('Tu rol o el estado actual no permiten esta acción.');
 end if;
 insert into poi_prueba.sm1_ficha as x(periodo,mes,cc,aoi,version,estado,reportado,validado,sustento,evidencia,medidas,observacion,respuesta,actor)
 values(per,m,ambito,a,actual+1,proxima,v,hecho,just,ev,med,obs,resp,s->>'u')
 on conflict(periodo,mes,cc,aoi) do update set version=excluded.version,estado=excluded.estado,reportado=excluded.reportado,
 validado=excluded.validado,sustento=excluded.sustento,evidencia=excluded.evidencia,medidas=excluded.medidas,
 observacion=excluded.observacion,respuesta=excluded.respuesta,actor=excluded.actor,actualizado=now() returning to_jsonb(x) into fila;
 if bin is not null then insert into poi_prueba.sm1_pdf values(per,m,ambito,a,actual+1,bin); end if;
 insert into poi_prueba.sm1_historial values(per,m,ambito,a,actual+1,op,fila);
 return jsonb_build_object('ok',true,'version',actual+1,'estado',proxima);
end $$;

revoke all on table poi_prueba.sm1_corte,poi_prueba.sm1_ficha,poi_prueba.sm1_historial,poi_prueba.sm1_pdf from public;
revoke all on function poi_prueba.sm1_api(jsonb,text,text,int,jsonb),poi_prueba.sm1_nodos(jsonb,text,int),
 poi_prueba.sm1_directos(jsonb),poi_prueba.sm1_ejecutado(jsonb,text[],jsonb,text),poi_prueba.sm1_metas(jsonb),poi_prueba.sm1_si(text) from public;
do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role'] loop
 if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on table poi_prueba.sm1_corte,poi_prueba.sm1_ficha,poi_prueba.sm1_historial,poi_prueba.sm1_pdf from %I',r);
   execute format('revoke all on function poi_prueba.sm1_api(jsonb,text,text,int,jsonb),poi_prueba.sm1_nodos(jsonb,text,int),poi_prueba.sm1_directos(jsonb),poi_prueba.sm1_ejecutado(jsonb,text[],jsonb,text),poi_prueba.sm1_metas(jsonb),poi_prueba.sm1_si(text) from %I',r);
 end if; end loop; end $$;
-- poi_prueba.api(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.api(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'poi_prueba', 'extensions', 'public'
AS $function$
declare accion text := coalesce(p ->> 'accion', ''); s jsonb; cc text; det text; r jsonb; per int; nue int; est text; perfil jsonb; rol_poi text; v2 boolean := poi_prueba.roles_habilitados();
begin
  if accion = 'ping' then insert into poi_prueba.latido(aos) select count(*) from poi_prueba.ao; return jsonb_build_object('ok', true, 'hora', now(), 'aos', (select count(*) from poi_prueba.ao)); end if;
  if accion = 'login' then return poi_prueba.login(p); end if;
  if accion = 'claveUnica' then
    if v2 then perform poi_prueba.falla('Usa una cuenta nominal.'); end if;
    if not exists (select 1 from poi_prueba.usuario where usuario = 'prueba.admin' and hash = poi_prueba.hash(usuario, coalesce(p ->> 'maestra', ''))) then return jsonb_build_object('ok', false, 'error', 'No autorizado.'); end if;
    if length(coalesce(p ->> 'clave', '')) < 10 then return jsonb_build_object('ok', false, 'error', 'La clave debe tener al menos 10 caracteres.'); end if;
    insert into poi_prueba.config(clave, valor) values ('clave_unica', poi_prueba.hash('clave-unica', p ->> 'clave')) on conflict (clave) do update set valor = excluded.valor;
    return jsonb_build_object('ok', true);
  end if;
  s := poi_prueba.sesion(p ->> 'token');
  if accion in ('cambiarClave', 'restablecerClave', 'nuevoPeriodo') then return jsonb_build_object('ok', false, 'error', 'No disponible en la copia de prueba.'); end if;
  if v2 then
    if s->>'iat_poi' is null or exists (
      select 1 from poi_prueba.rol_poi_usuario a
       where a.usuario=s->>'u' and extract(epoch from a.revision) > (s->>'iat_poi')::numeric
    ) then raise exception using errcode='PT401', message='Los permisos cambiaron. Vuelve a ingresar.'; end if;
    perfil := poi_prueba.roles_perfil(s->>'u');
    rol_poi := perfil->>'rol_poi';
    if accion not in ('sm1Datos','sm1Guardar','sm1Descargar') and not poi_prueba.roles_accion(rol_poi, accion, p->>'op') then
      perform poi_prueba.falla('Tu rol no permite esta operación.');
    end if;
    cc := poi_prueba.roles_centro(perfil, p->>'cc');
    -- Las funciones antiguas reciben un perfil interno; nunca se confía en un rol del cliente.
    s := s || jsonb_build_object('r',case when rol_poi='ADMIN' then 'OPP' else 'AREA' end,'cc',cc);
    if accion='usuarios' then return poi_prueba.roles_listar(); end if;
    if accion='guardarRol' then return poi_prueba.roles_guardar(s->>'u',p); end if;
    if accion='nmpAnexos' and rol_poi<>'ADMIN' and
       (not exists (select 1 from poi_prueba.nmp n where n.numero=p->>'numero' and n.centro_costo=cc)
        or exists (select 1 from poi_prueba.nmp n where n.numero=p->>'numero' and n.centro_costo is distinct from cc)) then
      perform poi_prueba.falla('La solicitud no pertenece al ámbito seleccionado.');
    end if;
  else
    cc := s ->> 'cc';
    if s ->> 'r' = 'OPP' then cc := poi_prueba.t(p ->> 'cc'); end if;
  end if;
  per := case when coalesce(p ->> 'periodo', '') ~ '^\d{4}$' then (p ->> 'periodo')::int else null end;
  if accion in ('sm1Datos','sm1Guardar','sm1Descargar') then
    if not v2 then perform poi_prueba.falla('Seguimiento físico no habilitado en la base.'); end if;
    return poi_prueba.sm1_api(s,rol_poi,cc,per,p);
  end if;
  perform set_config('poi_prueba.usuario', coalesce(s ->> 'u', ''), true), set_config('poi_prueba.accion', accion, true);
  if accion in ('guardarAO', 'guardarAOI', 'enviarNMP', 'enviarCert', 'enviarAlta') and coalesce(cc, '') = '' then perform poi_prueba.falla('Selecciona un centro de costo.'); end if;
  if accion = 'guardarAO' and s ->> 'r' <> 'OPP' then
    est := poi_prueba.registro_estado((select a.periodo from poi_prueba.ao a where a.id_ao = poi_prueba.t(p ->> 'id_ao')), cc);
    if est not in ('EN REGISTRO', 'OBSERVADO') then
      perform poi_prueba.falla('Tu registro está ' || lower(est) || ': no se puede modificar. Si necesitas corregir algo, pide a OPP que lo habilite.');
    end if;
  end if;
  case accion
    when 'datos' then
      r := poi_prueba.datos(s, cc, per);
      if s ->> 'r' = 'OPP' and coalesce(cc, '') = '' then r := r || jsonb_build_object('versiones', poi_prueba.versiones((r -> 'periodo' ->> 'anio_ini')::int)); end if;
      r := poi_prueba.altas_ext(poi_prueba.cert_ext(poi_prueba.datos_ext(r, cc, per), s, cc, per), s, cc, per);
      if v2 then
        if rol_poi<>'ADMIN' then r := r - 'cert_visto'; end if;
        r := r || jsonb_build_object('sesion',(r->'sesion') || jsonb_build_object('rol',rol_poi),
            'centros',perfil->'centros_poi','roles_v2',true,'sm1_disponible',true);
      end if;
      return r || jsonb_build_object('leido', now());
    when 'guardarAO'        then return poi_prueba.guardar_ao(s, cc, p);
    when 'guardarAOI'       then return poi_prueba.guardar_aoi(s, cc, p);
    when 'crearMeta'        then return poi_prueba.crear_meta(s, cc, p);
    when 'enviarNMP'        then return poi_prueba.enviar_nmp(s, cc, p);
    when 'resolverNMP'      then return poi_prueba.resolver_nmp(s, p);
    when 'nmpAnexos'        then return poi_prueba.nmp_anexos(s, p);
    when 'cargarAPM'        then return poi_prueba.cargar_apm(s, per, p);
    when 'cambiarClave'     then
      r := poi_prueba.cambiar_clave(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then perform poi_prueba.hist_evento(s ->> 'u', accion, null, null, 'Cambió su contraseña'); end if;
      return r;
    when 'restablecerClave' then
      r := poi_prueba.restablecer_clave(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then perform poi_prueba.hist_evento(s ->> 'u', accion, null, null, 'Restableció la contraseña del usuario ' || poi_prueba.t(p ->> 'usuario', 60)); end if;
      return r;
    when 'exportar'         then return poi_prueba.exportar(s, per);
    when 'usuarios'         then return poi_prueba.usuarios(s);
    when 'progDetalle'      then return poi_prueba.prog_detalle(s, per);
    when 'enviarCert'       then return poi_prueba.enviar_cert(s, cc, p);
    when 'resolverCert'     then return poi_prueba.resolver_cert(s, p);
    when 'enviarAlta'       then return poi_prueba.enviar_alta(s, cc, p);
    when 'resolverAlta'     then return poi_prueba.resolver_alta(s, p);
    when 'cerrarVersion'    then
      r := poi_prueba.cerrar_version(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then
        perform poi_prueba.hist_evento(s ->> 'u', accion, null, coalesce(per, poi_prueba.per_activo()),
          'Cerró la versión "' || poi_prueba.t(p ->> 'nombre', 120) || '" (' || coalesce(nullif(poi_prueba.t(p ->> 'etapa', 60), ''), 'Proyecto de ley') || ')');
      end if;
      return r;
    when 'nuevoPeriodo'     then
      r := poi_prueba.nuevo_periodo(s, p);
      if coalesce((r ->> 'ok')::boolean, false) then
        nue := (p ->> 'anio_ini')::int;
        update poi_prueba.ao n set prioridad = o.prioridad
          from poi_prueba.ao o where n.periodo = nue and o.periodo = nue - 1 and o.prioridad is not null
           and substr(n.id_ao, 5) = substr(o.id_ao, 5) and n.centro_costo = o.centro_costo;
        update poi_prueba.pm3_recurso n set item_codigo = o.item_codigo
          from poi_prueba.pm3_recurso o where n.periodo = nue and o.periodo = nue - 1 and o.item_codigo is not null
           and substr(n.id_rec, 5) = substr(o.id_rec, 5);
        perform poi_prueba.hist_evento(s ->> 'u', accion, null, nue,
          'Abrió el periodo ' || nue || '–' || (nue + 2) || ' (copió actividades y programación; cerró el periodo anterior)');
      end if;
      return r;
    when 'historial'        then
      if s ->> 'r' <> 'OPP' and coalesce(cc, '') = '' then perform poi_prueba.falla('Tu usuario no tiene centro de costo.'); end if;
      return poi_prueba.historial(s, cc, per, p);
    when 'seguimiento'      then return poi_prueba.seguimiento(s, cc, per, p);
    when 'segRecursos'      then return poi_prueba.seg_recursos(s, cc, per, p);
    when 'cargarSiaf'       then return poi_prueba.cargar_siaf(s, p);
    when 'cmn'              then return poi_prueba.cmn_vista(s, cc, per);
    when 'cargarCMN'        then return poi_prueba.cargar_cmn(s, per, p);
    when 'cmnPOI'           then return poi_prueba.cmn_poi(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'anexoB4'          then return poi_prueba.anexo_b4(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'contenidoMinimo'  then return poi_prueba.contenido_minimo(s, cc, coalesce(per, poi_prueba.per_activo()));
    when 'registro'         then return poi_prueba.registro_accion(s, cc, per, p);
    else perform poi_prueba.falla('Acción no reconocida.');
  end case;
  return null;
exception
  when sqlstate 'PT401' then
    return jsonb_build_object('ok', false, 'error', sqlerrm, 'relogin', true);
  when sqlstate 'PT400' then
    get stacked diagnostics det = pg_exception_detail;
    return jsonb_build_object('ok', false, 'error', sqlerrm)
        || case when coalesce(det, '') <> '' then jsonb_build_object('detalle', det::jsonb) else '{}'::jsonb end;
end $function$;

COMMIT;
