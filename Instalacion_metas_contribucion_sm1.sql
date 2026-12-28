-- POI-prueba, después de Instalacion_seguimiento_fisico.sql.
-- Reemplaza reglas de SM1; conserva la programación, registros e historial.
begin;

create or replace function poi_prueba.sm1_nodos(datos jsonb, ficha text, per int) returns jsonb
language sql stable set search_path=pg_catalog as $$
 with aos as (
  select a from jsonb_array_elements(datos->'aos') a where coalesce(nullif(a->>'aoi',''),a->>'id_ao')=ficha
 ), cab as (
  select x from jsonb_array_elements(datos->'aoi') x where x->>'codigo'=ficha
 ), t as (
  select a->>'id_ao' ao, z, z->>'codigo' cod from aos, lateral jsonb_array_elements(datos->'tareas') z
   where z->>'id_ao'=a->>'id_ao' and not poi_prueba.sm1_si(z->>'eliminar')
 ), nodos as (
  select 'aoi:'||ficha id, null::text padre, true aplica, false propio,
   coalesce((select x->>'unidad_medida' from cab limit 1),(select coalesce(a->>'aoi_um',a->>'unidad_medida') from aos limit 1),'') um,
   (select coalesce(x->'y'->per::text,x->'pa_m') from cab limit 1) metas
  union all
  select 'seq:'||(a->>'id_ao'),'aoi:'||ficha,
   poi_prueba.sm1_si(a->>'pa_repr') or not exists(select 1 from aos s where poi_prueba.sm1_si(s.a->>'pa_repr')),
   false, coalesce(a->>'pa_um',a->>'unidad_medida',''),coalesce(a->'pa_y'->per::text,a->'pa_m') from aos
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

-- Devuelve solo los hijos que aportan al cálculo. En AOI pasa por las secuencias
-- únicamente para localizar tareas, sin contar metas directas de la secuencia.
create or replace function poi_prueba.sm1_hijos(nodos jsonb, id text) returns setof text
language sql immutable set search_path=pg_catalog as $$
 select h.key from jsonb_each(nodos) h
 where (h.value->>'aplica')::boolean and (
   (id not like 'aoi:%' and h.value->>'padre'=id)
   or (id like 'aoi:%' and (h.value->>'padre') like 'seq:%'
      and nodos->(h.value->>'padre')->>'padre'=id)
 )
$$;

create or replace function poi_prueba.sm1_directos(nodos jsonb) returns text[]
language sql immutable set search_path=pg_catalog as $$
 select coalesce(array_agg(p.key order by p.key),'{}') from jsonb_each(nodos) p
 where coalesce(p.value->>'um','')=''
 or not exists (select 1 from poi_prueba.sm1_hijos(nodos,p.key))
 or exists (select 1 from poi_prueba.sm1_hijos(nodos,p.key) h(k)
            where nodos->h.k->>'um' is distinct from p.value->>'um')
$$;

create or replace function poi_prueba.sm1_ejecutado(nodos jsonb, directos text[], valores jsonb, id text) returns numeric
language plpgsql immutable set search_path=pg_catalog as $$
declare resultado numeric:=0; parte numeric; k text;
begin
 if id=any(directos) then return (valores->>id)::numeric; end if;
 for k in select h from poi_prueba.sm1_hijos(nodos,id) h loop
  parte:=poi_prueba.sm1_ejecutado(nodos,directos,valores,k);
  if parte is null then return null; end if;
  resultado:=resultado+parte;
 end loop;
 return round(resultado,2);
end $$;

-- Una meta no informada no se convierte en cero ni se reemplaza por la cabecera.
create or replace function poi_prueba.sm1_meta_mes(nodos jsonb, directos text[], id text, mes int) returns numeric
language plpgsql immutable set search_path=pg_catalog as $$
declare resultado numeric:=0; parte numeric; k text; dato text;
begin
 if id=any(directos) then
   dato:=nodos->id->'metas'->>mes;
   if dato ~ '^[0-9]+([.][0-9]+)?$' then return dato::numeric; end if;
   return null;
 end if;
 for k in select h from poi_prueba.sm1_hijos(nodos,id) h loop
   parte:=poi_prueba.sm1_meta_mes(nodos,directos,k,mes);
   if parte is null then return null; end if;
   resultado:=resultado+round(parte,2);
 end loop;
 return resultado;
end $$;

create or replace function poi_prueba.sm1_api(s jsonb, rol text, ambito text, per int, p jsonb) returns jsonb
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
  return jsonb_build_object('ok',true,'abierto',abierta,'metas_contribucion',true,'fichas',coalesce((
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
     meta:=poi_prueba.sm1_meta_mes(nodos,requeridos,'aoi:'||a,m-1);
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

revoke all on function poi_prueba.sm1_hijos(jsonb,text), poi_prueba.sm1_meta_mes(jsonb,text[],text,int) from public;
commit;
