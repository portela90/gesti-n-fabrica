-- LIMPIEZA, AL DÍA CON LA VIEJA (30/11): «¿Quién lo ha hecho?». Cuando el jefe o el encargado marcan como hecho un trabajo de otra persona,
-- pueden decir quién lo hizo y queda a su nombre (antes quedaba a nombre de quien pulsaba; si era el jefe, sin nadie). terminar recibe p_por
-- (opcional; solo quien corrige o reparte). Lo demás de terminar, igual que en 0061. Se borra la de 10 datos y se crea la de 11.

drop function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text);
create or replace function limpieza.terminar(p_trabajo uuid, p_minutos int, p_checklist jsonb default '[]',
                                             p_nota text default null, p_cuando timestamptz default null,
                                             p_cantidad numeric default null, p_centro uuid default null, p_piezas jsonb default null,
                                             p_cambios text[] default null, p_motivo text default null,
                                             p_por uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos := limpieza._mio_para_apuntar(p_trabajo); por uuid := limpieza.mi_persona();
        pts jsonb := limpieza.puntos(p_trabajo); r jsonb := '[]'::jsonb; i int; p jsonb; x jsonb; v jsonb; c timestamptz := limpieza._cuando(p_cuando); m int; pz jsonb; acc text; mot text;
begin
  -- «¿Quién lo ha hecho?» (como la vieja, 30/11): el jefe o el encargado pueden decir quién lo hizo y queda a su nombre
  if p_por is not null and p_por is distinct from por then
    if not (nucleo.tiene_permiso('limpieza.trabajo.corregir', t.empresa_id) or nucleo.tiene_permiso('limpieza.trabajo.repartir', t.empresa_id)) then raise exception 'NO_PERMISO'; end if;
    if not exists (select 1 from nucleo.personas pe where pe.id = p_por and pe.empresa_id = t.empresa_id) then raise exception 'PERSONA_DE_OTRA_UNIDAD'; end if;
    por := p_por;
  end if;
  if p_minutos is null or p_minutos < 1 or p_minutos > 720 then raise exception 'TIEMPO_MAL'; end if;
  if jsonb_typeof(coalesce(p_checklist, '[]')) <> 'array' or jsonb_array_length(coalesce(p_checklist, '[]')) <> jsonb_array_length(pts) then
    raise exception 'CHECKLIST_MAL: faltan puntos por contestar';
  end if;
  for i in 0 .. jsonb_array_length(pts) - 1 loop
    p := pts -> i; x := p_checklist -> i; v := x -> 'valor';
    if p ->> 'tipo' = 'ok' then
      if v is null or v #>> '{}' not in ('bien', 'mal', 'na') then raise exception 'CHECKLIST_MAL: «%» sin contestar', p ->> 'texto'; end if;
      if v #>> '{}' = 'mal' and coalesce((p ->> 'foto_si_mal')::boolean, false)
         and coalesce(x ->> 'foto', '') not like t.empresa_id || '/trabajos/' || t.id || '/%' then
        raise exception 'FOTO_FALTA: «%» está mal y necesita foto', p ->> 'texto';
      end if;
    elsif p ->> 'tipo' = 'texto' then   -- de texto: opcional
      if v is not null and jsonb_typeof(v) not in ('string', 'null') then raise exception 'CHECKLIST_MAL: «%»', p ->> 'texto'; end if;
      v := to_jsonb(nullif(left(trim(coalesce(v #>> '{}', '')), 500), ''));
    else
      if v is null or (jsonb_typeof(v) <> 'number' and v #>> '{}' is distinct from 'na') then raise exception 'CHECKLIST_MAL: «%» sin número', p ->> 'texto'; end if;
    end if;
    r := r || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('plantilla', p ->> 'plantilla', 'texto', p ->> 'texto', 'tipo', p ->> 'tipo',
           'minimo', p -> 'minimo', 'valor', v, 'foto', nullif(x ->> 'foto', ''),
           'bajo_minimo', case when p ->> 'tipo' = 'num' and jsonb_typeof(p -> 'minimo') = 'number' and jsonb_typeof(v) = 'number' then (v)::numeric < (p ->> 'minimo')::numeric end)));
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
         inicio = coalesce(t.inicio, c - make_interval(mins => m)), pausa_desde = null, hecho_por = por,
         checklist = r, nota = coalesce(nullif(trim(coalesce(p_nota, '')), ''), t.nota),
         material_cantidad = coalesce(p_cantidad, t.material_cantidad), material_centro = coalesce(p_centro, t.material_centro), piezas = pz, accion = acc, motivo = mot
   where id = p_trabajo;
end $$;

revoke all on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text, uuid) from public, anon;
grant execute on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text, uuid) to authenticated;
