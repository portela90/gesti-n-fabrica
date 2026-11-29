-- LIMPIEZA: TERMINAR UN TRABAJO EN UN HORNO CON TODO LO HECHO (decidido por Cristian el 29/11, como la vieja):
--  · Una OT de cambio de piezas: al terminarla salen marcadas las piezas que se pusieron al abrirla y se desmarca (o se baja la cantidad
--    de) lo que al final no se ha cambiado. Solo se descuenta lo que queda marcado.
--  · Cualquier trabajo en un horno (p. ej. su limpieza): «¿Se ha cambiado algo?» → los cambios (p_cambios), el motivo y las piezas, que
--    se descuentan del almacén. Queda en el trabajo (accion = «Limpieza + Cambio de cono»…).
--  · «Mi día» da el nombre de esas piezas y si la máquina es un horno; la ficha de la máquina da, de cada trabajo, la checklist, el aviso
--    y las fotos, para que el encargado y los jefes lo consulten luego.

drop function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid);
create or replace function limpieza.terminar(p_trabajo uuid, p_minutos int, p_checklist jsonb default '[]',
                                             p_nota text default null, p_cuando timestamptz default null,
                                             p_cantidad numeric default null, p_centro uuid default null, p_piezas jsonb default null,
                                             p_cambios text[] default null, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos := limpieza._mio_para_apuntar(p_trabajo);
        pts jsonb := limpieza.puntos(p_trabajo); r jsonb := '[]'::jsonb; i int; p jsonb; x jsonb; v jsonb; c timestamptz := limpieza._cuando(p_cuando); m int; pz jsonb; acc text; mot text;
begin
  if p_minutos is null or p_minutos < 1 or p_minutos > 720 then raise exception 'TIEMPO_MAL'; end if;
  if jsonb_typeof(coalesce(p_checklist, '[]')) <> 'array' or jsonb_array_length(coalesce(p_checklist, '[]')) <> jsonb_array_length(pts) then
    raise exception 'CHECKLIST_MAL: faltan puntos por contestar';
  end if;
  for i in 0 .. jsonb_array_length(pts) - 1 loop
    p := pts -> i; x := p_checklist -> i; v := x -> 'valor';
    if p ->> 'tipo' = 'ok' then
      if v is null or v #>> '{}' not in ('bien', 'mal') then raise exception 'CHECKLIST_MAL: «%» sin contestar', p ->> 'texto'; end if;
      if v #>> '{}' = 'mal' and coalesce((p ->> 'foto_si_mal')::boolean, false)
         and coalesce(x ->> 'foto', '') not like t.empresa_id || '/trabajos/' || t.id || '/%' then
        raise exception 'FOTO_FALTA: «%» está mal y necesita foto', p ->> 'texto';
      end if;
    else
      if v is null or jsonb_typeof(v) <> 'number' then raise exception 'CHECKLIST_MAL: «%» sin número', p ->> 'texto'; end if;
    end if;
    r := r || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('plantilla', p ->> 'plantilla', 'texto', p ->> 'texto', 'tipo', p ->> 'tipo',
           'minimo', p -> 'minimo', 'valor', v, 'foto', nullif(x ->> 'foto', ''),
           'bajo_minimo', case when p ->> 'tipo' = 'num' and jsonb_typeof(p -> 'minimo') = 'number' then (v)::numeric < (p ->> 'minimo')::numeric end)));
  end loop;
  -- material de cantidad variable: la cantidad y la nave
  if exists (select 1 from limpieza.tareas ta where ta.id = t.tarea_id and ta.articulo_id is not null and ta.cantidad is null) then
    if p_cantidad is null or p_cantidad <= 0 or p_cantidad > 5000 then raise exception 'CANTIDAD_MAL: pon cuánto has gastado'; end if;
    if p_centro is null or not exists (select 1 from nucleo.centros where id = p_centro and empresa_id = t.empresa_id) then raise exception 'NAVE_MAL: elige la nave'; end if;
  end if;
  -- piezas de horno de la OT: lo que de verdad se ha cambiado (se desmarca lo que no)
  if p_piezas is not null then
    if jsonb_typeof(p_piezas) <> 'array' then raise exception 'PIEZAS_MAL'; end if;
    for x in select * from jsonb_array_elements(p_piezas) loop
      if not exists (select 1 from jsonb_array_elements(coalesce(t.piezas, '[]')) e where e->>'articulo_id' = x->>'articulo_id')
         and not exists (select 1 from limpieza.horno_piezas hp join limpieza.hornos h on h.id = hp.horno_id where h.activo_id = t.activo_id and hp.articulo_id::text = x->>'articulo_id')
      then raise exception 'PIEZA_MAL: esa pieza no es de este horno'; end if;
      if coalesce((x->>'cantidad')::numeric, 0) <= 0 or (x->>'cantidad')::numeric > 50 then raise exception 'CANTIDAD_MAL'; end if;
    end loop;
    pz := (select jsonb_agg(jsonb_build_object('articulo_id', y->>'articulo_id', 'cantidad', (y->>'cantidad')::numeric, 'grupo', left(y->>'grupo', 60))) from jsonb_array_elements(p_piezas) y);
  else pz := t.piezas;
  end if;
  -- lo cambiado en el horno durante este trabajo
  if coalesce(cardinality(p_cambios), 0) > 0 then
    if not exists (select 1 from limpieza.hornos where activo_id = t.activo_id) then raise exception 'NO_ES_HORNO'; end if;
    if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_MOTIVO: di por qué se ha cambiado'; end if;
    acc := left(array_to_string(string_to_array(coalesce(t.accion, 'Limpieza'), ' + ')
             || array(select x2 from unnest(p_cambios) with ordinality u(x2, n) where length(trim(x2)) between 1 and 60
                       and not (x2 = any(string_to_array(coalesce(t.accion, 'Limpieza'), ' + '))) order by n), ' + '), 200);
    mot := left(trim(p_motivo), 80);
  else acc := t.accion; mot := t.motivo;
  end if;
  m := case when t.minutos_est is not null then greatest(p_minutos, t.minutos_est) else p_minutos end;
  update limpieza.trabajos set estado = 'hecho', fin = c, minutos = m, tiempo_auto = (t.minutos_est is not null and p_minutos < t.minutos_est),
         inicio = coalesce(t.inicio, c - make_interval(mins => m)), pausa_desde = null, hecho_por = limpieza.mi_persona(),
         checklist = r, nota = coalesce(nullif(trim(coalesce(p_nota, '')), ''), t.nota),
         material_cantidad = coalesce(p_cantidad, t.material_cantidad), material_centro = coalesce(p_centro, t.material_centro), piezas = pz, accion = acc, motivo = mot
   where id = p_trabajo;
end $$;
revoke all on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text) from public, anon;
grant execute on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text) to authenticated;

create or replace function limpieza.mi_dia(p_empresa uuid, p_fecha date) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not (nucleo.tiene_permiso('limpieza.trabajo.ver', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa)) then
    raise exception 'NO_PERMISO';
  end if;
  perform limpieza.generar_dia(p_empresa, p_fecha);
  return coalesce((
    select jsonb_agg(to_jsonb(t) || jsonb_build_object(
             'atrasado', t.fecha < p_fecha,
             'nombres', (select coalesce(jsonb_agg(p.nombre order by p.nombre), '[]'::jsonb) from nucleo.personas p where p.id = any(t.asignados)),
             'hecho_por_nombre', (select p.nombre from nucleo.personas p where p.id = t.hecho_por),
             'maquina', (select a.codigo from nucleo.activos a where a.id = t.activo_id),
             'zona', (select u.nombre from nucleo.ubicaciones u where u.id = t.ubicacion_id),
             'turno', (select x.nombre from nucleo.turnos x where x.id = t.turno_id),
             'mio', limpieza.es_mio(t),
             'puedo', limpieza.puedo_apuntar(t),
             'material', (select jsonb_build_object('articulo', ar.nombre, 'unidad', ar.unidad, 'cantidad', ta.cantidad)
                            from limpieza.tareas ta join nucleo.articulos ar on ar.id = ta.articulo_id where ta.id = t.tarea_id),
             'piezas_info', (select jsonb_agg(jsonb_build_object('articulo_id', e->>'articulo_id', 'cantidad', (e->>'cantidad')::numeric, 'grupo', e->>'grupo', 'nombre', ar.nombre))
                               from jsonb_array_elements(coalesce(t.piezas, '[]')) e join nucleo.articulos ar on ar.id = (e->>'articulo_id')::uuid),
             'horno_id', (select h.id from limpieza.hornos h where h.activo_id = t.activo_id))
           order by t.estado = 'hecho', t.fecha, t.titulo)
      from limpieza.trabajos t
     where t.empresa_id = p_empresa and limpieza.puedo_ver(t)
       and (t.fecha = p_fecha
            or (t.clase <> 'fija' and t.estado <> 'hecho' and t.fecha < p_fecha and p_fecha >= current_date - 1)
            or (t.estado = 'hecho' and t.fecha < p_fecha and (t.fin at time zone 'UTC')::date between p_fecha - 1 and p_fecha and t.clase <> 'fija'))),
    '[]'::jsonb);
end $$;

-- la ficha de la máquina: de cada trabajo también la checklist, el aviso y las fotos
create or replace function limpieza.maquina_ficha(p_activo uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a nucleo.activos; h limpieza.hornos; vp boolean;
begin
  select * into a from nucleo.activos where id = p_activo;
  if a.id is null or not limpieza._puede_ver_maquinas(a.empresa_id) then raise exception 'NO_PERMISO'; end if;
  select * into h from limpieza.hornos where activo_id = a.id;
  vp := limpieza._ve_precios(a.empresa_id);
  return jsonb_build_object('activo', a.id, 'codigo', a.codigo, 'nombre', a.nombre, 've_precios', vp,
    'tipo', (select nombre from nucleo.tipos_activo where id = a.tipo_id), 'nave', (select nombre from nucleo.centros where id = a.centro_id),
    'horno', case when h.id is not null then jsonb_build_object('id', h.id, 'maquina', h.maquina, 'vaciar_dias', h.vaciar_dias, 'vaciado_ref', h.vaciado_ref,
               'vaciado_excepcion', h.vaciado_excepcion, 'modelo', h.modelo, 'capacidad_kg', h.capacidad_kg) end,
    'piezas', coalesce((select jsonb_agg(jsonb_build_object('grupo', p.grupo, 'nombre', ar.nombre, 'cantidad', p.cantidad, 'marcada', p.marcada,
                 'precio', case when vp then pc.precio end) order by p.orden, ar.nombre)
               from limpieza.horno_piezas p join nucleo.articulos ar on ar.id = p.articulo_id left join nucleo.precios_consumo pc on pc.articulo_id = p.articulo_id
              where p.horno_id = h.id), '[]'::jsonb),
    'historial', coalesce((select jsonb_agg(x order by x->>'fin' desc nulls last) from (
      select jsonb_build_object('id', t.id, 'fin', t.fin, 'fecha', t.fecha, 'estado', t.estado, 'titulo', t.titulo, 'accion', t.accion, 'motivo', t.motivo,
               'nota', t.nota, 'minutos', t.minutos, 'problema', t.problema, 'checklist', t.checklist,
               'fotos', (select jsonb_agg(fo->>'ruta') from jsonb_array_elements(t.fotos) fo),
               'quien', (select p.nombre from nucleo.personas p where p.id = coalesce(t.hecho_por, t.asignados[1])),
               'piezas', (select jsonb_agg(jsonb_build_object('nombre', ar.nombre, 'cantidad', (e->>'cantidad')::numeric, 'grupo', e->>'grupo'))
                            from jsonb_array_elements(coalesce(t.piezas, '[]')) e join nucleo.articulos ar on ar.id = (e->>'articulo_id')::uuid),
               'eur', case when vp and t.piezas is not null then (select sum((e->>'cantidad')::numeric * pc.precio) from jsonb_array_elements(t.piezas) e
                                                                  join nucleo.precios_consumo pc on pc.articulo_id = (e->>'articulo_id')::uuid) end) x
        from limpieza.trabajos t where t.activo_id = a.id order by t.estado = 'hecho', t.fin desc nulls last limit 80) s), '[]'::jsonb));
end $$;
