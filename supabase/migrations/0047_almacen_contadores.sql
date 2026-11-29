-- Almacén, trozo 3a: CONTADORES DE ACEITE Y GLICOL (decidido por Cristian el 29/11; como la app vieja, por partes: 3a aceite y glicol,
-- 3b agua, 3c ronda de consumos).
--  · almacen.contadores: cada contador (Engrase 220 de la Nave 1…), con su nave, su «grupo» (los contadores de las dos naves que tiran de
--    los mismos GRG comparten grupo), el artículo que se gasta, densidad (kg/l), litros del GRG, si se lee los laborables o todos los días y
--    «contar desde» (empezar de nuevo: las lecturas hasta ese día no cuentan). Son filas: se cambian sin programar.
--  · almacen.lecturas: lo que marca cada contador cada día (el consumo es la diferencia con la anterior).
--  · almacen.grg_niveles: al cambiar el GRG de arriba de un grupo, cuánto tiene el de abajo (arriba = null); o solo apuntar el nivel de los dos.
--  · almacen.depositos: el depósito de glicol (u otro): recargas de cisterna (kg, densidad, litros, nivel antes y después, albarán) y niveles.

create table almacen.contadores (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  codigo      text not null check (length(codigo) between 1 and 40),
  nombre      text not null check (length(nombre) between 1 and 80),
  centro_id   uuid references nucleo.centros(id),
  grupo       text check (grupo is null or length(grupo) <= 40),
  articulo_id uuid references nucleo.articulos(id),
  unidad      text not null default 'l' check (length(unidad) between 1 and 10),
  densidad    numeric check (densidad is null or densidad between 0.3 and 3),
  capacidad   numeric check (capacidad is null or capacidad between 1 and 50000),
  dias        text not null default 'laborables' check (dias in ('laborables', 'todos')),
  contar_desde date,
  orden       int not null default 0,
  baja        timestamptz,
  origen      text,
  creado      timestamptz not null default now(),
  unique (empresa_id, codigo)
);
create unique index contadores_origen on almacen.contadores (origen) where origen is not null;
comment on table almacen.contadores is 'Contadores (aceite, glicol, agua…). grupo = los que comparten GRG. contar_desde = las lecturas hasta ese día no cuentan (empezar de nuevo).';

create table almacen.lecturas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  contador_id uuid not null references almacen.contadores(id) on delete cascade,
  fecha       date not null default current_date,
  valor       numeric not null check (valor >= 0),
  persona_id  uuid references nucleo.personas(id),
  quien_texto text check (quien_texto is null or length(quien_texto) <= 80),
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (contador_id, fecha)
);
create unique index lecturas_origen on almacen.lecturas (origen) where origen is not null;
create index lecturas_empresa on almacen.lecturas (empresa_id, fecha);

create table almacen.grg_niveles (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  grupo       text not null check (length(grupo) between 1 and 40),
  fecha       date not null default current_date,
  abajo       numeric not null check (abajo >= 0),
  arriba      numeric check (arriba is null or arriba >= 0),
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (empresa_id, grupo, fecha)
);
create unique index grg_niveles_origen on almacen.grg_niveles (origen) where origen is not null;
comment on table almacen.grg_niveles is 'GRG de un grupo: arriba = null → ese día se cambió el de arriba y abajo es lo que tenía el de abajo; con arriba → solo se apunta el nivel.';

create table almacen.depositos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  grupo       text not null check (length(grupo) between 1 and 40),
  fecha       date not null default current_date,
  tipo        text not null check (tipo in ('recarga', 'nivel')),
  kg          numeric check (kg is null or kg > 0),
  densidad    numeric check (densidad is null or densidad between 0.3 and 3),
  litros      numeric check (litros is null or litros >= 0),
  antes       numeric check (antes is null or antes >= 0),
  despues     numeric check (despues is null or despues >= 0),
  nivel       numeric check (nivel is null or nivel >= 0),
  albaran     text check (albaran is null or length(albaran) <= 80),
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  check (tipo = 'nivel' and nivel is not null or tipo = 'recarga' and litros is not null)
);
create unique index depositos_origen on almacen.depositos (origen) where origen is not null;

-- todo de la misma unidad de trabajo
create or replace function almacen._contador_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'contadores' then
    if new.centro_id is not null and not exists (select 1 from nucleo.centros where id = new.centro_id and empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
    if new.articulo_id is not null and not exists (select 1 from nucleo.articulos where id = new.articulo_id and empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  elsif tg_table_name = 'lecturas' then
    if not exists (select 1 from almacen.contadores where id = new.contador_id and empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  end if;
  return new;
end $$;
create trigger unidad before insert or update on almacen.contadores for each row execute function almacen._contador_de_su_unidad();
create trigger unidad before insert or update on almacen.lecturas for each row execute function almacen._contador_de_su_unidad();

-- ajuste «aceites»: grupos de productos, nave de los GRG, plazo por defecto y depósito (encargado y administrador)
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'contenedores' and (jsonb_typeof(coalesce(p_valor->'largos', '[]')) <> 'array' or jsonb_typeof(coalesce(p_valor->'diametros', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_valor->'tipos', '[]')) <> 'array') then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- ---------- seguridad: ver = ver el stock; lecturas, GRG y depósito = quien apunta; los contadores (filas) = encargado ----------
alter table almacen.contadores enable row level security;
alter table almacen.lecturas enable row level security;
alter table almacen.grg_niveles enable row level security;
alter table almacen.depositos enable row level security;
grant select, insert, update, delete on almacen.contadores, almacen.lecturas, almacen.grg_niveles, almacen.depositos to authenticated;
grant all on almacen.contadores, almacen.lecturas, almacen.grg_niveles, almacen.depositos to service_role;

create policy ver on almacen.contadores for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy cambiar on almacen.contadores for all to authenticated
  using (nucleo.tiene_permiso('almacen.dotacion.editar', empresa_id)) with check (nucleo.tiene_permiso('almacen.dotacion.editar', empresa_id) and origen is null);

create policy ver on almacen.lecturas for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.lecturas for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.lecturas for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.lecturas for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));

create policy ver on almacen.grg_niveles for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.grg_niveles for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.grg_niveles for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.grg_niveles for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));

create policy ver on almacen.depositos for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.depositos for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy borrar on almacen.depositos for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));

select nucleo.activar_historial('almacen.contadores');
select nucleo.activar_historial('almacen.lecturas');
select nucleo.activar_historial('almacen.grg_niveles');
select nucleo.activar_historial('almacen.depositos');
