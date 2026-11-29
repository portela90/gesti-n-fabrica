-- Almacén, trozo 3b: EL AGUA Y LEER UN CONTADOR CON UNA FOTO (decidido por Cristian el 29/11: función nueva en la app nueva).
--  · almacen.contadores.pista: cómo es ese contador y qué número hay que leer (p. ej. «mecánico, lee solo la fila TOTALE»), para la IA.
--    Es una fila más: se cambia en Ajustes sin programar.
--  · almacen.contador_para_foto: lo que la función «almacen-contador» necesita de un contador (su pista, unidad y la última lectura),
--    solo para quien puede apuntar en el Almacén de esa unidad de trabajo.

alter table almacen.contadores add column pista text check (pista is null or length(pista) <= 1000);
comment on column almacen.contadores.pista is 'Cómo es el contador y qué número leer, para leerlo con una foto (la IA). Vacío = sin foto.';

create or replace function almacen.contador_para_foto(p_contador uuid) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare k almacen.contadores; v_prev numeric;
begin
  select * into k from almacen.contadores where id = p_contador;
  if k.id is null or not nucleo.tiene_permiso('almacen.movimiento.apuntar', k.empresa_id) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  select l.valor into v_prev from almacen.lecturas l where l.contador_id = k.id and (k.contar_desde is null or l.fecha > k.contar_desde) order by l.fecha desc limit 1;
  return jsonb_build_object('pista', k.pista, 'unidad', k.unidad, 'nombre', k.nombre, 'prev', v_prev);
end $$;
revoke all on function almacen.contador_para_foto(uuid) from public, anon;
grant execute on function almacen.contador_para_foto(uuid) to authenticated;
