-- Copia de Coladas (scripts/copia-semanal/coladas.sql): de public.docs (app vieja, inventada aquí) a coladas.*.
-- Los fardos de cada colada tienen que salir igual; repetirla no duplica nada; lo que se quita en la vieja se quita. Todo inventado.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;

insert into nucleo.empresas (id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'fabrica-col', 'Fábrica');
insert into nucleo.centros (empresa_id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'n1', 'NAVE 1'), ('c7c7c7c7-0000-0000-0000-000000000001', 'n2', 'NAVE 2');
insert into nucleo.proveedores (empresa_id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'alu-uno', 'ALUMINIOS UNO');
insert into nucleo.personas (empresa_id, nombre) values ('c7c7c7c7-0000-0000-0000-000000000001', 'hornero que ya esta');
insert into nucleo.tipos_activo (id, empresa_id, codigo, nombre) values ('c7c7c7c7-0000-0000-0000-0000000000b1', 'c7c7c7c7-0000-0000-0000-000000000001', 'inyectora', 'Inyectora');
insert into nucleo.activos (empresa_id, tipo_id, codigo) values ('c7c7c7c7-0000-0000-0000-000000000001', 'c7c7c7c7-0000-0000-0000-0000000000b1', 'F7');
create table if not exists public.docs (col text, id text, data jsonb, primary key (col, id));
create table if not exists public.sinonimos (app text, palabra text, significa text, por uuid, creado timestamptz default now());
create table if not exists public.consultas_log (id bigint, app text, q text, modo text, entendida boolean, ignoradas text[], util smallint, usuario uuid, creado timestamptz default now());
insert into public.sinonimos (app, palabra, significa, por) values ('coladas', 'Blancas', 'alsi9', '00000000-0000-0000-0000-00000000dead'), ('coladas', 'blancas', 'alsi 9', null), ('almacen', 'tornillo', 'perno', null);
insert into public.consultas_log (id, app, q, modo, entendida, ignoradas, util) values (1, 'coladas', 'consumo de este mes', 'mov', true, '{}', 1), (2, 'coladas', 'cuántas blancas', 'col', false, '{cuantas}', -1), (3, 'almacen', 'tornillos', null, true, '{}', null);
insert into public.docs values
  ('cfg', 'app', '{"minimos": {"Nave 1|L-2630": {"fardosNave": 30}}, "granalla": {"inicial": 1400, "min": 500}, "proveedores": ["Aluminios Uno", "Metales Dos"],
                   "candado": {"2026-09": {"ts": "2026-10-02T09:00:00Z", "por": "Jefa"}},
                   "reglas": [{"id": "r1", "m": "fardos_nave", "f": {"nave": "Nave 1", "mat": "L-2630"}, "op": "<", "n": 20, "niv": "bad", "activa": true}, {"id": "", "m": "x", "n": 1}],
                   "informes": [{"id": "u1", "nom": "Para gerencia", "bloques": ["c_cons", "c_stk"]}],
                   "paros": ["2026-10-09|Nave 1|Noche", "2026-10-10|G|Nave 2|Tarde"], "calendario": {"2026-10-12": 0}, "cargador": {"roto": 20},
                   "horn": {"lista": [{"id": "h1", "n": "Hornero Que Ya Esta"}, {"id": "h2", "n": "Hornero Nuevo"}, {"id": "h3", "n": "Hornero De Baja", "baja": true}],
                            "sem": {"2026-11-02": {"Nave 1|Mañana": ["h1"], "Nave 1|Mañana|cuchara": ["h2", "h1"], "Nave 2|Noche": ["h3"]}},
                            "dia": {"2026-11-04|Nave 1|Mañana": ["h2"]}},
                   "rdiarioN": {"Nave 1": {"f": "2026-10-06", "u": "Mañana", "ts": 1791273600000, "hora": "08:00", "nave": "Nave 1", "c": {"L01": 15}}},
                   "envioParte": {"tel": "34 600 000 000", "email": "jefe@ejemplo.invalid"},
                   "precios": {"2026-10": {"prov": {"ALUMINIOS UNO": 2787.5}, "provAz": {"METALES DOS": 2900}, "azul": 2850}, "2026-11": {"prov": {"NADIE": 1}}},
                   "pedidos": {"2026-10": {"METALES DOS": "4500123"}},
                   "plan": {"2026-10": {"camiones": [{"p": "Metales Dos", "m": "L-2521-B", "n": 3}], "consumo": {"Nave 2|L-2521-B": 12},
                            "entradas": [{"f": "2026-10-01", "k": "Nave 2|L-2521-B", "fa": 30, "o": "C", "p": "Metales Dos", "rec": {"f": "2026-10-01", "k": "Nave 2|L-2521-B", "l": "L02"}},
                                         {"f": "2026-10-20", "k": "", "fa": 37, "o": "C"}, {"f": "2026-10-21", "k": "Nave 1|L-2630", "fa": 10, "o": "B"}]}},
                   "provNave": {"Metales Dos": "Nave 2"},
                   "aprob": {"desde": "2026-10-01", "quien": ["x"], "ajuste_kg": 500}, "fab": {"2026-10": {"Nave 1|L-2630": {"ini": 14000, "fin": 13300.5, "raro": "x"}}}, "cierres": {"2026-09": {"enviado": "2026-10-01T08:00:00Z", "a": "jefe@ejemplo.invalid"}},
                   "recuentos": [{"f": "2026-10-06", "nave": "Nave 1", "donde": "nave", "n": 2, "de": 2, "dif": 1}, {"f": "2026-10-07", "nave": "Nave 2", "donde": "externo", "n": 1, "de": 3, "dif": 0}]}'),
  ('incid', '2026', '{"items": [{"i": "n1", "f": "2026-10-02", "ts": 1791000000000, "lote": "L01", "colada": "COL-A", "nave": "Nave 1", "mat": "L-2630", "prov": "Aluminios Uno",
                                  "tipo": "Mojados o con humedad", "estado": "reclamada", "fa": 2, "por": "Jefa"}]}'),
  ('rdh', 'hist', '{"items": [{"i": "r1", "f": "2026-10-05", "u": "Mañana", "ts": 1791187200000, "hora": "08:30", "nave": "Nave 1", "c": {"L01": 16, "LXX": 3}},
                              {"i": "r2", "f": "2026-10-06", "u": "Mañana", "ts": 1791273600000, "hora": "08:00", "nave": "Nave 1", "c": {"L01": 15}}]}'),
  ('maq', '2026-10', '{"items": [{"i": "q1", "f": "2026-10-02", "u": "Mañana", "m": "F7", "on": false, "az": true, "cu": true},
                                {"i": "q2", "f": "2026-10-03", "u": "Tarde", "m": "CARG|Nave 2", "on": false}, {"i": "q3", "f": "2026-10-03", "u": "Tarde", "m": "F99", "on": true}]}'),
  ('lotes', 'L01', '{"nombre": "COL-A", "material": "L-2630", "nave": "Nave 1", "donde": "nave", "proveedor": "Aluminios Uno", "albaran": "AB-1", "entrada": "2026-09-10", "fardosInv": 20, "kgInv": 14000}'),
  ('lotes', 'L02', '{"nombre": "COL-B", "material": "L-2521-B", "nave": "Nave 2", "donde": "externo", "proveedor": "Metales Dos", "albaran": "", "entrada": "2026-10-01", "fardosInv": 0, "kgInv": 0, "rara": 1}'),
  ('mov', '2026-09', '{"items": [{"i": "m1", "t": "C", "f": "2026-09-20", "u": "Mañana", "o": "L01", "fa": 3, "ts": 5},
                                {"i": "m0", "t": "C", "f": "2026-07-07", "h": true, "n": "C99", "fa": 3, "kg": 2100, "ml": "L-2521-B", "nv": "Nave 1"}]}'),
  ('mov', '2026-10', '{"items": [{"i": "m2", "t": "E", "f": "2026-10-01", "d": "L02", "fa": 30, "kg": 21000, "p": "Metales Dos", "a": "AB-2", "ft": "foto1"},
                                {"i": "m3", "t": "A", "f": "2026-10-05", "d": "L01", "fa": 1, "kg": 700, "n": "Recuento", "rel": ["2026-10-04|Tarde", "2026-10-05|Mañana"], "mot": "con"},
                                {"i": "m7", "t": "A", "f": "2026-10-05", "o": "L01", "fa": 1, "kg": 700, "apr": {"est": "ok", "por": "Jefa Vieja", "uid": "nadie", "ts": 1791273600000}},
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
select pruebas.ok((select count(*) = 7 from coladas.apuntes), 'siete apuntes (el de una colada que no existe no se copia)');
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
select pruebas.ok((select extra->'rel' = jsonb_build_array('2026-10-04|' || (select id from nucleo.turnos where nombre = 'Tarde' and empresa_id = 'c7c7c7c7-0000-0000-0000-000000000001'),
                                                         '2026-10-05|' || (select id from nucleo.turnos where nombre = 'Mañana' and empresa_id = 'c7c7c7c7-0000-0000-0000-000000000001'))
                     and extra->>'mot' = 'con' from coladas.apuntes where origen = 'apunte-viejo:m3'), 'los relevos de un ajuste del recuento, con su id');
select pruebas.ok((select count(*) = 2 from coladas.recuentos), 'los recuentos (el último de la nave no se repite)');
select pruebas.ok((select contado = jsonb_build_object((select id from coladas.coladas where nombre = 'COL-A'), 16) and hora = '08:30' from coladas.recuentos where fecha = '2026-10-05'), 'lo contado, con las coladas nuevas');
select pruebas.ok((select count(*) = 3 from coladas.horneros), 'los tres horneros');
select pruebas.ok((select count(*) = 1 from nucleo.personas where lower(nombre) = 'hornero que ya esta'), 'el que ya tenía ficha no se repite');
select pruebas.ok((select categoria = 'Hornero' from nucleo.personas where nombre = 'Hornero Nuevo'), 'al que no tenía se le hace su ficha');
select pruebas.ok((select h.baja is not null from coladas.horneros h join nucleo.personas p on p.id = h.persona_id where p.nombre = 'Hornero De Baja'), 'el de baja, de baja');
select pruebas.ok((select count(*) = 3 from coladas.horneros_semana where lunes = '2026-11-02'), 'la semana: tres casillas');
select pruebas.ok((select cardinality(personas) = 2 and personas[1] = (select id from nucleo.personas where nombre = 'Hornero Nuevo') from coladas.horneros_semana where puesto = 'cuchara'), 'la cuchara, con dos y en su orden');
select pruebas.ok((select count(*) = 1 from coladas.horneros_dia where fecha = '2026-11-04' and puesto = 'carga'), 'el cambio de un día');
select pruebas.ok((select (select count(*) from jsonb_object_keys(valor)) = 3 from nucleo.ajustes where modulo = 'coladas' and clave = 'rotacion'), 'la rotación de los relevos');
select pruebas.ok((select valor->>'tel' = '34600000000' from nucleo.ajustes where modulo = 'coladas' and clave = 'envio_parte'), 'a quién se manda el parte');
select pruebas.ok((select count(*) = 2 from coladas.recuentos_fisicos) and (select externo and contadas = 1 and de = 3 from coladas.recuentos_fisicos where fecha = '2026-10-07'), 'los recuentos físicos');
select pruebas.ok((select (valor->'2026-10'->((select id::text from nucleo.centros where nombre = 'NAVE 1' and empresa_id = 'c7c7c7c7-0000-0000-0000-000000000001') || '|' ||
                          (select id::text from coladas.aleaciones where codigo = 'L-2630')))::jsonb = '{"ini": 14000, "fin": 13300.5}' from nucleo.ajustes where modulo = 'coladas' and clave = 'fab'), 'las cifras de la fábrica, con la nave y la aleación nuevas');
select pruebas.ok((select valor->'2026-09'->>'a' = 'jefe@ejemplo.invalid' from nucleo.ajustes where modulo = 'coladas' and clave = 'cierres'), 'los cierres mandados');
select pruebas.ok((select valor = '{"desde": "2026-10-01", "ajuste_kg": 500}' from nucleo.ajustes where modulo = 'coladas' and clave = 'aprobaciones'), 'qué pide visto bueno (sin la lista de personas)');
select pruebas.ok((select estado = 'ok' and creado_por is null and origen like '%|Jefa Vieja' from coladas.aprobaciones), 'el visto bueno de la vieja, con quién lo dio');
select pruebas.ok((select count(*) = 3 from coladas.precios), 'los precios (el de un proveedor que no está, no)');
select pruebas.ok((select eur_t = 2850 and proveedor_id is null from coladas.precios where origen like '%azul'), 'el general de AlSi12');
select pruebas.ok((select p.eur_t = 2900 and a.codigo = 'L-2521-B' from coladas.precios p join coladas.aleaciones a on a.id = p.aleacion_id join nucleo.proveedores v on v.id = p.proveedor_id where v.nombre = 'Metales Dos'), 'el de AlSi12 de un proveedor');
select pruebas.ok((select numero = '4500123' from coladas.pedidos), 'el nº de pedido');
select pruebas.ok((select jsonb_array_length(valor) = 2 from nucleo.ajustes where modulo = 'coladas' and clave = 'proveedores'), 'los dos proveedores de aluminio');
select pruebas.ok((select camiones = 3 from coladas.plan_camiones), 'los camiones contratados');
select pruebas.ok((select count(*) = 3 from coladas.plan_entradas), 'los camiones del calendario');
select pruebas.ok((select rec_colada = (select id from coladas.coladas where nombre = 'COL-B') and rec_fecha = '2026-10-01' from coladas.plan_entradas where fecha = '2026-10-01'), 'el recibido, con su entrada');
select pruebas.ok((select centro_id is null and aleacion_id is null from coladas.plan_entradas where fecha = '2026-10-20'), 'el por decidir');
select pruebas.ok((select tipo = 'B' from coladas.plan_entradas where fecha = '2026-10-21'), 'la traída del externo');
select pruebas.ok((select (select count(*) from jsonb_object_keys(valor->'2026-10')) = 1 from nucleo.ajustes where modulo = 'coladas' and clave = 'plan_consumo'), 'el consumo previsto');
select pruebas.ok((select (select count(*) from jsonb_object_keys(valor)) = 1 from nucleo.ajustes where modulo = 'coladas' and clave = 'nave_proveedor'), 'la nave en la que descarga un proveedor');
select pruebas.ok((select jsonb_typeof(valor->'max') = 'object' and valor->'sin' = '[5]' from nucleo.ajustes where modulo = 'coladas' and clave = 'descargas'), 'las reglas de descarga');
select pruebas.ok((select estado = 'reclamada' and fardos = 2 and colada_id = (select id from coladas.coladas where nombre = 'COL-A') from coladas.incidencias), 'la incidencia, con su colada');
select pruebas.ok((select jsonb_array_length(valor) = 9 from nucleo.ajustes where modulo = 'coladas' and clave = 'tipos_incidencia'), 'los tipos de incidencia');
select pruebas.ok((select jsonb_array_length(valor) = 1 and valor->0->>'m' = 'fardos_nave' and valor->0->>'niv' = 'bad' and (valor->0->>'n')::int = 20
    from nucleo.ajustes where modulo = 'coladas' and clave = 'reglas'), 'las reglas (la mala se queda fuera)');
select pruebas.ok((select (valor->0->'f'->>'nave')::uuid = (select id from r_nave where vieja = 'nave1') from nucleo.ajustes where modulo = 'coladas' and clave = 'reglas'), 'la regla, con la nave de la base de datos');
select pruebas.ok((select (valor->0->'f'->>'mat')::uuid = (select id from coladas.aleaciones where codigo = 'L-2630') from nucleo.ajustes where modulo = 'coladas' and clave = 'reglas'), 'la regla, con la aleación de la base de datos');
select pruebas.ok((select valor->0->>'nom' = 'Para gerencia' and valor->0->'opts' = '{}' from nucleo.ajustes where modulo = 'coladas' and clave = 'informes'), 'los informes especiales');
select pruebas.ok((select count(*) = 1 and max(significa) in ('alsi9', 'alsi 9') and max(palabra) = 'blancas' from coladas.sinonimos), 'las palabras enseñadas de Coladas (una vez cada una)');
select pruebas.ok((select count(*) = 2 and sum(util) = 0 and bool_and(creado_por is null) from coladas.preguntas), 'las preguntas de Coladas, con su voto');
-- lo cambiado en la nueva se respeta al repetir
update coladas.horneros_semana set personas = '{}', origen = null where puesto = 'cuchara';
-- otra vez: no duplica; y lo quitado en la vieja se quita
update public.docs set data = jsonb_set(data, '{items}', (select jsonb_agg(x) from jsonb_array_elements(data->'items') x where x->>'i' <> 'm3')) where col = 'mov' and id = '2026-10';
\ir ../../scripts/copia-semanal/coladas.sql
select pruebas.ok((select count(*) = 6 from coladas.apuntes) and (select count(*) = 2 from coladas.coladas), 'repetida: sin duplicar y sin el ajuste quitado en la vieja');
select pruebas.ok((select count(*) = 2 from coladas.maquinas_eventos) and (select count(*) = 2 from coladas.paros), 'ni las máquinas ni los paros');
select pruebas.ok((select cuantos = 0 from r_resumen where orden = 8), 'y sigue cuadrando');
select pruebas.ok((select count(*) = 2 from coladas.recuentos) and (select count(*) = 3 from coladas.horneros) and (select count(*) = 3 from coladas.horneros_semana), 'ni los recuentos ni los horneros');
select pruebas.ok((select count(*) = 2 from coladas.recuentos_fisicos), 'ni los recuentos físicos');
select pruebas.ok((select count(*) = 1 from coladas.aprobaciones), 'ni los vistos buenos');
select pruebas.ok((select count(*) = 3 from coladas.precios) and (select count(*) = 1 from coladas.pedidos), 'ni los precios ni los pedidos');
select pruebas.ok((select count(*) = 3 from coladas.plan_entradas) and (select count(*) = 1 from coladas.plan_camiones), 'ni el plan');
select pruebas.ok((select count(*) = 1 from coladas.incidencias), 'ni las incidencias');
select pruebas.ok((select cardinality(personas) = 0 from coladas.horneros_semana where puesto = 'cuchara'), 'y lo cambiado en la nueva se queda');
rollback;
