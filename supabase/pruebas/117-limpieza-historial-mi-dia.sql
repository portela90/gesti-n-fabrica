-- 0074: Limpieza, el historial de un trabajo y a quién cubres hoy. Todo inventado.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;
create function pruebas.falla(orden text, msg text) returns void language plpgsql as $$
begin
  begin execute orden; exception when others then raise notice 'ok: % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: % — debería haber dado error y no lo dio', msg;
end $$;
create function pruebas.cuantas(orden text) returns int language plpgsql as $$
declare n int; begin execute 'with x as (' || orden || ') select count(*) from x' into n; return n; end $$;
grant usage on schema pruebas to authenticated;
grant execute on all functions in schema pruebas to authenticated;
create temp table ids (k text, v uuid);
grant all on ids to authenticated;

-- una Fábrica con almacén (para lo que gasta) y una Limpieza
insert into nucleo.empresas (id, codigo, nombre) values ('e1e1e1e1-0000-0000-0000-000000000001', 'fab-k', 'Fábrica K'), ('e2e2e2e2-0000-0000-0000-000000000001', 'limp-k', 'Limpieza K');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('e1e1e1e1-0000-0000-0000-000000000001', 'almacen'), ('e2e2e2e2-0000-0000-0000-000000000001', 'limpieza');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('e1e1e1e1-0000-0000-0000-0000000000d1', 'e1e1e1e1-0000-0000-0000-000000000001', 'TAL', 'Taladrina', 'kg');
insert into nucleo.ubicaciones (id, empresa_id, codigo, nombre) values ('e2e2e2e2-0000-0000-0000-0000000000a1', 'e2e2e2e2-0000-0000-0000-000000000001', 'muelle', 'Muelle');
insert into nucleo.personas (id, empresa_id, nombre) values ('e2e2e2e2-0000-0000-0000-0000000000f1', 'e2e2e2e2-0000-0000-0000-000000000001', 'Leo Prueba'),
  ('e2e2e2e2-0000-0000-0000-0000000000f2', 'e2e2e2e2-0000-0000-0000-000000000001', 'Ana Prueba'), ('e2e2e2e2-0000-0000-0000-0000000000f3', 'e2e2e2e2-0000-0000-0000-000000000001', 'Eva Encargada'),
  ('e2e2e2e2-0000-0000-0000-0000000000f4', 'e2e2e2e2-0000-0000-0000-000000000001', 'Jon Jefe');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000e2f1'), ('00000000-0000-0000-0000-00000000e2f2'), ('00000000-0000-0000-0000-00000000e2f3'), ('00000000-0000-0000-0000-00000000e2f4');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-00000000e2f1', 'Leo', 'e2e2e2e2-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-00000000e2f2', 'Ana', 'e2e2e2e2-0000-0000-0000-0000000000f2'), ('00000000-0000-0000-0000-00000000e2f3', 'Eva', 'e2e2e2e2-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-00000000e2f4', 'Jon', 'e2e2e2e2-0000-0000-0000-0000000000f4');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
  select u, r.id, 'e2e2e2e2-0000-0000-0000-000000000001' from (values ('00000000-0000-0000-0000-00000000e2f1'::uuid, 'operario'), ('00000000-0000-0000-0000-00000000e2f2'::uuid, 'operario'),
    ('00000000-0000-0000-0000-00000000e2f3'::uuid, 'encargado'), ('00000000-0000-0000-0000-00000000e2f4'::uuid, 'admin_empresa')) x(u, c) join nucleo.roles r on r.codigo = x.c and r.empresa_id is null;
insert into limpieza.temas (empresa_id, nombre, palabras) values ('e2e2e2e2-0000-0000-0000-000000000001', 'Aceite', '{aceite,derrame}');
insert into limpieza.tareas (id, empresa_id, clase, titulo, articulo_id, cantidad) values
  ('e2e2e2e2-0000-0000-0000-0000000000b1', 'e2e2e2e2-0000-0000-0000-000000000001', 'habitual', 'Cambiar bidón de taladrina', 'e1e1e1e1-0000-0000-0000-0000000000d1', 190);
insert into nucleo.equipos (id, empresa_id, codigo, nombre, dias) values ('e2e2e2e2-0000-0000-0000-0000000000c1', 'e2e2e2e2-0000-0000-0000-000000000001', 'semana', 'Semana', '{0,1,2,3,4,5,6}');
insert into limpieza.tareas (id, empresa_id, clase, titulo, dias, equipo_id, asignados) values
  ('e2e2e2e2-0000-0000-0000-0000000000b2', 'e2e2e2e2-0000-0000-0000-000000000001', 'fija', 'Barrer el muelle', '{0,1,2,3,4,5,6}', 'e2e2e2e2-0000-0000-0000-0000000000c1', '{e2e2e2e2-0000-0000-0000-0000000000f1}');


update nucleo.personas set horario = jsonb_build_object(nucleo.nombre_dia(extract(dow from (now() at time zone 'Europe/Madrid'))::int), '[["06:00","14:00"],["15:00","17:30"]]'::jsonb)
 where id = 'e2e2e2e2-0000-0000-0000-0000000000f1';
insert into limpieza.plantillas (empresa_id, nombre, cuando, aplica, puntos) values
  ('e2e2e2e2-0000-0000-0000-000000000001', 'Taladrina', 'trabajos', '{"tareas": ["e2e2e2e2-0000-0000-0000-0000000000b1"]}',
   '[{"texto": "Bidón bien puesto", "tipo": "ok"}, {"texto": "Kilos que quedan", "tipo": "num", "minimo": 10}, {"texto": "Observaciones", "tipo": "texto"}]'),
  ('e2e2e2e2-0000-0000-0000-000000000001', 'Cierre', 'encargado', '{}', '[{"texto": "Luces apagadas", "tipo": "ok"}, {"texto": "Comentarios", "tipo": "texto"}]');
insert into limpieza.sustituciones (empresa_id, ausente, sustituto, desde, hasta) values
  ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f2', 'e2e2e2e2-0000-0000-0000-0000000000f1', current_date - 1, current_date + 1);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.ok(limpieza.mi_jornada('e2e2e2e2-0000-0000-0000-000000000001')->'cubre' = '["Ana Prueba"]' and limpieza.mi_jornada('e2e2e2e2-0000-0000-0000-000000000001')->>'fin' = '17:30', 'hoy Leo cubre a Ana (y su jornada sigue)');
insert into ids select 'b', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, null, 'Barrer la entrada', p_lugar => 'Entrada');
select limpieza.empezar((select v from ids where k = 'b'), now() - interval '30 minutes');
select limpieza.pausar((select v from ids where k = 'b'), now() - interval '20 minutes');
select limpieza.seguir((select v from ids where k = 'b'), now() - interval '10 minutes');
select limpieza.terminar((select v from ids where k = 'b'), 25, '[]');
select pruebas.ok((select array_agg(x->>'que' order by ord) = '{Creado,Empezado,"En pausa",Sigue,"Terminado (25 min)"}' from jsonb_array_elements(limpieza.historial_trabajo((select v from ids where k = 'b'))) with ordinality y(x, ord)),
  'el historial: creado, empezado, en pausa, sigue y terminado');
select pruebas.ok((select bool_and(x->>'quien' = 'Leo Prueba' and x->>'en' is not null) from jsonb_array_elements(limpieza.historial_trabajo((select v from ids where k = 'b'))) x), 'con quién y cuándo');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f2', true);
select pruebas.falla($q$select limpieza.historial_trabajo((select v from ids where k = 'b'))$q$, 'otra operaria no ve el historial de un trabajo que no es suyo');
select pruebas.ok(limpieza.mi_jornada('e2e2e2e2-0000-0000-0000-000000000001')->'cubre' = '[]', 'Ana no cubre a nadie');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f4', true);
select limpieza.reabrir((select v from ids where k = 'b'));
select pruebas.ok((select x->>'que' = 'Reabierto' and x->>'quien' = 'Jon Jefe' from jsonb_array_elements(limpieza.historial_trabajo((select v from ids where k = 'b'))) with ordinality y(x, o) order by o desc limit 1), 'el jefe lo reabre y sale en el historial');
reset role;
rollback;
