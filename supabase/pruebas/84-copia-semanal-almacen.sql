-- Copia semanal del Almacén (scripts/copia-semanal/almacen.sql): de public.docs (app vieja, inventada aquí) a almacen.*.
-- El stock de la nueva tiene que salir igual que el de la vieja; repetirla no duplica nada. Todo inventado.
begin;
create schema pruebas;
create function pruebas.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;

insert into nucleo.empresas (id, codigo, nombre) values ('c4c4c4c4-0000-0000-0000-000000000001', 'fabrica-prueba', 'Fábrica');
insert into nucleo.centros (empresa_id, codigo, nombre) values ('c4c4c4c4-0000-0000-0000-000000000001', 'nave', 'NAVE 1');

create table if not exists public.docs (col text, id text, data jsonb, primary key (col, id));
insert into public.docs values ('alm_cat', 'app', $j${
  "articulos": [
    {"id": "pist-80", "cod": "P-80", "desc": "Pistón Ø 80", "fam": "piston", "ud": "ud", "min": 2, "pp": 4, "prov": "taller-x", "almPpal": "gen",
     "iny": ["F1", "F2"], "porMaq": 1, "precio": "25.5", "pedido": "2026-11-09", "pedCant": 6, "diam": "80", "activo": true, "sinAviso": true},
    {"id": "guante", "cod": null, "desc": "Guantes de nitrilo", "fam": "consumible", "ud": "ud", "min": 0, "pp": 0, "precio": 2.1, "activo": true, "inf": "persona-a"},
    {"id": "aceite", "cod": "AC-1", "desc": "Aceite hidráulico", "fam": "consumible", "ud": "l", "min": 50, "pp": 0, "activo": false}
  ],
  "almacenes": [
    {"id": "gen", "nom": "Almacén general", "nave": null, "tipo": "central"},
    {"id": "n1", "nom": "Producción N1A", "nave": "Nave 1", "tipo": "produccion"},
    {"id": "n2", "nom": "Producción N2", "nave": "Nave 2", "tipo": "produccion"},
    {"id": "abc123xyz789", "nom": "Baldas de aceites", "nave": null, "tipo": null}
  ],
  "proveedores": [{"id": "taller-x", "nom": "Taller Inventado", "tel": "600000000", "plazo": 7}],
  "maquinas": [{"id": "F1", "cod": "F1", "nave": "Nave 1", "hoy": {"cont": "k1", "contF": "2026-11-05"}}, {"id": "F2", "cod": "F2", "nave": "Nave 2", "notas": "de prueba"}],
  "operarios": [{"id": "op-0", "nom": null, "num": "37"}, {"id": "op-1", "nom": "Pepe Inventado", "num": "40"}],
  "gest": {"lista": [{"id": "gst1", "n": "Gestor Uno"}], "sem": {"2026-11-09": {"Mañana": ["gst1"], "Tarde": [], "Noche": []}}, "dia": {}},
  "dot": {"n1": {"pist-80": 2, "guante": 50}, "n2": {"pist-80": 0}},
  "modelos": [{"id": "m-1", "cod": "2.1.A", "ref": "MODELO X", "iny": "F1-2", "min": 2, "precioRep": 200}],
  "ejePend": [{"id": "pd1", "f": "2026-10-20", "maq": "F1", "mods": ["2.1.A"], "pist": "p1", "diam": "Ø 80", "motivo": "ROTURA"}],
  "ejeRecup": [{"id": "pd2", "f": "2026-10-21", "fPist": "2026-10-19", "maq": "F2", "mods": ["2.1.A"], "motivo": "PISTÓN AGARROTADO"}],
  "ejeStat": {"agarr": {"rec": 3, "rep": 1}}, "revEjes": {"desde": "2026-10-01"}, "tquit": {"ini": "2026-11-10", "base": {"pist-80": 2}, "baja": []},
  "contCfg": {"e220": {"art": "aceite", "cap": 1000, "dens": 0.9}}, "contIni": {"Nave 1|pre": "2026-11-03"}, "rondaOrden": ["ag", "c1"],
  "contens": [{"id": "k1", "cod": "D5-01", "num": "01", "tipo": "D5", "estado": "estanteria", "peg": "verde", "grab": "TE 12/24", "notas": null, "alta": "2026-11-02"},
              {"id": "k2", "cod": "A1-03", "num": "03", "tipo": "A1", "estado": "taller", "peg": "", "alta": "2026-11-02"}],
  "albMap": {"guantes nitrilo t 9": "guante", "no existe": "fantasma"}, "aprob": {"desde": "2026-11-07", "quien": ["alguien"], "baja_eje": true, "salida_eur": 300}, "ajustes": {"ultInfPers": {"persona-a": "2026-11-20"}, "taller": "taller-x", "infP": {"nom": "Persona Inventada", "email": "inventada@ejemplo.invalid"}, "ultInfPist": "2026-10-03"},
  "pusados": {"ev": [
    {"id": "pu1", "t": "cuenta", "f": "2026-10-01", "ts": 1790000000000, "b": {"Z1": {"Ø 80": 2}, "Z2": {"Ø 80": 1}, "R": {}, "M": {}, "C": {}}},
    {"id": "pu2", "t": "saca", "f": "2026-10-06", "ts": 1790000000001, "nv": "N2", "d": "Ø 80", "n": 1, "maq": "F2"},
    {"id": "pu3", "t": "recep", "f": "2026-10-07", "ts": 1790000000002, "ok": {"Ø 90": 1}, "como": {"Ø 90": "Ø 80"}, "alm": "gen", "movs": [{"id": "m2"}]}
  ]}
}$j$);
insert into public.docs values ('alm_mov', '2026-10', $j${"items": [
  {"id": "m1", "f": "2026-10-01", "ts": 1790000000000, "tipo": "entrada", "alm": "gen", "art": "pist-80", "cant": 10, "prov": "taller-x", "alb": "A-1", "ped": "2026-09-28"},
  {"id": "m2", "f": "2026-10-02", "tipo": "entrada", "alm": "gen", "art": "guante", "cant": 200},
  {"id": "m3", "f": "2026-10-03", "tipo": "traslado", "alm": "gen", "dest": "n1", "art": "pist-80", "cant": 3},
  {"id": "m4", "f": "2026-10-04", "tipo": "salida", "alm": "n1", "art": "pist-80", "cant": 1, "maq": "F1", "nave": "Nave 1A", "resp": "KEPA", "gest": "gst1", "u": "Mañana"},
  {"id": "m5", "f": "2026-10-05", "tipo": "salida", "alm": "gen", "art": "guante", "cant": 20, "maqs": ["F1", "F2", "F99"], "nave": "Nave 2", "inc": "inc1", "motivo": "Rotura"}
]}$j$);
insert into public.docs values ('alm_pist', '2026', $j${"items": [
  {"id": "p1", "f": "2026-10-04", "ts": 1790000000003, "maq": "F1", "diam": "Ø 80", "cant": 1, "motivo": "DESGASTE", "dest": "ZONA DE PISTONES USADOS",
   "resp": "KEPA", "gest": "gst1", "u": "Mañana", "movId": "m4", "sap": {"f": "2026-10-05", "ts": 1, "por": "X"}},
  {"id": "p2", "f": "2026-10-05", "ts": 1790000000004, "maq": "F99", "diam": "Ø 80", "cant": 1, "motivo": "ROTURA", "dest": "DESECHADO", "movId": "m5"}
]}$j$);
insert into public.docs values ('alm_ejes', 'e-2.1.A-1', '{"cod": "2.1.A-1", "mod": "2.1.A", "num": 1, "estado": "planta", "maq": "F1", "maqF": "2026-10-01", "marcado": true}');
insert into public.docs values ('alm_ejes', 'e-2.1.A-2', '{"cod": "2.1.A-2", "mod": "2.1.A", "num": 2, "estado": "reparacion", "marcado": false}');
insert into public.docs values ('alm_ejes', 'e-9.9.Z-1', '{"cod": "9.9.Z-1", "mod": "9.9.Z", "num": 1, "estado": "planta"}');
insert into public.docs values ('alm_rep', '2026', $j${"items": [{"id": "r1", "eje": "2.1.A-2", "alta": "2026-10-10", "desp": "ROSCA ROTA", "env": "2026-10-11", "maq": "F2", "pend": "pd3", "traer": "2026-10-25"},
  {"id": "r2", "eje": "2.1.A-1", "alta": "2026-09-01", "desp": "FUGA", "env": "2026-09-02", "rec": "2026-09-20", "res": "ok", "alb": "123A26"}]}$j$);
insert into public.docs values ('alm_inc', 'lista', $j${"items": [{"id": "i1", "lin": [{"k": "a", "art": "guante", "movId": "m5", "sap": {"f": "2026-10-09"}}]}]}$j$);
insert into public.docs values ('alm_mov', '2026-11', $j${"items": [
  {"id": "m6", "f": "2026-11-01", "tipo": "ajuste", "alm": "gen", "art": "guante", "cant": -5, "contado": 175, "teorico": 180, "motivo": "Recuento"},
  {"id": "m7", "f": "2026-11-02", "tipo": "salida", "alm": "gen", "art": "no-existe", "cant": 1}
]}$j$);

insert into public.docs values ('alm_cont', '2026', $j${"items": [
  {"id": "l1", "f": "2026-11-02", "ts": 1, "nave": "Nave 1", "c": {"e220": 39073, "gli": 119280}, "por": "Inventado"},
  {"id": "l2", "f": "2026-11-03", "ts": 2, "nave": "Nave 1", "c": {"e220": 39091}},
  {"id": "l3", "f": "2026-11-03", "ts": 3, "nave": "Nave 2", "c": {"e220": 66866}, "grg": {"e220": {"ab": 300}, "i46": {"ab": 750, "ar": 390}}},
  {"id": "l4", "f": "2026-11-03", "ts": 4, "nave": "Agua", "c": {"agua": 1234.5}},
  {"id": "g1", "f": "2026-11-04", "ts": 5, "dep": "gli", "tipo": "nivel", "n": 15000}]}$j$);
insert into public.docs values ('alm_aver', 'lista', $j${"items": [{"id": "av1", "n": 7, "f": "2026-10-30", "t": "Resistencia con fallo", "maq": "F1", "causa": "Desgaste normal", "evit": false,
  "estado": "cerrada", "fc": "2026-11-01", "resp": "Mañana", "links": [{"k": "m", "id": "m5", "f": "2026-10-05"}, {"k": "p", "id": "p2", "f": "2026-10-05"}, {"k": "q", "id": "no-esta"}]},
  {"id": "av2", "n": 8, "f": "2026-11-02", "t": "Eje roto", "maq": "F2", "estado": "abierta", "links": []}]}$j$);
insert into public.docs values ('alm_ronda', '2026', '{"items": [{"id": "r1", "f": "2026-11-25", "ts": 1, "paso": "p1"}, {"id": "r2", "f": "2026-11-26", "ts": 2, "paso": "gr", "nada": true}]}');
insert into public.docs values ('alm_brec', 'lista', $j${"items": [{"id": "b1", "f": "2026-10-05", "art": "pist-80", "maq": "F1", "cant": 2, "mov": "m5", "por": "Inventado",
  "env": {"f": "2026-10-08", "prov": "taller-x", "alb": "E-1"}, "vuelta": [{"f": "2026-10-20", "cant": 1, "art": "guante", "eur": 30, "alb": "V-1", "mov": "m2"}], "chat": [{"f": "2026-10-21", "cant": 1}]}]}$j$);

\ir ../../scripts/copia-semanal/almacen.sql

create temp table vieja_stock as
select i->>'art' art, l alm, sum(c) cant from public.docs d, jsonb_array_elements(d.data->'items') i,
  lateral (values (i->>'alm', case i->>'tipo' when 'salida' then -(i->>'cant')::numeric when 'traslado' then -(i->>'cant')::numeric else (i->>'cant')::numeric end),
                  (case when i->>'tipo' = 'traslado' then i->>'dest' end, (i->>'cant')::numeric)) x(l, c)
 where d.col = 'alm_mov' and l is not null and i->>'art' <> 'no-existe' group by 1, 2;
create temp table nueva_stock as
select a.vieja art, l.vieja alm, s.cantidad cant from almacen.stock s
  join almacen.equivalencias a on a.clase = 'articulo' and a.nueva = s.articulo_id
  join almacen.equivalencias l on l.clase = 'almacen' and l.nueva = s.almacen_id;

do $$
declare e uuid := 'c4c4c4c4-0000-0000-0000-000000000001';
begin
  perform pruebas.ok((select count(*) from nucleo.articulos where empresa_id = e) = 3, '3 artículos');
  perform pruebas.ok((select codigo from nucleo.articulos where empresa_id = e and nombre = 'Guantes de nitrilo') = 'guantes-de-nitrilo', 'sin código: uno legible');
  perform pruebas.ok((select baja is not null from nucleo.articulos where empresa_id = e and codigo = 'AC-1'), 'el inactivo, de baja');
  perform pruebas.ok((select count(*) from nucleo.almacenes where empresa_id = e) = 4, '4 almacenes');
  perform pruebas.ok((select tipo from nucleo.almacenes where empresa_id = e and codigo = 'n1') = 'produccion', 'producción');
  perform pruebas.ok((select codigo from nucleo.almacenes where empresa_id = e and nombre = 'Baldas de aceites') = 'baldas-de-aceites', 'id raro: código legible');
  perform pruebas.ok((select count(*) from nucleo.centros where empresa_id = e) = 2, 'se crea la Nave 2 y se usa la NAVE 1 que había');
  perform pruebas.ok((select c.nombre from nucleo.activos a join nucleo.centros c on c.id = a.centro_id where a.empresa_id = e and a.codigo = 'F2') = 'NAVE 2', 'máquina en su nave');
  perform pruebas.ok((select count(*) from almacen.dotacion where empresa_id = e) = 2, 'dotación (sin las de 0)');
  perform pruebas.ok((select f.punto_pedido = 4 and f.plazo_dias is null and cardinality(f.maquinas) = 2 and f.pedido_en = '2026-11-09' and f.atributos->>'diametro' = '80'
                        from almacen.fichas f join nucleo.articulos a on a.id = f.articulo_id where a.codigo = 'P-80'), 'ficha del pistón');
  perform pruebas.ok((select p.precio from almacen.precios p join nucleo.articulos a on a.id = p.articulo_id where a.codigo = 'P-80') = 25.5, 'precio en texto');
  perform pruebas.ok((select count(*) from nucleo.personas where empresa_id = e) = 3, '2 operarios y 1 gestor');
  perform pruebas.ok(exists (select 1 from nucleo.personas where empresa_id = e and nombre = 'Operario 37')
                     and exists (select 1 from nucleo.personas where empresa_id = e and nombre = 'Pepe Inventado (40)'), 'nombres de operarios');
  perform pruebas.ok((select count(*) from almacen.gestores where empresa_id = e) = 1, 'gestor de relevo');
  perform pruebas.ok((select (valor->'semanas'->'2026-11-09'->'Mañana'->>0)::uuid = (select persona_id from almacen.gestores where empresa_id = e)
                        and valor->'rotacion'->>'Mañana' = 'Noche' from nucleo.ajustes where empresa_id = e and clave = 'gestores_relevo'), 'relevos de los gestores');
  perform pruebas.ok((select f.sin_aviso from almacen.fichas f join nucleo.articulos a on a.id = f.articulo_id where a.codigo = 'P-80'), 'sin aviso');
  perform pruebas.ok((select count(*) from almacen.movimientos where empresa_id = e) = 6, '6 movimientos (el del artículo que no está, no)');
  perform pruebas.ok((select m.extra->>'se_lo_llevo' = 'KEPA' and m.extra->>'nave' = 'Nave 1A' and c.nombre = 'NAVE 1' and m.gestor_id is not null and cardinality(m.activos) = 1
                        from almacen.movimientos m join nucleo.centros c on c.id = m.centro_id where m.origen = 'colada-mapri:alm_mov:m4'), 'salida: quién como texto, nave, gestor, máquina');
  perform pruebas.ok((select perdida and cardinality(activos) = 2 from almacen.movimientos where origen = 'colada-mapri:alm_mov:m5'), 'pérdida y la máquina que no está, fuera');
  perform pruebas.ok((select proveedor_id is not null and albaran = 'A-1' and pedido_en = '2026-09-28' from almacen.movimientos where origen = 'colada-mapri:alm_mov:m1'), 'entrada con proveedor');
  perform pruebas.ok((select count(*) from vieja_stock v full join nueva_stock n using (art, alm) where v.cant is distinct from n.cant) = 0, 'stock igual que en la vieja');
  perform pruebas.ok((select cuantos from r_resumen where orden = 10) = 1, 'aviso del artículo que no está');
  perform pruebas.ok((select detalle from r_resumen where orden = 11) = 'F99', 'aviso de la máquina que no está');
  perform pruebas.ok((select count(*) from almacen.pistones where empresa_id = e) = 1, 'pistones: el de la máquina que no está, no');
  perform pruebas.ok((select destino = 'zona' and quien_texto = 'KEPA' and relevo = 'Mañana' and gestor_id is not null and movimiento_id is not null
                        from almacen.pistones where origen = 'colada-mapri:alm_pist:p1'), 'cambio de pistón con su salida, destino y quién');
  perform pruebas.ok((select count(*) from almacen.sap where empresa_id = e) = 2, 'marcas de SAP: del cambio y de la pérdida');
  perform pruebas.ok((select count(*) from almacen.usados where empresa_id = e) = 3, 'zona de usados: los tres apuntes');
  perform pruebas.ok((select (datos->'zonas'->(select id::text from nucleo.centros where empresa_id = e and nombre = 'NAVE 2')->>'Ø 80')::int = 1
                        from almacen.usados where tipo = 'cuenta'), 'recuento por nave');
  perform pruebas.ok((select datos->>'maquina' is not null from almacen.usados where tipo = 'saca'), 'sacado del eje con su máquina');
  perform pruebas.ok((select cardinality(movimientos) = 1 from almacen.usados where tipo = 'recep'), 'recepción con su entrada');
  perform pruebas.ok((select valor->'rebaje'->'Ø 90'->>0 = 'Ø 80' and valor->>'taller' is not null from nucleo.ajustes where empresa_id = e and clave = 'pistones'), 'ajuste de pistones');
  perform pruebas.ok((select valor->>'ultimo' = '2026-10-03' from nucleo.ajustes where empresa_id = e and clave = 'informe_pistones'), 'informe diario');
  perform pruebas.ok((select cardinality(inyectoras) = 2 and minimo = 2 from almacen.eje_modelos where empresa_id = e), 'modelo de eje con sus dos inyectoras (F1-2)');
  perform pruebas.ok((select count(*) from almacen.ejes where empresa_id = e) = 2, 'ejes (el de un modelo que no está, no)');
  perform pruebas.ok((select maquina_id is not null and marcado from almacen.ejes where codigo = '2.1.A-1'), 'puesto en la F1 y grabado');
  perform pruebas.ok((select count(*) from almacen.eje_reparaciones where empresa_id = e) = 2, 'sus reparaciones');
  perform pruebas.ok((select resultado is null and traer = '2026-10-25' and cuarentena_id is not null from almacen.eje_reparaciones where desperfecto = 'ROSCA ROTA'),
                     'la abierta, pedida al taller y unida a su cuarentena');
  perform pruebas.ok((select count(*) filter (where resuelta is null) = 1 and count(*) filter (where resuelta = 'recuperado') = 1
                        and count(*) filter (where resuelta = 'preparado') = 1 from almacen.eje_cuarentena where empresa_id = e), 'cuarentena: abierta, recuperada y preparada');
  perform pruebas.ok((select piston_id is not null from almacen.eje_cuarentena where origen = 'colada-mapri:ejepend:pd1'), 'unida a su cambio de pistón');
  perform pruebas.ok((select valor->'agarr_base'->>'rec' = '3' and valor->>'revision_desde' = '2026-10-01' from nucleo.ajustes where empresa_id = e and clave = 'ejes'), 'ajuste de ejes');
  perform pruebas.ok((select jsonb_array_length(valor->'secciones') = 3 and valor->'tolvas'->>'desde' = '2026-11-10'
                        and (select (b.value)::int from jsonb_each_text(valor->'tolvas'->'base') b) = 2 from nucleo.ajustes where empresa_id = e and clave = 'recambios'),
                     'ajuste de recambios con las tolvas quitadas de la vieja');
  perform pruebas.ok((select count(*) = 1 and bool_and(cantidad = 2 and enviado = '2026-10-08' and albaran = 'E-1' and movimiento_id is not null and maquina_id is not null
                        and proveedor_id is not null) from almacen.fuera where empresa_id = e), 'la barra rota guardada, mandada al taller');
  perform pruebas.ok((select count(*) = 2 and count(*) filter (where tipo = 'vuelta' and importe = 30 and movimiento_id is not null) = 1 from almacen.fuera_vueltas where empresa_id = e),
                     'lo que volvió y lo que fue a chatarra');
  perform pruebas.ok((select count(*) = 2 from almacen.contenedores where empresa_id = e), 'los contenedores');
  perform pruebas.ok((select count(*) = 11 from almacen.contadores where empresa_id = e), 'los 11 contadores (5 por nave y el agua)');
  perform pruebas.ok((select densidad = 0.9 and articulo_id is not null from almacen.contadores where codigo = 'n1-e220'), 'con la densidad y el aceite de los ajustes de la vieja');
  perform pruebas.ok((select contar_desde = '2026-11-03' from almacen.contadores where codigo = 'n1-pre'), 'y el «empezar de nuevo»');
  perform pruebas.ok((select pista like '%Itron%' from almacen.contadores where codigo = 'agua') and (select pista like '%TOTALE%' from almacen.contadores where codigo = 'n2-i46'),
                     'con la pista para leerlos con foto');
  perform pruebas.ok((select count(*) from almacen.lecturas where empresa_id = e) = 5, 'las lecturas, una por contador y día');
  perform pruebas.ok((select valor = 1234.5 from almacen.lecturas l join almacen.contadores k on k.id = l.contador_id where k.codigo = 'agua'), 'la del agua');
  perform pruebas.ok((select count(*) = 2 and count(*) filter (where arriba is null and abajo = 300) = 1 from almacen.grg_niveles where empresa_id = e), 'el cambio y el nivel de los GRG');
  perform pruebas.ok((select nivel = 15000 from almacen.depositos where empresa_id = e), 'el nivel del depósito de glicol');
  perform pruebas.ok((select jsonb_array_length(valor->'pasos') = 10 and valor->'pasos'->0->>'id' = 'ag' and valor->'pasos'->1->>'id' = 'c1'
                        and jsonb_array_length(valor->'pasos'->1->'contadores') = 4 from nucleo.ajustes where empresa_id = e and clave = 'ronda'), 'los 10 pasos de la ronda, en el orden de la vieja');
  perform pruebas.ok((select count(*) = 2 and count(*) filter (where nada) = 1 from almacen.ronda_marcas where empresa_id = e), 'y sus marcas');
  perform pruebas.ok((select count(*) = 2 and count(*) filter (where numero = 7 and estado = 'cerrada' and cerrada = '2026-11-01' and causa = 'Desgaste normal' and not evitable) = 1
                        from almacen.averias where empresa_id = e), 'las averías, con su número, causa y cierre');
  perform pruebas.ok((select count(*) = count(movimiento_id) + count(piston_id) and count(movimiento_id) = 1
                             and count(piston_id) = (select count(*) from almacen.pistones where origen = 'colada-mapri:alm_pist:p2') from almacen.averia_enlaces where empresa_id = e),
                     'lo que se cambió por ella (la salida, y el pistón si está; lo que no está, no)');
  perform pruebas.ok((select jsonb_array_length(valor->'causas') = 6 from nucleo.ajustes where empresa_id = e and clave = 'averias'), 'las causas como ajuste');
  perform pruebas.ok((select valor = '{"desde": "2026-11-07", "baja_eje": true, "salida_eur": 300}'::jsonb from nucleo.ajustes where empresa_id = e and clave = 'aprobaciones'),
                     'los límites de las aprobaciones (sin la lista de quién: es un permiso)');
  perform pruebas.ok((select count(*) = 1 and bool_and(texto = 'guantes nitrilo t 9') from almacen.albaran_textos where empresa_id = e), 'lo aprendido al leer albaranes (lo de artículos que no están, no)');
  perform pruebas.ok((select valor->'personas'->0->>'codigo' = 'persona-a' and jsonb_array_length(valor->'personas'->0->'articulos') = 1 and valor->'personas'->0->>'ultimo' = '2026-11-20'
                        from nucleo.ajustes where empresa_id = e and clave = 'informes'), 'las personas de los informes, con sus artículos y el último envío');
  perform pruebas.ok((select pegatina = 'verde' and grabado = 'TE 12/24' and maquina_desde = '2026-11-05' and maquina_id is not null from almacen.contenedores where codigo = 'D5-01'),
                     'con su pegatina, lo grabado y puesto en la F1');
  perform pruebas.ok((select estado = 'taller' from almacen.contenedores where codigo = 'A1-03'), 'el del taller, en el taller');
  perform pruebas.ok((select jsonb_array_length(valor->'tipos') = 16 and jsonb_array_length(valor->'largos') = 5 from nucleo.ajustes where empresa_id = e and clave = 'contenedores'),
                     'el panel de contenedores como ajuste');
end $$;

-- otra vez, con un cambio y un movimiento borrado en la vieja
update public.docs set data = jsonb_set(data, '{items}', (select jsonb_agg(case when i->>'id' = 'm2' then jsonb_set(i, '{cant}', '250') else i end)
                                                             from jsonb_array_elements(data->'items') i where i->>'id' <> 'm3'))
 where col = 'alm_mov' and id = '2026-10';
update nucleo.personas set nombre = 'Ana Inventada' where nombre = 'Operario 37';
\ir ../../scripts/copia-semanal/almacen.sql
do $$
declare e uuid := 'c4c4c4c4-0000-0000-0000-000000000001';
begin
  perform pruebas.ok((select count(*) from nucleo.articulos where empresa_id = e) = 3, 'repetir: no duplica artículos');
  perform pruebas.ok((select count(*) from nucleo.personas where empresa_id = e) = 3 and exists (select 1 from nucleo.personas where nombre = 'Ana Inventada'),
                     'repetir: las fichas de trabajador no se tocan');
  perform pruebas.ok((select count(*) from almacen.movimientos where empresa_id = e) = 5, 'repetir: el borrado en la vieja se quita');
  perform pruebas.ok((select cantidad from almacen.movimientos where origen = 'colada-mapri:alm_mov:m2') = 250, 'repetir: el cambiado se cambia');
  perform pruebas.ok((select count(*) from almacen.fuera_vueltas where empresa_id = e) = 2, 'repetir: no duplica las vueltas');
  perform pruebas.ok((select cuantos from r_resumen where orden = 5) = 1 and (select cuantos from r_resumen where que = 'Movimientos cambiados') = 1, 'resumen de la repetición');
end $$;
rollback;
