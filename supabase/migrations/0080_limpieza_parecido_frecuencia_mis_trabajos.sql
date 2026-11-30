-- LO MENOR DEL COTEJO (elegido por Cristian el 30/11), lo que necesita base de datos:
--  · limpieza.parecido: al abrir un problema (derrame, fuga…), ¿hubo algo parecido en el mismo sitio en los últimos 6 días? (como la vieja,
--    «¿Es la misma o es otra cosa?»). Lo ve también el operario, aunque no vea los trabajos de los demás: solo título, fecha, quién y fotos.
--  · limpieza.frecuencias: cada cuántos días toca limpiar cada máquina («Toca hoy», «Atrasado N días»), como la vieja.
--  · nucleo.mis_tareas: el tablero privado «Mis trabajos» (Pendiente · En marcha · Esperando · Hecho), común a todas las partes de la app.
--    Es privado de verdad: solo lo ve y lo cambia su dueño (ni el administrador). Por eso no lleva historial (lo vería otro).
--    Se traen las de la vieja (public.mis_tareas, en este mismo Supabase y con los mismos usuarios), si está.

-- ---------- ¿hubo algo parecido en el mismo sitio? ----------
create or replace function limpieza.parecido(p_empresa uuid, p_texto text, p_activo uuid default null, p_ubicacion uuid default null, p_lugar text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_tema text; v_clave text; r jsonb;
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) then raise exception 'NO_PERMISO'; end if;
  v_tema := limpieza._tema(p_empresa, p_texto);
  if v_tema is null then return null; end if;
  v_clave := limpieza._clave_lugar(p_empresa, p_activo, coalesce(nullif(trim(coalesce(p_lugar, '')), ''), (select u.nombre from nucleo.ubicaciones u where u.id = p_ubicacion)));
  if v_clave is null then return null; end if;
  select x into r from (
    select jsonb_build_object('id', t.id, 'que', 'trabajo', 'titulo', t.titulo, 'fecha', t.fecha, 'tema', v_tema,
             'quien', (select pe.nombre from nucleo.personas pe where pe.id = coalesce(t.hecho_por, t.asignados[1])),
             'fotos', coalesce((select jsonb_agg(f->>'ruta') from jsonb_array_elements(t.fotos) f where f ? 'ruta'), '[]'::jsonb)) x, t.creado
      from limpieza.trabajos t
     where t.empresa_id = p_empresa and t.fecha >= current_date - 6
       and limpieza._tema(p_empresa, t.titulo || ' ' || coalesce(t.descripcion, '')) = v_tema
       and limpieza._clave_lugar(p_empresa, t.activo_id, coalesce(t.lugar, (select u.nombre from nucleo.ubicaciones u where u.id = t.ubicacion_id))) = v_clave
    union all
    select jsonb_build_object('id', i.id, 'que', 'incidencia', 'titulo', i.texto, 'fecha', i.creado::date, 'tema', v_tema,
             'quien', (select pe.nombre from nucleo.personas pe where pe.id = i.persona_id),
             'fotos', coalesce((select jsonb_agg(case when jsonb_typeof(f) = 'string' then f #>> '{}' else f->>'ruta' end) from jsonb_array_elements(i.fotos) f), '[]'::jsonb)), i.creado
      from limpieza.incidencias i
     where i.empresa_id = p_empresa and i.creado >= current_date - 6 and i.tema = v_tema
       and coalesce(i.lugar_clave, limpieza._clave_lugar(p_empresa, i.activo_id, i.lugar)) = v_clave
  ) s order by s.creado desc limit 1;
  return r;
end $$;
revoke all on function limpieza.parecido(uuid, text, uuid, uuid, text) from public, anon;
grant execute on function limpieza.parecido(uuid, text, uuid, uuid, text) to authenticated;

-- ---------- frecuencia de limpieza de cada máquina ----------
create table limpieza.frecuencias (
  activo_id   uuid primary key,
  empresa_id  uuid not null references nucleo.empresas(id),
  dias        int not null check (dias between 1 and 365),
  actualizado timestamptz not null default now(),
  foreign key (empresa_id, activo_id) references nucleo.activos(empresa_id, id)
);
comment on table limpieza.frecuencias is 'Cada cuántos días toca limpiar cada máquina (sin fila: sin fijar).';
alter table limpieza.frecuencias enable row level security;
grant select, insert, update, delete on limpieza.frecuencias to authenticated;
grant all on limpieza.frecuencias to service_role;
create policy ver on limpieza.frecuencias for select to authenticated using (nucleo.tiene_permiso('limpieza.modulo.ver', empresa_id));
create policy cambiar on limpieza.frecuencias for all to authenticated
  using (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id)) with check (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
select nucleo.activar_historial('limpieza.frecuencias');

-- ---------- «Mis trabajos»: el tablero privado ----------
create table nucleo.mis_tareas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  empresa_id  uuid references nucleo.empresas(id),   -- la unidad de trabajo en que se apuntó (solo para saberlo)
  titulo      text not null check (length(trim(titulo)) between 1 and 200),
  nota        text check (nota is null or length(nota) <= 2000),
  app         text check (app is null or length(app) <= 40),
  col         text not null default 'pend' check (col in ('pend', 'marcha', 'espera', 'hecho')),
  prio        int not null default 0 check (prio between 0 and 2),
  limite      date,
  orden       double precision not null default extract(epoch from now()),
  hecho_en    timestamptz,
  origen      text unique,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
comment on table nucleo.mis_tareas is 'Tablero privado «Mis trabajos» de cada usuario: solo lo ve y lo cambia su dueño (sin historial, para que nadie más lo vea).';
create index on nucleo.mis_tareas (user_id);
alter table nucleo.mis_tareas enable row level security;
grant select, insert, update, delete on nucleo.mis_tareas to authenticated;
grant all on nucleo.mis_tareas to service_role;
create policy suyas on nucleo.mis_tareas for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- las de la vieja (si está en este Supabase)
do $$
begin
  if to_regclass('public.mis_tareas') is not null then
    execute $q$
      insert into nucleo.mis_tareas (user_id, titulo, nota, app, col, prio, limite, orden, hecho_en, origen, creado, actualizado)
      select m.user_id, left(coalesce(nullif(trim(m.titulo), ''), 'Sin título'), 200), left(m.nota, 2000), left(m.app, 40),
             case when m.col in ('pend', 'marcha', 'espera', 'hecho') then m.col else 'pend' end, least(greatest(coalesce(m.prio, 0), 0), 2),
             m.limite, coalesce(m.orden, extract(epoch from m.creado)), m.hecho_en, 'colada-mapri:mis_tareas:' || m.id, coalesce(m.creado, now()), coalesce(m.actualizado, now())
        from public.mis_tareas m
       where exists (select 1 from auth.users u where u.id = m.user_id)
      on conflict (origen) do nothing $q$;
  end if;
end $$;
