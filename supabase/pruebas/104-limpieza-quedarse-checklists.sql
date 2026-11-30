-- 0061: pedir quedarse (y la hora extra en Personal), la jornada de hoy y las checklists con «No aplica» y puntos de texto. Todo inventado.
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
insert into limpieza.tareas (id, empresa_id, clase, titulo, articulo_id, cantidad) values
  ('e2e2e2e2-0000-0000-0000-0000000000b1', 'e2e2e2e2-0000-0000-0000-000000000001', 'habitual', 'Cambiar bidón de taladrina', 'e1e1e1e1-0000-0000-0000-0000000000d1', 190);
insert into nucleo.equipos (id, empresa_id, codigo, nombre, dias) values ('e2e2e2e2-0000-0000-0000-0000000000c1', 'e2e2e2e2-0000-0000-0000-000000000001', 'semana', 'Semana', '{0,1,2,3,4,5,6}');
insert into limpieza.tareas (id, empresa_id, clase, titulo, dias, equipo_id, asignados) values
  ('e2e2e2e2-0000-0000-0000-0000000000b2', 'e2e2e2e2-0000-0000-0000-000000000001', 'fija', 'Barrer el muelle', '{0,1,2,3,4,5,6}', 'e2e2e2e2-0000-0000-0000-0000000000c1', '{e2e2e2e2-0000-0000-0000-0000000000f1}');


update nucleo.personas set horario = jsonb_build_object(nucleo.nombre_dia(extract(dow from (now() at time zone 'Europe/Madrid'))::int), '[["06:00","14:00"],["15:00","17:30"]]'::jsonb)
 where id = 'e2e2e2e2-0000-0000-0000-0000000000f1';
insert into limpieza.plantillas (empresa_id, nombre, cuando, aplica, puntos) values
  ('e2e2e2e2-0000-0000-0000-000000000001', 'Taladrina', 'trabajos', '{"tareas": ["e2e2e2e2-0000-0000-0000-0000000000b1"]}',
   '[{"texto": "Bidón bien puesto", "tipo": "ok"}, {"texto": "Kilos que quedan", "tipo": "num", "minimo": 10}, {"texto": "Observaciones", "tipo": "texto"}]'),
  ('e2e2e2e2-0000-0000-0000-000000000001', 'Cierre', 'encargado', '{}', '[{"texto": "Luces apagadas", "tipo": "ok"}, {"texto": "Comentarios", "tipo": "texto"}]');
select pruebas.falla($q$insert into limpieza.plantillas (empresa_id, nombre, cuando, puntos) values ('e2e2e2e2-0000-0000-0000-000000000001', 'Mal', 'trabajos', '[{"texto": "X", "tipo": "foto"}]')$q$, 'un tipo raro sigue sin valer');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.ok(limpieza.mi_jornada('e2e2e2e2-0000-0000-0000-000000000001')->>'fin' = '17:30', 'mi jornada de hoy acaba a las 17:30');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f2', true);
select pruebas.ok(limpieza.mi_jornada('e2e2e2e2-0000-0000-0000-000000000001')->>'fin' is null, 'sin horario: no se sabe (no avisa)');

-- ===== checklist al terminar con «No aplica» y texto =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
insert into ids select 'tal', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, 'e2e2e2e2-0000-0000-0000-0000000000b1');
select pruebas.ok(jsonb_array_length(limpieza.puntos((select v from ids where k = 'tal'))) = 3, 'salen los 3 puntos (uno de texto)');
select pruebas.falla($q$select limpieza.terminar((select v from ids where k = 'tal'), 20, '[{"valor": "bien"}, {"valor": "x"}, {"valor": null}]')$q$, 'un número que no es número ni «no aplica» no vale');
select limpieza.terminar((select v from ids where k = 'tal'), 20, '[{"valor": "na"}, {"valor": "na"}, {"valor": "  Quedaba poco  "}]');
select pruebas.ok((select checklist->0->>'valor' = 'na' and checklist->1->>'valor' = 'na' and checklist->1->>'bajo_minimo' is null and checklist->2->>'valor' = 'Quedaba poco'
                   from limpieza.trabajos where id = (select v from ids where k = 'tal')), '«No aplica» en bien/mal y en número, y el texto se guarda');
reset role;
select pruebas.ok((select count(*) = 0 from limpieza.incidencias where trabajo_id = (select v from ids where k = 'tal')), 'lo que no aplica no abre incidencias');
set role authenticated;

-- ===== pedir quedarse =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
insert into ids select 'derr', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, null, 'Derrame grande', p_lugar => 'F30', p_urgente => true);
select pruebas.falla(format($q$select limpieza.pedir_quedarse(%L, 60, 'No da tiempo', null)$q$, (select v from ids where k = 'derr')), 'sin foto no se pide');
select pruebas.falla(format($q$select limpieza.pedir_quedarse(%L, 45, 'No da tiempo', 'e2e2e2e2-0000-0000-0000-000000000001/trabajos/%s/a.jpg')$q$, (select v from ids where k = 'derr'), (select v from ids where k = 'derr')), 'solo 30, 60, 90 o 120 min');
select pruebas.falla(format($q$select limpieza.pedir_quedarse(%L, 60, ' ', 'e2e2e2e2-0000-0000-0000-000000000001/trabajos/%s/a.jpg')$q$, (select v from ids where k = 'derr'), (select v from ids where k = 'derr')), 'sin motivo no se pide');
insert into ids select 'q1', limpieza.pedir_quedarse((select v from ids where k = 'derr'), 60, 'Sigue saliendo aceite', 'e2e2e2e2-0000-0000-0000-000000000001/trabajos/' || (select v from ids where k = 'derr') || '/a.jpg');
select pruebas.falla(format($q$select limpieza.pedir_quedarse(%L, 30, 'Otra vez', 'e2e2e2e2-0000-0000-0000-000000000001/trabajos/%s/b.jpg')$q$, (select v from ids where k = 'derr'), (select v from ids where k = 'derr')), 'no se pide dos veces');
select pruebas.ok((select jsonb_array_length(limpieza.quedarse_lista('e2e2e2e2-0000-0000-0000-000000000001')) = 1), 'Leo ve su petición');
select pruebas.falla(format($q$select limpieza.responder_quedarse(%L, true)$q$, (select v from ids where k = 'q1')), 'el operario no se contesta a sí mismo');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f2', true);
select pruebas.ok((select jsonb_array_length(limpieza.quedarse_lista('e2e2e2e2-0000-0000-0000-000000000001')) = 0), 'Ana no ve la de Leo');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f3', true);
select pruebas.falla(format($q$select limpieza.responder_quedarse(%L, true)$q$, (select v from ids where k = 'q1')), 'la encargada tampoco: lo acepta el administrador');
reset role;
select pruebas.ok((select count(*) = 1 from nucleo.notificaciones a where a.titulo = 'Leo Prueba pide quedarse +60 min'
                     and a.usuario_id = '00000000-0000-0000-0000-00000000e2f4'), 'al jefe le llega el aviso');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f4', true);
select pruebas.ok((select (x->>'urgente')::boolean and x->>'nombre' = 'Leo Prueba' and x->>'lugar' = 'F30' and x->>'estado' = 'pendiente'
                   from jsonb_array_elements(limpieza.quedarse_lista('e2e2e2e2-0000-0000-0000-000000000001')) x), 'el jefe la ve: quién, dónde, urgente');
select limpieza.responder_quedarse((select v from ids where k = 'q1'), true, 'Vale, pero no más de esa hora');
select pruebas.falla(format($q$select limpieza.responder_quedarse(%L, false)$q$, (select v from ids where k = 'q1')), 'no se contesta dos veces');
reset role;
select pruebas.ok((select extra_mano = 1 and nota like 'Quedarse: Derrame grande%' from personal.horas_dia where persona_id = 'e2e2e2e2-0000-0000-0000-0000000000f1' and fecha = current_date),
                  'el sí se apunta como 1 h extra de hoy en «Horas del día», con el motivo');
select pruebas.ok((select count(*) = 1 from nucleo.notificaciones a where a.titulo = 'Puedes quedarte +60 min' and a.usuario_id = '00000000-0000-0000-0000-00000000e2f1'), 'a Leo le llega el sí');
-- una segunda que sea «no» y otra hora extra que se suma
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
insert into ids select 'otro', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, null, 'Barrer cartones');
insert into ids select 'q2', limpieza.pedir_quedarse((select v from ids where k = 'otro'), 30, 'Quedan muchos', 'e2e2e2e2-0000-0000-0000-000000000001/trabajos/' || (select v from ids where k = 'otro') || '/c.jpg');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f4', true);
select limpieza.responder_quedarse((select v from ids where k = 'q2'), false, 'Mañana a primera hora');
reset role;
select pruebas.ok((select estado = 'no' and respuesta = 'Mañana a primera hora' from limpieza.quedarse where id = (select v from ids where k = 'q2')), 'el no queda con su mensaje');
select pruebas.ok((select extra_mano = 1 from personal.horas_dia where persona_id = 'e2e2e2e2-0000-0000-0000-0000000000f1' and fecha = current_date), 'el no no apunta horas');
insert into nucleo.horas_extra (empresa_id, persona_id, fecha, horas, motivo, origen) values ('e2e2e2e2-0000-0000-0000-000000000001', 'e2e2e2e2-0000-0000-0000-0000000000f1', current_date, 0.5, 'Otra cosa', 'prueba:1');
select pruebas.ok((select extra_mano = 1.5 and nota like '%· Otra cosa' from personal.horas_dia where persona_id = 'e2e2e2e2-0000-0000-0000-0000000000f1' and fecha = current_date), 'otra hora extra del mismo día se suma');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.falla($q$select * from nucleo.horas_extra$q$, 'las horas extra del núcleo no se leen por la API');

-- ===== la checklist del encargado =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f3', true);
select limpieza.guardar_revision('e2e2e2e2-0000-0000-0000-000000000001', current_date, '[{"plantilla": "Cierre", "texto": "Luces apagadas", "estado": "na"}]', null, true);
reset role;
select pruebas.ok((select cerrado is not null and items->0->>'estado' = 'na' from limpieza.revisiones where empresa_id = 'e2e2e2e2-0000-0000-0000-000000000001'),
                  'se envía con un punto «No aplica» y sin el de texto (opcional)');
rollback;
