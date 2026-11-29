-- Almacén 0052: aprobaciones (salidas caras y bajas de ejes; aprobar, rechazar y corregir; solo se añade). Todo inventado.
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

insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b4f1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b4f1', 'Técnico');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id) select '00000000-0000-0000-0000-00000000b4f1', id, 'b4b4b4b4-0000-0000-0000-000000000001' from nucleo.roles where codigo = 'tecnico_mant' and empresa_id is null;
insert into nucleo.almacenes (id, empresa_id, codigo, nombre, tipo) values ('b4b4b4b4-0000-0000-0000-0000000000a1', 'b4b4b4b4-0000-0000-0000-000000000001', 'gen', 'General', 'general');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-000000000001', 'BOM', 'Bomba', 'ud');
insert into almacen.precios (articulo_id, empresa_id, precio) values ('b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-000000000001', 450);
insert into almacen.eje_modelos (id, empresa_id, codigo) values ('b4b4b4b4-0000-0000-0000-00000000aa01', 'b4b4b4b4-0000-0000-0000-000000000001', '2.1.A');
insert into almacen.ejes (id, empresa_id, modelo_id, numero, codigo) values ('b4b4b4b4-0000-0000-0000-00000000ab01', 'b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-00000000aa01', 1, '2.1.A-1');
insert into almacen.movimientos (id, empresa_id, tipo, articulo_id, almacen_id, cantidad) values
  ('b4b4b4b4-0000-0000-0000-0000000000a9', 'b4b4b4b4-0000-0000-0000-000000000001', 'salida', 'b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-0000000000a1', 1),
  ('b4b4b4b4-0000-0000-0000-0000000000a8', 'b4b4b4b4-0000-0000-0000-000000000001', 'salida', 'b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-0000000000a1', 0.5);
insert into nucleo.ajustes (empresa_id, modulo, clave, valor) values ('b4b4b4b4-0000-0000-0000-000000000001', 'almacen', 'aprobaciones', '{"desde": "2026-01-01", "salida_eur": 300, "baja_eje": true}');
update almacen.ejes set estado = 'baja';
select pruebas.ok((select baja_en = current_date from almacen.ejes), 'al darlo de baja se apunta el día');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
select pruebas.ok((select count(*) = 2 and count(*) filter (where tipo = 'mov' and eur = 450 and estado is null) = 1 and count(*) filter (where tipo = 'eje') = 1
                     from almacen.por_aprobar('b4b4b4b4-0000-0000-0000-000000000001')), 'piden visto bueno la salida de 450 € (la de 225 no) y la baja del eje');
-- el técnico (apunta pero no aprueba): no puede aprobar
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4f1', true);
select pruebas.falla($q$insert into almacen.aprobaciones (empresa_id, movimiento_id, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000a9', 'ok')$q$, 'quien no aprueba, no aprueba');
select pruebas.ok((select eur is null from almacen.por_aprobar('b4b4b4b4-0000-0000-0000-000000000001') where tipo = 'mov'), 'ni ve el importe');
-- el encargado rechaza; el técnico lo corrige
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
insert into almacen.aprobaciones (empresa_id, movimiento_id, estado, motivo) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000a9', 'no', 'Era otra bomba');
select pruebas.ok((select estado = 'no' and motivo = 'Era otra bomba' and por = 'Encargado' from almacen.por_aprobar('b4b4b4b4-0000-0000-0000-000000000001') where tipo = 'mov'), 'rechazada, con su motivo y quién');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4f1', true);
insert into almacen.aprobaciones (empresa_id, movimiento_id, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000a9', 'corr');
select pruebas.ok((select estado = 'corr' from almacen.por_aprobar('b4b4b4b4-0000-0000-0000-000000000001') where tipo = 'mov'), 'quien apunta la marca como corregida');
select pruebas.falla($q$update almacen.aprobaciones set estado = 'ok'$q$, 'un visto bueno no se cambia');
select pruebas.falla($q$delete from almacen.aprobaciones$q$, 'ni se borra');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
insert into almacen.aprobaciones (empresa_id, eje_id, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-00000000ab01', 'ok');
select pruebas.ok((select estado = 'ok' from almacen.por_aprobar('b4b4b4b4-0000-0000-0000-000000000001') where tipo = 'eje'), 'el encargado aprueba la baja del eje');
rollback;
