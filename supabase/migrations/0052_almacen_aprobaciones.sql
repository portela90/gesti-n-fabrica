-- Almacén: APROBACIONES (decidido por Cristian el 29/11; como la app vieja, con permiso en vez de lista de personas).
--  · Piden el visto bueno: las salidas de material de más de X € y las bajas de ejes, desde un día (ajuste «aprobaciones»).
--    El apunte cuenta desde el principio (el stock es el real); el visto bueno va aparte.
--  · almacen.aprobaciones: cada visto bueno (ok), rechazo (no, con motivo) o «ya está corregido» (corr). Solo se añaden: el último
--    de cada apunte es su estado. Aprobar y rechazar, quien tiene «almacen.aprobacion.dar» (de partida, administrador y encargado);
--    «ya está corregido», quien apunta.
--  · almacen.ejes.baja_en: el día que un eje pasa a «No está» (lo pone la base de datos).
--  · almacen.por_aprobar: la lista (el importe sale de los precios; solo lo ve quien ve los precios o aprueba).

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('almacen.aprobacion.dar', 'almacen', 'Dar el visto bueno (o rechazar) las salidas caras y las bajas de ejes')
on conflict (codigo) do nothing;
insert into nucleo.rol_permisos (rol_id, permiso)
select id, 'almacen.aprobacion.dar' from nucleo.roles where codigo = 'encargado' and empresa_id is null
on conflict do nothing;

alter table almacen.ejes add column baja_en date;
create or replace function almacen._eje_baja_en() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.estado = 'baja' and (tg_op = 'INSERT' or old.estado is distinct from 'baja') then new.baja_en := coalesce(new.baja_en, current_date);
  elsif new.estado <> 'baja' then new.baja_en := null; end if;
  return new;
end $$;
create trigger baja_en before insert or update of estado on almacen.ejes for each row execute function almacen._eje_baja_en();

create table almacen.aprobaciones (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  movimiento_id  uuid references almacen.movimientos(id) on delete cascade,
  eje_id         uuid references almacen.ejes(id) on delete cascade,
  estado         text not null check (estado in ('ok', 'no', 'corr')),
  motivo         text check (motivo is null or length(motivo) <= 300),
  origen         text,
  creado         timestamptz not null default clock_timestamp(),
  creado_por     uuid default auth.uid(),
  check (num_nonnulls(movimiento_id, eje_id) = 1)
);
create unique index aprobaciones_origen on almacen.aprobaciones (origen) where origen is not null;
create index aprobaciones_mov on almacen.aprobaciones (movimiento_id, creado);
create index aprobaciones_eje on almacen.aprobaciones (eje_id, creado);

create or replace function almacen._aprobacion_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.movimiento_id is not null and not exists (select 1 from almacen.movimientos where id = new.movimiento_id and empresa_id = new.empresa_id))
     or (new.eje_id is not null and not exists (select 1 from almacen.ejes where id = new.eje_id and empresa_id = new.empresa_id)) then raise exception 'DATOS_MAL'; end if;
  return new;
end $$;
create trigger unidad before insert on almacen.aprobaciones for each row execute function almacen._aprobacion_de_su_unidad();

-- ajuste «aprobaciones»: desde, salida_eur y baja_eje (encargado y administrador)
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias', 'informes', 'aprobaciones') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias', 'informes', 'aprobaciones') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'informes' and jsonb_typeof(coalesce(p_valor->'personas', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'ronda' and jsonb_typeof(coalesce(p_valor->'pasos', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'contenedores' and (jsonb_typeof(coalesce(p_valor->'largos', '[]')) <> 'array' or jsonb_typeof(coalesce(p_valor->'diametros', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_valor->'tipos', '[]')) <> 'array') then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

/** Lo que pide visto bueno, con su estado (el último visto bueno). El importe = cantidad × precio. */
create or replace function almacen.por_aprobar(p_empresa uuid) returns table (
  tipo text, id uuid, fecha date, texto text, detalle text, eur numeric, estado text, motivo text, por text, cuando timestamptz, apunto text
) language plpgsql stable security definer set search_path = '' as $$
declare c jsonb := (select valor from nucleo.ajustes where empresa_id = p_empresa and modulo = 'almacen' and clave = 'aprobaciones' and centro_id is null);
        v_desde date := coalesce((c->>'desde')::date, '2000-01-01'); v_lim numeric := coalesce((c->>'salida_eur')::numeric, 0);
begin
  if not nucleo.tiene_permiso('almacen.stock.ver', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if c is null then return; end if;
  return query
  with s as (
    select 'mov'::text tipo, m.id, m.fecha, format('Salida de %s %s · %s', trim(to_char(m.cantidad, 'FM999999990.##')), a.unidad, a.nombre) texto,
           nullif(concat_ws(' · ', (select string_agg(x.codigo, '/') from nucleo.activos x where x.id = any(m.activos)), (select ce.nombre from nucleo.centros ce where ce.id = m.centro_id)), '') detalle,
           round(m.cantidad * p.precio, 2) eur, m.creado_por
      from almacen.movimientos m join nucleo.articulos a on a.id = m.articulo_id join almacen.precios p on p.articulo_id = m.articulo_id
     where m.empresa_id = p_empresa and m.tipo = 'salida' and m.fecha >= v_desde and v_lim > 0 and m.cantidad * p.precio > v_lim
    union all
    select 'eje', e.id, e.baja_en, 'Baja del eje ' || e.codigo, e.obs, null::numeric, null::uuid
      from almacen.ejes e where e.empresa_id = p_empresa and e.estado = 'baja' and e.baja_en >= v_desde and coalesce((c->>'baja_eje')::boolean, true))
  select s.tipo, s.id, s.fecha, s.texto, s.detalle,
         case when nucleo.tiene_permiso('almacen.precio.editar', p_empresa) or nucleo.tiene_permiso('almacen.aprobacion.dar', p_empresa) then s.eur end, u.estado, u.motivo, (select us.nombre from nucleo.usuarios us where us.id = u.creado_por), u.creado,
         (select us.nombre from nucleo.usuarios us where us.id = s.creado_por)
    from s left join lateral (select ap.estado, ap.motivo, ap.creado_por, ap.creado from almacen.aprobaciones ap
                               where (s.tipo = 'mov' and ap.movimiento_id = s.id) or (s.tipo = 'eje' and ap.eje_id = s.id) order by ap.creado desc limit 1) u on true
   order by s.fecha desc;
end $$;
revoke all on function almacen.por_aprobar(uuid) from public, anon;
grant execute on function almacen.por_aprobar(uuid) to authenticated;

-- ---------- seguridad: ver = ver el stock; aprobar o rechazar = «almacen.aprobacion.dar»; «ya está corregido» = quien apunta. Solo se añade. ----------
alter table almacen.aprobaciones enable row level security;
grant select, insert on almacen.aprobaciones to authenticated;
grant all on almacen.aprobaciones to service_role;
create policy ver on almacen.aprobaciones for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy dar on almacen.aprobaciones for insert to authenticated
  with check (origen is null and creado_por = auth.uid() and (
    estado in ('ok', 'no') and nucleo.tiene_permiso('almacen.aprobacion.dar', empresa_id)
    or estado = 'corr' and nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)));
select nucleo.activar_historial('almacen.aprobaciones');
