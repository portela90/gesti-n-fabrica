-- Almacén, trozo 2d: CONTENEDORES de la cámara de inyección (decidido por Cristian el 29/11; como la app vieja: apartado propio).
--  · almacen.contenedores: cada contenedor con su código grabado (tipo + número: D5-04), dónde está (estantería, taller, baja o
--    puesto en una máquina), pegatina, lo que lleva grabado y notas. Una máquina lleva como mucho uno puesto.
--  · almacen.contenedor_cambios: el historial de cambios en las máquinas (qué se puso, qué se quitó y adónde fue).
--  · almacen.cambiar_contenedor: el cambio en una máquina de una vez (poner, quitar el que había, historial).
-- Los largos (letra, mm, color y máquinas), los Ø y los tipos que existen son el ajuste «contenedores» (nucleo.ajustes), no código.

create table almacen.contenedores (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  codigo         text not null check (length(codigo) between 1 and 20),
  tipo           text not null check (length(tipo) between 1 and 10),
  numero         text not null check (length(numero) between 1 and 6),
  estado         text not null default 'estanteria' check (estado in ('estanteria', 'taller', 'baja')),
  maquina_id     uuid references nucleo.activos(id),
  maquina_desde  date,
  pegatina       text check (pegatina is null or length(pegatina) <= 30),
  grabado        text check (grabado is null or length(grabado) <= 120),
  notas          text check (notas is null or length(notas) <= 500),
  alta           date not null default current_date,
  origen         text,
  creado         timestamptz not null default now(),
  creado_por     uuid default auth.uid(),
  unique (empresa_id, codigo),
  check (maquina_id is null or estado = 'estanteria')
);
create unique index contenedores_maquina on almacen.contenedores (maquina_id) where maquina_id is not null;
create unique index contenedores_origen on almacen.contenedores (origen) where origen is not null;
comment on table almacen.contenedores is 'Contenedores de la cámara de inyección. maquina_id = puesto en esa máquina (entonces estado = estanteria, que no cuenta).';

create table almacen.contenedor_cambios (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  fecha          date not null default current_date,
  maquina_id     uuid not null references nucleo.activos(id),
  puesto_id      uuid references almacen.contenedores(id) on delete cascade,
  quitado_id     uuid references almacen.contenedores(id) on delete cascade,
  destino        text check (destino is null or destino in ('estanteria', 'taller', 'baja')),
  persona_id     uuid references nucleo.personas(id),
  quien_texto    text check (quien_texto is null or length(quien_texto) <= 80),
  origen         text,
  creado         timestamptz not null default now(),
  creado_por     uuid default auth.uid(),
  check (puesto_id is not null or quitado_id is not null)
);
create unique index contenedor_cambios_origen on almacen.contenedor_cambios (origen) where origen is not null;
create index contenedor_cambios_maquina on almacen.contenedor_cambios (empresa_id, maquina_id, fecha);

-- todo de la misma unidad de trabajo
create or replace function almacen._contenedor_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.maquina_id is not null and not exists (select 1 from nucleo.activos a where a.id = new.maquina_id and a.empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  if tg_table_name = 'contenedor_cambios' then
    if exists (select 1 from almacen.contenedores c where c.id in (new.puesto_id, new.quitado_id) and c.empresa_id <> new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  end if;
  return new;
end $$;
create trigger unidad before insert or update on almacen.contenedores for each row execute function almacen._contenedor_de_su_unidad();
create trigger unidad before insert or update on almacen.contenedor_cambios for each row execute function almacen._contenedor_de_su_unidad();

/** Cambio de contenedor en una máquina. p = {empresa, fecha, maquina, poner (id o null = solo quitar), destino del quitado, persona, quien_texto}.
    El que se pone se quita de la máquina donde estuviera; el que había en esta va a la estantería, al taller o de baja. */
create or replace function almacen.cambiar_contenedor(p jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare v_emp uuid := (p->>'empresa')::uuid; v_maq uuid := (p->>'maquina')::uuid; v_f date := coalesce((p->>'fecha')::date, current_date);
        v_pon uuid := nullif(p->>'poner', '')::uuid; v_antes uuid; v_dest text := coalesce(nullif(p->>'destino', ''), 'estanteria'); v_otra uuid;
begin
  select id into v_antes from almacen.contenedores where empresa_id = v_emp and maquina_id = v_maq;
  if v_pon is null and v_antes is null then raise exception 'DATOS_MAL'; end if;
  if v_pon is not null and v_pon = v_antes then return; end if;
  if v_antes is not null then
    update almacen.contenedores set maquina_id = null, maquina_desde = null, estado = v_dest where id = v_antes;
  end if;
  if v_pon is not null then
    select maquina_id into v_otra from almacen.contenedores where id = v_pon and empresa_id = v_emp;
    if v_otra is not null then
      update almacen.contenedores set maquina_id = null, maquina_desde = null where id = v_pon;
      insert into almacen.contenedor_cambios (empresa_id, fecha, maquina_id, quitado_id, destino, persona_id, quien_texto, creado_por)
      values (v_emp, v_f, v_otra, v_pon, null, nullif(p->>'persona', '')::uuid, nullif(p->>'quien_texto', ''), auth.uid());
    end if;
    update almacen.contenedores set maquina_id = v_maq, maquina_desde = v_f, estado = 'estanteria' where id = v_pon and empresa_id = v_emp;
    if not found then raise exception 'DATOS_MAL'; end if;
  end if;
  insert into almacen.contenedor_cambios (empresa_id, fecha, maquina_id, puesto_id, quitado_id, destino, persona_id, quien_texto, creado_por)
  values (v_emp, v_f, v_maq, v_pon, v_antes, case when v_antes is not null then v_dest end, nullif(p->>'persona', '')::uuid, nullif(p->>'quien_texto', ''), auth.uid());
end $$;

-- ajuste «contenedores»: largos, Ø y tipos (encargado y administrador)
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'contenedores' and (jsonb_typeof(coalesce(p_valor->'largos', '[]')) <> 'array' or jsonb_typeof(coalesce(p_valor->'diametros', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_valor->'tipos', '[]')) <> 'array') then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- ---------- seguridad: ver = ver el stock; dar de alta y cambiar = quien apunta; borrar = quien corrige ----------
alter table almacen.contenedores enable row level security;
alter table almacen.contenedor_cambios enable row level security;
grant select, insert, update, delete on almacen.contenedores, almacen.contenedor_cambios to authenticated;
grant all on almacen.contenedores, almacen.contenedor_cambios to service_role;

create policy ver on almacen.contenedores for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.contenedores for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.contenedores for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.contenedores for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

create policy ver on almacen.contenedor_cambios for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.contenedor_cambios for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy borrar on almacen.contenedor_cambios for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

select nucleo.activar_historial('almacen.contenedores');
select nucleo.activar_historial('almacen.contenedor_cambios');
