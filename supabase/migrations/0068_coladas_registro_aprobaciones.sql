-- COLADAS, TROZO 4b: REGISTRO DE CAMBIOS, APROBACIONES Y MOTIVO DE LOS AJUSTES. Como la vieja (06e-registro-cambios.js, 06i-aprobaciones.js,
-- 06b motivoAjuste), sin nada de la planta en el código:
--  · coladas.registro: quién cambió qué y cuándo (del historial del núcleo: apuntes, coladas, meses cerrados, aleaciones, aprobaciones y
--    los ajustes de Coladas), con el nombre de quien lo hizo. Permiso nuevo coladas.historial.ver.
--  · coladas.aprobaciones: el visto bueno de los ajustes de stock grandes (ajuste «aprobaciones»: desde un día, de más de X kg). Como en el
--    Almacén: aprobar o rechazar quien tiene coladas.aprobacion.dar; «ya está corregido», quien apunta. Solo se añade: el último de cada
--    apunte es su estado. El ajuste cuenta desde el principio.
--  · poner_motivo: decir por qué no cuadraba un ajuste ya apuntado (repaso de la semana).

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('coladas.historial.ver', 'coladas', 'Ver el registro de cambios de Coladas'),
  ('coladas.aprobacion.dar', 'coladas', 'Dar el visto bueno (o rechazar) los ajustes de stock grandes de Coladas')
on conflict (codigo) do nothing;
insert into nucleo.rol_permisos (rol_id, permiso)
select id, 'coladas.aprobacion.dar' from nucleo.roles where codigo = 'encargado' and empresa_id is null
on conflict do nothing;

-- ---------- aprobaciones ----------
create table coladas.aprobaciones (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  apunte_id   uuid not null references coladas.apuntes(id) on delete cascade,
  estado      text not null check (estado in ('ok', 'no', 'corr')),
  motivo      text check (motivo is null or length(motivo) <= 300),
  origen      text unique,
  creado      timestamptz not null default clock_timestamp(),
  creado_por  uuid default auth.uid()
);
create index on coladas.aprobaciones (apunte_id, creado);
comment on table coladas.aprobaciones is 'Visto bueno (ok), rechazo (no) o «ya está corregido» (corr) de un ajuste grande. Solo se añaden: el último es su estado.';
create or replace function coladas._aprobacion_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from coladas.apuntes where id = new.apunte_id and empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  return new;
end $$;
create trigger unidad before insert on coladas.aprobaciones for each row execute function coladas._aprobacion_de_su_unidad();
alter table coladas.aprobaciones enable row level security;
grant select, insert on coladas.aprobaciones to authenticated;
grant all on coladas.aprobaciones to service_role;
create policy ver on coladas.aprobaciones for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy dar on coladas.aprobaciones for insert to authenticated
  with check (origen is null and creado_por = auth.uid() and (
    estado in ('ok', 'no') and nucleo.tiene_permiso('coladas.aprobacion.dar', empresa_id)
    or estado = 'corr' and nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id)));
select nucleo.activar_historial('coladas.aprobaciones');
-- quién dio cada visto bueno (el nombre; las fichas de usuarios no las ve todo el mundo)
create or replace function coladas.aprobaciones_lista(p_empresa uuid)
returns table (apunte_id uuid, estado text, motivo text, creado timestamptz, por text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.stock.ver', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  return query select a.apunte_id, a.estado, a.motivo, a.creado, coalesce(u.nombre, nullif(split_part(a.origen, '|', 2), ''))
    from coladas.aprobaciones a left join nucleo.usuarios u on u.id = a.creado_por where a.empresa_id = p_empresa order by a.creado;
end $$;

-- ---------- motivo de un ajuste ya apuntado ----------
create or replace function coladas.poner_motivo(p_empresa uuid, p_apunte uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_motivo not in ('con', 'colada', 'ent', 'nose') then raise exception 'DATOS_MAL'; end if;
  update coladas.apuntes set extra = extra || jsonb_build_object('mot', p_motivo) where id = p_apunte and empresa_id = p_empresa and tipo = 'A';
  if not found then raise exception 'NO_EXISTE'; end if;
end $$;

-- ---------- registro de cambios ----------
-- p_mes: solo los apuntes con fecha de ese mes (para la ficha del mes).
create or replace function coladas.registro(p_empresa uuid, p_mes text default null, p_limite int default 500)
returns table (id bigint, en timestamptz, tabla text, accion text, antes jsonb, despues jsonb, quien text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.historial.ver', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  return query
  select h.id, h.en, case when h.modulo = 'nucleo' then 'ajustes' else h.tabla end, h.accion, h.antes, h.despues,
         case when h.usuario_id is null then null else coalesce((select u.nombre from nucleo.usuarios u where u.id = h.usuario_id), 'un usuario') end
    from nucleo.historial h
   where h.empresa_id = p_empresa
     and ((h.modulo = 'coladas' and h.tabla in ('apuntes', 'coladas', 'meses_cerrados', 'aleaciones', 'aprobaciones'))
          or (h.modulo = 'nucleo' and h.tabla = 'ajustes' and coalesce(h.despues, h.antes)->>'modulo' = 'coladas'))
     and (p_mes is null or (h.tabla = 'apuntes' and (left(h.antes->>'fecha', 7) = p_mes or left(h.despues->>'fecha', 7) = p_mes)))
   order by h.en desc, h.id desc
   limit least(greatest(coalesce(p_limite, 500), 1), 2000);
end $$;
grant execute on function coladas.aprobaciones_lista(uuid), coladas.poner_motivo(uuid, uuid, text), coladas.registro(uuid, text, int) to authenticated;

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   when p_clave in ('fab', 'cierres') then 'coladas.mes.cerrar'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte', 'fab', 'cierres', 'aprobaciones') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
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
  -- fab: {mes: {línea: {ini|ent|con|fin: número}}}
  if p_clave = 'fab' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'object'
          or exists (select 1 from jsonb_each(l.v) c(k, v) where c.k not in ('ini', 'ent', 'con', 'fin') or jsonb_typeof(c.v) <> 'number'))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'cierres' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object') then raise exception 'DATOS_MAL'; end if;
  -- aprobaciones: {desde: fecha, ajuste_kg: número}
  if p_clave = 'aprobaciones' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('desde', 'ajuste_kg'))
       or (p_valor ? 'desde' and coalesce(p_valor->>'desde', '') !~ '^\d{4}-\d\d-\d\d$')
       or (p_valor ? 'ajuste_kg' and (jsonb_typeof(p_valor->'ajuste_kg') <> 'number' or (p_valor->>'ajuste_kg')::numeric < 0))) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
