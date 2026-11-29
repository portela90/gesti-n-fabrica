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
  };
};
const cuerpos = (sim: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, ruta = './#/m/coladas/consumo', t = tablas()) {
  page.on('dialog', (d) => d.accept());
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: t, rpc: { guardar_ajuste: () => null } });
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
