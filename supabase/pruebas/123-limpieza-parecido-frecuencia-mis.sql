-- 0080: «¿Es la misma?» (parecido), frecuencia de limpieza y «Mis trabajos» privado. Todo inventado.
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
create temp table ids (k text, v uuid);
grant all on ids to authenticated;

-- una Fábrica con almacén (para lo que gasta) y una Limpieza
insert into nucleo.empresas (id, codigo, nombre) values ('e1e1e1e1-0000-0000-0000-000000000001', 'fab-k', 'Fábrica K'), ('e2e2e2e2-0000-0000-0000-000000000001', 'limp-k', 'Limpieza K');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('e1e1e1e1-0000-0000-0000-000000000001', 'almacen'), ('e2e2e2e2-0000-0000-0000-000000000001', 'limpieza');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('e1e1e1e1-0000-0000-0000-0000000000d1', 'e1e1e1e1-0000-0000-0000-000000000001', 'TAL', 'Taladrina', 'kg');
insert into nucleo.ubicaciones (id, empresa_id, codigo, nombre) values ('e2e2e2e2-0000-0000-0000-0000000000a1', 'e2e2e2e2-0000-0000-0000-000000000001', 'muelle', 'Muelle');
insert into nucleo.personas (id, empresa_id, nombre) values ('e2e2e2e2-0000-0000-0000-0000000000f1', 'e2e2e2e2-0000-0000-0000-000000000001', 'Leo Prueba'),
  ('e2e2e2e2-0000-0000-0000-0000000000f2', 'e2e2e2e2-0000-0000-0000-000000000001', 'Ana Prueba'), ('e2e2e2e2-0000-0000-0000-0000000000f3', 'e2e2e2e2-0000-0000-0000-000000000001', 'Eva Encargada'),
  ('e2e2e2e2-0000-0000-0000-0000000000f4', 'e2e2e2e2-0000-0000-0000-000000000001', 'Jon Jefe');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000e2f1'), ('00000000-0000-0000-0000-00000000e2f2'), ('00000000-0000-0000-0000-00000000e2f3'), ('00000000-0000-0000-0000-00000000e2f4');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-00000000e2f1', 'Leo', 'e2e2e2e2-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-00000000e2f2', 'Ana', 'e2e2e2e2-0000-0000-0000-0000000000f2'), ('00000000-0000-0000-0000-00000000e2f3', 'Eva', 'e2e2e2e2-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-00000000e2f4', 'Jon', 'e2e2e2e2-0000-0000-0000-0000000000f4');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
  select u, r.id, 'e2e2e2e2-0000-0000-0000-000000000001' from (values ('00000000-0000-0000-0000-00000000e2f1'::uuid, 'operario'), ('00000000-0000-0000-0000-00000000e2f2'::uuid, 'operario'),
    ('00000000-0000-0000-0000-00000000e2f3'::uuid, 'encargado'), ('00000000-0000-0000-0000-00000000e2f4'::uuid, 'admin_empresa')) x(u, c) join nucleo.roles r on r.codigo = x.c and r.empresa_id is null;
insert into limpieza.temas (empresa_id, nombre, palabras) values ('e2e2e2e2-0000-0000-0000-000000000001', 'Aceite', '{aceite,derrame}');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('e2e2e2e2-0000-0000-0000-0000000000d0', 'e2e2e2e2-0000-0000-0000-000000000001', 'inyectora', 'Inyectora');
insert into nucleo.activos (id, empresa_id, tipo_id, codigo) values ('e2e2e2e2-0000-0000-0000-0000000000e1', 'e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000d0', 'F30'), ('e2e2e2e2-0000-0000-0000-0000000000e2', 'e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000d0', 'F31');
insert into limpieza.trabajos (empresa_id, fecha, clase, titulo, activo_id, asignados, fotos) values
  ('e2e2e2e2-0000-0000-0000-000000000001', current_date - 2, 'suelto', 'Derrame de aceite', 'e2e2e2e2-0000-0000-0000-0000000000e1', '{e2e2e2e2-0000-0000-0000-0000000000f2}', '[{"ruta": "x/1.jpg"}]'),
  ('e2e2e2e2-0000-0000-0000-000000000001', current_date - 10, 'suelto', 'Derrame de aceite viejo', 'e2e2e2e2-0000-0000-0000-0000000000e2', '{e2e2e2e2-0000-0000-0000-0000000000f2}', '[]');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);   -- Leo, operario
select pruebas.ok((limpieza.parecido('e2e2e2e2-0000-0000-0000-000000000001', 'Hay aceite en el suelo', 'e2e2e2e2-0000-0000-0000-0000000000e1') ->> 'titulo') = 'Derrame de aceite', 'el operario ve que hubo algo parecido en la F30 hace 2 días');
select pruebas.ok((limpieza.parecido('e2e2e2e2-0000-0000-0000-000000000001', 'Hay aceite en el suelo', 'e2e2e2e2-0000-0000-0000-0000000000e1') -> 'fotos') = '["x/1.jpg"]', 'con sus fotos y quién: ' || (limpieza.parecido('e2e2e2e2-0000-0000-0000-000000000001', 'Hay aceite', 'e2e2e2e2-0000-0000-0000-0000000000e1') ->> 'quien'));
select pruebas.ok(limpieza.parecido('e2e2e2e2-0000-0000-0000-000000000001', 'Hay aceite en el suelo', null, null, 'F30') is not null, 'también si el sitio va escrito');
select pruebas.ok(limpieza.parecido('e2e2e2e2-0000-0000-0000-000000000001', 'Hay aceite en el suelo', 'e2e2e2e2-0000-0000-0000-0000000000e2') is null, 'en la F31 lo de hace 10 días no cuenta');
select pruebas.ok(limpieza.parecido('e2e2e2e2-0000-0000-0000-000000000001', 'Barrer el pasillo', 'e2e2e2e2-0000-0000-0000-0000000000e1') is null, 'si no es un problema, nada');
select pruebas.falla($q$insert into limpieza.frecuencias (activo_id, empresa_id, dias) values ('e2e2e2e2-0000-0000-0000-0000000000e1', 'e2e2e2e2-0000-0000-0000-000000000001', 7)$q$, 'el operario no pone la frecuencia');
insert into nucleo.mis_tareas (titulo) values ('Lo mío de Leo');
select pruebas.ok((select count(*) = 1 and min(user_id::text) = '00000000-0000-0000-0000-00000000e2f1' from nucleo.mis_tareas), 'Mis trabajos: Leo apunta lo suyo');
select pruebas.falla($q$insert into nucleo.mis_tareas (titulo, user_id) values ('De otro', '00000000-0000-0000-0000-00000000e2f4')$q$, 'no apunta en el tablero de otro');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f4', true);   -- Jon, administrador
insert into limpieza.frecuencias (activo_id, empresa_id, dias) values ('e2e2e2e2-0000-0000-0000-0000000000e1', 'e2e2e2e2-0000-0000-0000-000000000001', 7);
select pruebas.ok((select dias = 7 from limpieza.frecuencias), 'el administrador pone la frecuencia (cada 7 días)');
select pruebas.falla($q$insert into limpieza.frecuencias (activo_id, empresa_id, dias) values ('e2e2e2e2-0000-0000-0000-0000000000e2', 'e2e2e2e2-0000-0000-0000-000000000001', 0)$q$, 'cada 0 días no vale');
select pruebas.ok((select count(*) = 0 from nucleo.mis_tareas), 'Mis trabajos es privado: ni el administrador ve lo de Leo');
update nucleo.mis_tareas set titulo = 'cambiado';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.ok((select titulo = 'Lo mío de Leo' from nucleo.mis_tareas), 'ni lo cambia');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f3', true);   -- Eva, encargada
select pruebas.ok((select count(*) = 1 from limpieza.frecuencias), 'la encargada ve la frecuencia');
reset role;
select pruebas.ok((select count(*) >= 1 from nucleo.historial where tabla = 'frecuencias'), 'la frecuencia queda en el historial');
rollback;
