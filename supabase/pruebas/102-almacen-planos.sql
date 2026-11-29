-- Almacén 0059: planos de barras y de modelos de eje (revisiones que solo se añaden). Todo inventado.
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
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000b4e1'), ('00000000-0000-0000-0000-00000000b4c1');
insert into nucleo.usuarios (id, nombre) values ('00000000-0000-0000-0000-00000000b4e1', 'Encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'Consulta');
insert into nucleo.asignaciones (usuario_id, rol_id, empresa_id)
select x.u::uuid, (select id from nucleo.roles where codigo = x.r and empresa_id is null), 'b4b4b4b4-0000-0000-0000-000000000001'
  from (values ('00000000-0000-0000-0000-00000000b4e1', 'encargado'), ('00000000-0000-0000-0000-00000000b4c1', 'solo_lectura')) x(u, r);


insert into nucleo.articulos (id, empresa_id, codigo, nombre, unidad) values ('b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-000000000001', 'BE-01', 'Barra expulsora 01', 'ud');
insert into nucleo.almacenes (id, empresa_id, codigo, nombre, tipo) values ('b4b4b4b4-0000-0000-0000-0000000000a1', 'b4b4b4b4-0000-0000-0000-000000000001', 'gen', 'General', 'general');
insert into almacen.movimientos (empresa_id, tipo, articulo_id, almacen_id, cantidad) values ('b4b4b4b4-0000-0000-0000-000000000001', 'entrada', 'b4b4b4b4-0000-0000-0000-0000000000d1', 'b4b4b4b4-0000-0000-0000-0000000000a1', 6);
insert into almacen.eje_modelos (id, empresa_id, codigo) values ('b4b4b4b4-0000-0000-0000-0000000000c1', 'b4b4b4b4-0000-0000-0000-000000000001', '2.1.A');
insert into almacen.ejes (empresa_id, modelo_id, numero, codigo, estado) values ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000c1', 1, '101', 'planta'),
  ('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000c1', 2, '102', 'baja');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4e1', true);
select pruebas.ok(almacen.nueva_revision('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000d1', null, '{"por": "Encargado", "gen": {"L": 440, "d": 30}, "cotas": [{"n": "Ø cuerpo", "v": "Ø30"}]}') = 1, 'el encargado hace la Rev. 01 con las medidas');
select pruebas.ok((select atributos->'revisiones'->0->>'cambio' = 'Plano inicial' and (atributos->'revisiones'->0->>'stock')::numeric = 6 and atributos->'geometria'->>'L' = '440'
                     and (atributos->'revisiones'->0->>'nueva')::boolean from almacen.fichas where articulo_id = 'b4b4b4b4-0000-0000-0000-0000000000d1'),
                  'queda «Plano inicial», cuánto stock había y sus medidas');
select pruebas.falla($q$select almacen.nueva_revision('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000d1', null, '{"por": "Encargado", "gen": {"L": 445}}')$q$, 'una revisión nueva necesita qué cambia');
select pruebas.ok(almacen.nueva_revision('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000d1', null, '{"por": "Encargado", "cambio": "L 440 → 445", "gen": {"L": 445, "d": 30}}') = 2, 'la Rev. 02');
select pruebas.ok((select jsonb_array_length(atributos->'revisiones') = 2 and (atributos->'revisiones'->1->>'antes')::int = 1 from almacen.fichas
                   where articulo_id = 'b4b4b4b4-0000-0000-0000-0000000000d1'), 'la anterior queda en el historial');
select pruebas.falla($q$select almacen.nueva_revision('b4b4b4b4-0000-0000-0000-000000000001', null, 'b4b4b4b4-0000-0000-0000-0000000000c1', '{"por": "Encargado", "doc": {"ruta": "otra/planos/x.pdf"}}')$q$, 'el archivo tiene que estar en su carpeta');
select pruebas.ok(almacen.nueva_revision('b4b4b4b4-0000-0000-0000-000000000001', null, 'b4b4b4b4-0000-0000-0000-0000000000c1', '{"por": "Encargado", "doc": {"ruta": "b4b4b4b4-0000-0000-0000-000000000001/planos/x.pdf", "nombre": "x.pdf"}}') = 1,
  'un modelo de eje con el plano subido');
select pruebas.ok((select (revisiones->0->>'stock')::numeric = 1 from almacen.eje_modelos where id = 'b4b4b4b4-0000-0000-0000-0000000000c1'), 'cuenta los ejes que no están de baja');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b4c1', true);
select pruebas.falla($q$select almacen.nueva_revision('b4b4b4b4-0000-0000-0000-000000000001', 'b4b4b4b4-0000-0000-0000-0000000000d1', null, '{"por": "X", "cambio": "y", "gen": {"L": 1}}')$q$, 'solo lectura no hace revisiones');
reset role;
select pruebas.ok(jsonb_array_length(almacen._con_revisiones_nuevas('[{"n": 1}, {"n": 2, "nueva": true}]', '[{"n": 1, "vieja": true}]')) = 2, 'la copia conserva las hechas en la nueva');
rollback;
