-- Almacén: puesta al día con la app vieja (decidido por Cristian el 28/11): artículos «sin aviso» (no críticos) y los gestores de
-- cada relevo (una semana guardada y las siguientes por rotación) para el formulario de consumo. Más ajustes que llegan con Pistones.

-- ---------- artículos sin aviso ----------
alter table almacen.fichas add column sin_aviso boolean not null default false;
comment on column almacen.fichas.sin_aviso is 'No crítico: no avisa en Hoy ni sale en «Para pedir», pero sigue en la lista de pedido.';

create or replace function almacen.poner_aviso(p_articulo uuid, p_avisar boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_emp uuid := (select empresa_id from nucleo.articulos where id = p_articulo);
begin
  if v_emp is null or not nucleo.tiene_permiso('almacen.pedido.apuntar', v_emp) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  insert into almacen.fichas (articulo_id, empresa_id, sin_aviso, actualizado) values (p_articulo, v_emp, not p_avisar, now())
  on conflict (articulo_id) do update set sin_aviso = excluded.sin_aviso, actualizado = now();
end $$;
revoke all on function almacen.poner_aviso(uuid, boolean) from public, anon;
grant execute on function almacen.poner_aviso(uuid, boolean) to authenticated;

-- ---------- ajustes del almacén: los de antes y los nuevos ----------
-- gestores_relevo: {"rotacion": {"Mañana": "Noche", "Noche": "Tarde", "Tarde": "Mañana"}, "semanas": {"2026-11-09": {"Mañana": [persona…]}},
--                   "dias": {"2026-11-12|Tarde": [persona…]}}
-- pistones: {"familia": "piston", "diametros": [...], "motivos": [...], "destinos": [{"codigo", "nombre", "zona", "en_eje"}], "rebaje": {...}}
-- informe_pistones: {"nombre", "email", "telefono", "ultimo"}; chatarra: {"eur_kg", "pesos": {"Ø 80": 1.2}}
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- permiso de SAP (marcar los cambios de pistón metidos en SAP y el informe diario): encargado y administrador
insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('almacen.sap.apuntar', 'almacen', 'Marcar los cambios de pistón como metidos en SAP y mandar el informe diario de pistones')
on conflict (codigo) do nothing;
insert into nucleo.rol_permisos (rol_id, permiso)
select id, 'almacen.sap.apuntar' from nucleo.roles where codigo = 'encargado' and empresa_id is null
on conflict do nothing;

-- la lista de gestores de relevo también la cambia quien tiene «almacen.dotacion.editar» (encargado), desde Almacén → Ajustes
create policy cambiar_gestores on almacen.gestores for all to authenticated
  using (nucleo.tiene_permiso('almacen.dotacion.editar', empresa_id)) with check (nucleo.tiene_permiso('almacen.dotacion.editar', empresa_id));
