-- Almacén 0042: cambios de pistón con su salida, marcas de SAP y zona de usados (con sus entradas). Todo inventado.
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

insert into nucleo.empresas (id, codigo, nombre) values ('b0b0b0b0-0000-0000-0000-000000000001', 'fabrica-p', 'Fábrica P'), ('b0b0b0b0-0000-0000-0000-000000000002', 'otra-p', 'Otra P');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('b0b0b0b0-0000-0000-0000-000000000001', 'almacen');
insert into nucleo.centros (id, empresa_id, codigo, nombre) values ('b0b0b0b0-0000-0000-0000-0000000000c1', 'b0b0b0b0-0000-0000-0000-000000000001', 'n1', 'Nave 1');
insert into nucleo.almacenes (id, empresa_id, codigo, nombre, tipo) values
  ('b0b0b0b0-0000-0000-0000-0000000000a1', 'b0b0b0b0-0000-0000-0000-000000000001', 'gen', 'General', 'general'),
  ('b0b0b0b0-0000-0000-0000-0000000000a2', 'b0b0b0b0-0000-0000-0000-000000000001', 'n1', 'Producción N1', 'produccion');
insert into nucleo.articulos (id, empresa_id, codigo, nombre) values
  ('b0b0b0b0-0000-0000-0000-0000000000d1', 'b0b0b0b0-0000-0000-0000-000000000001', 'P-80', 'Pistón Ø 80'),
  ('b0b0b0b0-0000-0000-0000-0000000000d9', 'b0b0b0b0-0000-0000-0000-000000000002', 'X-1', 'De otra unidad');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('b0b0b0b0-0000-0000-0000-0000000000b1', 'b0b0b0b0-0000-0000-0000-000000000001', 'iny', 'Inyectora'),
  ('b0b0b0b0-0000-0000-0000-0000000000b2', 'b0b0b0b0-0000-0000-0000-000000000002', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, codigo, tipo_id) values
  ('b0b0b0b0-0000-0000-0000-0000000000e1', 'b0b0b0b0-0000-0000-0000-000000000001', 'F1', 'b0b0b0b0-0000-0000-0000-0000000000b1'),
  ('b0b0b0b0-0000-0000-0000-0000000000e2', 'b0b0b0b0-0000-0000-0000-000000000001', 'F2', 'b0b0b0b0-0000-0000-0000-0000000000b1'),
  ('b0b0b0b0-0000-0000-0000-0000000000e9', 'b0b0b0b0-0000-0000-0000-000000000002', 'F9', 'b0b0b0b0-0000-0000-0000-0000000000b2');
insert into nucleo.personas (id, empresa_id, nombre) values ('b0b0b0b0-0000-0000-0000-0000000000f1', 'b0b0b0b0-0000-0000-0000-000000000001', 'Operario 37');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b0a1'), ('00000000-0000-0000-0000-00000000b0e1'), ('00000000-0000-0000-0000-00000000b0c1'), ('00000000-0000-0000-0000-00000000b0f1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b0a1', 'Admin'), ('00000000-0000-0000-0000-00000000b0e1', 'Encargado'),
  ('00000000-0000-0000-0000-00000000b0c1', 'Consulta'), ('00000000-0000-0000-0000-00000000b0f1', 'Operario');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b0b0b0b0-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b0a1', 'admin_empresa'), ('00000000-0000-0000-0000-00000000b0e1', 'encargado'),
               ('00000000-0000-0000-0000-00000000b0c1', 'solo_lectura'), ('00000000-0000-0000-0000-00000000b0f1', 'operario')) x(u, r);
insert into nucleo.rol_permisos (rol_id, permiso) select id, 'almacen.sap.apuntar' from nucleo.roles where codigo = 'encargado' and empresa_id is null on conflict do nothing;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0e1', true);
insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, creado_por) values
  ('b0b0b0b0-0000-0000-0000-000000000001', '2026-11-01', 'entrada', 'b0b0b0b0-0000-0000-0000-0000000000d1', 'b0b0b0b0-0000-0000-0000-0000000000a1', 10, auth.uid());
create temp table t (id uuid);
insert into t select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'fecha', '2026-11-05',
  'activo', 'b0b0b0b0-0000-0000-0000-0000000000e1', 'diametro', 'Ø 80', 'cantidad', 2, 'motivo', 'DESGASTE', 'destino', 'zona',
  'persona', 'b0b0b0b0-0000-0000-0000-0000000000f1', 'relevo', 'Mañana',
  'descontar', jsonb_build_object('articulo', 'b0b0b0b0-0000-0000-0000-0000000000d1', 'almacen', 'b0b0b0b0-0000-0000-0000-0000000000a1')));
select pruebas.ok((select count(*) = 1 from almacen.pistones), 'el encargado apunta un cambio de pistón');
select pruebas.ok((select m.tipo = 'salida' and m.cantidad = 2 and m.activos = '{b0b0b0b0-0000-0000-0000-0000000000e1}' and m.nota = 'Cambio de pistón · DESGASTE'
                     from almacen.pistones p join almacen.movimientos m on m.id = p.movimiento_id), 'con su salida del almacén');
select pruebas.ok((select cantidad = 8 from almacen.stock where articulo_id = 'b0b0b0b0-0000-0000-0000-0000000000d1'), 'y baja el stock');
select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'activo', 'b0b0b0b0-0000-0000-0000-0000000000e2', 'diametro', 'Ø 70'));
select pruebas.ok((select count(*) = 1 from almacen.pistones where movimiento_id is null), 'sin descontar: solo el cambio');
select pruebas.falla($q$select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'activo', 'b0b0b0b0-0000-0000-0000-0000000000e9', 'diametro', 'Ø 70'))$q$,
  'en una máquina de otra unidad, no');
-- SAP
insert into almacen.sap (empresa_id, piston_id) select 'b0b0b0b0-0000-0000-0000-000000000001', id from t;
select pruebas.ok((select count(*) = 1 from almacen.sap), 'el encargado lo marca como metido en SAP');
select pruebas.falla($q$insert into almacen.sap (empresa_id, piston_id) select 'b0b0b0b0-0000-0000-0000-000000000001', id from t$q$, 'dos veces, no');
-- usados: recepción con su entrada; deshacer la borra
create temp table u (id uuid);
insert into u select almacen.apuntar_usados('b0b0b0b0-0000-0000-0000-000000000001', '2026-11-10', 'recep', '{"ok": {"Ø 90": 3}, "como": {"Ø 90": "Ø 80"}}',
  jsonb_build_array(jsonb_build_object('articulo', 'b0b0b0b0-0000-0000-0000-0000000000d1', 'almacen', 'b0b0b0b0-0000-0000-0000-0000000000a1', 'cantidad', 3, 'nota', 'Recuperado (era Ø 90)')));
select pruebas.ok((select cantidad = 11 from almacen.stock where articulo_id = 'b0b0b0b0-0000-0000-0000-0000000000d1'), 'los recuperados entran en el stock');
select pruebas.ok((select (extra->>'recuperado')::boolean from almacen.movimientos where nota = 'Recuperado (era Ø 90)'), 'marcados como recuperados');
select pruebas.falla($q$insert into almacen.usados (empresa_id, tipo) values ('b0b0b0b0-0000-0000-0000-000000000001', 'otra')$q$, 'tipo raro, no');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0c1', true);
select pruebas.ok((select count(*) = 2 from almacen.pistones), 'solo lectura ve los cambios');
select pruebas.falla($q$select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'activo', 'b0b0b0b0-0000-0000-0000-0000000000e1', 'diametro', 'Ø 70'))$q$,
  'pero no apunta');
select pruebas.falla($q$insert into almacen.sap (empresa_id, piston_id) select 'b0b0b0b0-0000-0000-0000-000000000001', id from almacen.pistones where movimiento_id is null$q$, 'ni marca SAP');
delete from almacen.pistones;
select pruebas.ok((select count(*) = 2 from almacen.pistones), 'ni borra');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0e1', true);
delete from almacen.usados where id = (select id from u);
select pruebas.ok((select cantidad = 8 from almacen.stock where articulo_id = 'b0b0b0b0-0000-0000-0000-0000000000d1'), 'deshacer la recepción quita sus entradas');
delete from almacen.pistones where id = (select id from t);
select pruebas.ok((select cantidad = 10 from almacen.stock where articulo_id = 'b0b0b0b0-0000-0000-0000-0000000000d1'), 'borrar el cambio devuelve el pistón al stock');
select pruebas.ok((select count(*) = 0 from almacen.sap), 'y su marca de SAP');
reset role;
select pruebas.ok((select count(*) > 0 from nucleo.historial where tabla = 'pistones'), 'queda en el historial');
rollback;
