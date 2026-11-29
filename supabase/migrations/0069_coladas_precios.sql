-- COLADAS, TROZO 5a: PRECIOS DEL ALUMINIO Y Nº DE PEDIDO. Como la vieja (07 vPrecios, precioDe, precioMedio, pedidoDe), sin nada de la planta
-- en el código:
--  · coladas.precios: el precio (€ por tonelada; en pantalla €/kg) de cada mes, proveedor y aleación. Sin proveedor = el «general» de esa
--    aleación (en la vieja, «Otros», solo para AlSi12). Un mes sin precio usa el del último mes anterior que lo tenga.
--  · coladas.pedidos: el nº de pedido de cada proveedor cada mes.
--  · Ajuste nuevo «proveedores»: cuáles de los proveedores de la Fábrica son de aluminio (en la vieja, la lista cfg.proveedores).
--  · Permisos nuevos: coladas.precio.ver (precios, valoración en euros) y coladas.precio.editar.

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('coladas.precio.ver', 'coladas', 'Ver los precios del aluminio y la valoración en euros'),
  ('coladas.precio.editar', 'coladas', 'Poner los precios del aluminio y los números de pedido')
on conflict (codigo) do nothing;
insert into nucleo.rol_permisos (rol_id, permiso)
select r.id, p from nucleo.roles r, unnest(array['coladas.precio.ver', 'coladas.precio.editar']) p where r.codigo = 'encargado' and r.empresa_id is null
on conflict do nothing;

create table coladas.precios (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  mes          text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  proveedor_id uuid,
  aleacion_id  uuid not null,
  eur_t        numeric not null check (eur_t > 0),
  origen       text unique,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id)
);
create unique index precios_uno on coladas.precios (empresa_id, mes, coalesce(proveedor_id, '00000000-0000-0000-0000-000000000000'::uuid), aleacion_id);
comment on table coladas.precios is 'Precio del aluminio (€/t) de cada mes, proveedor (o general, sin proveedor) y aleación.';

create table coladas.pedidos (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  mes          text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  proveedor_id uuid not null,
  numero       text not null check (length(numero) between 1 and 60),
  origen       text unique,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  unique (empresa_id, mes, proveedor_id),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id)
);
comment on table coladas.pedidos is 'Nº de pedido de aluminio de cada proveedor cada mes.';

alter table coladas.precios enable row level security;
alter table coladas.pedidos enable row level security;
grant select on coladas.precios, coladas.pedidos to authenticated;
grant all on coladas.precios, coladas.pedidos to service_role;
create policy ver on coladas.precios for select to authenticated using (nucleo.tiene_permiso('coladas.precio.ver', empresa_id));
create policy ver on coladas.pedidos for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
select nucleo.activar_historial('coladas.precios');
select nucleo.activar_historial('coladas.pedidos');

-- poner (o quitar, con p_eur_t vacío) el precio de un mes, proveedor (vacío = general) y aleación
create or replace function coladas.poner_precio(p_empresa uuid, p_mes text, p_proveedor uuid, p_aleacion uuid, p_eur_t numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.precio.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_eur_t is not null and not (p_eur_t > 0 and p_eur_t < 100000) then raise exception 'DATOS_MAL'; end if;
  delete from coladas.precios where empresa_id = p_empresa and mes = p_mes and proveedor_id is not distinct from p_proveedor and aleacion_id = p_aleacion;
  if p_eur_t is not null then
    insert into coladas.precios (empresa_id, mes, proveedor_id, aleacion_id, eur_t) values (p_empresa, p_mes, p_proveedor, p_aleacion, round(p_eur_t, 2));
  end if;
end $$;
create or replace function coladas.poner_pedido(p_empresa uuid, p_mes text, p_proveedor uuid, p_numero text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.precio.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  delete from coladas.pedidos where empresa_id = p_empresa and mes = p_mes and proveedor_id = p_proveedor;
  if coalesce(trim(p_numero), '') <> '' then
    insert into coladas.pedidos (empresa_id, mes, proveedor_id, numero) values (p_empresa, p_mes, p_proveedor, trim(p_numero));
  end if;
end $$;
grant execute on function coladas.poner_precio(uuid, text, uuid, uuid, numeric), coladas.poner_pedido(uuid, text, uuid, text) to authenticated;

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   when p_clave in ('fab', 'cierres') then 'coladas.mes.cerrar'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte', 'fab', 'cierres', 'aprobaciones', 'proveedores') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave in ('relevos_semana', 'proveedores') then
    if jsonb_typeof(p_valor) <> 'array' then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'relevos_semana' and (jsonb_array_length(p_valor) <> 7
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'number' or (x::text)::int not between 0 and 3)) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'proveedores' and exists (select 1 from jsonb_array_elements_text(p_valor) x
       where not exists (select 1 from nucleo.proveedores p where p.empresa_id = p_empresa and p.id::text = x)) then raise exception 'DATOS_MAL'; end if;
  elsif jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL';
  end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'calendario' and exists (select 1 from jsonb_each(p_valor) e(k, v) where k !~ '^\d{4}-\d\d-\d\d$' or jsonb_typeof(v) <> 'number' or (v::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'rotacion' and exists (select 1 from jsonb_each(p_valor) e(k, v) where jsonb_typeof(v) <> 'string'
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = e.k)
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = v #>> '{}')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'envio_parte' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('tel', 'email'))
       or coalesce(p_valor->>'tel', '') !~ '^\d{0,15}$' or length(coalesce(p_valor->>'email', '')) > 300) then raise exception 'DATOS_MAL'; end if;
  -- fab: {mes: {línea: {ini|ent|con|fin: número}}}
  if p_clave = 'fab' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'object'
          or exists (select 1 from jsonb_each(l.v) c(k, v) where c.k not in ('ini', 'ent', 'con', 'fin') or jsonb_typeof(c.v) <> 'number'))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'cierres' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object') then raise exception 'DATOS_MAL'; end if;
  -- aprobaciones: {desde: fecha, ajuste_kg: número}
  if p_clave = 'aprobaciones' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('desde', 'ajuste_kg'))
       or (p_valor ? 'desde' and coalesce(p_valor->>'desde', '') !~ '^\d{4}-\d\d-\d\d$')
       or (p_valor ? 'ajuste_kg' and (jsonb_typeof(p_valor->'ajuste_kg') <> 'number' or (p_valor->>'ajuste_kg')::numeric < 0))) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
