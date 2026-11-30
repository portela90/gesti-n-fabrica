-- LIMPIEZA, PARTE 6 DEL COTEJO: ACTIVIDAD RECIENTE (y WhatsApp, que es solo de pantalla). Como la vieja (limp_actividad, 07b-actividad.js):
--  · actividad: lo último de los 30 días en los trabajos (nuevo, empezado, terminado, reabierto, cambiado de persona o de día, corregido,
--    fotos, avisos, quitado) y las incidencias, con quién y cuándo. Lo ven el jefe (limpieza.trabajo.editar) y el encargado
--    (limpieza.trabajo.corregir). Las tareas fijas que salen solas cada día no cuentan como «nuevo».
--  · _que_paso: qué fue un cambio del historial de un trabajo (lo mismo que ya usaba historial_trabajo, ahora en un sitio).

create or replace function limpieza._que_paso(p_accion text, a jsonb, d jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
declare q text;
begin
    if p_accion = 'crear' then q := case when d ->> 'clase' = 'fija' then 'Sale en la lista (tarea fija)' else 'Creado' end;
    elsif p_accion = 'borrar' then q := 'Quitado';
    else
    if a ->> 'estado' is distinct from d ->> 'estado' then
      q := case when d ->> 'estado' = 'en_curso' and a ->> 'estado' = 'pausado' then 'Sigue'
            when d ->> 'estado' = 'en_curso' then 'Empezado'
            when d ->> 'estado' = 'pausado' then 'En pausa'
            when d ->> 'estado' = 'hecho' then 'Terminado' || coalesce(' (' || (d ->> 'minutos') || ' min)', '')
            when d ->> 'estado' = 'pendiente' and a ->> 'estado' = 'hecho' then 'Reabierto'
            else 'Vuelve a por hacer' end;
    elsif a -> 'asignados' is distinct from d -> 'asignados' or a -> 'todo_equipo' is distinct from d -> 'todo_equipo' then
      q := 'Cambiado a quién le toca: ' || coalesce(case when (d ->> 'todo_equipo')::boolean then 'todo el equipo' end,
           (select string_agg(p.nombre, ', ' order by p.nombre) from nucleo.personas p where p.id::text in (select jsonb_array_elements_text(d -> 'asignados'))), 'sin asignar');
    elsif a ->> 'fecha' is distinct from d ->> 'fecha' then q := 'Pasado al ' || to_char((d ->> 'fecha')::date, 'DD/MM');
    elsif a ->> 'minutos' is distinct from d ->> 'minutos' and d ->> 'estado' = 'hecho' then q := 'Tiempo corregido: ' || (d ->> 'minutos') || ' min';
    elsif a ->> 'problema' is distinct from d ->> 'problema' and d ->> 'problema' is not null then q := 'Aviso: ' || left(d ->> 'problema', 120);
    elsif jsonb_array_length(coalesce(d -> 'fotos', '[]')) > jsonb_array_length(coalesce(a -> 'fotos', '[]')) then q := 'Foto añadida';
    elsif jsonb_array_length(coalesce(d -> 'fotos', '[]')) < jsonb_array_length(coalesce(a -> 'fotos', '[]')) then q := 'Foto quitada';
    elsif (a - '{asignados_orig,aviso_reparto,pausa_desde,pausado_min}'::text[]) is distinct from (d - '{asignados_orig,aviso_reparto,pausa_desde,pausado_min}'::text[]) then q := 'Corregido';
    end if;
    end if;
  return q;
end $$;

create or replace function limpieza._quien_hizo(p_usuario uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_usuario is null then null
              else coalesce((select p.nombre from nucleo.usuarios u join nucleo.personas p on p.id = u.persona_id where u.id = p_usuario),
                            (select u.nombre from nucleo.usuarios u where u.id = p_usuario), 'un usuario') end
$$;

create or replace function limpieza.historial_trabajo(p_trabajo uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t limpieza.trabajos; r jsonb := '[]'::jsonb; h record; q text;
begin
  select * into t from limpieza.trabajos where id = p_trabajo;
  if not found or not limpieza.puedo_ver(t) then raise exception 'NO_PERMISO'; end if;
  for h in select x.* from nucleo.historial x where x.modulo = 'limpieza' and x.tabla = 'trabajos' and x.fila = t.id::text order by x.en, x.id loop
    q := limpieza._que_paso(h.accion, coalesce(h.antes, '{}'), coalesce(h.despues, '{}'));
    if q is not null then r := r || jsonb_build_array(jsonb_build_object('en', h.en, 'que', q, 'quien', limpieza._quien_hizo(h.usuario_id))); end if;
  end loop;
  return r;
end $$;

create or replace function limpieza.actividad(p_empresa uuid, p_limite int default 150) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (nucleo.tiene_permiso('limpieza.trabajo.editar', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.corregir', p_empresa)) then raise exception 'NO_PERMISO'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'en') desc) from (
    select * from (
      select jsonb_build_object('en', h.en, 'que', q.que, 'titulo', coalesce(h.despues->>'titulo', h.antes->>'titulo'), 'quien', limpieza._quien_hizo(h.usuario_id),
               'trabajo', h.fila, 'urgente', coalesce((coalesce(h.despues, h.antes)->>'urgente')::boolean, false),
               'baja', h.accion = 'borrar') x, h.en
        from nucleo.historial h
        cross join lateral (select limpieza._que_paso(h.accion, coalesce(h.antes, '{}'), coalesce(h.despues, '{}')) que) q
       where h.empresa_id = p_empresa and h.modulo = 'limpieza' and h.tabla = 'trabajos' and h.en > now() - interval '30 days'
         and q.que is not null and not (h.accion = 'crear' and h.despues->>'clase' = 'fija')
      union all
      select jsonb_build_object('en', i.creado, 'que', case when i.urgente then 'Incidencia urgente' else 'Incidencia' end, 'titulo', left(i.texto, 120),
               'lugar', i.lugar, 'quien', (select p.nombre from nucleo.personas p where p.id = i.persona_id), 'urgente', i.urgente, 'incidencia', i.id), i.creado
        from limpieza.incidencias i where i.empresa_id = p_empresa and i.creado > now() - interval '30 days'
    ) u order by en desc limit least(greatest(coalesce(p_limite, 150), 1), 500)) s), '[]'::jsonb);
end $$;
revoke all on function limpieza._que_paso(text, jsonb, jsonb), limpieza._quien_hizo(uuid), limpieza.actividad(uuid, int) from public, anon;
grant execute on function limpieza.actividad(uuid, int) to authenticated;
