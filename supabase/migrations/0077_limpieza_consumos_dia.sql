-- LIMPIEZA, PARTE 7 DEL COTEJO: LOS CONSUMOS DE ACEITES Y TALADRINAS EN EL DÍA. Como la vieja (05-consumos-de-aceites-y-taladrinas-registro.js):
--  · consumos_dia: lo que Limpieza ha gastado del almacén un día (de nucleo.consumos), con el trabajo, la hora, la nave, el artículo y quién,
--    para la tarjeta «Aceites y taladrinas» de Hoy del equipo. La ve quien ve el día del equipo.
--  · corregir_hecho: a un consumo de cantidad fija que se quedó sin nave (la tarea no tiene máquina) se le puede poner la nave después
--    (como los botones «¿Qué nave?» de la vieja). Lo descontado del almacén se apunta a esa nave.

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
    if ta.articulo_id is null then raise exception 'DATOS_MAL: este trabajo no gasta nada del almacén'; end if;
    -- cantidad fija: solo la nave (para un consumo que se quedó sin nave)
    if ta.cantidad is not null then
      if p ? 'cantidad' then raise exception 'DATOS_MAL: la cantidad de este trabajo es fija'; end if;
      if nullif(p->>'centro', '') is null or not exists (select 1 from nucleo.centros where id = (p->>'centro')::uuid and empresa_id = t.empresa_id) then raise exception 'FALTA_NAVE'; end if;
      update limpieza.trabajos set material_centro = (p->>'centro')::uuid where id = t.id;
    end if;
  end if;
  if (p ? 'cantidad' or p ? 'centro') and ta.cantidad is null then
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

create or replace function limpieza.consumos_dia(p_empresa uuid, p_fecha date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (nucleo.tiene_permiso('limpieza.trabajo.ver', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.repartir', p_empresa)) then raise exception 'NO_PERMISO'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
           'trabajo', t.id, 'titulo', t.titulo, 'hora', t.fin, 'articulo', ar.nombre, 'unidad', ar.unidad, 'cantidad', c.cantidad, 'nave', c.donde,
           'maquina', c.maquina, 'quien', c.quien, 'fija', ta.cantidad is not null, 'permite', limpieza._puedo(t))
           order by t.fin, t.titulo)
      from nucleo.consumos c
      join limpieza.trabajos t on c.origen = 'limpieza:trabajo:' || t.id
      join nucleo.articulos ar on ar.id = c.articulo_id
      left join limpieza.tareas ta on ta.id = t.tarea_id
     where c.empresa_id = p_empresa and t.empresa_id = p_empresa and c.fecha = p_fecha), '[]'::jsonb);
end $$;
revoke all on function limpieza.consumos_dia(uuid, date) from public, anon;
grant execute on function limpieza.consumos_dia(uuid, date) to authenticated;
