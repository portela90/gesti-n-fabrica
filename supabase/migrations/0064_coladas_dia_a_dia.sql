-- COLADAS, TROZO 2a: EL DÍA A DÍA (consumo, máquinas, falta por apuntar, previsión). Como la vieja, sin nada de la planta en el código:
--  · coladas.maquinas_eventos: cada cambio de una máquina (en marcha o parada, con qué aleación trabaja, si lleva granalla de cobre) o del
--    cargador de bebederos de una nave (roto o funciona), desde un día y un relevo, hasta el siguiente cambio. Las máquinas son las
--    inyectoras del núcleo (nucleo.activos con su nave). Sin cambios: en marcha, con la primera aleación y sin granalla.
--  · coladas.paros: «No hubo consumo» en un relevo de una nave (de aluminio o de granalla): deja de salir en «Falta por apuntar».
--  · Ajustes nuevos: «relevos_semana» (cuántos relevos se trabajan cada día de la semana; en la vieja, de lunes a jueves 3, viernes 2 y
--    el fin de semana 0, escrito en el programa), «calendario» (los días distintos: fiestas, cambios) y «cargador» (% de más o de menos
--    de lingote con el cargador roto o recién arreglado, mientras no haya datos).

create table coladas.maquinas_eventos (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  fecha        date not null,
  turno_id     uuid,
  clase        text not null default 'maquina' check (clase in ('maquina', 'cargador')),
  activo_id    uuid,           -- la máquina (clase máquina)
  centro_id    uuid,           -- la nave (clase cargador)
  en_marcha    boolean not null default true,   -- en el cargador: true = funciona
  aleacion_id  uuid,
  granalla     boolean not null default false,
  origen       text unique,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  check ((clase = 'maquina' and activo_id is not null) or (clase = 'cargador' and centro_id is not null)),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id),
  foreign key (empresa_id, activo_id) references nucleo.activos(empresa_id, id),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id)
);
comment on table coladas.maquinas_eventos is 'Cambios de las máquinas (en marcha, aleación, granalla) y del cargador de bebederos de cada nave, desde un día y relevo.';
create index on coladas.maquinas_eventos (empresa_id, fecha);

create table coladas.paros (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null,
  centro_id   uuid not null,
  turno_id    uuid not null,
  granalla    boolean not null default false,
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (empresa_id, fecha, centro_id, turno_id, granalla),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id)
);
comment on table coladas.paros is '«No hubo consumo» en un relevo de una nave (de aluminio, o de granalla de cobre): no sale en «Falta por apuntar».';

alter table coladas.maquinas_eventos enable row level security;
alter table coladas.paros enable row level security;
grant select, insert, delete on coladas.maquinas_eventos, coladas.paros to authenticated;
grant all on coladas.maquinas_eventos, coladas.paros to service_role;
create policy ver on coladas.maquinas_eventos for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy apuntar on coladas.maquinas_eventos for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy borrar on coladas.maquinas_eventos for delete to authenticated using (nucleo.tiene_permiso('coladas.apunte.corregir', empresa_id));
create policy ver on coladas.paros for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy apuntar on coladas.paros for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy borrar on coladas.paros for delete to authenticated using (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
select nucleo.activar_historial('coladas.maquinas_eventos');
select nucleo.activar_historial('coladas.paros');

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.ajuste.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'relevos_semana' then
    if jsonb_typeof(p_valor) <> 'array' or jsonb_array_length(p_valor) <> 7
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'number' or (x::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  elsif jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL';
  end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'calendario' and exists (select 1 from jsonb_each(p_valor) e(k, v) where k !~ '^\d{4}-\d\d-\d\d$' or jsonb_typeof(v) <> 'number' or (v::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
