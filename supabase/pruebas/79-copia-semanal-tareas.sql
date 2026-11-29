-- Copia semanal de Limpieza · tareas y equipos (scripts/copia-semanal/limpieza-tareas.sql) con datos inventados.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;

insert into nucleo.empresas (id, codigo, nombre) values ('d1d1d1d1-0000-0000-0000-000000000001', 'limpieza-prueba', 'Limpieza'), ('d1d1d1d1-0000-0000-0000-000000000009', 'fabrica-prueba', 'Fábrica P');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('d1d1d1d1-0000-0000-0000-000000000009', 'almacen');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('d1d1d1d1-0000-0000-0000-0000000000a1', 'd1d1d1d1-0000-0000-0000-000000000009', 'TAL', 'Taladrina', 'kg'),
  ('d1d1d1d1-0000-0000-0000-0000000000a2', 'd1d1d1d1-0000-0000-0000-000000000009', 'CER', 'Cera', 'kg');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('d1d1d1d1-0000-0000-0000-0000000000b1', 'd1d1d1d1-0000-0000-0000-000000000001', 'horno', 'Horno');
insert into nucleo.activos (id, empresa_id, tipo_id, codigo) values ('d1d1d1d1-0000-0000-0000-0000000000b2', 'd1d1d1d1-0000-0000-0000-000000000001', 'd1d1d1d1-0000-0000-0000-0000000000b1', 'H-F9'),
  ('d1d1d1d1-0000-0000-0000-0000000000b3', 'd1d1d1d1-0000-0000-0000-000000000001', 'd1d1d1d1-0000-0000-0000-0000000000b1', 'H-F8');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('d1d1d1d1-0000-0000-0000-0000000000a3', 'd1d1d1d1-0000-0000-0000-000000000009', 'CON', 'Cono', 'ud'),
  ('d1d1d1d1-0000-0000-0000-0000000000a4', 'd1d1d1d1-0000-0000-0000-000000000009', 'JUN', 'Junta', 'ud');
insert into almacen.equivalencias (empresa_id, clase, vieja, nueva) values ('d1d1d1d1-0000-0000-0000-000000000009', 'articulo', 'cono-viejo', 'd1d1d1d1-0000-0000-0000-0000000000a3'),
  ('d1d1d1d1-0000-0000-0000-000000000009', 'articulo', 'junta-vieja', 'd1d1d1d1-0000-0000-0000-0000000000a4'),
 ('d1d1d1d1-0000-0000-0000-000000000009', 'articulo', 'tal-vieja', 'd1d1d1d1-0000-0000-0000-0000000000a1'),
  ('d1d1d1d1-0000-0000-0000-000000000009', 'articulo', 'cera-vieja', 'd1d1d1d1-0000-0000-0000-0000000000a2');
insert into nucleo.equipos (id, empresa_id, codigo, nombre) values
  ('d1d1d1d1-0000-0000-0000-0000000000e1', 'd1d1d1d1-0000-0000-0000-000000000001', 'semana', 'Semana'),
  ('d1d1d1d1-0000-0000-0000-0000000000e2', 'd1d1d1d1-0000-0000-0000-000000000001', 'finde', 'Fin de semana');
insert into nucleo.turnos (id, empresa_id, codigo, nombre) values ('d1d1d1d1-0000-0000-0000-0000000000d1', 'd1d1d1d1-0000-0000-0000-000000000001', 'tarde', 'Tarde');
insert into nucleo.personas (id, empresa_id, nombre, equipo_id) values
  ('d1d1d1d1-0000-0000-0000-0000000000f1', 'd1d1d1d1-0000-0000-0000-000000000001', 'Ana Prueba', 'd1d1d1d1-0000-0000-0000-0000000000e1'),
  ('d1d1d1d1-0000-0000-0000-0000000000f2', 'd1d1d1d1-0000-0000-0000-000000000001', 'Bea Prueba', 'd1d1d1d1-0000-0000-0000-0000000000e1');
insert into limpieza.tareas (id, empresa_id, clase, titulo, dias, equipo_id, asignados, grupo, origen) values
  ('d1d1d1d1-0000-0000-0000-0000000000c1', 'd1d1d1d1-0000-0000-0000-000000000001', 'fija', 'Basuras', '{0,1,3,5}', 'd1d1d1d1-0000-0000-0000-0000000000e1',
   '{d1d1d1d1-0000-0000-0000-0000000000f2}', 'hornos', 'limpieza-cie:tareas_fijas:d1d1d1d1-0000-0000-0000-0000000001c1');
insert into limpieza.tareas (id, empresa_id, clase, titulo, origen) values
  ('d1d1d1d1-0000-0000-0000-0000000000c2', 'd1d1d1d1-0000-0000-0000-000000000001', 'habitual', 'Derrame', 'limpieza-cie:tareas_habituales:d1d1d1d1-0000-0000-0000-0000000001c2'),
  ('d1d1d1d1-0000-0000-0000-0000000000c3', 'd1d1d1d1-0000-0000-0000-000000000001', 'habitual', 'Hecha en la nueva', null);

create temp table v_tf (id uuid, titulo text, descripcion text, dias text[], equipo text, turno text, asignados uuid[], todo_equipo boolean, minutos_est int, vivo boolean);
insert into v_tf values ('d1d1d1d1-0000-0000-0000-0000000001c1', 'Basuras', null, '{lunes,miercoles,viernes}', 'Semana', 'Tarde', '{d1d1d1d1-0000-0000-0000-0000000000f1}', false, 90, true),
  ('d1d1d1d1-0000-0000-0000-0000000001c4', 'Pasillos', null, '{todos}', 'Semana', null, '{}', true, 60, true),
  ('d1d1d1d1-0000-0000-0000-0000000001c5', 'Vieja inactiva', null, '{todos}', 'Finde', null, '{}', false, null, false);
create temp table v_th (id uuid, titulo text, descripcion text, lugar text, minutos_est int, vivo boolean, solo_para uuid[], grupo text, alm_art text, alm_cant numeric);
insert into v_th values ('d1d1d1d1-0000-0000-0000-0000000001c2', 'Derrame', 'Recoger', null, 30, false, '{}', 'limpieza', null, null),
  ('d1d1d1d1-0000-0000-0000-0000000001c6', 'Cambiar bidón', null, null, 15, true, '{}', null, 'tal-vieja', 190),
  ('d1d1d1d1-0000-0000-0000-0000000001c7', 'Reponer cera', null, null, 15, true, '{}', null, 'cera-vieja', null),
  ('d1d1d1d1-0000-0000-0000-0000000001c8', 'Con artículo que no está', null, null, 15, true, '{}', null, 'no-esta', 3);
create temp table v_trab (id uuid, nombre text, equipos text[], activo boolean);
insert into v_trab values ('d1d1d1d1-0000-0000-0000-0000000000f1', 'Ana', '{Semana}', true), ('d1d1d1d1-0000-0000-0000-0000000000f2', 'Bea', '{Finde}', true),
  ('d1d1d1d1-0000-0000-0000-0000000000f9', 'Prueba Vieja', '{Semana}', true);
create temp table v_hornos (codigo text, recambios jsonb, vaciado_dias int, vaciado_ref date, excepcion text, modelo text, capacidad_kg numeric);
insert into v_hornos values ('H-F9', '{"cono": "cono-viejo", "juntas_cono": [{"art": "junta-vieja", "cant": 2}], "otras": ["no-esta"]}', 180, null, null, 'Modelo X', 650), ('H-F8', '{}', null, null, null, null, null);
create temp table v_hab (trabajador uuid, habilidad text, activo boolean);
insert into v_hab values ('d1d1d1d1-0000-0000-0000-0000000000f1', 'hornos', true);
create temp table v_resp (resp uuid, operario uuid, activo boolean);
insert into v_resp values ('d1d1d1d1-0000-0000-0000-0000000000f1', 'd1d1d1d1-0000-0000-0000-0000000000f2', true);

\ir ../../scripts/copia-semanal/limpieza-tareas.sql

select pruebas.ok((select dias = '{1,3,5}' and asignados = '{d1d1d1d1-0000-0000-0000-0000000000f1}' and turno_id is not null and minutos_est = 90 and grupo = 'hornos'
  from limpieza.tareas where id = 'd1d1d1d1-0000-0000-0000-0000000000c1'), 'la fija cambiada queda como en la vieja (y su grupo de la nueva se queda)');
select pruebas.ok((select dias = '{1,2,3,4,5}' and todo_equipo from limpieza.tareas where origen = 'limpieza-cie:tareas_fijas:d1d1d1d1-0000-0000-0000-0000000001c4'),
  'una fija nueva se crea («todos» = de lunes a viernes)');
select pruebas.ok(not exists (select 1 from limpieza.tareas where titulo = 'Vieja inactiva'), 'una inactiva que nunca se copió no se crea');
select pruebas.ok((select baja is not null and descripcion = 'Recoger' and minutos_est = 30 and grupo = 'limpieza' from limpieza.tareas where id = 'd1d1d1d1-0000-0000-0000-0000000000c2'),
  'la habitual desactivada en la vieja queda de baja y cambiada');
select pruebas.ok((select baja is null from limpieza.tareas where id = 'd1d1d1d1-0000-0000-0000-0000000000c3'), 'lo hecho en la nueva no se toca');
select pruebas.ok((select cuantos = 1 and detalle like 'Bea Prueba%' from r_resumen where orden = 10), 'avisa del trabajador que en la vieja está en otro equipo');
select pruebas.ok((select detalle = 'Prueba Vieja' from r_resumen where orden = 11), 'el aviso dice el nombre del trabajador que falta');
select pruebas.ok((select cuantos = 1 from r_resumen where orden = 12), 'avisa de la habilidad que falta');
select pruebas.ok((select cuantos = 1 from r_resumen where orden = 13), 'avisa del responsable de hornos que falta');
select pruebas.ok((select equipo_id = 'd1d1d1d1-0000-0000-0000-0000000000e1' from nucleo.personas where id = 'd1d1d1d1-0000-0000-0000-0000000000f2'), 'los equipos no se cambian solos');
select pruebas.ok((select articulo_id = 'd1d1d1d1-0000-0000-0000-0000000000a1' and cantidad = 190 from limpieza.tareas where titulo = 'Cambiar bidón'), 'la habitual trae su artículo de la Fábrica y la cantidad');
select pruebas.ok((select articulo_id = 'd1d1d1d1-0000-0000-0000-0000000000a2' and cantidad is null from limpieza.tareas where titulo = 'Reponer cera'), 'y la de cantidad variable, sin cantidad');
select pruebas.ok((select articulo_id is null from limpieza.tareas where titulo = 'Con artículo que no está')
                  and (select cuantos = 1 from r_resumen where orden = 14), 'si el artículo no está en la nueva, se avisa');
select pruebas.ok((select count(*) = 2 and bool_and(maquina in ('F9', 'F8')) from limpieza.hornos), 'los hornos, con la máquina de la Fábrica (H-F9 → F9)');
select pruebas.ok((select count(*) = 3 from limpieza.horno_piezas) and (select bool_and(marcada) from limpieza.horno_piezas where grupo = 'Cono')
                  and (select cantidad = 2 and not marcada from limpieza.horno_piezas where grupo = 'Juntas'), 'sus piezas por grupos: cono y su junta, y la junta suelta');
select pruebas.ok((select cuantos = 1 and detalle = 'no-esta' from r_resumen where orden = 15), 'avisa de la pieza que no está en la nueva');
select pruebas.ok((select count(*) = 9 from limpieza.horno_motivos), 'los motivos, la primera vez');
select pruebas.ok((select vaciar_dias = 180 and modelo = 'Modelo X' and capacidad_kg = 650 from limpieza.hornos where maquina = 'F9'), 'cada cuántos días se vacía, el modelo y la capacidad');
rollback;
