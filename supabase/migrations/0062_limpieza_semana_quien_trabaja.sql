-- LIMPIEZA: SEMANA Y «QUIÉN TRABAJA» COMO EN LA APP VIEJA (29/11, parte 3 del cotejo).
-- limpieza.semana trae ahora, de cada persona y día: su horario (los tramos), si no tiene horario puesto, a quién cubre (y entonces su
-- jornada es la más larga de las dos, como en la vieja), quién le cubre si falta y las horas extra del núcleo con su motivo; y de cada
-- trabajo: a quién va (ids), si es urgente y si no tiene tiempo previsto. Las tareas fijas quitadas de un día ya no salen como previstas.

create or replace function limpieza.semana(p_empresa uuid, p_lunes date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare mio uuid[] := limpieza.mi_equipo(p_empresa);
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.ver', p_empresa) then raise exception 'NO_PERMISO'; end if;
  return (
    with dias as (select (p_lunes + i)::date as f from generate_series(0, 6) i),
    t as (
      select x.fecha, x.id, x.titulo, x.minutos_est, x.estado, x.asignados, x.todo_equipo, x.equipo_id, false as previsto, x.aviso_reparto, x.urgente
        from limpieza.trabajos x where x.empresa_id = p_empresa and x.fecha between p_lunes and p_lunes + 6 and limpieza._de_mi_equipo(x)
      union all
      select d.f, null, tf.titulo, tf.minutos_est, 'pendiente', limpieza._con_ausencias(p_empresa, d.f, tf.asignados), tf.todo_equipo, tf.equipo_id, true, null, false
        from dias d join limpieza.tareas tf on tf.empresa_id = p_empresa and tf.clase = 'fija' and tf.baja is null and extract(dow from d.f)::int = any(tf.dias)
       where d.f >= current_date and limpieza._fija_sale(tf, d.f)
         and not exists (select 1 from limpieza.trabajos x where x.tarea_id = tf.id and x.fecha = d.f)
         and not exists (select 1 from limpieza.fijas_quitadas q where q.tarea_id = tf.id and q.fecha = d.f)
         and (mio is null or tf.asignados && mio
              or (cardinality(tf.asignados) = 0 and not tf.todo_equipo and tf.grupo is not null
                  and exists (select 1 from limpieza.personas lp where lp.persona_id = any(mio) and tf.grupo = any(lp.grupos))))),
    gente as (
      select p.id, p.nombre, p.horario from nucleo.personas p
       where p.empresa_id = p_empresa and p.baja is null and (mio is null or p.id = any(mio))
         and (exists (select 1 from limpieza.personas lp where lp.persona_id = p.id and lp.en_reparto)
              or exists (select 1 from t where p.id = any(t.asignados)))),
    -- de cada persona y día: su horario, a quién cubre, quién le cubre
    pd as (
      select g.id, g.nombre, g.horario, d.f,
             (nucleo.horas_horario(g.horario, extract(dow from d.f)::int) * 60)::int as propio,
             nucleo.ausencia(g.id, d.f) as ausencia,
             (select s.ausente from limpieza.sustituciones s where s.empresa_id = p_empresa and s.sustituto = g.id and d.f between s.desde and s.hasta
                 and nucleo.ausencia(s.ausente, d.f) is not null order by s.creado desc limit 1) as cubre
        from gente g cross join dias d)
    select jsonb_agg(jsonb_build_object(
      'fecha', d.f,
      'trabajos', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'titulo', t.titulo, 'minutos_est', t.minutos_est, 'estado', t.estado,
                     'previsto', t.previsto, 'todo_equipo', t.todo_equipo, 'aviso', t.aviso_reparto, 'urgente', t.urgente, 'asignados', to_jsonb(t.asignados), 'equipo_id', t.equipo_id,
                     'equipo', (select e.nombre from nucleo.equipos e where e.id = t.equipo_id),
                     'nombres', (select coalesce(jsonb_agg(p.nombre order by p.nombre), '[]'::jsonb) from nucleo.personas p where p.id = any(t.asignados)))
                   order by t.urgente desc, t.titulo) from t where t.fecha = d.f), '[]'::jsonb),
      'personas', coalesce((select jsonb_agg(jsonb_build_object('persona_id', x.id, 'nombre', x.nombre,
                     'horario_min', case when x.cubre is not null
                                         then greatest(x.propio, (select (nucleo.horas_horario(a.horario, extract(dow from x.f)::int) * 60)::int from nucleo.personas a where a.id = x.cubre))
                                         else x.propio end,
                     'horario', (select string_agg((tr ->> 0) || '–' || (tr ->> 1), ', ') from jsonb_array_elements(coalesce(x.horario -> nucleo.nombre_dia(extract(dow from x.f)::int), '[]')) tr),
                     'sin_horario', x.horario is null,
                     'ausencia', x.ausencia,
                     'cubre', (select nombre from nucleo.personas where id = x.cubre),
                     'cubierto_por', case when x.ausencia is not null then (select nombre from nucleo.personas where id = limpieza._sustituto(p_empresa, x.id, x.f)) end,
                     'extra_h', (select sum(h.horas) from nucleo.horas_extra h where h.persona_id = x.id and h.fecha = x.f),
                     'extra_nota', (select string_agg(h.motivo, ' · ') from nucleo.horas_extra h where h.persona_id = x.id and h.fecha = x.f),
                     'trabajo_min', coalesce((select sum(coalesce(t.minutos_est, 30)) from t where t.fecha = x.f and x.id = any(t.asignados)), 0))
                   order by x.nombre) from pd x where x.f = d.f), '[]'::jsonb)
    ) order by d.f) from dias d);
end $$;
