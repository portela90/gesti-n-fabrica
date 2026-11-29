-- 0068: Coladas, aprobaciones, motivo de un ajuste y registro de cambios. Todo inventado.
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
insert into coladas.apuntes (id, empresa_id, tipo, fecha, colada_o, fardos, kg) values
  ('c1c1c1c1-0000-0000-0000-00000000aa01', 'c1c1c1c1-0000-0000-0000-000000000001', 'A', current_date, 'c1c1c1c1-0000-0000-0000-0000000000d1', 3, 2100);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'aprobaciones', jsonb_build_object('desde', current_date - 5, 'ajuste_kg', 1000));
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'aprobaciones', '{"quien": []}')$q$, 'en las aprobaciones solo desde y ajuste_kg');
insert into coladas.aprobaciones (empresa_id, apunte_id, estado, motivo) values ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000aa01', 'no', 'cuéntalo otra vez');
select pruebas.ok((select estado = 'no' and por = 'Jefa' from coladas.aprobaciones_lista('c1c1c1c1-0000-0000-0000-000000000001')), 'el administrador rechaza, con su nombre');
select pruebas.falla($q$update coladas.aprobaciones set estado = 'ok'$q$, 'un visto bueno no se cambia');
select pruebas.falla($q$insert into coladas.aprobaciones (empresa_id, apunte_id, estado, creado_por) values ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000aa01', 'ok', '00000000-0000-0000-0000-0000000c01f3')$q$, 'ni se da en nombre de otro');
select coladas.poner_motivo('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000aa01', 'colada');
select pruebas.ok((select extra->>'mot' = 'colada' from coladas.apuntes where id = 'c1c1c1c1-0000-0000-0000-00000000aa01'), 'se pone el motivo de un ajuste');
select pruebas.falla($q$select coladas.poner_motivo('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000aa01', 'otro')$q$, 'solo los motivos que hay');
select pruebas.ok((select count(*) >= 2 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001')), 'el registro de cambios');
select pruebas.ok((select count(*) >= 1 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001') where tabla = 'apuntes' and accion = 'cambiar' and quien = 'Jefa'), 'con quién lo cambió');
select pruebas.ok((select count(*) >= 1 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001') where tabla = 'apuntes' and accion = 'crear' and quien is null), 'lo hecho directo en la base de datos, sin nadie');
select pruebas.ok((select count(*) >= 1 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001') where tabla = 'ajustes'), 'y los ajustes de Coladas');
select pruebas.ok((select count(*) = 0 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001', '2020-01')), 'el de un mes, solo sus apuntes');
-- la de solo lectura ve (también el registro), pero no aprueba; el operario no ve Coladas
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.falla($q$insert into coladas.aprobaciones (empresa_id, apunte_id, estado) values ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-00000000aa01', 'ok')$q$, 'la de solo lectura no aprueba');
select pruebas.ok((select count(*) >= 1 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001')), 've el registro (tiene coladas.*.ver)');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.falla($q$select * from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001')$q$, 'el operario no ve el registro');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.ok((select count(*) = 1 from coladas.aprobaciones_lista('c1c1c1c1-0000-0000-0000-000000000001')), 'pero ve los vistos buenos');
reset role;
rollback;
