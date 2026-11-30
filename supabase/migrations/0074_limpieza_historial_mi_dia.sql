-- LIMPIEZA, PARTE 4 DEL COTEJO: EL HISTORIAL DE UN TRABAJO Y A QUIÉN CUBRES HOY. Como la vieja:
--  · historial_trabajo: lo que le ha pasado a un trabajo (creado, empezado, en pausa, terminado, reabierto, cambiado de persona o de día,
--    corregido, tiempo corregido, foto, aviso), con la hora y quién. Sale del historial del núcleo (solo se añade), lo ve quien ve el trabajo.
--  · mi_jornada: además del fin y los tramos del horario de hoy, a quién cubres hoy («Hoy cubres a X: haces sus trabajos»).

create or replace function limpieza.historial_trabajo(p_trabajo uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t limpieza.trabajos; r jsonb := '[]'::jsonb; h record; a jsonb; d jsonb; q text; nom text;
begin
  select * into t from limpieza.trabajos where id = p_trabajo;
  if not found or not limpieza.puedo_ver(t) then raise exception 'NO_PERMISO'; end if;
  for h in select x.* from nucleo.historial x where x.modulo = 'limpieza' and x.tabla = 'trabajos' and x.fila = t.id::text order by x.en, x.id loop
    a := coalesce(h.antes, '{}'); d := coalesce(h.despues, '{}');
    nom := case when h.usuario_id is null then null
                else coalesce((select p.nombre from nucleo.usuarios u join nucleo.personas p on p.id = u.persona_id where u.id = h.usuario_id),
                              (select u.nombre from nucleo.usuarios u where u.id = h.usuario_id), 'un usuario') end;
    q := null;
    if h.accion = 'crear' then q := case when d ->> 'clase' = 'fija' then 'Sale en la lista (tarea fija)' else 'Creado' end;
    elsif h.accion = 'borrar' then q := 'Quitado';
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
    if q is not null then r := r || jsonb_build_array(jsonb_build_object('en', h.en, 'que', q, 'quien', nom)); end if;
  end loop;
  return r;
end $$;
revoke all on function limpieza.historial_trabajo(uuid) from public, anon;
grant execute on function limpieza.historial_trabajo(uuid) to authenticated;

-- a quién cubre hoy quien entra (para «Hoy cubres a X» en Mi día). Sin horario hoy, sin «fin» (como antes).
create or replace function limpieza.mi_jornada(p_empresa uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(case when p.id is null or nucleo.ausencia(p.id, (now() at time zone 'Europe/Madrid')::date) is not null then null
              else (select jsonb_build_object('fin', max(t ->> 1), 'tramos', jsonb_agg(t))
                      from jsonb_array_elements(coalesce(p.horario -> nucleo.nombre_dia(extract(dow from (now() at time zone 'Europe/Madrid'))::int), '[]')) t
                    having count(*) > 0) end, '{}'::jsonb)
         || jsonb_build_object('cubre', (select coalesce(jsonb_agg(distinct a.nombre), '[]') from limpieza.sustituciones s join nucleo.personas a on a.id = s.ausente
                                          where s.empresa_id = p_empresa and s.sustituto = p.id and (now() at time zone 'Europe/Madrid')::date between s.desde and s.hasta))
    from (select 1) uno left join nucleo.personas p on p.id = limpieza.mi_persona() and p.empresa_id = p_empresa
$$;
