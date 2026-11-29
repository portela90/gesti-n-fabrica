-- 0069: Coladas, precios del aluminio, nº de pedido y proveedores de aluminio. Todo inventado.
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
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-10', 'c1c1c1c1-0000-0000-0000-0000000000b1', 'c1c1c1c1-0000-0000-0000-0000000000e1', 2787.5);
select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-10', null, 'c1c1c1c1-0000-0000-0000-0000000000e1', 2700);
select pruebas.ok((select count(*) = 2 from coladas.precios), 'un precio de proveedor y uno general');
select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-10', null, 'c1c1c1c1-0000-0000-0000-0000000000e1', 2750);
select pruebas.ok((select count(*) = 2 and max(eur_t) filter (where proveedor_id is null) = 2750 from coladas.precios), 'volver a ponerlo lo cambia, no lo repite');
select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-10', null, 'c1c1c1c1-0000-0000-0000-0000000000e1', null);
select pruebas.ok((select count(*) = 1 from coladas.precios), 'y vacío lo quita');
select pruebas.falla($q$select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-13', null, 'c1c1c1c1-0000-0000-0000-0000000000e1', 1)$q$, 'un mes raro no vale');
select pruebas.falla($q$select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-10', null, 'c1c1c1c1-0000-0000-0000-0000000000e1', -3)$q$, 'ni un precio negativo');
select coladas.poner_pedido('c1c1c1c1-0000-0000-0000-000000000001', '2026-10', 'c1c1c1c1-0000-0000-0000-0000000000b1', ' 4500123 ');
select pruebas.ok((select numero = '4500123' from coladas.pedidos), 'el nº de pedido');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'proveedores', '["c1c1c1c1-0000-0000-0000-0000000000b1"]');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'proveedores', '["c1c1c1c1-0000-0000-0000-0000000000e1"]')$q$, 'los proveedores de aluminio tienen que ser proveedores');
-- la de solo lectura ve los precios (coladas.*.ver) pero no los cambia; el operario no los ve
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.ok((select count(*) = 1 from coladas.precios), 'la de solo lectura ve los precios');
select pruebas.falla($q$select coladas.poner_precio('c1c1c1c1-0000-0000-0000-000000000001', '2026-11', null, 'c1c1c1c1-0000-0000-0000-0000000000e1', 1)$q$, 'pero no los pone');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.ok((select count(*) = 0 from coladas.precios), 'el operario no ve los precios');
reset role;
select pruebas.ok((select count(*) >= 3 from nucleo.historial where tabla = 'precios' and modulo = 'coladas'), 'los precios quedan en el historial');
rollback;
