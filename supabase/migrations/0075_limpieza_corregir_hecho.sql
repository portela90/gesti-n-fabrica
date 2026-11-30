-- LIMPIEZA, PARTE 5 DEL COTEJO: CORREGIR DESPUÉS DE TERMINAR. Como la vieja (corregir nave y kilos, corregir el material de un cambio de
-- horno, corregir fecha y hora, editar o anular un registro del horno, borrar una foto subida por error):
--  · corregir_hecho: en un trabajo ya hecho, la cantidad y la nave de lo que gastó del almacén, las piezas cambiadas (desmarcar o cambiar
--    cuántas; lo descontado se ajusta solo), el motivo y la nota. Quien lo hizo (ese día o el siguiente), el encargado de su equipo o el jefe.
--    Solo el jefe (limpieza.trabajo.editar): el día y la hora y quién lo hizo.
--  · quitar_foto: el jefe o el encargado quitan una foto de un trabajo (se queda en el historial).
--  · Anular un registro del horno es quitarlo (quitar_trabajo, ya estaba): lo que descontó del almacén se devuelve.
--  · La ficha de la máquina dice qué puede hacer cada uno con cada registro.

create or replace function limpieza._puedo(t limpieza.trabajos) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare jefe boolean := nucleo.tiene_permiso('limpieza.trabajo.editar', t.empresa_id);
        enc boolean := nucleo.tiene_permiso('limpieza.trabajo.corregir', t.empresa_id) and limpieza._de_mi_equipo(t);
        abri boolean := t.creado_por = auth.uid() and t.fecha >= current_date - 1 and t.estado <> 'hecho'
                        and nucleo.tiene_permiso('limpieza.trabajo.apuntar', t.empresa_id);
        yo uuid := limpieza.mi_persona();
begin
  return jsonb_build_object(
    'corregir', jefe or abri or (enc and t.estado <> 'hecho'),
    'dia', (jefe or enc) and t.estado <> 'hecho' and t.clase <> 'fija',
    'todo', jefe,
    'quitar', jefe or abri,
    'reabrir', t.estado = 'hecho' and (jefe or enc or (limpieza.puedo_apuntar(t) and (t.fin at time zone 'Europe/Madrid')::date >= current_date - 1)),
    'tiempo', t.estado = 'hecho' and (jefe or (yo is not null and t.hecho_por = yo)),
    -- corregir lo hecho (material, piezas, motivo, nota), quitar fotos y, el jefe, cuándo y quién
    'hecho', t.estado = 'hecho' and (jefe or enc or (yo is not null and t.hecho_por = yo and (t.fin at time zone 'Europe/Madrid')::date >= current_date - 1)),
    'fotos', jefe or enc,
    'cuando', t.estado = 'hecho' and jefe);
end $$;

-- p: {cantidad, centro, piezas: [{articulo_id, cantidad, grupo}], motivo, nota, fin, hecho_por} (lo que no viene, no se toca)
create or replace function limpieza.corregir_hecho(p_trabajo uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos; pu jsonb; ta limpieza.tareas; pz jsonb := '[]'; x jsonb; v_art uuid; v_cant numeric; v_fin timestamptz; v_quien uuid; v_horno uuid;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found then raise exception 'NO_PERMISO'; end if;
  pu := limpieza._puedo(t);
  if not (pu->>'hecho')::boolean then raise exception 'NO_PERMISO'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'DATOS_MAL'; end if;
  -- lo que gastó del almacén (solo si la tarea es de cantidad variable)
  if p ? 'cantidad' or p ? 'centro' then
    select * into ta from limpieza.tareas where id = t.tarea_id;
    if ta.articulo_id is null or ta.cantidad is not null then raise exception 'DATOS_MAL: este trabajo no lleva cantidad que corregir'; end if;
    v_cant := nullif(p->>'cantidad', '')::numeric;
    if v_cant is null or v_cant <= 0 or v_cant > 5000 then raise exception 'CANTIDAD_MAL'; end if;
    if nullif(p->>'centro', '') is null or not exists (select 1 from nucleo.centros where id = (p->>'centro')::uuid and empresa_id = t.empresa_id) then raise exception 'FALTA_NAVE'; end if;
    update limpieza.trabajos set material_cantidad = v_cant, material_centro = (p->>'centro')::uuid where id = t.id;
  end if;
  -- las piezas de horno cambiadas: las que ya tenía o las de su horno
  if p ? 'piezas' then
    if jsonb_typeof(p->'piezas') <> 'array' then raise exception 'DATOS_MAL'; end if;
    v_horno := (select id from limpieza.hornos where activo_id = t.activo_id);
    for x in select * from jsonb_array_elements(p->'piezas') loop
      v_art := (x->>'articulo_id')::uuid; v_cant := (x->>'cantidad')::numeric;
      if not (exists (select 1 from jsonb_array_elements(coalesce(t.piezas, '[]')) e where e->>'articulo_id' = v_art::text)
              or exists (select 1 from limpieza.horno_piezas where horno_id = v_horno and articulo_id = v_art)) then raise exception 'PIEZA_MAL: esa pieza no es de este horno'; end if;
      if v_cant is null or v_cant <= 0 or v_cant > 50 then raise exception 'CANTIDAD_MAL'; end if;
      pz := pz || jsonb_build_array(jsonb_build_object('articulo_id', v_art, 'cantidad', v_cant, 'grupo', left(x->>'grupo', 60)));
    end loop;
    if jsonb_array_length(pz) > 0 and coalesce(trim(coalesce(p->>'motivo', t.motivo)), '') = '' then raise exception 'FALTA_MOTIVO: di por qué se ha cambiado'; end if;
    update limpieza.trabajos set piezas = case when jsonb_array_length(pz) > 0 then pz end where id = t.id;
  end if;
  if p ? 'motivo' then update limpieza.trabajos set motivo = nullif(left(trim(coalesce(p->>'motivo', '')), 80), '') where id = t.id; end if;
  if p ? 'nota' then update limpieza.trabajos set nota = nullif(left(trim(coalesce(p->>'nota', '')), 1000), '') where id = t.id; end if;
  -- cuándo y quién: solo el jefe
  if p ? 'fin' or p ? 'hecho_por' then
    if not (pu->>'cuando')::boolean then raise exception 'NO_PERMISO'; end if;
    if p ? 'fin' then
      v_fin := (p->>'fin')::timestamptz;
      if v_fin is null or v_fin > now() + interval '5 minutes' or v_fin < now() - interval '62 days' then raise exception 'FECHA_MAL'; end if;
      if t.clase = 'fija' and (v_fin at time zone 'Europe/Madrid')::date <> t.fecha then raise exception 'ES_FIJA'; end if;
      update limpieza.trabajos set fin = v_fin, inicio = v_fin - make_interval(mins => t.minutos), fecha = (v_fin at time zone 'Europe/Madrid')::date where id = t.id;
    end if;
    if p ? 'hecho_por' then
      v_quien := nullif(p->>'hecho_por', '')::uuid;
      if v_quien is null or not exists (select 1 from nucleo.personas where id = v_quien and empresa_id = t.empresa_id) then raise exception 'DATOS_MAL'; end if;
      update limpieza.trabajos set hecho_por = v_quien, fin = fin where id = t.id;   -- «fin» para que el descuento del almacén diga quién
    end if;
  end if;
end $$;

create or replace function limpieza.quitar_foto(p_trabajo uuid, p_ruta text) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found or not (limpieza._puedo(t)->>'fotos')::boolean then raise exception 'NO_PERMISO'; end if;
  if not exists (select 1 from jsonb_array_elements(t.fotos) f where f->>'ruta' = p_ruta) then raise exception 'NO_ESTA'; end if;
  update limpieza.trabajos set fotos = coalesce((select jsonb_agg(f) from jsonb_array_elements(t.fotos) f where f->>'ruta' <> p_ruta), '[]') where id = t.id;
end $$;

revoke all on function limpieza.corregir_hecho(uuid, jsonb), limpieza.quitar_foto(uuid, text) from public, anon;
grant execute on function limpieza.corregir_hecho(uuid, jsonb), limpieza.quitar_foto(uuid, text) to authenticated;

-- la ficha de la máquina: lo de antes y, en cada registro, qué se puede hacer con él y las piezas con su artículo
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
    'piezas', coalesce((select jsonb_agg(jsonb_build_object('articulo_id', p.articulo_id, 'grupo', p.grupo, 'nombre', ar.nombre, 'cantidad', p.cantidad, 'marcada', p.marcada,
                 'precio', case when vp then pc.precio end) order by p.orden, ar.nombre)
               from limpieza.horno_piezas p join nucleo.articulos ar on ar.id = p.articulo_id left join nucleo.precios_consumo pc on pc.articulo_id = p.articulo_id
              where p.horno_id = h.id), '[]'::jsonb),
    'historial', coalesce((select jsonb_agg(x order by x->>'fin' desc nulls last) from (
      select jsonb_build_object('id', t.id, 'fin', t.fin, 'fecha', t.fecha, 'estado', t.estado, 'titulo', t.titulo, 'accion', t.accion, 'motivo', t.motivo,
               'nota', t.nota, 'minutos', t.minutos, 'problema', t.problema, 'checklist', t.checklist,
               'fotos', (select jsonb_agg(fo->>'ruta') from jsonb_array_elements(t.fotos) fo),
               'quien', (select p.nombre from nucleo.personas p where p.id = coalesce(t.hecho_por, t.asignados[1])), 'hecho_por', t.hecho_por,
               'permite', limpieza._puedo(t), 'material_cantidad', t.material_cantidad, 'material_centro', t.material_centro, 'clase', t.clase,
               'material', (select jsonb_build_object('articulo', ar.nombre, 'unidad', ar.unidad, 'cantidad', ta.cantidad)
                              from limpieza.tareas ta join nucleo.articulos ar on ar.id = ta.articulo_id where ta.id = t.tarea_id),
               'piezas', (select jsonb_agg(jsonb_build_object('articulo_id', e->>'articulo_id', 'nombre', ar.nombre, 'cantidad', (e->>'cantidad')::numeric, 'grupo', e->>'grupo'))
                            from jsonb_array_elements(coalesce(t.piezas, '[]')) e join nucleo.articulos ar on ar.id = (e->>'articulo_id')::uuid),
               'eur', case when vp and t.piezas is not null then (select sum((e->>'cantidad')::numeric * pc.precio) from jsonb_array_elements(t.piezas) e
                                                                  join nucleo.precios_consumo pc on pc.articulo_id = (e->>'articulo_id')::uuid) end) x
        from limpieza.trabajos t where t.activo_id = a.id order by t.estado = 'hecho', t.fin desc nulls last limit 80) s), '[]'::jsonb));
end $$;
