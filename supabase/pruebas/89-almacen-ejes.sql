-- Almacén 0043: ejes (modelos, ejes, reparaciones) y la cuarentena que sale sola de los cambios de pistón. Todo inventado.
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
insert into nucleo.ajustes (empresa_id, modulo, clave, valor) values
  ('b0b0b0b0-0000-0000-0000-000000000001', 'almacen', 'ejes', '{"motivos_cuarentena": ["ROTURA", "PISTÓN AGARROTADO"], "agarrotado": "PISTÓN AGARROTADO"}'),
  ('b0b0b0b0-0000-0000-0000-000000000001', 'almacen', 'pistones', '{"destinos": [{"codigo": "zona", "nombre": "Zona"}, {"codigo": "eje", "nombre": "En el eje", "en_eje": true}]}');
insert into almacen.eje_modelos (id, empresa_id, codigo, inyectoras, minimo) values
  ('b0b0b0b0-0000-0000-0000-00000000aa01', 'b0b0b0b0-0000-0000-0000-000000000001', '2.1.A', '{b0b0b0b0-0000-0000-0000-0000000000e1}', 2);

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0e1', true);
insert into almacen.ejes (empresa_id, modelo_id, numero, codigo, maquina_id, maquina_desde) values
  ('b0b0b0b0-0000-0000-0000-000000000001', 'b0b0b0b0-0000-0000-0000-00000000aa01', 1, '2.1.A-1', 'b0b0b0b0-0000-0000-0000-0000000000e1', '2026-11-01');
select pruebas.ok((select count(*) = 1 from almacen.ejes), 'el encargado da de alta un eje puesto en la F1');
select pruebas.falla($q$update almacen.ejes set estado = 'reparacion'$q$, 'en el taller no puede seguir puesto en una máquina');
update almacen.ejes set estado = 'preparado', maquina_id = null;
select pruebas.ok((select estado = 'preparado' from almacen.ejes), 'lo prepara para enviar');
insert into almacen.eje_reparaciones (empresa_id, eje_id, desperfecto, alta) select 'b0b0b0b0-0000-0000-0000-000000000001', id, 'ROSCA ROTA', '2026-11-02' from almacen.ejes;
select pruebas.ok((select count(*) = 1 from almacen.eje_reparaciones where resultado is null), 'con su reparación abierta');
select pruebas.falla($q$insert into almacen.ejes (empresa_id, modelo_id, numero, codigo) values ('b0b0b0b0-0000-0000-0000-000000000001', 'b0b0b0b0-0000-0000-0000-00000000aa01', 1, '2.1.A-1')$q$, 'dos ejes con el mismo código, no');
-- cuarentena automática desde un cambio de pistón por ROTURA
select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'fecha', '2026-11-05',
  'activo', 'b0b0b0b0-0000-0000-0000-0000000000e1', 'diametro', 'Ø 80', 'motivo', 'ROTURA', 'destino', 'zona'));
select pruebas.ok((select count(*) = 1 and bool_and(modelos = '{b0b0b0b0-0000-0000-0000-00000000aa01}' and motivo = 'ROTURA' and not manual)
                     from almacen.eje_cuarentena), 'un pistón roto deja el eje de esa máquina en cuarentena');
select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'fecha', '2026-11-06',
  'activo', 'b0b0b0b0-0000-0000-0000-0000000000e2', 'diametro', 'Ø 80', 'motivo', 'DESGASTE', 'destino', 'zona'));
select pruebas.ok((select count(*) = 1 from almacen.eje_cuarentena), 'por desgaste, no');
select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'fecha', '2026-11-06',
  'activo', 'b0b0b0b0-0000-0000-0000-0000000000e2', 'diametro', 'Ø 80', 'motivo', 'DESGASTE', 'destino', 'eje'));
select pruebas.ok((select motivo = 'PISTÓN AGARROTADO' from almacen.eje_cuarentena where maquina_id = 'b0b0b0b0-0000-0000-0000-0000000000e2'), 'si queda en el eje, como agarrotado');
-- una a mano y luego el cambio de pistón de esa máquina en esos días: se juntan
insert into almacen.eje_cuarentena (empresa_id, fecha, maquina_id, motivo, manual) values ('b0b0b0b0-0000-0000-0000-000000000001', '2026-11-20', 'b0b0b0b0-0000-0000-0000-0000000000e1', 'FUGA DE AGUA', true);
select almacen.apuntar_cambio_piston(jsonb_build_object('empresa', 'b0b0b0b0-0000-0000-0000-000000000001', 'fecha', '2026-11-22',
  'activo', 'b0b0b0b0-0000-0000-0000-0000000000e1', 'diametro', 'Ø 90', 'motivo', 'ROTURA', 'destino', 'zona'));
select pruebas.ok((select count(*) = 3 from almacen.eje_cuarentena), 'se junta con la de a mano (no sale otra)');
select pruebas.ok((select piston_id is not null and diametro = 'Ø 90' from almacen.eje_cuarentena where manual), 'y queda unida al pistón');
-- borrar el cambio quita su cuarentena
delete from almacen.pistones where fecha = '2026-11-05';
select pruebas.ok((select count(*) = 2 from almacen.eje_cuarentena), 'borrar el cambio de pistón quita su cuarentena');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0c1', true);
select pruebas.ok((select count(*) = 1 from almacen.ejes), 'solo lectura ve los ejes');
update almacen.ejes set marcado = true;
select pruebas.ok((select not marcado from almacen.ejes), 'pero no los cambia');
select pruebas.falla($q$insert into almacen.eje_cuarentena (empresa_id, motivo, manual) values ('b0b0b0b0-0000-0000-0000-000000000001', 'X', true)$q$, 'ni pone en cuarentena');
rollback;
