-- 0072: Coladas, reglas automáticas e informes especiales (ajustes «reglas» e «informes»). Todo inventado.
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
-- la de solo lectura guarda informes especiales (ve Coladas) pero no reglas
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f3', true);
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'informes', '[{"id": "u1", "nom": "Para gerencia", "bloques": ["c_cons"], "opts": {}, "per": "mes"}]');
select pruebas.ok((select valor->0->>'nom' = 'Para gerencia' from nucleo.ajustes where clave = 'informes'), 'informe especial guardado');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'reglas', '[{"id": "r1", "m": "fardos_nave", "f": {}, "op": "<", "n": 20, "niv": "warn", "activa": true}]')$q$, 'la de solo lectura no monta reglas');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000c01f1', true);
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'reglas', '[{"id": "r1", "m": "fardos_nave", "f": {}, "op": "<", "n": 20, "niv": "warn", "activa": true}]');
select pruebas.ok((select jsonb_array_length(valor) = 1 from nucleo.ajustes where clave = 'reglas'), 'la jefa monta una regla');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'reglas', '[{"id": "r2", "m": "x", "op": "mucho", "n": 1, "niv": "warn"}]')$q$, 'una regla con un «más de» raro no vale');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'reglas', '[{"m": "x", "op": ">", "n": 1, "niv": "warn"}]')$q$, 'una regla sin id no vale');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'reglas', '[{"id": "r3", "m": "x", "op": ">", "n": "uno", "niv": "warn"}]')$q$, 'el número tiene que ser un número');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'informes', '[{"id": "u2", "nom": "", "bloques": []}]')$q$, 'un informe sin nombre no vale');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'informes', '{"id": "u2"}')$q$, 'los informes, una lista');
select pruebas.falla($q$select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'informes', (select jsonb_agg(jsonb_build_object('id', g::text, 'nom', 'x', 'bloques', '[]'::jsonb)) from generate_series(1, 101) g))$q$, 'como mucho 100');
select coladas.guardar_ajuste('c1c1c1c1-0000-0000-0000-000000000001', 'tipos_incidencia', '["Mojados"]');
select pruebas.ok(true, 'los demás ajustes siguen valiendo');
reset role;
rollback;
