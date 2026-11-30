-- CRUCES DE COLADAS CON EL ALMACÉN (decidido por Cristian el 30/11): las preguntas de la vieja que mezclaban las dos cosas (pistones y gasto
-- por tonelada de aluminio, tolvas y pistones por hornero) se contestan en el Almacén. Los kilos ya los deja Coladas en nucleo.produccion;
-- para lo de los horneros, Coladas deja aquí quién estaba en cada relevo (nave, día, turno y puesto). Así el Almacén no lee tablas de Coladas.
-- Como nucleo.produccion, es un resumen que Coladas vuelve a escribir entero (sin historial: lo que se apunta tiene el suyo en Coladas).

create table nucleo.relevos_personas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  fecha       date not null,
  centro_id   uuid not null,                 -- la nave
  turno_id    uuid not null,                 -- el relevo
  puesto      text not null check (puesto in ('carga', 'cuchara')),
  personas    uuid[] not null check (cardinality(personas) between 1 and 20),
  actualizado timestamptz not null default now(),
  unique (empresa_id, fecha, centro_id, turno_id, puesto),
  foreign key (empresa_id, centro_id) references nucleo.centros(empresa_id, id),
  foreign key (empresa_id, turno_id) references nucleo.turnos(empresa_id, id)
);
comment on table nucleo.relevos_personas is 'Quién estaba en cada relevo de cada nave (carga y cuchara). Lo escribe Coladas; lo usa el Almacén para tolvas y pistones por hornero.';
create index on nucleo.relevos_personas (empresa_id, fecha);
alter table nucleo.relevos_personas enable row level security;
grant select on nucleo.relevos_personas to authenticated;
grant all on nucleo.relevos_personas to service_role;
create policy ver on nucleo.relevos_personas for select to authenticated using (empresa_id in (select nucleo.mis_empresas()));

-- Coladas manda los relevos desde p_desde (los de antes se quedan como estaban) y se sustituyen.
-- p: [{fecha, centro, turno, puesto, personas: [uuid…]}]
create or replace function coladas.publicar_relevos(p_empresa uuid, p_desde date, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nucleo.tiene_permiso('coladas.apunte.apuntar', p_empresa) then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if jsonb_typeof(p) <> 'array' or p_desde is null then raise exception 'DATOS_MAL'; end if;
  if exists (select 1 from jsonb_array_elements(p) x where (x->>'fecha')::date < p_desde) then raise exception 'DATOS_MAL: hay relevos de antes de la fecha'; end if;
  if exists (select 1 from jsonb_array_elements(p) x, jsonb_array_elements_text(x->'personas') y
              where not exists (select 1 from nucleo.personas pe where pe.id = y::uuid and pe.empresa_id = p_empresa)) then
    raise exception 'PERSONA_DE_OTRA_UNIDAD';
  end if;
  delete from nucleo.relevos_personas where empresa_id = p_empresa and fecha >= p_desde;
  insert into nucleo.relevos_personas (empresa_id, fecha, centro_id, turno_id, puesto, personas)
  select p_empresa, (x->>'fecha')::date, (x->>'centro')::uuid, (x->>'turno')::uuid, coalesce(x->>'puesto', 'carga'),
         array(select distinct y::uuid from jsonb_array_elements_text(x->'personas') y)
    from jsonb_array_elements(p) x
   where jsonb_array_length(coalesce(x->'personas', '[]')) > 0;
end $$;
revoke all on function coladas.publicar_relevos(uuid, date, jsonb) from public, anon;
grant execute on function coladas.publicar_relevos(uuid, date, jsonb) to authenticated;
