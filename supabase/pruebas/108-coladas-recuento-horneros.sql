-- 0065: Coladas, recuento diario y horneros (fichas de trabajador). Todo inventado.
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
insert into nucleo.turnos (id, empresa_id, codigo, nombre, orden) values ('c1c1c1c1-0000-0000-0000-0000000000a2', 'c1c1c1c1-0000-0000-0000-000000000001', 't', 'Tarde', 2);
insert into nucleo.personas (id, empresa_id, nombre) values ('c2c2c2c2-0000-0000-0000-0000000000f9', 'c2c2c2c2-0000-0000-0000-000000000001', 'De otra');

set role authenticated;
-- la de solo lectura ve, pero no apunta ni pone horneros
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.falla($q$insert into coladas.recuentos (empresa_id, centro_id, fecha, contado) values ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000c1', current_date, '{}')$q$, 'la de solo lectura no guarda recuentos');
select pruebas.falla($q$select coladas.nuevo_hornero('c1c1c1c1-0000-0000-0000-000000000001', 'Nuevo')$q$, 'ni da de alta horneros');
select pruebas.ok((select count(*) = 0 from coladas.horneros_lista('c1c1c1c1-0000-0000-0000-000000000001')), 'pero ve la lista (vacía)');
-- el operario no ve Coladas
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.falla($q$select * from coladas.horneros_lista('c1c1c1c1-0000-0000-0000-000000000001')$q$, 'el operario no ve los horneros');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
insert into coladas.recuentos (empresa_id, centro_id, fecha, turno_id, hora, contado) values
  ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000c1', current_date, 'c1c1c1c1-0000-0000-0000-0000000000a1', '08:10', '{"c1c1c1c1-0000-0000-0000-0000000000d1": 8}');
select pruebas.ok((select count(*) = 1 from coladas.recuentos), 'el administrador guarda un recuento');
select pruebas.falla($q$insert into coladas.recuentos (empresa_id, centro_id, fecha, contado) values ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000c1', current_date, '[]')$q$, 'lo contado tiene que ser un objeto');
select pruebas.falla($q$update coladas.recuentos set hora = '09:00'$q$, 'un recuento no se cambia');
select pruebas.falla($q$delete from coladas.recuentos$q$, 'ni se borra');
-- horneros: con una ficha que ya hay y con un nombre nuevo (se le hace la ficha)
select coladas.nuevo_hornero('c1c1c1c1-0000-0000-0000-000000000001', null, 'c1c1c1c1-0000-0000-0000-0000000000f2');
select pruebas.ok((select coladas.nuevo_hornero('c1c1c1c1-0000-0000-0000-000000000001', '  Hornera Nueva ')) is not null, 'hornero nuevo con solo el nombre');
select pruebas.ok((select count(*) = 2 from coladas.horneros_lista('c1c1c1c1-0000-0000-0000-000000000001')), 'hay dos horneros');
reset role;
select pruebas.ok((select categoria = 'Hornero' from nucleo.personas where nombre = 'Hornera Nueva'), 'y tiene su ficha de trabajador de la Fábrica');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
select coladas.nuevo_hornero('c1c1c1c1-0000-0000-0000-000000000001', 'hornera nueva');
select pruebas.ok((select count(*) = 2 from coladas.horneros_lista('c1c1c1c1-0000-0000-0000-000000000001')), 'el mismo nombre no hace otra ficha');
select pruebas.falla($q$select coladas.nuevo_hornero('c1c1c1c1-0000-0000-0000-000000000001', null, 'c2c2c2c2-0000-0000-0000-0000000000f9')$q$, 'una ficha de otra unidad de trabajo no vale');
select pruebas.falla($q$select coladas.nuevo_hornero('c1c1c1c1-0000-0000-0000-000000000001', ' ')$q$, 'sin nombre no vale');
select pruebas.ok((select count(*) >= 1 from coladas.fichas_sin_hornero('c1c1c1c1-0000-0000-0000-000000000001') where nombre = 'Jefa Col'), 'las fichas que aún no son horneros');
select coladas.renombrar_hornero('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000f2', 'Oper Cambiado');
select pruebas.ok((select count(*) = 1 from coladas.horneros_lista('c1c1c1c1-0000-0000-0000-000000000001') where nombre = 'Oper Cambiado'), 'se cambia el nombre (el de su ficha)');
select pruebas.falla($q$select coladas.renombrar_hornero('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000f1', 'X')$q$, 'solo el de un hornero');
update coladas.horneros set baja = now() where persona_id = 'c1c1c1c1-0000-0000-0000-0000000000f2';
select pruebas.ok((select baja is not null from coladas.horneros_lista('c1c1c1c1-0000-0000-0000-000000000001') where persona_id = 'c1c1c1c1-0000-0000-0000-0000000000f2'), 'se quita de las listas (baja)');
-- semana y cambio de un día
insert into coladas.horneros_semana (empresa_id, lunes, centro_id, turno_id, puesto, personas) values
  ('c1c1c1c1-0000-0000-0000-000000000001', date_trunc('week', current_date)::date, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000a1', 'carga', '{c1c1c1c1-0000-0000-0000-0000000000f2}');
select pruebas.falla($q$insert into coladas.horneros_semana (empresa_id, lunes, centro_id, turno_id, personas) values ('c1c1c1c1-0000-0000-0000-000000000001', date_trunc('week', current_date)::date + 1, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000a1', '{}')$q$, 'la semana empieza en lunes');
select pruebas.falla($q$insert into coladas.horneros_semana (empresa_id, lunes, centro_id, turno_id, puesto) values ('c1c1c1c1-0000-0000-0000-000000000001', date_trunc('week', current_date)::date, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000a1', 'otro')$q$, 'solo los puestos carga y cuchara');
insert into coladas.horneros_dia (empresa_id, fecha, centro_id, turno_id, puesto, personas) values
  ('c1c1c1c1-0000-0000-0000-000000000001', current_date, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000a1', 'cuchara', '{}');
select pruebas.ok((select count(*) = 1 from coladas.horneros_dia), 'un cambio de un día');
delete from coladas.horneros_dia;
select pruebas.ok((select count(*) = 0 from coladas.horneros_dia), 'y se quita');
-- ajustes nuevos
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'rotacion', '{"c1c1c1c1-0000-0000-0000-0000000000a1": "c1c1c1c1-0000-0000-0000-0000000000a2", "c1c1c1c1-0000-0000-0000-0000000000a2": "c1c1c1c1-0000-0000-0000-0000000000a1"}');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'rotacion', '{"c1c1c1c1-0000-0000-0000-0000000000a1": "c1c1c1c1-0000-0000-0000-0000000000e1"}')$q$, 'la rotación solo con relevos de verdad');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'envio_parte', '{"tel": "34600000000", "email": "jefe@ejemplo.invalid"}');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'envio_parte', '{"tel": "+34 600"}')$q$, 'el móvil solo con números');
select pruebas.ok((select count(*) = 2 from nucleo.ajustes where modulo = 'coladas' and clave in ('rotacion', 'envio_parte')), 'se guardan la rotación y a quién se manda el parte');
-- la de solo lectura puede guardar a quién se manda el parte (lo usa al mandarlo) pero no la rotación
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'rotacion', '{}')$q$, 'la de solo lectura no cambia la rotación');
select pruebas.falla($q$insert into coladas.horneros_dia (empresa_id, fecha, centro_id, turno_id) values ('c1c1c1c1-0000-0000-0000-000000000001', current_date, 'c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-0000000000a1')$q$, 'ni pone horneros');
reset role;
select pruebas.ok((select count(*) >= 1 from nucleo.historial where tabla = 'horneros' and modulo = 'coladas'), 'los horneros quedan en el historial');
rollback;
