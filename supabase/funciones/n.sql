-- poi_prueba.n(jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.n(v jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare t text;
begin
  if v is null or jsonb_typeof(v) = 'null' then return 0; end if;
  if jsonb_typeof(v) = 'number' then return (v #>> '{}')::numeric; end if;
  if jsonb_typeof(v) <> 'string' then return null; end if;
  t := replace(trim(v #>> '{}'), ',', '');
  if t = '' then return 0; end if;
  if t ~ '^-?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?$' then return t::numeric; end if;
  return null;
end $function$;
