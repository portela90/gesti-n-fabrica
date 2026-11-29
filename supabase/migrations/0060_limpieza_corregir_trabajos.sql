-- LIMPIEZA: CORREGIR Y ABRIR TRABAJOS COMO EN LA APP VIEJA (pedido por Cristian el 29/11, tras el cotejo de Limpieza).
-- Las mismas reglas que la vieja (ot_mia_editar, ot_mia_borrar, ot_borrar, tiempo_corregir, estado_ot → pendiente):
--  · Corregir (título, dónde, detalles, urgente): quien lo abrió, el mismo día o el siguiente y sin terminar; el encargado
--    (limpieza.trabajo.corregir, de su equipo) sin terminar, y además el día; el jefe (permiso nuevo limpieza.trabajo.editar) todo y siempre:
--    zona, máquina, tiempo previsto y turno.
--  · Quitar: quien lo abrió (mismo día o el siguiente, sin terminar) o el jefe. Una tarea fija quitada de un día no vuelve a salir ese día.
--    Lo que gastó del almacén se devuelve solo; sus incidencias se quedan (sin el trabajo).
--  · Reabrir un trabajo hecho: vuelve a «por hacer» y se borran las horas; lo que descontó del almacén se devuelve (al terminarlo otra vez, se vuelve a apuntar).
--    Quien puede apuntarlo (el operario, hasta el día siguiente) o el encargado / el jefe.
--  · Corregir el tiempo de un trabajo hecho: quien lo hizo o el jefe (de 1 min a 12 h).
--  · Abrir un trabajo con dónde, zona, detalles, urgente y para otro día (quien reparte: hasta 60 días). Si parece un problema (los
--    temas de las incidencias: derrame, fuga…) y no dice dónde, no deja: «pon dónde es».
--  · Lo urgente sale el primero.

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('limpieza.trabajo.editar', 'limpieza', 'Editar o quitar cualquier trabajo (también los hechos) y corregir su tiempo')
on conflict (codigo) do nothing;
-- (el administrador lo tiene por su «*»; el encargado no: corrige con limpieza.trabajo.corregir)

-- ---------- tareas fijas quitadas de un día ----------
create table limpieza.fijas_quitadas (
  empresa_id  uuid not null references nucleo.empresas(id),
  tarea_id    uuid not null,
  fecha       date not null,
  titulo      text,
  quitado     timestamptz not null default now(),
  quitado_por uuid default auth.uid(),
  primary key (tarea_id, fecha),
  foreign key (empresa_id, tarea_id) references limpieza.tareas(empresa_id, id)
);
comment on table limpieza.fijas_quitadas is 'Tareas fijas quitadas de un día concreto: ese día ya no se generan.';
alter table limpieza.fijas_quitadas enable row level security;
grant select on limpieza.fijas_quitadas to authenticated;
grant all on limpieza.fijas_quitadas to service_role;
create policy ver on limpieza.fijas_quitadas for select to authenticated
  using (nucleo.tiene_permiso('limpieza.trabajo.ver', empresa_id) or nucleo.tiene_permiso('limpieza.plan.ver', empresa_id));
select nucleo.activar_historial('limpieza.fijas_quitadas');

create or replace function limpieza.generar_dia(p_empresa uuid, p_fecha date) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_fecha < current_date - 1 then return 0; end if;
  insert into limpieza.trabajos (empresa_id, fecha, clase, tarea_id, titulo, descripcion, lugar, ubicacion_id, activo_id, minutos_est,
                                 equipo_id, turno_id, asignados, todo_equipo, creado_por)
  select t.empresa_id, p_fecha, 'fija', t.id, t.titulo, t.descripcion, t.lugar, t.ubicacion_id, t.activo_id, t.minutos_est,
         t.equipo_id, t.turno_id, t.asignados, t.todo_equipo, null
    from limpieza.tareas t
   where t.empresa_id = p_empresa and t.clase = 'fija' and t.baja is null and extract(dow from p_fecha)::int = any(t.dias)
     and limpieza._fija_sale(t, p_fecha)
     and not exists (select 1 from limpieza.fijas_quitadas q where q.tarea_id = t.id and q.fecha = p_fecha)
  on conflict (tarea_id, fecha) where clase = 'fija' do nothing;
  get diagnostics n = row_count;
  if p_fecha between current_date - 1 and current_date + 1 then
    perform limpieza._aplicar_ausencias(p_empresa, p_fecha);
    if p_fecha <= current_date and not exists (select 1 from limpieza.repartos r where r.empresa_id = p_empresa and r.fecha = p_fecha) then
      insert into limpieza.repartos (empresa_id, fecha) values (p_empresa, p_fecha) on conflict do nothing;
      perform limpieza._repartir_lo_que_queda(p_empresa, p_fecha);
    end if;
  end if;
  return n;
end $$;

-- ---------- qué puedo hacer con un trabajo ----------
create or replace function limpieza._puedo(t limpieza.trabajos) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare jefe boolean := nucleo.tiene_permiso('limpieza.trabajo.editar', t.empresa_id);
        enc boolean := nucleo.tiene_permiso('limpieza.trabajo.corregir', t.empresa_id) and limpieza._de_mi_equipo(t);
        abri boolean := t.creado_por = auth.uid() and t.fecha >= current_date - 1 and t.estado <> 'hecho'
                        and nucleo.tiene_permiso('limpieza.trabajo.apuntar', t.empresa_id);
        yo uuid := limpieza.mi_persona();
begin
  return jsonb_build_object(
    'corregir', jefe or abri or (enc and t.estado <> 'hecho'),
    'dia', (jefe or enc) and t.estado <> 'hecho' and t.clase <> 'fija',
    'todo', jefe,
    'quitar', jefe or abri,
    'reabrir', t.estado = 'hecho' and (jefe or enc or (limpieza.puedo_apuntar(t) and (t.fin at time zone 'Europe/Madrid')::date >= current_date - 1)),
    'tiempo', t.estado = 'hecho' and (jefe or (yo is not null and t.hecho_por = yo)));
end $$;

-- ---------- corregir ----------
-- p: {titulo, lugar, descripcion, urgente, fecha, ubicacion_id, activo_id, minutos_est, turno_id}
create or replace function limpieza.corregir_trabajo(p_trabajo uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos; pu jsonb; f date; v_lugar text := nullif(left(trim(coalesce(p->>'lugar', '')), 120), '');
        v_ubi uuid; v_act uuid; v_min int; v_turno uuid;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found then raise exception 'NO_PERMISO'; end if;
  pu := limpieza._puedo(t);
  if not (pu->>'corregir')::boolean then raise exception 'NO_PERMISO'; end if;
  if length(trim(coalesce(p->>'titulo', ''))) not between 1 and 120 then raise exception 'TITULO_MAL'; end if;
  if (pu->>'todo')::boolean then
    v_ubi := nullif(p->>'ubicacion_id', '')::uuid; v_act := nullif(p->>'activo_id', '')::uuid; v_turno := nullif(p->>'turno_id', '')::uuid;
    v_min := nullif(p->>'minutos_est', '')::int;
    if v_ubi is not null and not exists (select 1 from nucleo.ubicaciones where id = v_ubi and empresa_id = t.empresa_id) then raise exception 'DATOS_MAL'; end if;
    if v_act is not null and not exists (select 1 from nucleo.activos where id = v_act and empresa_id = t.empresa_id) then raise exception 'DATOS_MAL'; end if;
    if v_turno is not null and not exists (select 1 from nucleo.turnos where id = v_turno and empresa_id = t.empresa_id) then raise exception 'DATOS_MAL'; end if;
    if v_min is not null and v_min not between 1 and 1440 then raise exception 'TIEMPO_MAL'; end if;
  else
    v_ubi := t.ubicacion_id; v_act := t.activo_id; v_min := t.minutos_est; v_turno := t.turno_id;
  end if;
  f := coalesce(nullif(p->>'fecha', '')::date, t.fecha);
  if f <> t.fecha then
    if t.clase = 'fija' then raise exception 'ES_FIJA'; end if;
    if not (pu->>'dia')::boolean then raise exception 'NO_PERMISO'; end if;
    if f < current_date - 31 or f > current_date + 60 then raise exception 'FECHA_MAL'; end if;
  end if;
  if t.tarea_id is null and v_lugar is null and v_ubi is null and v_act is null
     and limpieza._tema(t.empresa_id, trim(p->>'titulo') || ' ' || coalesce(p->>'descripcion', '')) is not null then
    raise exception 'FALTA_DONDE';
  end if;
  update limpieza.trabajos set titulo = trim(p->>'titulo'), lugar = v_lugar,
         descripcion = nullif(left(trim(coalesce(p->>'descripcion', '')), 2000), ''), urgente = coalesce((p->>'urgente')::boolean, false),
         fecha = f, ubicacion_id = v_ubi, activo_id = v_act, minutos_est = v_min, turno_id = v_turno
   where id = p_trabajo;
end $$;

-- ---------- quitar ----------
create or replace function limpieza.quitar_trabajo(p_trabajo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found or not (limpieza._puedo(t)->>'quitar')::boolean then raise exception 'NO_PERMISO'; end if;
  if t.clase = 'fija' then
    insert into limpieza.fijas_quitadas (empresa_id, tarea_id, fecha, titulo) values (t.empresa_id, t.tarea_id, t.fecha, t.titulo) on conflict do nothing;
  end if;
  update limpieza.incidencias set trabajo_id = null where trabajo_id = t.id;
  delete from limpieza.casos where caso = t.id;
  delete from limpieza.trabajos where id = t.id;   -- lo que gastó del almacén se devuelve (disparador «consumo»)
end $$;

-- ---------- reabrir ----------
create or replace function limpieza.reabrir(p_trabajo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found then raise exception 'NO_PERMISO'; end if;
  if t.estado <> 'hecho' then raise exception 'NO_HECHO'; end if;
  if not (limpieza._puedo(t)->>'reabrir')::boolean then raise exception 'NO_PERMISO'; end if;
  update limpieza.trabajos set estado = 'pendiente', inicio = null, fin = null, minutos = null, pausa_desde = null, pausado_min = 0,
         tiempo_auto = false, hecho_por = null, checklist = null
   where id = p_trabajo;   -- el disparador «consumo» devuelve al almacén lo que había descontado
end $$;

-- ---------- corregir el tiempo ----------
create or replace function limpieza.corregir_tiempo(p_trabajo uuid, p_minutos int) returns void
language plpgsql security definer set search_path = '' as $$
declare t limpieza.trabajos;
begin
  select * into t from limpieza.trabajos where id = p_trabajo for update;
  if not found then raise exception 'NO_PERMISO'; end if;
  if t.estado <> 'hecho' then raise exception 'NO_HECHO'; end if;
  if not (limpieza._puedo(t)->>'tiempo')::boolean then raise exception 'NO_PERMISO'; end if;
  if p_minutos is null or p_minutos not between 1 and 720 then raise exception 'TIEMPO_MAL'; end if;
  update limpieza.trabajos set minutos = p_minutos, inicio = fin - make_interval(mins => p_minutos), pausado_min = 0, tiempo_auto = false
   where id = p_trabajo;
end $$;

-- ---------- abrir un trabajo con todo ----------
drop function limpieza.crear_trabajo(uuid, date, uuid, text, uuid, text, uuid[]);
create or replace function limpieza.crear_trabajo(p_empresa uuid, p_fecha date, p_tarea uuid default null, p_titulo text default null,
                                                  p_activo uuid default null, p_nota text default null, p_para uuid[] default null,
                                                  p_lugar text default null, p_ubicacion uuid default null, p_descripcion text default null,
                                                  p_urgente boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h limpieza.tareas; yo uuid := limpieza.mi_persona(); quien uuid[]; nuevo uuid; mio uuid[] := limpieza.mi_equipo(p_empresa);
        v_lugar text := nullif(left(trim(coalesce(p_lugar, '')), 120), ''); v_desc text := nullif(left(trim(coalesce(p_descripcion, '')), 2000), '');
        reparte boolean := nucleo.tiene_permiso('limpieza.trabajo.repartir', p_empresa);
begin
  if not nucleo.tiene_permiso('limpieza.trabajo.apuntar', p_empresa) then raise exception 'NO_PERMISO'; end if;
  quien := array(select distinct unnest(coalesce(p_para, case when yo is null then '{}'::uuid[] else array[yo] end)));
  if cardinality(quien) = 0 and yo is null and p_para is null then raise exception 'SIN_FICHA'; end if;
  if not cardinality(quien) between 1 and 50 then raise exception 'FALTA_QUIEN'; end if;
  if not (yo is not null and quien = array[yo]) then
    if not reparte then raise exception 'NO_PERMISO'; end if;
    if mio is not null and not quien <@ mio then raise exception 'FUERA_DE_TU_EQUIPO'; end if;
  end if;
  if exists (select 1 from unnest(quien) x where not exists (select 1 from nucleo.personas p where p.id = x and p.empresa_id = p_empresa)) then
    raise exception 'PERSONA_DE_OTRA_UNIDAD';
  end if;
  if p_fecha is null or p_fecha < current_date - 1 or p_fecha > current_date + (case when reparte then 60 else 1 end) then raise exception 'FECHA_MAL'; end if;
  if p_activo is not null and not exists (select 1 from nucleo.activos a where a.id = p_activo and a.empresa_id = p_empresa) then raise exception 'NO_PERMISO'; end if;
  if p_ubicacion is not null and not exists (select 1 from nucleo.ubicaciones u where u.id = p_ubicacion and u.empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_tarea is not null then
    select * into h from limpieza.tareas where id = p_tarea and empresa_id = p_empresa and clase = 'habitual' and baja is null;
    if not found or not (cardinality(h.solo_para) = 0 or nucleo.tiene_permiso('limpieza.trabajo.corregir', p_empresa)
                         or (quien <@ h.solo_para)) then
      raise exception 'NO_PERMISO';
    end if;
    insert into limpieza.trabajos (empresa_id, fecha, clase, tarea_id, titulo, descripcion, lugar, ubicacion_id, activo_id, minutos_est, asignados, nota, urgente)
    values (p_empresa, p_fecha, 'habitual', h.id, h.titulo, coalesce(v_desc, h.descripcion), coalesce(v_lugar, h.lugar), coalesce(p_ubicacion, h.ubicacion_id),
            coalesce(p_activo, h.activo_id), h.minutos_est, quien, nullif(trim(coalesce(p_nota, '')), ''), coalesce(p_urgente, false))
    returning id into nuevo;
  else
    if length(trim(coalesce(p_titulo, ''))) not between 1 and 120 then raise exception 'TITULO_MAL'; end if;
    if v_lugar is null and p_activo is null and p_ubicacion is null and limpieza._tema(p_empresa, trim(p_titulo) || ' ' || coalesce(v_desc, '')) is not null then
      raise exception 'FALTA_DONDE';
    end if;
    insert into limpieza.trabajos (empresa_id, fecha, clase, titulo, descripcion, lugar, ubicacion_id, activo_id, asignados, nota, urgente)
    values (p_empresa, p_fecha, 'suelto', trim(p_titulo), v_desc, v_lugar, p_ubicacion, p_activo, quien, nullif(trim(coalesce(p_nota, '')), ''), coalesce(p_urgente, false))
    returning id into nuevo;
  end if;
  return nuevo;
end $$;

-- ---------- el día: lo urgente primero, quién lo abrió y qué puedo hacer ----------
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
             'abierto_por', (select p.nombre from nucleo.usuarios u join nucleo.personas p on p.id = u.persona_id where u.id = t.creado_por),
             'maquina', (select a.codigo from nucleo.activos a where a.id = t.activo_id),
             'zona', (select u.nombre from nucleo.ubicaciones u where u.id = t.ubicacion_id),
             'turno', (select x.nombre from nucleo.turnos x where x.id = t.turno_id),
             'mio', limpieza.es_mio(t),
             'puedo', limpieza.puedo_apuntar(t),
             'permite', limpieza._puedo(t),
             'material', (select jsonb_build_object('articulo', ar.nombre, 'unidad', ar.unidad, 'cantidad', ta.cantidad)
                            from limpieza.tareas ta join nucleo.articulos ar on ar.id = ta.articulo_id where ta.id = t.tarea_id),
             'piezas_info', (select jsonb_agg(jsonb_build_object('articulo_id', e->>'articulo_id', 'cantidad', (e->>'cantidad')::numeric, 'grupo', e->>'grupo', 'nombre', ar.nombre))
                               from jsonb_array_elements(coalesce(t.piezas, '[]')) e join nucleo.articulos ar on ar.id = (e->>'articulo_id')::uuid),
             'horno_id', (select h.id from limpieza.hornos h where h.activo_id = t.activo_id))
           order by t.estado = 'hecho', not t.urgente, t.fecha, t.titulo)
      from limpieza.trabajos t
     where t.empresa_id = p_empresa and limpieza.puedo_ver(t)
       and (t.fecha = p_fecha
            or (t.clase <> 'fija' and t.estado <> 'hecho' and t.fecha < p_fecha and p_fecha >= current_date - 1)
            or (t.estado = 'hecho' and t.fecha < p_fecha and (t.fin at time zone 'UTC')::date between p_fecha - 1 and p_fecha and t.clase <> 'fija'))),
    '[]'::jsonb);
end $$;

revoke all on function limpieza._puedo(limpieza.trabajos), limpieza.corregir_trabajo(uuid, jsonb), limpieza.quitar_trabajo(uuid), limpieza.reabrir(uuid),
  limpieza.corregir_tiempo(uuid, int), limpieza.crear_trabajo(uuid, date, uuid, text, uuid, text, uuid[], text, uuid, text, boolean) from public, anon;
grant execute on function limpieza.corregir_trabajo(uuid, jsonb), limpieza.quitar_trabajo(uuid), limpieza.reabrir(uuid),
  limpieza.corregir_tiempo(uuid, int), limpieza.crear_trabajo(uuid, date, uuid, text, uuid, text, uuid[], text, uuid, text, boolean) to authenticated;
