-- public.poi_api_prueba(jsonb)
CREATE OR REPLACE FUNCTION public.poi_api_prueba(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'poi_prueba', 'extensions', 'public'
AS $function$
begin
  -- Pase directo: el codigo se edita en poi_prueba.api
  return poi_prueba.api(p);
end $function$;
