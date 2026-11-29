-- LIMPIEZA: HORNOS (decidido por Cristian el 29/11, «lo justo para el cambio»; como los hornos de la Limpieza vieja):
-- registrar un vaciado o un cambio (con su motivo y las piezas cambiadas) y que esas piezas se descuenten del almacén.
-- Nada de la planta en el código: los hornos, sus piezas y los motivos son filas.
--  · limpieza.hornos: qué máquinas de Limpieza son hornos y a qué máquina de la Fábrica va su gasto (p. ej. H-F29 → F29).
--  · limpieza.horno_piezas: lo que lleva cada horno, por grupos («Cono», «Tolva», «Dosificador»…): artículo del almacén, cuántos y si se
--    marca solo al elegir ese grupo (el cono y sus juntas sí; la tolva de hierro o la refractaria, se elige).
--  · limpieza.horno_motivos: los motivos de un cambio y su código para el almacén (ATASCO, ROTURA, FALLO, FUGA, DESGASTE, PREVENTIVO, OTRO).
--  · limpieza.registrar_horno: apunta el vaciado o el cambio como un trabajo hecho (con lo hecho, el motivo y las piezas). Las piezas
--    pasan a nucleo.consumos (una por artículo, en el mismo grupo «horno:<trabajo>») y el Almacén las convierte en salidas, con el motivo.
--  · Lo de la ficha del horno con QR, «toca vaciar» y el gasto en €: después del cambio.

-- ===================================== núcleo: motivo y grupo en los consumos =====================================
alter table nucleo.consumos add column motivo text check (motivo is null or length(motivo) <= 60),
                            add column grupo text check (grupo is null or length(grupo) <= 200);
drop function nucleo.apuntar_consumo(text, uuid, uuid, numeric, date, text, text, text, text);
create or replace function nucleo.apuntar_consumo(p_origen text, p_empresa uuid, p_articulo uuid, p_cantidad numeric, p_fecha date,
  p_donde text default null, p_maquina text default null, p_nota text default null, p_quien text default null,
  p_motivo text default null, p_grupo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_dueña uuid := (select empresa_id from nucleo.articulos where id = p_articulo); v_id uuid;
begin
  if v_dueña is null then raise exception 'ARTICULO_NO_EXISTE'; end if;
  insert into nucleo.consumos as c (empresa_id, almacen_empresa_id, articulo_id, cantidad, fecha, donde, maquina, nota, quien, origen, motivo, grupo)
  values (p_empresa, v_dueña, p_articulo, p_cantidad, p_fecha, left(p_donde, 120), left(p_maquina, 60), left(p_nota, 500), left(p_quien, 120), p_origen, left(p_motivo, 60), left(p_grupo, 200))
  on conflict (origen) do update set articulo_id = excluded.articulo_id, almacen_empresa_id = excluded.almacen_empresa_id, cantidad = excluded.cantidad,
         fecha = excluded.fecha, donde = excluded.donde, maquina = excluded.maquina, nota = excluded.nota, quien = excluded.quien,
         motivo = excluded.motivo, grupo = excluded.grupo, cambiado = now()
   where (c.articulo_id, c.cantidad, c.fecha, c.donde, c.maquina, c.nota, c.quien, c.motivo, c.grupo) is distinct from
         (excluded.articulo_id, excluded.cantidad, excluded.fecha, excluded.donde, excluded.maquina, excluded.nota, excluded.quien, excluded.motivo, excluded.grupo)
  returning id into v_id;
  return v_id;
end $$;
-- quitar los de un grupo salvo los que siguen
create or replace function nucleo.quitar_consumos(p_prefijo text, p_menos text[] default '{}') returns void
language sql security definer set search_path = '' as $$
  delete from nucleo.consumos where origen like p_prefijo || '%' and not (origen = any(coalesce(p_menos, '{}')));
$$;
revoke all on function nucleo.apuntar_consumo(text, uuid, uuid, numeric, date, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function nucleo.quitar_consumos(text, text[]) from public, anon, authenticated;

-- ===================================== almacén: la salida lleva el motivo y el grupo =====================================
create or replace function almacen._consumo_a_salida() returns trigger language plpgsql security definer set search_path = '' as $$
declare c nucleo.consumos; cf jsonb; v_alm uuid; v_punto uuid; v_hay numeric; v_centro uuid; v_maq uuid; v_extra jsonb; v_nota text; v_mot text;
begin
  if tg_op in ('UPDATE', 'DELETE') then delete from almacen.movimientos where origen in ('consumo:' || old.id, 'consumo:' || old.id || ':repuesto'); end if;
  if tg_op = 'DELETE' then return old; end if;
  c := new;
  cf := (select valor from nucleo.ajustes where empresa_id = c.almacen_empresa_id and modulo = 'almacen' and clave = 'consumos' and centro_id is null);
  if cf is null or cf->>'desde' is null or c.fecha < (cf->>'desde')::date then return new; end if;
  v_alm := coalesce((cf->'almacenes'->>c.articulo_id::text)::uuid,
                    (select almacen_principal_id from almacen.fichas where articulo_id = c.articulo_id),
                    (select id from nucleo.almacenes where empresa_id = c.almacen_empresa_id and tipo = 'general' and baja is null order by orden limit 1));
  if v_alm is null then return new; end if;
  select id into v_centro from nucleo.centros where empresa_id = c.almacen_empresa_id and c.donde is not null and (lower(nombre) = lower(c.donde) or lower(codigo) = lower(c.donde)) limit 1;
  select id into v_maq from nucleo.activos where empresa_id = c.almacen_empresa_id and c.maquina is not null and lower(codigo) = lower(c.maquina) limit 1;
  if v_centro is null and v_maq is not null then v_centro := (select centro_id from nucleo.activos where id = v_maq); end if;
  v_extra := jsonb_strip_nulls(jsonb_build_object('consumo', c.id, 'se_lo_llevo', c.quien, 'nave', c.donde, 'grupo', c.grupo,
               'unidad', (select nombre from nucleo.empresas where id = c.empresa_id)));
  v_nota := coalesce(c.nota, 'Consumo'); v_mot := upper(nullif(trim(c.motivo), ''));
  v_punto := (cf->'reponer'->c.articulo_id::text->>c.donde)::uuid;
  if v_punto is not null and v_punto <> v_alm then
    select coalesce(sum(cantidad), 0) into v_hay from almacen.stock where articulo_id = c.articulo_id and almacen_id = v_punto;
    if v_hay > 0 then
      insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, nota, motivo, origen, extra)
      values (c.almacen_empresa_id, c.fecha, 'salida', c.articulo_id, v_punto, greatest(v_hay, c.cantidad), v_centro, case when v_maq is null then '{}'::uuid[] else array[v_maq] end,
              v_nota || case when c.cantidad > v_hay then ' · gastado todo lo repuesto' else ' · gastado lo que había' end, v_mot, 'consumo:' || c.id, v_extra);
    end if;
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, destino_id, cantidad, nota, origen, extra)
    values (c.almacen_empresa_id, c.fecha, 'traslado', c.articulo_id, v_alm, v_punto, c.cantidad, v_nota || ' · repuesto', 'consumo:' || c.id || ':repuesto', v_extra);
    return new;
  end if;
  insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, nota, motivo, origen, extra)
  values (c.almacen_empresa_id, c.fecha, 'salida', c.articulo_id, v_alm, c.cantidad, v_centro, case when v_maq is null then '{}'::uuid[] else array[v_maq] end, v_nota, v_mot, 'consumo:' || c.id, v_extra);
  return new;
end $$;

-- ===================================== limpieza: hornos, piezas y motivos =====================================
create table limpieza.hornos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  activo_id   uuid not null,
  maquina     text check (maquina is null or length(maquina) <= 60),   -- la máquina de la Fábrica a la que va su gasto
  origen      text,
  creado      timestamptz not null default now(),
  unique (empresa_id, id),
  unique (activo_id),
  foreign key (empresa_id, activo_id) references nucleo.activos(empresa_id, id)
);
comment on table limpieza.hornos is 'Máquinas de Limpieza que son hornos (se apuntan vaciados y cambios de piezas). maquina = código de la máquina de la Fábrica para el almacén.';
create table limpieza.horno_piezas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  horno_id    uuid not null,
  grupo       text not null check (length(trim(grupo)) between 1 and 60),
  articulo_id uuid not null references nucleo.articulos(id),
  cantidad    numeric not null default 1 check (cantidad > 0 and cantidad <= 50),
  marcada     boolean not null default true,      -- se marca sola al elegir el grupo
  orden       int not null default 0,
  origen      text,
  unique (horno_id, grupo, articulo_id),
  foreign key (empresa_id, horno_id) references limpieza.hornos(empresa_id, id) on delete cascade
);
comment on table limpieza.horno_piezas is 'Lo que lleva cada horno, por grupos («Cono», «Tolva»…): artículo del almacén y cuántos se cambian.';
create table limpieza.horno_motivos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  texto       text not null check (length(trim(texto)) between 1 and 80),
  codigo      text not null check (codigo ~ '^[A-ZÁÉÍÓÚÑ ]{2,30}$'),
  orden       int not null default 0,
  baja        timestamptz,
  unique (empresa_id, texto)
);
comment on table limpieza.horno_motivos is 'Por qué se cambia algo de un horno. codigo = lo que ve el almacén (ATASCO, ROTURA…), para las averías.';

create or replace function limpieza._horno_pieza_valida() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from nucleo.articulos a join nucleo.empresa_modulos m on m.empresa_id = a.empresa_id and m.modulo = 'almacen' where a.id = new.articulo_id)
  then raise exception 'ARTICULO_MAL'; end if;
  new.grupo := trim(new.grupo);
  return new;
end $$;
create trigger valida before insert or update on limpieza.horno_piezas for each row execute function limpieza._horno_pieza_valida();

-- lo hecho en un horno queda en el trabajo
alter table limpieza.trabajos add column accion text check (accion is null or length(accion) <= 200),
                              add column motivo text check (motivo is null or length(motivo) <= 80),
                              add column piezas jsonb check (piezas is null or (jsonb_typeof(piezas) = 'array' and jsonb_array_length(piezas) <= 40));
comment on column limpieza.trabajos.piezas is 'Piezas de horno cambiadas: [{articulo_id, cantidad, grupo}]. Se descuentan del almacén.';

-- registrar un vaciado o un cambio (p_id lo pone el móvil: si se manda dos veces sin red, no se repite)
create or replace function limpieza.registrar_horno(p_id uuid, p_empresa uuid, p_horno uuid, p_hecho text, p_fecha date, p_motivo text,
  p_nota text, p_minutos int, p_piezas jsonb default '[]', p_cuando timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h limpieza.hornos; yo uuid := limpieza.mi_persona(); f timestamptz; pz jsonb := '[]'; x jsonb; v_art uuid; v_cant numeric; v_cod text;
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) or yo is null then raise exception 'NO_PERMISO'; end if;
  if exists (select 1 from limpieza.trabajos where id = p_id) then return p_id; end if;
  select * into h from limpieza.hornos where id = p_horno and empresa_id = p_empresa;
  if h.id is null then raise exception 'HORNO_MAL'; end if;
  if coalesce(trim(p_hecho), '') = '' then raise exception 'FALTA_QUE: di qué se ha hecho'; end if;
  if p_minutos is null or p_minutos < 1 or p_minutos > 720 then raise exception 'TIEMPO_MAL'; end if;
  if p_fecha is not null and (p_fecha > current_date or p_fecha < current_date - 30) then raise exception 'FECHA_MAL'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_piezas, '[]')) loop
    v_art := (x->>'articulo_id')::uuid; v_cant := (x->>'cantidad')::numeric;
    if not exists (select 1 from limpieza.horno_piezas where horno_id = h.id and articulo_id = v_art) then raise exception 'PIEZA_MAL: esa pieza no es de este horno'; end if;
    if v_cant is null or v_cant <= 0 or v_cant > 50 then raise exception 'CANTIDAD_MAL'; end if;
    pz := pz || jsonb_build_array(jsonb_build_object('articulo_id', v_art, 'cantidad', v_cant, 'grupo', left(x->>'grupo', 60)));
  end loop;
  if jsonb_array_length(pz) > 0 and coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_MOTIVO: di por qué se ha cambiado'; end if;
  f := case when p_fecha is null or p_fecha = current_date then limpieza._cuando(p_cuando) else (p_fecha + time '12:00') at time zone 'Europe/Madrid' end;
  insert into limpieza.trabajos (id, empresa_id, fecha, clase, titulo, activo_id, estado, inicio, fin, minutos, hecho_por, asignados, nota, accion, motivo, piezas)
  values (p_id, p_empresa, (f at time zone 'Europe/Madrid')::date, 'suelto', left(trim(p_hecho) || ' · ' || (select codigo from nucleo.activos where id = h.activo_id), 120),
          h.activo_id, 'hecho', f - make_interval(mins => p_minutos), f, p_minutos, yo, array[yo], nullif(trim(coalesce(p_nota, '')), ''), left(trim(p_hecho), 200),
          nullif(trim(coalesce(p_motivo, '')), ''), case when jsonb_array_length(pz) > 0 then pz end);
  return p_id;
end $$;
revoke all on function limpieza.registrar_horno(uuid, uuid, uuid, text, date, text, text, int, jsonb, timestamptz) from public, anon;
grant execute on function limpieza.registrar_horno(uuid, uuid, uuid, text, date, text, text, int, jsonb, timestamptz) to authenticated;

-- el consumo de un trabajo: lo de la tarea (como antes) y, si es de un horno, cada pieza
create or replace function limpieza._trabajo_consumo() returns trigger language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos; ta limpieza.tareas; v_cant numeric; v_donde text; v_maq text; v_quien text; v_fecha date; x jsonb; v_cod text; v_sigue text[] := '{}'; o text;
begin
  if tg_op = 'DELETE' then
    perform nucleo.quitar_consumo('limpieza:trabajo:' || old.id); perform nucleo.quitar_consumos('limpieza:trabajo:' || old.id || ':'); return old;
  end if;
  t := new;
  if t.origen is not null then return new; end if;   -- copiado de la vieja: su salida viene en la copia del almacén
  v_quien := (select nombre from nucleo.personas where id = t.hecho_por);
  v_fecha := coalesce((t.fin at time zone 'Europe/Madrid')::date, t.fecha);
  -- 1) lo que gasta su tarea
  select * into ta from limpieza.tareas where id = t.tarea_id;
  v_cant := coalesce(ta.cantidad, t.material_cantidad);
  if t.estado <> 'hecho' or ta.articulo_id is null or v_cant is null then perform nucleo.quitar_consumo('limpieza:trabajo:' || t.id);
  else
    v_donde := (select nombre from nucleo.centros where id = coalesce(t.material_centro, (select centro_id from nucleo.activos where id = t.activo_id)));
    perform nucleo.apuntar_consumo('limpieza:trabajo:' || t.id, t.empresa_id, ta.articulo_id, v_cant, v_fecha,
      v_donde, (select codigo from nucleo.activos where id = t.activo_id), 'Limpieza: ' || t.titulo, v_quien);
  end if;
  -- 2) las piezas de horno cambiadas (una por artículo)
  if t.estado = 'hecho' and t.piezas is not null and jsonb_array_length(t.piezas) > 0 then
    v_maq := coalesce((select maquina from limpieza.hornos where activo_id = t.activo_id), (select codigo from nucleo.activos where id = t.activo_id));
    v_donde := (select c.nombre from nucleo.centros c join nucleo.activos a on a.centro_id = c.id where a.id = t.activo_id);
    v_cod := coalesce((select codigo from limpieza.horno_motivos where empresa_id = t.empresa_id and texto = t.motivo), upper(t.motivo));
    for x in select jsonb_build_object('articulo_id', e->>'articulo_id', 'cantidad', sum((e->>'cantidad')::numeric))
               from jsonb_array_elements(t.piezas) e group by e->>'articulo_id' loop
      o := 'limpieza:trabajo:' || t.id || ':' || (x->>'articulo_id');
      v_sigue := v_sigue || o;
      perform nucleo.apuntar_consumo(o, t.empresa_id, (x->>'articulo_id')::uuid, (x->>'cantidad')::numeric, v_fecha, v_donde, v_maq,
        'Horno ' || coalesce((select codigo from nucleo.activos where id = t.activo_id), '') || ': ' || coalesce(t.accion, t.titulo), v_quien, v_cod, 'horno:' || t.id);
    end loop;
  end if;
  perform nucleo.quitar_consumos('limpieza:trabajo:' || t.id || ':', v_sigue);
  return new;
end $$;
drop trigger consumo on limpieza.trabajos;
create trigger consumo after insert or update of estado, material_cantidad, material_centro, tarea_id, fin, titulo, piezas, motivo, accion or delete on limpieza.trabajos
  for each row execute function limpieza._trabajo_consumo();

-- ---------- seguridad ----------
alter table limpieza.hornos enable row level security;
alter table limpieza.horno_piezas enable row level security;
alter table limpieza.horno_motivos enable row level security;
grant select, insert, update, delete on limpieza.hornos, limpieza.horno_piezas, limpieza.horno_motivos to authenticated;
grant all on limpieza.hornos, limpieza.horno_piezas, limpieza.horno_motivos to service_role;
create policy ver on limpieza.hornos for select to authenticated using (nucleo.tiene_permiso('limpieza.trabajo.apuntar', empresa_id) or nucleo.tiene_permiso('limpieza.plan.ver', empresa_id) or nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
create policy ver on limpieza.horno_piezas for select to authenticated using (nucleo.tiene_permiso('limpieza.trabajo.apuntar', empresa_id) or nucleo.tiene_permiso('limpieza.plan.ver', empresa_id) or nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
create policy ver on limpieza.horno_motivos for select to authenticated using (nucleo.tiene_permiso('limpieza.trabajo.apuntar', empresa_id) or nucleo.tiene_permiso('limpieza.plan.ver', empresa_id) or nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
create policy editar on limpieza.hornos for all to authenticated using (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id)) with check (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
create policy editar on limpieza.horno_piezas for all to authenticated using (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id)) with check (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
create policy editar on limpieza.horno_motivos for all to authenticated using (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id)) with check (nucleo.tiene_permiso('limpieza.plan.editar', empresa_id));
select nucleo.activar_historial('limpieza.hornos');
select nucleo.activar_historial('limpieza.horno_piezas');
select nucleo.activar_historial('limpieza.horno_motivos');
revoke execute on function limpieza._horno_pieza_valida(), limpieza._trabajo_consumo(), almacen._consumo_a_salida() from public, anon, authenticated;
