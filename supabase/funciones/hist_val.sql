-- poi_prueba.hist_val(text,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.hist_val(k text, j jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when j is null or jsonb_typeof(j) = 'null' then ''
    when jsonb_typeof(j) = 'boolean' then case when j::text = 'true' then 'Sí' else 'No' end
    when k = 'estado' then case j #>> '{}' when 'ACTIVA' then 'Activa' when 'ELIMINADA' then 'Eliminada'
                                           when 'DEMANDA ADICIONAL' then 'No priorizada' else j #>> '{}' end
    when jsonb_typeof(j) in ('array', 'object') then j::text
    else j #>> '{}'
  end
$function$;
