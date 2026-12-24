-- poi_prueba.nmp_excepcion(text)
CREATE OR REPLACE FUNCTION poi_prueba.nmp_excepcion(k text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case k when 'A' then 'Art. 9.1 a) Reforma de la estructura del Estado (opinión previa de la DGPP)'
    when 'C' then 'Art. 9.1 c) Sentencias judiciales con registro en el AIRHSP (opinión previa de la DGPP)'
    when 'D' then 'Art. 9.1 d) Sentencias judiciales sin registro en el AIRHSP'
    when 'E' then 'Art. 9.1 e) CTS y beneficios sociales por cese'
    when 'F' then 'Art. 9.1 f) Nuevos pensionistas del D. Ley 20530'
    when 'G' then 'Art. 9.1 g) Contribuciones a ESSALUD'
    when 'H' then 'Art. 9.1 h) Gratificaciones del personal CAS'
    when 'N' then 'Art. 33 Negociación colectiva descentralizada (opinión previa del MEF)' end
$function$;
