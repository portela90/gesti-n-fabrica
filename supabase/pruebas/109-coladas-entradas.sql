-- 0066: Coladas, entradas, albarán, báscula, subir del externo, recuento físico y fotos. Todo inventado.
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
insert into coladas.meses_cerrados (empresa_id, mes) values ('c1c1c1c1-0000-0000-0000-000000000001', to_char(current_date - 40, 'YYYY-MM'));
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select pruebas.falla($q$select coladas.registrar_entrada('c1c1c1c1-0000-0000-0000-000000000001', '{"nombre": "X", "kg": 1, "fardos": 1, "fecha": "2026-11-01"}')$q$, 'la de solo lectura no registra entradas');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
-- entrada con albarán y sin peso de báscula: queda pendiente de pesar
select pruebas.ok((select coladas.registrar_entrada('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_object('nombre', ' C1-C2 ', 'aleacion_id', 'c1c1c1c1-0000-0000-0000-0000000000e1',
  'centro_id', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'proveedor_id', 'c1c1c1c1-0000-0000-0000-0000000000b1', 'albaran', 'AB-9', 'fecha', current_date, 'kg', 25000, 'fardos', 37,
  'foto', 'c1c1c1c1-0000-0000-0000-000000000001/albaranes/f1.jpg'))) is not null, 'se registra una entrada');
select pruebas.ok((select c.nombre = 'C1-C2' and not c.externo and c.fardos_ini = 0 and a.fardos = 37 and a.kg = 25000 and a.extra = '{"pb": 1}' and a.albaran = 'AB-9' and a.foto like '%f1.jpg'
  from coladas.coladas c join coladas.apuntes a on a.colada_d = c.id where c.albaran = 'AB-9'), 'la colada y su entrada, pendiente de pesar');
select pruebas.falla($q$select coladas.registrar_entrada('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_object('nombre', 'X', 'aleacion_id', 'c1c1c1c1-0000-0000-0000-0000000000e1', 'centro_id', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'fecha', current_date, 'kg', 0, 'fardos', 3))$q$, 'sin kilos no vale');
select pruebas.falla($q$select coladas.registrar_entrada('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_object('nombre', 'X', 'aleacion_id', 'c1c1c1c1-0000-0000-0000-0000000000e1', 'centro_id', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'fecha', current_date - 40, 'kg', 7, 'fardos', 3))$q$, 'ni en un mes cerrado');
select coladas.poner_bascula('c1c1c1c1-0000-0000-0000-000000000001', (select id from coladas.apuntes where albaran = 'AB-9'), 25080);
select pruebas.ok((select kg_bascula = 25080 and extra = '{}' from coladas.apuntes where albaran = 'AB-9'), 'el peso de báscula después');
-- sin albarán, al externo, con kilos estimados; no se va a pesar
select coladas.registrar_entrada('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_object('nombre', 'C77', 'aleacion_id', 'c1c1c1c1-0000-0000-0000-0000000000e1',
  'centro_id', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'externo', true, 'fecha', current_date, 'kg', 14000, 'fardos', 20, 'sin_albaran', true, 'kg_estimado', true, 'no_pesa', true));
select pruebas.ok((select a.sin_albaran and c.sin_albaran and c.externo and a.extra = '{"np": 1, "ke": 1}' from coladas.coladas c join coladas.apuntes a on a.colada_d = c.id where c.nombre = 'C77'), 'sin albarán, al externo, estimados y sin pesar');
select pruebas.falla($q$select coladas.completar_entrada('c1c1c1c1-0000-0000-0000-000000000001', (select a.id from coladas.apuntes a join coladas.coladas c on c.id = a.colada_d where c.nombre = 'C77'), '{"nombre": "C77", "kg": 1, "fardos": 1}')$q$, 'completar sin nº de albarán no vale');
select coladas.completar_entrada('c1c1c1c1-0000-0000-0000-000000000001', (select a.id from coladas.apuntes a join coladas.coladas c on c.id = a.colada_d where c.nombre = 'C77'),
  '{"albaran": "AB-10", "nombre": "C77-C78", "kg": 14250, "fardos": 20, "obs": "dos coladas"}');
select pruebas.ok((select not a.sin_albaran and not c.sin_albaran and a.kg = 14250 and a.extra = '{"np": 1}' and a.editado = current_date and c.nombre = 'C77-C78' and c.albaran = 'AB-10' and c.obs = 'dos coladas'
  from coladas.coladas c join coladas.apuntes a on a.colada_d = c.id where c.albaran = 'AB-10'), 'se completa con el albarán');
-- subir del externo: una parte (nueva colada en la nave) y luego el resto (a la misma)
select coladas.subir_externo('c1c1c1c1-0000-0000-0000-000000000001', (select id from coladas.coladas where albaran = 'AB-10'), 5, 3562, false);
select pruebas.ok((select count(*) = 2 from coladas.coladas where nombre = 'C77-C78') and (select count(*) = 1 from coladas.coladas where nombre = 'C77-C78' and not externo and obs like 'Parte de%'), 'una parte va a su colada en la nave');
select pruebas.ok((select fardos = 5 and kg = 3562 and colada_o <> colada_d from coladas.apuntes where tipo = 'T'), 'con su traslado');
select coladas.subir_externo('c1c1c1c1-0000-0000-0000-000000000001', (select id from coladas.coladas where albaran = 'AB-10' and externo), 15, 10688, true);
select pruebas.ok((select count(*) = 2 from coladas.coladas where nombre = 'C77-C78') and (select count(*) = 2 from coladas.apuntes where tipo = 'T' and nota like 'Subida%'), 'el resto, a la misma de la nave');
select pruebas.falla($q$select coladas.subir_externo('c1c1c1c1-0000-0000-0000-000000000001', (select id from coladas.coladas where albaran = 'AB-9'), 1, 1, true)$q$, 'una que está en la nave no se sube');
-- entera: la colada pasa a la nave
select coladas.registrar_entrada('c1c1c1c1-0000-0000-0000-000000000001', jsonb_build_object('nombre', 'C90', 'aleacion_id', 'c1c1c1c1-0000-0000-0000-0000000000e1', 'centro_id', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'externo', true, 'albaran', 'AB-11', 'fecha', current_date, 'kg', 700, 'fardos', 1, 'kg_bascula', 702));
select coladas.subir_externo('c1c1c1c1-0000-0000-0000-000000000001', (select id from coladas.coladas where nombre = 'C90'), 1, 700, true);
select pruebas.ok((select not externo from coladas.coladas where nombre = 'C90') and (select colada_o = colada_d and fardos = 0 from coladas.apuntes where nota = 'Subida entera del almacén externo (1 fardos)'), 'entera: pasa a la nave');
-- recuento físico
insert into coladas.recuentos_fisicos (empresa_id, centro_id, contadas, de, ajustes) values ('c1c1c1c1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-0000000000c1', 3, 3, 1);
select pruebas.ok((select count(*) = 1 from coladas.recuentos_fisicos), 'el recuento físico queda apuntado');
-- fotos
select pruebas.ok(coladas.empresa_de_ruta('c1c1c1c1-0000-0000-0000-000000000001/albaranes/f1.jpg') = 'c1c1c1c1-0000-0000-0000-000000000001', 'la unidad de trabajo de la ruta');
select pruebas.ok(coladas.empresa_de_ruta('nada/albaranes/f1.jpg') is null and coladas.empresa_de_ruta('c1c1c1c1-0000-0000-0000-000000000001/otra/f1.jpg') is null, 'una ruta rara no es de nadie');
update coladas.apuntes set foto = 'viejaabc' where albaran = 'AB-11';
select pruebas.ok(coladas.foto_vieja_visible('viejaabc') and not coladas.foto_vieja_visible('otra'), 'se ve la foto de la vieja de un apunte, y solo esa');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.ok(not coladas.foto_vieja_visible('viejaabc'), 'quien no ve Coladas no la ve');
select pruebas.falla($q$select coladas.poner_bascula('c1c1c1c1-0000-0000-0000-000000000001', (select id from coladas.apuntes limit 1), null)$q$, 'ni pone el peso');
reset role;
rollback;
