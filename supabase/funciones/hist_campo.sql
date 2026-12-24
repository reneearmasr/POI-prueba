-- poi_prueba.hist_campo(text,integer)
CREATE OR REPLACE FUNCTION poi_prueba.hist_campo(k text, per integer)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when k in ('actualizado', 'actualizado_por', 'origen', 'periodo', 'creado', 'registrado', 'orden', 'id_ao', 'centro_costo',
               'id_tarea', 'id_rec', 'id', 'pa_propio', 'resuelto', 'resuelto_por', 'solicitante',
               'fecha', 'numero', 'cu_efp') then null
    when k ~ '^meta_a[123]$' then 'Meta física ' || (per + right(k, 1)::int - 1)
    when k ~ '^total_a[123]$' then 'Total ' || (per + right(k, 1)::int - 1)
    when k = 'pa_m'               then 'Meta de la actividad ' || per
    when k = 'pa_repr'            then 'Meta representativa'
    when k = 'pa_acum'            then 'Meta acumulable'
    when k = 'pa_um'              then 'Unidad de medida (PA 2)'
    when k = 'aoi_codigo'         then 'Código AOI'
    when k = 'sec_func_2027'      then 'Sec_func 2027'
    when k = 'cod_oei'            then 'Código OEI'
    when k = 'oei'                then 'OEI'
    when k = 'cod_aei'            then 'Código AEI'
    when k = 'aei'                then 'AEI'
    when k = 'num'                then 'N° de recurso'
    when k = 'concepto'           then 'Concepto'
    when k = 'excepcion'          then 'Excepción de la Ley'
    when k ~ '^apm_a[123]$'  then 'Techo APM ' || (per + right(k, 1)::int - 1)
    when k ~ '^cant_a[123]$' then 'Cantidad ' || (per + right(k, 1)::int - 1)
    when k ~ '^m_a[123]$'    then (per + right(k, 1)::int - 1)::text
    when k = 'meses'              then 'APM mensual'
    when k = 'nombre_ao'          then 'Nombre de la actividad'
    when k = 'descripcion'        then 'Descripción'
    when k = 'beneficiarios'      then 'Beneficiarios'
    when k = 'indicador'          then 'Indicador'
    when k = 'medio_verificacion' then 'Medio de verificación'
    when k = 'unidad_medida'      then 'Unidad de medida'
    when k = 'um'                 then 'Unidad de medida'
    when k = 'codigo'             then 'Código'
    when k = 'nombre'             then 'Nombre de la tarea'
    when k = 'repr'               then 'Representativa'
    when k = 'acum'               then 'Acumulable'
    when k = 'propio'             then 'Valor propio (tarea padre)'
    when k = 'codigo_tarea'       then 'Tarea'
    when k = 'recurso'            then 'Recurso'
    when k = 'ff'                 then 'Fuente de financiamiento'
    when k = 'rubro'              then 'Rubro'
    when k = 'clasificador'       then 'Clasificador'
    when k = 'llave'              then 'Partida'
    when k = 'n_prevision'        then 'N° previsión'
    when k = 'item_codigo'        then 'Código ítem SIGA'
    when k = 'prioridad'          then 'Prioridad'
    when k = 'departamento'       then 'Departamento'
    when k = 'provincia'          then 'Provincia'
    when k = 'distrito'           then 'Distrito'
    when k = 'estado'             then 'Estado'
    when k = 'credito'            then 'Crédito'
    when k = 'anulacion'          then 'Anulación'
    when k = 'meta_antes'         then 'Meta física antes'
    when k = 'meta_despues'       then 'Meta física después'
    when k = 'sustento'           then 'Sustento'
    when k = 'observacion'        then 'Observación'
    when k = 'version_poi'        then 'Versión POI'
    else k
  end
$function$;
