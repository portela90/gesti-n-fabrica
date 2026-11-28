-- Almacén, trozo 2b: EJES DE INYECCIÓN (decidido por Cristian el 28/11; como la app vieja, puesta al día).
--  · almacen.eje_modelos: cada modelo (2.1.A…), en qué inyectoras va, mínimo en planta, precio de reparación, medidas y planos.
--  · almacen.ejes: cada eje con su estado (planta, preparado, reparacion, devuelto, revisar, baja) y en qué máquina está puesto.
--  · almacen.eje_reparaciones: cada ida al taller (desperfecto, envío, llegada, OK / NO-OK, albarán, importe, pedido de que lo traigan).
--  · almacen.eje_cuarentena: «un eje de la máquina X hay que prepararlo» sin saber aún cuál. Sale sola al apuntar un cambio de pistón
--    con un motivo de los de cuarentena (ajuste «ejes») o con el usado «queda en el eje»; o a mano. Mientras esté abierta, su grupo cuenta
--    un eje menos en planta.
-- Los motivos, el taller y lo aprendido de los agarrotados son el ajuste «ejes» (nucleo.ajustes), no código.

create table almacen.eje_modelos (
  id                uuid primary key default gen_random_uuid(),
  empresa_id        uuid not null references nucleo.empresas(id),
  codigo            text not null check (length(codigo) between 1 and 30),
  referencia        text check (referencia is null or length(referencia) <= 120),
  largo             text check (largo is null or length(largo) <= 40),
  rosca             text check (rosca is null or length(rosca) <= 40),
  diametro_piston   text check (diametro_piston is null or length(diametro_piston) <= 30),
  inyectoras        uuid[] not null default '{}',
  minimo            int check (minimo is null or minimo between 0 and 99),
  precio_reparacion numeric check (precio_reparacion is null or precio_reparacion >= 0),
  geometria         jsonb not null default '{}' check (jsonb_typeof(geometria) = 'object'),
  revisiones        jsonb not null default '[]' check (jsonb_typeof(revisiones) = 'array'),
  documentos        jsonb not null default '[]' check (jsonb_typeof(documentos) = 'array'),
  notas             text check (notas is null or length(notas) <= 2000),
  baja              timestamptz,
  origen            text,
  actualizado       timestamptz not null default now(),
  unique (empresa_id, codigo),
  unique (empresa_id, id)
);
comment on table almacen.eje_modelos is 'Modelos de eje de inyección. inyectoras = máquinas donde va (los que comparten máquina cuentan juntos para el mínimo).';

create table almacen.ejes (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references nucleo.empresas(id),
  modelo_id      uuid not null,
  numero         int not null check (numero between 0 and 9999),
  codigo         text not null check (length(codigo) between 1 and 40),
  estado         text not null default 'planta' check (estado in ('planta', 'preparado', 'reparacion', 'devuelto', 'revisar', 'baja')),
  maquina_id     uuid,
  maquina_desde  date,
  marcado        boolean not null default false,
  contado        date,
  revisado       timestamptz,
  alta           date,
  obs            text check (obs is null or length(obs) <= 1000),
  origen         text,
  extra          jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  unique (empresa_id, codigo),
  unique (empresa_id, id),
  check (maquina_id is null or estado = 'planta'),
  foreign key (empresa_id, modelo_id) references almacen.eje_modelos(empresa_id, id),
  foreign key (empresa_id, maquina_id) references nucleo.activos(empresa_id, id)
);
comment on table almacen.ejes is 'Cada eje de inyección. marcado = tiene el código grabado. maquina_id = donde está puesto (solo en planta). contado = último recuento; revisado = última revisión.';

create table almacen.eje_reparaciones (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  eje_id      uuid not null,
  maquina_id  uuid,
  alta        date not null default current_date,
  desperfecto text check (desperfecto is null or length(desperfecto) <= 300),
  enviado     date,
  llegado     date,
  recibido    date,
  albaran     text check (albaran is null or length(albaran) <= 80),
  importe     numeric check (importe is null or importe >= 0),
  resultado   text check (resultado is null or resultado in ('ok', 'anulada', 'cerrada')),
  nook        boolean not null default false,
  devuelto    date,
  obs         text check (obs is null or length(obs) <= 1000),
  traer       date,
  a_pedir     boolean not null default false,
  recuperado  boolean not null default false,
  recuento    boolean not null default false,
  cuarentena_id uuid,
  origen      text,
  extra       jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  foreign key (empresa_id, eje_id) references almacen.ejes(empresa_id, id) on delete cascade,
  foreign key (empresa_id, maquina_id) references nucleo.activos(empresa_id, id)
);
create index on almacen.eje_reparaciones (eje_id);
comment on table almacen.eje_reparaciones is 'Cada ida de un eje al taller. resultado vacío = abierta; ok; anulada; cerrada (antigua). nook/devuelto = vino mal y se devolvió. '
  'traer = el día que se pidió al taller que lo trajera; a_pedir = en la lista para pedirlo. recuento = creada al cuadrar un recuento.';

create table almacen.eje_cuarentena (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references nucleo.empresas(id),
  fecha        date not null default current_date,
  maquina_id   uuid,
  modelos      uuid[] not null default '{}',
  piston_id    uuid references almacen.pistones(id) on delete cascade,
  diametro     text check (diametro is null or length(diametro) <= 30),
  motivo       text check (motivo is null or length(motivo) <= 120),
  nota         text check (nota is null or length(nota) <= 500),
  manual       boolean not null default false,
  resuelta     text check (resuelta is null or resuelta in ('preparado', 'recuperado', 'sin_reparar')),
  resuelta_en  date,
  reparacion_id uuid,
  origen       text,
  creado       timestamptz not null default now(),
  creado_por   uuid default auth.uid(),
  foreign key (empresa_id, maquina_id) references nucleo.activos(empresa_id, id)
);
create index on almacen.eje_cuarentena (empresa_id) where resuelta is null;
comment on table almacen.eje_cuarentena is 'Ejes en cuarentena: de qué máquina (modelos posibles), por qué y desde cuándo. resuelta: preparado (se puso su número y va al taller), '
  'recuperado (arreglado en planta: ahorro) o sin_reparar. Borrar el cambio de pistón que la creó la borra.';

create unique index eje_modelos_origen on almacen.eje_modelos (origen) where origen is not null;
create unique index ejes_origen on almacen.ejes (origen) where origen is not null;
create unique index eje_reparaciones_origen on almacen.eje_reparaciones (origen) where origen is not null;
create unique index eje_cuarentena_origen on almacen.eje_cuarentena (origen) where origen is not null;

-- ---------- la cuarentena sale sola de los cambios de pistón ----------
create or replace function almacen._cuarentena_de_piston() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  conf jsonb := (select valor from nucleo.ajustes where empresa_id = new.empresa_id and modulo = 'almacen' and clave = 'ejes' and centro_id is null);
  pist jsonb := (select valor from nucleo.ajustes where empresa_id = new.empresa_id and modulo = 'almacen' and clave = 'pistones' and centro_id is null);
  en_eje boolean; v_manual uuid; v_motivo text;
begin
  if new.origen is not null then return new; end if;   -- la copia de la vieja trae su propia cuarentena
  en_eje := exists (select 1 from jsonb_array_elements(coalesce(pist->'destinos', '[]')) d where d->>'codigo' = new.destino and (d->>'en_eje')::boolean);
  if not (coalesce(new.motivo, '') in (select jsonb_array_elements_text(coalesce(conf->'motivos_cuarentena', '[]'))) or en_eje) then return new; end if;
  v_motivo := case when coalesce(new.motivo, '') in (select jsonb_array_elements_text(coalesce(conf->'motivos_cuarentena', '[]'))) then new.motivo
                   else coalesce(conf->>'agarrotado', new.motivo) end;
  -- si ya se puso a mano en cuarentena el eje de esa máquina (sin pistón) en ±7 días, se junta con ella
  select id into v_manual from almacen.eje_cuarentena
   where empresa_id = new.empresa_id and maquina_id = new.activo_id and piston_id is null and resuelta is null and abs(fecha - new.fecha) <= 7
   order by fecha limit 1;
  if v_manual is not null then
    update almacen.eje_cuarentena set piston_id = new.id, diametro = coalesce(new.diametro, diametro) where id = v_manual;
  else
    insert into almacen.eje_cuarentena (empresa_id, fecha, maquina_id, modelos, piston_id, diametro, motivo, creado_por)
    values (new.empresa_id, new.fecha, new.activo_id,
            array(select id from almacen.eje_modelos where empresa_id = new.empresa_id and baja is null and new.activo_id = any(inyectoras)),
            new.id, new.diametro, v_motivo, auth.uid());
  end if;
  return new;
end $$;
create trigger cuarentena after insert on almacen.pistones for each row execute function almacen._cuarentena_de_piston();

-- ---------- ajuste «ejes» (motivos de cuarentena, taller, lo aprendido de los agarrotados, revisión en curso) ----------
create or replace function almacen.guardar_ajuste(p_empresa uuid, p_clave text, p_valor jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_clave in ('informe_pistones') then
    if not nucleo.tiene_permiso('almacen.sap.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif p_clave in ('ejes') then
    if not nucleo.tiene_permiso('almacen.movimiento.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  elsif not nucleo.tiene_permiso('almacen.dotacion.editar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_clave not in ('origen_reposicion', 'prevision', 'gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes') then raise exception 'AJUSTE_DESCONOCIDO'; end if;
  if p_clave = 'origen_reposicion' and p_valor <> 'null'::jsonb
     and not exists (select 1 from nucleo.almacenes where id = (p_valor #>> '{}')::uuid and empresa_id = p_empresa) then raise exception 'DATOS_MAL'; end if;
  if p_clave = 'prevision' and (jsonb_typeof(p_valor) <> 'object'
     or coalesce((p_valor->>'nivel')::numeric, 95) not in (90, 95, 99)
     or coalesce((p_valor->>'plazo')::numeric, 7) not between 0 and 120
     or coalesce((p_valor->>'cobertura')::numeric, 7) not between 1 and 60) then raise exception 'DATOS_MAL'; end if;
  if p_clave in ('gestores_relevo', 'pistones', 'informe_pistones', 'chatarra', 'ejes') and jsonb_typeof(p_valor) <> 'object' then raise exception 'DATOS_MAL'; end if;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (p_empresa, null, 'almacen', p_clave, p_valor)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
end $$;

-- ---------- seguridad: ver = ver el stock; el día a día = quien apunta; borrar = quien corrige; modelos = encargado ----------
alter table almacen.eje_modelos enable row level security;
alter table almacen.ejes enable row level security;
alter table almacen.eje_reparaciones enable row level security;
alter table almacen.eje_cuarentena enable row level security;
grant select, insert, update, delete on almacen.eje_modelos, almacen.ejes, almacen.eje_reparaciones, almacen.eje_cuarentena to authenticated;
grant all on almacen.eje_modelos, almacen.ejes, almacen.eje_reparaciones, almacen.eje_cuarentena to service_role;

create policy ver on almacen.eje_modelos for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy cambiar on almacen.eje_modelos for all to authenticated
  using (nucleo.tiene_permiso('almacen.dotacion.editar', empresa_id)) with check (nucleo.tiene_permiso('almacen.dotacion.editar', empresa_id) and origen is null);

create policy ver on almacen.ejes for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.ejes for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.ejes for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.ejes for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

create policy ver on almacen.eje_reparaciones for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.eje_reparaciones for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.eje_reparaciones for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.eje_reparaciones for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

create policy ver on almacen.eje_cuarentena for select to authenticated using (nucleo.tiene_permiso('almacen.stock.ver', empresa_id));
create policy apuntar on almacen.eje_cuarentena for insert to authenticated
  with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id) and nucleo.tiene_permiso('almacen.stock.ver', empresa_id) and origen is null);
create policy cambiar on almacen.eje_cuarentena for update to authenticated
  using (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id)) with check (nucleo.tiene_permiso('almacen.movimiento.apuntar', empresa_id));
create policy borrar on almacen.eje_cuarentena for delete to authenticated using (nucleo.tiene_permiso('almacen.movimiento.corregir', empresa_id));

select nucleo.activar_historial('almacen.eje_modelos');
select nucleo.activar_historial('almacen.ejes');
select nucleo.activar_historial('almacen.eje_reparaciones');
select nucleo.activar_historial('almacen.eje_cuarentena');
