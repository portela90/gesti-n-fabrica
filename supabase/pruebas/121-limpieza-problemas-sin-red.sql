-- 0078: Limpieza, problemas que se repiten (fotos de cada aviso, el encargado los ve, «No es lo mismo» con motivo) y abrir un trabajo sin red. Todo inventado.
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

-- unidad I: Ada (administradora), Eva (encargada), Oli (operario)
insert into nucleo.empresas (id, codigo, nombre) values ('a1a1a1a1-0000-0000-0000-000000000001', 'unidad-i', 'Unidad I');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('a1a1a1a1-0000-0000-0000-000000000001', 'limpieza');
insert into nucleo.equipos (id, empresa_id, codigo, nombre) values ('a1a1a1a1-0000-0000-0000-0000000000e1', 'a1a1a1a1-0000-0000-0000-000000000001', 'semana', 'Semana');
insert into nucleo.personas (id, empresa_id, nombre, equipo_id) values
  ('a1a1a1a1-0000-0000-0000-0000000000f1', 'a1a1a1a1-0000-0000-0000-000000000001', 'Oli Prueba', 'a1a1a1a1-0000-0000-0000-0000000000e1'),
  ('a1a1a1a1-0000-0000-0000-0000000000f2', 'a1a1a1a1-0000-0000-0000-000000000001', 'Eva Prueba', 'a1a1a1a1-0000-0000-0000-0000000000e1');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000001a0a1'), ('00000000-0000-0000-0000-00000001a0e2'), ('00000000-0000-0000-0000-00000001a0f1');
insert into nucleo.usuarios (id, nombre, persona_id) values ('00000000-0000-0000-0000-00000001a0a1', 'Ada', null),
  ('00000000-0000-0000-0000-00000001a0e2', 'Eva', 'a1a1a1a1-0000-0000-0000-0000000000f2'), ('00000000-0000-0000-0000-00000001a0f1', 'Oli', 'a1a1a1a1-0000-0000-0000-0000000000f1');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select u::uuid, (select id from nucleo.roles where codigo = r and empresa_id is null), 'a1a1a1a1-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000001a0a1', 'admin_empresa'), ('00000000-0000-0000-0000-00000001a0e2', 'encargado'),
               ('00000000-0000-0000-0000-00000001a0f1', 'operario')) x(u, r);
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('a1a1a1a1-0000-0000-0000-0000000000c1', 'a1a1a1a1-0000-0000-0000-000000000001', 'iny', 'Inyectora');
insert into nucleo.activos (id, empresa_id, codigo, tipo_id) values
  ('a1a1a1a1-0000-0000-0000-0000000000a1', 'a1a1a1a1-0000-0000-0000-000000000001', 'F30', 'a1a1a1a1-0000-0000-0000-0000000000c1');
insert into limpieza.temas (empresa_id, nombre, palabras, orden) values
  ('a1a1a1a1-0000-0000-0000-000000000001', 'Taladrina', '{taladrin}', 1),
  ('a1a1a1a1-0000-0000-0000-000000000001', 'Aceite', '{aceite,hidraulic}', 2);
insert into limpieza.tareas (id, empresa_id, clase, titulo, dias, asignados, equipo_id, activo_id) values
  ('a1a1a1a1-0000-0000-0000-0000000000b1', 'a1a1a1a1-0000-0000-0000-000000000001', 'fija', 'Limpieza F30', '{0,1,2,3,4,5,6}',
   '{a1a1a1a1-0000-0000-0000-0000000000f1}', 'a1a1a1a1-0000-0000-0000-0000000000e1', 'a1a1a1a1-0000-0000-0000-0000000000a1');
select pruebas.ok(limpieza._tema('a1a1a1a1-0000-0000-0000-000000000001', 'Fuga HIDRÁULICA') = 'Aceite', 'el tema sale de las palabras, sin mirar tildes ni mayúsculas');
select pruebas.ok(limpieza._tema('a1a1a1a1-0000-0000-0000-000000000001', 'aceite y taladrina') = 'Taladrina', 'gana el tema de menor orden');
select pruebas.ok(limpieza._clave_lugar('a1a1a1a1-0000-0000-0000-000000000001', null, 'junto a la F-30') = 'F30', 'el sitio es la máquina si se nombra');
select pruebas.ok(limpieza._clave_lugar('a1a1a1a1-0000-0000-0000-000000000001', null, 'Pasillo nave 2') = 'PASILLONAVE2', 'si no, el texto del lugar');
create temp view bandeja as select n.usuario_id, n.titulo, n.texto, n.urgente from nucleo.notificaciones n where n.empresa_id = 'a1a1a1a1-0000-0000-0000-000000000001';
grant select on bandeja to authenticated;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;
set role authenticated;
-- ---------- abrir sin red: el id lo pone el móvil y no se repite ----------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000001a0f1', true);
select pruebas.ok(limpieza.crear_trabajo('a1a1a1a1-0000-0000-0000-000000000001', current_date, null, 'Barrer el pasillo', p_lugar => 'Pasillo', p_id => 'a1a1a1a1-0000-0000-0000-00000000aa01') = 'a1a1a1a1-0000-0000-0000-00000000aa01', 'el trabajo se crea con el id del móvil');
select pruebas.ok(limpieza.crear_trabajo('a1a1a1a1-0000-0000-0000-000000000001', current_date, null, 'Barrer el pasillo', p_lugar => 'Pasillo', p_id => 'a1a1a1a1-0000-0000-0000-00000000aa01') = 'a1a1a1a1-0000-0000-0000-00000000aa01', 'si llega dos veces, devuelve el mismo');
reset role;
select pruebas.ok((select count(*) = 1 from limpieza.trabajos where titulo = 'Barrer el pasillo'), 'y no se repite');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000001a0f1', true);
select pruebas.ok(limpieza.crear_trabajo('a1a1a1a1-0000-0000-0000-000000000001', current_date, null, 'Otra cosa', p_lugar => 'Patio') is not null, 'sin id, como siempre');
-- ---------- problema repetido con fotos ----------
insert into ids select 'd1', limpieza.crear_trabajo('a1a1a1a1-0000-0000-0000-000000000001', current_date, null, 'Derrame de aceite', 'a1a1a1a1-0000-0000-0000-0000000000a1');
insert into ids select 'd2', limpieza.crear_trabajo('a1a1a1a1-0000-0000-0000-000000000001', current_date, null, 'Más aceite en el suelo', 'a1a1a1a1-0000-0000-0000-0000000000a1');
reset role;
update limpieza.trabajos set fotos = '[{"ruta": "x/a.jpg", "momento": "trabajo"}]' where id = (select v from ids where k = 'd1');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000001a0e2', true);
select pruebas.ok((select jsonb_array_length(x->'casos') = 2 and not (x->>'gestiona')::boolean from jsonb_array_elements(limpieza.problemas_lista('a1a1a1a1-0000-0000-0000-000000000001')) x), 'la encargada ve el problema y sus casos, sin gestionarlo');
select pruebas.ok((select c->'fotos' = '["x/a.jpg"]' from jsonb_array_elements(limpieza.problemas_lista('a1a1a1a1-0000-0000-0000-000000000001')) x, jsonb_array_elements(x->'casos') c where c->>'caso' = (select v from ids where k = 'd1')::text), 'cada caso con sus fotos');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000001a0a1', true);
select pruebas.ok((select (x->>'gestiona')::boolean from jsonb_array_elements(limpieza.problemas_lista('a1a1a1a1-0000-0000-0000-000000000001')) x), 'la administradora lo gestiona');
select pruebas.falla(format($q$select limpieza.problema_quitar((select id from limpieza.problemas), %L, '  ')$q$, (select v from ids where k = 'd2')), '«No es lo mismo» sin motivo no vale');
select limpieza.problema_estado((select id from limpieza.problemas), 'descartado', 'No era nada');
select limpieza.problema_estado((select id from limpieza.problemas), 'pendiente', 'Lo reabro: sigue saliendo');
select pruebas.ok((select estado = 'pendiente' from limpieza.problemas), 'uno descartado se puede reabrir');
select limpieza.problema_quitar((select id from limpieza.problemas), (select v from ids where k = 'd2'), 'Era agua');
reset role;
select pruebas.ok((select count(*) = 1 from limpieza.problema_notas where texto = 'No es lo mismo: Era agua'), 'y queda el motivo en el seguimiento');
rollback;
