-- COLADAS, TANDA 6b: REGLAS AUTOMÁTICAS E INFORMES ESPECIALES. Como la vieja (06h-reglas.js y el generador de informes, 10-…):
--  · ajuste «reglas»: las reglas que avisan solas en la campana (las monta quien puede cambiar los ajustes de Coladas);
--  · ajuste «informes»: los informes especiales del generador (los guarda cualquiera que ve Coladas, como en la vieja).
-- Nada de tablas nuevas: son dos ajustes más de coladas.guardar_ajuste.

create or replace function coladas.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso(case when p_clave = 'rotacion' then 'coladas.hornero.editar' when p_clave = 'envio_parte' then 'coladas.stock.ver'
                                   when p_clave in ('fab', 'cierres') then 'coladas.mes.cerrar' when p_clave = 'informes' then 'coladas.stock.ver'
                                   when p_clave in ('plan_consumo', 'nave_proveedor', 'color_proveedor', 'descargas') then 'coladas.plan.editar'
                                   else 'coladas.ajuste.editar' end, p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('minimos', 'granalla', 'relevos_semana', 'calendario', 'cargador', 'rotacion', 'envio_parte', 'fab', 'cierres', 'aprobaciones', 'proveedores',
                     'plan_consumo', 'nave_proveedor', 'color_proveedor', 'descargas', 'tipos_incidencia', 'reglas', 'informes') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave in ('relevos_semana', 'proveedores', 'tipos_incidencia', 'reglas', 'informes') then
    if jsonb_typeof(p_valor) <> 'array' then raise exception 'DATOS_MAL'; end if;
    -- reglas: [{id, m, f, p, op, n, niv, activa}]; informes especiales: [{id, nom, bloques, opts, per}]
    if p_clave in ('reglas', 'informes') and (jsonb_array_length(p_valor) > 100 or length(p_valor::text) > 50000
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'object' or coalesce(x->>'id', '') = '')) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'reglas' and exists (select 1 from jsonb_array_elements(p_valor) x where coalesce(x->>'m', '') = '' or jsonb_typeof(x->'n') <> 'number'
       or coalesce(x->>'op', '') not in ('>', '<', '>=', '=') or coalesce(x->>'niv', '') not in ('warn', 'bad', 'info')) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'informes' and exists (select 1 from jsonb_array_elements(p_valor) x where length(coalesce(x->>'nom', '')) not between 1 and 120
       or jsonb_typeof(x->'bloques') <> 'array') then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'relevos_semana' and (jsonb_array_length(p_valor) <> 7
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'number' or (x::text)::int not between 0 and 3)) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'proveedores' and exists (select 1 from jsonb_array_elements_text(p_valor) x
       where not exists (select 1 from nucleo.proveedores p where p.empresa_id = p_empresa and p.id::text = x)) then raise exception 'DATOS_MAL'; end if;
    if p_clave = 'tipos_incidencia' and exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') not between 1 and 120) then raise exception 'DATOS_MAL'; end if;
  elsif jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL';
  end if;
  if p_clave = 'granalla' and ((p_valor ? 'min' and jsonb_typeof(p_valor->'min') <> 'number') or (p_valor ? 'inicial' and jsonb_typeof(p_valor->'inicial') <> 'number')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'calendario' and exists (select 1 from jsonb_each(p_valor) e(k, v) where k !~ '^\d{4}-\d\d-\d\d$' or jsonb_typeof(v) <> 'number' or (v::text)::int not between 0 and 3) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'rotacion' and exists (select 1 from jsonb_each(p_valor) e(k, v) where jsonb_typeof(v) <> 'string'
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = e.k)
       or not exists (select 1 from nucleo.turnos t where t.empresa_id = p_empresa and t.id::text = v #>> '{}')) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'envio_parte' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('tel', 'email'))
       or coalesce(p_valor->>'tel', '') !~ '^\d{0,15}$' or length(coalesce(p_valor->>'email', '')) > 300) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'fab' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'object'
          or exists (select 1 from jsonb_each(l.v) c(k, v) where c.k not in ('ini', 'ent', 'con', 'fin') or jsonb_typeof(c.v) <> 'number'))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'cierres' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object') then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'aprobaciones' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('desde', 'ajuste_kg'))
       or (p_valor ? 'desde' and coalesce(p_valor->>'desde', '') !~ '^\d{4}-\d\d-\d\d$')
       or (p_valor ? 'ajuste_kg' and (jsonb_typeof(p_valor->'ajuste_kg') <> 'number' or (p_valor->>'ajuste_kg')::numeric < 0))) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'plan_consumo' and exists (select 1 from jsonb_each(p_valor) m(k, v) where k !~ '^\d{4}-\d\d$' or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(m.v) l(k, v) where jsonb_typeof(l.v) <> 'number' or (l.v #>> '{}')::numeric < 0)) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'nave_proveedor' and exists (select 1 from jsonb_each_text(p_valor) e(k, v)
       where not exists (select 1 from nucleo.proveedores p where p.empresa_id = p_empresa and p.id::text = e.k)
          or not exists (select 1 from nucleo.centros c where c.empresa_id = p_empresa and c.id::text = e.v)) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'color_proveedor' and exists (select 1 from jsonb_each_text(p_valor) e(k, v) where v !~ '^#[0-9a-fA-F]{6}$') then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'descargas' and (exists (select 1 from jsonb_object_keys(p_valor) k where k not in ('max', 'sin'))
       or (p_valor ? 'max' and (jsonb_typeof(p_valor->'max') <> 'object' or exists (select 1 from jsonb_each(p_valor->'max') e(k, v) where jsonb_typeof(v) <> 'number' or (v #>> '{}')::int not between 0 and 20)))
       or (p_valor ? 'sin' and (jsonb_typeof(p_valor->'sin') <> 'array' or exists (select 1 from jsonb_array_elements(p_valor->'sin') x where jsonb_typeof(x) <> 'number' or (x #>> '{}')::int not between 0 and 6)))) then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'coladas', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;
