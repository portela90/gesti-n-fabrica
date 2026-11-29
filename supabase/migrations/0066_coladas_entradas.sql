-- COLADAS, TROZO 3: ENTRADAS, ALBARÁN, BÁSCULA, TRASLADOS DEL EXTERNO Y RECUENTO FÍSICO. Como la vieja (04-entradas…, 05-recuento-
-- fisico-guiado.js, 03 subirExterno), sin nada de la planta en el código:
--  · registrar_entrada: una colada nueva y su entrada, de una vez (con o sin albarán; con o sin peso de báscula; con foto).
--  · completar_entrada: la entrada que se metió sin albarán se completa cuando llega (coladas, kilos reales, nº).
--  · poner_bascula: el peso de la báscula de la fábrica, después («pendiente de pesar»), o «no se va a pesar».
--  · subir_externo: lo que se sube del almacén externo a la nave (entera, o una parte, que va a su colada en la nave).
--  · coladas.recuentos_fisicos: cada recuento físico de una nave (en nave o en el externo): cuántas se contaron y cuántos ajustes.
--  · Fotos de los albaranes: las nuevas en el almacén de archivos «coladas» (<unidad de trabajo>/albaranes/<archivo>); las de la vieja
--    están en «albaranes» (de la vieja, no se toca): aquí solo se deja VER las que tiene algún apunte de Coladas que uno puede ver.

-- ---------- recuentos físicos ----------
create table coladas.recuentos_fisicos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null default current_date,
  centro_id   uuid not null,
  externo     boolean not null default false,
  contadas    int not null default 0 check (contadas >= 0),
  de          int not null default 0 check (de >= 0),
  ajustes     int not null default 0 check (ajustes >= 0),
  origen      text unique,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id)
);
comment on table coladas.recuentos_fisicos is 'Recuento físico de una nave (en nave o en el externo): coladas contadas de las que había y ajustes apuntados. Solo se añade.';
alter table coladas.recuentos_fisicos enable row level security;
grant select, insert on coladas.recuentos_fisicos to authenticated;
grant all on coladas.recuentos_fisicos to service_role;
create policy ver on coladas.recuentos_fisicos for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy apuntar on coladas.recuentos_fisicos for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
select nucleo.activar_historial('coladas.recuentos_fisicos');

-- ---------- registrar una entrada ----------
create or replace function coladas.registrar_entrada(p_empresa uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_col uuid; v_kg numeric := (p->>'kg')::numeric; v_fa numeric := (p->>'fardos')::numeric; v_kb numeric := nullif(p->>'kg_bascula', '')::numeric;
        v_extra jsonb := '{}';
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if coalesce(trim(p->>'nombre'), '') = '' then raise exception 'FALTA_COLADA'; end if;
  if not (v_kg > 0) or not (v_fa > 0) then raise exception 'FALTAN_KILOS_O_FARDOS'; end if;
  if coalesce(p->>'fecha', '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'FALTA_FECHA'; end if;
  if v_kb > 0 then null; elsif coalesce((p->>'no_pesa')::boolean, false) then v_extra := v_extra || '{"np": 1}'; else v_extra := v_extra || '{"pb": 1}'; end if;
  if coalesce((p->>'kg_estimado')::boolean, false) then v_extra := v_extra || '{"ke": 1}'; end if;
  insert into coladas.coladas (empresa_id, nombre, aleacion_id, centro_id, externo, proveedor_id, albaran, entrada, fardos_ini, kg_ini, obs, sin_albaran)
  values (p_empresa, trim(p->>'nombre'), (p->>'aleacion_id')::uuid, (p->>'centro_id')::uuid, coalesce((p->>'externo')::boolean, false),
          nullif(p->>'proveedor_id', '')::uuid, nullif(trim(p->>'albaran'), ''), (p->>'fecha')::date, 0, 0, nullif(trim(p->>'obs'), ''),
          coalesce((p->>'sin_albaran')::boolean, false))
  returning id into v_col;
  insert into coladas.apuntes (empresa_id, tipo, fecha, colada_d, fardos, kg, albaran, proveedor_id, foto, kg_bascula, sin_albaran, nota, orden, extra)
  values (p_empresa, 'E', (p->>'fecha')::date, v_col, v_fa, v_kg, nullif(trim(p->>'albaran'), ''), nullif(p->>'proveedor_id', '')::uuid,
          nullif(p->>'foto', ''), case when v_kb > 0 then v_kb end, coalesce((p->>'sin_albaran')::boolean, false), nullif(trim(p->>'obs'), ''),
          (extract(epoch from clock_timestamp()) * 1000)::bigint, v_extra);
  return v_col;
end $$;

-- ---------- completar una entrada sin albarán ----------
create or replace function coladas.completar_entrada(p_empresa uuid, p_apunte uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a coladas.apuntes; v_kg numeric := (p->>'kg')::numeric; v_fa numeric := (p->>'fardos')::numeric;
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  select * into a from coladas.apuntes where id = p_apunte and empresa_id = p_empresa and tipo = 'E';
  if a.id is null then raise exception 'NO_EXISTE'; end if;
  if coalesce(trim(p->>'albaran'), '') = '' then raise exception 'FALTA_ALBARAN'; end if;
  if coalesce(trim(p->>'nombre'), '') = '' then raise exception 'FALTA_COLADA'; end if;
  if not (v_kg > 0) or not (v_fa > 0) then raise exception 'FALTAN_KILOS_O_FARDOS'; end if;
  update coladas.apuntes set kg = v_kg, fardos = v_fa, albaran = trim(p->>'albaran'), sin_albaran = false, editado = current_date, extra = extra - 'ke',
         foto = coalesce(nullif(p->>'foto', ''), foto), proveedor_id = coalesce(proveedor_id, nullif(p->>'proveedor_id', '')::uuid),
         nota = coalesce(nullif(trim(p->>'obs'), ''), nota)
   where id = a.id;
  update coladas.coladas set nombre = trim(p->>'nombre'), albaran = trim(p->>'albaran'), obs = nullif(trim(p->>'obs'), ''), sin_albaran = false,
         proveedor_id = coalesce(proveedor_id, nullif(p->>'proveedor_id', '')::uuid)
   where id = a.colada_d and empresa_id = p_empresa;
end $$;

-- ---------- peso de báscula (o «no se va a pesar») ----------
create or replace function coladas.poner_bascula(p_empresa uuid, p_apunte uuid, p_kg numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if not exists (select 1 from coladas.apuntes where id = p_apunte and empresa_id = p_empresa and tipo = 'E') then raise exception 'NO_EXISTE'; end if;
  if p_kg is null then
    update coladas.apuntes set extra = (extra - 'pb') || '{"np": 1}' where id = p_apunte;
  elsif p_kg > 0 then
    update coladas.apuntes set kg_bascula = p_kg, extra = extra - 'pb' - 'np' where id = p_apunte;
  else raise exception 'DATOS_MAL';
  end if;
end $$;

-- ---------- subir del almacén externo a la nave ----------
-- Entera (y sin otra parte ya subida): la colada pasa a la nave. Una parte (o el resto de una que ya subió en parte): va a su colada en
-- la nave (la misma colada, nave y aleación; si no hay, se hace) con un traslado. Los kilos los manda la app (los kg por fardo del stock).
create or replace function coladas.subir_externo(p_empresa uuid, p_colada uuid, p_fardos numeric, p_kg numeric, p_entera boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l coladas.coladas; v_dest uuid;
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  select * into l from coladas.coladas where id = p_colada and empresa_id = p_empresa;
  if l.id is null then raise exception 'NO_EXISTE'; end if;
  if not l.externo then raise exception 'NO_ESTA_EN_EL_EXTERNO'; end if;
  if not (p_fardos > 0) then raise exception 'DATOS_MAL'; end if;
  select c.id into v_dest from coladas.coladas c where c.empresa_id = p_empresa and c.id <> l.id and c.nombre = l.nombre and c.centro_id = l.centro_id
     and c.aleacion_id = l.aleacion_id and not c.externo order by c.creado limit 1;
  if p_entera and v_dest is null then
    update coladas.coladas set externo = false where id = l.id;
    insert into coladas.apuntes (empresa_id, tipo, fecha, colada_o, colada_d, fardos, kg, nota, orden)
    values (p_empresa, 'T', current_date, l.id, l.id, 0, 0, 'Subida entera del almacén externo (' || trim(to_char(p_fardos, 'FM999999990')) || ' fardos)',
            (extract(epoch from clock_timestamp()) * 1000)::bigint);
    return l.id;
  end if;
  if v_dest is null then
    insert into coladas.coladas (empresa_id, nombre, aleacion_id, centro_id, externo, proveedor_id, albaran, entrada, fardos_ini, kg_ini, obs)
    values (p_empresa, l.nombre, l.aleacion_id, l.centro_id, false, l.proveedor_id, l.albaran, coalesce(l.entrada, current_date), 0, 0,
            'Parte de ' || l.nombre || ' subida del almacén externo')
    returning id into v_dest;
  end if;
  insert into coladas.apuntes (empresa_id, tipo, fecha, colada_o, colada_d, fardos, kg, nota, orden)
  values (p_empresa, 'T', current_date, l.id, v_dest, p_fardos, round(coalesce(p_kg, 0)),
          case when p_entera then 'Subida del almacén externo (resto, ' || trim(to_char(p_fardos, 'FM999999990')) || ' fardos)' else 'Subida del almacén externo' end,
          (extract(epoch from clock_timestamp()) * 1000)::bigint);
  return v_dest;
end $$;

grant execute on function coladas.registrar_entrada(uuid, jsonb), coladas.completar_entrada(uuid, uuid, jsonb), coladas.poner_bascula(uuid, uuid, numeric),
  coladas.subir_externo(uuid, uuid, numeric, numeric, boolean) to authenticated;

-- ---------- fotos de los albaranes ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coladas', 'coladas', false, 10485760, '{image/jpeg,image/png}')
on conflict (id) do nothing;

-- La unidad de trabajo de una ruta «<unidad de trabajo>/albaranes/<archivo>» (o nada si no es así).
create or replace function coladas.empresa_de_ruta(p_ruta text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  if split_part(p_ruta, '/', 2) <> 'albaranes' then return null; end if;
  return split_part(p_ruta, '/', 1)::uuid;
exception when others then return null;
end $$;
-- Una foto de la vieja (almacén «albaranes») se ve si es la de algún apunte de Coladas que uno puede ver.
create or replace function coladas.foto_vieja_visible(p_nombre text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from coladas.apuntes a where a.foto = p_nombre and nucleo.tiene_permiso('coladas.stock.ver', a.empresa_id));
$$;
grant execute on function coladas.empresa_de_ruta(text), coladas.foto_vieja_visible(text) to authenticated;

create policy coladas_ver on storage.objects for select to authenticated using (
  bucket_id = 'coladas' and nucleo.tiene_permiso('coladas.stock.ver', coladas.empresa_de_ruta(name)));
create policy coladas_subir on storage.objects for insert to authenticated with check (
  bucket_id = 'coladas' and nucleo.tiene_permiso('coladas.apunte.apuntar', coladas.empresa_de_ruta(name)));
create policy coladas_ver_vieja on storage.objects for select to authenticated using (
  bucket_id = 'albaranes' and coladas.foto_vieja_visible(name));
