-- Almacén, trozo 2a: PISTONES (decidido por Cristian el 28/11; como la app vieja, puesta al día). Diámetros, motivos, destinos del usado,
-- a qué Ø se rebaja cada uno y el taller son el ajuste «pistones» (nucleo.ajustes), no código.
--  · almacen.pistones: cada cambio de pistón en una inyectora, con su salida del almacén (movimiento_id) si se descuenta.
--  · almacen.sap: marca «metido en SAP» de un cambio o de una pérdida (movimiento con perdida).
--  · almacen.usados: lo que pasa en la zona de pistones usados (recuentos, retiradas, envíos al taller, recepciones, chatarra,
--    pistones sacados de un eje agarrotado, pesadas). Solo se añade; «deshacer» lo borra junto con sus entradas de stock.

-- ---------- cambios de pistón ----------
create table almacen.pistones (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references nucleo.empresas(id),
  fecha         date not null default current_date,
  activo_id     uuid not null,
  diametro      text not null check (length(diametro) between 1 and 30),
  cantidad      int  not null default 1 check (cantidad between 1 and 50),
  motivo        text check (motivo is null or length(motivo) <= 120),
  destino       text check (destino is null or length(destino) <= 40),
  persona_id    uuid,
  quien_texto   text check (quien_texto is null or length(quien_texto) <= 120),
  relevo        text check (relevo is null or length(relevo) <= 20),
  gestor_id     uuid,
  nota          text check (nota is null or length(nota) <= 1000),
  movimiento_id uuid unique references almacen.movimientos(id) on delete cascade,
  origen        text,
  extra         jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  creado        timestamptz not null default now(),
  creado_por    uuid default auth.uid(),
  foreign key (empresa_id, activo_id) references nucleo.activos(empresa_id, id),
  foreign key (empresa_id, persona_id) references nucleo.personas(empresa_id, id),
  foreign key (empresa_id, gestor_id) references nucleo.personas(empresa_id, id)
);
create index on almacen.pistones (empresa_id, fecha);
create unique index pistones_origen on almacen.pistones (origen) where origen is not null;
comment on table almacen.pistones is 'Cambios de pistón en las inyectoras. destino = código del ajuste «pistones» (zona de usados, queda en el eje…). '
  'movimiento_id = la salida del almacén (si se descontó): borrar uno borra el otro.';

-- borrar un cambio borra su salida (y borrar la salida borra el cambio, por la clave)
create or replace function almacen._piston_borrado() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.movimiento_id is not null then delete from almacen.movimientos where id = old.movimiento_id; end if;
  return old;
end $$;
create trigger borrar_salida after delete on almacen.pistones for each row execute function almacen._piston_borrado();

-- ---------- marcas de SAP ----------
create table almacen.sap (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references nucleo.empresas(id),
  piston_id     uuid unique references almacen.pistones(id) on delete cascade,
  movimiento_id uuid unique references almacen.movimientos(id) on delete cascade,
  fecha         date not null default current_date,
  origen        text,
  creado        timestamptz not null default now(),
  creado_por    uuid default auth.uid(),
  check ((piston_id is null) <> (movimiento_id is null))
);
comment on table almacen.sap is 'Cambio de pistón (o pérdida) ya metido en SAP; fecha = el día que se metió. Quitar la marca = borrar la fila.';

-- ---------- zona de pistones usados ----------
create table almacen.usados (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null default current_date,
  tipo        text not null check (tipo in ('cuenta', 'clasif', 'envio', 'recep', 'chat', 'saca', 'pesa')),
  datos       jsonb not null default '{}' check (jsonb_typeof(datos) = 'object'),
  movimientos uuid[] not null default '{}',
  origen      text,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);
create index on almacen.usados (empresa_id, fecha);
create unique index usados_origen on almacen.usados (origen) where origen is not null;
comment on table almacen.usados is 'Lo que pasa en la zona de pistones usados. cuenta = recuento {zonas:{centro:{Ø:n}}, R, M, C}; clasif = retirada de la zona '
  'de una nave {centro, esp, enc, falta, rec, des}; envio al taller {c, a, albaran}; recep del taller {ok, como, mal, albaran, almacen} (sus entradas en '
  'movimientos); chat = a la chatarrería {c, kg, eur}; saca = sacado de un eje agarrotado {centro, d, n, maquina}; pesa = cajones pesados {kg, bruto, tara}.';

-- deshacer un evento borra también sus entradas de stock
create or replace function almacen._usado_borrado() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(old.movimientos) > 0 then delete from almacen.movimientos where id = any(old.movimientos) and empresa_id = old.empresa_id; end if;
  return old;
end $$;
create trigger borrar_entradas after delete on almacen.usados for each row execute function almacen._usado_borrado();

-- ---------- apuntar un cambio (con su salida) de una vez ----------
-- p: {empresa, fecha, activo, diametro, cantidad, motivo, destino, persona, quien_texto, relevo, gestor, nota, extra,
--     descontar: {articulo, almacen} | null}. Con los permisos de quien llama (security invoker).
create or replace function almacen.apuntar_cambio_piston(p jsonb) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_mov uuid; v_id uuid; v_emp uuid := (p->>'empresa')::uuid; v_cen uuid;
begin
  if p->'descontar' is not null and jsonb_typeof(p->'descontar') = 'object' then
    select centro_id into v_cen from nucleo.activos where id = (p->>'activo')::uuid;
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, persona_id, gestor_id, motivo, nota, extra, creado_por)
    values (v_emp, coalesce((p->>'fecha')::date, current_date), 'salida', (p->'descontar'->>'articulo')::uuid, (p->'descontar'->>'almacen')::uuid,
            coalesce((p->>'cantidad')::int, 1), v_cen, array[(p->>'activo')::uuid], nullif(p->>'persona', '')::uuid, nullif(p->>'gestor', '')::uuid,
            nullif(p->>'motivo', ''), 'Cambio de pistón' || coalesce(' · ' || nullif(p->>'motivo', ''), ''),
            jsonb_strip_nulls(jsonb_build_object('relevo', p->>'relevo', 'piston', true)), auth.uid())
    returning id into v_mov;
  end if;
  insert into almacen.pistones (empresa_id, fecha, activo_id, diametro, cantidad, motivo, destino, persona_id, quien_texto, relevo, gestor_id, nota, movimiento_id, extra, creado_por)
  values (v_emp, coalesce((p->>'fecha')::date, current_date), (p->>'activo')::uuid, p->>'diametro', coalesce((p->>'cantidad')::int, 1),
          nullif(p->>'motivo', ''), nullif(p->>'destino', ''), nullif(p->>'persona', '')::uuid, nullif(p->>'quien_texto', ''), nullif(p->>'relevo', ''),
          nullif(p->>'gestor', '')::uuid, nullif(p->>'nota', ''), v_mov, coalesce(p->'extra', '{}'), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function almacen.apuntar_cambio_piston(jsonb) from public, anon;
grant execute on function almacen.apuntar_cambio_piston(jsonb) to authenticated;

-- ---------- apuntar un evento de usados (con sus entradas) de una vez ----------
-- entradas: [{articulo, almacen, cantidad, albaran, nota}] (los recuperados que vuelven del taller)
create or replace function almacen.apuntar_usados(p_empresa uuid, p_fecha date, p_tipo text, p_datos jsonb, p_entradas jsonb default '[]')
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_movs uuid[] := '{}'; v_id uuid; e jsonb;
begin
  for e in select * from jsonb_array_elements(coalesce(p_entradas, '[]')) loop
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, albaran, nota, extra, creado_por)
    values (p_empresa, coalesce(p_fecha, current_date), 'entrada', (e->>'articulo')::uuid, (e->>'almacen')::uuid, (e->>'cantidad')::numeric,
            nullif(left(e->>'albaran', 80), ''), nullif(e->>'nota', ''), '{"recuperado": true}', auth.uid())
    returning id into v_id;
    v_movs := v_movs || v_id;
  end loop;
  insert into almacen.usados (empresa_id, fecha, tipo, datos, movimientos, creado_por)
  values (p_empresa, coalesce(p_fecha, current_date), p_tipo, coalesce(p_datos, '{}'), v_movs, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function almacen.apuntar_usados(uuid, date, text, jsonb, jsonb) from public, anon;
grant execute on function almacen.apuntar_usados(uuid, date, text, jsonb, jsonb) to authenticated;

-- ---------- seguridad ----------
alter table almacen.pistones enable row level security;
alter table almacen.sap enable row level security;
alter table almacen.usados enable row level security;
grant select, insert, update, delete on almacen.pistones, almacen.usados to authenticated;
grant select, insert, delete on almacen.sap to authenticated;
grant all on almacen.pistones, almacen.sap, almacen.usados to service_role;

create policy ver on almacen.pistones for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.pistones for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id)
              and creado_por = auth.uid() and origen is null);
create policy corregir on almacen.pistones for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));
create policy borrar on almacen.pistones for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

create policy ver on almacen.sap for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy marcar on almacen.sap for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.sap.apuntar', empresa_id) and creado_por = auth.uid() and origen is null);
create policy quitar on almacen.sap for delete to authenticated using (nucleo.tiene_permiso('almacen.sap.apuntar', empresa_id));

create policy ver on almacen.usados for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.usados for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id)
              and creado_por = auth.uid() and origen is null);
create policy deshacer on almacen.usados for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

select nucleo.activar_historial('almacen.pistones');
select nucleo.activar_historial('almacen.sap');
select nucleo.activar_historial('almacen.usados');
