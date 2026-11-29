-- 0070: Coladas, plan del mes: camiones contratados, calendario, llegada de un camión y ajustes del plan. Todo inventado.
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

insert into nucleo.empresas (id, codigo, nombre) values ('c1c1c1c1-0000-0000-0000-000000000001', 'fab-col', 'Fábrica Col'), ('c2c2c2c2-0000-0000-0000-000000000001', 'otra-col', 'Otra Col');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('c1c1c1c1-0000-0000-0000-000000000001', 'coladas');
insert into nucleo.centros (id, empresa_id, codigo, nombre) values ('c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-000000000001', 'n1', 'Nave Uno');
insert into nucleo.turnos (id, empresa_id, codigo, nombre, orden) values ('c1c1c1c1-0000-0000-0000-0000000000a1', 'c1c1c1c1-0000-0000-0000-000000000001', 'm', 'Mañana', 1);
insert into nucleo.proveedores (id, empresa_id, codigo, nombre) values ('c1c1c1c1-0000-0000-0000-0000000000b1', 'c1c1c1c1-0000-0000-0000-000000000001', 'alu', 'Aluminios Inventados');
insert into coladas.aleaciones (id, empresa_id, codigo, nombre, color, palabras) values ('c1c1c1c1-0000-0000-0000-0000000000e1', 'c1c1c1c1-0000-0000-0000-000000000001', 'AL-1', 'AlSiX', '#cccccc', '{blanca}');
select pruebas.falla($q$insert into coladas.aleaciones (empresa_id, codigo, nombre, color) values ('c1c1c1c1-0000-0000-0000-000000000001', 'AL-2', 'Mala', 'azul')$q$, 'el color tiene que ser #rrggbb');
insert into coladas.coladas (id, empresa_id, nombre, aleacion_id, centro_id, proveedor_id, albaran, entrada, fardos_ini, kg_ini) values
  ('c1c1c1c1-0000-0000-0000-0000000000d1', 'c1c1c1c1-0000-0000-0000-000000000001', 'COL-1', 'c1c1c1c1-0000-0000-0000-0000000000e1', 'c1c1c1c1-0000-0000-0000-0000000000c1',
   'c1c1c1c1-0000-0000-0000-0000000000b1', 'ALB-1', current_date - 40, 10, 7000);
insert into nucleo.personas (id, empresa_id, nombre) values ('c1c1c1c1-0000-0000-0000-0000000000f1', 'c1c1c1c1-0000-0000-0000-000000000001', 'Jefa Col'),
  ('c1c1c1c1-0000-0000-0000-0000000000f2', 'c1c1c1c1-0000-0000-0000-000000000001', 'Operario Col'), ('c1c1c1c1-0000-0000-0000-0000000000f3', 'c1c1c1c1-0000-0000-0000-000000000001', 'Lectora Col');
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000c01f1'), ('00000000-0000-0000-0000-0000000c01f2'), ('00000000-0000-0000-0000-0000000c01f3');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-0000000c01f1', 'Jefa', 'c1c1c1c1-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000c01f2', 'Oper', 'c1c1c1c1-0000-0000-0000-0000000000f2'), ('00000000-0000-0000-0000-0000000c01f3', 'Lect', 'c1c1c1c1-0000-0000-0000-0000000000f3');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
  select u, r.id, 'c1c1c1c1-0000-0000-0000-000000000001' from (values ('00000000-0000-0000-0000-0000000c01f1'::uuid, 'admin_empresa'), ('00000000-0000-0000-0000-0000000c01f2'::uuid, 'operario'),
    ('00000000-0000-0000-0000-0000000c01f3'::uuid, 'solo_lectura')) x(u, c) join nucleo.roles r on r.codigo = x.c and r.empresa_id is null;
insert into nucleo.roles (id, empresa_id, codigo, nombre) values ('c1c1c1c1-0000-0000-0000-00000000f00f', 'c1c1c1c1-0000-0000-0000-000000000001', 'solo-entradas', 'Solo entradas');
insert into nucleo.rol_permisos (rol_id, permiso) values ('c1c1c1c1-0000-0000-0000-00000000f00f', 'coladas.stock.ver'), ('c1c1c1c1-0000-0000-0000-00000000f00f', 'coladas.apunte.apuntar');
update nucleo.asignaciones set rol_id = 'c1c1c1c1-0000-0000-0000-00000000f00f' where usuario_id = '00000000-0000-0000-0000-0000000c01f2';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
insert into coladas.plan_camiones (empresa_id, mes, proveedor_id, aleacion_id, camiones) values
  ('c1c1c1c1-0000-0000-0000-000000000001', '2026-11', 'c1c1c1c1-0000-0000-0000-0000000000b1', 'c1c1c1c1-0000-0000-0000-0000000000e1', 6);
insert into coladas.plan_entradas (id, empresa_id, fecha, centro_id, aleacion_id, fardos, proveedor_id) values
  ('c1c1c1c1-0000-0000-0000-00000000ee01', 'c1c1c1c1-0000-0000-0000-000000000001', current_date + 2, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000e1', 37, 'c1c1c1c1-0000-0000-0000-0000000000b1'),
  ('c1c1c1c1-0000-0000-0000-00000000ee02', 'c1c1c1c1-0000-0000-0000-000000000001', current_date + 3, null, null, 37, null);
select pruebas.ok((select count(*) = 2 from coladas.plan_entradas), 'el encargado coloca camiones (uno por decidir)');
select pruebas.falla($q$insert into coladas.plan_entradas (empresa_id, fecha, centro_id, fardos) values ('c1c1c1c1-0000-0000-0000-000000000001', current_date, 'c1c1c1c1-0000-0000-0000-0000000000c1', 3)$q$, 'nave sin aleación no vale');
select pruebas.falla($q$insert into coladas.plan_entradas (empresa_id, fecha, fardos, tipo) values ('c1c1c1c1-0000-0000-0000-000000000001', current_date, 3, 'B')$q$, 'una traída del externo tiene que tener su nave');
update coladas.plan_entradas set fecha = current_date + 1 where id = 'c1c1c1c1-0000-0000-0000-00000000ee02';
-- quien solo apunta entradas: no cambia el plan, pero marca que ha llegado un camión
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.falla($q$insert into coladas.plan_camiones (empresa_id, mes, proveedor_id, aleacion_id, camiones) values ('c1c1c1c1-0000-0000-0000-000000000001', '2026-11', 'c1c1c1c1-0000-0000-0000-0000000000b1', 'c1c1c1c1-0000-0000-0000-0000000000e1', 1)$q$, 'quien apunta no cambia el plan');
select coladas.marcar_plan('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000ee01', jsonb_build_object('colada', 'c1c1c1c1-0000-0000-0000-0000000000d1', 'fecha', current_date, 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'aleacion', 'c1c1c1c1-0000-0000-0000-0000000000e1'));
select pruebas.ok((select rec_fecha = current_date and rec_colada = 'c1c1c1c1-0000-0000-0000-0000000000d1' from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee01'), 'pero marca que ha llegado');
select pruebas.falla($q$select coladas.marcar_plan('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000ee01', '{"fecha": "2026-11-01"}')$q$, 'un camión ya recibido no se recibe otra vez');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
select pruebas.falla($q$update coladas.plan_entradas set fecha = current_date + 9 where id = 'c1c1c1c1-0000-0000-0000-00000000ee01'$q$, 'un camión recibido no se mueve');
-- «ya está metido»: la misma entrada en otro camión: el primero vuelve a pendiente
select coladas.marcar_plan('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000ee02', jsonb_build_object('colada', 'c1c1c1c1-0000-0000-0000-0000000000d1'));
select pruebas.ok((select rec_fecha is null from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee01')
  and (select rec_colada is not null from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee02'), 'la entrada pasa al otro camión y el primero vuelve a pendiente');
-- traída del externo en parte: queda recibida con lo que llegó y el resto sigue en el calendario
insert into coladas.plan_entradas (id, empresa_id, fecha, centro_id, aleacion_id, fardos, tipo) values
  ('c1c1c1c1-0000-0000-0000-00000000ee03', 'c1c1c1c1-0000-0000-0000-000000000001', current_date, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000e1', 30, 'B');
select coladas.marcar_plan('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000ee03', '{"fardos": 12, "parte": true}');
select pruebas.ok((select fardos = 12 and rec_parte from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee03')
  and (select count(*) = 1 from coladas.plan_entradas where tipo = 'B' and fardos = 18 and rec_fecha is null), 'traída en parte: 12 llegan y 18 siguen');
select coladas.marcar_plan('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000ee02', null);
select pruebas.ok((select rec_fecha is null from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee02'), 'y se puede deshacer');
delete from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee03';
select pruebas.ok((select count(*) = 0 from coladas.plan_entradas where id = 'c1c1c1c1-0000-0000-0000-00000000ee03'), 'un camión recibido se puede quitar del calendario');
-- ajustes del plan
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'plan_consumo', '{"2026-11": {"x|y": 25}}');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'nave_proveedor', '{"c1c1c1c1-0000-0000-0000-0000000000b1": "c1c1c1c1-0000-0000-0000-0000000000c1"}');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'nave_proveedor', '{"c1c1c1c1-0000-0000-0000-0000000000b1": "otra"}')$q$, 'la nave de un proveedor tiene que ser una nave');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'color_proveedor', '{"c1c1c1c1-0000-0000-0000-0000000000b1": "#1F5FBF"}');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'color_proveedor', '{"x": "azul"}')$q$, 'el color, #rrggbb');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'descargas', '{"max": {"c1c1c1c1-0000-0000-0000-0000000000e1": 2}, "sin": [5, 6, 0]}');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'descargas', '{"sin": [9]}')$q$, 'los días de la semana, del 0 al 6');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'plan_consumo', '{}')$q$, 'quien solo apunta no cambia el consumo previsto');
reset role;
select pruebas.ok((select count(*) >= 3 from nucleo.historial where tabla = 'plan_entradas' and modulo = 'coladas'), 'el calendario queda en el historial');
rollback;
