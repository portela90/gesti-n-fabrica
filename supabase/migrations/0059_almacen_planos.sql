-- ALMACÉN: PLANOS DE BARRAS Y DE MODELOS DE EJE (decidido por Cristian el 29/11: todo menos dibujar encima; como la vieja).
--  · Las revisiones (Rev. 01, 02…) siguen donde las dejó la copia: almacen.fichas.atributos.revisiones (barras) y
--    almacen.eje_modelos.revisiones (ejes). Cada una: n, fecha, quién, qué cambia, por qué, medidas (gen: el plano se dibuja con ellas)
--    o archivo subido (doc), cotas críticas y cuánto stock había. SOLO SE AÑADEN: almacen.nueva_revision (la anterior queda en el historial).
--  · Los archivos (PDF o foto) van al almacén de archivos «almacen», en <unidad>/planos/<archivo>.
--  · Permiso nuevo almacen.plano.editar (encargado; el administrador por su «*»).
--  · Ajuste «planos»: lo que va en el cajetín (nombre de la empresa, material de las barras). Nada de la planta en el código.
--  · La copia semanal (mientras haya copias) conserva las revisiones hechas en la nueva (marcadas «nueva»).

insert into nucleo.permisos (codigo, modulo, descripcion) values
  ('almacen.plano.editar', 'almacen', 'Hacer revisiones de los planos de barras y de ejes (medidas o subir el plano)')
on conflict (codigo) do nothing;
insert into nucleo.rol_permisos (rol_id, permiso)
select id, 'almacen.plano.editar' from nucleo.roles where codigo = 'encargado' and empresa_id is null
on conflict do nothing;

-- ---------- archivos de los planos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('almacen', 'almacen', false, 20971520, '{application/pdf,image/jpeg,image/png}')
on conflict (id) do nothing;
create or replace function almacen.empresa_de_ruta(p_ruta text) returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(p_ruta, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(p_ruta, '/', 1)::uuid end
$$;
grant execute on function almacen.empresa_de_ruta(text) to authenticated;
create policy almacen_ver on storage.objects for select to authenticated
  using (bucket_id = 'almacen' and nucleo.tiene_permiso('almacen.stock.ver', almacen.empresa_de_ruta(name)));
create policy almacen_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'almacen' and split_part(name, '/', 2) = 'planos' and nucleo.tiene_permiso('almacen.plano.editar', almacen.empresa_de_ruta(name)));
-- sin cambiar ni borrar: una revisión no se toca

-- ---------- nueva revisión ----------
create or replace function almacen.nueva_revision(p_empresa uuid, p_articulo uuid, p_modelo uuid, p_rev jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare revs jsonb; n int; st numeric; alm jsonb := '{}'; gen jsonb := p_rev->'gen'; doc jsonb := p_rev->'doc'; r jsonb;
begin
  if not nucleo.tiene_permiso('almacen.plano.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if num_nonnulls(p_articulo, p_modelo) <> 1 then raise exception 'DATOS_MAL'; end if;
  if coalesce(trim(p_rev->>'por'), '') = '' then raise exception 'FALTA_QUIEN: pon quién lo modifica'; end if;
  if jsonb_typeof(gen) is distinct from 'object' and jsonb_typeof(doc) is distinct from 'object' then raise exception 'FALTA_PLANO: pon las medidas o sube el plano'; end if;
  if jsonb_typeof(doc) = 'object' and coalesce(doc->>'ruta', '') not like p_empresa || '/planos/%' then raise exception 'RUTA_MAL'; end if;
  if p_articulo is not null then
    if not exists (select 1 from nucleo.articulos where id = p_articulo and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
    insert into almacen.fichas (articulo_id, empresa_id) values (p_articulo, p_empresa) on conflict (articulo_id) do nothing;
    select coalesce(atributos->'revisiones', '[]') into revs from almacen.fichas where articulo_id = p_articulo for update;
    select coalesce(sum(cantidad), 0), coalesce(jsonb_object_agg(almacen_id, cantidad) filter (where cantidad <> 0), '{}') into st, alm
      from almacen.stock where articulo_id = p_articulo;
  else
    select revisiones into revs from almacen.eje_modelos where id = p_modelo and empresa_id = p_empresa for update;
    if revs is null then raise exception 'DATOS_MAL'; end if;
    select count(*) into st from almacen.ejes where modelo_id = p_modelo and estado <> 'baja';
  end if;
  n := coalesce((select max((x->>'n')::int) from jsonb_array_elements(revs) x), 0) + 1;
  if n > 1 and coalesce(trim(p_rev->>'cambio'), '') = '' then raise exception 'FALTA_CAMBIO: escribe qué cambia'; end if;
  r := jsonb_strip_nulls(jsonb_build_object('n', n, 'f', current_date, 'ts', (extract(epoch from now()) * 1000)::bigint, 'by', left(trim(p_rev->>'por'), 80),
         'cambio', case when n = 1 then coalesce(nullif(trim(p_rev->>'cambio'), ''), 'Plano inicial') else left(trim(p_rev->>'cambio'), 300) end,
         'motivo', nullif(left(trim(coalesce(p_rev->>'motivo', '')), 300), ''), 'gen', gen, 'doc', doc,
         'cotas', coalesce(case when jsonb_typeof(p_rev->'cotas') = 'array' then p_rev->'cotas' end, '[]'), 'stock', st, 'stockAlm', alm,
         'antes', case when n > 1 then n - 1 end, 'nueva', true));
  if p_articulo is not null then
    update almacen.fichas set atributos = atributos || jsonb_build_object('revisiones', revs || jsonb_build_array(r))
                                                   || case when jsonb_typeof(gen) = 'object' then jsonb_build_object('geometria', gen) else '{}' end, actualizado = now()
     where articulo_id = p_articulo;
  else
    update almacen.eje_modelos set revisiones = revs || jsonb_build_array(r), geometria = case when jsonb_typeof(gen) = 'object' then gen else geometria end, actualizado = now()
     where id = p_modelo;
  end if;
  return n;
end $$;
revoke all on function almacen.nueva_revision(uuid, uuid, uuid, jsonb) from public, anon;
grant execute on function almacen.nueva_revision(uuid, uuid, uuid, jsonb) to authenticated;

-- la copia: lo de la vieja + las revisiones hechas en la nueva
create or replace function almacen._con_revisiones_nuevas(p_actual jsonb, p_vieja jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(p_vieja, '[]') || coalesce((select jsonb_agg(x order by (x->>'n')::int) from jsonb_array_elements(coalesce(p_actual, '[]')) x where x->>'nueva' = 'true'), '[]');
$$;

-- ajuste «planos»
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias', 'informes', 'aprobaciones', 'consumos', 'planos') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes', 'recambios', 'contenedores', 'aceites', 'ronda', 'averias', 'informes', 'aprobaciones', 'consumos', 'planos') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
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
