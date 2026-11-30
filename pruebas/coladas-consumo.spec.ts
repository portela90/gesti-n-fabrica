// Coladas, trozo 2a: consumo por relevo (reparto por FIFO y «fuera de FIFO»), por kilos, apunte suelto, falta por apuntar
// («No hubo consumo»), máquinas (paradas, granalla, aleación, cargador), previsión y consumo del mes. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'dddddddd-0000-0000-0000-000000000001';
const N1 = 'dddddddd-0000-0000-0000-0000000000c1', N2 = 'dddddddd-0000-0000-0000-0000000000c2';
const A9 = 'dddddddd-0000-0000-0000-0000000000a9', A12 = 'dddddddd-0000-0000-0000-0000000000a2';
const F1 = 'dddddddd-0000-0000-0000-0000000000e1', F2 = 'dddddddd-0000-0000-0000-0000000000e2', F51 = 'dddddddd-0000-0000-0000-0000000000e3';
// miércoles 18/11/2026 a las 10:00
const AHORA = new Date('2026-11-18T10:00:00');
const PERM = ['coladas.stock.ver', 'coladas.apunte.apuntar', 'coladas.apunte.corregir', 'coladas.colada.editar', 'coladas.ajuste.editar'];
const sesion = { usuario: { id: USUARIO.id, nombre: 'Jefa Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-d', nombre: 'Fábrica D', modulos: ['coladas'], permisos: PERM }] };
const colada = (id: string, nombre: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, nombre, aleacion_id: A9, centro_id: N1, externo: false, proveedor_id: null,
  albaran: null, entrada: '2026-11-01', fardos_ini: 0, kg_ini: 0, obs: null, sin_albaran: false, extra: {}, origen: null, ...o });
let n = 0;
const apunte = (tipo: string, fecha: string, o: Record<string, unknown> = {}) => ({ id: `ap${++n}`, empresa_id: U, tipo, fecha, turno_id: null, colada_o: null, colada_d: null,
  fardos: null, kg: null, centro_id: null, aleacion_id: null, nota: null, albaran: null, proveedor_id: null, foto: null, kg_bascula: null, historico: false, es_ajuste: false,
  sin_albaran: false, editado: null, orden: n, extra: {}, origen: null, ...o });
const tablas = () => {
  n = 0;
  return {
    centros: [{ id: N1, empresa_id: U, nombre: 'Nave Uno', orden: 1, baja: null }, { id: N2, empresa_id: U, nombre: 'Nave Dos', orden: 2, baja: null }],
    turnos: [{ id: 'M', empresa_id: U, nombre: 'Mañana', orden: 1, inicio: '06:00:00', fin: '14:00:00', baja: null }, { id: 'T', empresa_id: U, nombre: 'Tarde', orden: 2, inicio: '14:00:00', fin: '22:00:00', baja: null },
      { id: 'N', empresa_id: U, nombre: 'Noche', orden: 3, inicio: '22:00:00', fin: '06:00:00', baja: null }],
    proveedores: [],
    activos: [{ id: F1, empresa_id: U, codigo: 'F1', centro_id: N1, baja: null }, { id: F2, empresa_id: U, codigo: 'F2', centro_id: N1, baja: null }, { id: F51, empresa_id: U, codigo: 'F51', centro_id: N2, baja: null }],
    ajustes: [{ empresa_id: U, modulo: 'coladas', clave: 'granalla', valor: { inicial: 1000, min: 500 } }],
    'coladas.aleaciones': [{ id: A9, empresa_id: U, codigo: 'AL-9', nombre: 'AlSiNueve', color: '#a6b0b8', palabras: [], orden: 1, baja: null },
      { id: A12, empresa_id: U, codigo: 'AL-12', nombre: 'AlSiDoce', color: '#63a6dc', palabras: [], orden: 2, baja: null }],
    'coladas.coladas': [colada('L1', 'COL-1', { fardos_ini: 10, kg_ini: 7000, entrada: '2026-11-01' }), colada('L4', 'COL-4', { entrada: '2026-11-17' }),
      colada('L3', 'COL-3', { aleacion_id: A12, centro_id: N2, fardos_ini: 4, kg_ini: 2800 })],
    'coladas.apuntes': [
      apunte('C', '2026-11-16', { turno_id: 'M', colada_o: 'L1', fardos: 3 }),
      apunte('C', '2026-11-17', { turno_id: 'T', colada_o: 'L1', fardos: 2 }),
      apunte('E', '2026-11-17', { colada_d: 'L4', fardos: 20, kg: 14100 }),
      apunte('C', '2026-11-17', { turno_id: 'N', colada_o: 'L3', fardos: 1 }),
      apunte('G', '2026-11-17', { turno_id: 'M', kg: -40, centro_id: N1 }),
    ],
    'coladas.meses_cerrados': [], 'coladas.maquinas_eventos': [] as Record<string, unknown>[], 'coladas.paros': [] as Record<string, unknown>[],
    'coladas.recuentos': [] as Record<string, unknown>[], 'coladas.horneros': [] as Record<string, unknown>[], 'coladas.horneros_semana': [] as Record<string, unknown>[], 'coladas.horneros_dia': [] as Record<string, unknown>[], 'coladas.recuentos_fisicos': [] as Record<string, unknown>[], 'coladas.precios': [] as Record<string, unknown>[], 'coladas.plan_camiones': [] as Record<string, unknown>[], 'coladas.plan_entradas': [] as Record<string, unknown>[], 'coladas.incidencias': [] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.pedidos': [] as Record<string, unknown>[],
  };
};
const cuerpos = (sim: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta)).map((l) => l.cuerpo);
let nh = 0;
const RPC = {
  guardar_ajuste: () => null,
  horneros_lista: (_: unknown, t: Record<string, Record<string, unknown>[]>) => t['coladas.horneros'] ?? [],
  fichas_sin_hornero: () => [{ persona_id: 'P9', nombre: 'Ficha Libre' }],
  nuevo_hornero: (c: Record<string, unknown>, t: Record<string, Record<string, unknown>[]>) => {
    const id = (c.p_persona as string) || `PN${++nh}`; t['coladas.horneros'].push({ persona_id: id, nombre: (c.p_nombre as string) || 'Ficha Libre', baja: null }); return id; },
  renombrar_hornero: (c: Record<string, unknown>, t: Record<string, Record<string, unknown>[]>) => { const h = t['coladas.horneros'].find((x) => x.persona_id === c.p_persona); if (h) h.nombre = c.p_nombre; return null; },
};
async function abrir(page: Page, ruta = './#/m/coladas/consumo', t = tablas()) {
  page.on('dialog', (d) => d.accept());
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: t, rpc: RPC });
  await page.goto(ruta);
  return sim;
}

test('cuentas: relevos de cada día, máquinas en marcha y falta por apuntar', async () => {
  const { relevosDia, estadoMaq, cuentaMaq, huecos } = await import('../src/coladas/dia');
  const D = { relevosSemana: [0, 3, 3, 3, 3, 2, 0], calendario: { '2026-11-20': 0 }, turnos: [{ id: 'M' }, { id: 'T' }, { id: 'N' }], aleaciones: [{ id: 'a', baja: null }, { id: 'b', baja: null }],
    maquinas: [{ id: 'm1', codigo: 'F1', nave: 'n1' }, { id: 'm2', codigo: 'F2', nave: 'n1' }],
    maqEv: [{ i: '1', f: '2026-11-16', u: 'T', m: 'm2', on: false, al: 'a', cu: false }, { i: '2', f: '2026-11-17', u: 'M', m: 'm1', on: true, al: 'b', cu: true }],
    naves: [{ id: 'n1' }], lotes: [], movs: [], paros: [] } as never;
  expect(relevosDia(D, '2026-11-19')).toBe(3);   // jueves
  expect(relevosDia(D, '2026-11-20')).toBe(0);   // viernes de fiesta (calendario)
  expect(relevosDia(D, '2026-11-27')).toBe(2);   // viernes normal
  expect(cuentaMaq(D, estadoMaq(D, '2026-11-16', 'M'), 'n1')).toEqual({ on: 2, c: 0, al: { a: 2 } });
  expect(cuentaMaq(D, estadoMaq(D, '2026-11-17', 'T'), 'n1')).toEqual({ on: 1, c: 1, al: { b: 1 } });
  expect(huecos(D)).toEqual([]);
});

test('por relevo: el total se reparte por FIFO y se registra; cambiar la colada marca «fuera de FIFO»', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Por relevo' }).click();
  const s = page.getByRole('region', { name: 'Nave Uno · AlSiNueve' });
  // elegir la más nueva en lugar de la que toca: «fuera de FIFO»
  await s.getByLabel('Total Nave Uno · AlSiNueve').fill('2');
  await s.getByLabel('Colada', { exact: true }).selectOption('L4');
  await expect(s).toContainText('Fuera de FIFO');
  await expect(s).toContainText('Por FIFO tocaba: COL-1.');
  // un total nuevo vuelve a repartir por FIFO: COL-1 tiene 5 y es la más antigua: 5 de COL-1 y 2 de COL-4
  await s.getByLabel('Total Nave Uno · AlSiNueve').fill('7');
  await expect(s.getByLabel('Colada', { exact: true })).toHaveCount(2);
  await expect(s.getByLabel('Colada', { exact: true }).first()).toHaveValue('L1');
  await expect(s.getByLabel('Fardos de esta colada').first()).toHaveValue('5');
  await expect(s.getByLabel('Fardos de esta colada').nth(1)).toHaveValue('2');
  await expect(s).toContainText('se acaba');
  await page.getByLabel('Granalla de cobre Nave Uno (kg)').fill('35');
  await page.getByRole('button', { name: 'Registrar relevo' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/apuntes')[0]).toMatchObject([
    { tipo: 'C', fecha: '2026-11-18', turno_id: 'M', colada_o: 'L1', fardos: 5 }, { tipo: 'C', colada_o: 'L4', fardos: 2 }, { tipo: 'G', kg: -35, centro_id: N1, turno_id: 'M' }]);
  // pasa al relevo siguiente
  await expect(page.getByRole('group', { name: 'Relevo' }).getByRole('button', { name: 'Tarde' })).toHaveAttribute('aria-pressed', 'true');
  expect(err).toEqual([]);
});

test('por kilos: los kilos de cada fardo, los raros y el registro con la lista de pesos', async ({ page }) => {
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Por kilos' }).click();
  const s = page.getByRole('region', { name: 'Nave Uno · AlSiNueve' });
  await s.getByLabel('Kilos de los fardos').fill('700,705,900');
  await expect(s.locator('.col-kil-f')).toHaveCount(3);
  await expect(s.locator('.col-kil-f.raro')).toHaveCount(1);
  await expect(s).toContainText('3 fardos · 2305 kg');
  await expect(page.getByRole('region', { name: 'Resumen del relevo' })).toContainText('1 peso raro');
  await page.getByRole('button', { name: 'Registrar relevo' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/apuntes')[0]).toMatchObject([{ tipo: 'C', colada_o: 'L1', fardos: 3, kg: 2305, extra: { pk: [700, 705, 900] } }]);
});

test('por kilos en un relevo que ya tiene consumo: Cancelar no guarda nada (cotejo, 30/11)', async ({ page }) => {
  const t = tablas();
  t['coladas.apuntes'].push(apunte('C', '2026-11-18', { turno_id: 'M', colada_o: 'L1', fardos: 1 }));
  const vistos: string[] = [];
  page.on('dialog', (d) => { vistos.push(d.message()); void d.dismiss(); });   // las dos preguntas, «no»
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: t, rpc: RPC });
  await page.goto('./#/m/coladas/consumo');
  await page.getByRole('button', { name: 'Por kilos' }).click();
  await page.getByRole('group', { name: 'Relevo' }).getByRole('button', { name: 'Mañana' }).click();
  await page.getByRole('region', { name: 'Nave Uno · AlSiNueve' }).getByLabel('Kilos de los fardos').fill('700');
  await page.getByRole('button', { name: 'Registrar relevo' }).click();
  await expect.poll(() => vistos.length).toBe(2);
  expect(vistos[0]).toContain('SUSTITUYE'); expect(vistos[1]).toContain('SUMO');
  expect(cuerpos(sim, 'POST', '/rest/v1/apuntes')).toEqual([]);
});

test('apunte suelto: avisa si hay una colada más antigua', async ({ page }) => {
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Apunte suelto' }).click();
  await page.getByRole('group', { name: 'Nave' }).getByRole('button', { name: 'Nave Uno' }).click();
  await page.getByLabel('Colada — la de arriba es la más antigua').selectOption('L4');
  await expect(page.getByText('FIFO: hay una colada más antigua en la nave — COL-1')).toBeVisible();
  await page.getByLabel('Fardos consumidos').fill('2');
  await expect(page.getByText('Se apuntan 2 fardos · 1410 kg')).toBeVisible();
  await page.getByRole('button', { name: 'Registrar consumo' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/apuntes')[0]).toMatchObject([{ tipo: 'C', colada_o: 'L4', fardos: 2, kg: null }]);
});

test('falta por apuntar: los relevos sin consumo; «No hubo consumo» o apuntarlo', async ({ page }) => {
  const sim = await abrir(page);
  // lunes 16: Nave Uno tarde y noche, Nave Dos los tres; martes 17: Nave Uno mañana y noche, Nave Dos mañana y tarde, granalla Nave Uno tarde y noche
  await expect(page.getByRole('button', { name: 'Falta por apuntar' })).toContainText('11 relevos');
  await page.getByRole('button', { name: 'Falta por apuntar' }).click();
  await page.locator('.col-hueco', { hasText: 'lun 16/11' }).getByRole('button', { name: 'Nave Dos · noche' }).click();
  await page.getByRole('button', { name: 'No hubo consumo' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/paros')[0]).toMatchObject({ fecha: '2026-11-16', centro_id: N2, turno_id: 'N', granalla: false });
  await page.locator('.col-hueco', { hasText: 'mar 17/11' }).getByRole('button', { name: 'Nave Uno · mañana' }).click();
  await page.getByRole('button', { name: 'Apuntar ahora' }).click();
  await expect(page.getByRole('heading', { name: 'Por relevo' })).toBeVisible();
  await expect(page.getByLabel('Fecha')).toHaveValue('2026-11-17');
  await expect(page.getByRole('group', { name: 'Relevo' }).getByRole('button', { name: 'Mañana' })).toHaveAttribute('aria-pressed', 'true');
});

test('máquinas: parar una, ponerle granalla y otra aleación; el cargador roto', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas');
  await expect(page.getByRole('button', { name: 'Máquinas' })).toContainText('3 en marcha');
  await page.getByRole('button', { name: 'Máquinas' }).click();
  await page.getByRole('button', { name: 'F2 en marcha' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/maquinas_eventos')[0]).toMatchObject([{ fecha: '2026-11-18', turno_id: 'M', clase: 'maquina', activo_id: F2, en_marcha: false, aleacion_id: A9 }]);
  await page.getByLabel('Aleación de F1').selectOption({ label: 'AlSiDoce' });
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/maquinas_eventos')[1]).toMatchObject([{ activo_id: F1, en_marcha: true, aleacion_id: A12 }]);
  await page.locator('.col-maq-nave').first().getByRole('button', { name: 'Marcar roto' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/maquinas_eventos')[2]).toMatchObject({ clase: 'cargador', centro_id: N1, en_marcha: false });
});

test('previsión y consumo del mes', async ({ page }) => {
  await abrir(page, './#/m/coladas');
  await page.getByRole('button', { name: 'Previsión de gasto' }).click();
  const p = page.getByRole('table', { name: 'Previsión' });
  await expect(p.locator('tbody tr').first()).toContainText('Nave Uno');
  await expect(page.getByText(/Quedan [\d,]+ días de trabajo este mes/)).toBeVisible();
  await page.goto('./#/m/coladas/consumo');
  await expect(page.getByRole('button', { name: 'Consumo del mes' })).toContainText('kg');
  await page.getByRole('button', { name: 'Consumo del mes' }).click();
  await expect(page.getByRole('table', { name: 'Este mes frente al pasado' })).toContainText('Total');
});

test('a 320 px no se sale nada: consumo, por relevo, por kilos, máquinas y previsión', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page);
  await expect(page.getByRole('button', { name: 'Por relevo' })).toBeVisible();
  expect(await desbordes(page), 'panel').toEqual([]);
  await page.getByRole('button', { name: 'Por relevo' }).click();
  await page.getByLabel('Total Nave Uno · AlSiNueve').fill('7');
  expect(await desbordes(page), 'relevo').toEqual([]);
  await page.getByRole('button', { name: '← Panel' }).click();
  await page.getByRole('button', { name: 'Por kilos' }).click();
  expect(await desbordes(page), 'kilos').toEqual([]);
  await page.goto('./#/m/coladas');
  await page.getByRole('button', { name: 'Máquinas' }).click();
  expect(await desbordes(page), 'máquinas').toEqual([]);
  await page.getByRole('button', { name: '← Panel' }).click();
  await page.getByRole('button', { name: 'Previsión de gasto' }).click();
  expect(await desbordes(page), 'previsión').toEqual([]);
});

// ---------- tanda 2b: recuento diario, horneros y parte del día ----------
test('recuento: los relevos desde el último y lo escrito en cada relevo', async () => {
  const { leerRD } = await import('../src/coladas/Recuento');
  expect(leerRD('3', 700)).toEqual({ fa: 3, k: [] });
  expect(leerRD('700,769,682', 700)).toEqual({ fa: 3, k: [700, 769, 682] });
  expect(leerRD('2100', 700)).toEqual({ fa: 3, kgT: 2100, k: [] });
  expect(leerRD('3 700', 700)).toEqual({ error: 'Mezcla de fardos y kilos: escribe o el número de fardos o los kilos de cada fardo.' });
  expect(leerRD('', 700)).toBeNull();
});

test('recuento diario: cuadra, apunta el consumo de cada relevo y guarda lo contado; luego la otra nave', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Recuento diario' }).click();
  const s = page.getByRole('region', { name: 'Nave Uno · AlSiNueve' });
  // desde el último relevo con consumo (martes tarde) hasta ahora (miércoles mañana)
  await expect(s.getByLabel('Fardos mar 17/11 tarde Nave Uno AlSiNueve')).toBeVisible();
  await expect(s.getByLabel('Fardos mié 18/11 mañana Nave Uno AlSiNueve')).toBeVisible();
  await expect(s.getByLabel('Fardos lun 16/11 mañana Nave Uno AlSiNueve')).toHaveCount(0);
  await s.getByLabel('Fardos mar 17/11 tarde Nave Uno AlSiNueve').fill('2');   // ya estaban apuntados
  await expect(s).toContainText('2 de la hoja − 2 ya apuntados = 0 nuevos');
  await s.getByLabel('Fardos mar 17/11 noche Nave Uno AlSiNueve').fill('3');
  await s.getByLabel('Fardos mié 18/11 mañana Nave Uno AlSiNueve').fill('1');
  await s.getByLabel('Fardos contados de COL-1').fill('1');
  await s.getByRole('button', { name: 'Por FIFO COL-4: 20' }).click();
  await expect(s).toContainText('Cuadra: 4 fardos en las hojas y en el recuento.');
  await page.getByRole('button', { name: 'Guardar recuento de Nave Uno' }).click();
  await expect(page.getByText('Nave Uno guardada: 2 apuntes. Ahora la Nave Dos')).toBeVisible();
  const ap = cuerpos(sim, 'POST', '/apuntes').flat() as Record<string, unknown>[];
  expect(ap.map((a) => [a.tipo, a.fecha, a.turno_id, a.colada_o, a.fardos, a.nota])).toEqual([
    ['C', '2026-11-17', 'N', 'L1', 3, 'Recuento diario'], ['C', '2026-11-18', 'M', 'L1', 1, 'Recuento diario']]);
  const rc = cuerpos(sim, 'POST', '/recuentos') as Record<string, unknown>[];
  expect(rc[0]).toMatchObject({ centro_id: N1, fecha: '2026-11-18', turno_id: 'M', contado: { L1: 1, L4: 20 } });
  // antes de la otra nave, el cobre de la Nave Uno (cotejo, 30/11; como la vieja): no se sigue hasta apuntarlo o marcarlo
  const cu = page.getByRole('region', { name: 'Cobre · Nave Uno' });
  await expect(cu).toContainText('2 sin apuntar');
  await expect(cu.getByRole('button', { name: 'Seguir con la Nave Dos' })).toBeDisabled();
  await cu.getByRole('button', { name: 'Ninguno tuvo cobre' }).click();
  await expect(cu).toContainText('Todo apuntado');
  await cu.getByRole('button', { name: 'Seguir con la Nave Dos' }).click();
  // ahora la Nave Dos
  await expect(page.getByRole('region', { name: 'Nave Dos · AlSiDoce' })).toBeVisible();
  expect(err).toEqual([]);
});

test('recuento diario: si no cuadra, se deja en lo contado con un ajuste y su motivo', async ({ page }) => {
  const sim = await abrir(page);
  await page.getByRole('button', { name: 'Recuento diario' }).click();
  const s = page.getByRole('region', { name: 'Nave Uno · AlSiNueve' });
  await s.getByLabel('Fardos mar 17/11 noche Nave Uno AlSiNueve').fill('3');
  await s.getByLabel('Fardos contados de COL-1').fill('1');
  await s.getByLabel('Fardos contados de COL-4').fill('20');
  await expect(s).toContainText('Las hojas dicen 3 fardos y el recuento dice que se han gastado 4: en las hojas falta 1 fardo');
  await expect(s.getByLabel('Motivo del ajuste')).toHaveValue('con');
  await s.getByLabel('Motivo del ajuste').selectOption('nose');
  await page.getByRole('button', { name: 'Guardar recuento de Nave Uno' }).click();
  await expect(page.getByText(/Nave Uno guardada: 2 apuntes/)).toBeVisible();
  const ap = cuerpos(sim, 'POST', '/apuntes').flat() as Record<string, unknown>[];
  const aj = ap.find((a) => a.tipo === 'A')!;
  expect(aj).toMatchObject({ colada_o: 'L1', fardos: 1, kg: 700, nota: 'Recuento diario: faltan 1 f frente a las hojas', extra: { mot: 'nose', rel: ['2026-11-17|T', '2026-11-17|N', '2026-11-18|M'] } });
});

test('recuento diario: la diferencia como fardo pendiente de etiqueta, y cerrarlo luego', async ({ page }) => {
  const t = tablas();
  t['coladas.apuntes'].push(apunte('C', '2026-11-17', { turno_id: 'N', colada_o: 'L1', fardos: 1, kg: 700, nota: 'Recuento diario · falta la etiqueta en la hoja', extra: { pe: 1 } }));
  const sim = await abrir(page, './#/m/coladas/consumo', t);
  await page.getByRole('button', { name: 'Recuento diario' }).click();
  await expect(page.getByRole('region', { name: 'Fardos pendientes de etiqueta' })).toContainText('COL-1 · mar 17/11 noche · 1 f');
  await page.getByRole('button', { name: /COL-1 · mar 17\/11 noche/ }).click();
  await page.getByLabel('Kilos de la etiqueta').fill('712');
  await page.getByRole('button', { name: 'Etiqueta pegada' }).click();
  await expect(page.getByText('Cerrado: etiqueta pegada')).toBeVisible();
  const c = cuerpos(sim, 'PATCH', '/apuntes')[0] as Record<string, unknown>;
  expect(c).toMatchObject({ nota: 'Recuento diario · etiqueta pegada después', kg: 712, extra: { pk: [712] } });
  expect((c.extra as Record<string, unknown>).pe).toBeUndefined();
});

test('horneros: poner la semana, la siguiente sale girando los relevos, y un cambio de un día', async ({ page }) => {
  const err = vigilar(page);
  const t = tablas();
  t['coladas.horneros'].push({ persona_id: 'P1', nombre: 'Hornero Uno', baja: null }, { persona_id: 'P2', nombre: 'Hornero Dos', baja: null });
  t.ajustes.push({ empresa_id: U, modulo: 'coladas', clave: 'rotacion', valor: { M: 'N', N: 'T', T: 'M' } });
  const sim = await simularHorn(page, t);
  await page.getByRole('button', { name: 'Horneros' }).click();
  await expect(page.getByText('Pon quién está en cada relevo esta semana.')).toBeVisible();
  await page.getByRole('button', { name: 'Quién está Nave Uno Mañana' }).click();
  await page.getByRole('checkbox', { name: 'Hornero Uno' }).check();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const up = cuerpos(sim, 'POST', '/horneros_semana')[0] as Record<string, unknown>[];
  expect(up).toEqual([expect.objectContaining({ lunes: '2026-11-16', centro_id: N1, turno_id: 'M', puesto: 'carga', personas: ['P1'], origen: null })]);
  await expect(page.getByRole('button', { name: 'Quién está Nave Uno Mañana' })).toContainText('Hornero Uno');
  // la semana siguiente: el de mañana pasa a noche
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(page.getByText(/Sale sola por la rotación desde la semana del 16\/11 \(mañana → noche → tarde → mañana\)/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quién está Nave Uno Noche' })).toContainText('Hornero Uno');
  await expect(page.getByRole('button', { name: 'Quién está Nave Uno Mañana' })).not.toContainText('Hornero Uno');
  // un cambio de un día
  await page.getByRole('button', { name: 'Esta semana' }).click();
  await page.getByRole('button', { name: '+ Baja o sustitución' }).click();
  await page.getByRole('button', { name: 'Elegir quién estuvo' }).click();
  await page.getByRole('checkbox', { name: 'Hornero Uno' }).uncheck();
  await page.getByRole('checkbox', { name: 'Hornero Dos' }).check();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cambios de un día' })).toContainText('Hornero Dos (en vez de Hornero Uno)');
  // hornero nuevo (se le hace su ficha)
  await page.getByRole('button', { name: '+ Hornero', exact: true }).click();
  await page.getByLabel('Nombre como lo quieres ver (por ejemplo «Juan P.»)').fill('Hornera Tres');
  await page.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.getByRole('region', { name: 'Horneros', exact: true })).toContainText('Hornera Tres');
  expect(err).toEqual([]);
});
async function simularHorn(page: Page, t: ReturnType<typeof tablas>) {
  page.on('dialog', (d) => d.accept());
  await page.clock.install({ time: AHORA });
  const sesionH = { ...sesion, empresas: [{ ...sesion.empresas[0], permisos: [...PERM, 'coladas.hornero.editar'] }] };
  const sim = await simular(page, { dentro: true, sesion: sesionH, tablas: t, rpc: RPC });
  await page.goto('./#/m/coladas/consumo');
  return sim;
}

test('parte del día: cada nave y aleación, y el texto para copiar', async ({ page }) => {
  await abrir(page, './#/m/coladas');
  await page.getByRole('button', { name: 'Parte del día' }).click();
  const r = page.getByRole('region', { name: 'Parte del día' });
  await expect(r).toContainText('Parte del 17/11');
  await expect(r.locator('tbody tr').first()).toContainText('Nave Uno');
  await r.getByRole('button', { name: 'Copiar parte' }).click();
  const tx = await page.getByLabel('Texto del parte').inputValue();
  expect(tx).toContain('PARTE 17/11');
  expect(tx).toContain('NAVE UNO · AlSiNueve\n  Consumido: 2 fardos');
  expect(tx).toContain('GRANALLA DE COBRE\n  Consumido: 40 kg');
});

test('a 320 px no se sale nada: recuento, horneros y parte', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const t = tablas();
  t['coladas.horneros'].push({ persona_id: 'P1', nombre: 'Hornero Con Un Nombre Largo', baja: null });
  await simularHorn(page, t);
  await page.getByRole('button', { name: 'Recuento diario' }).click();
  await page.getByLabel('Fardos contados de COL-1').fill('1');
  expect(await desbordes(page)).toEqual([]);
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: 'Horneros' }).click();
  expect(await desbordes(page)).toEqual([]);
  await page.goto('./#/m/coladas');
  await page.getByRole('button', { name: 'Parte del día' }).click();
  expect(await desbordes(page)).toEqual([]);
});

// ---------- hoja del cobre (cotejo, 30/11; como la vieja) ----------
test('hoja del cobre: cada línea a su relevo por la hora y a la nave de su máquina, copia lo de la anterior y se guarda de una vez', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page);
  await page.getByRole('button', { name: /Hoja del cobre/ }).click();
  const h = page.getByRole('region', { name: 'Pasar la hoja del cobre' });
  await h.getByLabel('Operario (línea 1)').fill('174');
  await h.getByLabel('Fecha (línea 1)').fill('17');
  await h.getByLabel('Hora (línea 1)').fill('2330');
  await h.getByLabel('Máquina (línea 1)').fill('1');
  await h.getByLabel('Kg aluminio (línea 1)').fill('480');
  await h.getByLabel('Kg cobre (línea 1)').fill('3,370');
  await expect(h.locator('.cb-est').first()).toHaveText('Noche del 17/11 · Nave Uno · 0,7 % de cobre');
  await h.getByLabel('Kg cobre (línea 1)').press('Enter');   // al acabar la línea, otra con lo de esta
  await expect(h.getByLabel('Operario (línea 2)')).toHaveValue('174');
  await expect(h.getByLabel('Máquina (línea 2)')).toHaveValue('1');
  await expect(h.getByLabel('Hora (línea 2)')).toBeFocused();
  await h.getByLabel('Hora (línea 2)').fill('5.30');   // de 0 a 6 es la noche del día anterior
  await h.getByLabel('Máquina (línea 2)').fill('F51');
  await h.getByLabel('Kg cobre (línea 2)').fill('2.5');
  await expect(h.locator('.cb-est').nth(1)).toHaveText('Noche del 16/11 · Nave Dos');
  await expect(h.getByLabel('Lo que se va a guardar')).toContainText('Noche del 16/11 · Nave Dos2,500 kg');
  await h.getByRole('button', { name: 'Guardar 2 cargas' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/apuntes').length).toBe(1);
  const A = cuerpos(sim, 'POST', '/rest/v1/apuntes')[0] as Record<string, unknown>[];
  expect(A).toMatchObject([
    { tipo: 'G', fecha: '2026-11-17', turno_id: 'N', kg: -3.37, centro_id: N1, extra: { cg: { f: '2026-11-17', h: '23:30', mq: 'F1', op: '174', al: 480 } } },
    { tipo: 'G', fecha: '2026-11-16', turno_id: 'N', kg: -2.5, centro_id: N2, extra: { cg: { f: '2026-11-17', h: '05:30', mq: 'F51', op: '174' } } }]);
  expect(err).toEqual([]);
});

test('hoja del cobre: lo que no se entiende sale en rojo y no deja guardar; lo ya apuntado no se repite', async ({ page }) => {
  const t = tablas();
  t['coladas.apuntes'].push(apunte('G', '2026-11-17', { turno_id: 'M', kg: -3, centro_id: N1, extra: { cg: { f: '2026-11-17', h: '08:00', mq: 'F1' } } }));
  await abrir(page, './#/m/coladas/consumo', t);
  await page.getByRole('button', { name: /Hoja del cobre/ }).click();
  const h = page.getByRole('region', { name: 'Pasar la hoja del cobre' });
  await h.getByLabel('Fecha (línea 1)').fill('17');
  await h.getByLabel('Hora (línea 1)').fill('8');
  await h.getByLabel('Máquina (línea 1)').fill('99');
  await h.getByLabel('Kg cobre (línea 1)').fill('3');
  await expect(h.locator('.cb-est').first()).toHaveText('Falta o no se entiende: no conozco la máquina «99»');
  await expect(h.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  await h.getByLabel('Máquina (línea 1)').fill('1');
  await expect(h.locator('.cb-est').first()).toHaveText('Ya está apuntada: no se vuelve a guardar');
  // las apuntadas de ese día, por relevo
  await page.getByRole('region', { name: 'Cargas apuntadas' }).getByRole('button', { name: 'Día anterior' }).click();
  await expect(page.getByRole('region', { name: 'Cargas apuntadas' })).toContainText('08:00 · F1');
});

test('recuento diario: el cobre de cada relevo, y lo dejado para luego se apunta o se marca «No hubo consumo»', async ({ page }) => {
  await page.addInitScript(([emp, n]) => { localStorage.setItem(`coladas.cobre.pend.${emp}`, JSON.stringify({ [n]: { av: Date.now() + 3600e3, R: [{ f: '2026-11-17', u: 'T' }] } })); }, [U, N1]);
  const sim = await abrir(page);
  await page.getByRole('button', { name: /Recuento diario/ }).click();
  await expect(page.getByRole('region', { name: 'Cobre · Nave Uno' })).toBeVisible();
  await expect(page.getByText('Cobre dejado para luego: Nave Uno (1 relevo)')).toBeVisible();
  await page.getByRole('button', { name: 'Apuntar Nave Uno' }).click();
  const c = page.getByRole('region', { name: 'Cobre · Nave Uno' });
  await expect(c).toContainText('1 sin apuntar');
  await c.locator('.fila', { hasText: '17/11 tarde' }).getByRole('button', { name: 'No hubo consumo' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rest/v1/paros')[0]).toMatchObject([{ fecha: '2026-11-17', centro_id: N1, turno_id: 'T', granalla: true }]);
});

test('hoja del cobre en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await page.getByRole('button', { name: /Hoja del cobre/ }).click();
  await page.getByLabel('Kg cobre (línea 1)').fill('3');
  expect(await desbordes(page)).toEqual([]);
});
