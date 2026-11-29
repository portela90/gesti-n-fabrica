-- Almacén, trozo 2c: BARRAS, TORNILLOS Y HORNO (decidido por Cristian el 29/11; como la app vieja, puesta al día).
--  · Un cambio de barra, tornillo o pieza de horno en una máquina es una salida con la máquina y el motivo (almacen.movimientos);
--    la pieza queda apuntada a esa máquina (fichas.maquinas) para la próxima vez.
--  · almacen.fuera: piezas que salen de la fábrica para volver: barras rotas guardadas para recuperar (clase «recuperar»: vuelven
--    convertidas en otra barra o van a chatarra) y tolvas del horno mandadas a reparar (clase «reparar»).
--  · almacen.fuera_vueltas: lo que vuelve (entrada en el almacén, con importe y albarán) o se da por chatarra.
-- Las secciones (familias), los motivos, los grupos del horno y las tolvas son el ajuste «recambios» (nucleo.ajustes), no código.

create table almacen.fuera (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  clase          text not null check (clase in ('recuperar', 'reparar')),
  fecha          date not null default current_date,
  articulo_id    uuid not null references nucleo.articulos(id),
  cantidad       int not null check (cantidad between 1 and 999),
  maquina_id     uuid references nucleo.activos(id),
  movimiento_id  uuid unique references almacen.movimientos(id) on delete cascade,
  enviado        date,
  proveedor_id   uuid references nucleo.proveedores(id),
  albaran        text check (albaran is null or length(albaran) <= 80),
  nota           text check (nota is null or length(nota) <= 500),
  origen         text,
  extra          jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  creado         timestamptz not null default now(),
  creado_por     uuid default auth.uid()
);
create unique index fuera_origen on almacen.fuera (origen) where origen is not null;
create index fuera_empresa on almacen.fuera (empresa_id, clase, fecha);
comment on table almacen.fuera is 'Barras rotas guardadas para recuperar (recuperar) y tolvas mandadas a reparar (reparar). enviado = cuándo salió al taller.';

create table almacen.fuera_vueltas (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  fuera_id       uuid not null references almacen.fuera(id) on delete cascade,
  fecha          date not null default current_date,
  tipo           text not null check (tipo in ('vuelta', 'chatarra')),
  cantidad       int not null check (cantidad between 1 and 999),
  articulo_id    uuid references nucleo.articulos(id),
  importe        numeric check (importe is null or importe >= 0),
  albaran        text check (albaran is null or length(albaran) <= 80),
  movimiento_id  uuid unique references almacen.movimientos(id) on delete cascade,
  origen         text,
  creado         timestamptz not null default now(),
  creado_por     uuid default auth.uid()
);
create unique index fuera_vueltas_origen on almacen.fuera_vueltas (origen) where origen is not null;
create index fuera_vueltas_de on almacen.fuera_vueltas (fuera_id);

-- todo de la misma unidad de trabajo
create or replace function almacen._fuera_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'fuera_vueltas' then
    if not exists (select 1 from almacen.fuera f where f.id = new.fuera_id and f.empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  end if;
  if new.articulo_id is not null and not exists (select 1 from nucleo.articulos a where a.id = new.articulo_id and a.empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  return new;
end $$;
create trigger unidad before insert or update on almacen.fuera for each row execute function almacen._fuera_de_su_unidad();
create trigger unidad before insert or update on almacen.fuera_vueltas for each row execute function almacen._fuera_de_su_unidad();

-- deshacer una vuelta borra su entrada en el almacén
create or replace function almacen._borrar_entrada_vuelta() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.movimiento_id is not null then delete from almacen.movimientos where id = old.movimiento_id; end if;
  return old;
end $$;
create trigger borrar_entrada after delete on almacen.fuera_vueltas for each row execute function almacen._borrar_entrada_vuelta();

-- apuntar la máquina en la ficha de la pieza (quien apunta cambios, aunque no pueda editar fichas)
create or replace function almacen._asignar_maquina(p_empresa uuid, p_articulo uuid, p_maquina uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_maquina is null or not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then return; end if;
  if not exists (select 1 from nucleo.articulos where id = p_articulo and empresa_id = p_empresa) then return; end if;
  insert into almacen.fichas (articulo_id, empresa_id, maquinas) values (p_articulo, p_empresa, array[p_maquina])
  on conflict (articulo_id) do update set maquinas = almacen.fichas.maquinas || p_maquina
   where not (p_maquina = any (almacen.fichas.maquinas));
end $$;
revoke all on function almacen._asignar_maquina(uuid, uuid, uuid) from public;
grant execute on function almacen._asignar_maquina(uuid, uuid, uuid) to authenticated;

/** Cambio de una pieza en una máquina: la salida, la del tornillo si se ha roto con la barra, y la barra rota guardada para recuperar.
    p = {empresa, fecha, maquina, articulo, almacen, cantidad, motivo, persona, nota, seccion,
         tornillo: {articulo, almacen, cantidad} | null, guardar: true | false} */
create or replace function almacen.apuntar_cambio_recambio(p jsonb) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_emp uuid := (p->>'empresa')::uuid; v_maq uuid := (p->>'maquina')::uuid; v_f date := coalesce((p->>'fecha')::date, current_date);
        v_cen uuid; v_mov uuid; v_n int := coalesce((p->>'cantidad')::int, 1);
begin
  select centro_id into v_cen from nucleo.activos where id = v_maq and empresa_id = v_emp;
  if v_cen is null and not exists (select 1 from nucleo.activos where id = v_maq and empresa_id = v_emp) then raise exception 'DATOS_MAL'; end if;
  insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, persona_id, motivo, nota, extra, creado_por)
  values (v_emp, v_f, 'salida', (p->>'articulo')::uuid, (p->>'almacen')::uuid, v_n, v_cen, array[v_maq], nullif(p->>'persona', '')::uuid,
          nullif(p->>'motivo', ''), nullif(p->>'nota', ''), jsonb_strip_nulls(jsonb_build_object('recambio', p->>'seccion')), auth.uid())
  returning id into v_mov;
  perform almacen._asignar_maquina(v_emp, (p->>'articulo')::uuid, v_maq);
  if jsonb_typeof(p->'tornillo') = 'object' then
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, persona_id, motivo, nota, extra, creado_por)
    values (v_emp, v_f, 'salida', (p->'tornillo'->>'articulo')::uuid, (p->'tornillo'->>'almacen')::uuid, coalesce((p->'tornillo'->>'cantidad')::int, 1), v_cen, array[v_maq],
            nullif(p->>'persona', '')::uuid, nullif(p->>'motivo', ''), 'Roto con la barra', jsonb_build_object('recambio', 'tornillo', 'con', v_mov), auth.uid());
    perform almacen._asignar_maquina(v_emp, (p->'tornillo'->>'articulo')::uuid, v_maq);
  end if;
  if coalesce((p->>'guardar')::boolean, false) then
    insert into almacen.fuera (empresa_id, clase, fecha, articulo_id, cantidad, maquina_id, movimiento_id, creado_por)
    values (v_emp, 'recuperar', v_f, (p->>'articulo')::uuid, v_n, v_maq, v_mov, auth.uid());
  end if;
  return v_mov;
end $$;

/** Lo que vuelve del taller (entra en el almacén) y lo que va a chatarra, sin pasar de lo que queda fuera.
    p = {empresa, fuera, fecha, cantidad, articulo (en qué se ha convertido; si no, la misma), almacen, importe, albaran, chatarra} */
create or replace function almacen.apuntar_vuelta_fuera(p jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare r almacen.fuera; v_ya int; v_n int := coalesce((p->>'cantidad')::int, 0); v_ch int := coalesce((p->>'chatarra')::int, 0);
        v_f date := coalesce((p->>'fecha')::date, current_date); v_mov uuid; v_art uuid;
begin
  select * into r from almacen.fuera where id = (p->>'fuera')::uuid and empresa_id = (p->>'empresa')::uuid;
  if r.id is null then raise exception 'DATOS_MAL'; end if;
  select coalesce(sum(cantidad), 0) into v_ya from almacen.fuera_vueltas where fuera_id = r.id;
  if v_n < 0 or v_ch < 0 or v_n + v_ch < 1 or v_n + v_ch > r.cantidad - v_ya then raise exception 'CANTIDAD_MAL'; end if;
  if v_n > 0 then
    v_art := coalesce(nullif(p->>'articulo', '')::uuid, r.articulo_id);
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, proveedor_id, albaran, nota, extra, creado_por)
    values (r.empresa_id, v_f, 'entrada', v_art, (p->>'almacen')::uuid, v_n, r.proveedor_id, nullif(p->>'albaran', ''),
            case when r.clase = 'recuperar' then 'Recuperada en el taller' else 'Reparada en el taller' end, jsonb_build_object('fuera', r.id), auth.uid())
    returning id into v_mov;
    insert into almacen.fuera_vueltas (empresa_id, fuera_id, fecha, tipo, cantidad, articulo_id, importe, albaran, movimiento_id, creado_por)
    values (r.empresa_id, r.id, v_f, 'vuelta', v_n, v_art, nullif(p->>'importe', '')::numeric, nullif(p->>'albaran', ''), v_mov, auth.uid());
  end if;
  if v_ch > 0 then
    insert into almacen.fuera_vueltas (empresa_id, fuera_id, fecha, tipo, cantidad, creado_por) values (r.empresa_id, r.id, v_f, 'chatarra', v_ch, auth.uid());
  end if;
end $$;

-- ajuste «recambios»: secciones, motivos, grupos del horno y tolvas (encargado y administrador)
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- ---------- seguridad: ver = ver el stock; el día a día = quien apunta; borrar = quien corrige ----------
alter table almacen.fuera enable row level security;
alter table almacen.fuera_vueltas enable row level security;
grant select, insert, update, delete on almacen.fuera, almacen.fuera_vueltas to authenticated;
grant all on almacen.fuera, almacen.fuera_vueltas to service_role;

create policy ver on almacen.fuera for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.fuera for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.fuera for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.fuera for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

create policy ver on almacen.fuera_vueltas for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.fuera_vueltas for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy borrar on almacen.fuera_vueltas for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

select nucleo.activar_historial('almacen.fuera');
select nucleo.activar_historial('almacen.fuera_vueltas');
