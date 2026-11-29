-- Almacén 0050: averías (número solo, lo cambiado por ella, cada cosa en una sola avería, revisados de Limpieza). Todo inventado.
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
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-0000000000b1', 'b4b4b4b4-0000-0000-0000-000000000001', 'iny', 'Inyectora'),
  ('b4b4b4b4-0000-0000-0000-0000000000b2', 'b4b4b4b4-0000-0000-0000-000000000002', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, codigo, tipo_id) values
  ('b4b4b4b4-0000-0000-0000-0000000000e1', 'b4b4b4b4-0000-0000-0000-000000000001', 'F1', 'b4b4b4b4-0000-0000-0000-0000000000b1'),
  ('b4b4b4b4-0000-0000-0000-0000000000e2', 'b4b4b4b4-0000-0000-0000-000000000001', 'F2', 'b4b4b4b4-0000-0000-0000-0000000000b1'),
  ('b4b4b4b4-0000-0000-0000-0000000000e9', 'b4b4b4b4-0000-0000-0000-000000000002', 'F9', 'b4b4b4b4-0000-0000-0000-0000000000b2');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b4e1'), ('00000000-0000-0000-0000-00000000b4c1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b4e1', 'Encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'Consulta');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b4b4b4b4-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b4e1', 'encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'solo_lectura')) x(u, r);

insert into nucleo.almacenes (id, empresa_id, codigo, nombre, tipo) values ('b4b4b4b4-0000-0000-0000-0000000000a1', 'b4b4b4b4-0000-0000-0000-000000000001', 'gen', 'General', 'general');
insert into nucleo.articulos (id, empresa_id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-000000000001', 'RES', 'Resistencia');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
insert into almacen.averias (empresa_id, maquina_id, que) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000e1', 'Resistencia con fallo');
insert into almacen.averias (empresa_id, maquina_id, que) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000e2', 'Eje roto');
select pruebas.ok((select array_agg(numero order by numero) = '{1,2}' from almacen.averias), 'cada avería lleva su número, solo');
select pruebas.falla($q$insert into almacen.averias (empresa_id, maquina_id, que) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000e9', 'X')$q$, 'una máquina de otra unidad, no');
insert into almacen.movimientos (id, empresa_id, tipo, articulo_id, almacen_id, cantidad, activos, motivo) values
  ('b4b4b4b4-0000-0000-0000-0000000000a9', 'b4b4b4b4-0000-0000-0000-000000000001', 'salida', 'b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-0000000000a1', 1, '{b4b4b4b4-0000-0000-0000-0000000000e1}', 'ROTURA');
insert into almacen.averia_enlaces (empresa_id, averia_id, movimiento_id) select 'b4b4b4b4-0000-0000-0000-000000000001', id, 'b4b4b4b4-0000-0000-0000-0000000000a9' from almacen.averias where numero = 1;
select pruebas.ok((select count(*) = 1 from almacen.averia_enlaces), 'la resistencia cambiada cuenta en la avería');
select pruebas.falla($q$insert into almacen.averia_enlaces (empresa_id, averia_id, movimiento_id) select 'b4b4b4b4-0000-0000-0000-000000000001', id, 'b4b4b4b4-0000-0000-0000-0000000000a9' from almacen.averias where numero = 2$q$,
  'lo mismo en dos averías, no');
select pruebas.falla($q$insert into almacen.averia_enlaces (empresa_id, averia_id) select 'b4b4b4b4-0000-0000-0000-000000000001', id from almacen.averias where numero = 2$q$, 'un enlace sin nada, no');
update almacen.averias set causa = 'Desgaste normal', evitable = false, estado = 'cerrada', cerrada = current_date where numero = 1;
select pruebas.ok((select estado = 'cerrada' from almacen.averias where numero = 1), 'se cierra con su causa');
select pruebas.falla($q$update almacen.averias set estado = 'cerrada' where numero = 2$q$, 'cerrada sin fecha de cierre, no');
-- borrar la salida la quita de la avería
delete from almacen.movimientos where id = 'b4b4b4b4-0000-0000-0000-0000000000a9';
select pruebas.ok((select count(*) = 0 from almacen.averia_enlaces), 'borrar el apunte lo quita de la avería');
insert into almacen.movimientos (id, empresa_id, tipo, articulo_id, almacen_id, cantidad) values
  ('b4b4b4b4-0000-0000-0000-0000000000a8', 'b4b4b4b4-0000-0000-0000-000000000001', 'salida', 'b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-0000000000a1', 1);
insert into almacen.averia_revisados (empresa_id, movimiento_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000a8');
select pruebas.ok((select count(*) = 1 from almacen.averia_revisados), 'un cambio de Limpieza revisado: no es avería');
select almacen.guardar_ajuste('b4b4b4b4-0000-0000-0000-000000000001', 'averias', '{"causas": [{"nombre": "Desgaste normal", "evitable": false}]}');
select pruebas.ok((select count(*) = 1 from nucleo.ajustes where clave = 'averias'), 'el encargado guarda el ajuste de averías');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) = 2 from almacen.averias), 'solo lectura ve las averías');
select pruebas.falla($q$insert into almacen.averias (empresa_id, maquina_id, que) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000e1', 'X')$q$, 'pero no abre');
rollback;
