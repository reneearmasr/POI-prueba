-- Solo POI-prueba. Ejecutar después de las migraciones SM2 multimes y aplicación.
-- No modifica folios, metas, ejecuciones ni cortes. La fecha simulada inicia sin valor.
begin;

create table if not exists poi_prueba.sm2_reloj_prueba (
 unico boolean primary key default true check (unico),
 fecha_simulada date
);
alter table poi_prueba.sm2_reloj_prueba enable row level security;
revoke all on poi_prueba.sm2_reloj_prueba from public, anon, authenticated, service_role;

create or replace function poi_prueba.sm2_fecha_control()
returns date language sql volatile set search_path=pg_catalog as $f$
 select coalesce((select fecha_simulada from poi_prueba.sm2_reloj_prueba where unico),
                 (clock_timestamp() at time zone 'America/Lima')::date)
$f$;

create or replace function poi_prueba.sm2_ventana(fecha date, ejercicio int)
returns jsonb language sql immutable set search_path=pg_catalog as $f$
 select jsonb_build_object(
  'fecha',fecha,
  'abierta',extract(year from fecha)=ejercicio and extract(day from fecha) between 20 and 25,
  'mes_minimo',case when extract(year from fecha)=ejercicio then extract(month from fecha)::int end,
  'proxima_apertura',case
   when ejercicio>extract(year from fecha) then make_date(ejercicio,1,20)
   when ejercicio=extract(year from fecha) and extract(day from fecha)<20
    then make_date(ejercicio,extract(month from fecha)::int,20)
   when ejercicio=extract(year from fecha) and extract(month from fecha)<12
    then make_date(ejercicio,extract(month from fecha)::int+1,20)
  end)
$f$;

create or replace function poi_prueba.sm2_meses_validos(celdas jsonb, desde int)
returns boolean language plpgsql immutable set search_path=pg_catalog as $f$
begin
 if desde is null or jsonb_typeof(celdas) is distinct from 'array' then return false; end if;
 return jsonb_array_length(celdas) between 1 and 400 and not exists (
  select from jsonb_array_elements(celdas) c
   where case when coalesce(c->>'mes','') ~ '^([1-9]|1[0-2])$'
              then (c->>'mes')::int < desde else true end);
end
$f$;
revoke all on function poi_prueba.sm2_fecha_control(),poi_prueba.sm2_ventana(date,int),
 poi_prueba.sm2_meses_validos(jsonb,int) from public, anon, authenticated, service_role;

do $instalar$
declare
 lote text:=pg_get_functiondef('poi_prueba.sm2_lote_api(text,jsonb,jsonb)'::regprocedure);
 legado text:=pg_get_functiondef('poi_prueba.sm2_atencion_prueba(text,jsonb,jsonb)'::regprocedure);
 aplicacion text:=pg_get_functiondef('poi_prueba.sm2_aplicacion_api(jsonb,jsonb,text,jsonb)'::regprocedure);
 anclas text[]:=array[
 $a$ abierto boolean; fecha date;$a$,
 $a$ if oper='loteEstado' then return jsonb_build_object('ok',true,'version_sm2',1,'enviar',rol='UNIDAD' and abierto); end if;$a$,
 $a$ fecha:=(p->>'fecha')::date; clave_id:=(p->>'clave')::uuid;$a$,
 $a$       detalle:=poi_prueba.sm2_lote_celdas(centro,solicitud.aoi,solicitud.fecha_sim,p->'cambios');$a$,
 $a$  'puede_reenviar',abierto and rol='UNIDAD' and solicitud.estado='OBSERVADA' and quien=solicitud.solicitante);$a$];
 cambios text[]:=array[
 $a$ abierto boolean; fecha date; control date; ventana jsonb; ventana_abierta boolean; mes_minimo integer;$a$,
 $a$ control:=poi_prueba.sm2_fecha_control();
 ventana:=poi_prueba.sm2_ventana(control,2027);
 ventana_abierta:=coalesce((ventana->>'abierta')::boolean,false);
 mes_minimo:=(ventana->>'mes_minimo')::int;
 if oper='loteEstado' then
   return jsonb_build_object('ok',true,'version_sm2',2,'ventana',ventana,'enviar',rol='UNIDAD' and abierto and ventana_abierta);
 end if;$a$,
 $a$   if not ventana_abierta or p->>'fecha' is distinct from control::text then
     return jsonb_build_object('ok',false,'error','La fecha de control cambió o la ventana SM2 está cerrada. Actualiza la pantalla.');
   end if;
   if not poi_prueba.sm2_meses_validos(p->'cambios',mes_minimo) then
     return jsonb_build_object('ok',false,'error','No se puede reprogramar un mes anterior al mes de control.');
   end if;
   fecha:=control; clave_id:=(p->>'clave')::uuid;$a$,
 $a$       if not ventana_abierta or not poi_prueba.sm2_meses_validos(solicitud.cambios,mes_minimo)
          or not poi_prueba.sm2_meses_validos(p->'cambios',mes_minimo) then
         return jsonb_build_object('ok',false,'error','No se puede reenviar fuera de la ventana SM2 ni con meses vencidos.');
       end if;
       detalle:=poi_prueba.sm2_lote_celdas(centro,solicitud.aoi,control,p->'cambios');$a$,
 $a$  'ventana',ventana,
  'puede_reenviar',abierto and rol='UNIDAD' and solicitud.estado='OBSERVADA' and quien=solicitud.solicitante
     and ventana_abierta and poi_prueba.sm2_meses_validos(solicitud.cambios,mes_minimo),
  'motivo_no_reenviar',case when rol='UNIDAD' and solicitud.estado='OBSERVADA' and quien=solicitud.solicitante then
    case when not abierto then 'El ejercicio está cerrado.'
         when not ventana_abierta then 'La ventana de reprogramación está cerrada.'
         when not poi_prueba.sm2_meses_validos(solicitud.cambios,mes_minimo) then
          'Este folio incluye meses vencidos. Crea una nueva solicitud para los meses habilitados.' end end);$a$];
 i int;
 punto_legado text:=$a$ if op in ('consultar','enviar') then$a$;
 punto_aplica text:=$a$   if m<extract(month from vigencia) then$a$;
begin
 if strpos(lote,'-- SM2_VENTANA_LIMA_V2')=0 then
   for i in 1..array_length(anclas,1) loop
     if length(lote)-length(replace(lote,anclas[i],''))<>length(anclas[i]) then
       raise exception 'Versión incompatible de SM2 multimes (paso %); no se instaló.',i;
     end if;
     lote:=replace(lote,anclas[i],cambios[i]);
   end loop;
   execute replace(lote,cambios[2],' -- SM2_VENTANA_LIMA_V2'||chr(10)||cambios[2]);
 end if;
 if strpos(legado,'-- SM2_LEGADO_SOLO_CONSULTA')=0 then
   if length(legado)-length(replace(legado,punto_legado,''))<>length(punto_legado) then
     raise exception 'Versión incompatible del piloto SM2.';
   end if;
   execute replace(legado,punto_legado,$a$ -- SM2_LEGADO_SOLO_CONSULTA
 if op in ('enviar','reenviar') then
   return jsonb_build_object('ok',false,'error','El piloto anterior es solo consulta. Usa el flujo SM2 de varios meses.');
 end if;
 if op in ('consultar','enviar') then$a$);
 end if;
 if strpos(aplicacion,'-- SM2_APLICACION_SIN_MESES_VENCIDOS')=0 then
   if length(aplicacion)-length(replace(aplicacion,punto_aplica,''))<>length(punto_aplica) then
     raise exception 'Versión incompatible de aplicación SM2.';
   end if;
   execute replace(aplicacion,punto_aplica,$a$   -- SM2_APLICACION_SIN_MESES_VENCIDOS
   if make_date(f.periodo,m,1)<date_trunc('month',poi_prueba.sm2_fecha_control()::timestamp)::date then
     obs:=obs||jsonb_build_array(jsonb_build_object('tipo','VENCIDO','mes',m,'mensaje','El mes ya venció según la fecha de control SM2.'));
   end if;
   if m<extract(month from vigencia) then$a$);
 end if;
end
$instalar$;
commit;
