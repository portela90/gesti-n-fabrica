-- Almacén, trozo 3c: RONDA DE CONSUMOS (decidido por Cristian el 29/11; como la de la app vieja: la vuelta de cada mañana paso a paso).
--  · Los pasos (contadores de una nave, pistones de una nave, sacos de granalla, aluminio, agua…) y su orden son el ajuste «ronda»
--    (nucleo.ajustes), no código: se cambian en Ajustes.
--  · almacen.ronda_marcas: «✓ Revisado», «Ninguno» o «Hecho» de un paso un día (lo demás se sabe por los datos: lecturas de hoy,
--    cambios de pistón o salidas apuntadas hoy). También dicen «desde la última vez que miraste» en los pasos de pistones.

create table almacen.ronda_marcas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null default current_date,
  paso        text not null check (length(paso) between 1 and 40),
  nada        boolean not null default false,
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);
create unique index ronda_marcas_origen on almacen.ronda_marcas (origen) where origen is not null;
create index ronda_marcas_dia on almacen.ronda_marcas (empresa_id, fecha);

-- ajuste «ronda»: los pasos y su orden (encargado y administrador)
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'ronda' and jsonb_typeof(coalesce(p_valor->'pasos', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'contenedores' and (jsonb_typeof(coalesce(p_valor->'largos', '[]')) <> 'array' or jsonb_typeof(coalesce(p_valor->'diametros', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_valor->'tipos', '[]')) <> 'array') then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

alter table almacen.ronda_marcas enable row level security;
grant select, insert, delete on almacen.ronda_marcas to authenticated;
grant all on almacen.ronda_marcas to service_role;
create policy ver on almacen.ronda_marcas for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.ronda_marcas for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy borrar on almacen.ronda_marcas for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
select nucleo.activar_historial('almacen.ronda_marcas');
