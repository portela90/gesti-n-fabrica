-- Copia del Almacén de la app vieja a la nueva (Fase 3, trozos 1 y 2; decidido por Cristian el 22/11). SIN DATOS: lee la vieja
-- (public.docs, colecciones alm_cat, alm_mov, alm_pist, alm_inc, alm_ejes y alm_rep, en este mismo Supabase) y escribe en nucleo.* y almacen.*. No toca la vieja.
-- Se puede repetir (cada semana y el día del cambio): lo ya copiado se reconoce por almacen.equivalencias y movimientos.origen.
-- Reglas:
--  · La vieja manda en artículos, fichas, precios, dotación, proveedores, almacenes y máquinas (en paralelo solo se apunta en la vieja).
--  · Las fichas de trabajador (operarios y gestores) se crean una vez y no se vuelven a tocar (así se les puede poner el nombre en la nueva).
--  · «Quién se lo lleva» de los movimientos viejos se guarda como texto (extra.se_lo_llevo). Lo que no tiene columna, en extra.
--  · Nave 1A y Nave 1B son la Nave 1 (la de la vieja queda en extra.nave). Todo o nada. Resumen al final.

drop table if exists r_resumen; create temp table r_resumen (orden int, que text, cuantos bigint, detalle text);

do $$
declare
  v_emp uuid := (select id from nucleo.empresas where nombre = 'Fábrica');
  c jsonb := (select data from public.docs where col = 'alm_cat' and id = 'app');
  v_n1 uuid; v_n2 uuid; v_tipo uuid;
  n bigint;
begin
  if v_emp is null then raise exception 'No encuentro la unidad de trabajo Fábrica'; end if;
  if c is null then raise exception 'No encuentro el catálogo del almacén viejo (public.docs alm_cat/app)'; end if;

  -- ---------- naves ----------
  select id into v_n1 from nucleo.centros where empresa_id = v_emp and baja is null and lower(replace(nombre, ' ', '')) = 'nave1' order by creado limit 1;
  if v_n1 is null then insert into nucleo.centros (empresa_id, codigo, nombre, orden) values (v_emp, 'nave-1', 'NAVE 1', 1) returning id into v_n1; end if;
  select id into v_n2 from nucleo.centros where empresa_id = v_emp and baja is null and lower(replace(nombre, ' ', '')) = 'nave2' order by creado limit 1;
  if v_n2 is null then insert into nucleo.centros (empresa_id, codigo, nombre, orden) values (v_emp, 'nave-2', 'NAVE 2', 2) returning id into v_n2; end if;
  drop table if exists r_nave; create temp table r_nave (vieja text primary key, id uuid) on commit drop;
  insert into r_nave values ('nave 1', v_n1), ('nave 1a', v_n1), ('nave 1b', v_n1), ('nave 2', v_n2);

  -- ---------- máquinas ----------
  select id into v_tipo from nucleo.tipos_activo where empresa_id = v_emp and codigo = 'inyectora';
  if v_tipo is null then insert into nucleo.tipos_activo (empresa_id, codigo, nombre) values (v_emp, 'inyectora', 'Inyectora') returning id into v_tipo; end if;
  insert into nucleo.activos (empresa_id, tipo_id, centro_id, codigo, atributos)
  select v_emp, v_tipo, (select id from r_nave where vieja = lower(m->>'nave')), m->>'cod',
         jsonb_strip_nulls(jsonb_build_object('ficha', m->'ficha', 'tags', m->'tags', 'notas', m->>'notas', 'horno_fab', m->>'hornoFab', 'horno_placa', m->'hornoPlaca', 'docs', m->'docs'))
    from jsonb_array_elements(c->'maquinas') m
   where coalesce(m->>'cod', '') <> '' and not exists (select 1 from nucleo.activos a where a.empresa_id = v_emp and a.codigo = m->>'cod');
  get diagnostics n = row_count; insert into r_resumen values (1, 'Máquinas nuevas', n, null);
  update nucleo.activos a set centro_id = coalesce((select id from r_nave where vieja = lower(m->>'nave')), a.centro_id)
    from jsonb_array_elements(c->'maquinas') m where a.empresa_id = v_emp and a.codigo = m->>'cod' and a.centro_id is distinct from (select id from r_nave where vieja = lower(m->>'nave'));
  insert into almacen.equivalencias (empresa_id, clase, vieja, nueva)
  select v_emp, 'maquina', m->>'id', a.id from jsonb_array_elements(c->'maquinas') m join nucleo.activos a on a.empresa_id = v_emp and a.codigo = m->>'cod'
  on conflict (empresa_id, clase, vieja) do update set nueva = excluded.nueva;

  -- ---------- familias ----------
  insert into nucleo.familias (empresa_id, codigo, nombre, modulo, orden)
  select v_emp, f, case f when 'piston' then 'Pistones' when 'barra' then 'Barras expulsoras y tornillos' when 'consumible' then 'Consumibles'
                          when 'horno' then 'Recambios de horno' else initcap(f) end, 'almacen', row_number() over (order by f)
    from (select distinct a->>'fam' f from jsonb_array_elements(c->'articulos') a where coalesce(a->>'fam', '') <> '') x
   where not exists (select 1 from nucleo.familias y where y.empresa_id = v_emp and y.codigo = x.f);
  insert into almacen.equivalencias (empresa_id, clase, vieja, nueva)
  select v_emp, 'familia', codigo, id from nucleo.familias where empresa_id = v_emp on conflict (empresa_id, clase, vieja) do update set nueva = excluded.nueva;

  -- ---------- proveedores ----------
  drop table if exists r_prov; create temp table r_prov on commit drop as
  select p->>'id' vieja, p->>'nom' nombre,
         jsonb_strip_nulls(jsonb_build_object('cif', p->>'cif', 'direccion', p->>'dir', 'telefono', p->>'tel', 'email', p->>'email', 'whatsapp', p->>'wa',
           'persona', p->>'contacto', 'codigo_cliente', p->>'codCli', 'plazo_dias', p->>'plazo', 'pedido_minimo', p->>'pedMin', 'suministra', p->>'sum',
           'notas', p->>'notas', 'albaran_pista', p->>'albPista', 'albaran_lee', p->'albLee')) contacto,
         left(trim(both '-' from regexp_replace(lower(translate(coalesce(p->>'nom', p->>'id'), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '[^a-z0-9]+', '-', 'g')), 30) slug
    from jsonb_array_elements(c->'proveedores') p;
  update nucleo.proveedores x set nombre = r.nombre, contacto = r.contacto
    from r_prov r join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'proveedor' and e.vieja = r.vieja
   where x.id = e.nueva and (x.nombre, x.contacto) is distinct from (r.nombre, r.contacto);
  insert into nucleo.proveedores (empresa_id, codigo, nombre, contacto)
  select v_emp, r.slug || case when exists (select 1 from nucleo.proveedores y where y.empresa_id = v_emp and y.codigo = r.slug) then '-' || left(md5(r.vieja), 4) else '' end,
         coalesce(r.nombre, r.vieja), r.contacto
    from r_prov r where not exists (select 1 from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'proveedor' and e.vieja = r.vieja);
  insert into almacen.equivalencias (empresa_id, clase, vieja, nueva)
  select v_emp, 'proveedor', r.vieja, y.id from r_prov r join nucleo.proveedores y on y.empresa_id = v_emp and y.nombre = coalesce(r.nombre, r.vieja)
   where not exists (select 1 from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'proveedor' and e.vieja = r.vieja)
  on conflict do nothing;

  -- ---------- almacenes ----------
  insert into nucleo.almacenes (empresa_id, centro_id, codigo, nombre, tipo, orden)
  select v_emp, (select id from r_nave where vieja = lower(a->>'nave')),
         case when a->>'id' ~ '^[a-z0-9]{1,6}$' then a->>'id'
              else left(trim(both '-' from regexp_replace(lower(translate(a->>'nom', 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '[^a-z0-9]+', '-', 'g')), 30) end,
         a->>'nom', case a->>'tipo' when 'produccion' then 'produccion' else 'general' end, o
    from jsonb_array_elements(c->'almacenes') with ordinality x(a, o)
   where not exists (select 1 from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'almacen' and e.vieja = a->>'id');
  insert into almacen.equivalencias (empresa_id, clase, vieja, nueva)
  select v_emp, 'almacen', a->>'id', y.id from jsonb_array_elements(c->'almacenes') a join nucleo.almacenes y on y.empresa_id = v_emp and y.nombre = a->>'nom'
  on conflict do nothing;
  update nucleo.almacenes y set nombre = a->>'nom', centro_id = (select id from r_nave where vieja = lower(a->>'nave'))
    from jsonb_array_elements(c->'almacenes') a join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'almacen' and e.vieja = a->>'id'
   where y.id = e.nueva and (y.nombre, y.centro_id) is distinct from (a->>'nom', (select id from r_nave where vieja = lower(a->>'nave')));

  -- ---------- artículos ----------
  drop table if exists r_art; create temp table r_art on commit drop as
  select a->>'id' vieja, a, coalesce(nullif(trim(a->>'cod'), ''),
           left(trim(both '-' from regexp_replace(lower(translate(coalesce(a->>'desc', a->>'id'), 'ÁÉÍÓÚÜÑØáéíóúüñø', 'AEIOUUNOaeiouuno')), '[^a-z0-9]+', '-', 'g')), 40)) codigo
    from jsonb_array_elements(c->'articulos') a;
  insert into nucleo.articulos (empresa_id, familia_id, codigo, nombre, unidad, minimo)
  select v_emp, (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'familia' and e.vieja = r.a->>'fam'),
         r.codigo || case when exists (select 1 from nucleo.articulos y where y.empresa_id = v_emp and y.codigo = r.codigo) then '-' || left(md5(r.vieja), 4) else '' end,
         coalesce(nullif(trim(r.a->>'desc'), ''), r.vieja), coalesce(nullif(r.a->>'ud', ''), 'ud'), nullif((r.a->>'min')::numeric, 0)
    from r_art r where not exists (select 1 from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = r.vieja)
   order by r.vieja;
  get diagnostics n = row_count; insert into r_resumen values (2, 'Artículos nuevos', n, null);
  insert into almacen.equivalencias (empresa_id, clase, vieja, nueva)
  select v_emp, 'articulo', r.vieja, y.id from r_art r
    join nucleo.articulos y on y.empresa_id = v_emp and y.nombre = coalesce(nullif(trim(r.a->>'desc'), ''), r.vieja)
                           and (y.codigo = r.codigo or y.codigo = r.codigo || '-' || left(md5(r.vieja), 4))
  on conflict do nothing;
  update nucleo.articulos y set nombre = coalesce(nullif(trim(r.a->>'desc'), ''), r.vieja), unidad = coalesce(nullif(r.a->>'ud', ''), 'ud'),
         minimo = nullif((r.a->>'min')::numeric, 0),
         familia_id = (select nueva from almacen.equivalencias f where f.empresa_id = v_emp and f.clase = 'familia' and f.vieja = r.a->>'fam'),
         baja = case when (r.a->>'activo')::boolean is false then coalesce(y.baja, now()) end
    from r_art r join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = r.vieja
   where y.id = e.nueva;

  insert into almacen.fichas (articulo_id, empresa_id, proveedor_id, ref_proveedor, plazo_dias, punto_pedido, almacen_principal_id, ubicacion, notas,
                              pedido_en, pedido_cantidad, envase, maquinas, por_maquina, atributos, sin_aviso, origen, actualizado)
  select e.nueva, v_emp,
         (select nueva from almacen.equivalencias p where p.empresa_id = v_emp and p.clase = 'proveedor' and p.vieja = r.a->>'prov'),
         nullif(coalesce(r.a->>'refProv', r.a->>'codProv'), ''), nullif(r.a->>'plazo', '')::numeric::int, nullif((r.a->>'pp')::numeric, 0),
         (select nueva from almacen.equivalencias l where l.empresa_id = v_emp and l.clase = 'almacen' and l.vieja = r.a->>'almPpal'),
         nullif(r.a->>'ubic', ''), nullif(r.a->>'notas', ''),
         case when r.a->>'pedido' ~ '^\d{4}-\d{2}-\d{2}' then left(r.a->>'pedido', 10)::date end, nullif(r.a->>'pedCant', '')::numeric,
         nullif(r.a->>'envase', ''),
         array(select x.id from jsonb_array_elements_text(case when jsonb_typeof(r.a->'iny') = 'array' then r.a->'iny' else '[]' end) i
                 join nucleo.activos x on x.empresa_id = v_emp and x.codigo = i),
         nullif(r.a->>'porMaq', '')::numeric,
         jsonb_strip_nulls(jsonb_build_object('diametro', r.a->>'diam', 'medidas', r.a->'medidas', 'peso', r.a->'peso', 'tipo_inyectora', r.a->>'tipoIny',
           'grupo', r.a->>'grupo', 'informar', r.a->>'inf', 'geometria', r.a->'geo', 'revisiones', r.a->'revs', 'plano', r.a->'plano',
           'almacenes', r.a->'alms', 'limpieza', r.a->'limp', 'prevista', r.a->>'prevista', 'pp_auto', r.a->'ppAuto', 'kg_pieza', r.a->'kgPieza')),
         coalesce((r.a->>'sinAviso')::boolean, false), 'colada-mapri:alm_cat:' || r.vieja, now()
    from r_art r join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = r.vieja
  on conflict (articulo_id) do update set proveedor_id = excluded.proveedor_id, ref_proveedor = excluded.ref_proveedor, plazo_dias = excluded.plazo_dias,
    punto_pedido = excluded.punto_pedido, almacen_principal_id = excluded.almacen_principal_id, ubicacion = excluded.ubicacion, notas = excluded.notas,
    pedido_en = excluded.pedido_en, pedido_cantidad = excluded.pedido_cantidad, envase = excluded.envase, maquinas = excluded.maquinas,
    por_maquina = excluded.por_maquina, sin_aviso = excluded.sin_aviso, actualizado = now(),
    -- las revisiones de planos hechas en la nueva se conservan (y su geometría manda)
    atributos = excluded.atributos || case when almacen.fichas.atributos->'revisiones' @> '[{"nueva": true}]'
      then jsonb_build_object('revisiones', almacen._con_revisiones_nuevas(almacen.fichas.atributos->'revisiones', excluded.atributos->'revisiones'),
                              'geometria', almacen.fichas.atributos->'geometria') else '{}' end
    where (almacen.fichas.sin_aviso, almacen.fichas.proveedor_id, almacen.fichas.ref_proveedor, almacen.fichas.plazo_dias, almacen.fichas.punto_pedido, almacen.fichas.almacen_principal_id,
           almacen.fichas.ubicacion, almacen.fichas.notas, almacen.fichas.pedido_en, almacen.fichas.pedido_cantidad, almacen.fichas.envase,
           almacen.fichas.maquinas, almacen.fichas.por_maquina, almacen.fichas.atributos)
       is distinct from (excluded.sin_aviso, excluded.proveedor_id, excluded.ref_proveedor, excluded.plazo_dias, excluded.punto_pedido, excluded.almacen_principal_id,
           excluded.ubicacion, excluded.notas, excluded.pedido_en, excluded.pedido_cantidad, excluded.envase, excluded.maquinas, excluded.por_maquina,
           excluded.atributos || case when almacen.fichas.atributos->'revisiones' @> '[{"nueva": true}]'
             then jsonb_build_object('revisiones', almacen._con_revisiones_nuevas(almacen.fichas.atributos->'revisiones', excluded.atributos->'revisiones'),
                                     'geometria', almacen.fichas.atributos->'geometria') else '{}' end);

  insert into almacen.precios (articulo_id, empresa_id, precio, precio_recuperado, historial)
  select e.nueva, v_emp, nullif(r.a->>'precio', '')::numeric, nullif(r.a->>'precioRec', '')::numeric,
         case when jsonb_typeof(r.a->'ph') = 'array' then r.a->'ph' else '[]' end
    from r_art r join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = r.vieja
   where nullif(r.a->>'precio', '') is not null or nullif(r.a->>'precioRec', '') is not null
  on conflict (articulo_id) do update set precio = excluded.precio, precio_recuperado = excluded.precio_recuperado, historial = excluded.historial, actualizado = now()
    where (almacen.precios.precio, almacen.precios.precio_recuperado, almacen.precios.historial) is distinct from (excluded.precio, excluded.precio_recuperado, excluded.historial);

  -- ---------- dotación (la vieja manda: se rehace) ----------
  delete from almacen.dotacion where empresa_id = v_emp;
  insert into almacen.dotacion (empresa_id, almacen_id, articulo_id, cantidad)
  select v_emp, l.nueva, ar.nueva, q.value::numeric
    from jsonb_each(coalesce(c->'dot', '{}')) d cross join lateral jsonb_each_text(d.value) q
    join almacen.equivalencias ar on ar.empresa_id = v_emp and ar.clase = 'articulo' and ar.vieja = q.key
    join almacen.equivalencias l on l.empresa_id = v_emp and l.clase = 'almacen' and l.vieja = d.key
   where q.value::numeric > 0;

  -- ---------- operarios y gestores (fichas de la Fábrica; se crean una vez y no se tocan) ----------
  drop table if exists r_per; create temp table r_per on commit drop as
  select 'op:' || (o->>'id') vieja, coalesce(nullif(trim(o->>'nom'), '') || coalesce(' (' || nullif(trim(o->>'num'), '') || ')', ''), 'Operario ' || coalesce(o->>'num', o->>'id')) nombre, 'Operario' categoria, false gestor
    from jsonb_array_elements(coalesce(c->'operarios', '[]')) o
  union all
  select 'gst:' || (g->>'id'), coalesce(nullif(trim(g->>'n'), ''), g->>'id'), 'Gestor de relevo', true
    from jsonb_array_elements(coalesce(c->'gest'->'lista', '[]')) g;
  insert into almacen.equivalencias (empresa_id, clase, vieja, nueva)
  select v_emp, 'persona', r.vieja, gen_random_uuid() from r_per r
   where not exists (select 1 from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = r.vieja);
  insert into nucleo.personas (id, empresa_id, nombre, categoria)
  select e.nueva, v_emp, r.nombre, r.categoria from r_per r join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = r.vieja
   where not exists (select 1 from nucleo.personas p where p.id = e.nueva);
  get diagnostics n = row_count; insert into r_resumen values (3, 'Fichas de trabajador nuevas (operarios y gestores)', n, null);
  insert into almacen.gestores (persona_id, empresa_id)
  select e.nueva, v_emp from r_per r join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = r.vieja
   where r.gestor on conflict do nothing;
  -- relevos de los gestores (una semana guardada y las siguientes por rotación; la regla de la vieja, como ajuste)
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'almacen', 'gestores_relevo', jsonb_build_object(
           'rotacion', '{"Mañana": "Noche", "Noche": "Tarde", "Tarde": "Mañana"}'::jsonb,
           'semanas', coalesce((select jsonb_object_agg(w.key, (select jsonb_object_agg(u.key, (select coalesce(jsonb_agg(e.nueva), '[]') from jsonb_array_elements_text(u.value) g
                                  join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = 'gst:' || g)) from jsonb_each(w.value) u))
                                from jsonb_each(coalesce(c->'gest'->'sem', '{}')) w), '{}'),
           'dias', coalesce((select jsonb_object_agg(d.key, (select coalesce(jsonb_agg(e.nueva), '[]') from jsonb_array_elements_text(d.value) g
                                join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = 'gst:' || g))
                             from jsonb_each(coalesce(c->'gest'->'dia', '{}')) d), '{}'))
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;

  -- ---------- movimientos ----------
  drop table if exists r_mov; create temp table r_mov on commit drop as
  select i->>'id' vieja, i,
         (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = i->>'art') articulo,
         (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'almacen' and e.vieja = i->>'alm') almacen,
         (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'almacen' and e.vieja = i->>'dest') destino
    from public.docs d, jsonb_array_elements(d.data->'items') i
   where d.col = 'alm_mov' and jsonb_typeof(d.data->'items') = 'array';
  insert into r_resumen select 10, 'Aviso: movimientos con un artículo o almacén que no está (no se copian)', count(*), string_agg(distinct coalesce(i->>'art', '?'), ', ')
    from r_mov where articulo is null or almacen is null or (i->>'tipo' = 'traslado' and destino is null);

  with q as (
    insert into almacen.movimientos (empresa_id, fecha, tipo, articulo_id, almacen_id, destino_id, cantidad, contado, teorico, centro_id, activos, gestor_id,
                                     proveedor_id, albaran, pedido_en, motivo, perdida, nota, origen, extra, creado, creado_por)
    select v_emp, (r.i->>'f')::date, r.i->>'tipo', r.articulo, r.almacen, case when r.i->>'tipo' = 'traslado' then r.destino end,
           coalesce((r.i->>'cant')::numeric, 0), nullif(r.i->>'contado', '')::numeric, nullif(r.i->>'teorico', '')::numeric,
           case when r.i->>'tipo' = 'salida' then (select id from r_nave where vieja = lower(r.i->>'nave')) end,
           case when r.i->>'tipo' = 'salida' then array(select x.id from jsonb_array_elements_text(
             case when jsonb_typeof(r.i->'maqs') = 'array' then r.i->'maqs' when coalesce(r.i->>'maq', '') <> '' then jsonb_build_array(r.i->>'maq') else '[]' end) m
             join nucleo.activos x on x.empresa_id = v_emp and x.codigo = m) else '{}' end,
           case when r.i->>'tipo' = 'salida' then (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = 'gst:' || (r.i->>'gest')) end,
           case when r.i->>'tipo' = 'entrada' then (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'proveedor' and e.vieja = r.i->>'prov') end,
           case when r.i->>'tipo' = 'entrada' then nullif(left(r.i->>'alb', 80), '') end,
           case when r.i->>'tipo' = 'entrada' and r.i->>'ped' ~ '^\d{4}-\d{2}-\d{2}' then left(r.i->>'ped', 10)::date end,
           nullif(left(r.i->>'motivo', 200), ''), r.i->>'tipo' = 'salida' and coalesce(r.i->>'inc', '') <> '', nullif(left(r.i->>'nota', 1000), ''),
           'colada-mapri:alm_mov:' || r.vieja,
           jsonb_strip_nulls(jsonb_build_object('se_lo_llevo', r.i->>'resp', 'apuntado_por', r.i->>'por', 'nave', r.i->>'nave', 'maquinas', r.i->'maqs',
             'maquina', r.i->>'maq', 'foto', r.i->'foto', 'revisado', r.i->'rev', 'motivo_original', r.i->>'motOrig', 'incidencia', r.i->>'inc',
             'recuperado', r.i->'rec', 'unidad', r.i->>'u')),
           coalesce(to_timestamp((r.i->>'ts')::numeric / 1000), (r.i->>'f')::date), null
      from r_mov r where r.articulo is not null and r.almacen is not null and (r.i->>'tipo' <> 'traslado' or r.destino is not null)
    on conflict (origen) where origen is not null do update set fecha = excluded.fecha, tipo = excluded.tipo, articulo_id = excluded.articulo_id,
      almacen_id = excluded.almacen_id, destino_id = excluded.destino_id, cantidad = excluded.cantidad, contado = excluded.contado, teorico = excluded.teorico,
      centro_id = excluded.centro_id, activos = excluded.activos, gestor_id = excluded.gestor_id, proveedor_id = excluded.proveedor_id, albaran = excluded.albaran,
      pedido_en = excluded.pedido_en, motivo = excluded.motivo, perdida = excluded.perdida, nota = excluded.nota, extra = excluded.extra
      where (almacen.movimientos.fecha, almacen.movimientos.tipo, almacen.movimientos.articulo_id, almacen.movimientos.almacen_id, almacen.movimientos.destino_id,
             almacen.movimientos.cantidad, almacen.movimientos.contado, almacen.movimientos.teorico, almacen.movimientos.centro_id, almacen.movimientos.activos,
             almacen.movimientos.gestor_id, almacen.movimientos.proveedor_id, almacen.movimientos.albaran, almacen.movimientos.pedido_en, almacen.movimientos.motivo,
             almacen.movimientos.perdida, almacen.movimientos.nota, almacen.movimientos.extra)
         is distinct from (excluded.fecha, excluded.tipo, excluded.articulo_id, excluded.almacen_id, excluded.destino_id, excluded.cantidad, excluded.contado,
             excluded.teorico, excluded.centro_id, excluded.activos, excluded.gestor_id, excluded.proveedor_id, excluded.albaran, excluded.pedido_en, excluded.motivo,
             excluded.perdida, excluded.nota, excluded.extra)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 4, case when nuevo then 'Movimientos nuevos' else 'Movimientos cambiados' end, count(*), null from q group by nuevo;
  with q as (delete from almacen.movimientos m where m.empresa_id = v_emp and m.origen like 'colada-mapri:alm_mov:%'
               and not exists (select 1 from r_mov r where 'colada-mapri:alm_mov:' || r.vieja = m.origen) returning 1)
  insert into r_resumen select 5, 'Movimientos quitados (borrados en la vieja)', count(*), null from q;
  insert into r_resumen select 11, 'Aviso: máquinas de los movimientos que no están en la nueva (el movimiento se copia sin esa máquina)', count(distinct m), string_agg(distinct m, ', ')
    from r_mov r, jsonb_array_elements_text(case when jsonb_typeof(r.i->'maqs') = 'array' then r.i->'maqs' when coalesce(r.i->>'maq', '') <> '' then jsonb_build_array(r.i->>'maq') else '[]' end) m
   where not exists (select 1 from nucleo.activos x where x.empresa_id = v_emp and x.codigo = m);

  -- =====================================================================================
  -- PISTONES (trozo 2a, 28/11): ajustes, cambios, marcas de SAP y zona de usados
  -- =====================================================================================
  -- las listas de la vieja (escritas en su código) pasan a ser el ajuste «pistones»; solo la primera vez (luego se cambian en Ajustes)
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'almacen', 'pistones', jsonb_build_object(
    'familia', 'piston',
    'diametros', '["Ø 50", "Ø 60", "Ø 70", "Ø 70 esp", "Ø 80", "Ø 90", "Ø 90 esp", "Ø 100", "Ø 100 esp"]'::jsonb,
    'motivos', '["DESGASTE", "ROTURA", "FUGA DE AGUA", "PISTÓN AGARROTADO", "CAMBIO REF", "CAMBIO PREVENTIVO", "PRUEBAS", "TRABAJANDO SIN PISTONWAX"]'::jsonb,
    'destinos', '[{"codigo": "zona", "nombre": "Zona de pistones usados", "zona": true},
                  {"codigo": "eje", "nombre": "Queda puesto en el eje (agarrotado)", "en_eje": true},
                  {"codigo": "desechado", "nombre": "Desechado"},
                  {"codigo": "no_esta", "nombre": "No está en la zona de usados ni en el eje"}]'::jsonb,
    'rebaje', '{"Ø 60": [], "Ø 70": ["Ø 60"], "Ø 80": ["Ø 70", "Ø 60"], "Ø 90": ["Ø 80", "Ø 70", "Ø 60"], "Ø 100": ["Ø 90", "Ø 80", "Ø 70", "Ø 60"],
                "Ø 100 esp": ["Ø 90 esp"]}'::jsonb,
    'taller', (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'proveedor' and e.vieja = c->'ajustes'->>'taller'),
    'plazo_defecto', 28))
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'almacen', 'chatarra', jsonb_strip_nulls(jsonb_build_object('eur_kg_ref', coalesce((c->'ajustes'->>'chatEurKg')::numeric, 7.84))))
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  -- a quién se manda el informe diario y hasta cuándo se mandó (la vieja manda mientras se apunte en ella)
  if c->'ajustes'->'infP' is not null or c->'ajustes'->>'ultInfPist' is not null then
    insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
    values (v_emp, null, 'almacen', 'informe_pistones', jsonb_strip_nulls(jsonb_build_object('nombre', c->'ajustes'->'infP'->>'nom', 'email', c->'ajustes'->'infP'->>'email',
              'telefono', c->'ajustes'->'infP'->>'tel', 'ultimo', c->'ajustes'->>'ultInfPist')))
    on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  end if;

  drop table if exists r_dest; create temp table r_dest (vieja text primary key, codigo text) on commit drop;
  insert into r_dest values ('ZONA DE PISTONES USADOS', 'zona'), ('QUEDA PUESTO EN EL EJE (AGARROTADO)', 'eje'), ('DESECHADO', 'desechado'),
                            ('NO ESTÁ EN LA ZONA PISTONES USADO NI EN EJE', 'no_esta');
  drop table if exists r_pist; create temp table r_pist on commit drop as
  select i->>'id' vieja, i, (select x.id from nucleo.activos x where x.empresa_id = v_emp and x.codigo = i->>'maq') maquina,
         (select m.id from almacen.movimientos m where m.origen = 'colada-mapri:alm_mov:' || (i->>'movId')) mov
    from public.docs d, jsonb_array_elements(d.data->'items') i where d.col = 'alm_pist' and jsonb_typeof(d.data->'items') = 'array';
  insert into r_resumen select 20, 'Aviso: cambios de pistón de una máquina que no está (no se copian)', count(*), string_agg(distinct i->>'maq', ', ') from r_pist where maquina is null;
  with q as (
    insert into almacen.pistones (empresa_id, fecha, activo_id, diametro, cantidad, motivo, destino, quien_texto, relevo, gestor_id, nota, movimiento_id, origen, extra, creado, creado_por)
    select v_emp, (r.i->>'f')::date, r.maquina, r.i->>'diam', greatest(1, coalesce((r.i->>'cant')::int, 1)), nullif(r.i->>'motivo', ''),
           (select codigo from r_dest where vieja = r.i->>'dest'), nullif(left(r.i->>'resp', 120), ''), nullif(r.i->>'u', ''),
           (select nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'persona' and e.vieja = 'gst:' || (r.i->>'gest')),
           nullif(left(r.i->>'nota', 1000), ''), r.mov, 'colada-mapri:alm_pist:' || r.vieja,
           jsonb_strip_nulls(jsonb_build_object('apuntado_por', r.i->>'por', 'destino_original', r.i->>'dest')),
           coalesce(to_timestamp((r.i->>'ts')::numeric / 1000), (r.i->>'f')::date), null
      from r_pist r where r.maquina is not null
    on conflict (origen) where origen is not null do update set fecha = excluded.fecha, activo_id = excluded.activo_id, diametro = excluded.diametro,
      cantidad = excluded.cantidad, motivo = excluded.motivo, destino = excluded.destino, quien_texto = excluded.quien_texto, relevo = excluded.relevo,
      gestor_id = excluded.gestor_id, nota = excluded.nota, movimiento_id = excluded.movimiento_id, extra = excluded.extra
      where (almacen.pistones.fecha, almacen.pistones.activo_id, almacen.pistones.diametro, almacen.pistones.cantidad, almacen.pistones.motivo, almacen.pistones.destino,
             almacen.pistones.quien_texto, almacen.pistones.relevo, almacen.pistones.gestor_id, almacen.pistones.nota, almacen.pistones.movimiento_id, almacen.pistones.extra)
         is distinct from (excluded.fecha, excluded.activo_id, excluded.diametro, excluded.cantidad, excluded.motivo, excluded.destino, excluded.quien_texto,
             excluded.relevo, excluded.gestor_id, excluded.nota, excluded.movimiento_id, excluded.extra)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 21, case when nuevo then 'Cambios de pistón nuevos' else 'Cambios de pistón cambiados' end, count(*), null from q group by nuevo;
  -- los borrados en la vieja (sin tocar su salida, que ya va con los movimientos)
  update almacen.pistones p set movimiento_id = null where p.empresa_id = v_emp and p.origen like 'colada-mapri:alm_pist:%'
     and not exists (select 1 from r_pist r where 'colada-mapri:alm_pist:' || r.vieja = p.origen);
  with b as (delete from almacen.pistones p where p.empresa_id = v_emp and p.origen like 'colada-mapri:alm_pist:%'
               and not exists (select 1 from r_pist r where 'colada-mapri:alm_pist:' || r.vieja = p.origen) returning 1)
  insert into r_resumen select 22, 'Cambios de pistón quitados (borrados en la vieja)', count(*), null from b;

  -- marcas de SAP: de los cambios y de las pérdidas (líneas de «Pérdidas e incidencias» con su salida)
  drop table if exists r_sap; create temp table r_sap on commit drop as
  select 'colada-mapri:sap:pist:' || r.vieja origen, p.id piston, null::uuid mov, (r.i->'sap'->>'f')::date fecha
    from r_pist r join almacen.pistones p on p.origen = 'colada-mapri:alm_pist:' || r.vieja where jsonb_typeof(r.i->'sap') = 'object'
  union all
  select 'colada-mapri:sap:inc:' || (l->>'movId'), null, m.id, (l->'sap'->>'f')::date
    from public.docs d, jsonb_array_elements(d.data->'items') x, jsonb_array_elements(coalesce(x->'lin', '[]')) l
    join almacen.movimientos m on m.origen = 'colada-mapri:alm_mov:' || (l->>'movId')
   where d.col = 'alm_inc' and jsonb_typeof(l->'sap') = 'object';
  delete from almacen.sap s where s.empresa_id = v_emp and s.origen like 'colada-mapri:sap:%' and not exists (select 1 from r_sap r where r.origen = s.origen);
  insert into almacen.sap (empresa_id, piston_id, movimiento_id, fecha, origen, creado_por)
  select v_emp, r.piston, r.mov, coalesce(r.fecha, current_date), r.origen, null from r_sap r
   where not exists (select 1 from almacen.sap s where s.origen = r.origen)
     and not exists (select 1 from almacen.sap s where s.piston_id = r.piston or s.movimiento_id = r.mov);
  get diagnostics n = row_count; insert into r_resumen values (23, 'Marcas de SAP nuevas', n, null);

  -- zona de pistones usados: cada evento de la vieja, con las naves y máquinas de la nueva
  drop table if exists r_pu; create temp table r_pu on commit drop as
  select e->>'id' vieja, e->>'t' tipo, (e->>'f')::date fecha, e,
         case e->>'t'
           when 'cuenta' then jsonb_build_object('zonas', jsonb_build_object(v_n1::text, coalesce(e->'b'->'Z1', e->'b'->'Z', '{}'),
                                v_n2::text, coalesce(e->'b'->'Z2', case when e->'b' ? 'Z' and not e->'b' ? 'Z1'
                                  then (select coalesce(jsonb_object_agg(k, 0), '{}') from jsonb_object_keys(e->'b'->'Z') k) else '{}' end)),
                              'R', coalesce(e->'b'->'R', '{}'), 'M', coalesce(e->'b'->'M', '{}'), 'C', coalesce(e->'b'->'C', '{}'))
           when 'clasif' then jsonb_strip_nulls(jsonb_build_object('centro', case e->>'nave' when 'N1' then v_n1::text when 'N2' then v_n2::text end,
                              'esp', e->'esp', 'enc', e->'enc', 'falta', e->'falta', 'rec', e->'rec', 'des', e->'des'))
           when 'envio' then jsonb_strip_nulls(jsonb_build_object('c', e->'c', 'a', e->'a', 'albaran', nullif(e->>'alb', '')))
           when 'recep' then jsonb_strip_nulls(jsonb_build_object('ok', e->'ok', 'como', e->'como', 'mal', e->'mal', 'albaran', nullif(e->>'alb', ''),
                              'almacen', (select nueva::text from almacen.equivalencias q where q.empresa_id = v_emp and q.clase = 'almacen' and q.vieja = e->>'alm')))
           when 'chat' then jsonb_strip_nulls(jsonb_build_object('c', e->'c', 'kg', e->'kg', 'eur', e->'eur'))
           when 'saca' then jsonb_strip_nulls(jsonb_build_object('centro', case e->>'nv' when 'N1' then v_n1::text when 'N2' then v_n2::text end, 'd', e->>'d',
                              'n', coalesce((e->>'n')::int, 1), 'maquina', (select x.id::text from nucleo.activos x where x.empresa_id = v_emp and x.codigo = e->>'maq'),
                              'pendiente', e->'pend'))
           when 'pesa' then jsonb_strip_nulls(jsonb_build_object('kg', e->'kg', 'cajones', e->'cajones', 'bruto', e->'bruto', 'tara', e->'tara', 'nota', e->>'nota'))
         end datos,
         array(select m.id from jsonb_array_elements(case when jsonb_typeof(e->'movs') = 'array' then e->'movs' else '[]' end) x
                 join almacen.movimientos m on m.origen = 'colada-mapri:alm_mov:' || (x->>'id')) movs
    from jsonb_array_elements(coalesce(c->'pusados'->'ev', '[]')) e
   where e->>'t' in ('cuenta', 'clasif', 'envio', 'recep', 'chat', 'saca', 'pesa');
  with q as (
    insert into almacen.usados (empresa_id, fecha, tipo, datos, movimientos, origen, creado, creado_por)
    select v_emp, r.fecha, r.tipo, r.datos, r.movs, 'colada-mapri:pusados:' || r.vieja,
           coalesce(to_timestamp((r.e->>'ts')::numeric / 1000), r.fecha), null from r_pu r
    on conflict (origen) where origen is not null do update set fecha = excluded.fecha, tipo = excluded.tipo, datos = excluded.datos, movimientos = excluded.movimientos
      where (almacen.usados.fecha, almacen.usados.tipo, almacen.usados.datos, almacen.usados.movimientos) is distinct from (excluded.fecha, excluded.tipo, excluded.datos, excluded.movimientos)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 24, case when nuevo then 'Pistones usados: apuntes nuevos' else 'Pistones usados: apuntes cambiados' end, count(*), null from q group by nuevo;
  update almacen.usados u set movimientos = '{}' where u.empresa_id = v_emp and u.origen like 'colada-mapri:pusados:%'
     and not exists (select 1 from r_pu r where 'colada-mapri:pusados:' || r.vieja = u.origen);
  with b as (delete from almacen.usados u where u.empresa_id = v_emp and u.origen like 'colada-mapri:pusados:%'
               and not exists (select 1 from r_pu r where 'colada-mapri:pusados:' || r.vieja = u.origen) returning 1)
  insert into r_resumen select 25, 'Pistones usados: apuntes quitados (borrados en la vieja)', count(*), null from b;

  -- =====================================================================================
  -- EJES (trozo 2b, 28/11): modelos, ejes, reparaciones, cuarentena y ajuste «ejes»
  -- =====================================================================================
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'almacen', 'ejes', jsonb_strip_nulls(jsonb_build_object(
    'motivos_cuarentena', '["ROTURA", "PISTÓN AGARROTADO"]'::jsonb, 'agarrotado', 'PISTÓN AGARROTADO',
    'motivos_manual', '["ROTURA", "PISTÓN AGARROTADO", "POSTIZO ROTO", "FUGA DE AGUA"]'::jsonb,
    'agarr_base', c->'ejeStat'->'agarr', 'revision_desde', c->'revEjes'->>'desde')))
  on conflict (empresa_id, centro_id, modulo, clave) do update
    set valor = nucleo.ajustes.valor || jsonb_strip_nulls(jsonb_build_object('agarr_base', c->'ejeStat'->'agarr', 'revision_desde', c->'revEjes'->>'desde'));

  -- inyectoras de un modelo: «F62-15-16-10-34» = F62, F15, F16, F10 y F34
  drop table if exists r_mod; create temp table r_mod on commit drop as
  select m->>'id' vieja, m,
         array(select x.id from unnest(string_to_array(regexp_replace(coalesce(m->>'iny', ''), '\s', '', 'g'), '-')) with ordinality t(p, o)
                 join nucleo.activos x on x.empresa_id = v_emp
                  and x.codigo = case when t.p ~ '^\d+$' then substring(split_part(regexp_replace(coalesce(m->>'iny', ''), '\s', '', 'g'), '-', 1) from '^[A-Za-z]*') || t.p else t.p end) iny
    from jsonb_array_elements(coalesce(c->'modelos', '[]')) m;
  insert into almacen.eje_modelos (empresa_id, codigo, referencia, largo, rosca, diametro_piston, inyectoras, minimo, precio_reparacion, geometria, revisiones, documentos, notas, origen)
  select v_emp, r.m->>'cod', nullif(r.m->>'ref', ''), nullif(r.m->>'long', ''), nullif(r.m->>'rosca', ''), nullif(r.m->>'diamP', ''), r.iny,
         nullif(r.m->>'min', '')::numeric::int, nullif(r.m->>'precioRep', '')::numeric,
         case when jsonb_typeof(r.m->'geo') = 'object' then r.m->'geo' else '{}' end, case when jsonb_typeof(r.m->'revs') = 'array' then r.m->'revs' else '[]' end,
         case when jsonb_typeof(r.m->'docs') = 'array' then r.m->'docs' else '[]' end, nullif(r.m->>'notas', ''), 'colada-mapri:modelo:' || r.vieja
    from r_mod r
  on conflict (origen) where origen is not null do update set codigo = excluded.codigo, referencia = excluded.referencia, largo = excluded.largo, rosca = excluded.rosca,
    diametro_piston = excluded.diametro_piston, inyectoras = excluded.inyectoras, minimo = excluded.minimo, precio_reparacion = excluded.precio_reparacion,
    geometria = case when almacen.eje_modelos.revisiones @> '[{"nueva": true}]' then almacen.eje_modelos.geometria else excluded.geometria end,
    revisiones = almacen._con_revisiones_nuevas(almacen.eje_modelos.revisiones, excluded.revisiones), documentos = excluded.documentos, notas = excluded.notas, actualizado = now()
    where (almacen.eje_modelos.codigo, almacen.eje_modelos.referencia, almacen.eje_modelos.largo, almacen.eje_modelos.rosca, almacen.eje_modelos.diametro_piston,
           almacen.eje_modelos.inyectoras, almacen.eje_modelos.minimo, almacen.eje_modelos.precio_reparacion, almacen.eje_modelos.geometria, almacen.eje_modelos.revisiones,
           almacen.eje_modelos.documentos, almacen.eje_modelos.notas)
      is distinct from (excluded.codigo, excluded.referencia, excluded.largo, excluded.rosca, excluded.diametro_piston, excluded.inyectoras, excluded.minimo,
           excluded.precio_reparacion, case when almacen.eje_modelos.revisiones @> '[{"nueva": true}]' then almacen.eje_modelos.geometria else excluded.geometria end,
           almacen._con_revisiones_nuevas(almacen.eje_modelos.revisiones, excluded.revisiones), excluded.documentos, excluded.notas);
  get diagnostics n = row_count; insert into r_resumen values (30, 'Modelos de eje nuevos o cambiados', n, null);

  -- ejes
  drop table if exists r_eje; create temp table r_eje on commit drop as
  select d.id vieja, d.data e, (select id from almacen.eje_modelos y where y.empresa_id = v_emp and y.codigo = d.data->>'mod') modelo,
         (select x.id from nucleo.activos x where x.empresa_id = v_emp and x.codigo = d.data->>'maq') maquina
    from public.docs d where d.col = 'alm_ejes';
  insert into r_resumen select 31, 'Aviso: ejes de un modelo que no está (no se copian)', count(*), string_agg(e->>'cod', ', ') from r_eje where modelo is null;
  with q as (
    insert into almacen.ejes (empresa_id, modelo_id, numero, codigo, estado, maquina_id, maquina_desde, marcado, contado, revisado, alta, obs, origen, extra)
    select v_emp, r.modelo, coalesce((r.e->>'num')::numeric::int, 0), r.e->>'cod',
           case when r.e->>'estado' in ('planta', 'preparado', 'reparacion', 'devuelto', 'revisar', 'baja') then r.e->>'estado'
                when r.e ? 'baja' then 'baja' else 'planta' end,
           case when coalesce(r.e->>'estado', 'planta') = 'planta' then r.maquina end,
           case when coalesce(r.e->>'estado', 'planta') = 'planta' and r.maquina is not null and r.e->>'maqF' ~ '^\d{4}-\d{2}-\d{2}' then left(r.e->>'maqF', 10)::date end,
           coalesce((r.e->>'marcado')::boolean, false), case when r.e->>'cont' ~ '^\d{4}-\d{2}-\d{2}' then left(r.e->>'cont', 10)::date end,
           case when r.e->>'rev' ~ '^\d{4}-\d{2}-\d{2}' then (r.e->>'rev')::timestamptz end,
           case when r.e->>'alta' ~ '^\d{4}-\d{2}-\d{2}' then left(r.e->>'alta', 10)::date end, nullif(left(r.e->>'obs', 1000), ''),
           'colada-mapri:eje:' || r.vieja, jsonb_strip_nulls(jsonb_build_object('baja', r.e->>'baja'))
      from r_eje r where r.modelo is not null
    on conflict (origen) where origen is not null do update set modelo_id = excluded.modelo_id, numero = excluded.numero, codigo = excluded.codigo, estado = excluded.estado,
      maquina_id = excluded.maquina_id, maquina_desde = excluded.maquina_desde, marcado = excluded.marcado, contado = excluded.contado, revisado = excluded.revisado,
      alta = excluded.alta, obs = excluded.obs, extra = excluded.extra
      where (almacen.ejes.modelo_id, almacen.ejes.numero, almacen.ejes.codigo, almacen.ejes.estado, almacen.ejes.maquina_id, almacen.ejes.maquina_desde, almacen.ejes.marcado,
             almacen.ejes.contado, almacen.ejes.revisado, almacen.ejes.alta, almacen.ejes.obs, almacen.ejes.extra)
        is distinct from (excluded.modelo_id, excluded.numero, excluded.codigo, excluded.estado, excluded.maquina_id, excluded.maquina_desde, excluded.marcado,
             excluded.contado, excluded.revisado, excluded.alta, excluded.obs, excluded.extra)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 32, case when nuevo then 'Ejes nuevos' else 'Ejes cambiados' end, count(*), null from q group by nuevo;

  -- cuarentena: las abiertas (ejePend), las recuperadas en planta (ejeRecup), las que no había que reparar (ejeSinRep) y las que se prepararon
  drop table if exists r_cua; create temp table r_cua on commit drop as
  select p->>'id' vieja, p, s.resuelta, s.res_en
    from (select p, null::text resuelta, null::date res_en from jsonb_array_elements(coalesce(c->'ejePend', '[]')) p
          union all select p, 'recuperado', (p->>'f')::date from jsonb_array_elements(coalesce(c->'ejeRecup', '[]')) p
          union all select p, 'sin_reparar', (p->>'f')::date from jsonb_array_elements(coalesce(c->'ejeSinRep', '[]')) p) s(p, resuelta, res_en);
  insert into r_cua
  select r.i->>'pend', jsonb_build_object('id', r.i->>'pend', 'f', r.i->>'alta', 'maq', r.i->>'maq', 'pist', r.i->>'pendPist'), 'preparado', (r.i->>'alta')::date
    from public.docs d, jsonb_array_elements(d.data->'items') r(i)
   where d.col = 'alm_rep' and coalesce(r.i->>'pend', '') <> '' and not exists (select 1 from r_cua x where x.vieja = r.i->>'pend');
  insert into almacen.eje_cuarentena (empresa_id, fecha, maquina_id, modelos, piston_id, diametro, motivo, nota, manual, resuelta, resuelta_en, origen, creado_por)
  select v_emp, coalesce(nullif(r.p->>'fPist', '')::date, nullif(r.p->>'f', '')::date, current_date),
         (select x.id from nucleo.activos x where x.empresa_id = v_emp and x.codigo = r.p->>'maq'),
         array(select y.id from jsonb_array_elements_text(case when jsonb_typeof(r.p->'mods') = 'array' then r.p->'mods' else '[]' end) mc
                 join almacen.eje_modelos y on y.empresa_id = v_emp and y.codigo = mc),
         (select x.id from almacen.pistones x where x.origen = 'colada-mapri:alm_pist:' || (r.p->>'pist')),
         nullif(r.p->>'diam', ''), nullif(r.p->>'motivo', ''), nullif(left(r.p->>'nota', 500), ''), coalesce((r.p->>'manual')::boolean, false),
         r.resuelta, r.res_en, 'colada-mapri:ejepend:' || r.vieja, null
    from r_cua r where r.vieja is not null
  on conflict (origen) where origen is not null do update set fecha = excluded.fecha, maquina_id = excluded.maquina_id, modelos = excluded.modelos,
    piston_id = excluded.piston_id, diametro = excluded.diametro, motivo = coalesce(excluded.motivo, almacen.eje_cuarentena.motivo), nota = excluded.nota,
    manual = excluded.manual, resuelta = excluded.resuelta, resuelta_en = excluded.resuelta_en;
  delete from almacen.eje_cuarentena q where q.empresa_id = v_emp and q.origen like 'colada-mapri:ejepend:%'
     and not exists (select 1 from r_cua r where 'colada-mapri:ejepend:' || r.vieja = q.origen);

  -- reparaciones
  with q as (
    insert into almacen.eje_reparaciones (empresa_id, eje_id, maquina_id, alta, desperfecto, enviado, llegado, recibido, albaran, importe, resultado, nook, devuelto, obs,
                                          traer, a_pedir, recuperado, recuento, cuarentena_id, origen, extra, creado, creado_por)
    select v_emp, e.id, (select x.id from nucleo.activos x where x.empresa_id = v_emp and x.codigo = r.i->>'maq'),
           coalesce(nullif(r.i->>'alta', '')::date, nullif(r.i->>'env', '')::date, current_date), nullif(left(r.i->>'desp', 300), ''),
           nullif(r.i->>'env', '')::date, nullif(r.i->>'lleg', '')::date, nullif(r.i->>'rec', '')::date, nullif(left(r.i->>'alb', 80), ''), nullif(r.i->>'imp', '')::numeric,
           case when r.i->>'res' in ('ok', 'anulada', 'cerrada') then r.i->>'res' end, coalesce((r.i->>'nook')::boolean, false), nullif(r.i->>'dev', '')::date,
           nullif(left(r.i->>'obs', 1000), ''), nullif(r.i->>'traer', '')::date, coalesce(r.i->>'apedir', '') <> '', coalesce((r.i->>'recup')::boolean, false),
           coalesce((r.i->>'recuento')::boolean, false),
           (select q.id from almacen.eje_cuarentena q where q.origen = 'colada-mapri:ejepend:' || (r.i->>'pend')),
           'colada-mapri:rep:' || (r.i->>'id'), jsonb_strip_nulls(jsonb_build_object('apuntado_por', r.i->>'por', 'a_pedir_desde', r.i->>'apedir')),
           coalesce(to_timestamp((r.i->>'ts')::numeric / 1000), now()), null
      from public.docs d, jsonb_array_elements(d.data->'items') r(i)
      join almacen.ejes e on e.empresa_id = v_emp and e.codigo = r.i->>'eje'
     where d.col = 'alm_rep'
    on conflict (origen) where origen is not null do update set eje_id = excluded.eje_id, maquina_id = excluded.maquina_id, alta = excluded.alta, desperfecto = excluded.desperfecto,
      enviado = excluded.enviado, llegado = excluded.llegado, recibido = excluded.recibido, albaran = excluded.albaran, importe = excluded.importe, resultado = excluded.resultado,
      nook = excluded.nook, devuelto = excluded.devuelto, obs = excluded.obs, traer = excluded.traer, a_pedir = excluded.a_pedir, recuperado = excluded.recuperado,
      recuento = excluded.recuento, cuarentena_id = excluded.cuarentena_id, extra = excluded.extra
      where (almacen.eje_reparaciones.eje_id, almacen.eje_reparaciones.maquina_id, almacen.eje_reparaciones.alta, almacen.eje_reparaciones.desperfecto,
             almacen.eje_reparaciones.enviado, almacen.eje_reparaciones.llegado, almacen.eje_reparaciones.recibido, almacen.eje_reparaciones.albaran,
             almacen.eje_reparaciones.importe, almacen.eje_reparaciones.resultado, almacen.eje_reparaciones.nook, almacen.eje_reparaciones.devuelto,
             almacen.eje_reparaciones.obs, almacen.eje_reparaciones.traer, almacen.eje_reparaciones.a_pedir, almacen.eje_reparaciones.recuperado,
             almacen.eje_reparaciones.recuento, almacen.eje_reparaciones.cuarentena_id, almacen.eje_reparaciones.extra)
        is distinct from (excluded.eje_id, excluded.maquina_id, excluded.alta, excluded.desperfecto, excluded.enviado, excluded.llegado, excluded.recibido,
             excluded.albaran, excluded.importe, excluded.resultado, excluded.nook, excluded.devuelto, excluded.obs, excluded.traer, excluded.a_pedir,
             excluded.recuperado, excluded.recuento, excluded.cuarentena_id, excluded.extra)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 33, case when nuevo then 'Reparaciones de ejes nuevas' else 'Reparaciones de ejes cambiadas' end, count(*), null from q group by nuevo;
  update almacen.eje_cuarentena q set reparacion_id = r.id from almacen.eje_reparaciones r
   where r.cuarentena_id = q.id and q.empresa_id = v_emp and q.reparacion_id is distinct from r.id;
  delete from almacen.eje_reparaciones x where x.empresa_id = v_emp and x.origen like 'colada-mapri:rep:%'
     and not exists (select 1 from public.docs d, jsonb_array_elements(d.data->'items') i where d.col = 'alm_rep' and 'colada-mapri:rep:' || (i->>'id') = x.origen);
  delete from almacen.ejes x where x.empresa_id = v_emp and x.origen like 'colada-mapri:eje:%' and not exists (select 1 from r_eje r where 'colada-mapri:eje:' || r.vieja = x.origen);
  -- =====================================================================================
  -- BARRAS, TORNILLOS Y HORNO (trozo 2c, 29/11): ajuste «recambios» y barras rotas guardadas para recuperar
  -- =====================================================================================
  -- las listas de la vieja (escritas en su código) pasan a ser el ajuste «recambios»; solo la primera vez (luego se cambian en Ajustes)
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'almacen', 'recambios', jsonb_build_object(
    'secciones', '[{"codigo": "barra", "nombre": "Barras", "uno": "barra expulsora", "familia": "barra", "por_maquina": 4, "recuperar": true},
                   {"codigo": "tornillo", "nombre": "Tornillos", "uno": "tornillo tope", "familia": "tornillo", "por_maquina": 1},
                   {"codigo": "horno", "nombre": "Horno", "uno": "pieza de horno", "familia": "horno", "por_maquina": 1, "tolvas": true,
                    "grupos": ["Tubos dosificadores", "Conos", "Juntas de cono", "Juntas de tubo dosificador", "Resistencias", "Conexiones estrella",
                               "Conexiones fase", "Centradores", "Juntas de puerta y tapa", "Juntas de termopar"]}]'::jsonb,
    'motivos', '["ROTURA", "DESGASTE", "DOBLADA", "ATASCO", "FALLO", "FUGA", "CAMBIO DE REFERENCIA", "PREVENTIVO", "OTRO"]'::jsonb,
    'motivos_rotura', '["ROTURA", "DOBLADA"]'::jsonb,
    'tolvas', jsonb_build_object('patron', 'tolva', 'desde', coalesce(c->'tquit'->>'ini', '2026-11-10'),
      'base', coalesce((select jsonb_object_agg(e.nueva::text, b.value::numeric) from jsonb_each_text(coalesce(c->'tquit'->'base', '{}')) b
                         join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = b.key), '{}'))))
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  -- barras rotas guardadas (colección alm_brec)
  with q as (
    insert into almacen.fuera (empresa_id, clase, fecha, articulo_id, cantidad, maquina_id, movimiento_id, enviado, proveedor_id, albaran, origen, extra, creado)
    select v_emp, 'recuperar', (i->>'f')::date, e.nueva, greatest(1, (i->>'cant')::int),
           (select x.id from nucleo.activos x where x.empresa_id = v_emp and x.codigo = i->>'maq'),
           (select m.id from almacen.movimientos m where m.origen = 'colada-mapri:alm_mov:' || (i->>'mov')),
           nullif(i->'env'->>'f', '')::date,
           (select p.nueva from almacen.equivalencias p where p.empresa_id = v_emp and p.clase = 'proveedor' and p.vieja = i->'env'->>'prov'),
           nullif(left(i->'env'->>'alb', 80), ''), 'colada-mapri:brec:' || (i->>'id'), jsonb_strip_nulls(jsonb_build_object('apuntado_por', i->>'por')),
           coalesce(to_timestamp((i->>'ts')::numeric / 1000), now())
      from public.docs d, jsonb_array_elements(d.data->'items') i
      join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = i->>'art'
     where d.col = 'alm_brec' and jsonb_typeof(d.data->'items') = 'array'
    on conflict (origen) where origen is not null do update set fecha = excluded.fecha, articulo_id = excluded.articulo_id, cantidad = excluded.cantidad,
      maquina_id = excluded.maquina_id, movimiento_id = excluded.movimiento_id, enviado = excluded.enviado, proveedor_id = excluded.proveedor_id, albaran = excluded.albaran
      where (almacen.fuera.fecha, almacen.fuera.articulo_id, almacen.fuera.cantidad, almacen.fuera.maquina_id, almacen.fuera.movimiento_id, almacen.fuera.enviado,
             almacen.fuera.proveedor_id, almacen.fuera.albaran)
        is distinct from (excluded.fecha, excluded.articulo_id, excluded.cantidad, excluded.maquina_id, excluded.movimiento_id, excluded.enviado, excluded.proveedor_id, excluded.albaran)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 40, case when nuevo then 'Barras rotas guardadas nuevas' else 'Barras rotas guardadas cambiadas' end, count(*), null from q group by nuevo;
  -- lo que ha vuelto o ha ido a chatarra
  insert into almacen.fuera_vueltas (empresa_id, fuera_id, fecha, tipo, cantidad, articulo_id, importe, albaran, movimiento_id, origen)
  select v_emp, f.id, (v.x->>'f')::date, v.tipo, greatest(1, (v.x->>'cant')::int),
         (select e.nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = v.x->>'art'),
         nullif(v.x->>'eur', '')::numeric, nullif(left(v.x->>'alb', 80), ''),
         (select m.id from almacen.movimientos m where m.origen = 'colada-mapri:alm_mov:' || (v.x->>'mov')),
         'colada-mapri:brec:' || (i->>'id') || ':' || v.tipo || ':' || v.k
    from public.docs d, jsonb_array_elements(d.data->'items') i
    join almacen.fuera f on f.origen = 'colada-mapri:brec:' || (i->>'id')
    cross join lateral (select 'vuelta' tipo, t.x, t.k from jsonb_array_elements(coalesce(i->'vuelta', '[]')) with ordinality t(x, k)
                        union all select 'chatarra', t.x, t.k from jsonb_array_elements(coalesce(i->'chat', '[]')) with ordinality t(x, k)) v
   where d.col = 'alm_brec' and jsonb_typeof(d.data->'items') = 'array'
  on conflict (origen) where origen is not null do nothing;
  delete from almacen.fuera x where x.empresa_id = v_emp and x.origen like 'colada-mapri:brec:%'
     and not exists (select 1 from public.docs d, jsonb_array_elements(d.data->'items') i where d.col = 'alm_brec' and 'colada-mapri:brec:' || (i->>'id') = x.origen);
  -- =====================================================================================
  -- CONTENEDORES (trozo 2d, 29/11): ajuste «contenedores» (el panel de la pared) y cada contenedor
  -- =====================================================================================
  -- el panel de la vieja (escrito en su código: letra = largo y sus máquinas, número = Ø) pasa a ser el ajuste; solo la primera vez
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'almacen', 'contenedores', jsonb_build_object(
    'largos', (select jsonb_agg(jsonb_build_object('letra', l.letra, 'mm', l.mm, 'color', l.color,
                 'maquinas', coalesce((select jsonb_agg(a.id order by a.codigo) from nucleo.activos a where a.empresa_id = v_emp and a.baja is null
                                        and nullif(regexp_replace(a.codigo, '\D', '', 'g'), '')::int = any (l.maqs)), '[]')) order by l.letra)
                from (values ('A', 250, '#F2E32B', '{23,24}'::int[]), ('B', 315, '#9DB4E8', '{10,15,16,31,34,51,52,54,55,62,63,67}'::int[]),
                             ('C', 385, '#8CC63F', '{19,20,21,22,26,27,30,32,33,53,56,61}'::int[]), ('D', 470, '#F4B223', '{4,28,29,65,66}'::int[]),
                             ('E', 520, '#B7B4BC', '{25,64}'::int[])) l(letra, mm, color, maqs)),
    'diametros', '[{"num": "1", "d": 60}, {"num": "2", "d": 70}, {"num": "3", "d": 80}, {"num": "4", "d": 90}, {"num": "5", "d": 100}]'::jsonb,
    'tipos', '["A1", "A2", "A3", "B1", "B2", "B3", "B4", "C2", "C3", "C4", "C5", "D3", "D4", "D5", "E4", "E5"]'::jsonb,
    'pegatinas', '["verde", "naranja", "roja"]'::jsonb, 'pegatina_retirar', 'roja')
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  with q as (
    insert into almacen.contenedores (empresa_id, codigo, tipo, numero, estado, pegatina, grabado, notas, alta, origen)
    select v_emp, upper(x->>'cod'), coalesce(nullif(x->>'tipo', ''), substring(upper(x->>'cod') from '^([A-Z][0-9])')),
           coalesce(nullif(x->>'num', ''), split_part(x->>'cod', '-', 2)),
           case when x->>'estado' in ('taller', 'baja') then x->>'estado' else 'estanteria' end,
           nullif(x->>'peg', ''), nullif(left(x->>'grab', 120), ''), nullif(left(x->>'notas', 500), ''), coalesce(nullif(x->>'alta', '')::date, current_date),
           'colada-mapri:cont:' || (x->>'id')
      from jsonb_array_elements(coalesce(c->'contens', '[]')) x
     where coalesce(x->>'cod', '') <> ''
    on conflict (origen) where origen is not null do update set codigo = excluded.codigo, tipo = excluded.tipo, numero = excluded.numero, estado = excluded.estado,
      pegatina = excluded.pegatina, grabado = excluded.grabado, notas = excluded.notas, alta = excluded.alta
      where (almacen.contenedores.codigo, almacen.contenedores.tipo, almacen.contenedores.numero, almacen.contenedores.estado, almacen.contenedores.pegatina,
             almacen.contenedores.grabado, almacen.contenedores.notas, almacen.contenedores.alta)
        is distinct from (excluded.codigo, excluded.tipo, excluded.numero, excluded.estado, excluded.pegatina, excluded.grabado, excluded.notas, excluded.alta)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 45, case when nuevo then 'Contenedores nuevos' else 'Contenedores cambiados' end, count(*), null from q group by nuevo;
  -- puestos en una máquina (en la vieja, maquinas[].hoy.cont)
  update almacen.contenedores k set maquina_id = a.id, maquina_desde = nullif(m->'hoy'->>'contF', '')::date
    from jsonb_array_elements(coalesce(c->'maquinas', '[]')) m
    join nucleo.activos a on a.empresa_id = v_emp and a.codigo = m->>'cod'
   where k.origen = 'colada-mapri:cont:' || (m->'hoy'->>'cont') and k.maquina_id is distinct from a.id;
  delete from almacen.contenedores x where x.empresa_id = v_emp and x.origen like 'colada-mapri:cont:%'
     and not exists (select 1 from jsonb_array_elements(coalesce(c->'contens', '[]')) y where 'colada-mapri:cont:' || (y->>'id') = x.origen);
  -- =====================================================================================
  -- ACEITES Y CONTADORES (trozo 3a, 29/11): grupos de productos, contadores (filas), lecturas, GRG y depósito de glicol
  -- =====================================================================================
  -- el grupo de cada consumible (aceite, taladrina…), como lo calculaba la vieja por el nombre, si no lo tiene puesto
  update almacen.fichas f set atributos = f.atributos || jsonb_build_object('grupo', g.grupo)
    from (select a.id, case when lower(a.nombre) ~ 'taladrina' then 'taladrina' when lower(a.nombre) ~ 'pistonwax|chem.?trend|desmold' then 'desmold'
                            when lower(a.nombre) ~ 'aceite|lubric|grasa' then 'aceite' when lower(a.nombre) ~ 'jab[oó]n|bonderite|cimclean|detergente' then 'jabon' end grupo
            from nucleo.articulos a join nucleo.familias fa on fa.id = a.familia_id where a.empresa_id = v_emp and fa.codigo = 'consumible') g
   where f.articulo_id = g.id and g.grupo is not null and coalesce(f.atributos->>'grupo', '') = '';
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'almacen', 'aceites', jsonb_build_object(
    'grupos', '[{"codigo": "aceite", "nombre": "Aceites"}, {"codigo": "desmold", "nombre": "Desmoldeantes y Pistonwax"},
                {"codigo": "taladrina", "nombre": "Taladrinas"}, {"codigo": "jabon", "nombre": "Jabones"}]'::jsonb,
    'centro_grg', v_n2, 'plazo_defecto', 7, 'deposito', 'gli'))
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  -- los contadores de la vieja (escritos en su código): 4 grifos y el glicol en cada nave, y el agua
  insert into almacen.contadores (empresa_id, codigo, nombre, centro_id, grupo, articulo_id, unidad, densidad, capacidad, dias, contar_desde, orden, origen)
  select v_emp, x.cod, x.nombre, x.centro, x.k,
         (select e.nueva from almacen.equivalencias e where e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = c->'contCfg'->x.k->>'art'),
         x.unidad, case when x.k = 'agua' then null else coalesce((c->'contCfg'->x.k->>'dens')::numeric, x.dens) end,
         case when x.k in ('gli', 'agua') then null else coalesce((c->'contCfg'->x.k->>'cap')::numeric, 1000) end,
         x.dias, nullif(c->'contIni'->>(x.nv || '|' || x.k), '')::date, x.orden, 'colada-mapri:contador:' || x.cod
    from (values ('n1-e220', 'Engrase 220', v_n1, 'Nave 1', 'e220', 'l', 0.89, 'laborables', 1), ('n1-ter', 'Térmico', v_n1, 'Nave 1', 'ter', 'l', 0.87, 'laborables', 2),
                 ('n1-pre', 'Prensa', v_n1, 'Nave 1', 'pre', 'l', 0.80, 'laborables', 3), ('n1-i46', 'ISO 46', v_n1, 'Nave 1', 'i46', 'l', 0.87, 'laborables', 4),
                 ('n1-gli', 'Glicol', v_n1, 'Nave 1', 'gli', 'l', 1.06, 'laborables', 5),
                 ('n2-e220', 'Engrase 220', v_n2, 'Nave 2', 'e220', 'l', 0.89, 'laborables', 11), ('n2-ter', 'Térmico', v_n2, 'Nave 2', 'ter', 'l', 0.87, 'laborables', 12),
                 ('n2-pre', 'Prensa', v_n2, 'Nave 2', 'pre', 'l', 0.80, 'laborables', 13), ('n2-i46', 'ISO 46', v_n2, 'Nave 2', 'i46', 'l', 0.87, 'laborables', 14),
                 ('n2-gli', 'Glicol', v_n2, 'Nave 2', 'gli', 'l', 1.06, 'laborables', 15),
                 ('agua', 'Agua', null::uuid, 'Agua', 'agua', 'm³', null::numeric, 'todos', 21)) x(cod, nombre, centro, nv, k, unidad, dens, dias, orden)
  on conflict (origen) where origen is not null do update set articulo_id = excluded.articulo_id, densidad = excluded.densidad, capacidad = excluded.capacidad,
    contar_desde = excluded.contar_desde
    where (almacen.contadores.articulo_id, almacen.contadores.densidad, almacen.contadores.capacidad, almacen.contadores.contar_desde)
      is distinct from (excluded.articulo_id, excluded.densidad, excluded.capacidad, excluded.contar_desde);
  -- la pista para leerlos con foto (la de la función de la vieja), solo si no tienen
  update almacen.contadores k set pista = case when k.grupo = 'gli' then 'Es un contador digital con pantalla LCD de números de segmentos. Lee SOLO el número grande de la línea «TOTAL» (litros), incluido su decimal si tiene punto. Ignora la línea pequeña «RATE» y «L/MIN».'
      when k.grupo = 'agua' then 'Es un contador de agua mecánico (Itron) que marca metros cúbicos (m³). Lee SOLO los números negros de la fila del contador, de izquierda a derecha. Ignora los números rojos o de las esferas pequeñas, y los números de serie o códigos de barras de las etiquetas.'
      else 'Es un contador mecánico de aceite (marca Chierici Tito) con dos filas de números. Lee SOLO la fila pequeña de abajo, la que pone «TOTALE» (unas 6 cifras en rueditas). NO leas los números grandes de arriba («LITRI»). Si una ruedita está a medio girar entre dos cifras, pon la cifra menor (la que está saliendo por arriba), salvo entre 9 y 0, que es 9.' end
   where k.empresa_id = v_emp and k.origen like 'colada-mapri:contador:%' and k.pista is null;
  -- lecturas (colección alm_cont: {f, nave, c: {e220, ter, pre, i46, gli | agua}})
  with q as (
    insert into almacen.lecturas (empresa_id, contador_id, fecha, valor, quien_texto, origen, creado)
    select distinct on (k.id, (i->>'f')::date) v_emp, k.id, (i->>'f')::date, (v.value)::numeric, nullif(i->>'por', ''),
           'colada-mapri:cont:' || (i->>'id') || ':' || v.key, coalesce(to_timestamp((i->>'ts')::numeric / 1000), now())
      from public.docs d, jsonb_array_elements(d.data->'items') i, jsonb_each_text(i->'c') v, almacen.contadores k
     where k.empresa_id = v_emp and k.origen = 'colada-mapri:contador:' ||
           case when v.key = 'agua' then 'agua' else case when i->>'nave' = 'Nave 1' then 'n1-' else 'n2-' end || v.key end
       and d.col = 'alm_cont' and jsonb_typeof(i->'c') = 'object' and i->>'nave' in ('Nave 1', 'Nave 2', 'Agua') and v.value ~ '^[0-9.]+$'
     order by k.id, (i->>'f')::date, (i->>'ts')::numeric desc
    on conflict (contador_id, fecha) do update set valor = excluded.valor, origen = excluded.origen
      where almacen.lecturas.origen like 'colada-mapri:%' and almacen.lecturas.valor is distinct from excluded.valor
    returning (xmax = 0) nuevo)
  insert into r_resumen select 50, case when nuevo then 'Lecturas de contadores nuevas' else 'Lecturas de contadores cambiadas' end, count(*), null from q group by nuevo;
  -- GRG: cambio (solo «abajo») o nivel (arriba y abajo); uno por grupo y día (el último)
  insert into almacen.grg_niveles (empresa_id, grupo, fecha, abajo, arriba, origen)
  select distinct on (g.key, (i->>'f')::date) v_emp, g.key, (i->>'f')::date, (g.value->>'ab')::numeric, (g.value->>'ar')::numeric, 'colada-mapri:grg:' || (i->>'id') || ':' || g.key
    from public.docs d, jsonb_array_elements(d.data->'items') i, jsonb_each(i->'grg') g
   where d.col = 'alm_cont' and jsonb_typeof(i->'grg') = 'object' and g.value ? 'ab'
   order by g.key, (i->>'f')::date, (i->>'ts')::numeric desc
  on conflict (empresa_id, grupo, fecha) do update set abajo = excluded.abajo, arriba = excluded.arriba
    where almacen.grg_niveles.origen like 'colada-mapri:%' and (almacen.grg_niveles.abajo, almacen.grg_niveles.arriba) is distinct from (excluded.abajo, excluded.arriba);
  -- depósito de glicol (items con dep)
  insert into almacen.depositos (empresa_id, grupo, fecha, tipo, kg, densidad, litros, antes, despues, nivel, albaran, origen)
  select v_emp, i->>'dep', (i->>'f')::date, i->>'tipo', (i->>'kg')::numeric, (i->>'dens')::numeric, (i->>'l')::numeric, (i->>'antes')::numeric, (i->>'despues')::numeric,
         (i->>'n')::numeric, nullif(i->>'alb', ''), 'colada-mapri:dep:' || (i->>'id')
    from public.docs d, jsonb_array_elements(d.data->'items') i
   where d.col = 'alm_cont' and coalesce(i->>'dep', '') <> '' and i->>'tipo' in ('recarga', 'nivel')
  on conflict (origen) where origen is not null do nothing;
  -- =====================================================================================
  -- RONDA DE CONSUMOS (trozo 3c, 29/11): los pasos de la vieja (escritos en su código) como ajuste «ronda» y sus marcas
  -- =====================================================================================
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'almacen', 'ronda', jsonb_build_object('pasos', jsonb_agg(p.paso order by coalesce(o.orden, 100 + p.num)))
    from (select num, paso from (values
      (1, jsonb_build_object('id', 'c1', 'tipo', 'contadores', 'titulo', 'Contadores de la Nave 1', 'sub', 'Engrase, Térmico, Prensa e ISO 46',
          'contadores', (select jsonb_agg(id order by orden) from almacen.contadores where empresa_id = v_emp and codigo in ('n1-e220', 'n1-ter', 'n1-pre', 'n1-i46')))),
      (2, jsonb_build_object('id', 'p1', 'tipo', 'pistones', 'titulo', 'Pistones de la Nave 1', 'sub', '¿Se ha cambiado alguno desde la última vez?', 'centro', v_n1)),
      (3, jsonb_build_object('id', 'a1', 'tipo', 'hecho', 'titulo', 'Aluminio de la Nave 1', 'sub', 'Consumo y recuento (en Coladas)')),
      (4, jsonb_build_object('id', 'g1', 'tipo', 'contadores', 'titulo', 'Glicol de la Nave 1', 'sub', 'Contador general de glicol',
          'contadores', (select jsonb_agg(id) from almacen.contadores where empresa_id = v_emp and codigo = 'n1-gli'))),
      (5, jsonb_build_object('id', 'c2', 'tipo', 'contadores', 'titulo', 'Contadores de la Nave 2', 'sub', 'Engrase, Térmico, Prensa e ISO 46',
          'contadores', (select jsonb_agg(id order by orden) from almacen.contadores where empresa_id = v_emp and codigo in ('n2-e220', 'n2-ter', 'n2-pre', 'n2-i46')))),
      (6, jsonb_strip_nulls(jsonb_build_object('id', 'gr', 'tipo', 'consumo', 'titulo', 'Sacos de granalla', 'sub', 'Granalla de acero, sacos de 25 kg',
          'articulo', (select a.id from nucleo.articulos a where a.empresa_id = v_emp and a.baja is null and a.nombre ~* 'granalla' and a.nombre !~* 'cobre' order by a.nombre limit 1),
          'almacen', (select l.id from nucleo.almacenes l where l.empresa_id = v_emp and l.centro_id = v_n2 and l.tipo = 'produccion' and l.baja is null order by l.orden limit 1),
          'cantidad', 25, 'unidad', 'saco'))),
      (7, jsonb_build_object('id', 'g2', 'tipo', 'contadores', 'titulo', 'Glicol de la Nave 2', 'sub', 'Contador general de glicol',
          'contadores', (select jsonb_agg(id) from almacen.contadores where empresa_id = v_emp and codigo = 'n2-gli'))),
      (8, jsonb_build_object('id', 'p2', 'tipo', 'pistones', 'titulo', 'Pistones del almacén de la Nave 2', 'sub', '¿Se ha gastado alguno desde la última vez?', 'centro', v_n2)),
      (9, jsonb_build_object('id', 'a2', 'tipo', 'hecho', 'titulo', 'Aluminio de la Nave 2', 'sub', 'Consumo y recuento (en Coladas)')),
      (10, jsonb_build_object('id', 'ag', 'tipo', 'contadores', 'titulo', 'Contador del agua', 'sub', 'Al terminar la ronda',
          'contadores', (select jsonb_agg(id) from almacen.contadores where empresa_id = v_emp and codigo = 'agua')))) x(num, paso)) p
    left join (select value #>> '{}' id, ordinality orden from jsonb_array_elements(coalesce(c->'rondaOrden', '[]')) with ordinality) o on o.id = p.paso->>'id'
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into almacen.ronda_marcas (empresa_id, fecha, paso, nada, origen, creado)
  select v_emp, (i->>'f')::date, i->>'paso', coalesce((i->>'nada')::boolean, false), 'colada-mapri:ronda:' || (i->>'id'), coalesce(to_timestamp((i->>'ts')::numeric / 1000), now())
    from public.docs d, jsonb_array_elements(d.data->'items') i
   where d.col = 'alm_ronda' and jsonb_typeof(d.data->'items') = 'array' and coalesce(i->>'paso', '') <> ''
  on conflict (origen) where origen is not null do nothing;
  -- =====================================================================================
  -- AVERÍAS (trozo 4a, 29/11): ajuste «averias», las averías de la vieja con lo que cuelga de ellas y los de Limpieza ya revisados
  -- =====================================================================================
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'almacen', 'averias', jsonb_build_object(
    'causas', '[{"nombre": "Refrigeración mal puesta o sin agua", "evitable": true}, {"nombre": "Trabajando sin pistonwax", "evitable": true},
                {"nombre": "Mal montaje o mal ajuste", "evitable": true}, {"nombre": "Desgaste normal", "evitable": false},
                {"nombre": "Fallo de la reparación anterior", "evitable": null}, {"nombre": "Molde o pieza", "evitable": null}]'::jsonb,
    'preguntar', '["ROTURA", "PISTÓN AGARROTADO", "DOBLADA", "ATASCO"]'::jsonb,
    'que', '["Eje roto", "Barras rotas", "Pistón agarrotado", "Fuga de agua", "Postizo roto"]'::jsonb,
    'limpieza', jsonb_build_object('origen', ':hor_', 'desde', '2026-10-01', 'motivos', '["ROTURA", "ATASCO", "FALLO", "FUGA", "OTRO", "DOBLADA"]'::jsonb)))
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  with q as (
    insert into almacen.averias (empresa_id, numero, maquina_id, fecha, que, causa, evitable, responsable, nota, estado, cerrada, origen, creado)
    select v_emp, (i->>'n')::int, x.id, (i->>'f')::date, left(coalesce(nullif(i->>'t', ''), 'Avería'), 200), nullif(left(i->>'causa', 200), ''),
           (i->>'evit')::boolean, nullif(left(i->>'resp', 120), ''), nullif(left(i->>'nota', 1000), ''),
           case when i->>'estado' = 'cerrada' then 'cerrada' else 'abierta' end,
           case when i->>'estado' = 'cerrada' then coalesce(nullif(i->>'fc', '')::date, (i->>'f')::date) end,
           'colada-mapri:aver:' || (i->>'id'), coalesce(to_timestamp((i->>'ts')::numeric / 1000), now())
      from public.docs d, jsonb_array_elements(d.data->'items') i, nucleo.activos x
     where d.col = 'alm_aver' and jsonb_typeof(d.data->'items') = 'array' and x.empresa_id = v_emp and (x.codigo = i->>'maq' or x.id::text = i->>'maq')
    on conflict (origen) where origen is not null do update set que = excluded.que, causa = excluded.causa, evitable = excluded.evitable, responsable = excluded.responsable,
      nota = excluded.nota, estado = excluded.estado, cerrada = excluded.cerrada
      where (almacen.averias.que, almacen.averias.causa, almacen.averias.evitable, almacen.averias.responsable, almacen.averias.nota, almacen.averias.estado, almacen.averias.cerrada)
        is distinct from (excluded.que, excluded.causa, excluded.evitable, excluded.responsable, excluded.nota, excluded.estado, excluded.cerrada)
    returning (xmax = 0) nuevo)
  insert into r_resumen select 60, case when nuevo then 'Averías nuevas' else 'Averías cambiadas' end, count(*), null from q group by nuevo;
  insert into almacen.averia_enlaces (empresa_id, averia_id, piston_id, movimiento_id, cuarentena_id, origen)
  select v_emp, a.id,
         case when l->>'k' = 'p' then (select p.id from almacen.pistones p where p.origen = 'colada-mapri:alm_pist:' || (l->>'id')) end,
         case when l->>'k' = 'm' then (select m.id from almacen.movimientos m where m.origen = 'colada-mapri:alm_mov:' || (l->>'id')) end,
         case when l->>'k' = 'q' then (select c.id from almacen.eje_cuarentena c where c.origen = 'colada-mapri:ejepend:' || (l->>'id')) end,
         'colada-mapri:aver:' || (i->>'id') || ':' || (l->>'k') || ':' || (l->>'id')
    from public.docs d, jsonb_array_elements(d.data->'items') i, jsonb_array_elements(coalesce(i->'links', '[]')) l, almacen.averias a
   where d.col = 'alm_aver' and a.origen = 'colada-mapri:aver:' || (i->>'id')
     and num_nonnulls(case when l->>'k' = 'p' then (select p.id from almacen.pistones p where p.origen = 'colada-mapri:alm_pist:' || (l->>'id')) end,
                      case when l->>'k' = 'm' then (select m.id from almacen.movimientos m where m.origen = 'colada-mapri:alm_mov:' || (l->>'id')) end,
                      case when l->>'k' = 'q' then (select c.id from almacen.eje_cuarentena c where c.origen = 'colada-mapri:ejepend:' || (l->>'id')) end) = 1
  on conflict do nothing;
  insert into almacen.averia_revisados (empresa_id, movimiento_id, origen)
  select v_emp, m.id, m.origen from public.docs d, jsonb_array_elements(d.data->'items') i
    join almacen.movimientos m on m.origen = 'colada-mapri:alm_mov:' || (i->>'id')
   where d.col = 'alm_mov' and coalesce((i->>'rev')::boolean, false)
  on conflict do nothing;
  -- =====================================================================================
  -- INFORMES POR PERSONA (trozo 4b, 29/11): las personas salen de lo marcado en cada artículo de la vieja (ficha «informar»),
  -- con sus artículos y hasta cuándo se les informó. Solo la primera vez (luego se cambia en Ajustes). Los pistones van en su informe.
  -- =====================================================================================
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'almacen', 'informes', jsonb_build_object('personas', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'codigo', x.k, 'nombre', initcap(x.k), 'articulos', x.arts, 'ultimo', c->'ajustes'->'ultInfPers'->>x.k)) order by x.k), '[]'))
    from (select f.atributos->>'informar' k, jsonb_agg(f.articulo_id order by a.nombre) arts
            from almacen.fichas f join nucleo.articulos a on a.id = f.articulo_id left join nucleo.familias fa on fa.id = a.familia_id
           where f.empresa_id = v_emp and coalesce(f.atributos->>'informar', '') <> '' and coalesce(fa.codigo, '') <> 'piston' and a.baja is null
           group by 1) x
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  -- =====================================================================================
  -- APROBACIONES (29/11): los límites de la vieja (quién aprueba ya no: en la nueva es un permiso) y el día de baja de los ejes
  -- =====================================================================================
  if jsonb_typeof(c->'aprob') = 'object' then
    insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
    values (v_emp, null, 'almacen', 'aprobaciones', jsonb_strip_nulls(jsonb_build_object('desde', c->'aprob'->>'desde', 'salida_eur', (c->'aprob'->>'salida_eur')::numeric,
              'baja_eje', coalesce((c->'aprob'->>'baja_eje')::boolean, true))))
    on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  end if;
  update almacen.ejes e set baja_en = (e.extra->>'baja')::date
   where e.empresa_id = v_emp and e.origen like 'colada-mapri:eje:%' and e.estado = 'baja' and e.extra->>'baja' ~ '^\d{4}-\d\d-\d\d' and e.baja_en is distinct from (e.extra->>'baja')::date;
  -- =====================================================================================
  -- LEER ALBARANES (29/11): lo aprendido en la vieja (albMap: texto de la línea → artículo). La pista y las reglas de cada
  -- proveedor ya vienen en su contacto (albaran_pista, albaran_lee).
  -- =====================================================================================
  insert into almacen.albaran_textos (empresa_id, texto, articulo_id, creado_por)
  select v_emp, left(lower(m.key), 200), e.nueva, null
    from jsonb_each_text(coalesce(c->'albMap', '{}')) m join almacen.equivalencias e on e.empresa_id = v_emp and e.clase = 'articulo' and e.vieja = m.value
   where length(trim(m.key)) > 0
  on conflict (empresa_id, texto) do update set articulo_id = excluded.articulo_id where almacen.albaran_textos.articulo_id is distinct from excluded.articulo_id;
end $$;

select que as "Qué", cuantos as "Cuántos", coalesce(detalle, '') as "Detalle" from r_resumen where cuantos > 0 order by orden;
