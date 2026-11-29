-- Almacén, trozo 4a: AVERÍAS (decidido por Cristian el 29/11; como la «orden de avería» de la app vieja, parecida a la de SAP PM).
--  · almacen.averias: una máquina, qué se ha roto, la causa, si se podía evitar, turno o responsable, nota, abierta o cerrada.
--    El número (Nº 1, 2…) lo pone la base de datos.
--  · almacen.averia_enlaces: lo que se ha cambiado por ella (un cambio de pistón, una salida de material, una reparación de eje o un eje
--    en cuarentena). Cada cosa, como mucho en una avería. Si se borra el apunte, se quita de la avería.
--  · almacen.averia_revisados: cambios (de horno, los que manda Limpieza) que ya se han mirado y no son de una avería.
--  · Las causas (y si suelen ser evitables), los motivos que preguntan «¿es por una avería?» y cómo se reconocen los de Limpieza
--    son el ajuste «averias» (nucleo.ajustes), no código.

create table almacen.averias (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  numero       int not null,
  maquina_id   uuid not null references nucleo.activos(id),
  fecha        date not null default current_date,
  que          text not null check (length(que) between 1 and 200),
  causa        text check (causa is null or length(causa) <= 200),
  evitable     boolean,
  responsable  text check (responsable is null or length(responsable) <= 120),
  nota         text check (nota is null or length(nota) <= 1000),
  estado       text not null default 'abierta' check (estado in ('abierta', 'cerrada')),
  cerrada      date,
  origen       text,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  unique (empresa_id, numero),
  check (estado = 'abierta' and cerrada is null or estado = 'cerrada' and cerrada is not null)
);
create unique index averias_origen on almacen.averias (origen) where origen is not null;
create index averias_maquina on almacen.averias (empresa_id, maquina_id, fecha);

create table almacen.averia_enlaces (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  averia_id      uuid not null references almacen.averias(id) on delete cascade,
  piston_id      uuid unique references almacen.pistones(id) on delete cascade,
  movimiento_id  uuid unique references almacen.movimientos(id) on delete cascade,
  reparacion_id  uuid unique references almacen.eje_reparaciones(id) on delete cascade,
  cuarentena_id  uuid unique references almacen.eje_cuarentena(id) on delete cascade,
  origen         text,
  creado         timestamptz not null default now(),
  creado_por     uuid default auth.uid(),
  check (num_nonnulls(piston_id, movimiento_id, reparacion_id, cuarentena_id) = 1)
);
create unique index averia_enlaces_origen on almacen.averia_enlaces (origen) where origen is not null;
create index averia_enlaces_de on almacen.averia_enlaces (averia_id);

create table almacen.averia_revisados (
  movimiento_id  uuid primary key references almacen.movimientos(id) on delete cascade,
  empresa_id     uuid not null references nucleo.empresas(id),
  origen         text,
  creado         timestamptz not null default now(),
  creado_por     uuid default auth.uid()
);

-- el número de la avería, el siguiente de su unidad de trabajo; y todo de la misma unidad
create or replace function almacen._averia_numero() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from nucleo.activos where id = new.maquina_id and empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  if tg_op = 'INSERT' and (new.numero is null or new.origen is null) then
    perform pg_advisory_xact_lock(hashtext('averias:' || new.empresa_id::text));
    new.numero := coalesce((select max(numero) from almacen.averias where empresa_id = new.empresa_id), 0) + 1;
  end if;
  return new;
end $$;
create trigger numero before insert or update on almacen.averias for each row execute function almacen._averia_numero();
alter table almacen.averias alter column numero set default 0;

create or replace function almacen._enlace_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from almacen.averias where id = new.averia_id and empresa_id = new.empresa_id)
     or (new.piston_id is not null and not exists (select 1 from almacen.pistones where id = new.piston_id and empresa_id = new.empresa_id))
     or (new.movimiento_id is not null and not exists (select 1 from almacen.movimientos where id = new.movimiento_id and empresa_id = new.empresa_id))
     or (new.reparacion_id is not null and not exists (select 1 from almacen.eje_reparaciones where id = new.reparacion_id and empresa_id = new.empresa_id))
     or (new.cuarentena_id is not null and not exists (select 1 from almacen.eje_cuarentena where id = new.cuarentena_id and empresa_id = new.empresa_id)) then
    raise exception 'DATOS_MAL';
  end if;
  return new;
end $$;
create trigger unidad before insert or update on almacen.averia_enlaces for each row execute function almacen._enlace_de_su_unidad();

-- ajuste «averias»: causas, motivos que preguntan y los de Limpieza (encargado y administrador)
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'ronda' and jsonb_typeof(coalesce(p_valor->'pasos', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'contenedores' and (jsonb_typeof(coalesce(p_valor->'largos', '[]')) <> 'array' or jsonb_typeof(coalesce(p_valor->'diametros', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_valor->'tipos', '[]')) <> 'array') then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- ---------- seguridad: ver = ver el stock; abrir y cambiar = quien apunta; borrar = quien corrige ----------
alter table almacen.averias enable row level security;
alter table almacen.averia_enlaces enable row level security;
alter table almacen.averia_revisados enable row level security;
grant select, insert, update, delete on almacen.averias, almacen.averia_enlaces, almacen.averia_revisados to authenticated;
grant all on almacen.averias, almacen.averia_enlaces, almacen.averia_revisados to service_role;

create policy ver on almacen.averias for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.averias for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.averias for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.averias for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

create policy ver on almacen.averia_enlaces for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.averia_enlaces for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy quitar on almacen.averia_enlaces for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));

create policy ver on almacen.averia_revisados for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.averia_revisados for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy quitar on almacen.averia_revisados for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));

select nucleo.activar_historial('almacen.averias');
select nucleo.activar_historial('almacen.averia_enlaces');
select nucleo.activar_historial('almacen.averia_revisados');
