-- poi_prueba.reglas_ley(jsonb,integer,text)
CREATE OR REPLACE FUNCTION poi_prueba.reglas_ley(filas jsonb, per integer, exc text)
 RETURNS text[]
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare e text[] := '{}'; r record;
begin
  if per <> 2027 then return e; end if;
  for r in select x ->> 'ff' ff,
      coalesce(sum(n) filter (where c ~ '^2\.1\.1\.'), 0) rem, coalesce(sum(n) filter (where c ~ '^2\.1\.1\.13\.'), 0) cas,
      coalesce(sum(n) filter (where c ~ '^2\.1\.3\.'), 0) css, coalesce(sum(n) filter (where c ~ '^2\.2\.1\.'), 0) pen,
      coalesce(sum(n) filter (where c ~ '^2\.3\.2\.(7\.1|7\.2|2\.4)\.' or c = '2.3.2.7.11.99'), 0) con,
      coalesce(sum(n) filter (where c in ('2.5.6.1.1.1', '2.5.6.1.1.2') and n > 0), 0) nch, coalesce(sum(n) filter (where c = '2.5.6.1.1.1' and n < 0), 0) nca,
      coalesce(sum(n) filter (where c = '2.5.6.1.1.2' and n < 0), 0) ncs
    from (select x, x ->> 'clas' c, (x ->> 'net')::numeric n from jsonb_array_elements(filas) x) q group by 1 order by 1 loop
    if r.rem <> 0 and exc is null then e := e || ('Fuente ' || r.ff || ': la partida 2.1.1 (remuneraciones) ' || case when r.rem < 0 then 'habilita a otras por S/ ' else 'es habilitada por otras en S/ ' end || poi_prueba.fmt(abs(r.rem)) || '; solo procede con una excepción del art. 9.1 de la Ley 32750. Elígela si corresponde.'); end if;
    if r.cas > 0 then e := e || ('Fuente ' || r.ff || ': la partida 2.1.1.13 (CAS) no puede ser habilitada; sube S/ ' || poi_prueba.fmt(r.cas) || ' (Ley 32750, art. 9.3).'); end if;
    if r.css < 0 then e := e || ('Fuente ' || r.ff || ': la partida 2.1.3 (contribuciones a la seguridad social) no puede habilitar a otras; baja S/ ' || poi_prueba.fmt(-r.css) || ' (Ley 32750, art. 9.4).'); end if;
    if r.pen < 0 then e := e || ('Fuente ' || r.ff || ': la partida 2.2.1 (pensiones) no puede habilitar a otras; baja S/ ' || poi_prueba.fmt(-r.pen) || ' (Ley 32750, art. 9.2).'); end if;
    if r.con > 0 then e := e || ('Fuente ' || r.ff || ': consultorías, publicidad y servicios diversos (2.3.2.7.1, 2.3.2.7.2, 2.3.2.2.4, 2.3.2.7.11.99) solo pueden compensarse entre sí; suben S/ ' || poi_prueba.fmt(r.con) || ' (Ley 32750, art. 9.9).'); end if;
    if r.nch > 0 or r.ncs < 0 or (r.nca < 0 and exc is distinct from 'N') then e := e || ('Fuente ' || r.ff || ': la negociación colectiva (2.5.6.1.1) no puede habilitar ni ser habilitada (Ley 32750, art. 33)' || case when r.nca < 0 then '; la 2.5.6.1.1.1 solo con opinión previa del MEF. Elige la excepción si corresponde.' else '.' end); end if;
  end loop;
  return e;
end $function$;
