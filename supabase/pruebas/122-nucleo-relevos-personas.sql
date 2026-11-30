-- 0079: quién estaba en cada relevo, en el núcleo (lo escribe Coladas, lo lee el Almacén). Todo inventado.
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

insert into nucleo.empresas (id, codigo, nombre) values ('c1c1c1c1-0000-0000-0000-000000000001', 'fab-rel', 'Fábrica Rel'), ('c2c2c2c2-0000-0000-0000-000000000001', 'otra-rel', 'Otra Rel');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('c1c1c1c1-0000-0000-0000-000000000001', 'coladas'), ('c1c1c1c1-0000-0000-0000-000000000001', 'almacen');
insert into nucleo.centros (id, empresa_id, codigo, nombre) values ('c1c1c1c1-0000-0000-0000-0000000000c1', 'c1c1c1c1-0000-0000-0000-000000000001', 'n1', 'Nave Uno');
insert into nucleo.turnos (id, empresa_id, codigo, nombre, orden) values ('c1c1c1c1-0000-0000-0000-0000000000a1', 'c1c1c1c1-0000-0000-0000-000000000001', 'm', 'Mañana', 1),
  ('c1c1c1c1-0000-0000-0000-0000000000a2', 'c1c1c1c1-0000-0000-0000-000000000001', 't', 'Tarde', 2);
insert into nucleo.personas (id, empresa_id, nombre) values ('c1c1c1c1-0000-0000-0000-0000000000f1', 'c1c1c1c1-0000-0000-0000-000000000001', 'Jefa Rel'),
  ('c1c1c1c1-0000-0000-0000-0000000000f2', 'c1c1c1c1-0000-0000-0000-000000000001', 'Hornero Uno'), ('c1c1c1c1-0000-0000-0000-0000000000f3', 'c1c1c1c1-0000-0000-0000-000000000001', 'Hornera Dos'),
  ('c2c2c2c2-0000-0000-0000-0000000000f9', 'c2c2c2c2-0000-0000-0000-000000000001', 'De Otra');
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000c02f1'), ('00000000-0000-0000-0000-0000000c02f2'), ('00000000-0000-0000-0000-0000000c02f9');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-0000000c02f1', 'Jefa', 'c1c1c1c1-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000c02f2', 'Lect', null), ('00000000-0000-0000-0000-0000000c02f9', 'Otra', null);
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
  select u, r.id, e from (values ('00000000-0000-0000-0000-0000000c02f1'::uuid, 'admin_empresa', 'c1c1c1c1-0000-0000-0000-000000000001'::uuid), ('00000000-0000-0000-0000-0000000c02f2'::uuid, 'solo_lectura', 'c1c1c1c1-0000-0000-0000-000000000001'::uuid),
    ('00000000-0000-0000-0000-0000000c02f9'::uuid, 'admin_empresa', 'c2c2c2c2-0000-0000-0000-000000000001'::uuid)) x(u, c, e) join nucleo.roles r on r.codigo = x.c and r.empresa_id is null;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c02f1', true);
select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-01', jsonb_build_array(
  jsonb_build_object('fecha', '2026-11-02', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'turno', 'c1c1c1c1-0000-0000-0000-0000000000a1', 'puesto', 'carga',
                     'personas', jsonb_build_array('c1c1c1c1-0000-0000-0000-0000000000f2', 'c1c1c1c1-0000-0000-0000-0000000000f3', 'c1c1c1c1-0000-0000-0000-0000000000f2')),
  jsonb_build_object('fecha', '2026-11-02', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'turno', 'c1c1c1c1-0000-0000-0000-0000000000a2', 'puesto', 'cuchara',
                     'personas', jsonb_build_array('c1c1c1c1-0000-0000-0000-0000000000f3')),
  jsonb_build_object('fecha', '2026-11-03', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'turno', 'c1c1c1c1-0000-0000-0000-0000000000a1', 'personas', '[]'::jsonb)));
select pruebas.ok((select count(*) = 2 from nucleo.relevos_personas), 'dos relevos (el que no tiene a nadie no se guarda)');
select pruebas.ok((select cardinality(personas) = 2 and puesto = 'carga' from nucleo.relevos_personas where turno_id = 'c1c1c1c1-0000-0000-0000-0000000000a1'), 'cada persona una vez; el puesto, carga si no se dice');
-- otra vez desde el 3: lo de antes se queda
select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-03', jsonb_build_array(
  jsonb_build_object('fecha', '2026-11-03', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'turno', 'c1c1c1c1-0000-0000-0000-0000000000a2', 'puesto', 'carga',
                     'personas', jsonb_build_array('c1c1c1c1-0000-0000-0000-0000000000f2'))));
select pruebas.ok((select count(*) = 3 from nucleo.relevos_personas), 'lo de antes de la fecha se queda');
select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-02', '[]');
select pruebas.ok((select count(*) = 0 from nucleo.relevos_personas), 'desde el 2, se sustituye entero');
select pruebas.falla($q$select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-05', '[{"fecha": "2026-11-04", "centro": "c1c1c1c1-0000-0000-0000-0000000000c1", "turno": "c1c1c1c1-0000-0000-0000-0000000000a1", "personas": ["c1c1c1c1-0000-0000-0000-0000000000f2"]}]')$q$, 'no se mandan relevos de antes de la fecha');
select pruebas.falla($q$select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-01', '[{"fecha": "2026-11-04", "centro": "c1c1c1c1-0000-0000-0000-0000000000c1", "turno": "c1c1c1c1-0000-0000-0000-0000000000a1", "personas": ["c2c2c2c2-0000-0000-0000-0000000000f9"]}]')$q$, 'una persona de otra unidad de trabajo no vale');
select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-01', jsonb_build_array(
  jsonb_build_object('fecha', '2026-11-04', 'centro', 'c1c1c1c1-0000-0000-0000-0000000000c1', 'turno', 'c1c1c1c1-0000-0000-0000-0000000000a1', 'personas', jsonb_build_array('c1c1c1c1-0000-0000-0000-0000000000f2'))));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c02f2', true);
select pruebas.falla($q$select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-01', '[]')$q$, 'quien solo lee no los escribe');
select pruebas.ok((select count(*) = 1 from nucleo.relevos_personas), 'pero los ve (es de su unidad de trabajo)');
select pruebas.falla($q$delete from nucleo.relevos_personas$q$, 'ni se borran a mano');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c02f9', true);
select pruebas.ok((select count(*) = 0 from nucleo.relevos_personas), 'otra unidad de trabajo no los ve');
select pruebas.falla($q$select coladas.publicar_relevos('c1c1c1c1-0000-0000-0000-000000000001', '2026-11-01', '[]')$q$, 'ni los escribe');
reset role;
rollback;
