-- Almacén 0046: pegatinas de los contenedores, para el taller, ampliado con código nuevo y su historial. Todo inventado.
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

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
insert into almacen.contenedores (id, empresa_id, codigo, tipo, numero) values
  ('b4b4b4b4-0000-0000-0000-0000000000a1', 'b4b4b4b4-0000-0000-0000-000000000001', 'D4-03', 'D4', '03'),
  ('b4b4b4b4-0000-0000-0000-0000000000a2', 'b4b4b4b4-0000-0000-0000-000000000001', 'D5-01', 'D5', '01'),
  ('b4b4b4b4-0000-0000-0000-0000000000a3', 'b4b4b4b4-0000-0000-0000-000000000001', 'D4-04', 'D4', '04');
-- naranja y luego roja que se puede ampliar
select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'pegatina', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a1', 'pegatina', 'naranja'));
select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'pegatina', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a1', 'pegatina', 'roja', 'ampliar', true));
select pruebas.ok((select pegatina = 'roja' and estado = 'estanteria' from almacen.contenedores where codigo = 'D4-03'), 'con la roja y ampliable sigue en la estantería, para el taller');
select pruebas.ok((select count(*) = 2 from almacen.contenedor_eventos where tipo = 'pegatina'), 'cada pegatina queda en su historial');
-- roja que no se puede ampliar: de baja
select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'pegatina', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a3', 'pegatina', 'roja', 'ampliar', false));
select pruebas.ok((select estado = 'baja' from almacen.contenedores where codigo = 'D4-04'), 'si no se puede ampliar, de baja');
-- al taller y vuelve ampliado con código nuevo
select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'enviar', 'fecha', '2026-11-20',
  'contenedores', jsonb_build_array('b4b4b4b4-0000-0000-0000-0000000000a1'), 'albaran', 'E-5'));
select pruebas.ok((select estado = 'taller' from almacen.contenedores where codigo = 'D4-03'), 'mandado al taller');
select pruebas.falla($q$select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'vuelta', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a1',
  'ampliado', true, 'tipo', 'D5', 'numero', '1'))$q$, 'no puede volver con un código que ya existe');
select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'vuelta', 'fecha', '2026-11-28', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a1',
  'ampliado', true, 'tipo', 'd5', 'numero', '2', 'importe', '120'));
select pruebas.ok((select codigo = 'D5-02' and tipo = 'D5' and estado = 'estanteria' and pegatina is null from almacen.contenedores where id = 'b4b4b4b4-0000-0000-0000-0000000000a1'),
  'vuelve ampliado como D5-02, a la estantería y sin pegatina');
select pruebas.ok((select datos->>'codigo_antes' = 'D4-03' and (datos->>'importe')::numeric = 120 from almacen.contenedor_eventos where tipo = 'ampliado'), 'su historial dice que era el D4-03');
select pruebas.falla($q$select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'vuelta', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a2', 'ampliado', false))$q$,
  'no vuelve del taller uno que no estaba allí');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) >= 5 from almacen.contenedor_eventos), 'solo lectura ve el historial');
select pruebas.falla($q$select almacen.evento_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'accion', 'pegatina', 'contenedor', 'b4b4b4b4-0000-0000-0000-0000000000a2', 'pegatina', 'verde'))$q$,
  'pero no pone pegatinas');
rollback;
