-- Almacén 0053: lo aprendido al leer albaranes con foto (texto → artículo). Todo inventado.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;
create function pruebas.falla(orden text, msg text) returns void language plpgsql as $$
begin
  begin execute orden; exception when others then raise notice 'ok: % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: % — debería haber dado error y no lo dio', msg;
end $$;
grant usage on schema pruebas to authenticated;
grant execute on all functions in schema pruebas to authenticated;
insert into nucleo.empresas (id, codigo, nombre) values ('b4b4b4b4-0000-0000-0000-000000000001', 'fabrica-p', 'Fábrica P'), ('b4b4b4b4-0000-0000-0000-000000000002', 'otra-p', 'Otra P');
insert into nucleo.empresa_modulos (empresa_id, modulo) values ('b4b4b4b4-0000-0000-0000-000000000001', 'almacen');
insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-000000000001', 'GUA', 'Guantes', 'ud'),
  ('b4b4b4b4-0000-0000-0000-0000000000d2', 'b4b4b4b4-0000-0000-0000-000000000001', 'TRA', 'Trapos', 'kg'), ('b4b4b4b4-0000-0000-0000-0000000000d9', 'b4b4b4b4-0000-0000-0000-000000000002', 'OTR', 'Otro', 'ud');
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b4e1'), ('00000000-0000-0000-0000-00000000b4c1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b4e1', 'Encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'Consulta');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b4b4b4b4-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b4e1', 'encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'solo_lectura')) x(u, r);


set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
select pruebas.ok(almacen.puede_leer_albaran('b4b4b4b4-0000-0000-0000-000000000001'), 'el encargado puede leer albaranes');
select pruebas.ok(not almacen.puede_leer_albaran('b4b4b4b4-0000-0000-0000-000000000002'), 'en otra unidad de trabajo, no');
insert into almacen.albaran_textos (empresa_id, texto, articulo_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'guante nitrilo t9', 'b4b4b4b4-0000-0000-0000-0000000000d1');
select pruebas.ok((select count(*) = 1 from almacen.albaran_textos), 'quien apunta enseña un texto');
update almacen.albaran_textos set articulo_id = 'b4b4b4b4-0000-0000-0000-0000000000d2' where texto = 'guante nitrilo t9';
select pruebas.ok((select articulo_id = 'b4b4b4b4-0000-0000-0000-0000000000d2' from almacen.albaran_textos), 'y lo corrige');
select pruebas.falla($q$insert into almacen.albaran_textos (empresa_id, texto, articulo_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'Con Mayúsculas', 'b4b4b4b4-0000-0000-0000-0000000000d1')$q$, 'el texto va normalizado (minúsculas)');
select pruebas.falla($q$insert into almacen.albaran_textos (empresa_id, texto, articulo_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'otro', 'b4b4b4b4-0000-0000-0000-0000000000d9')$q$, 'no vale un artículo de otra unidad de trabajo');
select pruebas.falla($q$insert into almacen.albaran_textos (empresa_id, texto, articulo_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'guante nitrilo t9', 'b4b4b4b4-0000-0000-0000-0000000000d1')$q$, 'un texto solo una vez');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.ok((select count(*) = 1 from almacen.albaran_textos), 'solo lectura lo ve');
select pruebas.ok(not almacen.puede_leer_albaran('b4b4b4b4-0000-0000-0000-000000000001'), 'pero no lee albaranes');
select pruebas.falla($q$insert into almacen.albaran_textos (empresa_id, texto, articulo_id) values ('b4b4b4b4-0000-0000-0000-000000000001', 'trapo', 'b4b4b4b4-0000-0000-0000-0000000000d2')$q$, 'ni enseña');
update almacen.albaran_textos set articulo_id = 'b4b4b4b4-0000-0000-0000-0000000000d1';
select pruebas.ok((select articulo_id = 'b4b4b4b4-0000-0000-0000-0000000000d2' from almacen.albaran_textos), 'ni cambia');
rollback;
