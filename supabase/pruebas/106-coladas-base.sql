-- 0063: Coladas, base: aleaciones, coladas, apuntes, permisos y meses cerrados. Todo inventado.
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
insert into coladas.meses_cerrados (empresa_id, mes) values ('c1c1c1c1-0000-0000-0000-000000000001', to_char(current_date - 40, 'YYYY-MM'));

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.ok((select count(*) = 0 from coladas.coladas), 'el operario no ve Coladas');
select pruebas.falla($q$insert into coladas.apuntes (empresa_id, tipo, fecha, colada_o, fardos) values ('c1c1c1c1-0000-0000-0000-000000000001', 'C', current_date, 'c1c1c1c1-0000-0000-0000-0000000000d1', 1)$q$, 'ni apunta');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.ok((select count(*) = 1 from coladas.coladas), 'la de solo lectura ve las coladas');
select pruebas.falla($q$insert into coladas.apuntes (empresa_id, tipo, fecha, colada_o, fardos) values ('c1c1c1c1-0000-0000-0000-000000000001', 'C', current_date, 'c1c1c1c1-0000-0000-0000-0000000000d1', 1)$q$, 'pero no apunta');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
insert into coladas.apuntes (empresa_id, tipo, fecha, turno_id, colada_o, fardos) values ('c1c1c1c1-0000-0000-0000-000000000001', 'C', current_date, 'c1c1c1c1-0000-0000-0000-0000000000a1', 'c1c1c1c1-0000-0000-0000-0000000000d1', 2);
select pruebas.ok((select count(*) = 1 and bool_and(orden > 0) from coladas.apuntes), 'el administrador apunta un consumo (con su orden)');
select pruebas.falla($q$insert into coladas.apuntes (empresa_id, tipo, fecha, colada_o, fardos) values ('c1c1c1c1-0000-0000-0000-000000000001', 'C', current_date - 40, 'c1c1c1c1-0000-0000-0000-0000000000d1', 1)$q$, 'en un mes cerrado no se apunta');
select pruebas.falla($q$update coladas.apuntes set fecha = current_date - 40$q$, 'ni se mueve un apunte a él');
select pruebas.falla($q$insert into coladas.apuntes (empresa_id, tipo, fecha, fardos) values ('c1c1c1c1-0000-0000-0000-000000000001', 'C', current_date, 1)$q$, 'un consumo sin colada no vale');
select pruebas.falla($q$insert into coladas.apuntes (empresa_id, tipo, fecha, colada_o) values ('c1c1c1c1-0000-0000-0000-000000000001', 'X', current_date, 'c1c1c1c1-0000-0000-0000-0000000000d1')$q$, 'ni un tipo raro');
insert into coladas.apuntes (empresa_id, tipo, fecha, kg, centro_id) values ('c1c1c1c1-0000-0000-0000-000000000001', 'G', current_date, -50, 'c1c1c1c1-0000-0000-0000-0000000000c1');
select pruebas.ok((select count(*) = 2 from coladas.apuntes), 'la granalla va sin colada');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'granalla', '{"inicial": 1000, "min": 300}');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'otra', '{}')$q$, 'un ajuste que no existe no vale');
delete from coladas.apuntes where tipo = 'G';
select pruebas.ok((select count(*) = 1 from coladas.apuntes), 'el administrador borra un apunte');
reset role;
select pruebas.ok((select count(*) >= 1 from nucleo.historial where tabla = 'apuntes' and modulo = 'coladas' and accion = 'borrar'), 'y queda en el historial');
rollback;
