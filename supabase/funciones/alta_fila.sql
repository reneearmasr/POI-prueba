-- poi_prueba.alta_fila(poi_prueba.ao,text,jsonb,text)
CREATE OR REPLACE FUNCTION poi_prueba.alta_fila(a poi_prueba.ao, tipo text, f jsonb, v_num text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
declare ys text[] := poi_prueba.ys(a.periodo); cod text; pad text; nom text; an jsonb; o jsonb; tar text; ll text; pr poi_prueba.partida;
begin
  if tipo = 'TAREA' then
    cod := poi_prueba.t(f ->> 'codigo', 40); nom := poi_prueba.t(f ->> 'nombre', 500);
    if cod !~ '^\d+(\.\d+)*$' then perform poi_prueba.falla('El código de la tarea debe ser tipo 1, 1.1, 1.1.1.'); end if;
    if nom = '' then perform poi_prueba.falla('Escribe el nombre de la tarea.'); end if;
    if poi_prueba.t(f ->> 'um', 60) = '' then perform poi_prueba.falla('La tarea necesita unidad de medida.'); end if;
    if exists (select 1 from poi_prueba.pm2_tarea where id_ao = a.id_ao and estado <> 'ELIMINADA' and codigo = cod) then
      perform poi_prueba.falla('El código ' || cod || ' ya existe en el PA 2 de ' || a.id_ao || '.');
    end if;
    if exists (select 1 from poi_prueba.alta x where x.id_ao = a.id_ao and x.tipo = 'TAREA' and x.estado in ('ENVIADO', 'OBSERVADO')
                 and x.fila ->> 'codigo' = cod and x.numero is distinct from v_num) then
      perform poi_prueba.falla('Ya hay un alta pendiente con el código ' || cod || ' en ' || a.id_ao || '.');
    end if;
    pad := poi_prueba.padre(cod);
    if pad <> '' and not exists (select 1 from poi_prueba.pm2_tarea where id_ao = a.id_ao and estado <> 'ELIMINADA' and codigo = pad) then
      perform poi_prueba.falla('La tarea ' || cod || ' necesita que exista su tarea padre ' || pad || ' en el PA 2.');
    end if;
    an := poi_prueba.anios(f -> 'y', 'Tarea ' || cod, ys);
    o := jsonb_build_object('codigo', cod, 'nombre', nom, 'um', poi_prueba.t(f ->> 'um', 60), 'repr', poi_prueba.b(f -> 'repr'), 'acum', poi_prueba.b(f -> 'acum'),
                            'propio', false, 'y', jsonb_build_object(ys[1], an -> '1', ys[2], an -> '2', ys[3], an -> '3'));
  else
    tar := poi_prueba.t(f ->> 'tarea', 40); nom := poi_prueba.t(f ->> 'nombre', 300); ll := poi_prueba.t(f ->> 'llave');
    if nom = '' then perform poi_prueba.falla('Escribe la descripción del recurso.'); end if;
    if not exists (select 1 from poi_prueba.pm2_tarea where id_ao = a.id_ao and estado <> 'ELIMINADA' and codigo = tar) then
      perform poi_prueba.falla('El recurso debe ir en una tarea que ya exista en el PA 2 (' || coalesce(nullif(tar, ''), 'sin tarea') || ').');
    end if;
    select * into pr from poi_prueba.partida where id_ao = a.id_ao and llave = ll;
    if not found then perform poi_prueba.falla('Elige una partida (FF y clasificador) del techo de esta actividad.'); end if;
    an := poi_prueba.anios(f -> 'y', 'Recurso ' || nom, ys);
    if poi_prueba.suma(poi_prueba.arr(an -> '1')) + poi_prueba.suma(poi_prueba.arr(an -> '2')) + poi_prueba.suma(poi_prueba.arr(an -> '3')) = 0 then
      perform poi_prueba.falla('El recurso no tiene montos: programa al menos un mes.');
    end if;
    o := jsonb_build_object('tarea', tar, 'nombre', nom, 'um', poi_prueba.t(f ->> 'um', 60), 'llave', ll, 'prev', poi_prueba.t(f ->> 'prev', 60),
                            'item', regexp_replace(poi_prueba.t(f ->> 'item', 20), '\s', '', 'g'), 'concepto', poi_prueba.t(f ->> 'concepto', 120),
                            'cant', jsonb_build_object(ys[1], poi_prueba.t(f -> 'cant' ->> ys[1], 20), ys[2], poi_prueba.t(f -> 'cant' ->> ys[2], 20), ys[3], poi_prueba.t(f -> 'cant' ->> ys[3], 20)),
                            'y', jsonb_build_object(ys[1], an -> '1', ys[2], an -> '2', ys[3], an -> '3'),
                            'demanda', false, 'ff', pr.ff, 'clasificador', pr.clasificador);
  end if;
  return o;
end $function$;
