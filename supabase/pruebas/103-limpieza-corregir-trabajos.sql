-- 0060: corregir, quitar, reabrir y corregir el tiempo de un trabajo; abrirlo con dónde, detalles, urgente y para otro día. Todo inventado.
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

set role authenticated;
-- ===== Leo (operario) abre trabajos =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.falla($q$select limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, null, 'Derrame de aceite')$q$, 'un problema sin decir dónde no deja (FALTA_DONDE)');
insert into ids select 'derrame', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, null, 'Derrame de aceite', p_lugar => 'Junto a la F30',
  p_descripcion => 'Mucho', p_urgente => true);
insert into ids select 'zona', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, null, 'Barrer cartones', p_ubicacion => 'e2e2e2e2-0000-0000-0000-0000000000a1');
select pruebas.ok((select lugar = 'Junto a la F30' and descripcion = 'Mucho' and urgente from limpieza.trabajos where id = (select v from ids where k = 'derrame')), 'se guardan dónde, detalles y urgente');
select pruebas.falla($q$select limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date + 5, null, 'Para otro día')$q$, 'el operario no abre para dentro de 5 días');
select pruebas.ok((select (x->>'urgente')::boolean and x->>'abierto_por' = 'Leo Prueba' and (x->'permite'->>'corregir')::boolean and (x->'permite'->>'quitar')::boolean
                     and not (x->'permite'->>'dia')::boolean and not (x->'permite'->>'todo')::boolean
                   from jsonb_array_elements(limpieza.mi_dia('e2e2e2e2-0000-0000-0000-000000000001', current_date)) x where x->>'id' = (select v from ids where k = 'derrame')::text),
                  'en el día: urgente, quién lo abrió y que lo puede corregir y quitar (no cambiar el día ni todo)');
select pruebas.ok((select x->>'titulo' = 'Derrame de aceite' from jsonb_array_elements(limpieza.mi_dia('e2e2e2e2-0000-0000-0000-000000000001', current_date)) with ordinality a(x, i) where i = 1),
                  'lo urgente sale el primero');
-- corrige el suyo
select limpieza.corregir_trabajo((select v from ids where k = 'derrame'), '{"titulo": "Derrame de aceite grande", "lugar": "F30", "descripcion": "", "urgente": false}');
select pruebas.ok((select titulo = 'Derrame de aceite grande' and lugar = 'F30' and descripcion is null and not urgente from limpieza.trabajos where id = (select v from ids where k = 'derrame')), 'corrige título, dónde, detalles y urgente');
select pruebas.falla($q$select limpieza.corregir_trabajo((select v from ids where k = 'derrame'), '{"titulo": "Derrame de aceite", "lugar": ""}')$q$, 'quitarle el dónde a un problema no deja');
select pruebas.falla($q$select limpieza.corregir_trabajo((select v from ids where k = 'derrame'), jsonb_build_object('titulo', 'Derrame', 'lugar', 'F30', 'fecha', current_date + 1))$q$, 'el operario no cambia el día');
select limpieza.corregir_trabajo((select v from ids where k = 'derrame'), jsonb_build_object('titulo', 'Derrame de aceite grande', 'lugar', 'F30', 'minutos_est', 300));
select pruebas.ok((select minutos_est is null from limpieza.trabajos where id = (select v from ids where k = 'derrame')), 'el tiempo previsto solo lo cambia el jefe (se ignora)');
-- el de otro no
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f2', true);
select pruebas.falla($q$select limpieza.corregir_trabajo((select v from ids where k = 'derrame'), '{"titulo": "Otra cosa", "lugar": "F30"}')$q$, 'Ana no corrige el trabajo que abrió Leo');
select pruebas.falla($q$select limpieza.quitar_trabajo((select v from ids where k = 'derrame'))$q$, 'ni lo quita');
-- Leo quita el de la zona
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select limpieza.quitar_trabajo((select v from ids where k = 'zona'));
select pruebas.ok((select count(*) = 0 from limpieza.trabajos where id = (select v from ids where k = 'zona')), 'quien lo abrió lo quita');

-- ===== hecho: reabrir y tiempo =====
insert into ids select 'tal', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date, 'e2e2e2e2-0000-0000-0000-0000000000b1');
select limpieza.terminar((select v from ids where k = 'tal'), 20);
reset role;
select pruebas.ok((select count(*) = 1 from nucleo.consumos where origen = 'limpieza:trabajo:' || (select v from ids where k = 'tal')), 'al terminarlo apunta lo que gasta');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.falla($q$select limpieza.corregir_trabajo((select v from ids where k = 'tal'), '{"titulo": "Otra"}')$q$, 'un trabajo hecho ya no lo corrige el operario');
select pruebas.falla($q$select limpieza.quitar_trabajo((select v from ids where k = 'tal'))$q$, 'ni lo quita');
select pruebas.falla($q$select limpieza.corregir_tiempo((select v from ids where k = 'tal'), 0)$q$, 'el tiempo tiene que ser de 1 min a 12 h');
select limpieza.corregir_tiempo((select v from ids where k = 'tal'), 45);
select pruebas.ok((select minutos = 45 and inicio = fin - interval '45 min' and not tiempo_auto from limpieza.trabajos where id = (select v from ids where k = 'tal')), 'quien lo hizo corrige su tiempo');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f2', true);
select pruebas.falla($q$select limpieza.corregir_tiempo((select v from ids where k = 'tal'), 30)$q$, 'otro operario no corrige ese tiempo');
select pruebas.falla($q$select limpieza.reabrir((select v from ids where k = 'tal'))$q$, 'ni lo reabre (no es suyo)');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select limpieza.reabrir((select v from ids where k = 'tal'));
select pruebas.ok((select estado = 'pendiente' and inicio is null and fin is null and minutos is null and hecho_por is null from limpieza.trabajos where id = (select v from ids where k = 'tal')),
                  'reabierto: vuelve a «por hacer» sin horas');
reset role;
select pruebas.ok((select count(*) = 0 from nucleo.consumos where origen = 'limpieza:trabajo:' || (select v from ids where k = 'tal')), 'y lo que gastó se devuelve');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f1', true);
select pruebas.falla($q$select limpieza.reabrir((select v from ids where k = 'tal'))$q$, 'lo que no está hecho no se reabre');
select limpieza.terminar((select v from ids where k = 'tal'), 20);
reset role;
select pruebas.ok((select count(*) = 1 from nucleo.consumos where origen = 'limpieza:trabajo:' || (select v from ids where k = 'tal')), 'al terminarlo otra vez se vuelve a apuntar');

-- ===== encargada: corrige y cambia el día, no quita =====
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f3', true);
insert into ids select 'otro', limpieza.crear_trabajo('e2e2e2e2-0000-0000-0000-000000000001', current_date + 3, null, 'Limpiar la báscula', p_para => '{e2e2e2e2-0000-0000-0000-0000000000f2}');
select pruebas.ok((select fecha = current_date + 3 and asignados = '{e2e2e2e2-0000-0000-0000-0000000000f2}' from limpieza.trabajos where id = (select v from ids where k = 'otro')), 'quien reparte abre para otro día y para otra persona');
select limpieza.corregir_trabajo((select v from ids where k = 'derrame'), jsonb_build_object('titulo', 'Derrame de aceite grande', 'lugar', 'F30', 'fecha', current_date + 1));
select pruebas.ok((select fecha = current_date + 1 from limpieza.trabajos where id = (select v from ids where k = 'derrame')), 'la encargada cambia el día');
select pruebas.falla($q$select limpieza.quitar_trabajo((select v from ids where k = 'derrame'))$q$, 'la encargada no quita trabajos');
select pruebas.falla($q$select limpieza.corregir_trabajo((select v from ids where k = 'tal'), '{"titulo": "Otra"}')$q$, 'ni corrige uno hecho');
select limpieza.reabrir((select v from ids where k = 'tal'));
select pruebas.ok((select estado = 'pendiente' from limpieza.trabajos where id = (select v from ids where k = 'tal')), 'pero sí lo reabre');

-- ===== jefe: todo =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e2f4', true);
select limpieza.terminar((select v from ids where k = 'tal'), 20);
select limpieza.corregir_trabajo((select v from ids where k = 'tal'), jsonb_build_object('titulo', 'Cambiar bidón', 'minutos_est', 25, 'ubicacion_id', 'e2e2e2e2-0000-0000-0000-0000000000a1'));
select pruebas.ok((select titulo = 'Cambiar bidón' and minutos_est = 25 and ubicacion_id is not null from limpieza.trabajos where id = (select v from ids where k = 'tal')), 'el jefe edita todo, también lo hecho');
select limpieza.corregir_tiempo((select v from ids where k = 'tal'), 33);
select pruebas.ok((select minutos = 33 from limpieza.trabajos where id = (select v from ids where k = 'tal')), 'y corrige el tiempo de cualquiera');
-- la tarea fija de hoy: se quita y no vuelve
select pruebas.ok((select count(*) = 1 from jsonb_array_elements(limpieza.mi_dia('e2e2e2e2-0000-0000-0000-000000000001', current_date)) x where x->>'titulo' = 'Barrer el muelle'), 'la tarea fija sale hoy');
select limpieza.quitar_trabajo((select id from limpieza.trabajos where titulo = 'Barrer el muelle' and fecha = current_date));
select pruebas.ok((select count(*) = 0 from jsonb_array_elements(limpieza.mi_dia('e2e2e2e2-0000-0000-0000-000000000001', current_date)) x where x->>'titulo' = 'Barrer el muelle'),
                  'quitada por el jefe, no vuelve a salir ese día');
select limpieza.quitar_trabajo((select v from ids where k = 'tal'));
reset role;
select pruebas.ok((select count(*) = 0 from nucleo.consumos where origen = 'limpieza:trabajo:' || (select v from ids where k = 'tal')), 'al quitar uno hecho se devuelve lo que gastó');
rollback;
