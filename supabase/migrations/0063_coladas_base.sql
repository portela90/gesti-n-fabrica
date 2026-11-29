-- COLADAS, TROZO 1: BASE (29/11, decidido por Cristian: lo más parecida posible a la vieja, pero sin nada de la planta en el código).
--  · coladas.aleaciones: las aleaciones (en la vieja, L-2630 «AlSi9» blanca y L-2521-B «AlSi12» azul, escritas en el programa), con su
--    color y las palabras con que se las llama (para el buscador).
--  · coladas.coladas: cada colada (los «lotes» de la vieja): nave (nucleo.centros), aleación, si está en el almacén externo, proveedor,
--    albarán, fecha de entrada y lo que tenía al empezar la app (fardos y kilos de inventario).
--  · coladas.apuntes: los apuntes de la vieja tal cual: E entrada, C consumo, A ajuste, G granalla de cobre, T traslado (externo ↔ nave).
--    El stock = el inventario de cada colada + sus apuntes (lo calcula la app con las mismas cuentas que la vieja, kilos por fardo incluidos).
--  · coladas.meses_cerrados: el «candado» de la vieja: en un mes cerrado no se apunta, cambia ni borra nada con fecha de ese mes.
--  · Ajustes de Coladas en nucleo.ajustes: «minimos» (fardos mínimos en nave de cada nave y aleación) y «granalla» (inicial y mínimo).
--  · Permisos: coladas.stock.ver, coladas.apunte.apuntar, coladas.apunte.corregir, coladas.colada.editar, coladas.ajuste.editar.
--    De momento solo los usa el administrador (decidido el 29/11); el encargado los tiene por sus comodines; los operarios ya no.

create schema if not exists coladas;
grant usage on schema coladas to authenticated, service_role;
comment on schema coladas is 'Módulo Coladas (Fábrica): aleaciones, coladas y sus apuntes (el stock es su suma), meses cerrados.';

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('coladas.stock.ver',        'coladas', 'Ver el stock de aluminio, las coladas y sus apuntes'),
  ('coladas.apunte.apuntar',   'coladas', 'Apuntar consumos, entradas, ajustes, granalla y traslados'),
  ('coladas.apunte.corregir',  'coladas', 'Corregir o borrar apuntes ya hechos'),
  ('coladas.colada.editar',    'coladas', 'Dar de alta y cambiar coladas y aleaciones'),
  ('coladas.ajuste.editar',    'coladas', 'Cambiar los ajustes de Coladas (mínimos, granalla…)')
on conflict (codigo) do nothing;
-- los operarios de la Fábrica no entran en Coladas (decidido el 29/11: de momento solo el administrador)
delete from nucleo.rol_permisos where permiso = 'coladas.*.apuntar'
   and rol_id in (select id from nucleo.roles where codigo = 'operario' and empresa_id is null);

-- ---------- aleaciones ----------
create table coladas.aleaciones (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  codigo      text not null check (length(trim(codigo)) between 1 and 40),
  nombre      text not null check (length(trim(nombre)) between 1 and 60),
  color       text not null default '#94a3b8' check (color ~ '^#[0-9a-fA-F]{6}$'),
  palabras    text[] not null default '{}' check (cardinality(palabras) <= 30),
  orden       int not null default 0,
  baja        timestamptz,
  origen      text,
  unique (empresa_id, codigo),
  unique (empresa_id, id)
);
comment on table coladas.aleaciones is 'Aleaciones de aluminio (código, nombre corto como AlSi9, color en pantalla y palabras con que se llaman).';

-- ---------- coladas ----------
create table coladas.coladas (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  nombre       text not null check (length(trim(nombre)) between 1 and 120),
  aleacion_id  uuid not null,
  centro_id    uuid not null,
  externo      boolean not null default false,
  proveedor_id uuid,
  albaran      text check (albaran is null or length(albaran) <= 120),
  entrada      date,
  fardos_ini   numeric not null default 0,
  kg_ini       numeric not null default 0,
  obs          text check (obs is null or length(obs) <= 2000),
  sin_albaran  boolean not null default false,
  extra        jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  origen       text unique,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  unique (empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id)
);
comment on table coladas.coladas is 'Coladas de aluminio (los «lotes» de la vieja). fardos_ini/kg_ini = lo que tenía al empezar la app; lo demás son apuntes.';
create index on coladas.coladas (empresa_id, centro_id, aleacion_id);

-- ---------- apuntes ----------
create table coladas.apuntes (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references nucleo.empresas(id),
  tipo          text not null check (tipo in ('E', 'C', 'A', 'G', 'T')),
  fecha         date not null,
  turno_id      uuid,
  colada_o      uuid,           -- de qué colada sale (consumo, ajuste, traslado)
  colada_d      uuid,           -- a qué colada entra (entrada, ajuste, traslado)
  fardos        numeric,
  kg            numeric,
  centro_id     uuid,           -- la nave (granalla, consumos históricos)
  aleacion_id   uuid,           -- la aleación (consumos históricos)
  nota          text check (nota is null or length(nota) <= 500),
  albaran       text check (albaran is null or length(albaran) <= 120),
  proveedor_id  uuid,
  foto          text check (foto is null or length(foto) <= 300),
  kg_bascula    numeric,
  historico     boolean not null default false,   -- «h» de la vieja: ya descontado en el inventario de arranque
  es_ajuste     boolean not null default false,   -- «aj» de la vieja (ajuste por recuento en la granalla)
  sin_albaran   boolean not null default false,   -- «sa» de la vieja: entrada sin albarán (se completa después)
  editado       date,
  orden         bigint not null default (extract(epoch from now()) * 1000)::bigint,   -- «ts» de la vieja: el orden dentro del relevo
  extra         jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  origen        text unique,
  creado        timestamptz not null default now(),
  creado_por    uuid default auth.uid(),
  unique (empresa_id, id),
  check (colada_o is not null or colada_d is not null or tipo = 'G' or historico),
  foreign key (empresa_id, colada_o) references coladas.coladas(empresa_id, id),
  foreign key (empresa_id, colada_d) references coladas.coladas(empresa_id, id),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id)
);
comment on table coladas.apuntes is 'Apuntes de Coladas: E entrada, C consumo, A ajuste, G granalla de cobre, T traslado. El stock es el inventario de la colada más sus apuntes.';
create index on coladas.apuntes (empresa_id, fecha);
create index on coladas.apuntes (colada_o);
create index on coladas.apuntes (colada_d);

-- ---------- meses cerrados (el candado) ----------
create table coladas.meses_cerrados (
  empresa_id  uuid not null references nucleo.empresas(id),
  mes         text not null check (mes ~ '^\d{4}-\d\d$'),
  cerrado     timestamptz not null default now(),
  cerrado_por text,
  primary key (empresa_id, mes)
);
comment on table coladas.meses_cerrados is 'Meses cerrados: no se apunta, cambia ni borra nada con fecha de esos meses (la corrección se apunta con fecha de hoy).';

create or replace function coladas._candado() returns trigger language plpgsql security definer set search_path = '' as $$
declare m text;
begin
  for m in select distinct to_char(f, 'YYYY-MM') from unnest(array[case when tg_op <> 'INSERT' then old.fecha end, case when tg_op <> 'DELETE' then new.fecha end]) f where f is not null loop
    if exists (select 1 from coladas.meses_cerrados c where c.empresa_id = coalesce(new.empresa_id, old.empresa_id) and c.mes = m) then
      raise exception 'MES_CERRADO: % está cerrado: no se puede apuntar, cambiar ni borrar nada con fecha de ese mes. Apunta la corrección con fecha de hoy.', m;
    end if;
  end loop;
  return coalesce(new, old);
end $$;
create trigger candado before insert or update or delete on coladas.apuntes for each row execute function coladas._candado();
revoke all on function coladas._candado() from public, anon, authenticated;

-- ---------- seguridad ----------
alter table coladas.aleaciones enable row level security;
alter table coladas.coladas enable row level security;
alter table coladas.apuntes enable row level security;
alter table coladas.meses_cerrados enable row level security;
grant select, insert, update, delete on coladas.aleaciones, coladas.coladas, coladas.apuntes to authenticated;
grant select on coladas.meses_cerrados to authenticated;
grant all on all tables in schema coladas to service_role;

create policy ver on coladas.aleaciones for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy editar on coladas.aleaciones for all to authenticated
  using (nucleo.tiene_permiso('coladas.colada.editar', empresa_id)) with check (nucleo.tiene_permiso('coladas.colada.editar', empresa_id));
create policy ver on coladas.coladas for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy alta on coladas.coladas for insert to authenticated
  with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id) or nucleo.tiene_permiso('coladas.colada.editar', empresa_id));
create policy cambiar on coladas.coladas for update to authenticated
  using (nucleo.tiene_permiso('coladas.apunte.corregir', empresa_id) or nucleo.tiene_permiso('coladas.colada.editar', empresa_id))
  with check (nucleo.tiene_permiso('coladas.apunte.corregir', empresa_id) or nucleo.tiene_permiso('coladas.colada.editar', empresa_id));
create policy borrar on coladas.coladas for delete to authenticated using (nucleo.tiene_permiso('coladas.colada.editar', empresa_id));
create policy ver on coladas.apuntes for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy apuntar on coladas.apuntes for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy corregir on coladas.apuntes for update to authenticated
  using (nucleo.tiene_permiso('coladas.apunte.corregir', empresa_id)) with check (nucleo.tiene_permiso('coladas.apunte.corregir', empresa_id));
create policy borrar on coladas.apuntes for delete to authenticated using (nucleo.tiene_permiso('coladas.apunte.corregir', empresa_id));
create policy ver on coladas.meses_cerrados for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));

select nucleo.activar_historial('coladas.aleaciones');
select nucleo.activar_historial('coladas.coladas');
select nucleo.activar_historial('coladas.apuntes');
select nucleo.activar_historial('coladas.meses_cerrados');

-- ---------- ajustes ----------
create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.ajuste.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
revoke all on function coladas.guardar_ajuste(uuid, text, jsonb) from public, anon;
grant execute on function coladas.guardar_ajuste(uuid, text, jsonb) to authenticated;
