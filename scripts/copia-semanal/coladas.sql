-- Copia de Coladas de la app vieja a la nueva (trozos 1 a 6). SIN DATOS: lee la vieja (public.docs, colecciones lotes, mov y cfg,
-- en este mismo Supabase) y escribe en nucleo.* y coladas.*. No toca la vieja. Se puede repetir: la vieja manda (en paralelo se apunta
-- en la vieja), así que lo copiado antes se pone al día y lo que ya no está en la vieja se quita. Lo apuntado en la nueva a mano se respeta.
-- Lo que no tiene columna va en extra. Todo o nada. Resumen al final. Se pega tal cual en el SQL Editor de colada-mapri.

drop table if exists r_resumen; create temp table r_resumen (orden int, que text, cuantos bigint, detalle text);

do $$
declare
  v_emp uuid := (select id from nucleo.empresas where nombre = 'Fábrica');
  cfg jsonb := (select data from public.docs where col = 'cfg' and id = 'app');
  n bigint;
  hx jsonb; pid uuid; nf int := 0;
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

  -- ---------- los relevos de los ajustes del recuento («fecha|Mañana» → «fecha|id del relevo») ----------
  update coladas.apuntes a set extra = jsonb_set(a.extra, '{rel}', (select coalesce(jsonb_agg(split_part(v, '|', 1) || '|' ||
           coalesce((select t.id::text from r_turno t where t.vieja = lower(split_part(v, '|', 2))), split_part(v, '|', 2)) order by o), '[]')
         from jsonb_array_elements_text(a.extra->'rel') with ordinality z(v, o)))
   where a.empresa_id = v_emp and a.origen like 'apunte-viejo:%' and jsonb_typeof(a.extra->'rel') = 'array';

  -- ---------- recuentos diarios (trozo 2b): el historial (rdh) y el último de cada nave ----------
  insert into coladas.recuentos (empresa_id, centro_id, fecha, turno_id, hora, contado, origen, creado, creado_por)
  select v_emp, nv.id, (y.x->>'f')::date, (select id from r_turno where vieja = lower(y.x->>'u')), y.x->>'hora',
         coalesce((select jsonb_object_agg(c.id, (e.v #>> '{}')::numeric) from jsonb_each(coalesce(y.x->'c', '{}')) e(k, v) join r_col c on c.vieja = e.k), '{}'),
         'recuento-viejo:' || (y.x->>'nave') || ':' || coalesce(y.x->>'ts', y.x->>'i'),
         coalesce(to_timestamp((y.x->>'ts')::numeric / 1000), now()), null
    from (select e from public.docs d, jsonb_array_elements(d.data->'items') e where d.col = 'rdh'
          union all select v from jsonb_each(coalesce(cfg->'rdiarioN', '{}')) r(k, v)) y(x)
    join r_nave nv on nv.vieja = lower(replace(y.x->>'nave', ' ', ''))
   where coalesce(y.x->>'f', '') <> ''
  on conflict (origen) do nothing;
  insert into r_resumen select 12, 'Recuentos diarios', count(*), null from coladas.recuentos where empresa_id = v_emp and origen like 'recuento-viejo:%';

  -- ---------- horneros (trozo 2b): cada uno es su ficha de trabajador de la Fábrica (la que tenga su nombre, o se le hace) ----------
  drop table if exists r_hn; create temp table r_hn (vieja text primary key, persona uuid) on commit drop;
  for hx in select e from jsonb_array_elements(coalesce(cfg->'horn'->'lista', '[]')) e where coalesce(trim(e->>'n'), '') <> '' and coalesce(e->>'id', '') <> '' loop
    select h.persona_id into pid from coladas.horneros h where h.empresa_id = v_emp and h.origen = 'hornero-viejo:' || (hx->>'id');
    if pid is null then
      select p.id into pid from nucleo.personas p where p.empresa_id = v_emp and p.baja is null and lower(trim(p.nombre)) = lower(trim(hx->>'n')) order by p.creado limit 1;
    end if;
    if pid is null then
      insert into nucleo.personas (empresa_id, nombre, categoria) values (v_emp, trim(hx->>'n'), 'Hornero') returning id into pid; nf := nf + 1;
    end if;
    insert into coladas.horneros (empresa_id, persona_id, baja, origen)
    values (v_emp, pid, case when coalesce((hx->>'baja')::boolean, false) then now() end, 'hornero-viejo:' || (hx->>'id'))
    on conflict (empresa_id, persona_id) do update
      set baja = case when coalesce((hx->>'baja')::boolean, false) then coalesce(coladas.horneros.baja, now()) end, origen = coalesce(coladas.horneros.origen, excluded.origen);
    insert into r_hn values (hx->>'id', pid) on conflict do nothing;
  end loop;
  insert into r_resumen select 13, 'Horneros (fichas de trabajador nuevas: ' || nf || ')', count(*), null from coladas.horneros where empresa_id = v_emp;
  -- quién está cada semana y los cambios de un día: «Nave 1|Mañana» (horno) y «Nave 1|Mañana|cuchara». Lo cambiado en la nueva se respeta.
  delete from coladas.horneros_semana where empresa_id = v_emp and origen = 'vieja';
  insert into coladas.horneros_semana (empresa_id, lunes, centro_id, turno_id, puesto, personas, origen, creado_por)
  select v_emp, s.k::date, nv.id, tu.id, case when split_part(c.k, '|', 3) = 'cuchara' then 'cuchara' else 'carga' end,
         array(select r.persona from jsonb_array_elements_text(c.v) with ordinality i(v, o) join r_hn r on r.vieja = i.v order by i.o), 'vieja', null
    from jsonb_each(coalesce(cfg->'horn'->'sem', '{}')) s(k, v) cross join lateral jsonb_each(s.v) c(k, v)
    join r_nave nv on nv.vieja = lower(replace(split_part(c.k, '|', 1), ' ', '')) join r_turno tu on tu.vieja = lower(split_part(c.k, '|', 2))
   where s.k ~ '^\d{4}-\d\d-\d\d$' and extract(isodow from s.k::date) = 1 and jsonb_typeof(c.v) = 'array'
  on conflict (empresa_id, lunes, centro_id, turno_id, puesto) do nothing;
  insert into r_resumen select 14, 'Semanas de horneros', count(distinct lunes), null from coladas.horneros_semana where empresa_id = v_emp;
  delete from coladas.horneros_dia where empresa_id = v_emp and origen = 'vieja';
  insert into coladas.horneros_dia (empresa_id, fecha, centro_id, turno_id, puesto, personas, origen, creado_por)
  select v_emp, split_part(c.k, '|', 1)::date, nv.id, tu.id, case when split_part(c.k, '|', 4) = 'cuchara' then 'cuchara' else 'carga' end,
         array(select r.persona from jsonb_array_elements_text(c.v) with ordinality i(v, o) join r_hn r on r.vieja = i.v order by i.o), 'vieja', null
    from jsonb_each(coalesce(cfg->'horn'->'dia', '{}')) c(k, v)
    join r_nave nv on nv.vieja = lower(replace(split_part(c.k, '|', 2), ' ', '')) join r_turno tu on tu.vieja = lower(split_part(c.k, '|', 3))
   where split_part(c.k, '|', 1) ~ '^\d{4}-\d\d-\d\d$' and jsonb_typeof(c.v) = 'array'
  on conflict (empresa_id, fecha, centro_id, turno_id, puesto) do nothing;
  insert into r_resumen select 15, 'Cambios de un día de horneros', count(*), null from coladas.horneros_dia where empresa_id = v_emp;
  -- la rotación de la vieja (escrita en el programa): mañana → noche → tarde → mañana. Si ya está, no se toca.
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'rotacion', jsonb_object_agg(a.id, b.id)
    from (values ('mañana', 'noche'), ('noche', 'tarde'), ('tarde', 'mañana')) x(de, a_) join r_turno a on a.vieja = x.de join r_turno b on b.vieja = x.a_
  having count(*) > 0
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  -- a quién se manda el parte
  if jsonb_typeof(cfg->'envioParte') = 'object' then
    insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
    values (v_emp, null, 'coladas', 'envio_parte', jsonb_build_object('tel', regexp_replace(coalesce(cfg->'envioParte'->>'tel', ''), '\D', '', 'g'), 'email', coalesce(cfg->'envioParte'->>'email', '')))
    on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  end if;

  -- ---------- recuentos físicos (trozo 3): cfg.recuentos {f, nave, donde, n, de, dif} ----------
  insert into coladas.recuentos_fisicos (empresa_id, fecha, centro_id, externo, contadas, de, ajustes, origen, creado_por)
  select v_emp, (x->>'f')::date, nv.id, x->>'donde' = 'externo', coalesce((x->>'n')::int, 0), coalesce((x->>'de')::int, 0), coalesce((x->>'dif')::int, 0),
         'recfis-viejo:' || o, null
    from jsonb_array_elements(coalesce(cfg->'recuentos', '[]')) with ordinality r(x, o)
    join r_nave nv on nv.vieja = lower(replace(x->>'nave', ' ', ''))
   where coalesce(x->>'f', '') ~ '^\d{4}-\d\d-\d\d$'
  on conflict (origen) do nothing;
  insert into r_resumen select 16, 'Recuentos físicos', count(*), null from coladas.recuentos_fisicos where empresa_id = v_emp;

  -- ---------- cierre de mes (trozo 4): las cifras de la fábrica (cfg.fab, «Nave 1|L-2630» → nave|aleación) y los cierres mandados ----------
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'fab', coalesce(jsonb_object_agg(m.k, m.v), '{}')
    from (select mm.k, coalesce((select jsonb_object_agg(nv.id || '|' || al.id, (select coalesce(jsonb_object_agg(c.k, c.v), '{}') from jsonb_each(l.v) c(k, v)
                                    where c.k in ('ini', 'ent', 'con', 'fin') and jsonb_typeof(c.v) = 'number'))
                                   from jsonb_each(mm.v) l(k, v)
                                   join r_nave nv on nv.vieja = lower(replace(split_part(l.k, '|', 1), ' ', '')) join r_al al on al.vieja = split_part(l.k, '|', 2)
                                  where jsonb_typeof(l.v) = 'object'), '{}') v
            from jsonb_each(coalesce(cfg->'fab', '{}')) mm(k, v) where mm.k ~ '^\d{4}-\d\d$' and jsonb_typeof(mm.v) = 'object') m
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'cierres', coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(coalesce(cfg->'cierres', '{}')) e(k, v)
   where k ~ '^\d{4}-\d\d$' and jsonb_typeof(v) = 'object'
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;

  -- ---------- aprobaciones (trozo 4b): cfg.aprob {desde, ajuste_kg} y el visto bueno de cada ajuste (apuntes.extra.apr {est, por, uid, ts}) ----------
  if jsonb_typeof(cfg->'aprob') = 'object' then
    insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
    values (v_emp, null, 'coladas', 'aprobaciones', jsonb_strip_nulls(jsonb_build_object('desde', cfg->'aprob'->'desde', 'ajuste_kg', cfg->'aprob'->'ajuste_kg')))
    on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  end if;
  insert into coladas.aprobaciones (empresa_id, apunte_id, estado, motivo, origen, creado, creado_por)
  select v_emp, a.id, a.extra->'apr'->>'est', left(a.extra->'apr'->>'mot', 300), 'apr-viejo:' || a.origen || '|' || coalesce(a.extra->'apr'->>'por', ''),
         coalesce(to_timestamp((a.extra->'apr'->>'ts')::numeric / 1000), now()),
         (select u.id from nucleo.usuarios u where u.id::text = a.extra->'apr'->>'uid')
    from coladas.apuntes a
   where a.empresa_id = v_emp and a.origen like 'apunte-viejo:%' and jsonb_typeof(a.extra->'apr') = 'object' and a.extra->'apr'->>'est' in ('ok', 'no', 'corr')
  on conflict (origen) do nothing;
  insert into r_resumen select 17, 'Vistos buenos de ajustes', count(*), null from coladas.aprobaciones where empresa_id = v_emp;

  -- ---------- precios y pedidos (trozo 5): cfg.precios[mes] = {prov: {PROV: €/t AlSi9}, provAz: {PROV: €/t AlSi12}, azul: €/t AlSi12 general};
  -- cfg.pedidos[mes][PROV] = nº; los proveedores de aluminio (cfg.proveedores) ----------
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'proveedores', coalesce(jsonb_agg(distinct pr.id), '[]')
    from jsonb_array_elements_text(coalesce(cfg->'proveedores', '[]')) x join r_prov pr on pr.vieja = lower(trim(x))
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  delete from coladas.precios where empresa_id = v_emp and origen like 'precio-viejo:%';
  insert into coladas.precios (empresa_id, mes, proveedor_id, aleacion_id, eur_t, origen, creado_por)
  select v_emp, mm.k, pr.id, al.id, (pv.v #>> '{}')::numeric, 'precio-viejo:' || mm.k || ':' || q.campo || ':' || pv.k, null
    from jsonb_each(coalesce(cfg->'precios', '{}')) mm(k, v)
    cross join lateral (values ('prov', 'L-2630'), ('provAz', 'L-2521-B')) q(campo, ale)
    cross join lateral jsonb_each(coalesce(mm.v->q.campo, '{}')) pv(k, v)
    join r_prov pr on pr.vieja = lower(trim(pv.k)) join r_al al on al.vieja = q.ale
   where mm.k ~ '^\d{4}-\d\d$' and jsonb_typeof(pv.v) = 'number' and (pv.v #>> '{}')::numeric > 0
  on conflict do nothing;
  insert into coladas.precios (empresa_id, mes, proveedor_id, aleacion_id, eur_t, origen, creado_por)
  select v_emp, mm.k, null, al.id, (mm.v->>'azul')::numeric, 'precio-viejo:' || mm.k || ':azul', null
    from jsonb_each(coalesce(cfg->'precios', '{}')) mm(k, v) join r_al al on al.vieja = 'L-2521-B'
   where mm.k ~ '^\d{4}-\d\d$' and jsonb_typeof(mm.v->'azul') = 'number' and (mm.v->>'azul')::numeric > 0
  on conflict do nothing;
  insert into r_resumen select 18, 'Precios del aluminio', count(*), null from coladas.precios where empresa_id = v_emp;
  delete from coladas.pedidos where empresa_id = v_emp and origen like 'pedido-viejo:%';
  insert into coladas.pedidos (empresa_id, mes, proveedor_id, numero, origen, creado_por)
  select v_emp, mm.k, pr.id, left(trim(pd.v #>> '{}'), 60), 'pedido-viejo:' || mm.k || ':' || pd.k, null
    from jsonb_each(coalesce(cfg->'pedidos', '{}')) mm(k, v) cross join lateral jsonb_each(mm.v) pd(k, v) join r_prov pr on pr.vieja = lower(trim(pd.k))
   where mm.k ~ '^\d{4}-\d\d$' and jsonb_typeof(mm.v) = 'object' and coalesce(trim(pd.v #>> '{}'), '') <> ''
  on conflict do nothing;
  insert into r_resumen select 19, 'Nº de pedido', count(*), null from coladas.pedidos where empresa_id = v_emp;

  -- ---------- plan del mes (trozo 5b): cfg.plan[mes] = {camiones: [{p, m, n}], consumo: {"Nave 1|L-2630": f/día}, entradas: [{f, k, fa, o, p, extra,
  -- auto, rec: {f, k, l, parte}}]}; la nave de cada proveedor (cfg.provNave y, escrito en la vieja, GRUPAL ART solo en Nave 2); los colores
  -- de los proveedores y las reglas de descarga (en la vieja, escritos en el programa) ----------
  delete from coladas.plan_camiones where empresa_id = v_emp and origen like 'plan-viejo:%';
  insert into coladas.plan_camiones (empresa_id, mes, proveedor_id, aleacion_id, camiones, orden, origen, creado_por)
  select v_emp, mm.k, pr.id, al.id, coalesce((c->>'n')::int, 0), o::int, 'plan-viejo:' || mm.k || ':cam:' || o, null
    from jsonb_each(coalesce(cfg->'plan', '{}')) mm(k, v) cross join lateral jsonb_array_elements(coalesce(mm.v->'camiones', '[]')) with ordinality x(c, o)
    join r_prov pr on pr.vieja = lower(trim(c->>'p')) join r_al al on al.vieja = c->>'m'
   where mm.k ~ '^\d{4}-\d\d$';
  delete from coladas.plan_entradas where empresa_id = v_emp and origen like 'plan-viejo:%';
  insert into coladas.plan_entradas (empresa_id, fecha, centro_id, aleacion_id, fardos, tipo, proveedor_id, extra, auto,
                                     rec_fecha, rec_colada, rec_centro, rec_aleacion, rec_parte, origen, creado_por)
  select v_emp, (e->>'f')::date, nv.id, al.id, greatest(1, round((e->>'fa')::numeric)::int), case when e->>'o' = 'B' then 'B' else 'C' end,
         (select id from r_prov where vieja = lower(trim(e->>'p'))), coalesce((e->>'extra')::boolean, false), coalesce((e->>'auto')::boolean, false),
         case when e ? 'rec' then coalesce(nullif(e->'rec'->>'f', '')::date, (e->>'f')::date) end,
         (select id from r_col where vieja = e->'rec'->>'l'),
         (select id from r_nave where vieja = lower(replace(split_part(e->'rec'->>'k', '|', 1), ' ', ''))), (select id from r_al where vieja = split_part(e->'rec'->>'k', '|', 2)),
         coalesce((e->'rec'->>'parte')::boolean, false), 'plan-viejo:' || mm.k || ':ent:' || o, null
    from jsonb_each(coalesce(cfg->'plan', '{}')) mm(k, v) cross join lateral jsonb_array_elements(coalesce(mm.v->'entradas', '[]')) with ordinality x(e, o)
    left join r_nave nv on nv.vieja = lower(replace(split_part(e->>'k', '|', 1), ' ', '')) and coalesce(e->>'k', '') <> ''
    left join r_al al on al.vieja = split_part(e->>'k', '|', 2) and coalesce(e->>'k', '') <> ''
   where mm.k ~ '^\d{4}-\d\d$' and coalesce(e->>'f', '') ~ '^\d{4}-\d\d-\d\d$' and (e->>'fa')::numeric > 0
     and (e->>'o' is distinct from 'B' or nv.id is not null) and ((nv.id is null) = (al.id is null));
  insert into r_resumen select 20, 'Plan: camiones contratados y colocados', (select count(*) from coladas.plan_entradas where empresa_id = v_emp),
         (select count(*) from coladas.plan_camiones where empresa_id = v_emp) || ' líneas de contratados'
    from (select 1) z;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'plan_consumo', coalesce(jsonb_object_agg(m.k, m.v), '{}')
    from (select mm.k, coalesce((select jsonb_object_agg(nv.id || '|' || al.id, l.v) from jsonb_each(coalesce(mm.v->'consumo', '{}')) l(k, v)
                                   join r_nave nv on nv.vieja = lower(replace(split_part(l.k, '|', 1), ' ', '')) join r_al al on al.vieja = split_part(l.k, '|', 2)
                                  where jsonb_typeof(l.v) = 'number'), '{}') v
            from jsonb_each(coalesce(cfg->'plan', '{}')) mm(k, v) where mm.k ~ '^\d{4}-\d\d$') m
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'nave_proveedor', coalesce(jsonb_object_agg(pr.id, nv.id), '{}')
    from jsonb_each_text('{"GRUPAL ART": "Nave 2"}'::jsonb || coalesce(cfg->'provNave', '{}')) e(k, v)
    join r_prov pr on pr.vieja = lower(trim(e.k)) join r_nave nv on nv.vieja = lower(replace(e.v, ' ', ''))
  on conflict (empresa_id, centro_id, modulo, clave) do update set valor = excluded.valor;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'color_proveedor', coalesce(jsonb_object_agg(p.id, c.col), '{}')
    from nucleo.proveedores p join (values ('befesa', '#1F5FBF'), ('grupal', '#C62828'), ('idalsa', '#2E7D32'), ('estrella', '#111111')) c(pal, col) on lower(p.nombre) like '%' || c.pal || '%'
   where p.empresa_id = v_emp
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'descargas', jsonb_build_object('max', coalesce(jsonb_object_agg(al.id, x.n), '{}'), 'sin', '[5]'::jsonb)
    from (values ('L-2630', 2), ('L-2521-B', 1)) x(ale, n) join r_al al on al.vieja = x.ale
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;

  -- ---------- incidencias del material (trozo 6): colección «incid» (un documento por año, lista items); los tipos, escritos en la vieja ----------
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  values (v_emp, null, 'coladas', 'tipos_incidencia', '["Fardos sucios o con barro", "Mojados o con humedad", "Aleación o colada equivocada", "Faltan fardos", "El peso no cuadra",
          "Etiqueta mal o sin etiqueta", "Fardos rotos o mal flejados", "Llegó tarde o fuera de horario", "Otro"]')
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into coladas.incidencias (empresa_id, fecha, colada_id, colada, centro_id, aleacion_id, proveedor_id, tipo, estado, fardos, kg, nota, foto, por,
                                   f_reclamada, f_cerrada, origen, creado, creado_por)
  select v_emp, (x->>'f')::date, (select id from r_col where vieja = x->>'lote'), x->>'colada',
         (select id from r_nave where vieja = lower(replace(x->>'nave', ' ', ''))), (select id from r_al where vieja = x->>'mat'),
         (select id from r_prov where vieja = lower(trim(x->>'prov'))), left(coalesce(nullif(x->>'tipo', ''), 'Otro'), 120),
         case when x->>'estado' in ('abierta', 'reclamada', 'cerrada') then x->>'estado' else 'abierta' end,
         nullif(x->>'fa', '')::numeric, nullif(x->>'kg', '')::numeric, left(x->>'nota', 500), x->>'ft', x->>'por',
         nullif(x->>'f_reclamada', '')::date, nullif(x->>'f_cerrada', '')::date, 'incid-viejo:' || (x->>'i'),
         coalesce(to_timestamp((x->>'ts')::numeric / 1000), now()), null
    from public.docs d, jsonb_array_elements(d.data->'items') x
   where d.col = 'incid' and coalesce(x->>'f', '') ~ '^\d{4}-\d\d-\d\d$' and coalesce(x->>'i', '') <> ''
  on conflict (origen) do update set estado = excluded.estado, f_reclamada = excluded.f_reclamada, f_cerrada = excluded.f_cerrada, nota = excluded.nota;
  insert into r_resumen select 21, 'Incidencias del material', count(*), null from coladas.incidencias where empresa_id = v_emp;

  -- ---------- reglas automáticas e informes especiales (tanda 6b): cfg.reglas y cfg.informes; en las reglas, la nave y la aleación pasan a sus ids ----------
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'reglas', coalesce(jsonb_agg(x || jsonb_build_object('f', jsonb_strip_nulls(jsonb_build_object(
           'nave', (select id::text from r_nave where vieja = lower(replace(x->'f'->>'nave', ' ', ''))),
           'mat', (select id::text from r_al where vieja = x->'f'->>'mat')))) || jsonb_build_object('niv', coalesce(x->>'niv', 'warn'), 'op', coalesce(x->>'op', '>'))), '[]')
    from jsonb_array_elements(case when jsonb_typeof(cfg->'reglas') = 'array' then cfg->'reglas' else '[]' end) x
   where coalesce(x->>'id', '') <> '' and jsonb_typeof(x->'n') = 'number'
  having count(*) > 0
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into nucleo.ajustes (empresa_id, centro_id, modulo, clave, valor)
  select v_emp, null, 'coladas', 'informes', jsonb_agg(x || jsonb_build_object('opts', coalesce(x->'opts', '{}'), 'per', coalesce(x->>'per', '')))
    from jsonb_array_elements(case when jsonb_typeof(cfg->'informes') = 'array' then cfg->'informes' else '[]' end) x
   where coalesce(x->>'id', '') <> '' and coalesce(x->>'nom', '') <> '' and jsonb_typeof(x->'bloques') = 'array'
  having count(*) > 0
  on conflict (empresa_id, centro_id, modulo, clave) do nothing;
  insert into r_resumen select 22, 'Reglas e informes especiales', coalesce(sum(jsonb_array_length(valor)), 0), null from nucleo.ajustes where empresa_id = v_emp and modulo = 'coladas' and clave in ('reglas', 'informes');

  -- ---------- el buscador (tanda 6c): las palabras enseñadas y las preguntas hechas (tablas sinonimos y consultas_log de la vieja, app «coladas») ----------
  if to_regclass('public.sinonimos') is not null then
    insert into coladas.sinonimos (empresa_id, palabra, significa, creado, creado_por)
    select distinct on (lower(trim(palabra))) v_emp, left(lower(trim(palabra)), 80), left(trim(significa), 200), coalesce(creado, now()),
           (select u.id from auth.users u where u.id = s.por)
      from public.sinonimos s where s.app = 'coladas' and coalesce(trim(palabra), '') <> '' and coalesce(trim(significa), '') <> ''
     order by lower(trim(palabra)), creado desc
    on conflict (empresa_id, palabra) do update set significa = excluded.significa;
  end if;
  if to_regclass('public.consultas_log') is not null then
    insert into coladas.preguntas (empresa_id, q, modo, entendida, ignoradas, util, origen, creado, creado_por)
    select v_emp, left(c.q, 300), left(c.modo, 80), coalesce(c.entendida, true), coalesce(c.ignoradas, '{}'), case when c.util in (-1, 1) then c.util end,
           'pregunta-vieja:' || c.id, coalesce(c.creado, now()), (select u.id from auth.users u where u.id = c.usuario)
      from public.consultas_log c where c.app = 'coladas' and coalesce(trim(c.q), '') <> ''
    on conflict (origen) do update set util = excluded.util;
  end if;
  insert into r_resumen select 23, 'Buscador: palabras enseñadas y preguntas', (select count(*) from coladas.sinonimos where empresa_id = v_emp) + (select count(*) from coladas.preguntas where empresa_id = v_emp), null;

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
