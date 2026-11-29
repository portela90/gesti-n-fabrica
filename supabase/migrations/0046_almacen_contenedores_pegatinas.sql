-- Almacén: PEGATINAS DE LOS CONTENEDORES Y AMPLIARLOS EN EL TALLER (decidido por Cristian el 29/11).
--  · Verde y naranja = desgaste, sigue en uso. La pegatina «de retirar» (ajuste contenedores.pegatina_retirar, hoy «roja») = se retira:
--    si se puede ampliar a un Ø mayor queda «para mandar al taller» (en la estantería con esa pegatina; no cuenta como repuesto);
--    si no, de baja. Vuelve del taller ampliado con un código nuevo grabado (otro tipo, el siguiente número) o, si no se pudo, de baja.
--  · almacen.contenedor_eventos: el historial de cada contenedor (pegatinas, taller, ampliado con su código de antes, bajas).
--  · almacen.evento_contenedor: cada una de esas acciones de una vez (el cambio y su historial).

create table almacen.contenedor_eventos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references nucleo.empresas(id),
  contenedor_id   uuid not null references almacen.contenedores(id) on delete cascade,
  fecha           date not null default current_date,
  tipo            text not null check (tipo in ('pegatina', 'taller', 'ampliado', 'sin_ampliar', 'baja')),
  datos           jsonb not null default '{}' check (jsonb_typeof(datos) = 'object'),
  persona_id      uuid references nucleo.personas(id),
  origen          text,
  creado          timestamptz not null default now(),
  creado_por      uuid default auth.uid()
);
create index contenedor_eventos_de on almacen.contenedor_eventos (contenedor_id, fecha);
comment on table almacen.contenedor_eventos is 'Historial de cada contenedor: pegatina puesta (datos.de/a), al taller (proveedor, albarán), ampliado (codigo_antes, codigo, importe), sin ampliar, baja.';

create or replace function almacen._evento_de_su_unidad() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from almacen.contenedores c where c.id = new.contenedor_id and c.empresa_id = new.empresa_id) then raise exception 'DATOS_MAL'; end if;
  return new;
end $$;
create trigger unidad before insert or update on almacen.contenedor_eventos for each row execute function almacen._evento_de_su_unidad();

/** p = {empresa, accion, fecha, persona, ...}
     accion «pegatina»: {contenedor, pegatina (o null), ampliar (true = se puede ampliar; false = de baja; solo con la de retirar)}
     accion «enviar»:   {contenedores: [ids], proveedor, albaran}  → al taller
     accion «vuelta»:   {contenedor, ampliado (true/false), tipo, numero, importe, albaran} → ampliado con su código nuevo, o de baja */
create or replace function almacen.evento_contenedor(p jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare v_emp uuid := (p->>'empresa')::uuid; v_f date := coalesce((p->>'fecha')::date, current_date); v_per uuid := nullif(p->>'persona', '')::uuid;
        k almacen.contenedores; v_id uuid; v_cod text; v_peg text := nullif(p->>'pegatina', '');
begin
  if p->>'accion' = 'pegatina' then
    select * into k from almacen.contenedores where id = (p->>'contenedor')::uuid and empresa_id = v_emp;
    if k.id is null then raise exception 'DATOS_MAL'; end if;
    if k.pegatina is distinct from v_peg then
      update almacen.contenedores set pegatina = v_peg where id = k.id;
      insert into almacen.contenedor_eventos (empresa_id, contenedor_id, fecha, tipo, datos, persona_id)
      values (v_emp, k.id, v_f, 'pegatina', jsonb_strip_nulls(jsonb_build_object('de', k.pegatina, 'a', v_peg)), v_per);
    end if;
    if (p->>'ampliar') = 'false' then
      if k.maquina_id is not null then raise exception 'PUESTO_EN_MAQUINA'; end if;
      update almacen.contenedores set estado = 'baja' where id = k.id;
      insert into almacen.contenedor_eventos (empresa_id, contenedor_id, fecha, tipo, datos, persona_id)
      values (v_emp, k.id, v_f, 'baja', jsonb_build_object('motivo', 'No se puede ampliar'), v_per);
    end if;
  elsif p->>'accion' = 'enviar' then
    for v_id in select (jsonb_array_elements_text(coalesce(p->'contenedores', '[]')))::uuid loop
      select * into k from almacen.contenedores where id = v_id and empresa_id = v_emp;
      if k.id is null or k.maquina_id is not null or k.estado = 'baja' then raise exception 'DATOS_MAL'; end if;
      update almacen.contenedores set estado = 'taller' where id = k.id;
      insert into almacen.contenedor_eventos (empresa_id, contenedor_id, fecha, tipo, datos, persona_id)
      values (v_emp, k.id, v_f, 'taller', jsonb_strip_nulls(jsonb_build_object('proveedor', nullif(p->>'proveedor', ''), 'albaran', nullif(p->>'albaran', ''))), v_per);
    end loop;
  elsif p->>'accion' = 'vuelta' then
    select * into k from almacen.contenedores where id = (p->>'contenedor')::uuid and empresa_id = v_emp;
    if k.id is null or k.estado <> 'taller' then raise exception 'DATOS_MAL'; end if;
    if coalesce((p->>'ampliado')::boolean, false) then
      v_cod := upper(p->>'tipo') || '-' || lpad(p->>'numero', 2, '0');
      if exists (select 1 from almacen.contenedores where empresa_id = v_emp and codigo = v_cod and id <> k.id) then raise exception 'YA_EXISTE'; end if;
      update almacen.contenedores set tipo = upper(p->>'tipo'), numero = lpad(p->>'numero', 2, '0'), codigo = v_cod, estado = 'estanteria', pegatina = null where id = k.id;
      insert into almacen.contenedor_eventos (empresa_id, contenedor_id, fecha, tipo, datos, persona_id)
      values (v_emp, k.id, v_f, 'ampliado', jsonb_strip_nulls(jsonb_build_object('codigo_antes', k.codigo, 'codigo', v_cod, 'importe', nullif(p->>'importe', '')::numeric,
              'albaran', nullif(p->>'albaran', ''))), v_per);
    else
      update almacen.contenedores set estado = 'baja' where id = k.id;
      insert into almacen.contenedor_eventos (empresa_id, contenedor_id, fecha, tipo, datos, persona_id)
      values (v_emp, k.id, v_f, 'sin_ampliar', jsonb_strip_nulls(jsonb_build_object('albaran', nullif(p->>'albaran', ''), 'importe', nullif(p->>'importe', '')::numeric)), v_per);
    end if;
  else
    raise exception 'DATOS_MAL';
  end if;
end $$;

alter table almacen.contenedor_eventos enable row level security;
grant select, insert, delete on almacen.contenedor_eventos to authenticated;
grant all on almacen.contenedor_eventos to service_role;
create policy ver on almacen.contenedor_eventos for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.contenedor_eventos for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy borrar on almacen.contenedor_eventos for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));
select nucleo.activar_historial('almacen.contenedor_eventos');
