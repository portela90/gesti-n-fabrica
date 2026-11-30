-- COLADAS, TROZO 6a: INCIDENCIAS DEL MATERIAL, CERTIFICADO DE CALIDAD Y PRODUCCIÓN PARA EL ALMACÉN. Como la vieja (06g, 11d), sin nada de la
-- planta en el código:
--  · coladas.incidencias: un problema con una colada o un camión (sucio, mojado, aleación equivocada…), con foto, para reclamarlo al
--    proveedor: abierta → reclamada → cerrada (y reabrir). Los tipos son el ajuste «tipos_incidencia» (en la vieja, escritos en el programa).
--  · poner_certificado: las fotos del certificado de calidad de una colada (en coladas.extra.cert, como la vieja).
--  · nucleo.produccion: los kilos de aluminio gastados por semana y mes, por nave y por máquina (y los días en marcha), para que el
--    Almacén mida el gasto «por tonelada» sin leer las tablas de Coladas. Los escribe Coladas (publicar_produccion).
--  · Las fotos de la vieja de los certificados también se ven (foto_vieja_visible).

create table coladas.incidencias (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  fecha        date not null default current_date,
  colada_id    uuid references coladas.coladas(id) on delete set null,
  colada       text,                 -- el nombre, por si se borra la colada
  centro_id    uuid,
  aleacion_id  uuid,
  proveedor_id uuid,
  tipo         text not null check (length(tipo) between 1 and 120),
  estado       text not null default 'abierta' check (estado in ('abierta', 'reclamada', 'cerrada')),
  fardos       numeric check (fardos is null or fardos > 0),
  kg           numeric check (kg is null or kg > 0),
  nota         text check (nota is null or length(nota) <= 500),
  foto         text,
  por          text,
  f_reclamada  date,
  f_cerrada    date,
  origen       text unique,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id)
);
comment on table coladas.incidencias is 'Incidencias con el material (una colada o un camión), con foto, para reclamar al proveedor: abierta, reclamada o cerrada.';
create index on coladas.incidencias (empresa_id, fecha);
alter table coladas.incidencias enable row level security;
grant select, insert, update on coladas.incidencias to authenticated;
grant all on coladas.incidencias to service_role;
create policy ver on coladas.incidencias for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.incidencias for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy cambiar on coladas.incidencias for update to authenticated
  using (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id)) with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
select nucleo.activar_historial('coladas.incidencias');

-- ---------- certificado de calidad ----------
create or replace function coladas.poner_certificado(p_empresa uuid, p_colada uuid, p_fotos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if jsonb_typeof(p_fotos) <> 'array' or exists (select 1 from jsonb_array_elements(p_fotos) x where jsonb_typeof(x) <> 'string') then raise exception 'DATOS_MAL'; end if;
  update coladas.coladas set extra = case when jsonb_array_length(p_fotos) = 0 then extra - 'cert' else extra || jsonb_build_object('cert', p_fotos) end
   where id = p_colada and empresa_id = p_empresa;
  if not found then raise exception 'NO_EXISTE'; end if;
end $$;
grant execute on function coladas.poner_certificado(uuid, uuid, jsonb) to authenticated;

-- las fotos de la vieja (almacén «albaranes»): las de los apuntes, las de los certificados y las de las incidencias
create or replace function coladas.foto_vieja_visible(p_nombre text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from coladas.apuntes a where a.foto = p_nombre and nucleo.tiene_permiso('coladas.stock.ver', a.empresa_id))
      or exists (select 1 from coladas.coladas c where c.extra->'cert' ? p_nombre and nucleo.tiene_permiso('coladas.stock.ver', c.empresa_id))
      or exists (select 1 from coladas.incidencias i where i.foto = p_nombre and nucleo.tiene_permiso('coladas.stock.ver', i.empresa_id));
$$;

-- ---------- producción para el Almacén (en el núcleo) ----------
create table nucleo.produccion (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  periodo     text not null check (periodo ~ '^(sem:\d{4}-\d\d-\d\d|mes:\d{4}-\d\d)$'),   -- la semana (su lunes) o el mes
  centro_id   uuid,                  -- la nave
  activo_id   uuid,                  -- la máquina (vacía = el total de la nave)
  kg          numeric not null default 0,
  dias        numeric not null default 0,   -- días en marcha (de la máquina)
  actualizado timestamptz not null default now(),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, activo_id) references nucleo.activos(empresa_id, id)
);
comment on table nucleo.produccion is 'Kilos de aluminio gastados por semana y mes, por nave y máquina (y días en marcha). Lo escribe Coladas; lo usa el Almacén para el gasto por tonelada.';
create index on nucleo.produccion (empresa_id, periodo);
alter table nucleo.produccion enable row level security;
grant select on nucleo.produccion to authenticated;
grant all on nucleo.produccion to service_role;
create policy ver on nucleo.produccion for select to authenticated using (empresa_id in (select nucleo.mis_empresas()));

-- Coladas manda el resumen entero (lo calcula la app con el reparto de cada relevo entre las máquinas en marcha) y se sustituye.
-- p: [{periodo, centro, activo, kg, dias}]
create or replace function coladas.publicar_produccion(p_empresa uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'array' then raise exception 'DATOS_MAL'; end if;
  delete from nucleo.produccion where empresa_id = p_empresa;
  insert into nucleo.produccion (empresa_id, periodo, centro_id, activo_id, kg, dias)
  select p_empresa, x->>'periodo', nullif(x->>'centro', '')::uuid, nullif(x->>'activo', '')::uuid, coalesce((x->>'kg')::numeric, 0), coalesce((x->>'dias')::numeric, 0)
    from jsonb_array_elements(p) x;
end $$;
grant execute on function coladas.publicar_produccion(uuid, jsonb) to authenticated;

-- ---------- ajuste «tipos_incidencia» (una lista de textos) ----------
create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   when p_clave in ('fab', 'cierres') then 'coladas.mes.cerrar'
                                   when p_clave in ('plan_consumo', 'nave_proveedor', 'color_proveedor', 'descargas') then 'coladas.plan.editar'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte', 'fab', 'cierres', 'aprobaciones', 'proveedores',
                     'plan_consumo', 'nave_proveedor', 'color_proveedor', 'descargas', 'tipos_incidencia') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave in ('relevos_semana', 'proveedores', 'tipos_incidencia') then
    if jsonb_typeof(p_valor) <> 'array' then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'relevos_semana' and (jsonb_array_length(p_valor) <> 7
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'number' or (x::text)::int not between 0 and 3)) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'proveedores' and exists (select 1 from jsonb_array_elements_text(p_valor) x
       where not exists (select 1 from nucleo.proveedores p where p.empresa_id = p_empresa and p.id::text = x)) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'tipos_incidencia' and exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') not between 1 and 120) then raise exception 'DATOS_MAL'; end if;
  elsif jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL';
  end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'calendario' and exists (select 1 from jsonb_each(p_valor) e(k, v) where k !~ '^\d{4}-\d\d-\d\d$' or jsonb_typeof(v) <> 'number' or (v::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'rotacion' and exists (select 1 from jsonb_each(p_valor) e(k, v) where jsonb_typeof(v) <> 'string'
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = e.k)
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = v #>> '{}')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'envio_parte' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('tel', 'email'))
       or coalesce(p_valor->>'tel', '') !~ '^\d{0,15}$' or length(coalesce(p_valor->>'email', '')) > 300) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'fab' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'object'
          or exists (select 1 from jsonb_each(l.v) c(k, v) where c.k not in ('ini', 'ent', 'con', 'fin') or jsonb_typeof(c.v) <> 'number'))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'cierres' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object') then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'aprobaciones' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('desde', 'ajuste_kg'))
       or (p_valor ? 'desde' and coalesce(p_valor->>'desde', '') !~ '^\d{4}-\d\d-\d\d$')
       or (p_valor ? 'ajuste_kg' and (jsonb_typeof(p_valor->'ajuste_kg') <> 'number' or (p_valor->>'ajuste_kg')::numeric < 0))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'plan_consumo' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'number' or (l.v #>> '{}')::numeric < 0)) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'nave_proveedor' and exists (select 1 from jsonb_each_text(p_valor) e(k, v)
       where not exists (select 1 from nucleo.proveedores p where p.empresa_id = p_empresa and p.id::text = e.k)
          or not exists (select 1 from nucleo.centros c where c.empresa_id = p_empresa and c.id::text = e.v)) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'color_proveedor' and exists (select 1 from jsonb_each_text(p_valor) e(k, v) where v !~ '^#[0-9a-fA-F]{6}$') then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'descargas' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('max', 'sin'))
       or (p_valor ? 'max' and (jsonb_typeof(p_valor->'max') <> 'object' or exists (select 1 from jsonb_each(p_valor->'max') e(k, v) where jsonb_typeof(v) <> 'number' or (v #>> '{}')::int not between 0 and 20)))
       or (p_valor ? 'sin' and (jsonb_typeof(p_valor->'sin') <> 'array' or exists (select 1 from jsonb_array_elements(p_valor->'sin') x where jsonb_typeof(x) <> 'number' or (x #>> '{}')::int not between 0 and 6)))) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- ---------- el registro de cambios también enseña las incidencias (como la vieja) ----------
create or replace function coladas.registro(p_empresa uuid, p_mes text default null, p_limite int default 500)
returns table (id bigint, en timestamptz, tabla text, accion text, antes jsonb, despues jsonb, quien text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.historial.ver', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  return query
  select h.id, h.en, case when h.modulo = 'nucleo' then 'ajustes' else h.tabla end, h.accion, h.antes, h.despues,
         case when h.usuario_id is null then null else coalesce((select u.nombre from nucleo.usuarios u where u.id = h.usuario_id), 'un usuario') end
    from nucleo.historial h
   where h.empresa_id = p_empresa
     and ((h.modulo = 'coladas' and h.tabla in ('apuntes', 'coladas', 'meses_cerrados', 'aleaciones', 'aprobaciones', 'incidencias'))
          or (h.modulo = 'nucleo' and h.tabla = 'ajustes' and coalesce(h.despues, h.antes)->>'modulo' = 'coladas'))
     and (p_mes is null or (h.tabla = 'apuntes' and (left(h.antes->>'fecha', 7) = p_mes or left(h.despues->>'fecha', 7) = p_mes)))
   order by h.en desc, h.id desc
   limit least(greatest(coalesce(p_limite, 500), 1), 2000);
end $$;
