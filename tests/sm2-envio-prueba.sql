-- Fixture aislado exclusivamente para un PostgreSQL de laboratorio vacío.
create schema poi_prueba;
create table poi_prueba.periodo(anio_ini int, estado text);
create table poi_prueba.ao(id_ao text, periodo int, centro_costo text, aoi_codigo text,sec_func_2027 text,sec_func_2026 text);
create table poi_prueba.pm2_tarea(id_ao text,codigo text,estado text,m_a1 numeric[],acum boolean);
insert into poi_prueba.periodo values (2027,'ACTIVO');
insert into poi_prueba.ao values ('A',2027,'DAAS','AOI00171700169','0089','');
insert into poi_prueba.pm2_tarea values ('A','1.2','ACTIVO',array[0,2,0,0,2,33,1,1,0,1,1,35],true);
-- El fixture del router simula el resultado de autenticar, no una sesión de Supabase.
create function poi_prueba.api(p jsonb) returns jsonb language plpgsql as $$
declare s jsonb := '{"u":"pruebas.daas","iat_poi":"1"}'; perfil jsonb; rol_poi text; accion text:=p->>'accion';
begin
 if not (s ? 'iat_poi') then raise exception 'sesión inválida'; end if;
 perfil := '{"rol_poi":"UNIDAD","centros_poi":["DAAS"]}'; -- roles_perfil
 rol_poi := perfil->>'rol_poi';
 return '{"ok":true,"original":true}';
end $$;
