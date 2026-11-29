-- Almacén 0045: contenedores (alta, cambio en una máquina con historial, solo uno por máquina). Todo inventado.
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
  ('b4b4b4b4-0000-0000-0000-0000000000a1', 'b4b4b4b4-0000-0000-0000-000000000001', 'D5-01', 'D5', '01'),
  ('b4b4b4b4-0000-0000-0000-0000000000a2', 'b4b4b4b4-0000-0000-0000-000000000001', 'D5-02', 'D5', '02');
select pruebas.ok((select count(*) = 2 and bool_and(estado = 'estanteria') from almacen.contenedores), 'el encargado da de alta dos contenedores en la estantería');
select pruebas.falla($q$insert into almacen.contenedores (empresa_id, codigo, tipo, numero) values ('b4b4b4b4-0000-0000-0000-000000000001', 'D5-01', 'D5', '01')$q$, 'dos con el mismo código, no');
-- poner el D5-01 en la F1
select almacen.cambiar_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'fecha', '2026-11-20', 'maquina', 'b4b4b4b4-0000-0000-0000-0000000000e1', 'poner', 'b4b4b4b4-0000-0000-0000-0000000000a1'));
select pruebas.ok((select maquina_id = 'b4b4b4b4-0000-0000-0000-0000000000e1' and maquina_desde = '2026-11-20' from almacen.contenedores where codigo = 'D5-01'), 'el D5-01 queda puesto en la F1');
-- cambiarlo por el D5-02: el D5-01 va al taller
select almacen.cambiar_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'fecha', '2026-11-25', 'maquina', 'b4b4b4b4-0000-0000-0000-0000000000e1',
  'poner', 'b4b4b4b4-0000-0000-0000-0000000000a2', 'destino', 'taller', 'quien_texto', 'Operario 7'));
select pruebas.ok((select estado = 'taller' and maquina_id is null from almacen.contenedores where codigo = 'D5-01'), 'el quitado va al taller');
select pruebas.ok((select maquina_id is not null from almacen.contenedores where codigo = 'D5-02'), 'y el D5-02 queda puesto');
select pruebas.ok((select count(*) = 2 from almacen.contenedor_cambios where maquina_id = 'b4b4b4b4-0000-0000-0000-0000000000e1'), 'con su historial');
-- ponerlo en la F2: se quita de la F1
select almacen.cambiar_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'maquina', 'b4b4b4b4-0000-0000-0000-0000000000e2', 'poner', 'b4b4b4b4-0000-0000-0000-0000000000a2'));
select pruebas.ok((select maquina_id = 'b4b4b4b4-0000-0000-0000-0000000000e2' from almacen.contenedores where codigo = 'D5-02'), 'puesto en otra máquina, se quita de la primera');
select pruebas.ok((select count(*) = 1 from almacen.contenedor_cambios where maquina_id = 'b4b4b4b4-0000-0000-0000-0000000000e1' and quitado_id = 'b4b4b4b4-0000-0000-0000-0000000000a2' and puesto_id is null),
  'y en el historial de la primera sale que se quitó');
-- solo quitar
select almacen.cambiar_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'maquina', 'b4b4b4b4-0000-0000-0000-0000000000e2', 'destino', 'baja'));
select pruebas.ok((select estado = 'baja' and maquina_id is null from almacen.contenedores where codigo = 'D5-02'), 'solo quitar, de baja');
select pruebas.falla($q$update almacen.contenedores set maquina_id = 'b4b4b4b4-0000-0000-0000-0000000000e9' where codigo = 'D5-01'$q$, 'una máquina de otra unidad, no');
select pruebas.falla($q$update almacen.contenedores set estado = 'taller', maquina_id = 'b4b4b4b4-0000-0000-0000-0000000000e1' where codigo = 'D5-01'$q$, 'en el taller y puesto a la vez, no');
select almacen.guardar_ajuste('b4b4b4b4-0000-0000-0000-000000000001', 'contenedores', '{"largos": [{"letra": "D", "mm": 470}], "diametros": [], "tipos": ["D5"]}');
select pruebas.ok((select count(*) = 1 from nucleo.ajustes where clave = 'contenedores'), 'el encargado guarda el ajuste de contenedores');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) = 2 from almacen.contenedores), 'solo lectura ve los contenedores');
select pruebas.falla($q$select almacen.cambiar_contenedor(jsonb_build_object('empresa', 'b4b4b4b4-0000-0000-0000-000000000001', 'maquina', 'b4b4b4b4-0000-0000-0000-0000000000e1', 'poner', 'b4b4b4b4-0000-0000-0000-0000000000a1'))$q$,
  'pero no cambia contenedores');
rollback;
