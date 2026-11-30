-- 0075: Limpieza, corregir después de terminar (material, piezas, cuándo y quién, fotos) y anular un registro del horno. Todo inventado.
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
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f1', true);
select limpieza.registrar_horno('f6f6f6f6-0000-0000-0000-0000000000b9', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cambio de cono', null, 'Tolva atascada', null, 20,
  '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1, "grupo": "Cono"}, {"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d2", "cantidad": 2, "grupo": "Cono"}]');
reset role;
select pruebas.ok((select (limpieza._puedo(t)->>'hecho')::boolean and not (limpieza._puedo(t)->>'cuando')::boolean and not (limpieza._puedo(t)->>'fotos')::boolean from limpieza.trabajos t where id = 'f6f6f6f6-0000-0000-0000-0000000000b9'), 'quien lo hizo corrige lo hecho, pero no el cuándo ni las fotos');
set role authenticated;
select limpieza.corregir_hecho('f6f6f6f6-0000-0000-0000-0000000000b9', '{"piezas": [{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1, "grupo": "Cono"}], "nota": "Las juntas no se cambiaron"}');
reset role;
select pruebas.ok((select count(*) = 1 and max(articulo_id::text) = 'f5f5f5f5-0000-0000-0000-0000000000d1' from nucleo.consumos where origen like 'limpieza:trabajo:' || 'f6f6f6f6-0000-0000-0000-0000000000b9' || ':%'), 'desmarcar una pieza devuelve su descuento (queda el cono)');
select pruebas.ok((select nota = 'Las juntas no se cambiaron' from limpieza.trabajos where id = 'f6f6f6f6-0000-0000-0000-0000000000b9'), 'y la nota');
set role authenticated;
select pruebas.falla($q$select limpieza.corregir_hecho('f6f6f6f6-0000-0000-0000-0000000000b9', '{"piezas": [{"articulo_id": "f7f7f7f7-0000-0000-0000-0000000000d9", "cantidad": 1}]}')$q$, 'una pieza que no es de su horno no vale');
select pruebas.falla($q$select limpieza.corregir_hecho('f6f6f6f6-0000-0000-0000-0000000000b9', '{"fin": "2020-01-01T10:00:00Z"}')$q$, 'el operario no cambia el día ni la hora');
select pruebas.falla($q$select limpieza.quitar_foto('f6f6f6f6-0000-0000-0000-0000000000b9', 'x')$q$, 'ni quita fotos');
-- el bidón con cantidad que pone quien lo hace: se corrige la cantidad y la nave
insert into ids select 'bid', limpieza.crear_trabajo('f6f6f6f6-0000-0000-0000-000000000001', current_date, 'f6f6f6f6-0000-0000-0000-0000000000b5');
select limpieza.terminar((select v from ids where k = 'bid'), 10, '[]', p_cantidad => 50, p_centro => 'f6f6f6f6-0000-0000-0000-0000000000c1');
select pruebas.falla(format($q$select limpieza.corregir_hecho(%L, '{"cantidad": 0, "centro": "f6f6f6f6-0000-0000-0000-0000000000c1"}')$q$, (select v from ids where k = 'bid')), 'una cantidad de 0 no vale');
select pruebas.falla(format($q$select limpieza.corregir_hecho(%L, '{"cantidad": 110}')$q$, (select v from ids where k = 'bid')), 'sin nave no vale');
select limpieza.corregir_hecho((select v from ids where k = 'bid'), '{"cantidad": 110, "centro": "f6f6f6f6-0000-0000-0000-0000000000c1"}');
reset role;
select pruebas.ok((select cantidad = 110 and donde = 'Nave 1' from nucleo.consumos where origen = 'limpieza:trabajo:' || (select v from ids where k = 'bid')), 'corregir los kilos cambia lo descontado');
update limpieza.trabajos set fotos = '[{"ruta": "a.jpg", "momento": "trabajo"}, {"ruta": "b.jpg", "momento": "trabajo"}]' where id = 'f6f6f6f6-0000-0000-0000-0000000000b9';
set role authenticated;
-- el jefe: cuándo, quién, fotos y anular
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f4', true);
select limpieza.corregir_hecho((select v from ids where k = 'bid'), jsonb_build_object('fin', (current_date - 1 + time '09:30') at time zone 'Europe/Madrid', 'hecho_por', 'f6f6f6f6-0000-0000-0000-0000000000f4'));
reset role;
select pruebas.ok((select fecha = current_date - 1 and hecho_por = 'f6f6f6f6-0000-0000-0000-0000000000f4' and inicio = fin - interval '10 minutes' from limpieza.trabajos where id = (select v from ids where k = 'bid')), 'el jefe cambia el día, la hora y quién lo hizo');
select pruebas.ok((select fecha = current_date - 1 and quien = 'Jon Jefe' from nucleo.consumos where origen = 'limpieza:trabajo:' || (select v from ids where k = 'bid')), 'y el descuento del almacén lo sigue');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f4', true);
select pruebas.falla(format($q$select limpieza.corregir_hecho(%L, jsonb_build_object('fin', now() + interval '2 days'))$q$, (select v from ids where k = 'bid')), 'no al futuro');
select limpieza.quitar_foto('f6f6f6f6-0000-0000-0000-0000000000b9', 'a.jpg');
select pruebas.ok((select fotos = '[{"ruta": "b.jpg", "momento": "trabajo"}]' from limpieza.trabajos where id = 'f6f6f6f6-0000-0000-0000-0000000000b9'), 'el jefe quita una foto subida por error');
select pruebas.ok((select (x->'permite'->>'quitar')::boolean and x->'piezas'->0->>'articulo_id' = 'f5f5f5f5-0000-0000-0000-0000000000d1' from jsonb_array_elements(limpieza.maquina_ficha('f6f6f6f6-0000-0000-0000-0000000000e1')->'historial') x where x->>'id' = 'f6f6f6f6-0000-0000-0000-0000000000b9'::text),
  'en la ficha de la máquina, cada registro dice qué se puede hacer con él');
select limpieza.quitar_trabajo('f6f6f6f6-0000-0000-0000-0000000000b9');
reset role;
select pruebas.ok((select count(*) = 0 from nucleo.consumos where origen like 'limpieza:trabajo:' || 'f6f6f6f6-0000-0000-0000-0000000000b9' || '%'), 'anular el registro del horno devuelve lo que descontó');
select pruebas.ok((select count(*) >= 1 from nucleo.historial where modulo = 'limpieza' and tabla = 'trabajos' and accion = 'borrar'), 'y queda en el historial');
rollback;
