-- 0081: «¿Quién lo ha hecho?» al terminar el trabajo de otra persona; 0082: faltas «formación» y «compensa». Todo inventado.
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
insert into limpieza.trabajos (id, empresa_id, fecha, clase, titulo, asignados) values
  ('e2e2e2e2-0000-0000-0000-000000000a01', 'e2e2e2e2-0000-0000-0000-000000000001', current_date, 'suelto', 'Barrer el pasillo', '{e2e2e2e2-0000-0000-0000-0000000000f1}'),
  ('e2e2e2e2-0000-0000-0000-000000000a02', 'e2e2e2e2-0000-0000-0000-000000000001', current_date, 'suelto', 'Fregar', '{e2e2e2e2-0000-0000-0000-0000000000f2}');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f4', true);   -- Jon, administrador
select limpieza.terminar(p_trabajo => 'e2e2e2e2-0000-0000-0000-000000000a01', p_minutos => 20, p_por => 'e2e2e2e2-0000-0000-0000-0000000000f1');
select pruebas.ok((select hecho_por = 'e2e2e2e2-0000-0000-0000-0000000000f1' from limpieza.trabajos where id = 'e2e2e2e2-0000-0000-0000-000000000a01'), 'el jefe lo marca y queda a nombre de Leo');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f2', true);   -- Ana, operaria
select pruebas.falla($q$select limpieza.terminar(p_trabajo => 'e2e2e2e2-0000-0000-0000-000000000a02', p_minutos => 20, p_por => 'e2e2e2e2-0000-0000-0000-0000000000f1')$q$, 'una operaria no lo pone a nombre de otro');
select limpieza.terminar(p_trabajo => 'e2e2e2e2-0000-0000-0000-000000000a02', p_minutos => 20, p_por => 'e2e2e2e2-0000-0000-0000-0000000000f2');
select pruebas.ok((select hecho_por = 'e2e2e2e2-0000-0000-0000-0000000000f2' from limpieza.trabajos where id = 'e2e2e2e2-0000-0000-0000-000000000a02'), 'a su propio nombre, sí (como siempre)');
reset role;
insert into personal.horas_dia (empresa_id, persona_id, fecha, falta) values ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f1', current_date, 'formacion'),
  ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f2', current_date, 'compensa');
select pruebas.ok((select count(*) = 2 from nucleo.ausencias where motivo in ('formacion', 'compensa')), 'la formación y «compensa» se apuntan y pasan a las ausencias');
select pruebas.falla($q$insert into personal.horas_dia (empresa_id, persona_id, fecha, falta) values ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f3', current_date, 'fiesta')$q$, 'otro motivo no vale');
rollback;
