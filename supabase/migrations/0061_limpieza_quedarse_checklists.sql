-- LIMPIEZA: PEDIR QUEDARSE, AVISO DE FIN DE JORNADA Y CHECKLISTS CON «NO APLICA» Y PUNTOS DE TEXTO (29/11, parte 2 del cotejo).
-- Como en la app vieja:
--  · «¿Necesitas quedarte?»: el operario pide +30, +60, +90 o +120 min para un trabajo suyo, con el porqué y una foto de cómo está
--    (obligatoria). Le llega un aviso al jefe (permiso nuevo limpieza.quedarse.responder: el administrador, decidido el 14/11).
--    El jefe contesta «Sí, que se quede» o «No, mañana» con un mensaje; al trabajador le llega el aviso y lo ve al abrir la app.
--  · El «sí» se apunta solo como hora extra de ese día, con el trabajo y el motivo. Para no tocar tablas de otro módulo va por el núcleo:
--    nucleo.horas_extra (como nucleo.consumos); Personal lo pasa a «Horas del día» (extra a mano + nota).
--  · limpieza.mi_jornada: a qué hora acaba hoy la jornada de quien entra (su horario del núcleo; si hoy falta o es festivo, nada).
--    Con eso la app avisa «Se acaba tu jornada» (quedan 30 min o el trabajo no da tiempo).
--  · Checklists: «No aplica» en los puntos bien/mal y de número, y puntos de texto (opcionales), en la de terminar un trabajo y en la del encargado.

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('limpieza.quedarse.responder', 'limpieza', 'Contestar a quien pide quedarse más tiempo (y apuntarle la hora extra)')
on conflict (codigo) do nothing;

-- ---------- horas extra en el núcleo (de cualquier módulo hacia Personal) ----------
create table nucleo.horas_extra (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  persona_id  uuid not null,
  fecha       date not null,
  horas       numeric(4,2) not null check (horas > 0 and horas <= 12),
  motivo      text not null check (length(motivo) between 1 and 300),
  origen      text not null unique check (length(origen) <= 200),
  creado      timestamptz not null default now(),
  foreign key (empresa_id, persona_id) references nucleo.personas(empresa_id, id)
);
comment on table nucleo.horas_extra is 'Horas extra que apunta un módulo (p. ej. Limpieza al decir «sí, que se quede»). Personal las pasa a «Horas del día». Solo se añaden.';
alter table nucleo.horas_extra enable row level security;
revoke all on nucleo.horas_extra from anon, authenticated;
grant all on nucleo.horas_extra to service_role;
select nucleo.activar_historial('nucleo.horas_extra');

-- Personal: cada hora extra del núcleo se suma a «Horas del día» de esa persona (extra a mano, con el motivo en la nota)
create or replace function personal._extra_a_horas() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into personal.horas_dia (empresa_id, persona_id, fecha, extra_mano, nota, origen)
  values (new.empresa_id, new.persona_id, new.fecha, new.horas, left(new.motivo, 500), new.origen)
  on conflict (empresa_id, persona_id, fecha) do update
    set extra_mano = least(24, coalesce(personal.horas_dia.extra_mano, 0) + excluded.extra_mano),
        nota = left(concat_ws(' · ', personal.horas_dia.nota, excluded.nota), 500);
  return null;
end $$;
create trigger a_horas after insert on nucleo.horas_extra for each row execute function personal._extra_a_horas();
revoke all on function personal._extra_a_horas() from public, anon, authenticated;

-- ---------- peticiones para quedarse ----------
create table limpieza.quedarse (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  trabajo_id     uuid references limpieza.trabajos(id) on delete set null,
  titulo         text not null,
  fecha          date not null default current_date,
  persona_id     uuid not null,
  minutos        int not null check (minutos in (30, 60, 90, 120)),
  motivo         text not null check (length(motivo) between 1 and 500),
  foto           text not null check (length(foto) <= 300),
  urgente        boolean not null default false,
  estado         text not null default 'pendiente' check (estado in ('pendiente', 'si', 'no')),
  respuesta      text check (respuesta is null or length(respuesta) <= 300),
  respondido     timestamptz,
  respondido_por uuid,
  creado         timestamptz not null default now(),
  foreign key (empresa_id, persona_id) references nucleo.personas(empresa_id, id)
);
comment on table limpieza.quedarse is 'Peticiones para quedarse más tiempo a terminar un trabajo: las contesta el jefe; el sí se apunta como hora extra.';
create index on limpieza.quedarse (empresa_id, fecha);
alter table limpieza.quedarse enable row level security;
grant select on limpieza.quedarse to authenticated;
grant all on limpieza.quedarse to service_role;
create policy ver on limpieza.quedarse for select to authenticated
  using (nucleo.tiene_permiso('limpieza.quedarse.responder', empresa_id) or persona_id = limpieza.mi_persona());
select nucleo.activar_historial('limpieza.quedarse');

-- a qué hora acaba hoy mi jornada (su horario: {"lunes": [["08:00","13:00"],["14:00","16:00"]], …})
create or replace function limpieza.mi_jornada(p_empresa uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p.id is null or nucleo.ausencia(p.id, (now() at time zone 'Europe/Madrid')::date) is not null then null
              else (select jsonb_build_object('fin', max(t ->> 1), 'tramos', jsonb_agg(t))
                      from jsonb_array_elements(coalesce(p.horario -> nucleo.nombre_dia(extract(dow from (now() at time zone 'Europe/Madrid'))::int), '[]')) t
                    having count(*) > 0) end
    from (select 1) uno left join nucleo.personas p on p.id = limpieza.mi_persona() and p.empresa_id = p_empresa
$$;

create or replace function limpieza.quedarse_lista(p_empresa uuid, p_fecha date default current_date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(q) || jsonb_build_object(
           'nombre', (select nombre from nucleo.personas where id = q.persona_id),
           'lugar', (select coalesce(a.codigo, t.lugar) from limpieza.trabajos t left join nucleo.activos a on a.id = t.activo_id where t.id = q.trabajo_id),
           'respondido_por_nombre', (select p.nombre from nucleo.usuarios u join nucleo.personas p on p.id = u.persona_id where u.id = q.respondido_por))
         order by q.estado <> 'pendiente', q.creado desc), '[]')
    from limpieza.quedarse q
   where q.empresa_id = p_empresa and q.fecha = p_fecha
     and (nucleo.tiene_permiso('limpieza.quedarse.responder', p_empresa) or q.persona_id = limpieza.mi_persona())
$$;

create or replace function limpieza.pedir_quedarse(p_trabajo uuid, p_minutos int, p_motivo text, p_foto text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos; yo uuid := limpieza.mi_persona(); nuevo uuid; quien text;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found or yo is null or not limpieza.puedo_apuntar(t) then raise exception 'NO_PERMISO'; end if;
  if t.estado = 'hecho' then raise exception 'YA_HECHO'; end if;
  if t.fecha > current_date then raise exception 'FECHA_MAL'; end if;
  if p_minutos is null or p_minutos not in (30, 60, 90, 120) then raise exception 'TIEMPO_MAL'; end if;
  if length(trim(coalesce(p_motivo, ''))) not between 1 and 500 then raise exception 'FALTA_MOTIVO: escribe por qué hace falta hoy'; end if;
  if coalesce(p_foto, '') not like t.empresa_id || '/trabajos/' || t.id || '/%' or length(p_foto) > 300 then raise exception 'FOTO_FALTA: haz una foto de cómo está'; end if;
  if exists (select 1 from limpieza.quedarse where trabajo_id = t.id and persona_id = yo and fecha = current_date and estado in ('pendiente', 'si')) then
    raise exception 'YA_PEDIDO';
  end if;
  insert into limpieza.quedarse (empresa_id, trabajo_id, titulo, persona_id, minutos, motivo, foto, urgente)
  values (t.empresa_id, t.id, t.titulo, yo, p_minutos, trim(p_motivo), p_foto, t.urgente) returning id into nuevo;
  if not t.fotos @> jsonb_build_array(jsonb_build_object('ruta', p_foto)) then
    update limpieza.trabajos set fotos = fotos || jsonb_build_array(jsonb_build_object('ruta', p_foto, 'momento', 'trabajo', 'en', now(), 'por', yo)) where id = t.id;
  end if;
  quien := (select nombre from nucleo.personas where id = yo);
  perform nucleo.notificar(t.empresa_id, nucleo.usuarios_con_permiso('limpieza.quedarse.responder', t.empresa_id),
    quien || ' pide quedarse +' || p_minutos || ' min', t.titulo || ' · ' || left(trim(p_motivo), 150), '/m/limpieza/hoy', 'quedarse-' || nuevo, t.urgente);
  return nuevo;
end $$;

create or replace function limpieza.responder_quedarse(p_id uuid, p_si boolean, p_nota text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare q limpieza.quedarse;
begin
  select * into q from limpieza.quedarse where id = p_id for update;
  if not found or not nucleo.tiene_permiso('limpieza.quedarse.responder', q.empresa_id) then raise exception 'NO_PERMISO'; end if;
  if q.estado <> 'pendiente' then raise exception 'YA_RESPONDIDA'; end if;
  if p_si is null then raise exception 'DATOS_MAL'; end if;
  update limpieza.quedarse set estado = case when p_si then 'si' else 'no' end, respuesta = nullif(left(trim(coalesce(p_nota, '')), 300), ''),
         respondido = now(), respondido_por = auth.uid() where id = p_id;
  if p_si then
    insert into nucleo.horas_extra (empresa_id, persona_id, fecha, horas, motivo, origen)
    values (q.empresa_id, q.persona_id, q.fecha, round(q.minutos / 60.0, 2), left('Quedarse: ' || q.titulo || ' · ' || q.motivo, 300), 'limpieza:quedarse:' || q.id);
  end if;
  perform nucleo.notificar(q.empresa_id, nucleo.usuarios_de_personas(array[q.persona_id]),
    case when p_si then 'Puedes quedarte +' || q.minutos || ' min' else 'No hace falta quedarse: se deja para mañana' end,
    q.titulo || coalesce(' · ' || nullif(trim(coalesce(p_nota, '')), ''), ''), '/m/limpieza', 'quedarse-' || q.id);
end $$;

revoke all on function limpieza.mi_jornada(uuid), limpieza.quedarse_lista(uuid, date), limpieza.pedir_quedarse(uuid, int, text, text),
  limpieza.responder_quedarse(uuid, boolean, text) from public, anon;
grant execute on function limpieza.mi_jornada(uuid), limpieza.quedarse_lista(uuid, date), limpieza.pedir_quedarse(uuid, int, text, text),
  limpieza.responder_quedarse(uuid, boolean, text) to authenticated;

-- ---------- checklists: puntos de texto y «No aplica» ----------
create or replace function limpieza._plantilla_valida() returns trigger language plpgsql set search_path = '' as $$
declare p jsonb;
begin
  for p in select * from jsonb_array_elements(new.puntos) loop
    if jsonb_typeof(p) <> 'object'
       or jsonb_typeof(p -> 'texto') is distinct from 'string' or length(trim(p ->> 'texto')) not between 1 and 200
       or coalesce(p ->> 'tipo', '') not in ('ok', 'num', 'texto')
       or (p ? 'minimo' and jsonb_typeof(p -> 'minimo') not in ('number', 'null'))
       or (p ? 'ayuda' and jsonb_typeof(p -> 'ayuda') not in ('string', 'null'))
       or length(coalesce(p ->> 'ayuda', '')) > 300
       or (p ? 'foto_si_mal' and jsonb_typeof(p -> 'foto_si_mal') <> 'boolean') then
      raise exception 'PUNTO_MAL: cada punto necesita texto (hasta 200 letras) y tipo ok, num o texto';
    end if;
  end loop;
  if exists (select 1 from jsonb_object_keys(new.aplica) k where k not in ('codigos', 'excluir', 'tareas'))
     or (new.aplica ? 'codigos' and jsonb_typeof(new.aplica -> 'codigos') <> 'string')
     or (new.aplica ? 'excluir' and jsonb_typeof(new.aplica -> 'excluir') <> 'string')
     or (new.aplica ? 'tareas' and jsonb_typeof(new.aplica -> 'tareas') <> 'array') then
    raise exception 'APLICA_MAL';
  end if;
  if new.cuando = 'encargado' then new.aplica := '{}'::jsonb; end if;
  return new;
end $$;

-- terminar: igual que en 0058, con «na» en los puntos bien/mal y de número, y los de texto opcionales
create or replace function limpieza.terminar(p_trabajo uuid, p_minutos int, p_checklist jsonb default '[]',
                                             p_nota text default null, p_cuando timestamptz default null,
                                             p_cantidad numeric default null, p_centro uuid default null, p_piezas jsonb default null,
                                             p_cambios text[] default null, p_motivo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos := limpieza._mio_para_apuntar(p_trabajo);
        pts jsonb := limpieza.puntos(p_trabajo); r jsonb := '[]'::jsonb; i int; p jsonb; x jsonb; v jsonb; c timestamptz := limpieza._cuando(p_cuando); m int; pz jsonb; acc text; mot text;
begin
  if p_minutos is null or p_minutos < 1 or p_minutos > 720 then raise exception 'TIEMPO_MAL'; end if;
  if jsonb_typeof(coalesce(p_checklist, '[]')) <> 'array' or jsonb_array_length(coalesce(p_checklist, '[]')) <> jsonb_array_length(pts) then
    raise exception 'CHECKLIST_MAL: faltan puntos por contestar';
  end if;
  for i in 0 .. jsonb_array_length(pts) - 1 loop
    p := pts -> i; x := p_checklist -> i; v := x -> 'valor';
    if p ->> 'tipo' = 'ok' then
      if v is null or v #>> '{}' not in ('bien', 'mal', 'na') then raise exception 'CHECKLIST_MAL: «%» sin contestar', p ->> 'texto'; end if;
      if v #>> '{}' = 'mal' and coalesce((p ->> 'foto_si_mal')::boolean, false)
         and coalesce(x ->> 'foto', '') not like t.empresa_id || '/trabajos/' || t.id || '/%' then
        raise exception 'FOTO_FALTA: «%» está mal y necesita foto', p ->> 'texto';
      end if;
    elsif p ->> 'tipo' = 'texto' then   -- de texto: opcional
      if v is not null and jsonb_typeof(v) not in ('string', 'null') then raise exception 'CHECKLIST_MAL: «%»', p ->> 'texto'; end if;
      v := to_jsonb(nullif(left(trim(coalesce(v #>> '{}', '')), 500), ''));
    else
      if v is null or (jsonb_typeof(v) <> 'number' and v #>> '{}' is distinct from 'na') then raise exception 'CHECKLIST_MAL: «%» sin número', p ->> 'texto'; end if;
    end if;
    r := r || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('plantilla', p ->> 'plantilla', 'texto', p ->> 'texto', 'tipo', p ->> 'tipo',
           'minimo', p -> 'minimo', 'valor', v, 'foto', nullif(x ->> 'foto', ''),
           'bajo_minimo', case when p ->> 'tipo' = 'num' and jsonb_typeof(p -> 'minimo') = 'number' and jsonb_typeof(v) = 'number' then (v)::numeric < (p ->> 'minimo')::numeric end)));
  end loop;
  -- material de cantidad variable: la cantidad y la nave
  if exists (select 1 from limpieza.tareas ta where ta.id = t.tarea_id and ta.articulo_id is not null and ta.cantidad is null) then
    if p_cantidad is null or p_cantidad <= 0 or p_cantidad > 5000 then raise exception 'CANTIDAD_MAL: pon cuánto has gastado'; end if;
    if p_centro is null or not exists (select 1 from nucleo.centros where id = p_centro and empresa_id = t.empresa_id) then raise exception 'NAVE_MAL: elige la nave'; end if;
  end if;
  -- piezas de horno de la OT: lo que de verdad se ha cambiado (se desmarca lo que no)
  if p_piezas is not null then
    if jsonb_typeof(p_piezas) <> 'array' then raise exception 'PIEZAS_MAL'; end if;
    for x in select * from jsonb_array_elements(p_piezas) loop
      if not exists (select 1 from jsonb_array_elements(coalesce(t.piezas, '[]')) e where e->>'articulo_id' = x->>'articulo_id')
         and not exists (select 1 from limpieza.horno_piezas hp join limpieza.hornos h on h.id = hp.horno_id where h.activo_id = t.activo_id and hp.articulo_id::text = x->>'articulo_id')
      then raise exception 'PIEZA_MAL: esa pieza no es de este horno'; end if;
      if coalesce((x->>'cantidad')::numeric, 0) <= 0 or (x->>'cantidad')::numeric > 50 then raise exception 'CANTIDAD_MAL'; end if;
    end loop;
    pz := (select jsonb_agg(jsonb_build_object('articulo_id', y->>'articulo_id', 'cantidad', (y->>'cantidad')::numeric, 'grupo', left(y->>'grupo', 60))) from jsonb_array_elements(p_piezas) y);
  else pz := t.piezas;
  end if;
  -- lo cambiado en el horno durante este trabajo
  if coalesce(cardinality(p_cambios), 0) > 0 then
    if not exists (select 1 from limpieza.hornos where activo_id = t.activo_id) then raise exception 'NO_ES_HORNO'; end if;
    if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_MOTIVO: di por qué se ha cambiado'; end if;
    acc := left(array_to_string(string_to_array(coalesce(t.accion, 'Limpieza'), ' + ')
             || array(select x2 from unnest(p_cambios) with ordinality u(x2, n) where length(trim(x2)) between 1 and 60
                       and not (x2 = any(string_to_array(coalesce(t.accion, 'Limpieza'), ' + '))) order by n), ' + '), 200);
    mot := left(trim(p_motivo), 80);
  else acc := t.accion; mot := t.motivo;
  end if;
  m := case when t.minutos_est is not null then greatest(p_minutos, t.minutos_est) else p_minutos end;
  update limpieza.trabajos set estado = 'hecho', fin = c, minutos = m, tiempo_auto = (t.minutos_est is not null and p_minutos < t.minutos_est),
         inicio = coalesce(t.inicio, c - make_interval(mins => m)), pausa_desde = null, hecho_por = limpieza.mi_persona(),
         checklist = r, nota = coalesce(nullif(trim(coalesce(p_nota, '')), ''), t.nota),
         material_cantidad = coalesce(p_cantidad, t.material_cantidad), material_centro = coalesce(p_centro, t.material_centro), piezas = pz, accion = acc, motivo = mot
   where id = p_trabajo;
end $$;

revoke all on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text) from public, anon;
grant execute on function limpieza.terminar(uuid, int, jsonb, text, timestamptz, numeric, uuid, jsonb, text[], text) to authenticated;

-- la checklist del encargado: igual que en 0029, con «na» y los de texto (estado «texto», lo escrito en la nota; opcionales)
create or replace function limpieza.guardar_revision(p_empresa uuid, p_fecha date, p_items jsonb, p_nota text, p_cerrar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r limpieza.revisiones; it jsonb; pt jsonb; pts jsonb;
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.repartir', p_empresa) or limpieza.mi_equipo(p_empresa) is not null then raise exception 'NO_PERMISO'; end if;
  if p_fecha is null or p_fecha < current_date - 7 or p_fecha > current_date then raise exception 'FECHA_MAL'; end if;
  if jsonb_typeof(coalesce(p_items, '[]')) <> 'array' or jsonb_array_length(coalesce(p_items, '[]')) > 200 or length(p_items::text) > 200000 then raise exception 'CHECKLIST_MAL'; end if;
  select * into r from limpieza.revisiones where empresa_id = p_empresa and fecha = p_fecha for update;
  if found and r.cerrado is not null and not nucleo.tiene_permiso('limpieza.plan.editar', p_empresa) then raise exception 'YA_CERRADA'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    if coalesce(it ->> 'estado', '') not in ('bien', 'mal', 'na', 'texto') or coalesce(it ->> 'texto', '') = '' then raise exception 'CHECKLIST_MAL'; end if;
    if it ->> 'foto' is not null and (it ->> 'foto') not like p_empresa || '/revisiones/' || p_fecha || '/%' then raise exception 'FOTO_MAL'; end if;
  end loop;
  if coalesce(p_cerrar, false) then
    pts := limpieza.puntos_encargado(p_empresa);
    for pt in select * from jsonb_array_elements(pts) loop
      continue when pt ->> 'tipo' = 'texto';   -- los de texto son opcionales
      select x into it from jsonb_array_elements(p_items) x where x ->> 'plantilla' = pt ->> 'plantilla' and x ->> 'texto' = pt ->> 'texto' limit 1;
      if it is null then raise exception 'FALTA_PUNTO: %', pt ->> 'texto'; end if;
      if it ->> 'estado' = 'mal' and coalesce(pt ->> 'tipo', 'ok') = 'ok' and coalesce(trim(it ->> 'nota'), '') = '' and it ->> 'foto' is null then
        raise exception 'FALTA_EXPLICAR: %', pt ->> 'texto';
      end if;
      if it ->> 'estado' = 'mal' and coalesce((pt ->> 'foto_si_mal')::boolean, false) and it ->> 'foto' is null then raise exception 'FOTO_FALTA: %', pt ->> 'texto'; end if;
    end loop;
  end if;
  insert into limpieza.revisiones (empresa_id, fecha, items, nota, hecho_por, cerrado)
  values (p_empresa, p_fecha, coalesce(p_items, '[]'), nullif(trim(coalesce(p_nota, '')), ''), auth.uid(), case when p_cerrar then now() end)
  on conflict (empresa_id, fecha) do update set items = excluded.items, nota = excluded.nota, hecho_por = excluded.hecho_por,
     cerrado = case when p_cerrar then now() else limpieza.revisiones.cerrado end, actualizado = now();
end $$;
