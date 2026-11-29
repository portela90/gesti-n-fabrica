-- LIMPIEZA: INYECTORAS Y HORNOS, LA LISTA Y LA FICHA DE CADA MÁQUINA (decidido por Cristian el 29/11 con fotos de la vieja; sin QR).
--  · Lista: buscar, por tipo, «Toca vaciar»; en cada una «Limpiado hace N días» / «Nunca limpiado» y, en los hornos, el vaciado.
--  · Ficha: en los hornos, modelo y capacidad, lo último de cada cosa, qué se descuenta en cada cambio (€ para quien los ve) y el gasto del
--    horno (este mes, este año, todo); el historial; «+ Abrir OT» (un trabajo pendiente en esa máquina, para uno mismo o, quien reparte,
--    para otro; si es un cambio de piezas, al terminarlo se descuentan) y «Registrar en el horno».
--  · Los € los pone el Almacén en el núcleo (nucleo.precios_consumo): cada módulo solo depende del núcleo. Los ve el administrador de
--    Limpieza y el responsable de un equipo (Encargado hornos), como en la vieja.

-- ===================================== núcleo: precios para el gasto =====================================
create table nucleo.precios_consumo (
  articulo_id uuid primary key references nucleo.articulos(id) on delete cascade,
  precio      numeric not null check (precio >= 0),
  actualizado timestamptz not null default now()
);
comment on table nucleo.precios_consumo is 'Precio de los artículos que gastan otras unidades (para su gasto). Lo mantiene el Almacén; nadie lo lee por la API.';
alter table nucleo.precios_consumo enable row level security;
revoke all on nucleo.precios_consumo from anon, authenticated;
grant all on nucleo.precios_consumo to service_role;

-- ===================================== almacén: mantiene esos precios =====================================
create or replace function almacen._precio_al_nucleo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.precio is null then
    delete from nucleo.precios_consumo where articulo_id = coalesce(new.articulo_id, old.articulo_id);
  else
    insert into nucleo.precios_consumo (articulo_id, precio) values (new.articulo_id, new.precio)
    on conflict (articulo_id) do update set precio = excluded.precio, actualizado = now() where nucleo.precios_consumo.precio <> excluded.precio;
  end if;
  return null;
end $$;
create trigger al_nucleo after insert or update of precio or delete on almacen.precios for each row execute function almacen._precio_al_nucleo();
insert into nucleo.precios_consumo (articulo_id, precio) select articulo_id, precio from almacen.precios where precio is not null on conflict do nothing;
revoke execute on function almacen._precio_al_nucleo() from public, anon, authenticated;

-- ===================================== limpieza =====================================
alter table limpieza.hornos add column vaciar_dias int check (vaciar_dias is null or vaciar_dias between 1 and 3650),
                            add column vaciado_ref date,                      -- último vaciado conocido de antes de la app
                            add column vaciado_excepcion text check (vaciado_excepcion is null or length(vaciado_excepcion) <= 200),
                            add column modelo text check (modelo is null or length(modelo) <= 120),
                            add column capacidad_kg numeric check (capacidad_kg is null or capacidad_kg > 0);
comment on column limpieza.hornos.vaciar_dias is 'Cada cuántos días se vacía (vacío = no se vigila). vaciado_excepcion = no se vigila por ese motivo.';

create or replace function limpieza._puede_ver_maquinas(p_empresa uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.ver', p_empresa)
      or nucleo.tiene_permiso('limpieza.plan.ver', p_empresa) or nucleo.tiene_permiso('limpieza.plan.editar', p_empresa);
$$;
-- los € de los hornos: el administrador de Limpieza y el responsable de un equipo
create or replace function limpieza._ve_precios(p_empresa uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select nucleo.tiene_permiso('limpieza.plan.editar', p_empresa)
      or exists (select 1 from limpieza.responsables r where r.empresa_id = p_empresa and r.persona_id = limpieza.mi_persona());
$$;
create or replace function limpieza._es_limpieza(t limpieza.trabajos) returns boolean language sql immutable set search_path = '' as $$
  select t.accion is null or t.accion ilike '%limpieza%';
$$;

-- la lista: cada máquina con su tipo, su nave y lo último
create or replace function limpieza.maquinas_estado(p_empresa uuid) returns table (
  activo_id uuid, codigo text, nombre text, tipo text, nave text, horno_id uuid, vaciar_dias int, vaciado_excepcion text,
  ult_limpieza timestamptz, ult_limpieza_quien text, ult_vaciado date, ult_otra timestamptz, ult_otra_que text, ult_otra_quien text, abiertos int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not limpieza._puede_ver_maquinas(p_empresa) then raise exception 'NO_PERMISO'; end if;
  return query
  select a.id, a.codigo, a.nombre, ta.nombre, c.nombre, h.id, h.vaciar_dias, h.vaciado_excepcion,
         l.fin, (select p.nombre from nucleo.personas p where p.id = l.hecho_por),
         greatest(h.vaciado_ref, (select max((t.fin at time zone 'Europe/Madrid')::date) from limpieza.trabajos t
                                   where t.activo_id = a.id and t.estado = 'hecho' and t.accion ilike '%vaciado%')),
         o.fin, coalesce(o.accion, o.titulo), (select p.nombre from nucleo.personas p where p.id = o.hecho_por),
         (select count(*)::int from limpieza.trabajos t where t.activo_id = a.id and t.estado <> 'hecho')
    from nucleo.activos a left join nucleo.tipos_activo ta on ta.id = a.tipo_id left join nucleo.centros c on c.id = a.centro_id
    left join limpieza.hornos h on h.activo_id = a.id
    left join lateral (select t.fin, t.hecho_por from limpieza.trabajos t where t.activo_id = a.id and t.estado = 'hecho' and limpieza._es_limpieza(t)
                        order by t.fin desc limit 1) l on true
    left join lateral (select t.fin, t.hecho_por, t.accion, t.titulo from limpieza.trabajos t where t.activo_id = a.id and t.estado = 'hecho' and not limpieza._es_limpieza(t)
                        order by t.fin desc limit 1) o on true
   where a.empresa_id = p_empresa and a.baja is null;
end $$;

-- la ficha de una máquina: el historial (80 últimos) y, si es un horno, sus datos, sus piezas y el € de cada cambio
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
               'nota', t.nota, 'minutos', t.minutos,
               'quien', (select p.nombre from nucleo.personas p where p.id = coalesce(t.hecho_por, t.asignados[1])),
               'piezas', (select jsonb_agg(jsonb_build_object('nombre', ar.nombre, 'cantidad', (e->>'cantidad')::numeric, 'grupo', e->>'grupo'))
                            from jsonb_array_elements(coalesce(t.piezas, '[]')) e join nucleo.articulos ar on ar.id = (e->>'articulo_id')::uuid),
               'eur', case when vp and t.piezas is not null then (select sum((e->>'cantidad')::numeric * pc.precio) from jsonb_array_elements(t.piezas) e
                                                                  join nucleo.precios_consumo pc on pc.articulo_id = (e->>'articulo_id')::uuid) end) x
        from limpieza.trabajos t where t.activo_id = a.id order by t.estado = 'hecho', t.fin desc nulls last limit 80) s), '[]'::jsonb));
end $$;

-- «+ Abrir OT»: un trabajo pendiente en esa máquina. Para otro, quien reparte o su responsable. Si lleva piezas, se descuentan al terminarlo.
create or replace function limpieza.abrir_en_maquina(p_empresa uuid, p_activo uuid, p_hecho text, p_motivo text, p_piezas jsonb, p_para uuid, p_nota text,
  p_fecha date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare yo uuid := limpieza.mi_persona(); para uuid := coalesce(p_para, limpieza.mi_persona()); h limpieza.hornos; pz jsonb := '[]'; x jsonb; v_art uuid; v_cant numeric; nuevo uuid;
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) and not nucleo.tiene_permiso('limpieza.trabajo.repartir', p_empresa) then raise exception 'NO_PERMISO'; end if;
  if para is null then raise exception 'FALTA_QUIEN: elige para quién'; end if;
  if para is distinct from yo and not nucleo.tiene_permiso('limpieza.trabajo.repartir', p_empresa)
     and not exists (select 1 from limpieza.responsables r where r.persona_id = yo and para = any(r.operarios)) then raise exception 'NO_PERMISO: solo para ti'; end if;
  if not exists (select 1 from nucleo.personas where id = para and empresa_id = p_empresa and baja is null) then raise exception 'PERSONA_MAL'; end if;
  if not exists (select 1 from nucleo.activos where id = p_activo and empresa_id = p_empresa) then raise exception 'MAQUINA_MAL'; end if;
  if coalesce(trim(p_hecho), '') = '' then raise exception 'FALTA_QUE: di qué hay que hacer'; end if;
  select * into h from limpieza.hornos where activo_id = p_activo;
  for x in select * from jsonb_array_elements(coalesce(p_piezas, '[]')) loop
    v_art := (x->>'articulo_id')::uuid; v_cant := (x->>'cantidad')::numeric;
    if h.id is null or not exists (select 1 from limpieza.horno_piezas where horno_id = h.id and articulo_id = v_art) then raise exception 'PIEZA_MAL: esa pieza no es de este horno'; end if;
    if v_cant is null or v_cant <= 0 or v_cant > 50 then raise exception 'CANTIDAD_MAL'; end if;
    pz := pz || jsonb_build_array(jsonb_build_object('articulo_id', v_art, 'cantidad', v_cant, 'grupo', left(x->>'grupo', 60)));
  end loop;
  if jsonb_array_length(pz) > 0 and coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_MOTIVO: di por qué se cambia'; end if;
  insert into limpieza.trabajos (empresa_id, fecha, clase, titulo, activo_id, estado, asignados, nota, accion, motivo, piezas, creado_por)
  values (p_empresa, coalesce(p_fecha, current_date), 'suelto', left(trim(p_hecho) || ' · ' || (select codigo from nucleo.activos where id = p_activo), 120), p_activo,
          'pendiente', array[para], nullif(trim(coalesce(p_nota, '')), ''), case when h.id is not null then left(trim(p_hecho), 200) end,
          nullif(trim(coalesce(p_motivo, '')), ''), case when jsonb_array_length(pz) > 0 then pz end, auth.uid())
  returning id into nuevo;
  return nuevo;
end $$;

revoke all on function limpieza._puede_ver_maquinas(uuid), limpieza._ve_precios(uuid), limpieza.maquinas_estado(uuid), limpieza.maquina_ficha(uuid),
  limpieza.abrir_en_maquina(uuid, uuid, text, text, jsonb, uuid, text, date) from public, anon;
grant execute on function limpieza.maquinas_estado(uuid), limpieza.maquina_ficha(uuid), limpieza.abrir_en_maquina(uuid, uuid, text, text, jsonb, uuid, text, date) to authenticated;
grant execute on function limpieza._es_limpieza(limpieza.trabajos) to authenticated;
