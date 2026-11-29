-- DÍA DEL CAMBIO · Almacén: ¿cuadra la nueva con la vieja? (después de la última copia, scripts/copia-semanal/almacen.sql)
-- Se pega en el SQL Editor de colada-mapri. SOLO MIRA: no cambia nada. Sin datos en el archivo.
-- Sale una línea por comprobación; si todo está bien, «Distintas» sale a 0.
with vieja_stock as (
  select i->>'art' art, l alm, sum(c) cant from public.docs d, jsonb_array_elements(d.data->'items') i,
    lateral (values (i->>'alm', case i->>'tipo' when 'salida' then -(i->>'cant')::numeric when 'traslado' then -(i->>'cant')::numeric else (i->>'cant')::numeric end),
                    (case when i->>'tipo' = 'traslado' then i->>'dest' end, (i->>'cant')::numeric)) x(l, c)
   where d.col = 'alm_mov' and l is not null group by 1, 2),
-- solo lo copiado de la vieja (lo apuntado a mano en la nueva se cuenta aparte)
nueva_stock as (
  select a.vieja art, l.vieja alm, sum(case m.tipo when 'salida' then -m.cantidad when 'traslado' then -m.cantidad else m.cantidad end) cant
    from almacen.movimientos m join almacen.equivalencias a on a.clase = 'articulo' and a.nueva = m.articulo_id
    join almacen.equivalencias l on l.clase = 'almacen' and l.nueva = m.almacen_id where m.origen like 'colada-mapri:%' group by 1, 2
  union all
  select a.vieja, l.vieja, sum(m.cantidad) from almacen.movimientos m join almacen.equivalencias a on a.clase = 'articulo' and a.nueva = m.articulo_id
    join almacen.equivalencias l on l.clase = 'almacen' and l.nueva = m.destino_id where m.tipo = 'traslado' and m.origen like 'colada-mapri:%' group by 1, 2),
nueva as (select art, alm, sum(cant) cant from nueva_stock group by 1, 2),
cmp as (select coalesce(v.art, n.art) art, coalesce(v.alm, n.alm) alm, coalesce(v.cant, 0) vieja, coalesce(n.cant, 0) nueva
          from vieja_stock v full join nueva n using (art, alm) where round(coalesce(v.cant, 0), 3) is distinct from round(coalesce(n.cant, 0), 3))
select 1 orden, 'Stock: parejas artículo-almacén distintas' que, (select count(*) from cmp)::text cuantos,
       (select string_agg(coalesce(ar.nombre, c.art) || ' en ' || coalesce(al.nombre, c.alm) || ': vieja ' || c.vieja || ', nueva ' || c.nueva, '; ')
          from cmp c left join almacen.equivalencias ea on ea.clase = 'articulo' and ea.vieja = c.art left join nucleo.articulos ar on ar.id = ea.nueva
          left join almacen.equivalencias el on el.clase = 'almacen' and el.vieja = c.alm left join nucleo.almacenes al on al.id = el.nueva) detalle
union all
select 2, 'Stock: parejas comparadas', (select count(*) from vieja_stock where round(cant, 3) <> 0)::text, null
union all
select 3, 'Movimientos: en la vieja / copiados a la nueva',
       (select count(*) from public.docs d, jsonb_array_elements(d.data->'items') i where d.col = 'alm_mov')::text || ' / ' ||
       (select count(*) from almacen.movimientos where origen like 'colada-mapri:alm_mov:%')::text, null
union all
select 4, 'Apuntado a mano en la nueva (no está en la vieja; se queda)', (select count(*) from almacen.movimientos where origen is null)::text,
       (select string_agg(distinct to_char(fecha, 'DD/MM'), ', ') from almacen.movimientos where origen is null)
union all
select 5, 'Lo que gasta Limpieza: ¿descuenta ya?', coalesce((select valor->>'desde' from nucleo.ajustes where modulo = 'almacen' and clave = 'consumos'), 'todavía no (sin fecha)'), null
union all
select 6, 'Limpieza: consumos apuntados / salidas en el almacén', (select count(*) from nucleo.consumos)::text || ' / ' ||
       (select count(*) from almacen.movimientos where origen like 'consumo:%')::text, null
order by 1;
