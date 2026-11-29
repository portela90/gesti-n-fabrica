-- Copia de Coladas de la app vieja a la nueva (trozo 1, 29/11). SIN DATOS: lee la vieja (public.docs, colecciones lotes, mov y cfg,
-- en este mismo Supabase) y escribe en nucleo.* y coladas.*. No toca la vieja. Se puede repetir: la vieja manda (en paralelo se apunta
-- en la vieja), así que lo copiado antes se pone al día y lo que ya no está en la vieja se quita. Lo apuntado en la nueva a mano se respeta.
-- Lo que no tiene columna va en extra. Todo o nada. Resumen al final. Se pega tal cual en el SQL Editor de colada-mapri.

drop table if exists r_resumen; create temp table r_resumen (orden int, que text, cuantos bigint, detalle text);

do $$
declare
  v_emp uuid := (select id from nucleo.empresas where nombre = 'Fábrica');
  cfg jsonb := (select data from public.docs where col = 'cfg' and id = 'app');
  n bigint;
begin
  if v_emp is null then raise exception 'No encuentro la unidad de trabajo Fábrica'; end if;
  if cfg is null then raise exception 'No encuentro los ajustes de Coladas de la vieja (public.docs cfg/app)'; end if;

  -- ---------- naves ----------
  drop table if exists r_nave; create temp table r_nave (vieja text primary key, id uuid) on commit drop;
  insert into r_nave select lower(replace(v, ' ', '')), (select c.id from nucleo.centros c where c.empresa_id = v_emp and c.baja is null
                              and lower(replace(c.nombre, ' ', '')) = lower(replace(v, ' ', '')) order by c.creado limit 1)
    from (values ('Nave 1'), ('Nave 2')) x(v);
  if exists (select 1 from r_nave where id is null) then raise exception 'Faltan naves en la Fábrica (Nave 1 y Nave 2)'; end if;

  -- ---------- relevos (turnos de la Fábrica) ----------
  insert into nucleo.turnos (empresa_id, codigo, nombre, inicio, fin, orden)
  select v_emp, c, nom, i::time, f::time, o from (values ('manana', 'Mañana', '06:00', '14:00', 1), ('tarde', 'Tarde', '14:00', '22:00', 2), ('noche', 'Noche', '22:00', '06:00', 3)) x(c, nom, i, f, o)
   where not exists (select 1 from nucleo.turnos t where t.empresa_id = v_emp and lower(t.nombre) = lower(x.nom));
  get diagnostics n = row_count; insert into r_resumen values (1, 'Relevos nuevos', n, null);
  drop table if exists r_turno; create temp table r_turno on commit drop as
  select lower(nombre) vieja, id from nucleo.turnos where empresa_id = v_emp and baja is null;

  -- ---------- aleaciones ----------
  insert into coladas.aleaciones (empresa_id, codigo, nombre, color, palabras, orden, origen)
  select v_emp, c, nom, col, pal, o, 'vieja' from (values
    ('L-2630', 'AlSi9', '#A6B0B8', '{alsi9,"alsi 9",l-2630,l2630,blanca,blanco,blancas,blancos}'::text[], 1),
    ('L-2521-B', 'AlSi12', '#63A6DC', '{alsi12,"alsi 12",l-2521,l-2521-b,l2521,azul,azules}'::text[], 2)) x(c, nom, col, pal, o)
   where not exists (select 1 from coladas.aleaciones a where a.empresa_id = v_emp and a.codigo = x.c);
  -- otra aleación que aparezca en la vieja y no esté
  insert into coladas.aleaciones (empresa_id, codigo, nombre, orden, origen)
  select distinct v_emp, m, m, 9, 'vieja' from (
      select data->>'material' m from public.docs where col = 'lotes'
      union select x->>'ml' from public.docs d, jsonb_array_elements(d.data->'items') x where d.col = 'mov') y
   where coalesce(m, '') <> '' and not exists (select 1 from coladas.aleaciones a where a.empresa_id = v_emp and a.codigo = y.m);
  drop table if exists r_al; create temp table r_al on commit drop as select codigo vieja, id from coladas.aleaciones where empresa_id = v_emp;

  -- ---------- proveedores de aluminio ----------
  drop table if exists r_pn; create temp table r_pn on commit drop as
  select distinct trim(p) nombre from (
      select data->>'proveedor' p from public.docs where col = 'lotes'
      union select x->>'p' from public.docs d, jsonb_array_elements(d.data->'items') x where d.col = 'mov'
      union select jsonb_array_elements_text(coalesce(cfg->'proveedores', '[]'))) y where coalesce(trim(p), '') <> '';
  insert into nucleo.proveedores (empresa_id, codigo, nombre, tipo)
  select v_emp, left('alu-' || trim(both '-' from regexp_replace(lower(translate(r.nombre, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '[^a-z0-9]+', '-', 'g')), 30), r.nombre, 'material'
    from (select distinct on (lower(nombre)) nombre from r_pn order by lower(nombre), nombre) r
   where not exists (select 1 from nucleo.proveedores p where p.empresa_id = v_emp and lower(p.nombre) = lower(r.nombre))
  on conflict (empresa_id, codigo) do nothing;
  get diagnostics n = row_count; insert into r_resumen values (2, 'Proveedores de aluminio nuevos', n, null);
  drop table if exists r_prov; create temp table r_prov on commit drop as
  select distinct on (lower(nombre)) lower(nombre) vieja, id from nucleo.proveedores where empresa_id = v_emp order by lower(nombre), codigo;

  -- ---------- coladas (lotes) ----------
  insert into coladas.coladas (empresa_id, nombre, aleacion_id, centro_id, externo, proveedor_id, albaran, entrada, fardos_ini, kg_ini, obs, sin_albaran, extra, origen)
  select v_emp, coalesce(nullif(trim(l.data->>'nombre'), ''), l.id), (select id from r_al where vieja = l.data->>'material'),
         (select id from r_nave where vieja = lower(replace(l.data->>'nave', ' ', ''))), l.data->>'donde' = 'externo',
         (select id from r_prov where vieja = lower(trim(l.data->>'proveedor'))), nullif(trim(l.data->>'albaran'), ''), nullif(l.data->>'entrada', '')::date,
         coalesce((l.data->>'fardosInv')::numeric, 0), coalesce((l.data->>'kgInv')::numeric, 0), nullif(l.data->>'obs', ''), coalesce((l.data->>'sinAlb')::boolean, false),
         l.data - '{nombre,material,nave,donde,proveedor,albaran,entrada,fardosInv,kgInv,obs,sinAlb}'::text[], 'colada-vieja:' || l.id
    from public.docs l where l.col = 'lotes'
  on conflict (origen) do update set nombre = excluded.nombre, aleacion_id = excluded.aleacion_id, centro_id = excluded.centro_id, externo = excluded.externo,
     proveedor_id = excluded.proveedor_id, albaran = excluded.albaran, entrada = excluded.entrada, fardos_ini = excluded.fardos_ini, kg_ini = excluded.kg_ini,
     obs = excluded.obs, sin_albaran = excluded.sin_albaran, extra = excluded.extra;
  insert into r_resumen select 3, 'Coladas', count(*), null from coladas.coladas where empresa_id = v_emp and origen like 'colada-vieja:%';
  drop table if exists r_col; create temp table r_col on commit drop as
  select substr(origen, 14) vieja, id from coladas.coladas where empresa_id = v_emp and origen like 'colada-vieja:%';

  -- ---------- apuntes ----------
  -- en la copia no vale el candado (la vieja ya lo respetó): se apaga mientras se copia
  alter table coladas.apuntes disable trigger candado;
  drop table if exists r_mov; create temp table r_mov on commit drop as
  select x from public.docs d, jsonb_array_elements(d.data->'items') x where d.col = 'mov';
  insert into r_resumen select 4, 'Apuntes sin su colada (no se copian)', count(*), string_agg(x->>'i', ', ')
    from r_mov where (x->>'o' is not null and not exists (select 1 from r_col where vieja = x->>'o'))
                  or (x->>'d' is not null and not exists (select 1 from r_col where vieja = x->>'d'));
  delete from coladas.apuntes a where a.empresa_id = v_emp and a.origen like 'apunte-viejo:%'
     and not exists (select 1 from r_mov where 'apunte-viejo:' || (x->>'i') = a.origen);
  get diagnostics n = row_count; insert into r_resumen values (5, 'Apuntes quitados (ya no están en la vieja)', n, null);
  insert into coladas.apuntes (empresa_id, tipo, fecha, turno_id, colada_o, colada_d, fardos, kg, centro_id, aleacion_id, nota, albaran, proveedor_id, foto, kg_bascula,
                               historico, es_ajuste, sin_albaran, editado, orden, extra, origen, creado_por)
  select v_emp, x->>'t', (x->>'f')::date, (select id from r_turno where vieja = lower(x->>'u')),
         (select id from r_col where vieja = x->>'o'), (select id from r_col where vieja = x->>'d'),
         (x->>'fa')::numeric, (x->>'kg')::numeric, (select id from r_nave where vieja = lower(replace(x->>'nv', ' ', ''))), (select id from r_al where vieja = x->>'ml'),
         left(x->>'n', 500), nullif(trim(x->>'a'), ''), (select id from r_prov where vieja = lower(trim(x->>'p'))), x->>'ft', (x->>'kb')::numeric,
         coalesce((x->>'h')::boolean, false), coalesce((x->>'aj')::boolean, false), coalesce((x->>'sa')::boolean, false), nullif(x->>'ed', '')::date,
         coalesce((x->>'ts')::bigint, 0), x - '{t,f,u,o,d,fa,kg,nv,ml,n,a,p,ft,kb,h,aj,sa,ed,ts,i}'::text[], 'apunte-viejo:' || (x->>'i'), null
    from r_mov
   where not ((x->>'o' is not null and not exists (select 1 from r_col where vieja = x->>'o'))
           or (x->>'d' is not null and not exists (select 1 from r_col where vieja = x->>'d')))
  on conflict (origen) do update set tipo = excluded.tipo, fecha = excluded.fecha, turno_id = excluded.turno_id, colada_o = excluded.colada_o, colada_d = excluded.colada_d,
     fardos = excluded.fardos, kg = excluded.kg, centro_id = excluded.centro_id, aleacion_id = excluded.aleacion_id, nota = excluded.nota, albaran = excluded.albaran,
     proveedor_id = excluded.proveedor_id, foto = excluded.foto, kg_bascula = excluded.kg_bascula, historico = excluded.historico, es_ajuste = excluded.es_ajuste,
     sin_albaran = excluded.sin_albaran, editado = excluded.editado, orden = excluded.orden, extra = excluded.extra;
  alter table coladas.apuntes enable trigger candado;
  insert into r_resumen select 6, 'Apuntes (' || string_agg(t || ' ' || c, ', ' order by t) || ')', sum(c), null
    from (select tipo t, count(*) c from coladas.apuntes where empresa_id = v_emp and origen like 'apunte-viejo:%' group by tipo) z;
  -- una colada de la vieja que ya no está (y sin apuntes): se quita
  delete from coladas.coladas c where c.empresa_id = v_emp and c.origen like 'colada-vieja:%'
     and not exists (select 1 from public.docs l where l.col = 'lotes' and 'colada-vieja:' || l.id = c.origen)
     and not exists (select 1 from coladas.apuntes a where a.colada_o = c.id or a.colada_d = c.id);

  -- ---------- meses cerrados ----------
  insert into coladas.meses_cerrados (empresa_id, mes, cerrado, cerrado_por)
  select v_emp, k, coalesce(nullif(v->>'ts', '')::timestamptz, now()), v->>'por' from jsonb_each(coalesce(cfg->'candado', '{}')) e(k, v)
  on conflict (empresa_id, mes) do nothing;
  insert into r_resumen select 7, 'Meses cerrados', count(*), string_agg(mes, ', ' order by mes) from coladas.meses_cerrados where empresa_id = v_emp;

  -- ---------- ajustes: mínimos y granalla ----------
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'minimos', coalesce(jsonb_object_agg(nv.id || '|' || al.id, coalesce((v->>'fardosNave')::numeric, 0)), '{}')
    from jsonb_each(coalesce(cfg->'minimos', '{}')) e(k, v)
    join r_nave nv on nv.vieja = lower(replace(split_part(k, '|', 1), ' ', '')) join r_al al on al.vieja = split_part(k, '|', 2)
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'coladas', 'granalla', jsonb_build_object('inicial', coalesce((cfg->'granalla'->>'inicial')::numeric, 0), 'min', coalesce((cfg->'granalla'->>'min')::numeric, 0)))
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;

  -- ---------- máquinas (trozo 2): cada cambio de una máquina o del cargador de bebederos ----------
  -- en la vieja «az» = trabaja con AlSi12 (L-2521-B); si no, con AlSi9 (L-2630)
  delete from coladas.maquinas_eventos e where e.empresa_id = v_emp and e.origen like 'maquina-vieja:%'
     and not exists (select 1 from public.docs d, jsonb_array_elements(d.data->'items') x where d.col = 'maq' and 'maquina-vieja:' || (x->>'i') = e.origen);
  insert into coladas.maquinas_eventos (empresa_id, fecha, turno_id, clase, activo_id, centro_id, en_marcha, aleacion_id, granalla, origen, creado_por)
  select v_emp, (x->>'f')::date, (select id from r_turno where vieja = lower(x->>'u')),
         case when x->>'m' like 'CARG|%' then 'cargador' else 'maquina' end,
         case when x->>'m' like 'CARG|%' then null else (select a.id from nucleo.activos a where a.empresa_id = v_emp and a.codigo = x->>'m' and a.baja is null limit 1) end,
         case when x->>'m' like 'CARG|%' then (select id from r_nave where vieja = lower(replace(split_part(x->>'m', '|', 2), ' ', ''))) end,
         coalesce((x->>'on')::boolean, true),
         case when x->>'m' like 'CARG|%' then null else (select id from r_al where vieja = case when coalesce((x->>'az')::boolean, false) then 'L-2521-B' else 'L-2630' end) end,
         coalesce((x->>'cu')::boolean, false), 'maquina-vieja:' || (x->>'i'), null
    from public.docs d, jsonb_array_elements(d.data->'items') x
   where d.col = 'maq' and (x->>'m' like 'CARG|%' or exists (select 1 from nucleo.activos a where a.empresa_id = v_emp and a.codigo = x->>'m' and a.baja is null))
  on conflict (origen) do update set fecha = excluded.fecha, turno_id = excluded.turno_id, en_marcha = excluded.en_marcha, aleacion_id = excluded.aleacion_id, granalla = excluded.granalla;
  insert into r_resumen select 9, 'Cambios de máquinas', count(*), null from coladas.maquinas_eventos where empresa_id = v_emp and origen like 'maquina-vieja:%';
  insert into r_resumen select 10, 'Cambios de máquinas que no se copian (máquina que no está en la Fábrica)', count(*), string_agg(distinct x->>'m', ', ')
    from public.docs d, jsonb_array_elements(d.data->'items') x
   where d.col = 'maq' and x->>'m' not like 'CARG|%' and not exists (select 1 from nucleo.activos a where a.empresa_id = v_emp and a.codigo = x->>'m' and a.baja is null);

  -- ---------- «no hubo consumo» (trozo 2): «fecha|Nave|Relevo» o «fecha|G|Nave|Relevo» (granalla) ----------
  delete from coladas.paros p where p.empresa_id = v_emp and p.origen = 'vieja'
     and not exists (select 1 from jsonb_array_elements_text(coalesce(cfg->'paros', '[]')) k
                      where p.fecha = split_part(k, '|', 1)::date and p.granalla = (split_part(k, '|', 2) = 'G'));
  insert into coladas.paros (empresa_id, fecha, centro_id, turno_id, granalla, origen, creado_por)
  select v_emp, split_part(k, '|', 1)::date, nv.id, tu.id, g, 'vieja', null
    from (select k, split_part(k, '|', 2) = 'G' g, case when split_part(k, '|', 2) = 'G' then split_part(k, '|', 3) else split_part(k, '|', 2) end nave,
                 case when split_part(k, '|', 2) = 'G' then split_part(k, '|', 4) else split_part(k, '|', 3) end turno
            from jsonb_array_elements_text(coalesce(cfg->'paros', '[]')) k) x
    join r_nave nv on nv.vieja = lower(replace(x.nave, ' ', '')) join r_turno tu on tu.vieja = lower(x.turno)
  on conflict (empresa_id, fecha, centro_id, turno_id, granalla) do nothing;
  insert into r_resumen select 11, '«No hubo consumo»', count(*), null from coladas.paros where empresa_id = v_emp;

  -- ---------- calendario de relevos (trozo 2) ----------
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (v_emp, null, 'coladas', 'relevos_semana', '[0, 3, 3, 3, 3, 2, 0]')
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (v_emp, null, 'coladas', 'calendario', coalesce(cfg->'calendario', '{}'))
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor) values (v_emp, null, 'coladas', 'cargador', coalesce(cfg->'cargador', '{}'))
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;

  -- ---------- comprobación: fardos de cada colada (inventario + entra − sale, sin los históricos), vieja frente a nueva ----------
  insert into r_resumen
  select 8, 'Coladas con fardos distintos vieja / nueva', count(*), string_agg(nombre, ', ')
    from (select c.nombre,
                 (select coalesce((l.data->>'fardosInv')::numeric, 0) + coalesce(sum(case when x->>'d' = l.id and coalesce(x->>'o', '') <> l.id then (x->>'fa')::numeric
                                                                                        when x->>'o' = l.id and coalesce(x->>'d', '') <> l.id then -(x->>'fa')::numeric end), 0)
                    from r_mov where not coalesce((x->>'h')::boolean, false) and (x->>'o' = l.id or x->>'d' = l.id)) vieja,
                 c.fardos_ini + coalesce((select sum(case when a.colada_d = c.id and a.colada_o is distinct from c.id then a.fardos when a.colada_o = c.id and a.colada_d is distinct from c.id then -a.fardos end)
                                   from coladas.apuntes a where not a.historico and (a.colada_o = c.id or a.colada_d = c.id)), 0) nueva
            from coladas.coladas c join public.docs l on l.col = 'lotes' and 'colada-vieja:' || l.id = c.origen where c.empresa_id = v_emp) z
   where vieja is distinct from nueva;
end $$;

select que, cuantos, detalle from r_resumen order by orden;
