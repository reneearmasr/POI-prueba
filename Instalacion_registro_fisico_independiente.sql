-- Solo POI-prueba. Requiere Instalacion_corte_mensual.sql ya aplicada.
-- No abre cortes, no altera metas, no modifica ni reemplaza extractos SIAF.
begin;
do $upgrade$
declare
  corte text:=pg_get_functiondef('poi_prueba.corte_mensual_api(jsonb,text,text,integer,jsonb)'::regprocedure);
  router text:=pg_get_functiondef('poi_prueba.api(jsonb)'::regprocedure);
  temporal text;
  guardia text:=$g$and u.cc=(s->>'cc') and u.sm3 is not null and c.cierre is null$g$;
  nueva_guardia text:=$g$and u.cc=(s->>'cc') and c.cierre is null$g$;
  apertura text:=$b$      if not exists(select from poi_prueba.corte_mensual_uo x where x.periodo=per and x.mes=m and x.sm3 is not null) then
        perform poi_prueba.falla('Fija al menos un SM3 antes de abrir el registro. Las demás unidades seguirán bloqueadas hasta tener su SM3.');
      end if;
$b$;
  constancia text:=$c$if u.sm3 is null or u.constancia is not null then perform poi_prueba.falla('Se requiere SM3 y una constancia aún no registrada.'); end if;$c$;
begin
  if strpos(router,'-- CORTE_MENSUAL_V1')=0
     or strpos(corte,$t$x.sm3 is null or x.constancia is null$t$)=0 then
    raise exception 'Versión de corte mensual no compatible; no se cambió ninguna función.';
  end if;
  if strpos(corte,'-- SM1_INDEPENDIENTE_SM3')=0 then
    if strpos(corte,apertura)=0 or strpos(corte,constancia)=0 then
      raise exception 'No se reconoció la apertura/constancia; no se cambió ninguna función.';
    end if;
    corte:=replace(corte,apertura,E'      -- SM1_INDEPENDIENTE_SM3: la conciliación financiera sigue siendo obligatoria al consolidar.\n');
    corte:=replace(corte,constancia,$c$if u.constancia is not null then perform poi_prueba.falla('La constancia de esta unidad ya está registrada.'); end if;$c$);
    execute corte;
  end if;
  if strpos(router,'-- SM1_INDEPENDIENTE_SM3')=0 then
    temporal:=replace(router,guardia,nueva_guardia);
    if length(router)-length(temporal)<>3*(length(guardia)-length(nueva_guardia))
       or strpos(temporal,'El corte está consolidado o falta el SM3 de esta unidad.')=0 then
      raise exception 'El control de SM1 no coincide con la versión esperada; no se cambió ninguna función.';
    end if;
    router:=replace(temporal,'El corte está consolidado o falta el SM3 de esta unidad.',
      'El corte está consolidado o la unidad no forma parte de la meta congelada.');
    router:=replace(router,'-- CORTE_MENSUAL_V1',E'-- CORTE_MENSUAL_V1\n  -- SM1_INDEPENDIENTE_SM3');
    execute router;
  end if;
end
$upgrade$;
commit;
