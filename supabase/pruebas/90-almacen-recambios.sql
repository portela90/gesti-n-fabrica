-- Almacén 0044: cambios de barras, tornillos y horno; barras rotas para recuperar y tolvas en el taller. Todo inventado.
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
insert into nucleo.empresas (id, codigo, nombre) values ('b1b1b1b1-0000-0000-0000-000000000001', 'fabrica-p', 'Fábrica P'), ('b1b1b1b1-0000-0000-0000-000000000002', 'otra-p', 'Otra P');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('b1b1b1b1-0000-0000-0000-000000000001', 'almacen');
insert into nucleo.centros (id, empresa_id, codigo, nombre) values ('b1b1b1b1-0000-0000-0000-0000000000c1', 'b1b1b1b1-0000-0000-0000-000000000001', 'n1', 'Nave 1');
insert into nucleo.almacenes (id, empresa_id, codigo, nombre, tipo) values ('b1b1b1b1-0000-0000-0000-0000000000a1', 'b1b1b1b1-0000-0000-0000-000000000001', 'gen', 'General', 'general');
insert into nucleo.articulos (id, empresa_id, codigo, nombre) values
  ('b1b1b1b1-0000-0000-0000-0000000000d1', 'b1b1b1b1-0000-0000-0000-000000000001', 'BE-01', 'Barra expulsora 01'),
  ('b1b1b1b1-0000-0000-0000-0000000000d2', 'b1b1b1b1-0000-0000-0000-000000000001', 'BE-02', 'Barra expulsora 02'),
  ('b1b1b1b1-0000-0000-0000-0000000000d3', 'b1b1b1b1-0000-0000-0000-000000000001', 'TT-1', 'Tornillo tope 1'),
  ('b1b1b1b1-0000-0000-0000-0000000000d4', 'b1b1b1b1-0000-0000-0000-000000000001', 'TOL-H', 'Tolva de hierro'),
  ('b1b1b1b1-0000-0000-0000-0000000000d9', 'b1b1b1b1-0000-0000-0000-000000000002', 'X-1', 'De otra unidad');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('b1b1b1b1-0000-0000-0000-0000000000b1', 'b1b1b1b1-0000-0000-0000-000000000001', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, codigo, tipo_id, centro_id) values
  ('b1b1b1b1-0000-0000-0000-0000000000e1', 'b1b1b1b1-0000-0000-0000-000000000001', 'F1', 'b1b1b1b1-0000-0000-0000-0000000000b1', 'b1b1b1b1-0000-0000-0000-0000000000c1');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b1e1'), ('00000000-0000-0000-0000-00000000b1c1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b1e1', 'Encargado'), ('00000000-0000-0000-0000-00000000b1c1', 'Consulta');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b1b1b1b1-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b1e1', 'encargado'), ('00000000-0000-0000-0000-00000000b1c1', 'solo_lectura')) x(u, r);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b1e1', true);
-- barra rota con su tornillo, guardada para recuperar
select almacen.apuntar_cambio_recambio(jsonb_build_object('empresa', 'b1b1b1b1-0000-0000-0000-000000000001', 'fecha', '2026-11-10', 'maquina', 'b1b1b1b1-0000-0000-0000-0000000000e1',
  'articulo', 'b1b1b1b1-0000-0000-0000-0000000000d1', 'almacen', 'b1b1b1b1-0000-0000-0000-0000000000a1', 'cantidad', 2, 'motivo', 'ROTURA', 'seccion', 'barra',
  'tornillo', jsonb_build_object('articulo', 'b1b1b1b1-0000-0000-0000-0000000000d3', 'almacen', 'b1b1b1b1-0000-0000-0000-0000000000a1', 'cantidad', 1), 'guardar', true));
select pruebas.ok((select count(*) = 2 and bool_and(tipo = 'salida' and activos = '{b1b1b1b1-0000-0000-0000-0000000000e1}' and centro_id = 'b1b1b1b1-0000-0000-0000-0000000000c1') from almacen.movimientos),
  'el cambio deja la salida de la barra y la del tornillo, con la máquina y su nave');
select pruebas.ok((select count(*) = 2 from almacen.fichas where maquinas = '{b1b1b1b1-0000-0000-0000-0000000000e1}'), 'la barra y el tornillo quedan apuntados a la F1');
select pruebas.ok((select count(*) = 1 and bool_and(clase = 'recuperar' and cantidad = 2 and movimiento_id is not null) from almacen.fuera), 'las 2 barras rotas quedan guardadas para recuperar');
-- otro cambio en la misma máquina no repite la máquina en la ficha
select almacen.apuntar_cambio_recambio(jsonb_build_object('empresa', 'b1b1b1b1-0000-0000-0000-000000000001', 'fecha', '2026-11-11', 'maquina', 'b1b1b1b1-0000-0000-0000-0000000000e1',
  'articulo', 'b1b1b1b1-0000-0000-0000-0000000000d1', 'almacen', 'b1b1b1b1-0000-0000-0000-0000000000a1', 'cantidad', 1, 'motivo', 'DESGASTE', 'seccion', 'barra'));
select pruebas.ok((select maquinas = '{b1b1b1b1-0000-0000-0000-0000000000e1}' from almacen.fichas where articulo_id = 'b1b1b1b1-0000-0000-0000-0000000000d1'), 'la máquina no se repite');
-- mandar al taller y que vuelvan convertidas en otra barra, una a chatarra
update almacen.fuera set enviado = '2026-11-15', albaran = 'E-1';
select pruebas.falla($q$select almacen.apuntar_vuelta_fuera(jsonb_build_object('empresa', 'b1b1b1b1-0000-0000-0000-000000000001', 'fuera', (select id from almacen.fuera),
  'cantidad', 2, 'chatarra', 1, 'almacen', 'b1b1b1b1-0000-0000-0000-0000000000a1'))$q$, 'no pueden volver más de las que se mandaron');
select almacen.apuntar_vuelta_fuera(jsonb_build_object('empresa', 'b1b1b1b1-0000-0000-0000-000000000001', 'fuera', (select id from almacen.fuera), 'fecha', '2026-11-20',
  'cantidad', 1, 'chatarra', 1, 'articulo', 'b1b1b1b1-0000-0000-0000-0000000000d2', 'almacen', 'b1b1b1b1-0000-0000-0000-0000000000a1', 'importe', '35', 'albaran', 'V-9'));
select pruebas.ok((select count(*) = 1 from almacen.movimientos where tipo = 'entrada' and articulo_id = 'b1b1b1b1-0000-0000-0000-0000000000d2' and cantidad = 1 and albaran = 'V-9'),
  'la recuperada entra en el almacén como la otra barra');
select pruebas.ok((select count(*) = 2 and sum(cantidad) = 2 from almacen.fuera_vueltas), 'una vuelta y una a chatarra');
-- deshacer la vuelta borra su entrada
delete from almacen.fuera_vueltas where tipo = 'vuelta';
select pruebas.ok((select count(*) = 0 from almacen.movimientos where tipo = 'entrada'), 'deshacer la vuelta quita su entrada');
-- tolvas mandadas a reparar
insert into almacen.fuera (empresa_id, clase, fecha, articulo_id, cantidad, enviado) values ('b1b1b1b1-0000-0000-0000-000000000001', 'reparar', '2026-11-21', 'b1b1b1b1-0000-0000-0000-0000000000d4', 2, '2026-11-21');
select pruebas.ok((select count(*) = 1 from almacen.fuera where clase = 'reparar'), 'se apuntan 2 tolvas en el taller');
select pruebas.falla($q$insert into almacen.fuera (empresa_id, clase, articulo_id, cantidad) values ('b1b1b1b1-0000-0000-0000-000000000001', 'reparar', 'b1b1b1b1-0000-0000-0000-0000000000d9', 1)$q$, 'una pieza de otra unidad, no');
-- borrar el cambio quita la barra guardada
delete from almacen.movimientos where fecha = '2026-11-10' and articulo_id = 'b1b1b1b1-0000-0000-0000-0000000000d1';
select pruebas.ok((select count(*) = 0 from almacen.fuera where clase = 'recuperar'), 'borrar el cambio quita la barra guardada');
-- ajuste
select almacen.guardar_ajuste('b1b1b1b1-0000-0000-0000-000000000001', 'recambios', '{"secciones": [{"codigo": "barra", "familia": "barra"}]}');
select pruebas.ok((select count(*) = 1 from nucleo.ajustes where clave = 'recambios'), 'el encargado guarda el ajuste de recambios');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b1c1', true);
select pruebas.ok((select count(*) = 1 from almacen.fuera), 'solo lectura ve lo que está fuera');
select pruebas.falla($q$select almacen.apuntar_cambio_recambio(jsonb_build_object('empresa', 'b1b1b1b1-0000-0000-0000-000000000001', 'maquina', 'b1b1b1b1-0000-0000-0000-0000000000e1',
  'articulo', 'b1b1b1b1-0000-0000-0000-0000000000d1', 'almacen', 'b1b1b1b1-0000-0000-0000-0000000000a1', 'cantidad', 1))$q$, 'pero no apunta cambios');
select pruebas.falla($q$select almacen.guardar_ajuste('b1b1b1b1-0000-0000-0000-000000000001', 'recambios', '{}')$q$, 'ni cambia el ajuste');
rollback;
