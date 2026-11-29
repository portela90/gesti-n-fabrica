-- 0056: hornos de Limpieza (vaciado y cambios con piezas que descuentan del almacén). Todo inventado.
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

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f6f1', true);
select pruebas.ok((select count(*) = 2 from limpieza.horno_piezas), 'el operario ve las piezas de los hornos');
select pruebas.falla($q$select limpieza.registrar_horno('f6f6f6f6-0000-0000-0000-0000000000b9', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cambio de cono', null, null, null, 20,
  '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1}]')$q$, 'un cambio sin motivo no vale');
select pruebas.falla($q$select limpieza.registrar_horno('f6f6f6f6-0000-0000-0000-0000000000b9', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cambio de cono', null, 'Tolva atascada', null, 20,
  '[{"articulo_id": "f7f7f7f7-0000-0000-0000-0000000000d9", "cantidad": 1}]')$q$, 'ni una pieza que no es de ese horno');
select limpieza.registrar_horno('f6f6f6f6-0000-0000-0000-0000000000b9', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cambio de cono', null, 'Tolva atascada', null, 20,
  '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1, "grupo": "Cono"}, {"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d2", "cantidad": 2, "grupo": "Cono"}]');
select limpieza.registrar_horno('f6f6f6f6-0000-0000-0000-0000000000b9', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Cambio de cono', null, 'Tolva atascada', null, 20, '[]');  -- repetido sin red
select limpieza.registrar_horno('f6f6f6f6-0000-0000-0000-0000000000b8', 'f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000a9', 'Vaciado', null, null, null, 15, '[]');
select pruebas.ok((select count(*) = 1 and bool_and(codigo = 'M7' and horno_id is not null and nave = 'Nave 1' and ult_vaciado = current_date
                      and ult_otra_que = 'Cambio de cono' and ult_otra_quien = 'Leo Prueba' and ult_limpieza is null)
                   from limpieza.maquinas_estado('f6f6f6f6-0000-0000-0000-000000000001')), 'la lista: cada máquina con su nave, el último vaciado y el último cambio (sin limpieza todavía)');
select pruebas.ok((select jsonb_array_length(f->'historial') = 2 and f->>'codigo' = 'M7' and not (f->>'ve_precios')::boolean
                     and jsonb_array_length(f->'piezas') = 2 and f->'piezas'->0->'precio' = 'null'::jsonb
                     and exists (select 1 from jsonb_array_elements(f->'historial') x where x->>'motivo' = 'Tolva atascada' and jsonb_array_length(x->'piezas') = 2 and x->'eur' = 'null'::jsonb)
                   from limpieza.maquina_ficha('f6f6f6f6-0000-0000-0000-0000000000e1') f), 'la ficha: historial con motivo y piezas; el operario no ve los €');
select pruebas.falla($q$select limpieza.abrir_en_maquina('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'Cambio de cono', null,
  '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1}]', null, null)$q$, 'abrir un cambio sin motivo no vale');
select pruebas.falla($q$select limpieza.abrir_en_maquina('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'Limpieza', null, '[]', 'f6f6f6f6-0000-0000-0000-0000000000f9', null)$q$,
  'el operario no abre trabajos para otros');
create temp table ot (id uuid) on commit drop;
insert into ot select limpieza.abrir_en_maquina('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'Cambio de cono', 'Tolva atascada',
  '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d2", "cantidad": 2, "grupo": "Cono"}]', null, 'Para la tarde');
select pruebas.ok((select estado = 'pendiente' and asignados = '{f6f6f6f6-0000-0000-0000-0000000000f1}' and accion = 'Cambio de cono' and jsonb_array_length(piezas) = 1
                   from limpieza.trabajos where id = (select id from ot)), 'abre la OT para sí mismo, pendiente, con lo que hay que cambiar');
select limpieza.terminar((select id from ot), 30);
insert into ot select limpieza.abrir_en_maquina('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'Cambio de cono', 'Tolva atascada',
  '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1, "grupo": "Cono"}, {"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d2", "cantidad": 2, "grupo": "Cono"}]', null, null);
create temp table ot2 (id uuid) on commit drop;
insert into ot2 select id from limpieza.trabajos where estado = 'pendiente' and accion = 'Cambio de cono';
select pruebas.falla($q$select limpieza.terminar((select id from ot2), 20, '[]', null, null, null, null,
  '[{"articulo_id": "f7f7f7f7-0000-0000-0000-0000000000d9", "cantidad": 1}]')$q$, 'al terminar no se añade una pieza que no era de la OT');
select limpieza.terminar((select id from ot2), 20, '[]', null, null, null, null, '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d2", "cantidad": 1, "grupo": "Cono"}]');
-- una limpieza del horno en la que se cambió el cono
create temp table ot3 (id uuid) on commit drop;
insert into ot3 select limpieza.abrir_en_maquina('f6f6f6f6-0000-0000-0000-000000000001', 'f6f6f6f6-0000-0000-0000-0000000000e1', 'Limpieza', null, '[]', null, null);
select pruebas.falla($q$select limpieza.terminar((select id from ot3), 20, '[]', null, null, null, null, '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1, "grupo": "Cono"}]', '{Cambio de cono}', null)$q$,
  'si se cambió algo, hay que decir por qué');
select limpieza.terminar((select id from ot3), 20, '[]', null, null, null, null, '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1, "grupo": "Cono"}]', '{Cambio de cono}', 'Tolva atascada');
reset role;
select pruebas.ok((select count(*) = 2 from limpieza.trabajos where activo_id = 'f6f6f6f6-0000-0000-0000-0000000000e1' and estado = 'hecho' and clase = 'suelto' and id not in (select id from ot union select id from ot2 union select id from ot3)),
  'el cambio y el vaciado quedan como trabajos hechos (el repetido no se apunta dos veces)');
select pruebas.ok((select titulo = 'Cambio de cono · M7' and motivo = 'Tolva atascada' and jsonb_array_length(piezas) = 2 and minutos = 20
                     and hecho_por = 'f6f6f6f6-0000-0000-0000-0000000000f1' from limpieza.trabajos where id = 'f6f6f6f6-0000-0000-0000-0000000000b9'), 'con lo hecho, el motivo y las piezas');
select pruebas.ok((select count(*) = 2 and bool_and(motivo = 'ATASCO' and maquina = 'M7') from nucleo.consumos where grupo = 'horno:f6f6f6f6-0000-0000-0000-0000000000b9'), 'cada pieza, su consumo (el vaciado, ninguno)');
select pruebas.ok((select count(*) = 1 and bool_and(cantidad = 2) from nucleo.consumos where grupo = 'horno:' || (select id from ot where id not in (select id from ot2))), 'la OT de cambio, al terminarla, descuenta sus piezas');
select pruebas.ok((select jsonb_array_length(piezas) = 1 from limpieza.trabajos where id = (select id from ot2))
                  and (select count(*) = 1 and bool_and(cantidad = 1) from nucleo.consumos where grupo = 'horno:' || (select id from ot2)),
                  'al terminar la OT se desmarca lo que no se cambió: solo se descuenta lo que queda');
select pruebas.ok((select accion = 'Limpieza + Cambio de cono' from limpieza.trabajos where id = (select id from ot3))
                  and (select count(*) = 1 and bool_and(motivo = 'ATASCO') from nucleo.consumos where grupo = 'horno:' || (select id from ot3)),
                  'una limpieza de horno en la que se cambió el cono: queda lo hecho, el motivo y se descuenta la pieza');
delete from limpieza.trabajos where id in (select id from ot union select id from ot2 union select id from ot3);
select pruebas.ok((select count(*) = 2 and bool_and(m.tipo = 'salida' and m.motivo = 'ATASCO' and m.activos = '{f5f5f5f5-0000-0000-0000-0000000000e1}'
                     and m.centro_id = 'f5f5f5f5-0000-0000-0000-0000000000c1' and m.extra->>'grupo' = 'horno:f6f6f6f6-0000-0000-0000-0000000000b9' and m.nota = 'Horno M7: Cambio de cono')
                   from almacen.movimientos m where m.origen like 'consumo:%'), 'y su salida del almacén, con el motivo, la máquina de la Fábrica y su nave');
select pruebas.ok((select cantidad = 2 from almacen.movimientos where origen like 'consumo:%' and articulo_id = 'f5f5f5f5-0000-0000-0000-0000000000d2'), 'con su cantidad');
-- corregir: una pieza menos
update limpieza.trabajos set piezas = '[{"articulo_id": "f5f5f5f5-0000-0000-0000-0000000000d1", "cantidad": 1}]' where id = 'f6f6f6f6-0000-0000-0000-0000000000b9';
select pruebas.ok((select count(*) = 1 from almacen.movimientos where origen like 'consumo:%'), 'si se quita una pieza, se quita su salida');
delete from limpieza.trabajos where id = 'f6f6f6f6-0000-0000-0000-0000000000b9';
select pruebas.ok((select count(*) = 0 from nucleo.consumos) and (select count(*) = 0 from almacen.movimientos where origen like 'consumo:%'), 'si se borra, nada');
rollback;
