-- COLADAS, TROZO 5b: PLAN DEL MES. Como la vieja (07 vPlan, 07b calendario de camiones, 08 pedido propuesto y planificador, 03 llegaCamion,
-- marcarPlan, yaMetido, bpEnParte), sin nada de la planta en el código:
--  · coladas.plan_camiones: los camiones contratados de cada mes, por proveedor y aleación.
--  · coladas.plan_entradas: los camiones (o las traídas del almacén externo, «B») colocados en el calendario: día, nave y aleación (o «por
--    decidir»), fardos, proveedor; y cuando llega, con qué entrada (rec_*). Un camión recibido no se quita ni se mueve.
--  · marcar_plan: el camión llega (lo marca quien apunta las entradas, no hace falta poder cambiar el plan).
--  · Ajustes nuevos: «plan_consumo» (el consumo previsto forzado de cada mes y línea), «nave_proveedor» (el proveedor que solo descarga en
--    una nave; en la vieja, GRUPAL ART escrito en el programa), «color_proveedor» (en la vieja, escritos en el programa) y «descargas»
--    (cuántas cargas de cada aleación al día y qué días de la semana no se descarga; en la vieja, 2 de AlSi9, 1 de AlSi12 y el viernes no).
--  · Permiso nuevo coladas.plan.editar (de partida, administrador y encargado).

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('coladas.plan.editar', 'coladas', 'Hacer el plan del mes: camiones contratados, calendario de camiones y consumo previsto')
on conflict (codigo) do nothing;
insert into nucleo.rol_permisos (rol_id, permiso)
select id, 'coladas.plan.editar' from nucleo.roles where codigo = 'encargado' and empresa_id is null
on conflict do nothing;

create table coladas.plan_camiones (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  mes          text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  proveedor_id uuid not null,
  aleacion_id  uuid not null,
  camiones     int not null check (camiones >= 0),
  orden        int not null default 0,
  origen       text unique,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id)
);
comment on table coladas.plan_camiones is 'Camiones de aluminio contratados cada mes, por proveedor y aleación.';

create table coladas.plan_entradas (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references nucleo.empresas(id),
  fecha         date not null,
  centro_id     uuid,          -- con la aleación, la línea; las dos vacías = «por decidir»
  aleacion_id   uuid,
  fardos        int not null check (fardos > 0),
  tipo          text not null default 'C' check (tipo in ('C', 'B')),   -- C = camión del proveedor; B = traída del almacén externo
  proveedor_id  uuid,
  extra         boolean not null default false,   -- camión extra (no contratado)
  auto          boolean not null default false,   -- lo colocó el planificador
  rec_fecha     date,          -- recibido (o traído): cuándo
  rec_colada    uuid references coladas.coladas(id) on delete set null,
  rec_centro    uuid,
  rec_aleacion  uuid,
  rec_parte     boolean not null default false,
  origen        text unique,
  creado        timestamptz not null default now(),
  creado_por    uuid default auth.uid(),
  check ((centro_id is null) = (aleacion_id is null)),
  check (tipo = 'C' or centro_id is not null),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, aleacion_id) references coladas.aleaciones(empresa_id, id),
  foreign key (empresa_id, proveedor_id) references nucleo.proveedores(empresa_id, id)
);
create index on coladas.plan_entradas (empresa_id, fecha);
comment on table coladas.plan_entradas is 'Camiones (C) y traídas del externo (B) colocados en el calendario; rec_* = cuando llegan y con qué entrada.';

-- un camión recibido no se cambia (solo se le quita la marca de recibido con marcar_plan); sí se puede quitar del calendario
create or replace function coladas._plan_recibido() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.rec_fecha is not null and current_setting('coladas.plan_libre', true) is distinct from 'si' then raise exception 'CAMION_RECIBIDO'; end if;
  return new;
end $$;
create trigger recibido before update on coladas.plan_entradas for each row execute function coladas._plan_recibido();

alter table coladas.plan_camiones enable row level security;
alter table coladas.plan_entradas enable row level security;
grant select, insert, update, delete on coladas.plan_camiones, coladas.plan_entradas to authenticated;
grant all on coladas.plan_camiones, coladas.plan_entradas to service_role;
create policy ver on coladas.plan_camiones for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.plan_camiones for insert to authenticated with check (nucleo.tiene_permiso('coladas.plan.editar', empresa_id));
create policy cambiar on coladas.plan_camiones for update to authenticated
  using (nucleo.tiene_permiso('coladas.plan.editar', empresa_id)) with check (nucleo.tiene_permiso('coladas.plan.editar', empresa_id));
create policy borrar on coladas.plan_camiones for delete to authenticated using (nucleo.tiene_permiso('coladas.plan.editar', empresa_id));
create policy ver on coladas.plan_entradas for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.plan_entradas for insert to authenticated with check (nucleo.tiene_permiso('coladas.plan.editar', empresa_id) and rec_fecha is null);
create policy cambiar on coladas.plan_entradas for update to authenticated
  using (nucleo.tiene_permiso('coladas.plan.editar', empresa_id)) with check (nucleo.tiene_permiso('coladas.plan.editar', empresa_id) and rec_fecha is null);
create policy borrar on coladas.plan_entradas for delete to authenticated using (nucleo.tiene_permiso('coladas.plan.editar', empresa_id));
select nucleo.activar_historial('coladas.plan_camiones');
select nucleo.activar_historial('coladas.plan_entradas');

-- El camión ha llegado (o la traída del externo): con qué entrada (colada), cuándo y dónde entró; o, con p_rec vacío, vuelve a pendiente.
-- Si esa entrada estaba unida a otro camión, ese vuelve a pendiente («Ya está metido»). Con p_parte, solo una parte: el camión queda
-- recibido con los fardos que llegaron y el resto sigue en el calendario.
create or replace function coladas.marcar_plan(p_empresa uuid, p_entrada uuid, p_rec jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e coladas.plan_entradas; v_col uuid := nullif(p_rec->>'colada', '')::uuid; v_fa int := nullif(p_rec->>'fardos', '')::int;
begin
  if not (nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) or nucleo.tiene_permiso('coladas.plan.editar', p_empresa)) then
    raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  select * into e from coladas.plan_entradas where id = p_entrada and empresa_id = p_empresa;
  if e.id is null then raise exception 'NO_EXISTE'; end if;
  perform set_config('coladas.plan_libre', 'si', true);
  if p_rec is null or p_rec = 'null'::jsonb then
    update coladas.plan_entradas set rec_fecha = null, rec_colada = null, rec_centro = null, rec_aleacion = null, rec_parte = false where id = e.id;
    perform set_config('coladas.plan_libre', 'no', true);
    return;
  end if;
  if e.rec_fecha is not null then raise exception 'YA_RECIBIDO'; end if;
  if v_col is not null then
    if not exists (select 1 from coladas.coladas where id = v_col and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
    update coladas.plan_entradas set rec_fecha = null, rec_colada = null, rec_centro = null, rec_aleacion = null, rec_parte = false
     where empresa_id = p_empresa and rec_colada = v_col and id <> e.id;
  end if;
  if v_fa is not null and v_fa > 0 and v_fa < e.fardos then
    insert into coladas.plan_entradas (empresa_id, fecha, centro_id, aleacion_id, fardos, tipo, proveedor_id, extra, auto)
    values (p_empresa, e.fecha, e.centro_id, e.aleacion_id, e.fardos - v_fa, e.tipo, e.proveedor_id, e.extra, e.auto);
  end if;
  update coladas.plan_entradas set rec_fecha = coalesce(nullif(p_rec->>'fecha', '')::date, current_date), rec_colada = v_col,
         rec_centro = nullif(p_rec->>'centro', '')::uuid, rec_aleacion = nullif(p_rec->>'aleacion', '')::uuid,
         rec_parte = coalesce((p_rec->>'parte')::boolean, false), fardos = case when v_fa > 0 then v_fa else fardos end
   where id = e.id;
  perform set_config('coladas.plan_libre', 'no', true);
end $$;
grant execute on function coladas.marcar_plan(uuid, uuid, jsonb) to authenticated;

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   when p_clave in ('fab', 'cierres') then 'coladas.mes.cerrar'
                                   when p_clave in ('plan_consumo', 'nave_proveedor', 'color_proveedor', 'descargas') then 'coladas.plan.editar'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte', 'fab', 'cierres', 'aprobaciones', 'proveedores',
                     'plan_consumo', 'nave_proveedor', 'color_proveedor', 'descargas') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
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
  if p_clave = 'fab' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'object'
          or exists (select 1 from jsonb_each(l.v) c(k, v) where c.k not in ('ini', 'ent', 'con', 'fin') or jsonb_typeof(c.v) <> 'number'))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'cierres' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object') then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'aprobaciones' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('desde', 'ajuste_kg'))
       or (p_valor ? 'desde' and coalesce(p_valor->>'desde', '') !~ '^\d{4}-\d\d-\d\d$')
       or (p_valor ? 'ajuste_kg' and (jsonb_typeof(p_valor->'ajuste_kg') <> 'number' or (p_valor->>'ajuste_kg')::numeric < 0))) then raise exception 'DATOS_MAL'; end if;
  -- plan_consumo: {mes: {nave|aleación: fardos al día}}
  if p_clave = 'plan_consumo' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'number' or (l.v #>> '{}')::numeric < 0)) then raise exception 'DATOS_MAL'; end if;
  -- nave_proveedor: {proveedor: nave}
  if p_clave = 'nave_proveedor' and exists (select 1 from jsonb_each_text(p_valor) e(k, v)
       where not exists (select 1 from nucleo.proveedores p where p.empresa_id = p_empresa and p.id::text = e.k)
          or not exists (select 1 from nucleo.centros c where c.empresa_id = p_empresa and c.id::text = e.v)) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'color_proveedor' and exists (select 1 from jsonb_each_text(p_valor) e(k, v) where v !~ '^#[0-9a-fA-F]{6}$') then raise exception 'DATOS_MAL'; end if;
  -- descargas: {max: {aleación: cargas al día}, sin: [días de la semana sin descarga, 0 = domingo]}
  if p_clave = 'descargas' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('max', 'sin'))
       or (p_valor ? 'max' and (jsonb_typeof(p_valor->'max') <> 'object' or exists (select 1 from jsonb_each(p_valor->'max') e(k, v) where jsonb_typeof(v) <> 'number' or (v #>> '{}')::int not between 0 and 20)))
       or (p_valor ? 'sin' and (jsonb_typeof(p_valor->'sin') <> 'array' or exists (select 1 from jsonb_array_elements(p_valor->'sin') x where jsonb_typeof(x) <> 'number' or (x #>> '{}')::int not between 0 and 6)))) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
