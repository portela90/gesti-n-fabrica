-- 0073: Coladas, el buscador aprende (preguntas hechas y palabras enseñadas). Todo inventado.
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
insert into coladas.preguntas (empresa_id, q, modo) values ('c1c1c1c1-0000-0000-0000-000000000001', 'cuánto se ha consumido este mes', 'consumo');
select pruebas.ok((select count(*) = 1 from coladas.preguntas), 'la de solo lectura pregunta y queda apuntado');
update coladas.preguntas set util = 1;
select pruebas.ok((select util = 1 from coladas.preguntas), 'y dice que le ha servido');
select pruebas.falla($q$insert into coladas.preguntas (empresa_id, q, creado_por) values ('c1c1c1c1-0000-0000-0000-000000000001', 'otra', '00000000-0000-0000-0000-0000000c01f1')$q$, 'no se apunta a nombre de otro');
select pruebas.falla($q$insert into coladas.sinonimos (empresa_id, palabra, significa) values ('c1c1c1c1-0000-0000-0000-000000000001', 'blancas', 'alsi9')$q$, 'la de solo lectura no enseña palabras');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
update coladas.preguntas set util = -1;
select pruebas.ok((select util = 1 from coladas.preguntas), 'otro no cambia el voto de la pregunta de otra');
insert into coladas.sinonimos (empresa_id, palabra, significa) values ('c1c1c1c1-0000-0000-0000-000000000001', 'blancas', 'alsix');
select pruebas.ok((select count(*) = 1 from coladas.sinonimos), 'quien apunta enseña una palabra');
select pruebas.falla($q$insert into coladas.sinonimos (empresa_id, palabra, significa) values ('c1c1c1c1-0000-0000-0000-000000000001', 'blancas', 'otra cosa')$q$, 'la misma palabra, una vez');
update coladas.sinonimos set significa = 'alsi x' where palabra = 'blancas';
select pruebas.ok((select significa = 'alsi x' from coladas.sinonimos), 'y la cambia');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f2', true);
select pruebas.falla($q$insert into coladas.sinonimos (empresa_id, palabra, significa) values ('c1c1c1c1-0000-0000-0000-000000000001', 'azules', 'alsi12')$q$, 'quien no tiene Coladas no enseña');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
delete from coladas.sinonimos;
reset role;
select pruebas.ok((select count(*) = 1 from coladas.sinonimos), 'la de solo lectura no la quita');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
delete from coladas.sinonimos;
select pruebas.ok((select count(*) = 0 from coladas.sinonimos), 'quien cambia los ajustes, sí');
select pruebas.falla($q$insert into coladas.preguntas (empresa_id, q, util) values ('c1c1c1c1-0000-0000-0000-000000000001', 'mala', 3)$q$, 'el voto, 1 o -1');
reset role;
select pruebas.ok((select count(*) >= 3 from nucleo.historial where modulo = 'coladas' and tabla in ('preguntas', 'sinonimos')), 'con historial');
rollback;
