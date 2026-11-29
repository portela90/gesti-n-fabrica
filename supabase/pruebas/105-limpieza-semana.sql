-- 0062: la semana con el horario, a quién cubre, las horas extra y sin las fijas quitadas. Todo inventado.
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


-- Leo 08:00–13:00 y 14:00–16:00 (7 h) todos los días; Ana 08:00–12:00 (4 h); mañana Leo falta y le cubre Ana
update nucleo.personas set horario = (select jsonb_object_agg(nucleo.nombre_dia(d), '[["08:00","13:00"],["14:00","16:00"]]'::jsonb) from generate_series(0, 6) d)
 where id = 'e2e2e2e2-0000-0000-0000-0000000000f1';
update nucleo.personas set horario = (select jsonb_object_agg(nucleo.nombre_dia(d), '[["08:00","12:00"]]'::jsonb) from generate_series(0, 6) d)
 where id = 'e2e2e2e2-0000-0000-0000-0000000000f2';
insert into limpieza.personas (persona_id, empresa_id) values ('e2e2e2e2-0000-0000-0000-0000000000f1', 'e2e2e2e2-0000-0000-0000-000000000001'),
  ('e2e2e2e2-0000-0000-0000-0000000000f2', 'e2e2e2e2-0000-0000-0000-000000000001'), ('e2e2e2e2-0000-0000-0000-0000000000f3', 'e2e2e2e2-0000-0000-0000-000000000001');
insert into nucleo.ausencias (empresa_id, persona_id, desde, hasta, motivo, origen) values
  ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f1', current_date + 1, current_date + 1, 'baja', 'prueba');
insert into limpieza.sustituciones (empresa_id, ausente, sustituto, desde, hasta) values
  ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f1', 'e2e2e2e2-0000-0000-0000-0000000000f2', current_date + 1, current_date + 1);
insert into nucleo.horas_extra (empresa_id, persona_id, fecha, horas, motivo, origen) values
  ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f1', current_date, 1, 'Quedarse: Derrame', 'prueba:1');
insert into limpieza.trabajos (empresa_id, fecha, clase, titulo, asignados, urgente) values
  ('e2e2e2e2-0000-0000-0000-000000000001', current_date, 'suelto', 'Derrame', '{e2e2e2e2-0000-0000-0000-0000000000f1}', true),
  ('e2e2e2e2-0000-0000-0000-000000000001', current_date, 'suelto', 'Barrer', '{e2e2e2e2-0000-0000-0000-0000000000f1}', false);
insert into limpieza.fijas_quitadas (empresa_id, tarea_id, fecha) values ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000b2', current_date + 2);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f3', true);
create temp table s as select d from jsonb_array_elements(limpieza.semana('e2e2e2e2-0000-0000-0000-000000000001', current_date)) d;
select pruebas.ok((select x->>'horario' = '08:00–13:00, 14:00–16:00' and (x->>'horario_min')::int = 420 and (x->>'extra_h')::numeric = 1 and x->>'extra_nota' = 'Quedarse: Derrame'
                     and not (x->>'sin_horario')::boolean
                   from s, jsonb_array_elements(d->'personas') x where d->>'fecha' = current_date::text and x->>'nombre' = 'Leo Prueba'), 'hoy Leo: su horario, 7 h y la hora extra con su motivo');
select pruebas.ok((select (x->>'sin_horario')::boolean from s, jsonb_array_elements(d->'personas') x where d->>'fecha' = current_date::text and x->>'nombre' = 'Eva Encargada'),
                  'quien no tiene horario puesto sale así');
select pruebas.ok((select x->>'titulo' = 'Derrame' and (x->>'urgente')::boolean and x->'asignados' = '["e2e2e2e2-0000-0000-0000-0000000000f1"]'::jsonb
                   from s, jsonb_array_elements(d->'trabajos') with ordinality a(x, i) where d->>'fecha' = current_date::text and i = 1), 'lo urgente primero, con a quién va');
select pruebas.ok((select x->>'ausencia' = 'baja' and x->>'cubierto_por' = 'Ana Prueba'
                   from s, jsonb_array_elements(d->'personas') x where d->>'fecha' = (current_date + 1)::text and x->>'nombre' = 'Leo Prueba'), 'mañana Leo falta y le cubre Ana');
select pruebas.ok((select x->>'cubre' = 'Leo Prueba' and (x->>'horario_min')::int = 420
                   from s, jsonb_array_elements(d->'personas') x where d->>'fecha' = (current_date + 1)::text and x->>'nombre' = 'Ana Prueba'), 'y Ana hace la jornada más larga de las dos (7 h)');
select pruebas.ok((select count(*) = 0 from s, jsonb_array_elements(d->'trabajos') x where d->>'fecha' = (current_date + 2)::text and x->>'titulo' = 'Barrer el muelle'),
                  'la fija quitada de pasado mañana no sale como prevista');
select pruebas.ok((select count(*) = 1 from s, jsonb_array_elements(d->'trabajos') x where d->>'fecha' = (current_date + 3)::text and x->>'titulo' = 'Barrer el muelle' and (x->>'previsto')::boolean),
                  'los demás días sí');
rollback;
