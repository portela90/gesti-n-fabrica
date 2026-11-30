// Coladas, trozo 1: el stock sale igual que en la vieja (se ejecuta el cálculo de la vieja con los mismos datos), los mosaicos,
// el stock de cada línea con sus coladas, la ficha de una colada y de su albarán, editar y borrar un apunte, el candado de un mes
// cerrado, la granalla, los mínimos, el stock de un día, las aleaciones y que nada se salga a 320 px. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';

const U = 'cccccccc-0000-0000-0000-000000000001';
const N1 = 'cccccccc-0000-0000-0000-0000000000c1', N2 = 'cccccccc-0000-0000-0000-0000000000c2';
const A9 = 'cccccccc-0000-0000-0000-0000000000a9', A12 = 'cccccccc-0000-0000-0000-0000000000a2';
const P1 = 'cccccccc-0000-0000-0000-0000000000b1';
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const hoy = antes(0);
const PERM = ['coladas.stock.ver', 'coladas.apunte.apuntar', 'coladas.apunte.corregir', 'coladas.colada.editar', 'coladas.ajuste.editar'];
const sesion = (permisos = PERM) => ({ usuario: { id: USUARIO.id, nombre: 'Jefa Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-c', nombre: 'Fábrica C', modulos: ['coladas'], permisos }] });
const colada = (id: string, nombre: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, nombre, aleacion_id: A9, centro_id: N1, externo: false, proveedor_id: P1,
  albaran: 'ALB-1', entrada: antes(20), fardos_ini: 0, kg_ini: 0, obs: null, sin_albaran: false, extra: {}, origen: null, ...o });
let n = 0;
const apunte = (tipo: string, fecha: string, o: Record<string, unknown> = {}) => ({ id: `ap${++n}`, empresa_id: U, tipo, fecha, turno_id: null, colada_o: null, colada_d: null,
  fardos: null, kg: null, centro_id: null, aleacion_id: null, nota: null, albaran: null, proveedor_id: null, foto: null, kg_bascula: null, historico: false, es_ajuste: false,
  sin_albaran: false, editado: null, orden: n, extra: {}, origen: null, ...o });
const tablas = (o: { cerrado?: string } = {}) => {
  n = 0;
  return {
    centros: [{ id: N1, empresa_id: U, nombre: 'Nave Uno', orden: 1, baja: null }, { id: N2, empresa_id: U, nombre: 'Nave Dos', orden: 2, baja: null }],
    turnos: [{ id: 'Mañana', empresa_id: U, nombre: 'Mañana', orden: 1, inicio: null, fin: null, baja: null }, { id: 'Tarde', empresa_id: U, nombre: 'Tarde', orden: 2, inicio: null, fin: null, baja: null },
      { id: 'Noche', empresa_id: U, nombre: 'Noche', orden: 3, inicio: null, fin: null, baja: null }],
    proveedores: [{ id: P1, empresa_id: U, nombre: 'Aluminios Inventados' }],
    ajustes: [{ empresa_id: U, modulo: 'coladas', clave: 'minimos', valor: { [`${N1}|${A9}`]: 30, [`${N2}|${A12}`]: 2 } }, { empresa_id: U, modulo: 'coladas', clave: 'granalla', valor: { inicial: 1000, min: 500 } }],
    'coladas.aleaciones': [{ id: A9, empresa_id: U, codigo: 'AL-9', nombre: 'AlSiNueve', color: '#a6b0b8', palabras: ['blanca'], orden: 1, baja: null },
      { id: A12, empresa_id: U, codigo: 'AL-12', nombre: 'AlSiDoce', color: '#63a6dc', palabras: ['azul'], orden: 2, baja: null }],
    'coladas.coladas': [colada('L1', 'COL-1', { fardos_ini: 10, kg_ini: 7003 }), colada('L2', 'COL-2', { externo: true, fardos_ini: 5, kg_ini: 3500, entrada: antes(15) }),
      colada('L3', 'COL-3', { aleacion_id: A12, centro_id: N2, fardos_ini: 4, kg_ini: 2800, albaran: 'ALB-3' }), colada('L4', 'COL-4', { entrada: antes(1), albaran: 'ALB-4' })],
    'coladas.apuntes': [
      apunte('C', antes(2), { turno_id: 'Mañana', colada_o: 'L1', fardos: 3 }),
      apunte('C', antes(1), { turno_id: 'Tarde', colada_o: 'L1', fardos: 2 }),
      apunte('E', antes(1), { colada_d: 'L4', fardos: 20, kg: 14100, albaran: 'ALB-4', proveedor_id: P1 }),
      apunte('C', antes(1), { turno_id: 'Noche', colada_o: 'L3', fardos: 1 }),
      apunte('G', antes(1), { turno_id: 'Mañana', kg: -40, centro_id: N1 }),
    ],
    'coladas.meses_cerrados': o.cerrado ? [{ empresa_id: U, mes: o.cerrado }] : [],
    activos: [], 'coladas.maquinas_eventos': [] as Record<string, unknown>[], 'coladas.paros': [] as Record<string, unknown>[],
    'coladas.recuentos': [] as Record<string, unknown>[], 'coladas.horneros': [] as Record<string, unknown>[], 'coladas.horneros_semana': [] as Record<string, unknown>[], 'coladas.horneros_dia': [] as Record<string, unknown>[], 'coladas.recuentos_fisicos': [] as Record<string, unknown>[], 'coladas.precios': [] as Record<string, unknown>[], 'coladas.plan_camiones': [] as Record<string, unknown>[], 'coladas.plan_entradas': [] as Record<string, unknown>[], 'coladas.incidencias': [] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.pedidos': [] as Record<string, unknown>[],
  };
};
type T = ReturnType<typeof tablas>;
const rpc = { guardar_ajuste: () => null, horneros_lista: (_: unknown, t: Record<string, Record<string, unknown>[]>) => t['coladas.horneros'] ?? [] };
const cuerpos = (sim: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta)).map((l) => l.cuerpo as Record<string, unknown>);
async function abrir(page: Page, t: T = tablas(), permisos = PERM, ruta = './#/m/coladas') {
  const sim = await simular(page, { dentro: true, sesion: sesion(permisos), tablas: t, rpc });
  await page.goto(ruta);
  return sim;
}

test('el stock sale igual que con las cuentas de la vieja (kilos por fardo, consumos sin kilos, ajustes, traslados)', async () => {
  const { saldos, kgAp, aMov } = await import('../src/coladas/datos');
  // las funciones de la vieja, tal cual
  const cuerpo = readFileSync('pruebas/datos/coladas-vieja-saldos.js', 'utf8');
  const hacer = new Function('lotes', 'TURNOS', 'MOVS', `const movs=()=>MOVS;${cuerpo};return {saldos,kgAp};`);
  const lotes = [{ id: 'X1', kgInv: 7003, fardosInv: 10 }, { id: 'X2', kgInv: 0, fardosInv: 0 }, { id: 'X3', kgInv: 5000, fardosInv: 7 }];
  const MOVS = [
    { i: 'a', t: 'C', f: '2026-11-01', u: 'Mañana', o: 'X1', fa: 3, ts: 1 }, { i: 'b', t: 'C', f: '2026-11-01', u: 'Noche', o: 'X1', fa: 2, ts: 2 },
    { i: 'c', t: 'C', f: '2026-11-02', u: 'Tarde', o: 'X1', fa: 1, kg: 690, ts: 3 }, { i: 'd', t: 'A', f: '2026-11-03', d: 'X1', fa: 1, kg: 700, ts: 4 },
    { i: 'e', t: 'E', f: '2026-11-02', d: 'X2', fa: 33, kg: 23511, ts: 5 }, { i: 'f', t: 'C', f: '2026-11-04', u: 'Mañana', o: 'X2', fa: 7, ts: 6 },
    { i: 'g', t: 'A', f: '2026-11-05', d: 'X2', fa: 0, kg: -12, ts: 7 }, { i: 'h', t: 'C', f: '2026-11-05', u: 'Tarde', o: 'X2', fa: 26, ts: 8 },
    { i: 'j', t: 'T', f: '2026-11-03', o: 'X3', d: 'X3', fa: 0, kg: 0, ts: 9 }, { i: 'k', t: 'C', f: '2026-11-06', u: 'Mañana', o: 'X3', fa: 4, ts: 10 },
    { i: 'l', t: 'C', f: '2026-11-06', u: 'Noche', o: 'X3', fa: 3, ts: 11 }, { i: 'm', t: 'C', f: '2026-07-07', h: true, fa: 3, kg: 2100, ts: 12 },
  ];
  const V = hacer(lotes, ['Mañana', 'Tarde', 'Noche'], MOVS) as { saldos: () => Record<string, { kg: number; fa: number; ratio: number; kgC: Record<string, number> }>; kgAp: (r: unknown, S: unknown) => number };
  const SV = V.saldos();
  const D = {
    turnos: ['Mañana', 'Tarde', 'Noche'].map((x, i) => ({ id: x, nombre: x, orden: i, inicio: null, fin: null })),
    lotes: lotes.map((l) => ({ ...l, nombre: l.id, nave: 'n', material: 'm', donde: 'nave', entrada: null, albaran: null, proveedor: null, proveedor_id: null, obs: null, sinAlb: false })),
    movs: MOVS.map((m) => aMov({ id: m.i, tipo: m.t, fecha: m.f, turno_id: m.u ?? null, colada_o: m.o ?? null, colada_d: m.d ?? null, fardos: m.fa ?? null, kg: m.kg ?? null,
      centro_id: null, aleacion_id: null, nota: null, albaran: null, proveedor_id: null, foto: null, kg_bascula: null, historico: !!m.h, es_ajuste: false, sin_albaran: false,
      editado: null, orden: m.ts, extra: {} } as never)),
  } as never;
  const SN = saldos(D);
  for (const id of ['X1', 'X2', 'X3']) {
    expect({ id, kg: SN[id].kg, fa: SN[id].fa, ratio: SN[id].ratio, kgC: SN[id].kgC }).toEqual({ id, kg: SV[id].kg, fa: SV[id].fa, ratio: SV[id].ratio, kgC: SV[id].kgC });
  }
  for (const m of MOVS) expect(kgAp((D as { movs: never[] }).movs.find((x: { i: string }) => x.i === m.i)!, SN)).toBe(V.kgAp(m, SV));
});

test('panel: un mosaico por nave y aleación con sus días de material, granalla, stock de un día y mínimos', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page);
  const t = page.getByRole('button', { name: 'Nave Uno · AlSiNueve' });
  // en nave: COL-1 (10−5=5 f) + COL-4 (20 f) = 25 f; gasto 5 f en 2 días con consumo (COL-3 cuenta en su línea) = 2,5 f/día → 10 días
  await expect(t).toContainText('10 días');
  await expect(t).toContainText('25 f en nave · 5 f externo');
  await expect(t).toContainText('Bajo mínimo');
  await expect(page.getByRole('button', { name: 'Nave Dos · AlSiDoce' })).toContainText('3 f en nave');
  await expect(page.getByRole('button', { name: 'Granalla de cobre' })).toContainText('960 kg');
  await expect(page.getByRole('button', { name: 'Mínimos' })).toContainText('1 por debajo');
  expect(err).toEqual([]);
});

test('stock de una línea: su tarjeta, las coladas (la más antigua primero) y la ficha de la colada con su historial', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await expect(page.getByRole('heading', { name: 'Stock' })).toBeVisible();
  const tabla = page.getByRole('table', { name: 'Coladas con existencias' });
  await expect(tabla.locator('tbody tr')).toHaveText([/Nave Uno · AlSiNueve/, /COL-1.*Nave.*53\.?502$/, /COL-4.*Nave.*2014\.100$/, /COL-2.*Externo.*53\.?500$/, /Total Nave Uno · AlSiNueve.*30/]);
  await tabla.getByRole('button', { name: 'COL-1' }).click();
  const f = page.getByRole('dialog', { name: 'COL-1' });
  await expect(f.locator('.cifras-ficha')).toContainText('Quedan5 f 3502 kg');
  await expect(f.locator('.cifras-ficha')).toContainText('Consumido5 f 3501 kg');
  await expect(f.locator('.cifras-ficha')).toContainText('Kg por fardo700,3');
  const h = f.getByRole('table', { name: 'Historial de la colada' });
  await expect(h.locator('tbody tr')).toHaveText([/Inventario de arranque.*\+10\+7\.?003 ?10$/, /Consumo.*Mañana.*−3−2\.?101 ?7$/, /Consumo.*Tarde.*−2−1\.?400 ?5$/]);
  await f.getByRole('button', { name: 'ALB-1' }).click();
  await expect(page.getByRole('dialog', { name: 'Albarán ALB-1' })).toContainText('Aluminios Inventados');
  await expect(page.getByRole('dialog', { name: 'Albarán ALB-1' })).toContainText('Este albarán no tiene foto.');   // cotejo, 30/11
});

test('ficha de la colada: «Ajustar fardos» desde la ficha (cotejo, 30/11)', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('button', { name: 'Ajustar fardos (recuento)' }).click();
  await expect(page.getByRole('dialog', { name: 'Ajustar colada' })).toBeVisible();
});

test('editar un consumo: cambiar los fardos; y borrarlo', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('row', { name: /Tarde/ }).getByRole('button', { name: 'Editar' }).click();
  const v = page.getByRole('dialog', { name: 'Editar consumo' });
  await expect(v.getByLabel(/^Colada/)).toHaveValue('L1');
  await v.getByLabel('Fardos').fill('4');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpos(sim, 'PATCH', '/rest/v1/apuntes')[0]).toMatchObject({ tipo: 'C', fardos: 4, colada_o: 'L1', turno_id: 'Tarde', editado: hoy });
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('row', { name: /Mañana/ }).getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('dialog', { name: 'Editar consumo' }).getByRole('button', { name: 'Borrar' }).click();
  await expect.poll(() => sim.some((l) => l.metodo === 'DELETE' && l.ruta.includes('/rest/v1/apuntes'))).toBe(true);
});

test('un mes cerrado no se toca: avisa y no guarda', async ({ page }) => {
  const sim = await abrir(page, tablas({ cerrado: antes(1).slice(0, 7) }));
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('row', { name: /Tarde/ }).getByRole('button', { name: 'Editar' }).click();
  const v = page.getByRole('dialog', { name: 'Editar consumo' });
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v.getByRole('alert')).toContainText('está cerrado: no se puede apuntar, cambiar ni borrar nada con fecha de ese mes');
  expect(cuerpos(sim, 'PATCH', '/rest/v1/apuntes')).toHaveLength(0);
});

test('granalla: ajustar por recuento apunta la diferencia', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Granalla de cobre' }).click();
  await page.getByRole('button', { name: 'Ajustar por recuento' }).click();
  const v = page.getByRole('dialog', { name: 'Ajustar granalla de cobre' });
  await expect(v).toContainText('La app tiene 960 kg de granalla de cobre.');
  await v.getByLabel('¿Cuántos kg hay de verdad?').fill('900');
  await v.getByRole('button', { name: 'Siguiente' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/apuntes')[0]).toMatchObject({ tipo: 'G', es_ajuste: true, kg: -60, fecha: hoy, nota: 'Ajuste por recuento: 900 kg (la app tenía 960)' });
});

test('mínimos: se cambian sin programar', async ({ page }) => {
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Mínimos' }).click();
  const i = page.getByLabel('Mínimo de Nave Dos · AlSiNueve');
  await i.fill('12'); await i.blur();
  await expect.poll(() => cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'minimos', p_valor: { [`${N1}|${A9}`]: 30, [`${N2}|${A9}`]: 12 } });
});

test('stock de un día: lo que había ayer, lo consumido y lo que entró', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Stock de un día' }).click();
  await page.getByRole('button', { name: 'Ayer', exact: true }).click();
  const s = page.getByRole('region', { name: 'Nave Uno · AlSiNueve' });
  await expect(s.locator('.cifras-ficha')).toContainText('Consumido ese día−2 f');
  await expect(s.locator('.cifras-ficha')).toContainText('tarde 2');
  await expect(s.locator('.cifras-ficha')).toContainText('Entró ese día+20 f');
  await page.getByRole('button', { name: 'Día anterior' }).click();
  await expect(s.locator('.cifras-ficha')).toContainText('Consumido ese día−3 f');
});

test('ajustes: las aleaciones con su nombre, color y palabras', async ({ page }) => {
  const sim = await abrir(page, tablas(), PERM, './#/m/coladas/ajustes');
  const fila = page.locator('.col-aleacion').filter({ has: page.locator('input[value="AL-9"]') });
  await fila.getByLabel('Palabras (separadas por comas)').fill('blanca, blancas, AlSi9');
  await fila.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpos(sim, 'PATCH', '/rest/v1/aleaciones')[0]).toMatchObject({ nombre: 'AlSiNueve', palabras: ['blanca', 'blancas', 'alsi9'] });
});

test('sin permiso de apuntar ni corregir: se ve, pero no se cambia', async ({ page }) => {
  await abrir(page, tablas(), ['coladas.stock.ver']);
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  await expect(page.getByRole('dialog', { name: 'COL-1' }).getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('button', { name: 'Ajustar por recuento' })).toHaveCount(0);
});

test('a 320 px no se sale nada: panel, stock, ficha y stock de un día', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page);
  await expect(page.getByRole('button', { name: 'Nave Uno · AlSiNueve' })).toBeVisible();
  expect(await desbordes(page), 'panel').toEqual([]);
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  expect(await desbordes(page), 'stock').toEqual([]);
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  expect(await desbordes(page), 'ficha').toEqual([]);
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('button', { name: '← Panel' }).click();
  await page.getByRole('button', { name: 'Stock de un día' }).click();
  expect(await desbordes(page), 'día').toEqual([]);
});
