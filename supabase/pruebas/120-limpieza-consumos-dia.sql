-- 0077: Limpieza, los consumos de aceites y taladrinas del día y poner la nave a un consumo que no la tiene. Todo inventado.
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
-- el horno H-M7 de Limpieza va a la M7 de la Fábrica; lleva cono (Taladrina hace de cono) con dos juntas (Pistonwax hace de junta)
insert into limpieza.hornos (id, empresa_id, activo_id, maquina) values ('f6f6f6f6-0000-0000-0000-0000000000a9', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'M7');
insert into limpieza.horno_piezas (empresa_id, horno_id, grupo, articulo_id, cantidad) values
  ('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cono', 'f5f5f5f5-0000-0000-0000-0000000000d1', 1), ('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cono', 'f5f5f5f5-0000-0000-0000-0000000000d2', 2);
insert into limpieza.horno_motivos (empresa_id, texto, codigo) values ('f6f6f6f6-0000-0000-0000-000000000001', 'Tolva atascada', 'ATASCO');
select pruebas.falla($q$insert into limpieza.horno_piezas (empresa_id, horno_id, grupo, articulo_id) values ('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'X', 'f7f7f7f7-0000-0000-0000-0000000000d9')$q$,
  'una pieza tiene que ser un artículo de una unidad con almacén');
insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values ('f5f5f5f5-0000-0000-0000-000000000001', null, 'almacen', 'consumos', jsonb_build_object('desde', current_date - 1));
insert into almacen.precios (articulo_id, empresa_id, precio) values ('f5f5f5f5-0000-0000-0000-0000000000d1', 'f5f5f5f5-0000-0000-0000-000000000001', 40);
select pruebas.ok((select precio = 40 from nucleo.precios_consumo where articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d1'), 'el precio del almacén pasa al núcleo');
update limpieza.hornos set vaciar_dias = 180, modelo = 'Modelo inventado' where id = 'f6f6f6f6-0000-0000-0000-0000000000a9';
insert into nucleo.personas (id, empresa_id, nombre) values ('f6f6f6f6-0000-0000-0000-0000000000f4', 'f6f6f6f6-0000-0000-0000-000000000001', 'Jon Jefe');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000f6f4');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-00000000f6f4', 'Jon', 'f6f6f6f6-0000-0000-0000-0000000000f4');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id) select '00000000-0000-0000-0000-00000000f6f4', id, 'f6f6f6f6-0000-0000-0000-000000000001' from nucleo.roles where codigo = 'admin_empresa' and empresa_id is null;
insert into limpieza.tareas (id, empresa_id, clase, titulo, articulo_id) values ('f6f6f6f6-0000-0000-0000-0000000000b5', 'f6f6f6f6-0000-0000-0000-000000000001', 'habitual', 'Cambiar bidón de taladrina', 'f5f5f5f5-0000-0000-0000-0000000000d1');
create temp table ids (k text, v uuid); grant all on ids to authenticated;
insert into limpieza.tareas (id, empresa_id, clase, titulo, articulo_id, cantidad) values ('f6f6f6f6-0000-0000-0000-0000000000b6', 'f6f6f6f6-0000-0000-0000-000000000001', 'habitual', 'Rellenar taladrina', 'f5f5f5f5-0000-0000-0000-0000000000d1', 25);
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f1', true);
insert into ids select 'fija', limpieza.crear_trabajo('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'f6f6f6f6-0000-0000-0000-0000000000b6');
select limpieza.terminar((select v from ids where k = 'fija'), 10, '[]');
insert into ids select 'var', limpieza.crear_trabajo('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'f6f6f6f6-0000-0000-0000-0000000000b5');
select limpieza.terminar((select v from ids where k = 'var'), 10, '[]', p_cantidad => 110, p_centro => 'f6f6f6f6-0000-0000-0000-0000000000c1');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f4', true);
select pruebas.ok((select jsonb_array_length(limpieza.consumos_dia('f6f6f6f6-0000-0000-0000-000000000001', current_date)) = 2), 'el jefe ve lo gastado hoy: los dos trabajos');
select pruebas.ok((select x->>'nave' is null and (x->>'fija')::boolean and (x->>'cantidad')::numeric = 25 and x->>'articulo' = 'Taladrina' and x->>'quien' = 'Leo Prueba'
                   from jsonb_array_elements(limpieza.consumos_dia('f6f6f6f6-0000-0000-0000-000000000001', current_date)) x where x->>'titulo' = 'Rellenar taladrina'), 'el de cantidad fija sin máquina, sin nave');
select pruebas.ok((select x->>'nave' = 'Nave 1' and not (x->>'fija')::boolean and (x->>'cantidad')::numeric = 110
                   from jsonb_array_elements(limpieza.consumos_dia('f6f6f6f6-0000-0000-0000-000000000001', current_date)) x where x->>'titulo' = 'Cambiar bidón de taladrina'), 'el de cantidad variable, con su nave');
select pruebas.falla(format($q$select limpieza.corregir_hecho(%L, '{"cantidad": 30, "centro": "f6f6f6f6-0000-0000-0000-0000000000c1"}')$q$, (select v from ids where k = 'fija')), 'la cantidad fija no se cambia');
select limpieza.corregir_hecho((select v from ids where k = 'fija'), '{"centro": "f6f6f6f6-0000-0000-0000-0000000000c1"}');
select pruebas.ok((select x->>'nave' = 'Nave 1' and (x->>'cantidad')::numeric = 25 from jsonb_array_elements(limpieza.consumos_dia('f6f6f6f6-0000-0000-0000-000000000001', current_date)) x where x->>'titulo' = 'Rellenar taladrina'),
  'se le pone la nave después y lo descontado va a esa nave');
select pruebas.ok((select jsonb_array_length(limpieza.consumos_dia('f6f6f6f6-0000-0000-0000-000000000001', current_date - 1)) = 0), 'otro día, nada');
reset role;

rollback;
