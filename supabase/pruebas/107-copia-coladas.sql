-- Copia de Coladas (scripts/copia-semanal/coladas.sql): de public.docs (app vieja, inventada aquí) a coladas.*.
-- Los fardos de cada colada tienen que salir igual; repetirla no duplica nada; lo que se quita en la vieja se quita. Todo inventado.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;

insert into nucleo.empresas (id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'fabrica-col', 'Fábrica');
insert into nucleo.centros (empresa_id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'n1', 'NAVE 1'), ('c7c7c7c7-0000-0000-0000-000000000001', 'n2', 'NAVE 2');
insert into nucleo.proveedores (empresa_id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'alu-uno', 'ALUMINIOS UNO');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-0000000000b1', 'c7c7c7c7-0000-0000-0000-000000000001', 'inyectora', 'Inyectora');
insert into nucleo.activos (empresa_id, tipo_id, codigo) values ('c7c7c7c7-0000-0000-0000-000000000001', 'c7c7c7c7-0000-0000-0000-0000000000b1', 'F7');
create table if not exists public.docs (col text, id text, data jsonb, primary key (col, id));
insert into public.docs values
  ('cfg', 'app', '{"minimos": {"Nave 1|L-2630": {"fardosNave": 30}}, "granalla": {"inicial": 1400, "min": 500}, "proveedores": ["Aluminios Uno", "Metales Dos"],
                   "candado": {"2026-09": {"ts": "2026-10-02T09:00:00Z", "por": "Jefa"}},
                   "paros": ["2026-10-09|Nave 1|Noche", "2026-10-10|G|Nave 2|Tarde"], "calendario": {"2026-10-12": 0}, "cargador": {"roto": 20}}'),
  ('maq', '2026-10', '{"items": [{"i": "q1", "f": "2026-10-02", "u": "Mañana", "m": "F7", "on": false, "az": true, "cu": true},
                                {"i": "q2", "f": "2026-10-03", "u": "Tarde", "m": "CARG|Nave 2", "on": false}, {"i": "q3", "f": "2026-10-03", "u": "Tarde", "m": "F99", "on": true}]}'),
  ('lotes', 'L01', '{"nombre": "COL-A", "material": "L-2630", "nave": "Nave 1", "donde": "nave", "proveedor": "Aluminios Uno", "albaran": "AB-1", "entrada": "2026-09-10", "fardosInv": 20, "kgInv": 14000}'),
  ('lotes', 'L02', '{"nombre": "COL-B", "material": "L-2521-B", "nave": "Nave 2", "donde": "externo", "proveedor": "Metales Dos", "albaran": "", "entrada": "2026-10-01", "fardosInv": 0, "kgInv": 0, "rara": 1}'),
  ('mov', '2026-09', '{"items": [{"i": "m1", "t": "C", "f": "2026-09-20", "u": "Mañana", "o": "L01", "fa": 3, "ts": 5},
                                {"i": "m0", "t": "C", "f": "2026-07-07", "h": true, "n": "C99", "fa": 3, "kg": 2100, "ml": "L-2521-B", "nv": "Nave 1"}]}'),
  ('mov', '2026-10', '{"items": [{"i": "m2", "t": "E", "f": "2026-10-01", "d": "L02", "fa": 30, "kg": 21000, "p": "Metales Dos", "a": "AB-2", "ft": "foto1"},
                                {"i": "m3", "t": "A", "f": "2026-10-05", "d": "L01", "fa": 1, "kg": 700, "n": "Recuento"},
                                {"i": "m4", "t": "T", "f": "2026-10-06", "o": "L02", "d": "L02", "fa": 0, "kg": 0, "n": "Subida"},
                                {"i": "m5", "t": "G", "f": "2026-10-07", "u": "Tarde", "kg": -40, "nv": "Nave 2"},
                                {"i": "m6", "t": "C", "f": "2026-10-08", "u": "Noche", "o": "LXX", "fa": 1}]}');

\ir ../../scripts/copia-semanal/coladas.sql

select pruebas.ok((select count(*) = 3 from nucleo.turnos where empresa_id = 'c7c7c7c7-0000-0000-0000-000000000001'), 'se crean los tres relevos');
select pruebas.ok((select count(*) = 2 from coladas.aleaciones where empresa_id = 'c7c7c7c7-0000-0000-0000-000000000001'), 'las dos aleaciones');
select pruebas.ok((select count(*) = 1 from nucleo.proveedores where lower(nombre) = 'aluminios uno'), 'el proveedor que ya estaba no se repite');
select pruebas.ok((select count(*) = 1 from nucleo.proveedores where nombre = 'Metales Dos'), 'y se crea el que falta');
select pruebas.ok((select count(*) = 2 from coladas.coladas), 'las dos coladas');
select pruebas.ok((select externo and albaran is null and extra = '{"rara": 1}' from coladas.coladas where nombre = 'COL-B'), 'externo, sin albarán y lo raro en extra');
select pruebas.ok((select count(*) = 6 from coladas.apuntes), 'seis apuntes (el de una colada que no existe no se copia)');
select pruebas.ok((select que from r_resumen where orden = 4 and cuantos = 1 and detalle = 'm6') is not null, 'y sale en el resumen');
select pruebas.ok((select historico and colada_o is null and kg = 2100 from coladas.apuntes where origen = 'apunte-viejo:m0'), 'el histórico, sin colada');
select pruebas.ok((select colada_o = colada_d from coladas.apuntes where tipo = 'T'), 'el traslado, de la colada a sí misma');
select pruebas.ok((select a.foto = 'foto1' and a.albaran = 'AB-2' and p.nombre = 'Metales Dos' from coladas.apuntes a join nucleo.proveedores p on p.id = a.proveedor_id where a.tipo = 'E'), 'la entrada con su foto, albarán y proveedor');
select pruebas.ok((select t.nombre = 'Mañana' and a.orden = 5 from coladas.apuntes a join nucleo.turnos t on t.id = a.turno_id where a.origen = 'apunte-viejo:m1'), 'el relevo y el orden');
select pruebas.ok((select count(*) = 1 from coladas.meses_cerrados where mes = '2026-09' and cerrado_por = 'Jefa'), 'el mes cerrado');
select pruebas.ok((select (valor->>'inicial')::numeric = 1400 from nucleo.ajustes where modulo = 'coladas' and clave = 'granalla'), 'la granalla');
select pruebas.ok((select jsonb_typeof(valor) = 'object' and (select count(*) from jsonb_object_keys(valor)) = 1 from nucleo.ajustes where modulo = 'coladas' and clave = 'minimos'), 'los mínimos');
select pruebas.ok((select cuantos = 0 from r_resumen where orden = 8), 'los fardos de cada colada, igual que en la vieja');
select pruebas.ok((select count(*) = 2 from coladas.maquinas_eventos), 'los cambios de máquinas (el de una máquina que no está, no)');
select pruebas.ok((select not e.en_marcha and e.granalla and a.codigo = 'L-2521-B' from coladas.maquinas_eventos e join coladas.aleaciones a on a.id = e.aleacion_id where e.clase = 'maquina'), 'parada, con granalla y AlSi12');
select pruebas.ok((select clase = 'cargador' and not en_marcha from coladas.maquinas_eventos where origen = 'maquina-vieja:q2'), 'el cargador roto de la nave 2');
select pruebas.ok((select count(*) = 2 and count(*) filter (where granalla) = 1 from coladas.paros), 'los «no hubo consumo» (uno de granalla)');
select pruebas.ok((select valor = '{"2026-10-12": 0}' from nucleo.ajustes where modulo = 'coladas' and clave = 'calendario'), 'el calendario');
select pruebas.ok((select valor = '[0, 3, 3, 3, 3, 2, 0]' from nucleo.ajustes where modulo = 'coladas' and clave = 'relevos_semana'), 'los relevos de cada día de la semana');
-- otra vez: no duplica; y lo quitado en la vieja se quita
update public.docs set data = jsonb_set(data, '{items}', (select jsonb_agg(x) from jsonb_array_elements(data->'items') x where x->>'i' <> 'm3')) where col = 'mov' and id = '2026-10';
\ir ../../scripts/copia-semanal/coladas.sql
select pruebas.ok((select count(*) = 5 from coladas.apuntes) and (select count(*) = 2 from coladas.coladas), 'repetida: sin duplicar y sin el ajuste quitado en la vieja');
select pruebas.ok((select count(*) = 2 from coladas.maquinas_eventos) and (select count(*) = 2 from coladas.paros), 'ni las máquinas ni los paros');
select pruebas.ok((select cuantos = 0 from r_resumen where orden = 8), 'y sigue cuadrando');
rollback;
