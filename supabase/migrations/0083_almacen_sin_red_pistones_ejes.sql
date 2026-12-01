-- PISTONES Y EJES SIN RED (elegido por Cristian el 1/12; como la vieja): lo apuntado sin conexión se guarda en el móvil y se manda
-- en cuanto hay red. Si un envío llega dos veces (se cortó la red justo después de mandarlo), no se tiene que apuntar dos veces:
--  · almacen.apuntar_cambio_piston acepta el id del cambio (p->>'id', puesto por el móvil); si ya está, devuelve ese id sin hacer nada.
--  · almacen.apuntar_usados acepta p_id con lo mismo. Se quita la versión de antes (sin p_id) para que las llamadas no sean ambiguas.
--  · Los pasos de los ejes ya eran altas y cambios de filas: las altas llevan su id y la cola cuenta «ya existe» como hecho.

create or replace function almacen.apuntar_cambio_piston(p jsonb) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_mov uuid; v_id uuid := nullif(p->>'id', '')::uuid; v_emp uuid := (p->>'empresa')::uuid; v_cen uuid;
begin
  if v_id is not null and exists (select 1 from almacen.pistones where id = v_id) then return v_id; end if;
  if p->'descontar' is not null and jsonb_typeof(p->'descontar') = 'object' then
    select centro_id into v_cen from nucleo.activos where id = (p->>'activo')::uuid;
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, persona_id, gestor_id, motivo, nota, extra, creado_por)
    values (v_emp, coalesce((p->>'fecha')::date, current_date), 'salida', (p->'descontar'->>'articulo')::uuid, (p->'descontar'->>'almacen')::uuid,
            coalesce((p->>'cantidad')::int, 1), v_cen, array[(p->>'activo')::uuid], nullif(p->>'persona', '')::uuid, nullif(p->>'gestor', '')::uuid,
            nullif(p->>'motivo', ''), 'Cambio de pistón' || coalesce(' · ' || nullif(p->>'motivo', ''), ''),
            jsonb_strip_nulls(jsonb_build_object('relevo', p->>'relevo', 'piston', true)), auth.uid())
    returning id into v_mov;
  end if;
  insert into almacen.pistones (id, empresa_id, fecha, activo_id, diametro, cantidad, motivo, destino, persona_id, quien_texto, relevo, gestor_id, nota, movimiento_id, extra, creado_por)
  values (coalesce(v_id, gen_random_uuid()), v_emp, coalesce((p->>'fecha')::date, current_date), (p->>'activo')::uuid, p->>'diametro', coalesce((p->>'cantidad')::int, 1),
          nullif(p->>'motivo', ''), nullif(p->>'destino', ''), nullif(p->>'persona', '')::uuid, nullif(p->>'quien_texto', ''), nullif(p->>'relevo', ''),
          nullif(p->>'gestor', '')::uuid, nullif(p->>'nota', ''), v_mov, coalesce(p->'extra', '{}'), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function almacen.apuntar_cambio_piston(jsonb) from public, anon;
grant execute on function almacen.apuntar_cambio_piston(jsonb) to authenticated;

drop function almacen.apuntar_usados(uuid, date, text, jsonb, jsonb);
create function almacen.apuntar_usados(p_empresa uuid, p_fecha date, p_tipo text, p_datos jsonb, p_entradas jsonb default '[]', p_id uuid default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_movs uuid[] := '{}'; v_id uuid; e jsonb;
begin
  if p_id is not null and exists (select 1 from almacen.usados where id = p_id) then return p_id; end if;
  for e in select * from jsonb_array_elements(coalesce(p_entradas, '[]')) loop
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, albaran, nota, extra, creado_por)
    values (p_empresa, coalesce(p_fecha, current_date), 'entrada', (e->>'articulo')::uuid, (e->>'almacen')::uuid, (e->>'cantidad')::numeric,
            nullif(left(e->>'albaran', 80), ''), nullif(e->>'nota', ''), '{"recuperado": true}', auth.uid())
    returning id into v_id;
    v_movs := v_movs || v_id;
  end loop;
  insert into almacen.usados (id, empresa_id, fecha, tipo, datos, movimientos, creado_por)
  values (coalesce(p_id, gen_random_uuid()), p_empresa, coalesce(p_fecha, current_date), p_tipo, coalesce(p_datos, '{}'), v_movs, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function almacen.apuntar_usados(uuid, date, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function almacen.apuntar_usados(uuid, date, text, jsonb, jsonb, uuid) to authenticated;
