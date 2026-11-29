-- Almacén 0049: ronda de consumos (marcas de los pasos y ajuste «ronda»). Todo inventado.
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
insert into almacen.ronda_marcas (empresa_id, fecha, paso) values ('b4b4b4b4-0000-0000-0000-000000000001', '2026-11-25', 'p1');
insert into almacen.ronda_marcas (empresa_id, fecha, paso, nada) values ('b4b4b4b4-0000-0000-0000-000000000001', '2026-11-25', 'gr', true);
select pruebas.ok((select count(*) = 2 from almacen.ronda_marcas), 'el encargado marca dos pasos de la ronda');
select almacen.guardar_ajuste('b4b4b4b4-0000-0000-0000-000000000001', 'ronda', '{"pasos": [{"id": "p1", "tipo": "pistones"}]}');
select pruebas.ok((select count(*) = 1 from nucleo.ajustes where clave = 'ronda'), 'y guarda los pasos');
select pruebas.falla($q$select almacen.guardar_ajuste('b4b4b4b4-0000-0000-0000-000000000001', 'ronda', '{"pasos": 3}')$q$, 'los pasos tienen que ser una lista');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) = 2 from almacen.ronda_marcas), 'solo lectura las ve');
select pruebas.falla($q$insert into almacen.ronda_marcas (empresa_id, paso) values ('b4b4b4b4-0000-0000-0000-000000000001', 'c1')$q$, 'pero no marca');
rollback;
