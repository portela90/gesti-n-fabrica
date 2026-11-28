-- Almacén 0041: artículos sin aviso, ajustes nuevos (relevos de gestores…) y permiso de SAP. Todo inventado.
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

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0e1', true);
select almacen.poner_aviso('b0b0b0b0-0000-0000-0000-0000000000d1', false);
select pruebas.ok((select sin_aviso from almacen.fichas where articulo_id = 'b0b0b0b0-0000-0000-0000-0000000000d1'), 'el encargado quita el aviso');
select almacen.poner_aviso('b0b0b0b0-0000-0000-0000-0000000000d1', true);
select pruebas.ok((select not sin_aviso from almacen.fichas where articulo_id = 'b0b0b0b0-0000-0000-0000-0000000000d1'), 'y lo vuelve a poner');
select pruebas.falla($q$select almacen.poner_aviso('b0b0b0b0-0000-0000-0000-0000000000d9', false)$q$, 'no en otra unidad');
select almacen.guardar_ajuste('b0b0b0b0-0000-0000-0000-000000000001', 'gestores_relevo', '{"rotacion":{"Mañana":"Noche"},"semanas":{},"dias":{}}');
select almacen.guardar_ajuste('b0b0b0b0-0000-0000-0000-000000000001', 'informe_pistones', '{"nombre":"Persona Inventada"}');
select pruebas.ok((select count(*) = 2 from nucleo.ajustes where modulo = 'almacen'), 'guarda los relevos y el informe');
select pruebas.falla($q$select almacen.guardar_ajuste('b0b0b0b0-0000-0000-0000-000000000001', 'pistones', '[1]')$q$, 'tiene que ser un objeto');
insert into almacen.gestores (persona_id, empresa_id) values ('b0b0b0b0-0000-0000-0000-0000000000f1', 'b0b0b0b0-0000-0000-0000-000000000001');
select pruebas.ok((select count(*) = 1 from almacen.gestores), 'el encargado añade un gestor');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0c1', true);
select pruebas.falla($q$select almacen.poner_aviso('b0b0b0b0-0000-0000-0000-0000000000d1', false)$q$, 'solo lectura no quita avisos');
select pruebas.falla($q$select almacen.guardar_ajuste('b0b0b0b0-0000-0000-0000-000000000001', 'informe_pistones', '{}')$q$, 'ni toca el informe');
delete from almacen.gestores;
select pruebas.ok((select count(*) = 1 from almacen.gestores), 'ni quita gestores');
reset role;
select pruebas.ok(exists (select 1 from nucleo.rol_permisos rp join nucleo.roles r on r.id = rp.rol_id where r.codigo = 'encargado' and rp.permiso = 'almacen.sap.apuntar'), 'el encargado lleva SAP');
rollback;
