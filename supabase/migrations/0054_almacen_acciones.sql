-- Almacén: INVESTIGAR Y APUNTAR ACCIÓN (decidido por Cristian el 29/11; como las «conclusiones» de la app vieja).
--  · El panel «Investigar» no guarda nada: reparte lo apuntado (cambios de pistón, salidas y ejes al taller) y lo compara con lo normal.
--  · almacen.acciones: lo que se concluye de una investigación: la causa y, si hay, la acción, quién se encarga y cuándo comprobar si
--    ha funcionado. Guarda qué se investigó (filtro) y el gasto al día de entonces (antes) para comparar después.
--    estado: abierta (acción en marcha), cerrada (solo causa, sin acción), funciono, no. Lo apunta y lo cierra quien apunta; lo borra quien corrige.
--  · En la vieja no había ninguna apuntada: no hay nada que copiar.

create table almacen.acciones (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null default current_date,
  titulo      text not null check (length(titulo) between 1 and 200),
  filtro      jsonb not null default '{}' check (jsonb_typeof(filtro) = 'object'),
  causa       text not null check (length(trim(causa)) between 1 and 500),
  accion      text check (accion is null or length(accion) <= 500),
  responsable text check (responsable is null or length(responsable) <= 120),
  revisar     date,
  antes       jsonb not null default '{}' check (jsonb_typeof(antes) = 'object'),
  estado      text not null check (estado in ('abierta', 'cerrada', 'funciono', 'no')),
  resultado   jsonb,
  averia_id   uuid references almacen.averias(id) on delete set null,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  check ((estado = 'abierta') = (accion is not null and revisar is not null) or estado in ('funciono', 'no'))
);
create index acciones_empresa on almacen.acciones (empresa_id, estado);
comment on table almacen.acciones is 'Causa y acción apuntadas al investigar un gasto, con la fecha para comprobar si ha funcionado.';

alter table almacen.acciones enable row level security;
grant select, insert, update, delete on almacen.acciones to authenticated;
grant all on almacen.acciones to service_role;
create policy ver on almacen.acciones for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.acciones for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and creado_por = auth.uid()
              and (averia_id is null or exists (select 1 from almacen.averias a where a.id = averia_id and a.empresa_id = acciones.empresa_id)));
create policy cerrar on almacen.acciones for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.acciones for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));
select nucleo.activar_historial('almacen.acciones');
