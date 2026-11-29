-- COLADAS, TROZO 4a: CIERRE DE MES. Como la vieja (06-cierre-de-mes.js, 06b-cierre-comprobar.js, 06d-mes-auditoria.js):
--  · cerrar_mes / reabrir_mes: el candado del mes (coladas.meses_cerrados, que ya está): cerrado, nada con fecha de ese mes se apunta,
--    cambia ni borra (lo para el disparador «candado»). Se puede reabrir para corregir un error. Permiso nuevo coladas.mes.cerrar.
--  · Ajustes nuevos: «fab» (las cifras del cierre de la fábrica de cada mes, para compararlas: {mes: {nave|aleación: {ini, ent, con, fin}}})
--    y «cierres» (si el cierre de un mes ya se mandó o no hace falta: {mes: {enviado | omitido, a}}).

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('coladas.mes.cerrar', 'coladas', 'Cerrar y reabrir el mes de Coladas y apuntar las cifras del cierre de la fábrica')
on conflict (codigo) do nothing;

create or replace function coladas.cerrar_mes(p_empresa uuid, p_mes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.mes.cerrar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'DATOS_MAL'; end if;
  if p_mes >= to_char(current_date, 'YYYY-MM') then raise exception 'MES_SIN_ACABAR'; end if;
  insert into coladas.meses_cerrados (empresa_id, mes, cerrado, cerrado_por)
  values (p_empresa, p_mes, now(), (select u.nombre from nucleo.usuarios u where u.id = auth.uid()))
  on conflict (empresa_id, mes) do nothing;
end $$;

create or replace function coladas.reabrir_mes(p_empresa uuid, p_mes text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.mes.cerrar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  delete from coladas.meses_cerrados where empresa_id = p_empresa and mes = p_mes;
end $$;
grant execute on function coladas.cerrar_mes(uuid, text), coladas.reabrir_mes(uuid, text) to authenticated;

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   when p_clave in ('fab', 'cierres') then 'coladas.mes.cerrar'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte', 'fab', 'cierres') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'relevos_semana' then
    if jsonb_typeof(p_valor) <> 'array' or jsonb_array_length(p_valor) <> 7
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'number' or (x::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  elsif jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL';
  end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'calendario' and exists (select 1 from jsonb_each(p_valor) e(k, v) where k !~ '^\d{4}-\d\d-\d\d$' or jsonb_typeof(v) <> 'number' or (v::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'rotacion' and exists (select 1 from jsonb_each(p_valor) e(k, v) where jsonb_typeof(v) <> 'string'
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = e.k)
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = v #>> '{}')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'envio_parte' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('tel', 'email'))
       or coalesce(p_valor->>'tel', '') !~ '^\d{0,15}$' or length(coalesce(p_valor->>'email', '')) > 300) then raise exception 'DATOS_MAL'; end if;
  -- fab: {mes: {línea: {ini|ent|con|fin: número}}}
  if p_clave = 'fab' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'object'
          or exists (select 1 from jsonb_each(l.v) c(k, v) where c.k not in ('ini', 'ent', 'con', 'fin') or jsonb_typeof(c.v) <> 'number'))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'cierres' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object') then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
