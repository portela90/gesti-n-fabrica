-- 0071: Coladas, incidencias del material, certificado de calidad y producción para el Almacén. Todo inventado.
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
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.falla($q$insert into coladas.incidencias (empresa_id, tipo) values ('c1c1c1c1-0000-0000-0000-000000000001', 'Mojados')$q$, 'la de solo lectura no apunta incidencias');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
insert into coladas.incidencias (empresa_id, colada_id, colada, proveedor_id, tipo, fardos, nota) values
  ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000d1', 'COL-1', 'c1c1c1c1-0000-0000-0000-0000000000b1', 'Fardos sucios o con barro', 2, 'llegaron con barro');
select pruebas.ok((select estado = 'abierta' from coladas.incidencias), 'una incidencia, abierta');
update coladas.incidencias set estado = 'reclamada', f_reclamada = current_date;
select pruebas.ok((select estado = 'reclamada' from coladas.incidencias), 'se reclama');
select pruebas.falla($q$update coladas.incidencias set estado = 'otra'$q$, 'solo abierta, reclamada o cerrada');
select pruebas.falla($q$insert into coladas.incidencias (empresa_id, tipo) values ('c1c1c1c1-0000-0000-0000-000000000001', '')$q$, 'sin tipo no vale');
select coladas.poner_certificado('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000d1', '["certviejo1"]');
select pruebas.ok((select extra->'cert' = '["certviejo1"]' from coladas.coladas where id = 'c1c1c1c1-0000-0000-0000-0000000000d1'), 'el certificado de calidad');
select pruebas.ok(coladas.foto_vieja_visible('certviejo1'), 'y su foto de la vieja se ve');
select coladas.poner_certificado('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000d1', '[]');
select pruebas.ok((select not extra ? 'cert' from coladas.coladas where id = 'c1c1c1c1-0000-0000-0000-0000000000d1'), 'quitar todas las fotos lo quita');
select coladas.publicar_produccion('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_array(
  jsonb_build_object('periodo', 'mes:2026-11', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'kg', 21000),
  jsonb_build_object('periodo', 'sem:2026-11-16', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'kg', 7000)));
select pruebas.ok((select count(*) = 2 from nucleo.produccion), 'la producción para el Almacén');
select coladas.publicar_produccion('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object('periodo', 'mes:2026-11', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'kg', 22000)));
select pruebas.ok((select count(*) = 1 and max(kg) = 22000 from nucleo.produccion), 'se sustituye entera');
select pruebas.falla($q$select coladas.publicar_produccion('c1c1c1c1-0000-0000-0000-000000000001', '[{"periodo": "ayer"}]')$q$, 'un periodo raro no vale');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'tipos_incidencia', '["Mojados", "Otro"]');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'tipos_incidencia', '[1]')$q$, 'los tipos, textos');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.ok((select count(*) = 1 from nucleo.produccion), 'el operario (de la misma unidad de trabajo) ve la producción');
select pruebas.ok((select count(*) = 0 from coladas.incidencias), 'pero no las incidencias de Coladas');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
select pruebas.ok((select count(*) >= 2 from coladas.registro('c1c1c1c1-0000-0000-0000-000000000001') where tabla = 'incidencias'), 'el registro de cambios enseña las incidencias');
reset role;
select pruebas.ok((select count(*) >= 2 from nucleo.historial where tabla = 'incidencias' and modulo = 'coladas'), 'las incidencias quedan en el historial');
rollback;
