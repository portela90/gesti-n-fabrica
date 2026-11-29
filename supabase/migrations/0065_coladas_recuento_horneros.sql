-- COLADAS, TROZO 2b: RECUENTO DIARIO, HORNEROS Y PARTE DEL DÍA. Como la vieja (03c-recuento-diario.js, 03d-horneros.js, 01 vParte), sin
-- nada de la planta en el código:
--  · coladas.recuentos: cada recuento diario de una nave (lo que se contó de cada colada). Es una foto: solo se añade. El último de cada
--    nave dice desde qué relevo se piden las hojas la vez siguiente; «Stock de un día» enseña lo contado ese día.
--  · coladas.horneros: quién puede estar en el horno. Son fichas de trabajador de la Fábrica (nucleo.personas), no una lista aparte:
--    decidido por Cristian el 29/11. Con «baja» sale de las listas sin borrar lo que ya hizo.
--  · coladas.horneros_semana / horneros_dia: quién está en cada relevo de cada nave, en sus dos puestos (el que carga el horno y el de la
--    cuchara de reparto). Se pone una semana y las siguientes salen solas girando los relevos (el ajuste «rotacion»: en la vieja, escrito
--    en el programa, mañana → noche → tarde → mañana). Los cambios de un día (bajas, sustituciones) mandan sobre la semana.
--  · Ajustes nuevos: «rotacion» ({relevo: relevo de la semana siguiente}) y «envio_parte» (a quién se manda el parte: móvil y correo).
--  · Los «fardos pendientes de etiqueta» y los relevos de un ajuste del recuento van en apuntes.extra (pe, rel, mot), como en la vieja.

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('coladas.hornero.editar', 'coladas', 'Poner quién está en cada relevo del horno y dar de alta horneros')
on conflict (codigo) do nothing;

-- ---------- recuentos ----------
create table coladas.recuentos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  centro_id   uuid not null,
  fecha       date not null,            -- el relevo en que se hizo (de 0 a 6 h todavía es la noche del día anterior)
  turno_id    uuid,
  hora        text,
  contado     jsonb not null default '{}',   -- {colada_id: fardos contados}
  origen      text unique,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  check (jsonb_typeof(contado) = 'object'),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id)
);
comment on table coladas.recuentos is 'Recuento diario de una nave: los fardos que se contaron de cada colada. Foto: solo se añade.';
create index on coladas.recuentos (empresa_id, centro_id, creado);

-- ---------- horneros ----------
create table coladas.horneros (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  persona_id  uuid not null,
  baja        timestamptz,
  origen      text unique,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (empresa_id, persona_id),
  foreign key (empresa_id, persona_id) references nucleo.personas(empresa_id, id)
);
comment on table coladas.horneros is 'Las fichas de trabajador que salen en las listas de horneros. Con baja, ya no salen (lo que hicieron sigue).';

create table coladas.horneros_semana (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  lunes       date not null check (extract(isodow from lunes) = 1),
  centro_id   uuid not null,
  turno_id    uuid not null,
  puesto      text not null default 'carga' check (puesto in ('carga', 'cuchara')),
  personas    uuid[] not null default '{}',
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (empresa_id, lunes, centro_id, turno_id, puesto),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id)
);
comment on table coladas.horneros_semana is 'Quién está en cada relevo y puesto (carga del horno o cuchara de reparto) una semana. Las siguientes salen girando los relevos.';

create table coladas.horneros_dia (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null,
  centro_id   uuid not null,
  turno_id    uuid not null,
  puesto      text not null default 'carga' check (puesto in ('carga', 'cuchara')),
  personas    uuid[] not null default '{}',
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (empresa_id, fecha, centro_id, turno_id, puesto),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id)
);
comment on table coladas.horneros_dia is 'Cambio de un día (baja o sustitución) en un relevo y puesto: manda sobre la semana.';

alter table coladas.recuentos enable row level security;
alter table coladas.horneros enable row level security;
alter table coladas.horneros_semana enable row level security;
alter table coladas.horneros_dia enable row level security;
grant select, insert on coladas.recuentos to authenticated;
grant select, insert, update on coladas.horneros to authenticated;
grant select, insert, update, delete on coladas.horneros_semana, coladas.horneros_dia to authenticated;
grant all on coladas.recuentos, coladas.horneros, coladas.horneros_semana, coladas.horneros_dia to service_role;
create policy ver on coladas.recuentos for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy apuntar on coladas.recuentos for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy ver on coladas.horneros for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.horneros for insert to authenticated with check (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy cambiar on coladas.horneros for update to authenticated
  using (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id)) with check (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy ver on coladas.horneros_semana for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.horneros_semana for insert to authenticated with check (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy cambiar on coladas.horneros_semana for update to authenticated
  using (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id)) with check (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy borrar on coladas.horneros_semana for delete to authenticated using (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy ver on coladas.horneros_dia for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.horneros_dia for insert to authenticated with check (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy cambiar on coladas.horneros_dia for update to authenticated
  using (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id)) with check (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
create policy borrar on coladas.horneros_dia for delete to authenticated using (nucleo.tiene_permiso('coladas.hornero.editar', empresa_id));
select nucleo.activar_historial('coladas.recuentos');
select nucleo.activar_historial('coladas.horneros');
select nucleo.activar_historial('coladas.horneros_semana');
select nucleo.activar_historial('coladas.horneros_dia');

-- Los horneros con su nombre: quien ve Coladas ve el nombre de los horneros aunque no pueda ver las fichas de personal
-- (con sus datos personales); solo el nombre.
create or replace function coladas.horneros_lista(p_empresa uuid)
returns table (id uuid, persona_id uuid, nombre text, baja timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.stock.ver', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  return query select h.id, h.persona_id, p.nombre, h.baja from coladas.horneros h join nucleo.personas p on p.id = h.persona_id
    where h.empresa_id = p_empresa order by p.nombre;
end $$;

-- Las fichas de la Fábrica que todavía no son horneros (para elegir una al dar de alta un hornero).
create or replace function coladas.fichas_sin_hornero(p_empresa uuid)
returns table (persona_id uuid, nombre text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.hornero.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  return query select p.id, p.nombre from nucleo.personas p
    where p.empresa_id = p_empresa and p.baja is null and not exists (select 1 from coladas.horneros h where h.persona_id = p.id)
    order by p.nombre;
end $$;

-- Hornero nuevo: de una ficha que ya hay (p_persona) o, con solo el nombre, se le hace su ficha de trabajador de la Fábrica.
create or replace function coladas.nuevo_hornero(p_empresa uuid, p_nombre text default null, p_persona uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := p_persona;
begin
  if not nucleo.tiene_permiso('coladas.hornero.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if v is null then
    if coalesce(trim(p_nombre), '') = '' then raise exception 'FALTA_NOMBRE'; end if;
    select p.id into v from nucleo.personas p where p.empresa_id = p_empresa and p.baja is null and lower(p.nombre) = lower(trim(p_nombre)) limit 1;
    if v is null then
      insert into nucleo.personas (empresa_id, nombre, categoria) values (p_empresa, trim(p_nombre), 'Hornero') returning id into v;
    end if;
  elsif not exists (select 1 from nucleo.personas p where p.id = v and p.empresa_id = p_empresa) then raise exception 'NO_EXISTE';
  end if;
  insert into coladas.horneros (empresa_id, persona_id) values (p_empresa, v)
  on conflict (empresa_id, persona_id) do update set baja = null;
  return v;
end $$;

-- Cambiar el nombre de un hornero (es el de su ficha: se cambia en todas partes).
create or replace function coladas.renombrar_hornero(p_empresa uuid, p_persona uuid, p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.hornero.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'FALTA_NOMBRE'; end if;
  if not exists (select 1 from coladas.horneros h where h.empresa_id = p_empresa and h.persona_id = p_persona) then raise exception 'NO_EXISTE'; end if;
  update nucleo.personas set nombre = trim(p_nombre) where id = p_persona and empresa_id = p_empresa;
end $$;

grant execute on function coladas.horneros_lista(uuid), coladas.fichas_sin_hornero(uuid), coladas.nuevo_hornero(uuid, text, uuid),
  coladas.renombrar_hornero(uuid, uuid, text) to authenticated;

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'relevos_semana' then
    if jsonb_typeof(p_valor) <> 'array' or jsonb_array_length(p_valor) <> 7
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'number' or (x::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  elsif jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL';
  end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'calendario' and exists (select 1 from jsonb_each(p_valor) e(k, v) where k !~ '^\d{4}-\d\d-\d\d$' or jsonb_typeof(v) <> 'number' or (v::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'rotacion' and exists (select 1 from jsonb_each(p_valor) e(k, v) where jsonb_typeof(v) <> 'string'
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = e.k)
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = v #>> '{}')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'envio_parte' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('tel', 'email'))
       or coalesce(p_valor->>'tel', '') !~ '^\d{0,15}$' or length(coalesce(p_valor->>'email', '')) > 300) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
