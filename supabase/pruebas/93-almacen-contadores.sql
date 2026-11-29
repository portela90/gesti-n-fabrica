-- Almacén 0047: contadores (filas), lecturas, niveles de los GRG y depósito de glicol. Todo inventado.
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
insert into nucleo.empresas (id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-000000000001', 'fabrica-p', 'Fábrica P'), ('b4b4b4b4-0000-0000-0000-000000000002', 'otra-p', 'Otra P');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('b4b4b4b4-0000-0000-0000-000000000001', 'almacen');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-0000000000b1', 'b4b4b4b4-0000-0000-0000-000000000001', 'iny', 'Inyectora'),
  ('b4b4b4b4-0000-0000-0000-0000000000b2', 'b4b4b4b4-0000-0000-0000-000000000002', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, codigo, tipo_id) values
  ('b4b4b4b4-0000-0000-0000-0000000000e1', 'b4b4b4b4-0000-0000-0000-000000000001', 'F1', 'b4b4b4b4-0000-0000-0000-0000000000b1'),
  ('b4b4b4b4-0000-0000-0000-0000000000e2', 'b4b4b4b4-0000-0000-0000-000000000001', 'F2', 'b4b4b4b4-0000-0000-0000-0000000000b1'),
  ('b4b4b4b4-0000-0000-0000-0000000000e9', 'b4b4b4b4-0000-0000-0000-000000000002', 'F9', 'b4b4b4b4-0000-0000-0000-0000000000b2');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b4e1'), ('00000000-0000-0000-0000-00000000b4c1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b4e1', 'Encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'Consulta');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b4b4b4b4-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b4e1', 'encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'solo_lectura')) x(u, r);

insert into nucleo.centros (id, empresa_id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-0000000000c1', 'b4b4b4b4-0000-0000-0000-000000000001', 'n1', 'Nave 1'),
  ('b4b4b4b4-0000-0000-0000-0000000000c9', 'b4b4b4b4-0000-0000-0000-000000000002', 'n9', 'Nave de otra');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-000000000001', 'AC-220', 'Aceite 220', 'kg');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
insert into almacen.contadores (id, empresa_id, codigo, nombre, centro_id, grupo, articulo_id, densidad, capacidad) values
  ('b4b4b4b4-0000-0000-0000-0000000000f1', 'b4b4b4b4-0000-0000-0000-000000000001', 'n1-e220', 'Engrase 220', 'b4b4b4b4-0000-0000-0000-0000000000c1', 'e220',
   'b4b4b4b4-0000-0000-0000-0000000000d1', 0.89, 1000);
select pruebas.ok((select count(*) = 1 from almacen.contadores), 'el encargado da de alta un contador');
select pruebas.falla($q$insert into almacen.contadores (empresa_id, codigo, nombre, centro_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'x', 'X', 'b4b4b4b4-0000-0000-0000-0000000000c9')$q$, 'con una nave de otra unidad, no');
insert into almacen.lecturas (empresa_id, contador_id, fecha, valor) values
  ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000f1', '2026-11-02', 39073),
  ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000f1', '2026-11-03', 39091);
select pruebas.ok((select count(*) = 2 from almacen.lecturas), 'apunta dos lecturas');
select pruebas.falla($q$insert into almacen.lecturas (empresa_id, contador_id, fecha, valor) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000f1', '2026-11-03', 39100)$q$, 'dos lecturas el mismo día, no (se corrige la que hay)');
update almacen.lecturas set valor = 39095 where fecha = '2026-11-03';
select pruebas.ok((select valor = 39095 from almacen.lecturas where fecha = '2026-11-03'), 'corrige la lectura');
insert into almacen.grg_niveles (empresa_id, grupo, fecha, abajo) values ('b4b4b4b4-0000-0000-0000-000000000001', 'e220', '2026-11-03', 300);
insert into almacen.depositos (empresa_id, grupo, fecha, tipo, kg, densidad, litros, antes, despues) values ('b4b4b4b4-0000-0000-0000-000000000001', 'gli', '2026-11-04', 'recarga', 10600, 1.06, 10000, 2000, 12000);
select pruebas.ok((select count(*) = 1 from almacen.grg_niveles) and (select count(*) = 1 from almacen.depositos), 'cambio de GRG y recarga de glicol');
select pruebas.falla($q$insert into almacen.depositos (empresa_id, grupo, tipo) values ('b4b4b4b4-0000-0000-0000-000000000001', 'gli', 'nivel')$q$, 'un nivel sin nivel, no');

update almacen.contadores set pista = 'Contador mecánico: lee la fila de abajo';
select pruebas.ok((select almacen.contador_para_foto('b4b4b4b4-0000-0000-0000-0000000000f1') = '{"pista": "Contador mecánico: lee la fila de abajo", "unidad": "l", "nombre": "Engrase 220", "prev": 39095}'::jsonb),
  'para leerlo con foto: su pista y la última lectura');
select almacen.guardar_ajuste('b4b4b4b4-0000-0000-0000-000000000001', 'aceites', '{"grupos": [], "deposito": "gli"}');
select pruebas.ok((select count(*) = 1 from nucleo.ajustes where clave = 'aceites'), 'el encargado guarda el ajuste de aceites');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) = 2 from almacen.lecturas), 'solo lectura ve las lecturas');
select pruebas.falla($q$insert into almacen.lecturas (empresa_id, contador_id, fecha, valor) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000f1', '2026-11-05', 39120)$q$, 'pero no apunta');
select pruebas.falla($q$select almacen.contador_para_foto('b4b4b4b4-0000-0000-0000-0000000000f1')$q$, 'ni lo lee con foto');
update almacen.contadores set densidad = 1;
select pruebas.ok((select densidad = 0.89 from almacen.contadores), 'ni cambia los contadores');
rollback;
