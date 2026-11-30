// Almacén → Aceites (trozo 3a): lecturas de contadores (avisos de lecturas raras), GRG y su cotejo, depósito de glicol, previsión
// y ajustes de los contadores. Unidad, naves, aceites y lecturas inventados.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b6b6b6b6-0000-0000-0000-000000000001';
const N1 = 'b6b6b6b6-0000-0000-0000-0000000000c1', N2 = 'b6b6b6b6-0000-0000-0000-0000000000c2';
const GEN = 'b6b6b6b6-0000-0000-0000-0000000000a1', AC = 'b6b6b6b6-0000-0000-0000-0000000000d1';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.dotacion.editar'];
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const hoy = () => antes(0);
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const k = (id: string, codigo: string, nombre: string, centro_id: string | null, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, codigo, nombre, centro_id, grupo: null,
  articulo_id: null, unidad: 'l', densidad: null, capacidad: null, dias: 'laborables', contar_desde: null, orden: 0, baja: null, origen: null, ...o });
let n = 0;
const lec = (contador_id: string, fecha: string, valor: number) => ({ id: `l${++n}`, empresa_id: U, contador_id, fecha, valor, persona_id: null, quien_texto: null, creado: `${fecha}T08:00:00Z` });
// 10 días de lecturas: el Engrase de la N1 gasta 10 l cada lectura
const dias = Array.from({ length: 10 }, (_, i) => antes(14 - i)).filter((f) => { const w = new Date(`${f}T12:00`).getDay(); return w !== 0 && w !== 6; });
const tablas = () => { n = 0; return ({
  familias: [{ id: 'fc', empresa_id: U, codigo: 'consumible', nombre: 'Consumibles', orden: 0, baja: null }],
  articulos: [{ id: AC, empresa_id: U, codigo: 'AC-220', nombre: 'Aceite engrase 220', unidad: 'kg', minimo: 0, familia_id: 'fc', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'n1', nombre: 'Nave 1', baja: null }, { id: N2, empresa_id: U, codigo: 'n2', nombre: 'Nave 2', baja: null }],
  activos: [], proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'aceites', valor: { grupos: [{ codigo: 'aceite', nombre: 'Aceites' }], centro_grg: N2, plazo_defecto: 7, deposito: 'gli' } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [],
  'almacen.fichas': [{ articulo_id: AC, empresa_id: U, atributos: { grupo: 'aceite' }, maquinas: [], almacen_principal_id: GEN }],
  'almacen.stock': [{ empresa_id: U, articulo_id: AC, almacen_id: GEN, cantidad: 1780 }],
  'almacen.movimientos': [],
  'almacen.contadores': [k('k1', 'n1-e220', 'Engrase 220', N1, { grupo: 'e220', articulo_id: AC, densidad: 0.89, capacidad: 1000, orden: 1 }),
    k('k2', 'n1-ter', 'Térmico', N1, { orden: 2 }), k('k3', 'n2-e220', 'Engrase 220', N2, { grupo: 'e220', articulo_id: AC, densidad: 0.89, capacidad: 1000, orden: 11 }),
    k('k4', 'n1-gli', 'Glicol', N1, { grupo: 'gli', densidad: 1.06, orden: 5, pista: 'Digital: lee la línea TOTAL' }),
    k('k5', 'agua', 'Agua', null, { grupo: 'agua', unidad: 'm³', dias: 'todos', orden: 21, pista: 'Contador de agua' })],
  'almacen.lecturas': [...dias.map((f, i) => lec('k1', f, 1000 + i * 10)), ...dias.map((f, i) => lec('k2', f, 5000 + i * 3)), ...dias.map((f, i) => lec('k4', f, 200 + i * 20)),
    ...Array.from({ length: 8 }, (_, i) => lec('k5', antes(8 - i), 1234 + i * 2)).map((l, i) => (i === 7 ? { ...l, valor: 1230 } : l))],
  'almacen.grg_niveles': [], 'almacen.depositos': [{ id: 'd1', empresa_id: U, grupo: 'gli', fecha: dias[0], tipo: 'nivel', kg: null, densidad: null, litros: null, antes: null, despues: null, nivel: 300, albaran: null }],
}); };
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, t = tablas()) {
  const ll = await simular(page, { dentro: true, sesion, tablas: t, rpc: { guardar_ajuste: () => null, poner_minimos: () => 1 } });
  await page.goto('./#/m/almacen/aceites');
  await page.getByText('Lecturas de hoy').waitFor();
  return ll;
}

test('cuentas: tramos, lectura rara, la de otro contador y el depósito', async () => {
  const { tramos, avisoLectura, cotejoDeposito } = await import('../src/almacen/aceites');
  const t = tablas();
  const D = { contadores: t['almacen.contadores'], lecturas: t['almacen.lecturas'], grg: [], depositos: t['almacen.depositos'] } as never;
  const K = (t['almacen.contadores'] as { id: string }[]);
  const T = tramos(D, K[0] as never);
  expect(T.length).toBe(dias.length - 1);
  expect(T.every((x) => x.dif === 10 && !x.raro)).toBe(true);
  const u = 1000 + (dias.length - 1) * 10;
  expect(avisoLectura(D, K[0] as never, hoy(), u - 5)).toMatch(/Marca menos/);
  expect(avisoLectura(D, K[0] as never, hoy(), u + 500)).toMatch(/más de 3 veces lo normal/);
  expect(avisoLectura(D, K[0] as never, hoy(), 5000 + (dias.length - 1) * 3 + 2)).toMatch(/se parece a la lectura del Térmico/);
  expect(avisoLectura(D, K[0] as never, hoy(), u + 10)).toBeNull();
  const G = cotejoDeposito(D, 'gli', hoy());
  expect(G.u?.queda).toBeCloseTo(300 - (dias.length - 1) * 20, 5);
});

test('apuntar lecturas: avisa de una rara antes de guardar y, en la nave de los GRG, apunta el cambio', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  const finde = [0, 6].includes(new Date().getDay());
  if (!finde) await expect(page.getByText(/Falta la lectura de hoy de Nave 1/)).toBeVisible();
  await page.getByRole('button', { name: 'Apuntar lecturas' }).click();
  const v = page.getByRole('dialog', { name: 'Lectura de contadores' });
  const u = 1000 + (dias.length - 1) * 10;
  await v.getByRole('group', { name: 'Dónde' }).getByRole('button', { name: 'Nave 1' }).click();
  await v.getByLabel(/^Engrase 220/).fill(String(u - 5));
  await expect(v.getByText(/Marca menos/)).toBeVisible();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v.getByRole('alert')).toContainText('Revisa antes de guardar');
  await v.getByLabel(/^Engrase 220/).fill(String(u + 12));
  await expect(v.getByText('= 12 l')).toBeVisible();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/lecturas').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/lecturas')[0]).toMatchObject({ contador_id: 'k1', fecha: hoy(), valor: u + 12 });
  // entre semana pasa sola a la Nave 2 (le falta la de hoy), donde están los GRG
  // entre semana sigue abierto con lo que falta; en fin de semana se cierra
  if (finde) { await expect(v).toBeHidden(); await page.getByRole('button', { name: 'Apuntar lecturas' }).click(); }
  await v.getByRole('group', { name: 'Dónde' }).getByRole('button', { name: 'Nave 2' }).click();
  await expect(v.getByRole('group', { name: 'Dónde' }).getByRole('button', { name: 'Nave 2' })).toHaveAttribute('aria-pressed', 'true');
  await v.getByRole('group', { name: 'GRG' }).getByRole('button', { name: 'Engrase 220' }).click();
  await v.getByRole('group', { name: 'GRG de Engrase 220' }).getByRole('button', { name: 'Se ha cambiado' }).click();
  await v.getByLabel('GRG de abajo de Engrase 220').fill('300');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/grg_niveles').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/grg_niveles')[0]).toMatchObject({ grupo: 'e220', fecha: hoy(), abajo: 300, arriba: null });
  expect(err).toEqual([]);
});

test('depósito de glicol: recarga con kg y densidad (litros) y niveles', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Recarga o nivel del glicol' }).click();
  const v = page.getByRole('dialog', { name: 'Glicol: recarga o nivel del depósito' });
  await v.getByLabel('Kg del albarán').fill('10600');
  await v.getByLabel('Densidad (kg por litro)').fill('1,06');
  await expect(v.getByText('≈ 10.000 l')).toBeVisible();
  await v.getByLabel('Nivel antes (l)').fill('120');
  await v.getByLabel('Nivel después (l)').fill('10100');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/depositos').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/depositos')[0]).toMatchObject({ grupo: 'gli', tipo: 'recarga', kg: 10600, densidad: 1.06, litros: 10000, antes: 120, despues: 10100 });
});

test('contadores, consumo por día, previsión y productos del grupo', async ({ page }) => {
  await abrir(page);
  await page.getByText(/^Contadores$/).click();
  await expect(page.getByRole('table', { name: 'Contadores' }).getByText('Térmico')).toBeVisible();
  await page.getByText(/^Consumo por día y por mes/).click();
  await expect(page.getByRole('table', { name: 'Consumo de los contadores' })).toBeVisible();
  await page.getByText(/^Previsión y pedido de aceites/).click();
  await expect(page.getByText(/Engrase 220/).first()).toBeVisible();
  await expect(page.getByText(/almacén 1\.?780 kg/)).toBeVisible();
  await page.locator('summary', { hasText: 'Lecturas que no cuadran' }).click();
  const rara = page.getByRole('button', { name: /^Agua · .* marca 16 m³ menos que la anterior/ });
  await expect(rara).toBeVisible();
  await page.getByRole('group', { name: 'Periodo' }).getByRole('button', { name: '1 año' }).click();
  await rara.click();   // se abre para corregir las lecturas de ese día
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByText(/^Aceites \(1\)/).click();
  await expect(page.getByRole('button', { name: /Aceite engrase 220/ }).last()).toBeVisible();
});

test('ajustes: dar de alta un contador', async ({ page }) => {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc: { guardar_ajuste: () => null } });
  await page.goto('./#/m/almacen/ajustes');
  const s = page.getByRole('region', { name: 'Aceites y contadores' });
  await s.getByRole('button', { name: '+ Contador' }).click();
  await s.getByLabel('Nombre', { exact: true }).fill('Prensa');
  await s.locator('label.campo').filter({ has: page.locator('span', { hasText: /^Nave$/ }) }).locator('select').selectOption(N2);
  await s.getByLabel('Grupo', { exact: true }).fill('pre');
  await s.getByLabel('Densidad (kg/l)').fill('0,8');
  await s.getByRole('button', { name: 'Guardar contador' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/contadores').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/contadores')[0]).toMatchObject({ nombre: 'Prensa', centro_id: N2, grupo: 'pre', densidad: 0.8, dias: 'laborables' });
});

test('Aceites en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  expect(await desbordes(page), 'aceites').toEqual([]);
  await page.getByRole('button', { name: 'Apuntar lecturas' }).click();
  expect(await desbordes(page), 'lecturas').toEqual([]);
});

test('leer un contador con una foto: pone el número para comprobarlo; si no cuadra, no lo pone', async ({ page }) => {
  const err = vigilar(page);
  await page.addInitScript(() => { (window as unknown as { __CONT_MOCK: (c: string) => unknown }).__CONT_MOCK = (c: string) => (c === 'k4' ? { valor: 380.5, seguro: true } : { valor: 99999, fuera: true }); });
  await abrir(page);
  await page.getByRole('button', { name: 'Apuntar lecturas' }).click();
  const v = page.getByRole('dialog', { name: 'Lectura de contadores' });
  await v.getByRole('group', { name: 'Dónde' }).getByRole('button', { name: 'Nave 1' }).click();
  await expect(v.getByLabel('Foto del contador Engrase 220')).toHaveCount(0);           // sin pista, sin foto
  await v.getByLabel('Foto del contador Glicol').setInputFiles({ name: 'g.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await expect(v.getByLabel(/^Glicol/)).toHaveValue('380,5');
  await v.getByRole('group', { name: 'Dónde' }).getByRole('button', { name: 'Agua' }).click();
  await v.getByLabel('Foto del contador Agua').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await expect(page.getByText(/no cuadra con la última lectura/)).toBeVisible();
  await expect(v.getByLabel(/^Agua/)).toHaveValue('');
  expect(err).toEqual([]);
});

test('el agua: cifras y cada lectura, con la que marca menos', async ({ page }) => {
  await abrir(page);
  await page.getByText(/^Contador del agua/).click();
  const t = page.getByRole('table', { name: 'Lecturas de Agua' });
  await expect(t.getByText('marca menos')).toBeVisible();
  await expect(page.getByText('Al día (30 días)')).toBeVisible();
});
