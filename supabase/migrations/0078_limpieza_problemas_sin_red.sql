-- LIMPIEZA, PARTE 8 DEL COTEJO: PROBLEMAS QUE SE REPITEN Y ABRIR UN TRABAJO SIN CONEXIÓN. Como la vieja:
--  · problemas_lista: también la ve el encargado (solo verlos: los gestiona quien tiene limpieza.incidencia.editar), con las fotos de cada aviso.
--    Reabrir uno solucionado o descartado ya se podía (problema_estado a «pendiente»); ahora sale en pantalla.
--  · problema_quitar («No es lo mismo»): el motivo es obligatorio.
--  · crear_trabajo: acepta el id que pone el móvil (p_id); así un trabajo abierto sin red se manda solo al volver la red y, si llega dos
--    veces, no se repite.

drop function limpieza.crear_trabajo(uuid, date, uuid, text, uuid, text, uuid[], text, uuid, text, boolean);
create or replace function limpieza.crear_trabajo(p_empresa uuid, p_fecha date, p_tarea uuid default null, p_titulo text default null,
                                                  p_activo uuid default null, p_nota text default null, p_para uuid[] default null,
                                                  p_lugar text default null, p_ubicacion uuid default null, p_descripcion text default null,
                                                  p_urgente boolean default false, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h limpieza.tareas; yo uuid := limpieza.mi_persona(); quien uuid[]; nuevo uuid; mio uuid[] := limpieza.mi_equipo(p_empresa);
        v_lugar text := nullif(left(trim(coalesce(p_lugar, '')), 120), ''); v_desc text := nullif(left(trim(coalesce(p_descripcion, '')), 2000), '');
        reparte boolean := nucleo.tiene_permiso('limpieza.trabajo.repartir', p_empresa);
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) then raise exception 'NO_PERMISO'; end if;
  -- el id lo pone el móvil cuando se abre sin red: si llega dos veces, no se repite
  if p_id is not null and exists (select 1 from limpieza.trabajos where id = p_id) then return p_id; end if;
  quien := array(select distinct unnest(coalesce(p_para, case when yo is null then '{}'::uuid[] else array[yo] end)));
  if cardinality(quien) = 0 and yo is null and p_para is null then raise exception 'SIN_FICHA'; end if;
  if not cardinality(quien) between 1 and 50 then raise exception 'FALTA_QUIEN'; end if;
  if not (yo is not null and quien = array[yo]) then
    if not reparte then raise exception 'NO_PERMISO'; end if;
    if mio is not null and not quien <@ mio then raise exception 'FUERA_DE_TU_EQUIPO'; end if;
  end if;
  if exists (select 1 from unnest(quien) x where not exists (select 1 from nucleo.personas p where p.id = x and p.empresa_id = p_empresa)) then
    raise exception 'PERSONA_DE_OTRA_UNIDAD';
  end if;
  if p_fecha is null or p_fecha < current_date - 1 or p_fecha > current_date + (case when reparte then 60 else 1 end) then raise exception 'FECHA_MAL'; end if;
  if p_activo is not null and not exists (select 1 from nucleo.activos a where a.id = p_activo and a.empresa_id = p_empresa) then raise exception 'NO_PERMISO'; end if;
  if p_ubicacion is not null and not exists (select 1 from nucleo.ubicaciones u where u.id = p_ubicacion and u.empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_tarea is not null then
    select * into h from limpieza.tareas where id = p_tarea and empresa_id = p_empresa and clase = 'habitual' and baja is null;
    if not found or not (cardinality(h.solo_para) = 0 or nucleo.tiene_permiso('limpieza.trabajo.corregir', p_empresa)
                         or (quien <@ h.solo_para)) then
      raise exception 'NO_PERMISO';
    end if;
    insert into limpieza.trabajos (id, empresa_id, fecha, clase, tarea_id, titulo, descripcion, lugar, ubicacion_id, activo_id, minutos_est, asignados, nota, urgente)
    values (coalesce(p_id, gen_random_uuid()), p_empresa, p_fecha, 'habitual', h.id, h.titulo, coalesce(v_desc, h.descripcion), coalesce(v_lugar, h.lugar), coalesce(p_ubicacion, h.ubicacion_id),
            coalesce(p_activo, h.activo_id), h.minutos_est, quien, nullif(trim(coalesce(p_nota, '')), ''), coalesce(p_urgente, false))
    returning id into nuevo;
  else
    if length(trim(coalesce(p_titulo, ''))) not between 1 and 120 then raise exception 'TITULO_MAL'; end if;
    if v_lugar is null and p_activo is null and p_ubicacion is null and limpieza._tema(p_empresa, trim(p_titulo) || ' ' || coalesce(v_desc, '')) is not null then
      raise exception 'FALTA_DONDE';
    end if;
    insert into limpieza.trabajos (id, empresa_id, fecha, clase, titulo, descripcion, lugar, ubicacion_id, activo_id, asignados, nota, urgente)
    values (coalesce(p_id, gen_random_uuid()), p_empresa, p_fecha, 'suelto', trim(p_titulo), v_desc, v_lugar, p_ubicacion, p_activo, quien, nullif(trim(coalesce(p_nota, '')), ''), coalesce(p_urgente, false))
    returning id into nuevo;
  end if;
  return nuevo;
end $$;
revoke all on function limpieza.crear_trabajo(uuid, date, uuid, text, uuid, text, uuid[], text, uuid, text, boolean, uuid) from public, anon;
grant execute on function limpieza.crear_trabajo(uuid, date, uuid, text, uuid, text, uuid[], text, uuid, text, boolean, uuid) to authenticated;

create or replace function limpieza.problema_quitar(p_id uuid, p_caso uuid, p_nota text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare pr limpieza.problemas;
begin
  select * into pr from limpieza.problemas where id = p_id for update;
  if not found or not nucleo.tiene_permiso('limpieza.incidencia.editar', pr.empresa_id) then raise exception 'NO_PERMISO'; end if;
  if length(trim(coalesce(p_nota, ''))) = 0 then raise exception 'FALTA_MOTIVO: di por qué no es lo mismo'; end if;
  update limpieza.casos set problema_id = null, descartado = true where caso = p_caso and problema_id = p_id;
  if not found then raise exception 'NO_ESTA'; end if;
  insert into limpieza.problema_notas (problema_id, empresa_id, texto) values (p_id, pr.empresa_id, 'No es lo mismo: ' || left(trim(p_nota), 980));
  if (select count(*) from limpieza.casos where problema_id = p_id) < 2 then
    update limpieza.problemas set estado = 'descartado' where id = p_id;
    insert into limpieza.problema_notas (problema_id, empresa_id, texto, estado) values (p_id, pr.empresa_id, 'Queda un solo caso: descartado', 'descartado');
  end if;
end $$;

create or replace function limpieza.problemas_lista(p_empresa uuid, p_cerrados boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  -- los ve el jefe (los gestiona) y el encargado (solo los ve), como en la vieja
  if not (nucleo.tiene_permiso('limpieza.incidencia.editar', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.corregir', p_empresa)) then raise exception 'NO_PERMISO'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(p) || jsonb_build_object(
      'casos', (select coalesce(jsonb_agg(jsonb_build_object('caso', c.caso, 'fecha', c.fecha,
                  'titulo', coalesce((select t.titulo from limpieza.trabajos t where t.id = c.caso), (select i.texto from limpieza.incidencias i where i.id = c.caso)),
                  'quien', coalesce((select pe.nombre from limpieza.trabajos t join nucleo.personas pe on pe.id = coalesce(t.hecho_por, t.asignados[1]) where t.id = c.caso),
                                    (select pe.nombre from limpieza.incidencias i join nucleo.personas pe on pe.id = i.persona_id where i.id = c.caso)),
                  'fotos', coalesce((select jsonb_agg(f->>'ruta') from limpieza.trabajos t, jsonb_array_elements(t.fotos) f where t.id = c.caso),
                                    (select jsonb_agg(case when jsonb_typeof(f) = 'string' then f #>> '{}' else f->>'ruta' end) from limpieza.incidencias i, jsonb_array_elements(i.fotos) f where i.id = c.caso), '[]'::jsonb))
                  order by c.fecha desc), '[]'::jsonb) from limpieza.casos c where c.problema_id = p.id),
      'notas', (select coalesce(jsonb_agg(jsonb_build_object('texto', n.texto, 'estado', n.estado, 'creado', n.creado,
                  'quien', (select u.nombre from nucleo.usuarios u where u.id = n.creado_por)) order by n.creado), '[]'::jsonb)
                  from limpieza.problema_notas n where n.problema_id = p.id))
      || jsonb_build_object('gestiona', nucleo.tiene_permiso('limpieza.incidencia.editar', p_empresa))
      order by p.estado in ('solucionado', 'descartado'), p.ultima desc)
      from limpieza.problemas p
     where p.empresa_id = p_empresa and (p_cerrados or p.estado in ('pendiente', 'en_marcha') or p.solucionado_en > now() - interval '30 days')), '[]'::jsonb);
end $$;
