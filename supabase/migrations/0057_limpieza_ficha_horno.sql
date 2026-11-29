-- LIMPIEZA: FICHA DE CADA HORNO (decidido por Cristian el 29/11; sin QR). Se abre de la lista de hornos (Mi día → «Horno»):
-- lo último de cada cosa (limpieza, vaciado y el cambio de cada grupo de piezas), su historial y «Apuntar en este horno».
-- Lo ven quienes apuntan en Limpieza o ven sus trabajos o tareas (también lo hecho por otros en ese horno, como en la vieja).

create or replace function limpieza._puede_ver_hornos(p_empresa uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.ver', p_empresa)
      or nucleo.tiene_permiso('limpieza.plan.ver', p_empresa) or nucleo.tiene_permiso('limpieza.plan.editar', p_empresa);
$$;

-- lo último hecho en cada horno (para la lista)
create or replace function limpieza.hornos_ultimo(p_empresa uuid) returns table (horno_id uuid, fin timestamptz, que text, quien text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not limpieza._puede_ver_hornos(p_empresa) then raise exception 'NO_PERMISO'; end if;
  return query
  select distinct on (h.id) h.id, t.fin, coalesce(t.accion, t.titulo), (select p.nombre from nucleo.personas p where p.id = t.hecho_por)
    from limpieza.hornos h join limpieza.trabajos t on t.activo_id = h.activo_id and t.estado = 'hecho'
   where h.empresa_id = p_empresa order by h.id, t.fin desc;
end $$;

-- la ficha: los últimos 80 trabajos hechos en ese horno, con lo hecho, el motivo, quién y las piezas
create or replace function limpieza.horno_ficha(p_horno uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare h limpieza.hornos;
begin
  select * into h from limpieza.hornos where id = p_horno;
  if h.id is null or not limpieza._puede_ver_hornos(h.empresa_id) then raise exception 'NO_PERMISO'; end if;
  return jsonb_build_object('horno', h.id, 'codigo', (select codigo from nucleo.activos where id = h.activo_id), 'maquina', h.maquina,
    'historial', coalesce((select jsonb_agg(x order by x->>'fin' desc) from (
      select jsonb_build_object('id', t.id, 'fin', t.fin, 'titulo', t.titulo, 'accion', t.accion, 'motivo', t.motivo, 'nota', t.nota, 'minutos', t.minutos,
               'quien', (select p.nombre from nucleo.personas p where p.id = t.hecho_por),
               'piezas', (select jsonb_agg(jsonb_build_object('nombre', a.nombre, 'cantidad', (e->>'cantidad')::numeric))
                            from jsonb_array_elements(coalesce(t.piezas, '[]')) e join nucleo.articulos a on a.id = (e->>'articulo_id')::uuid)) x
        from limpieza.trabajos t where t.activo_id = h.activo_id and t.estado = 'hecho' order by t.fin desc limit 80) s), '[]'::jsonb));
end $$;
revoke all on function limpieza._puede_ver_hornos(uuid), limpieza.hornos_ultimo(uuid), limpieza.horno_ficha(uuid) from public, anon;
grant execute on function limpieza.hornos_ultimo(uuid), limpieza.horno_ficha(uuid) to authenticated;
