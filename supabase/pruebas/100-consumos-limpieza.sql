-- 0055: lo que gasta Limpieza del almacén (tarea con artículo → consumo del núcleo → salida del almacén). Todo inventado.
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

insert into nucleo.empresas (id, codigo, nombre) values ('f5f5f5f5-0000-0000-0000-000000000001', 'fab-c', 'Fábrica C'), ('f6f6f6f6-0000-0000-0000-000000000001', 'limp-c', 'Limpieza C'), ('f7f7f7f7-0000-0000-0000-000000000001', 'otra-c', 'Otra C');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('f5f5f5f5-0000-0000-0000-000000000001', 'almacen'), ('f6f6f6f6-0000-0000-0000-000000000001', 'limpieza'), ('f7f7f7f7-0000-0000-0000-000000000001', 'limpieza');
insert into nucleo.centros (id, empresa_id, codigo, nombre) values ('f5f5f5f5-0000-0000-0000-0000000000c1', 'f5f5f5f5-0000-0000-0000-000000000001', 'n1', 'Nave 1'), ('f6f6f6f6-0000-0000-0000-0000000000c1', 'f6f6f6f6-0000-0000-0000-000000000001', 'n1', 'Nave 1');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('f5f5f5f5-0000-0000-0000-0000000000b1', 'f5f5f5f5-0000-0000-0000-000000000001', 'iny', 'Inyectora'), ('f6f6f6f6-0000-0000-0000-0000000000b1', 'f6f6f6f6-0000-0000-0000-000000000001', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, tipo_id, codigo, centro_id) values ('f5f5f5f5-0000-0000-0000-0000000000e1', 'f5f5f5f5-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-0000000000b1', 'M7', 'f5f5f5f5-0000-0000-0000-0000000000c1'),
  ('f6f6f6f6-0000-0000-0000-0000000000e1', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000b1', 'M7', 'f6f6f6f6-0000-0000-0000-0000000000c1');
insert into nucleo.almacenes (id, empresa_id, codigo, nombre, tipo, orden) values ('f5f5f5f5-0000-0000-0000-0000000000a1', 'f5f5f5f5-0000-0000-0000-000000000001', 'gen', 'General', 'general', 1),
  ('f5f5f5f5-0000-0000-0000-0000000000a2', 'f5f5f5f5-0000-0000-0000-000000000001', 'bal', 'Baldas', 'general', 2), ('f5f5f5f5-0000-0000-0000-0000000000a3', 'f5f5f5f5-0000-0000-0000-000000000001', 'p1', 'Producción N1', 'produccion', 3);
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('f5f5f5f5-0000-0000-0000-0000000000d1', 'f5f5f5f5-0000-0000-0000-000000000001', 'TAL', 'Taladrina', 'kg'),
  ('f5f5f5f5-0000-0000-0000-0000000000d2', 'f5f5f5f5-0000-0000-0000-000000000001', 'PW', 'Pistonwax', 'kg'), ('f7f7f7f7-0000-0000-0000-0000000000d9', 'f7f7f7f7-0000-0000-0000-000000000001', 'X', 'De otra sin almacén', 'ud');
insert into almacen.fichas (articulo_id, empresa_id, almacen_principal_id) values ('f5f5f5f5-0000-0000-0000-0000000000d1', 'f5f5f5f5-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-0000000000a1'),
  ('f5f5f5f5-0000-0000-0000-0000000000d2', 'f5f5f5f5-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-0000000000a1');
insert into almacen.movimientos (empresa_id, tipo, articulo_id, almacen_id, cantidad) values ('f5f5f5f5-0000-0000-0000-000000000001', 'entrada', 'f5f5f5f5-0000-0000-0000-0000000000d1', 'f5f5f5f5-0000-0000-0000-0000000000a2', 1000),
  ('f5f5f5f5-0000-0000-0000-000000000001', 'entrada', 'f5f5f5f5-0000-0000-0000-0000000000d2', 'f5f5f5f5-0000-0000-0000-0000000000a1', 500), ('f5f5f5f5-0000-0000-0000-000000000001', 'entrada', 'f5f5f5f5-0000-0000-0000-0000000000d2', 'f5f5f5f5-0000-0000-0000-0000000000a3', 110);
insert into nucleo.personas (id, empresa_id, nombre) values ('f6f6f6f6-0000-0000-0000-0000000000f1', 'f6f6f6f6-0000-0000-0000-000000000001', 'Leo Prueba');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000f6f1');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-00000000f6f1', 'Leo', 'f6f6f6f6-0000-0000-0000-0000000000f1');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id) select '00000000-0000-0000-0000-00000000f6f1', id, 'f6f6f6f6-0000-0000-0000-000000000001' from nucleo.roles where codigo = 'operario' and empresa_id is null;
insert into limpieza.tareas (id, empresa_id, clase, titulo, activo_id, articulo_id, cantidad) values
  ('f6f6f6f6-0000-0000-0000-0000000000b1', 'f6f6f6f6-0000-0000-0000-000000000001', 'habitual', 'Cambiar bidón de taladrina', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'f5f5f5f5-0000-0000-0000-0000000000d1', 190),
  ('f6f6f6f6-0000-0000-0000-0000000000b2', 'f6f6f6f6-0000-0000-0000-000000000001', 'habitual', 'Reponer Pistonwax', null, 'f5f5f5f5-0000-0000-0000-0000000000d2', null);
select pruebas.falla($q$insert into limpieza.tareas (empresa_id, clase, titulo, articulo_id, cantidad) values ('f6f6f6f6-0000-0000-0000-000000000001', 'habitual', 'Mala', 'f7f7f7f7-0000-0000-0000-0000000000d9', 1)$q$, 'el artículo tiene que ser de una unidad con almacén');
-- un trabajo copiado de la vieja (con origen) ya hecho: no descuenta
insert into limpieza.trabajos (empresa_id, fecha, clase, tarea_id, titulo, estado, fin, minutos, origen) values ('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'habitual', 'f6f6f6f6-0000-0000-0000-0000000000b1', 'Copiado', 'hecho', now(), 10, 'limpieza-cie:ots:x');
select pruebas.ok((select count(*) = 0 from nucleo.consumos), 'lo copiado de la vieja no descuenta (ya viene en la copia del almacén)');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f1', true);
select pruebas.ok((select count(*) = 2 from nucleo.articulos_para_consumo('f6f6f6f6-0000-0000-0000-000000000001')), 'desde Limpieza se ven los artículos de las unidades con almacén');
select pruebas.falla($q$select * from nucleo.consumos$q$, 'los consumos no se leen por la API');
select pruebas.falla($q$select nucleo.apuntar_consumo('x', 'f6f6f6f6-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-0000000000d1', 1, current_date)$q$, 'ni se apuntan a mano');
create temp table ids (k text, v uuid) on commit drop;
insert into ids select 'tal1', limpieza.crear_trabajo('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'f6f6f6f6-0000-0000-0000-0000000000b1', null, null, null);
select limpieza.terminar((select v from ids where k = 'tal1'), 15);
reset role;
select pruebas.ok((select count(*) = 1 and bool_and(cantidad = 190 and maquina = 'M7' and donde = 'Nave 1' and quien = 'Leo Prueba' and nota = 'Limpieza: Cambiar bidón de taladrina') from nucleo.consumos),
                  'al terminarla queda su consumo (cantidad fija, máquina, nave, quién)');
select pruebas.ok((select count(*) = 0 from almacen.movimientos where origen like 'consumo:%'), 'sin la fecha «desde» del almacén no descuenta (en paralelo)');

-- se enciende: desde hoy
insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values ('f5f5f5f5-0000-0000-0000-000000000001', null, 'almacen', 'consumos',
  jsonb_build_object('desde', current_date, 'almacenes', jsonb_build_object('f5f5f5f5-0000-0000-0000-0000000000d1', 'f5f5f5f5-0000-0000-0000-0000000000a2'),
    'reponer', jsonb_build_object('f5f5f5f5-0000-0000-0000-0000000000d2', jsonb_build_object('Nave 1', 'f5f5f5f5-0000-0000-0000-0000000000a3'))));
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f1', true);
insert into ids select 'tal2', limpieza.crear_trabajo('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'f6f6f6f6-0000-0000-0000-0000000000b1', null, null, null);
select limpieza.terminar((select v from ids where k = 'tal2'), 15);
insert into ids select 'pw', limpieza.crear_trabajo('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'f6f6f6f6-0000-0000-0000-0000000000b2', null, null, null);
select pruebas.falla($q$select limpieza.terminar((select v from ids where k = 'pw'), 10)$q$, 'de cantidad variable: hay que poner cuánto');
select pruebas.falla($q$select limpieza.terminar((select v from ids where k = 'pw'), 10, '[]', null, null, 110, null)$q$, 'y la nave');
select limpieza.terminar((select v from ids where k = 'pw'), 10, '[]', null, null, 110, 'f6f6f6f6-0000-0000-0000-0000000000c1');
reset role;
select pruebas.ok((select count(*) = 1 and bool_and(m.tipo = 'salida' and m.almacen_id = 'f5f5f5f5-0000-0000-0000-0000000000a2' and m.cantidad = 190 and m.activos = '{f5f5f5f5-0000-0000-0000-0000000000e1}'
                     and m.centro_id = 'f5f5f5f5-0000-0000-0000-0000000000c1' and m.extra->>'unidad' = 'Limpieza C' and m.empresa_id = 'f5f5f5f5-0000-0000-0000-000000000001')
                   from almacen.movimientos m join nucleo.consumos c on m.origen = 'consumo:' || c.id where c.articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d1'),
                  'con la fecha: salida del almacén del ajuste (Baldas), con la máquina y la nave de la Fábrica');
select pruebas.ok((select count(*) = 2 from almacen.movimientos where articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d2' and origen like 'consumo:%'
                     and ((tipo = 'salida' and almacen_id = 'f5f5f5f5-0000-0000-0000-0000000000a3' and cantidad = 110)
                       or (tipo = 'traslado' and almacen_id = 'f5f5f5f5-0000-0000-0000-0000000000a1' and destino_id = 'f5f5f5f5-0000-0000-0000-0000000000a3' and cantidad = 110))),
                  'reponer: lo del punto de esa nave se da por gastado y lo repuesto pasa del principal al punto');
-- corregir la cantidad y quitar
update limpieza.trabajos set material_cantidad = 220 where id = (select v from ids where k = 'pw');
select pruebas.ok((select cantidad = 220 from almacen.movimientos where articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d2' and tipo = 'traslado' and origen like 'consumo:%'), 'si se corrige la cantidad, se corrige la salida');
delete from limpieza.trabajos where id = (select v from ids where k = 'tal2');
select pruebas.ok((select count(*) = 0 from almacen.movimientos where articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d1' and origen like 'consumo:%')
                  and (select count(*) = 2 from nucleo.consumos), 'si se borra el trabajo, se quita su consumo y su salida');
select pruebas.ok((select sum(cantidad) = 1000 from almacen.stock where articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d1'), 'y el stock vuelve');
rollback;
