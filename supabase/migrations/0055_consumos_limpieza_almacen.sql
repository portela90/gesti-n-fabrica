-- LO QUE GASTA LIMPIEZA DEL ALMACÉN (decidido por Cristian el 29/11, para el día del cambio; como el «consumo automático» de la app vieja).
-- Cada módulo solo depende del núcleo, así que el puente va por el núcleo:
--  · nucleo.consumos: lo que una unidad de trabajo gasta de un almacén (el de la unidad dueña del artículo). Lo escriben los módulos
--    (sus disparadores, con nucleo.apuntar_consumo / nucleo.quitar_consumo); nadie lo toca por la API. Una fila por origen.
--  · nucleo.articulos_para_consumo: los artículos de las unidades con almacén, para elegirlos en una tarea.
--  · Almacén: cada consumo es una salida (origen «consumo:<id>») del almacén que diga el ajuste «consumos» (o el principal del artículo,
--    o el general). «reponer» (p. ej. el Pistonwax): lo que había en el punto de esa nave se da por gastado y lo repuesto pasa del
--    almacén de origen al punto. Solo desde la fecha «desde» del ajuste (vacía = apagado): así lo que se prueba en paralelo no descuenta dos veces.
--  · Limpieza: las tareas con artículo descuentan al terminarse (cantidad fija o la que pone quien la hace, con la nave). Si deja de estar
--    hecho o se borra, se quita. Los trabajos copiados de la vieja (con origen) no descuentan: su salida ya viene en la copia del almacén.

-- ===================================== núcleo =====================================
create table nucleo.consumos (
  id                 uuid primary key default gen_random_uuid(),
  empresa_id         uuid not null references nucleo.empresas(id),      -- la que gasta
  almacen_empresa_id uuid not null references nucleo.empresas(id),      -- la dueña del artículo (y del almacén)
  articulo_id        uuid not null,
  cantidad           numeric not null check (cantidad > 0 and cantidad <= 100000),
  fecha              date not null,
  donde              text check (donde is null or length(donde) <= 120),   -- la nave, como la llama quien gasta
  maquina            text check (maquina is null or length(maquina) <= 60), -- el código de la máquina
  nota               text check (nota is null or length(nota) <= 500),
  quien              text check (quien is null or length(quien) <= 120),
  origen             text not null unique check (length(origen) <= 200),
  creado             timestamptz not null default now(),
  cambiado           timestamptz,
  foreign key (almacen_empresa_id, articulo_id) references nucleo.articulos(empresa_id, id)
);
comment on table nucleo.consumos is 'Lo que una unidad de trabajo gasta de un almacén (p. ej. Limpieza al cambiar un bidón). Lo escriben los módulos; el Almacén lo convierte en salidas.';
alter table nucleo.consumos enable row level security;
revoke all on nucleo.consumos from anon, authenticated;
grant all on nucleo.consumos to service_role;
select nucleo.activar_historial('nucleo.consumos');

create or replace function nucleo.apuntar_consumo(p_origen text, p_empresa uuid, p_articulo uuid, p_cantidad numeric, p_fecha date,
  p_donde text default null, p_maquina text default null, p_nota text default null, p_quien text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_dueña uuid := (select empresa_id from nucleo.articulos where id = p_articulo); v_id uuid;
begin
  if v_dueña is null then raise exception 'ARTICULO_NO_EXISTE'; end if;
  insert into nucleo.consumos as c (empresa_id, almacen_empresa_id, articulo_id, cantidad, fecha, donde, maquina, nota, quien, origen)
  values (p_empresa, v_dueña, p_articulo, p_cantidad, p_fecha, left(p_donde, 120), left(p_maquina, 60), left(p_nota, 500), left(p_quien, 120), p_origen)
  on conflict (origen) do update set articulo_id = excluded.articulo_id, almacen_empresa_id = excluded.almacen_empresa_id, cantidad = excluded.cantidad,
         fecha = excluded.fecha, donde = excluded.donde, maquina = excluded.maquina, nota = excluded.nota, quien = excluded.quien, cambiado = now()
   where (c.articulo_id, c.cantidad, c.fecha, c.donde, c.maquina, c.nota, c.quien) is distinct from
         (excluded.articulo_id, excluded.cantidad, excluded.fecha, excluded.donde, excluded.maquina, excluded.nota, excluded.quien)
  returning id into v_id;
  return v_id;
end $$;
create or replace function nucleo.quitar_consumo(p_origen text) returns void
language sql security definer set search_path = '' as $$ delete from nucleo.consumos where origen = p_origen; $$;
revoke all on function nucleo.apuntar_consumo(text, uuid, uuid, numeric, date, text, text, text, text) from public, anon, authenticated;
revoke all on function nucleo.quitar_consumo(text) from public, anon, authenticated;

-- los artículos que se pueden gastar desde una unidad: los de las unidades con almacén (solo nombre y unidad)
create or replace function nucleo.articulos_para_consumo(p_empresa uuid) returns table (id uuid, codigo text, nombre text, unidad text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.codigo, a.nombre, a.unidad from nucleo.articulos a
   where p_empresa in (select nucleo.mis_empresas()) and a.baja is null
     and exists (select 1 from nucleo.empresa_modulos m where m.empresa_id = a.empresa_id and m.modulo = 'almacen')
   order by a.nombre;
$$;
revoke all on function nucleo.articulos_para_consumo(uuid) from public, anon;
grant execute on function nucleo.articulos_para_consumo(uuid) to authenticated;

-- ===================================== almacén =====================================
-- ajuste «consumos»: desde cuándo, de qué almacén sale cada artículo y los puntos que se reponen por nave
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias', 'informes', 'aprobaciones', 'consumos') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias', 'informes', 'aprobaciones', 'consumos') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'informes' and jsonb_typeof(coalesce(p_valor->'personas', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'ronda' and jsonb_typeof(coalesce(p_valor->'pasos', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'recambios' and jsonb_typeof(coalesce(p_valor->'secciones', '[]')) <> 'array' then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'contenedores' and (jsonb_typeof(coalesce(p_valor->'largos', '[]')) <> 'array' or jsonb_typeof(coalesce(p_valor->'diametros', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_valor->'tipos', '[]')) <> 'array') then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'consumos' and (jsonb_typeof(coalesce(p_valor->'almacenes', '{}')) <> 'object' or jsonb_typeof(coalesce(p_valor->'reponer', '{}')) <> 'object'
     or (p_valor->>'desde' is not null and p_valor->>'desde' !~ '^\d{4}-\d\d-\d\d$')) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- cada consumo, su salida (o, si es de «reponer», lo gastado en el punto y el traslado de lo repuesto)
create or replace function almacen._consumo_a_salida() returns trigger language plpgsql security definer set search_path = '' as $$
declare c nucleo.consumos; cf jsonb; v_alm uuid; v_punto uuid; v_hay numeric; v_centro uuid; v_maq uuid; v_extra jsonb; v_nota text;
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
  v_extra := jsonb_strip_nulls(jsonb_build_object('consumo', c.id, 'se_lo_llevo', c.quien, 'nave', c.donde,
               'unidad', (select nombre from nucleo.empresas where id = c.empresa_id)));
  v_nota := coalesce(c.nota, 'Consumo');
  v_punto := (cf->'reponer'->c.articulo_id::text->>c.donde)::uuid;
  if v_punto is not null and v_punto <> v_alm then
    select coalesce(sum(cantidad), 0) into v_hay from almacen.stock where articulo_id = c.articulo_id and almacen_id = v_punto;
    if v_hay > 0 then
      insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, nota, origen, extra)
      values (c.almacen_empresa_id, c.fecha, 'salida', c.articulo_id, v_punto, greatest(v_hay, c.cantidad), v_centro, case when v_maq is null then '{}'::uuid[] else array[v_maq] end,
              v_nota || case when c.cantidad > v_hay then ' · gastado todo lo repuesto' else ' · gastado lo que había' end, 'consumo:' || c.id, v_extra);
    end if;
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, destino_id, cantidad, nota, origen, extra)
    values (c.almacen_empresa_id, c.fecha, 'traslado', c.articulo_id, v_alm, v_punto, c.cantidad, v_nota || ' · repuesto', 'consumo:' || c.id || ':repuesto', v_extra);
    return new;
  end if;
  insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, cantidad, centro_id, activos, nota, origen, extra)
  values (c.almacen_empresa_id, c.fecha, 'salida', c.articulo_id, v_alm, c.cantidad, v_centro, case when v_maq is null then '{}'::uuid[] else array[v_maq] end, v_nota, 'consumo:' || c.id, v_extra);
  return new;
end $$;
create trigger almacen_salida after insert or update or delete on nucleo.consumos for each row execute function almacen._consumo_a_salida();


-- ===================================== limpieza =====================================
-- cantidad y nave que pone quien hace una tarea de cantidad variable
alter table limpieza.trabajos add column material_cantidad numeric check (material_cantidad is null or (material_cantidad > 0 and material_cantidad <= 5000)),
                              add column material_centro uuid;
alter table limpieza.trabajos add foreign key (empresa_id, material_centro) references nucleo.centros(empresa_id, id);
comment on column limpieza.trabajos.material_cantidad is 'Lo gastado del almacén, cuando la tarea no tiene cantidad fija (lo pone quien la hace).';

-- el artículo de una tarea es de la unidad con almacén (no de la propia) y la cantidad puede ir vacía (la pone quien la hace)
do $$
declare r record;
begin
  for r in select conname from pg_constraint where conrelid = 'limpieza.tareas'::regclass
            and ((contype = 'f' and pg_get_constraintdef(oid) like '%(empresa_id, articulo_id)%')
              or (contype = 'c' and pg_get_constraintdef(oid) like '%articulo_id IS NULL) = (cantidad IS NULL)%')) loop
    execute format('alter table limpieza.tareas drop constraint %I', r.conname);
  end loop;
end $$;
alter table limpieza.tareas add constraint tareas_cantidad_con_articulo check (cantidad is null or articulo_id is not null);
-- el artículo de una tarea tiene que ser de una unidad con almacén
create or replace function limpieza._tarea_articulo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.articulo_id is not null and not exists (select 1 from nucleo.articulos a join nucleo.empresa_modulos m on m.empresa_id = a.empresa_id and m.modulo = 'almacen'
                                                  where a.id = new.articulo_id) then raise exception 'ARTICULO_MAL'; end if;
  return new;
end $$;
create trigger articulo before insert or update of articulo_id, cantidad on limpieza.tareas for each row execute function limpieza._tarea_articulo();

-- al terminar (o corregir) un trabajo con artículo: su consumo; si deja de estar hecho o se borra, se quita
create or replace function limpieza._trabajo_consumo() returns trigger language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos; ta limpieza.tareas; v_cant numeric; v_donde text;
begin
  if tg_op = 'DELETE' then perform nucleo.quitar_consumo('limpieza:trabajo:' || old.id); return old; end if;
  t := new;
  if t.origen is not null then return new; end if;   -- copiado de la vieja: su salida viene en la copia del almacén
  select * into ta from limpieza.tareas where id = t.tarea_id;
  v_cant := coalesce(ta.cantidad, t.material_cantidad);
  if t.estado <> 'hecho' or ta.articulo_id is null or v_cant is null then perform nucleo.quitar_consumo('limpieza:trabajo:' || t.id); return new; end if;
  v_donde := (select nombre from nucleo.centros where id = coalesce(t.material_centro, (select centro_id from nucleo.activos where id = t.activo_id)));
  perform nucleo.apuntar_consumo('limpieza:trabajo:' || t.id, t.empresa_id, ta.articulo_id, v_cant, coalesce((t.fin at time zone 'Europe/Madrid')::date, t.fecha),
    v_donde, (select codigo from nucleo.activos where id = t.activo_id), 'Limpieza: ' || t.titulo, (select nombre from nucleo.personas where id = t.hecho_por));
  return new;
end $$;
create trigger consumo after insert or update of estado, material_cantidad, material_centro, tarea_id, fin, titulo or delete on limpieza.trabajos
  for each row execute function limpieza._trabajo_consumo();

-- terminar con la cantidad y la nave (si la tarea no tiene cantidad fija, se piden)
drop function limpieza.terminar(uuid, int, jsonb, text, timestamptz);
create or replace function limpieza.terminar(p_trabajo uuid, p_minutos int, p_checklist jsonb default '[]',
                                             p_nota text default null, p_cuando timestamptz default null,
                                             p_cantidad numeric default null, p_centro uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos := limpieza._mio_para_apuntar(p_trabajo);
        pts jsonb := limpieza.puntos(p_trabajo); r jsonb := '[]'::jsonb; i int; p jsonb; x jsonb; v jsonb; c timestamptz := limpieza._cuando(p_cuando); m int;
begin
  if p_minutos is null or p_minutos < 1 or p_minutos > 720 then raise exception 'TIEMPO_MAL'; end if;
  if jsonb_typeof(coalesce(p_checklist, '[]')) <> 'array' or jsonb_array_length(coalesce(p_checklist, '[]')) <> jsonb_array_length(pts) then
    raise exception 'CHECKLIST_MAL: faltan puntos por contestar';
  end if;
  for i in 0 .. jsonb_array_length(pts) - 1 loop
    p := pts -> i; x := p_checklist -> i; v := x -> 'valor';
    if p ->> 'tipo' = 'ok' then
      if v is null or v #>> '{}' not in ('bien', 'mal') then raise exception 'CHECKLIST_MAL: «%» sin contestar', p ->> 'texto'; end if;
      if v #>> '{}' = 'mal' and coalesce((p ->> 'foto_si_mal')::boolean, false)
         and coalesce(x ->> 'foto', '') not like t.empresa_id || '/trabajos/' || t.id || '/%' then
        raise exception 'FOTO_FALTA: «%» está mal y necesita foto', p ->> 'texto';
      end if;
    else
      if v is null or jsonb_typeof(v) <> 'number' then raise exception 'CHECKLIST_MAL: «%» sin número', p ->> 'texto'; end if;
    end if;
    r := r || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('plantilla', p ->> 'plantilla', 'texto', p ->> 'texto', 'tipo', p ->> 'tipo',
           'minimo', p -> 'minimo', 'valor', v, 'foto', nullif(x ->> 'foto', ''),
           'bajo_minimo', case when p ->> 'tipo' = 'num' and jsonb_typeof(p -> 'minimo') = 'number' then (v)::numeric < (p ->> 'minimo')::numeric end)));
  end loop;
  -- material de cantidad variable: la cantidad y la nave
  if exists (select 1 from limpieza.tareas ta where ta.id = t.tarea_id and ta.articulo_id is not null and ta.cantidad is null) then
    if p_cantidad is null or p_cantidad <= 0 or p_cantidad > 5000 then raise exception 'CANTIDAD_MAL: pon cuánto has gastado'; end if;
    if p_centro is null or not exists (select 1 from nucleo.centros where id = p_centro and empresa_id = t.empresa_id) then raise exception 'NAVE_MAL: elige la nave'; end if;
  end if;
  m := case when t.minutos_est is not null then greatest(p_minutos, t.minutos_est) else p_minutos end;
  update limpieza.trabajos set estado = 'hecho', fin = c, minutos = m, tiempo_auto = (t.minutos_est is not null and p_minutos < t.minutos_est),
         inicio = coalesce(t.inicio, c - make_interval(mins => m)), pausa_desde = null, hecho_por = limpieza.mi_persona(),
         checklist = r, nota = coalesce(nullif(trim(coalesce(p_nota, '')), ''), t.nota),
         material_cantidad = coalesce(p_cantidad, t.material_cantidad), material_centro = coalesce(p_centro, t.material_centro)
   where id = p_trabajo;
end $$;

-- Mi día: lo que gasta cada trabajo (para pedir la cantidad al terminar)
create or replace function limpieza.mi_dia(p_empresa uuid, p_fecha date) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not (nucleo.tiene_permiso('limpieza.trabajo.ver', p_empresa) or nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa)) then
    raise exception 'NO_PERMISO';
  end if;
  perform limpieza.generar_dia(p_empresa, p_fecha);
  return coalesce((
    select jsonb_agg(to_jsonb(t) || jsonb_build_object(
             'atrasado', t.fecha < p_fecha,
             'nombres', (select coalesce(jsonb_agg(p.nombre order by p.nombre), '[]'::jsonb) from nucleo.personas p where p.id = any(t.asignados)),
             'hecho_por_nombre', (select p.nombre from nucleo.personas p where p.id = t.hecho_por),
             'maquina', (select a.codigo from nucleo.activos a where a.id = t.activo_id),
             'zona', (select u.nombre from nucleo.ubicaciones u where u.id = t.ubicacion_id),
             'turno', (select x.nombre from nucleo.turnos x where x.id = t.turno_id),
             'mio', limpieza.es_mio(t),
             'puedo', limpieza.puedo_apuntar(t),
             'material', (select jsonb_build_object('articulo', ar.nombre, 'unidad', ar.unidad, 'cantidad', ta.cantidad)
                            from limpieza.tareas ta join nucleo.articulos ar on ar.id = ta.articulo_id where ta.id = t.tarea_id))
           order by t.estado = 'hecho', t.fecha, t.titulo)
      from limpieza.trabajos t
     where t.empresa_id = p_empresa and limpieza.puedo_ver(t)
       and (t.fecha = p_fecha
            or (t.clase <> 'fija' and t.estado <> 'hecho' and t.fecha < p_fecha and p_fecha >= current_date - 1)
            or (t.estado = 'hecho' and t.fecha < p_fecha and (t.fin at time zone 'UTC')::date between p_fecha - 1 and p_fecha and t.clase <> 'fija'))),
    '[]'::jsonb);
end $$;
revoke all on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid) from public, anon;
grant execute on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid) to authenticated;
revoke execute on function limpieza._trabajo_consumo(), limpieza._tarea_articulo(), almacen._consumo_a_salida() from public, anon, authenticated;
