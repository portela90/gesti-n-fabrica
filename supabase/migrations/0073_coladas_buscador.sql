-- COLADAS, TANDA 6c: EL BUSCADOR APRENDE. Como la vieja (comun/buscador-aprende.js, tablas consultas_log y sinonimos):
--  · coladas.preguntas: lo que se pregunta en el buscador, si lo entendió y si sirvió (👍 / 👎). Arriba salen las preguntas habituales.
--  · coladas.sinonimos: las palabras que se le enseñan («blancas» = «alsi9»). Las enseña quien apunta en Coladas (en la vieja,
--    «los usuarios con acceso completo»); las quita quien cambia los ajustes.

create table coladas.preguntas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  q           text not null check (length(q) between 1 and 300),
  modo        text check (modo is null or length(modo) <= 80),
  entendida   boolean not null default true,
  ignoradas   text[] not null default '{}',
  util        smallint check (util is null or util in (-1, 1)),
  origen      text unique,
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid()
);
comment on table coladas.preguntas is 'Lo que se pregunta en el buscador de Coladas, si lo entendió y si sirvió.';
create index on coladas.preguntas (empresa_id, creado desc);
alter table coladas.preguntas enable row level security;
grant select, insert, update on coladas.preguntas to authenticated;
grant all on coladas.preguntas to service_role;
create policy ver on coladas.preguntas for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.preguntas for insert to authenticated
  with check (nucleo.tiene_permiso('coladas.stock.ver', empresa_id) and creado_por = auth.uid());
-- el «¿te ha servido?» lo pone quien preguntó
create policy votar on coladas.preguntas for update to authenticated
  using (creado_por = auth.uid() and nucleo.tiene_permiso('coladas.stock.ver', empresa_id))
  with check (creado_por = auth.uid() and nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
select nucleo.activar_historial('coladas.preguntas');

create table coladas.sinonimos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references nucleo.empresas(id),
  palabra     text not null check (length(palabra) between 1 and 80),
  significa   text not null check (length(significa) between 1 and 200),
  creado      timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  unique (empresa_id, palabra)
);
comment on table coladas.sinonimos is 'Palabras enseñadas al buscador de Coladas: palabra → lo que quiere decir.';
alter table coladas.sinonimos enable row level security;
grant select, insert, update, delete on coladas.sinonimos to authenticated;
grant all on coladas.sinonimos to service_role;
create policy ver on coladas.sinonimos for select to authenticated using (nucleo.tiene_permiso('coladas.stock.ver', empresa_id));
create policy crear on coladas.sinonimos for insert to authenticated with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy cambiar on coladas.sinonimos for update to authenticated
  using (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id)) with check (nucleo.tiene_permiso('coladas.apunte.apuntar', empresa_id));
create policy quitar on coladas.sinonimos for delete to authenticated using (nucleo.tiene_permiso('coladas.ajuste.editar', empresa_id));
select nucleo.activar_historial('coladas.sinonimos');
