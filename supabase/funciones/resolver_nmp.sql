-- poi_prueba.resolver_nmp(jsonb,jsonb)
CREATE OR REPLACE FUNCTION poi_prueba.resolver_nmp(s jsonb, b jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare v_num text := poi_prueba.t(b ->> 'numero'); v_est text := upper(poi_prueba.t(b ->> 'estado')); v_obs text := poi_prueba.t(b ->> 'observacion', 2000);
        v_ver text; n int; per int; errores text[] := '{}'; r record; v_id text; v_max int;
begin
  if s ->> 'r' <> 'OPP' then perform poi_prueba.falla('Solo OPP puede resolver solicitudes.'); end if;
  if v_est not in ('APROBADO', 'OBSERVADO') then perform poi_prueba.falla('Estado no válido.'); end if;
  if v_est = 'OBSERVADO' and length(v_obs) < 5 then perform poi_prueba.falla('Escribe la observación para el área.'); end if;
  perform pg_advisory_xact_lock(2027001); -- una aprobación a la vez
  select min(periodo) into per from poi_prueba.nmp where numero = v_num and estado like 'EN REVISI%';
  if per is null then perform poi_prueba.falla('La solicitud ' || v_num || ' no está pendiente.'); end if;

  if v_est = 'APROBADO' then
    -- La programación debe seguir igual a la que el área tenía al enviar la NMP
    for r in select x.recurso, q.estado qe, q.m_a1 cur, x.antes from poi_prueba.nmp_recurso x left join poi_prueba.pm3_recurso q on q.id_rec = x.id_rec
              where x.numero = v_num and x.id_rec is not null loop
      if r.qe is distinct from 'ACTIVA' or coalesce(r.cur, poi_prueba.ceros()) <> r.antes then
        errores := errores || ('Recurso "' || r.recurso || '": su programación cambió después del envío.');
      end if;
    end loop;
    for r in select f.codigo, f.id_ao, t.estado te, t.m_a1 cur, f.antes from poi_prueba.nmp_fisica f left join poi_prueba.pm2_tarea t on t.id_tarea = f.id_tarea
              where f.numero = v_num loop
      if r.te is null or r.te = 'ELIMINADA' or coalesce(r.cur, poi_prueba.ceros()) <> r.antes then
        errores := errores || ('Tarea ' || r.codigo || ' de ' || r.id_ao || ': su programación física cambió después del envío.');
      end if;
    end loop;
    if array_length(errores, 1) > 0 then
      perform poi_prueba.falla('No se puede aprobar: la PM2/PM3 del área cambió después de enviar la NMP. Obsérvala para que la envíe de nuevo.', to_jsonb(errores)::text);
    end if;

    update poi_prueba.pm3_recurso q set m_a1 = x.despues, total_a1 = poi_prueba.suma(x.despues), cant_a1 = nullif(x.cant_despues, ''),
           origen = 'NMP', actualizado = now(), actualizado_por = s ->> 'u'
      from poi_prueba.nmp_recurso x where x.numero = v_num and x.id_rec = q.id_rec;
    for r in select x.* from poi_prueba.nmp_recurso x where x.numero = v_num and x.id_rec is null order by x.id loop
      select coalesce(max(substring(id_rec from '-R(\d+)$')::int), 0) into v_max from poi_prueba.pm3_recurso where id_ao = r.id_ao;
      v_id := r.id_ao || '-R' || lpad((v_max + 1)::text, greatest(2, length((v_max + 1)::text)), '0');
      insert into poi_prueba.pm3_recurso (id_rec, id_ao, centro_costo, codigo_tarea, recurso, um, ff, rubro, clasificador, llave, n_prevision,
                                   cant_a1, cant_a2, cant_a3, m_a1, m_a2, m_a3, total_a1, total_a2, total_a3, estado, origen, actualizado, actualizado_por, periodo)
      select v_id, r.id_ao, a.centro_costo, r.codigo_tarea, r.recurso, nullif(r.um, ''), r.ff, r.rubro::text, r.clasificador, r.llave, '',
             nullif(r.cant_despues, ''), null, null, r.despues, poi_prueba.ceros(), poi_prueba.ceros(), poi_prueba.suma(r.despues), 0, 0, 'ACTIVA', 'NMP', now(), s ->> 'u', r.periodo
        from poi_prueba.ao a where a.id_ao = r.id_ao;
      update poi_prueba.nmp_recurso set id_rec = v_id where id = r.id;
    end loop;

    update poi_prueba.pm2_tarea t set m_a1 = f.despues, total_a1 = poi_prueba.tot(f.despues, t.acum), origen = 'NMP', actualizado = now(), actualizado_por = s ->> 'u'
      from poi_prueba.nmp_fisica f where f.numero = v_num and f.id_tarea = t.id_tarea and f.antes <> f.despues;
    update poi_prueba.ao a set pa_m = poi_prueba.fila_meta(a.pa_m, z.ma, z.md), actualizado = now(), actualizado_por = s ->> 'u'
      from (select f.id_ao, array_agg(f.ma order by f.k) ma, array_agg(f.md order by f.k) md
              from (select q.id_ao, k, sum(q.antes[k]) ma, sum(q.despues[k]) md from poi_prueba.nmp_fisica q cross join generate_series(1, 12) k
                     where q.numero = v_num and q.repr and q.codigo !~ '\.' group by q.id_ao, k) f group by f.id_ao) z
     where a.id_ao = z.id_ao and a.pa_propio;
    update poi_prueba.ao a set meta_a1 = case when a.pa_propio and a.pa_m is not null then poi_prueba.tot(a.pa_m, coalesce(a.pa_acum, true)) else (select round(coalesce(sum(poi_prueba.tot(t.m_a1, t.acum)), 0), 2) from poi_prueba.pm2_tarea t
                                    where t.id_ao = a.id_ao and t.estado <> 'ELIMINADA' and t.repr and t.codigo !~ '\.') end,
           actualizado = now(), actualizado_por = s ->> 'u'
     where a.id_ao in (select distinct id_ao from poi_prueba.nmp_fisica where numero = v_num);

    select count(distinct numero) + 1 into n from poi_prueba.nmp where estado = 'APROBADO' and periodo = per;
    v_ver := 'POI ' || per || ' v' || n;
  end if;
  update poi_prueba.nmp set estado = v_est, version_poi = v_ver,
         observacion = case when v_obs <> '' then v_obs else observacion end,
         resuelto = now(), resuelto_por = s ->> 'u'
   where numero = v_num;
  insert into poi_prueba.bitacora (usuario, accion, detalle) values (s ->> 'u', 'resolverNMP', v_num || ' → ' || v_est);
  return jsonb_build_object('ok', true, 'numero', v_num, 'estado', v_est, 'version', v_ver);
end $function$;
