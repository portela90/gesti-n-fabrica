-- Almacén 0054: acciones apuntadas al investigar (causa, acción, comprobar). Todo inventado.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;
create function pruebas.falla(orden text, msg text) returns void language plpgsql as $$
begin
  begin execute orden; exception when others then raise notice 'ok: % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: % — debería haber dado error y no lo dio', msg;
end $$;
grant usage on schema pruebas to authenticated;
grant execute on all functions in schema pruebas to authenticated;
insert into nucleo.empresas (id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-000000000001', 'fabrica-p', 'Fábrica P'), ('b4b4b4b4-0000-0000-0000-000000000002', 'otra-p', 'Otra P');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('b4b4b4b4-0000-0000-0000-000000000001', 'almacen');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b4e1'), ('00000000-0000-0000-0000-00000000b4c1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b4e1', 'Encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'Consulta');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b4b4b4b4-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b4e1', 'encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'solo_lectura')) x(u, r);


insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-0000000000b1', 'b4b4b4b4-0000-0000-0000-000000000001', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, codigo, tipo_id) values ('b4b4b4b4-0000-0000-0000-0000000000e1', 'b4b4b4b4-0000-0000-0000-000000000001', 'F1', 'b4b4b4b4-0000-0000-0000-0000000000b1');
insert into almacen.averias (id, empresa_id, maquina_id, fecha, que) values ('b4b4b4b4-0000-0000-0000-0000000000a1', 'b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000e1', '2026-11-20', 'Pistón roto');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
insert into almacen.acciones (id, empresa_id, titulo, filtro, causa, accion, responsable, revisar, antes, estado, averia_id)
values ('b4b4b4b4-0000-0000-0000-0000000000f1', 'b4b4b4b4-0000-0000-0000-000000000001', 'F1', '{"maq": "x"}', 'Pistones rotos', 'Revisar la refrigeración', 'Mantenimiento', '2026-12-27', '{"pd": 2}', 'abierta', 'b4b4b4b4-0000-0000-0000-0000000000a1');
select pruebas.ok((select count(*) = 1 from almacen.acciones), 'quien apunta guarda una acción, unida a su avería');
insert into almacen.acciones (empresa_id, titulo, causa, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'Guantes', 'Más producción', 'cerrada');
select pruebas.ok((select count(*) = 2 from almacen.acciones), 'y una conclusión sin acción (cerrada)');
select pruebas.falla($q$insert into almacen.acciones (empresa_id, titulo, causa, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'X', 'Y', 'abierta')$q$, 'abierta necesita acción y fecha de comprobar');
select pruebas.falla($q$insert into almacen.acciones (empresa_id, titulo, causa, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'X', ' ', 'cerrada')$q$, 'la causa no puede ir vacía');
update almacen.acciones set estado = 'funciono', resultado = '{"pct": -40}' where id = 'b4b4b4b4-0000-0000-0000-0000000000f1';
select pruebas.ok((select estado = 'funciono' from almacen.acciones where id = 'b4b4b4b4-0000-0000-0000-0000000000f1'), 'se cierra como «ha funcionado»');
delete from almacen.acciones where titulo = 'Guantes';
select pruebas.ok((select count(*) = 1 from almacen.acciones), 'quien corrige la borra');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) = 1 from almacen.acciones), 'solo lectura las ve');
delete from almacen.acciones;
update almacen.acciones set estado = 'no';
select pruebas.ok((select count(*) = 1 and bool_and(estado = 'funciono') from almacen.acciones), 'pero ni la borra ni la cierra');
select pruebas.falla($q$insert into almacen.acciones (empresa_id, titulo, causa, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'X', 'Y', 'cerrada')$q$, 'pero no apunta');
rollback;
