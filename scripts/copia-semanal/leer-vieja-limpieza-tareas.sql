-- PEGAR EN LA APP VIEJA (limpieza-cie). Solo lee. Copia la casilla que sale y pégala en el SQL Editor de colada-mapri.
-- Copia semanal de Limpieza · tareas y equipos (generado por scripts/copia-semanal/montar.sh; no editar a mano).
select concat(
 'create temp table v_tf (id uuid, titulo text, descripcion text, dias text[], equipo text, turno text, asignados uuid[], todo_equipo boolean, minutos_est int, vivo boolean);', E'\n',
 'insert into v_tf values ', (select string_agg(format('(%L,%L,%L,%L,%L,%L,%L,%L,%L,%L)', id, titulo, descripcion, dias, equipo, turno, asignados, todo_equipo,
    minutos_est, coalesce(activo, true) and not coalesce(borrado, false)), E',\n' order by id) from tareas_fijas), ';', E'\n',
 'create temp table v_th (id uuid, titulo text, descripcion text, lugar text, minutos_est int, vivo boolean, solo_para uuid[], grupo text, alm_art text, alm_cant numeric);', E'\n',
 'insert into v_th values ', (select string_agg(format('(%L,%L,%L,%L,%L,%L,%L,%L,%L,%L)', id, titulo, descripcion, lugar, minutos_est,
    coalesce(activo, true) and not coalesce(borrado, false), solo_para, grupo, alm_art, alm_cant), E',\n' order by id) from tareas_habituales), ';', E'\n',
 'create temp table v_trab (id uuid, nombre text, equipos text[], activo boolean);', E'\n',
 'insert into v_trab values ', (select string_agg(format('(%L,%L,%L,%L)', id, nombre, equipos, coalesce(activo, true)), E',\n' order by id) from trabajadores), ';', E'\n',
 'create temp table v_hornos (codigo text, recambios jsonb, vaciado_dias int, vaciado_ref date, excepcion text, modelo text, capacidad_kg numeric);', E'\n',
 coalesce('insert into v_hornos values ' || (select string_agg(format('(%L,%L,%L,%L,%L,%L,%L)', codigo, coalesce(recambios, '{}'::jsonb), vaciado_dias, vaciado_ref,
    case when vaciado_excepcion then coalesce(nullif(trim(vaciado_nota), ''), 'Excepción') end, modelo, capacidad_kg), E',\n' order by codigo)
    from elementos where tipo = 'horno' and not coalesce(borrado, false)) || ';', ''), E'\n',
 'create temp table v_hab (trabajador uuid, habilidad text, activo boolean);', E'\n',
 coalesce('insert into v_hab values ' || (select string_agg(format('(%L,%L,%L)', trabajador, habilidad, coalesce(activo, true)), E',\n') from limp_habilidad) || ';', ''), E'\n',
 'create temp table v_resp (resp uuid, operario uuid, activo boolean);', E'\n',
 coalesce('insert into v_resp values ' || (select string_agg(format('(%L,%L,%L)', resp, operario, coalesce(activo, true)), E',\n') from limp_resp_hornos_op) || ';', ''), E'\n',
$receta$-- Copia semanal de Limpieza · tareas y equipos (parte 8, decidido por Cristian el 22/11). SIN DATOS: el archivo de cada semana
-- empieza llenando v_tf (tareas fijas), v_th (habituales), v_trab (nombre y equipos de cada trabajador), v_hab (habilidades) y v_resp
-- (responsable de hornos) con lo de la vieja (leer-vieja-limpieza-tareas.sql). Reglas:
--  · Tareas: la vieja manda en lo que ella tiene (título, descripción, días, equipo, turno, quién, minutos, «solo para», sitio, grupo de
--    las habituales y si está activa). Lo que solo existe en la nueva (grupo de las fijas, máquina o zona) no se toca.
--    Se reconocen por su origen «limpieza-cie:tareas_fijas:<id>» / «…tareas_habituales:<id>». Las inactivas que nunca se copiaron, no se crean.
--  · Lo que gasta cada habitual del almacén (artículo y cantidad): de la vieja, con el artículo de la Fábrica (almacen.equivalencias).
--  · Hornos (29/11): qué máquinas son hornos, sus piezas por grupos (las de la vieja las manda la vieja) y los motivos (la primera vez).
--  · Equipos de cada trabajador, habilidades y responsable de hornos: solo se AVISA de las diferencias (no se cambia nada).
--  · Todo o nada. Al final, un resumen.

create temp table r_resumen (orden int, que text, cuantos bigint, detalle text);

do $$
declare
  v_emp uuid := (select id from nucleo.empresas where nombre = 'Limpieza');
begin
  if v_emp is null then raise exception 'No encuentro la unidad de trabajo Limpieza'; end if;

  create temp table r_tf as
  select f.*, 'limpieza-cie:tareas_fijas:' || f.id origen_n,
    (select q.id from nucleo.equipos q where q.empresa_id = v_emp and q.codigo = case lower(f.equipo) when 'semana' then 'semana' when 'finde' then 'finde' end) equipo_n,
    (select q.id from nucleo.turnos q where q.empresa_id = v_emp and lower(q.nombre) = lower(f.turno)) turno_n,
    (select array_agg(distinct d order by d) from unnest(f.dias) x(n), unnest(case lower(x.n)
        when 'todos' then case when lower(f.equipo) = 'finde' then '{0,6}'::int[] else '{1,2,3,4,5}'::int[] end
        when 'domingo' then '{0}' when 'lunes' then '{1}' when 'martes' then '{2}' when 'miercoles' then '{3}' when 'miércoles' then '{3}'
        when 'jueves' then '{4}' when 'viernes' then '{5}' when 'sabado' then '{6}' when 'sábado' then '{6}' else '{}' end) y(d)) dias_n
  from v_tf f;

  with q as (
    update limpieza.tareas t set titulo = left(trim(r.titulo), 120), descripcion = nullif(trim(r.descripcion), ''), dias = r.dias_n, equipo_id = r.equipo_n,
      turno_id = r.turno_n, asignados = coalesce(r.asignados, '{}'), todo_equipo = coalesce(r.todo_equipo, false), minutos_est = r.minutos_est,
      baja = case when r.vivo then null else coalesce(t.baja, now()) end
    from r_tf r where t.empresa_id = v_emp and t.origen = r.origen_n
      and (t.titulo, coalesce(t.descripcion, ''), t.dias, t.equipo_id, t.turno_id, t.asignados, t.todo_equipo, t.minutos_est, t.baja is null)
          is distinct from (left(trim(r.titulo), 120), coalesce(nullif(trim(r.descripcion), ''), ''), r.dias_n, r.equipo_n, r.turno_n,
                            coalesce(r.asignados, '{}'), coalesce(r.todo_equipo, false), r.minutos_est, r.vivo)
    returning t.titulo)
  insert into r_resumen select 1, 'Tareas fijas cambiadas', count(*), string_agg(titulo, ', ') from q;
  with q as (
    insert into limpieza.tareas (empresa_id, clase, titulo, descripcion, dias, equipo_id, turno_id, asignados, todo_equipo, minutos_est, origen)
    select v_emp, 'fija', left(trim(r.titulo), 120), nullif(trim(r.descripcion), ''), r.dias_n, r.equipo_n, r.turno_n, coalesce(r.asignados, '{}'),
           coalesce(r.todo_equipo, false), r.minutos_est, r.origen_n
      from r_tf r where r.vivo and not exists (select 1 from limpieza.tareas t where t.empresa_id = v_emp and t.origen = r.origen_n)
    returning titulo)
  insert into r_resumen select 2, 'Tareas fijas nuevas', count(*), string_agg(titulo, ', ') from q;

  with q as (
    update limpieza.tareas t set titulo = left(trim(r.titulo), 120), descripcion = nullif(trim(r.descripcion), ''), lugar = left(nullif(trim(r.lugar), ''), 120),
      minutos_est = r.minutos_est, solo_para = coalesce(r.solo_para, '{}'), grupo = nullif(trim(r.grupo), ''),
      baja = case when r.vivo then null else coalesce(t.baja, now()) end
    from v_th r where t.empresa_id = v_emp and t.origen = 'limpieza-cie:tareas_habituales:' || r.id
      and (t.titulo, coalesce(t.descripcion, ''), coalesce(t.lugar, ''), t.minutos_est, t.solo_para, coalesce(t.grupo, ''), t.baja is null)
          is distinct from (left(trim(r.titulo), 120), coalesce(nullif(trim(r.descripcion), ''), ''), coalesce(left(nullif(trim(r.lugar), ''), 120), ''),
                            r.minutos_est, coalesce(r.solo_para, '{}'), coalesce(nullif(trim(r.grupo), ''), ''), r.vivo)
    returning t.titulo)
  insert into r_resumen select 3, 'Tareas habituales cambiadas', count(*), string_agg(titulo, ', ') from q;
  with q as (
    insert into limpieza.tareas (empresa_id, clase, titulo, descripcion, lugar, minutos_est, solo_para, grupo, origen)
    select v_emp, 'habitual', left(trim(r.titulo), 120), nullif(trim(r.descripcion), ''), left(nullif(trim(r.lugar), ''), 120), r.minutos_est,
           coalesce(r.solo_para, '{}'), nullif(trim(r.grupo), ''), 'limpieza-cie:tareas_habituales:' || r.id
      from v_th r where r.vivo and not exists (select 1 from limpieza.tareas t where t.empresa_id = v_emp and t.origen = 'limpieza-cie:tareas_habituales:' || r.id)
    returning titulo)
  insert into r_resumen select 4, 'Tareas habituales nuevas', count(*), string_agg(titulo, ', ') from q;

  -- lo que gasta del almacén cada habitual (29/11): el artículo de la vieja es el de la Fábrica según almacen.equivalencias; cantidad vacía = la pone quien la hace
  with q as (
    update limpieza.tareas t set articulo_id = e.nueva, cantidad = case when e.nueva is null then null else r.alm_cant end
    from v_th r left join almacen.equivalencias e on e.clase = 'articulo' and e.vieja = r.alm_art
    where t.empresa_id = v_emp and t.origen = 'limpieza-cie:tareas_habituales:' || r.id
      and (t.articulo_id, t.cantidad) is distinct from (e.nueva, case when e.nueva is null then null else r.alm_cant end)
    returning t.titulo)
  insert into r_resumen select 5, 'Tareas habituales: lo que gastan del almacén', count(*), string_agg(titulo, ', ') from q;
  insert into r_resumen select 14, 'Aviso: habituales con un artículo del almacén que no está en la nueva', count(*), string_agg(r.titulo, ', ')
    from v_th r where r.vivo and r.alm_art is not null and not exists (select 1 from almacen.equivalencias e where e.clase = 'articulo' and e.vieja = r.alm_art);

  -- =====================================================================================
  -- HORNOS (29/11): qué máquinas son hornos (y a qué máquina de la Fábrica va su gasto: H-F29 → F29), sus piezas por grupos y los
  -- motivos. Las piezas que vienen de la vieja las manda la vieja; las puestas a mano en la nueva no se tocan.
  -- =====================================================================================
  with q as (
    insert into limpieza.hornos (empresa_id, activo_id, maquina, origen)
    select v_emp, a.id, regexp_replace(h.codigo, '^H-', ''), 'limpieza-cie:elementos:' || h.codigo
      from v_hornos h join nucleo.activos a on a.empresa_id = v_emp and a.codigo = h.codigo
      join nucleo.tipos_activo ta on ta.id = a.tipo_id and ta.codigo = 'horno'   -- en la nueva es un horno (F30 se trajo como inyectora)
     where not exists (select 1 from limpieza.hornos x where x.activo_id = a.id)
    returning id)
  insert into r_resumen select 6, 'Hornos nuevos', count(*), null from q;
  -- cada cuántos días se vacía, el último vaciado de antes de la app, la excepción, el modelo y la capacidad: los manda la vieja
  with q as (
    update limpieza.hornos ho set vaciar_dias = h.vaciado_dias, vaciado_ref = h.vaciado_ref, vaciado_excepcion = left(h.excepcion, 200), modelo = left(h.modelo, 120),
      capacidad_kg = nullif(h.capacidad_kg, 0)
      from v_hornos h join nucleo.activos a on a.empresa_id = v_emp and a.codigo = h.codigo
     where ho.activo_id = a.id and ho.origen is not null
       and (ho.vaciar_dias, ho.vaciado_ref, ho.vaciado_excepcion, ho.modelo, ho.capacidad_kg)
           is distinct from (h.vaciado_dias, h.vaciado_ref, left(h.excepcion, 200), left(h.modelo, 120), nullif(h.capacidad_kg, 0))
    returning 1)
  insert into r_resumen select 9, 'Hornos con el vaciado, modelo o capacidad cambiados', count(*), null from q;
  create temp table r_pz on commit drop as
  select distinct on (ho.id, p.grupo, e.nueva) ho.id horno_id, p.grupo, e.nueva articulo_id, p.cant, p.marcada, p.orden,
         'limpieza-cie:recambios:' || h.codigo || ':' || p.grupo || ':' || p.art origen_n
    from v_hornos h join nucleo.activos a on a.empresa_id = v_emp and a.codigo = h.codigo join limpieza.hornos ho on ho.activo_id = a.id
    cross join lateral (
      select 'Cono' grupo, h.recambios->>'cono' art, 1::numeric cant, true marcada, 1 orden where h.recambios ? 'cono'
      union all select 'Cono', j->>'art', coalesce((j->>'cant')::numeric, 1), true, 2 from jsonb_array_elements(case when h.recambios ? 'cono' then coalesce(h.recambios->'juntas_cono', '[]') else '[]' end) j
      union all select 'Tolva', x, 1, false, 3 from unnest(array['hr-tolva-hierro', 'hr-tolva-refr']) x where h.recambios <> '{}'::jsonb
      union all select 'Dosificador', h.recambios->>'tubo', 1, true, 4 where h.recambios ? 'tubo'
      union all select 'Dosificador', h.recambios->>'junta_tubo', 1, true, 5 where h.recambios ? 'tubo' and h.recambios ? 'junta_tubo'
      union all select 'Juntas', j->>'art', coalesce((j->>'cant')::numeric, 1), false, 6 from jsonb_array_elements(coalesce(h.recambios->'juntas_cono', '[]')) j
      union all select 'Juntas', h.recambios->>'junta_tubo', 1, false, 7 where h.recambios ? 'junta_tubo'
      union all select y.nombre, h.recambios->>y.k, 1, true, y.o from (values ('resistencia', 'Resistencia', 8), ('centrador', 'Centrador', 9),
                  ('centrador_westofen', 'Centrador Westofen', 10), ('con_estrella', 'Conexión estrella', 11), ('con_fase', 'Conexión fase', 12)) y(k, nombre, o) where h.recambios ? y.k
      union all select 'Otras piezas', o, 1, false, 13 from jsonb_array_elements_text(coalesce(h.recambios->'otras', '[]')) o) p
    join almacen.equivalencias e on e.clase = 'articulo' and e.vieja = p.art
   order by ho.id, p.grupo, e.nueva, p.orden;
  with q as (delete from limpieza.horno_piezas x where x.origen like 'limpieza-cie:recambios:%'
               and not exists (select 1 from r_pz r where r.horno_id = x.horno_id and r.grupo = x.grupo and r.articulo_id = x.articulo_id) returning 1)
  insert into r_resumen select 7, 'Piezas de hornos quitadas (ya no están en la vieja)', count(*), null from q;
  with q as (
    insert into limpieza.horno_piezas as x (empresa_id, horno_id, grupo, articulo_id, cantidad, marcada, orden, origen)
    select v_emp, r.horno_id, r.grupo, r.articulo_id, r.cant, r.marcada, r.orden, r.origen_n from r_pz r
    on conflict (horno_id, grupo, articulo_id) do update set cantidad = excluded.cantidad, marcada = excluded.marcada, orden = excluded.orden, origen = excluded.origen
     where x.origen is not null and (x.cantidad, x.marcada, x.orden) is distinct from (excluded.cantidad, excluded.marcada, excluded.orden)
    returning 1)
  insert into r_resumen select 8, 'Piezas de hornos nuevas o cambiadas', count(*), null from q;
  insert into r_resumen select 15, 'Aviso: piezas de hornos de la vieja con un artículo que no está en la nueva', count(*), string_agg(distinct p, ', ')
    from v_hornos h, lateral (select value p from jsonb_each_text(h.recambios - 'juntas_cono' - 'otras')
                              union select j->>'art' from jsonb_array_elements(coalesce(h.recambios->'juntas_cono', '[]')) j
                              union select o from jsonb_array_elements_text(coalesce(h.recambios->'otras', '[]')) o) x
   where not exists (select 1 from almacen.equivalencias e where e.clase = 'articulo' and e.vieja = x.p);
  -- los motivos de un cambio (los de la vieja), la primera vez
  insert into limpieza.horno_motivos (empresa_id, texto, codigo, orden)
  select v_emp, m.t, m.c, m.o from (values ('Tolva atascada', 'ATASCO', 1), ('Desbordamiento de material', 'OTRO', 2), ('Tubo dosificador atascado o desgastado', 'ATASCO', 3),
      ('Rota o quemada', 'ROTURA', 4), ('No calienta o da fallo', 'FALLO', 5), ('Rota o desgastada', 'ROTURA', 6), ('Fuga o pérdida', 'FUGA', 7), ('Desgaste', 'DESGASTE', 8),
      ('Cambio preventivo', 'PREVENTIVO', 9)) m(t, c, o)
   where not exists (select 1 from limpieza.horno_motivos x where x.empresa_id = v_emp);

  -- solo avisos
  insert into r_resumen select 10, 'Aviso: trabajadores en otro equipo en la vieja (no se cambia; míralo en Configuración → Trabajadores)', count(*),
         string_agg(p.nombre || ' (vieja: ' || array_to_string(v.equipos, ', ') || ')', '; ')
    from v_trab v join nucleo.personas p on p.id = v.id and p.empresa_id = v_emp left join nucleo.equipos q on q.id = p.equipo_id
   where v.activo and p.baja is null
     and not (lower(coalesce(q.codigo, '')) = any (select case lower(e) when 'semana' then 'semana' when 'finde' then 'finde' end from unnest(v.equipos) e));
  insert into r_resumen select 11, 'Aviso: trabajadores activos en la vieja y de baja (o sin ficha) en la nueva', count(*), string_agg(coalesce(v.nombre, v.id::text), ', ')
    from v_trab v where v.activo and not exists (select 1 from nucleo.personas p where p.id = v.id and p.empresa_id = v_emp and p.baja is null);
  insert into r_resumen select 12, 'Aviso: habilidades distintas (grupos de reparto; míralo en Limpieza → Personas)', count(*), string_agg(p.nombre || ': ' || h.habilidad, '; ')
    from v_hab h join nucleo.personas p on p.id = h.trabajador
   where h.activo <> coalesce((select h.habilidad = any (lp.grupos) from limpieza.personas lp where lp.persona_id = h.trabajador), false);
  insert into r_resumen select 13, 'Aviso: responsable de hornos distinto (míralo en Limpieza → Personas)', count(*), string_agg(p.nombre || ' → ' || o.nombre, '; ')
    from v_resp v join nucleo.personas p on p.id = v.resp join nucleo.personas o on o.id = v.operario
   where v.activo <> coalesce((select v.operario = any (r.operarios) from limpieza.responsables r where r.persona_id = v.resp), false);
end $$;

select que as "Qué", cuantos as "Cuántos", coalesce(detalle, '') as "Detalle" from r_resumen where cuantos > 0 order by orden;
$receta$) as "Copia esta casilla y pégala en colada-mapri";
