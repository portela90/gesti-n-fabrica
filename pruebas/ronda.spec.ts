// Almacén → Ronda (trozo 3c): pasos en orden, contadores que se guardan solos (con aviso si la lectura es rara), pistones «revisado»,
// sacos de granalla «ninguno», paso «hecho», barra «volver a la ronda», tarjeta en Hoy y ajustes de los pasos. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b7b7b7b7-0000-0000-0000-000000000001';
const N1 = 'b7b7b7b7-0000-0000-0000-0000000000c1', GEN = 'b7b7b7b7-0000-0000-0000-0000000000a1', GR = 'b7b7b7b7-0000-0000-0000-0000000000d1';
const F1 = 'b7b7b7b7-0000-0000-0000-0000000000e1';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.dotacion.editar'];
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const hoy = () => antes(0);
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const k = (id: string, nombre: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, codigo: id, nombre, centro_id: N1, grupo: null, articulo_id: null, unidad: 'l',
  densidad: null, capacidad: null, dias: 'laborables', contar_desde: null, orden: 0, baja: null, origen: null, pista: null, ...o });
let n = 0;
const lec = (contador_id: string, fecha: string, valor: number) => ({ id: `l${++n}`, empresa_id: U, contador_id, fecha, valor, persona_id: null, quien_texto: null, creado: `${fecha}T08:00:00Z` });
const PASOS = [
  { id: 'c1', tipo: 'contadores', titulo: 'Contadores de la Nave 1', sub: 'Engrase y Térmico', contadores: ['k1', 'k2'] },
  { id: 'p1', tipo: 'pistones', titulo: 'Pistones de la Nave 1', sub: '¿Se ha cambiado alguno?', centro: N1 },
  { id: 'gr', tipo: 'consumo', titulo: 'Sacos de granalla', articulo: GR, almacen: GEN, cantidad: 25, unidad: 'saco' },
  { id: 'a1', tipo: 'hecho', titulo: 'Aluminio de la Nave 1', sub: 'En Coladas' },
];
const tablas = () => { n = 0; return ({
  familias: [{ id: 'fc', empresa_id: U, codigo: 'consumible', nombre: 'Consumibles', orden: 0, baja: null }],
  articulos: [{ id: GR, empresa_id: U, codigo: 'GR', nombre: 'Granalla de acero', unidad: 'kg', minimo: 0, familia_id: 'fc', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'n1', nombre: 'Nave 1', baja: null }],
  activos: [{ id: F1, empresa_id: U, codigo: 'F1', nombre: null, centro_id: N1, baja: null }], proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'ronda', valor: { pasos: PASOS } },
    { empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'pistones', valor: { diametros: ['Ø 80'], motivos: [], destinos: [], rebaje: {} } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.fichas': [],
  'almacen.stock': [{ empresa_id: U, articulo_id: GR, almacen_id: GEN, cantidad: 500 }], 'almacen.movimientos': [],
  'almacen.contadores': [k('k1', 'Engrase 220', { orden: 1 }), k('k2', 'Térmico', { orden: 2 })],
  'almacen.lecturas': [...[6, 5, 4, 3, 2, 1].map((d, i) => lec('k1', antes(d), 1000 + i * 10)), ...[6, 5, 4, 3, 2, 1].map((d, i) => lec('k2', antes(d), 5000 + i * 3)), lec('k2', hoy(), 5020)],
  'almacen.grg_niveles': [], 'almacen.depositos': [], 'almacen.pistones': [], 'almacen.sap': [], 'almacen.usados': [],
  'almacen.ronda_marcas': [{ id: 'm1', empresa_id: U, fecha: antes(2), paso: 'p1', nada: false, creado: `${antes(2)}T09:00:00Z`, creado_por: null }],
}); };
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, ruta = 'ronda') {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc: { guardar_ajuste: () => null } });
  await page.goto(`./#/m/almacen/${ruta}`);
  return ll;
}

test('la ronda: un contador se guarda solo y avisa si es raro; pistones revisados; granalla ninguno; paso hecho', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await expect(page.getByText('0 de 4')).toBeVisible();
  const c1 = page.getByRole('region', { name: 'Contadores de la Nave 1' });
  await expect(c1.getByText(/Guardado 5020/)).toBeVisible();              // el Térmico ya está de hoy
  const eng = c1.getByLabel(/^Engrase 220/);
  await eng.fill('1040');                                                  // marca menos que antes (1050)
  await eng.blur();
  await expect(c1.getByText(/Marca menos/)).toBeVisible();
  await eng.fill('1062');
  await eng.blur();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/lecturas').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/lecturas')[0]).toMatchObject({ contador_id: 'k1', fecha: hoy(), valor: 1062 });
  // pistones: «Revisado»
  const cab = page.getByRole('region', { name: 'Pistones de la Nave 1' }).getByRole('button', { name: /Pistones de la Nave 1/ });
  if ((await cab.getAttribute('aria-expanded')) !== 'true') await cab.click();
  await expect(page.getByText(/La última vez que miraste fue el/)).toBeVisible();
  await page.getByRole('button', { name: '✓ Revisado, no falta ninguno' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/ronda_marcas').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/ronda_marcas')[0]).toMatchObject({ paso: 'p1', fecha: hoy(), nada: false });
  // granalla: «Ninguno»
  // hecho el de los pistones, se abre solo el siguiente
  await expect(page.getByRole('region', { name: 'Pistones de la Nave 1' }).getByText(/✓ Revisado/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Sacos de granalla' }).getByRole('button', { name: /Sacos de granalla/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: '＋ Apuntar sacos' })).toBeVisible();
  await page.getByRole('button', { name: 'Ninguno', exact: true }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/ronda_marcas').length).toBe(2);
  expect(llamadas(ll, 'POST', '/rest/v1/ronda_marcas')[1]).toMatchObject({ paso: 'gr', nada: true });
  expect(err).toEqual([]);
});

test('granalla: «Apuntar sacos» abre la salida con el artículo, el almacén y un saco', async ({ page }) => {
  await abrir(page);
  await page.getByRole('region', { name: 'Sacos de granalla' }).getByRole('button', { name: /Sacos de granalla/ }).click();
  await page.getByRole('button', { name: '＋ Apuntar sacos' }).click();
  const v = page.getByRole('dialog');
  await expect(v.locator('select', { has: page.locator(`option[value="${GR}"]`) }).first()).toHaveValue(GR);
  await expect(v.getByLabel(/Cantidad/)).toHaveValue('25');
});

test('Hoy: la tarjeta de la ronda; y en otra pantalla, «Volver a la ronda»', async ({ page }) => {
  await abrir(page, 'hoy');
  await expect(page.getByRole('button', { name: /Ronda de consumos/ })).toBeVisible();
  await page.getByRole('button', { name: /Ronda de consumos/ }).click();
  await expect(page.getByText(/de 4/).first()).toBeVisible();
  await page.goto('./#/m/almacen/stock');
  await expect(page.getByRole('button', { name: /Volver a la ronda/ })).toBeVisible();
});

test('ajustes de la ronda: subir un paso y cambiar sus contadores', async ({ page }) => {
  const ll = await abrir(page, 'ajustes');
  const s = page.getByRole('region', { name: 'Ronda de consumos' });
  await s.getByRole('button', { name: 'Subir Aluminio de la Nave 1' }).click();
  await s.getByRole('button', { name: 'Cambiar' }).first().click();
  await s.getByRole('group', { name: 'Contadores de Contadores de la Nave 1' }).getByRole('button', { name: /Térmico/ }).click();
  await s.getByRole('button', { name: 'Guardar la ronda' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  const v = (llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0] as { p_clave: string; p_valor: { pasos: { id: string; contadores?: string[] }[] } });
  expect(v.p_clave).toBe('ronda');
  expect(v.p_valor.pasos.map((x) => x.id)).toEqual(['c1', 'p1', 'a1', 'gr']);
  expect(v.p_valor.pasos[0].contadores).toEqual(['k1']);
});

test('Ronda en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await expect(page.getByText('0 de 4')).toBeVisible();
  expect(await desbordes(page), 'ronda').toEqual([]);
});
