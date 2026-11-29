-- Almacén: LEER EL ALBARÁN DE CONSUMIBLES CON UNA FOTO (decidido por Cristian el 29/11; como la app vieja, solo lo gratuito).
--  · La foto la lee la función «almacen-albaran» (IA gratuita de Cloudflare); si falla, el propio móvil (Tesseract). Siempre se revisa.
--  · almacen.albaran_textos: lo que se aprende al revisar: el texto de una línea de albarán (normalizado) → su artículo.
--    Lo enseña quien apunta; si alguien lo corrige, se cambia (queda en el historial); quitarlo, quien edita el catálogo.
--  · Cómo lee cada proveedor sus albaranes (pista para la IA y reglas del lector) ya está en su contacto (albaran_pista, albaran_lee).
--  · almacen.puede_leer_albaran: lo usa la función para saber que quien llama puede apuntar en esa unidad de trabajo.

create table almacen.albaran_textos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  texto       text not null check (length(texto) between 1 and 200 and texto = lower(texto)),
  articulo_id uuid not null,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  foreign key (empresa_id, articulo_id) references nucleo.articulos(empresa_id, id),
  unique (empresa_id, texto)
);
comment on table almacen.albaran_textos is 'Lo aprendido al leer albaranes con foto: el texto de una línea (en minúsculas, sin acentos ni signos) y su artículo.';

create or replace function almacen.puede_leer_albaran(p_empresa uuid) returns boolean language sql stable security invoker set search_path = '' as $$
  select nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) and nucleo.tiene_permiso('almacen.stock.ver', p_empresa);
$$;
revoke all on function almacen.puede_leer_albaran(uuid) from public, anon;
grant execute on function almacen.puede_leer_albaran(uuid) to authenticated;

alter table almacen.albaran_textos enable row level security;
grant select, insert, update, delete on almacen.albaran_textos to authenticated;
grant all on almacen.albaran_textos to service_role;
create policy ver on almacen.albaran_textos for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy ensenar on almacen.albaran_textos for insert to authenticated
  with check (almacen.puede_leer_albaran(empresa_id) and creado_por = auth.uid());
create policy cambiar on almacen.albaran_textos for update to authenticated
  using (almacen.puede_leer_albaran(empresa_id)) with check (almacen.puede_leer_albaran(empresa_id));
create policy quitar on almacen.albaran_textos for delete to authenticated using (nucleo.tiene_permiso('almacen.catalogo.editar', empresa_id));
select nucleo.activar_historial('almacen.albaran_textos');
