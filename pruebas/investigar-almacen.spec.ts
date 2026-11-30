// Almacén → Investigar: el panel (total, lo que llama la atención, repartos y bajar), completar un apunte, apuntar acción, comprobarla
// (Hoy y su ficha) y abrirlo desde la avería y el artículo. Máquinas, personas y pistones inventados.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'c9c9c9c9-0000-0000-0000-000000000001';
const N1 = 'c9c9c9c9-0000-0000-0000-0000000000c1', GEN = 'c9c9c9c9-0000-0000-0000-0000000000a1';
const P80 = 'c9c9c9c9-0000-0000-0000-0000000000d1', F55 = 'c9c9c9c9-0000-0000-0000-0000000000e1', F16 = 'c9c9c9c9-0000-0000-0000-0000000000e2';
const ENCARGADO = ['almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.precio.editar'];
const hoy = () => new Date().toLocaleDateString('sv-SE');
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const despues = (n: number) => antes(-n);
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const CONF = { familia: 'piston', diametros: ['Ø 80'], motivos: ['ROTURA', 'DESGASTE'], destinos: [], rebaje: { 'Ø 80': [] }, taller: null, plazo_defecto: 28 };
let k = 0;
const pc = (n: number, motivo: string | null, quien: string | null, activo = F55) => ({ id: `pc${++k}`, empresa_id: U, fecha: antes(n), activo_id: activo, diametro: 'Ø 80', cantidad: 1, motivo, destino: null,
  persona_id: null, quien_texto: quien, relevo: null, gestor_id: null, nota: null, movimiento_id: null, origen: null, extra: {}, creado: `${antes(n)}T10:00:00Z`, creado_por: null });
const tablas = (acciones: unknown[] = []) => { k = 0; return ({
  familias: [{ id: 'fp', empresa_id: U, codigo: 'piston', nombre: 'Pistones', orden: 0, baja: null }],
  articulos: [{ id: P80, empresa_id: U, codigo: 'P80', nombre: 'Pistón Ø 80', unidad: 'ud', minimo: 2, familia_id: 'fp', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'n1', nombre: 'Nave 1', baja: null }],
  activos: [{ id: F55, empresa_id: U, codigo: 'F55', nombre: null, centro_id: N1, baja: null }, { id: F16, empresa_id: U, codigo: 'F16', nombre: null, centro_id: N1, baja: null }],
  proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'pistones', valor: CONF }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [{ empresa_id: U, articulo_id: P80, precio: 25, recuperado: null }],
  'almacen.fichas': [{ articulo_id: P80, empresa_id: U, atributos: { diametro: 'Ø 80' }, maquinas: [], almacen_principal_id: GEN }],
  'almacen.stock': [{ empresa_id: U, articulo_id: P80, almacen_id: GEN, cantidad: 5 }], 'almacen.movimientos': [],
  'almacen.pistones': [pc(100, 'DESGASTE', 'ANA'), pc(140, 'DESGASTE', 'ANA'),
    pc(5, 'ROTURA', 'KEPA'), pc(12, 'ROTURA', 'KEPA'), pc(20, 'ROTURA', 'KEPA'), pc(30, 'ROTURA', 'ANA'), pc(45, 'ROTURA', 'KEPA'), pc(60, 'ROTURA', 'KEPA'), pc(8, null, null), pc(15, 'DESGASTE', 'ANA', F16)],
  'almacen.sap': [], 'almacen.usados': [], 'almacen.eje_modelos': [], 'almacen.ejes': [], 'almacen.eje_reparaciones': [], 'almacen.eje_cuarentena': [],
  'almacen.averias': [{ id: 'av1', empresa_id: U, numero: 3, maquina_id: F55, fecha: antes(5), que: 'Pistón roto', causa: null, evitable: null, responsable: null, nota: null, estado: 'abierta', cerrada: null, creado: `${antes(5)}T11:00:00Z` }],
  'almacen.averia_enlaces': [{ id: 'en1', empresa_id: U, averia_id: 'av1', piston_id: 'pc3', movimiento_id: null, reparacion_id: null, cuarentena_id: null }], 'almacen.averia_revisados': [],
  'almacen.acciones': acciones,
}); };
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, ruta = 'investigar', t = tablas()) {
  const ll = await simular(page, { dentro: true, sesion, tablas: t });
  await page.goto(`./#/m/almacen/${ruta}`);
  return ll;
}
async function panelF55(page: Page) {
  await page.getByRole('region', { name: 'Qué investigar' }).getByLabel('Cuál').selectOption({ label: 'F55' });
  await page.getByRole('button', { name: 'Investigar', exact: true }).click();
  return page.getByRole('dialog', { name: 'Investigar: F55' });
}

test('apuntar escribiendo un pistón: no se guarda como consumo suelto (cotejo, 30/11)', async ({ page }) => {
  await abrir(page, 'apuntar');
  await page.getByLabel('¿Qué ha pasado? Escríbelo o díctalo como lo dirías').fill('1 pistón Ø 80 para la F55');
  await page.getByRole('button', { name: 'Entender' }).click();
  const t = page.locator('.tarjeta-apunte');
  await expect(t).toHaveCount(1);
  await expect(t.getByLabel('Artículo', { exact: true })).toHaveValue(P80);
  await expect(t).toContainText('es un pistón: apúntalo con «Registrar cambio» en Almacén → Pistones');
  await expect(page.getByRole('button', { name: /Faltan datos en 1 de 1/ })).toBeDisabled();
});

test('el panel de una máquina: total, lo que llama la atención, repartos y bajar por motivo', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page);
  const v = await panelF55(page);
  await expect(v.getByText('7 ud en los últimos 90 días (7 apuntes) · 175 €.')).toBeVisible();
  const h = v.getByRole('region', { name: 'Lo que llama la atención' });
  await expect(h).toContainText('de lo normal (7 ud frente a 2,1 ud)');
  await expect(h).toContainText('Se ha disparado «rotura»: 6 ud y antes no había ninguno.');
  await expect(h).toContainText('1 apunte es de averías: Nº 3 Pistón roto.');
  await expect(v.getByText('Falta información: 1 sin motivo, 1 sin responsable.')).toBeVisible();
  await expect(v.getByRole('region', { name: 'Por máquina (toca para ver solo esa)' })).toHaveCount(0);   // ya es de una máquina
  await v.getByRole('region', { name: /^Por motivo/ }).getByRole('button', { name: /Rotura/ }).click();
  await expect(page.getByRole('dialog', { name: 'Investigar: F55 · rotura' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Investigar: F55 · rotura' }).getByText('6 ud en los últimos 90 días')).toBeVisible();
  await page.getByRole('button', { name: '‹ Atrás' }).click();
  await expect(page.getByRole('dialog', { name: 'Investigar: F55' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('completar un apunte sin motivo ni responsable', async ({ page }) => {
  const ll = await abrir(page);
  const v = await panelF55(page);
  await v.getByRole('region', { name: /^Cada apunte/ }).getByRole('button', { name: /sin motivo · sin responsable/ }).click();
  const w = page.getByRole('dialog', { name: 'Completar: Pistón Ø 80' });
  await w.getByLabel('Motivo').fill('rotura');
  await w.getByLabel('Quién lo cambió').fill('Kepa');
  await w.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/pistones').length).toBe(1);
  expect(llamadas(ll, 'PATCH', '/rest/v1/pistones')[0]).toEqual({ motivo: 'ROTURA', quien_texto: 'Kepa' });
});

test('apuntar acción: causa propuesta, acción, quién y cuándo comprobar', async ({ page }) => {
  const ll = await abrir(page);
  const v = await panelF55(page);
  await v.getByRole('button', { name: 'Apuntar acción' }).click();
  const w = page.getByRole('dialog', { name: 'Apuntar acción' });
  await expect(w.getByLabel('Causa: ¿qué ha pasado?')).toHaveValue('6 de 7 por rotura');
  await w.getByRole('button', { name: 'Revisar refrigeración' }).click();
  await w.getByLabel('Quién se encarga (opcional)').fill('Mantenimiento');
  await w.getByRole('button', { name: '2 semanas' }).click();
  await w.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/acciones').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/acciones')[0]).toMatchObject({ empresa_id: U, titulo: 'F55', filtro: { t: 'F55', maq: F55 }, causa: '6 de 7 por rotura', accion: 'Revisar refrigeración',
    responsable: 'Mantenimiento', revisar: despues(14), estado: 'abierta', averia_id: null, antes: { modo: 'u', ud: 'ud', tot: 7 } });
});

const vencida = { id: 'ac1', empresa_id: U, fecha: antes(30), titulo: 'F55', filtro: { t: 'F55', maq: F55 }, causa: 'Roturas', accion: 'Revisar refrigeración', responsable: null,
  revisar: antes(2), antes: { pd: 1, per: 'los últimos 90 días' }, estado: 'abierta', resultado: null, averia_id: null, creado: `${antes(30)}T10:00:00Z` };
test('acción para comprobar: aviso en Hoy, la ficha compara y se cierra como «ha funcionado»', async ({ page }) => {
  const ll = await abrir(page, 'hoy', tablas([vencida]));
  await expect(page.getByText('1 acción para comprobar si ha funcionado')).toBeVisible();
  await page.goto('./#/m/almacen/investigar');
  await page.getByRole('button', { name: /F55.*toca comprobar/ }).click();
  const f = page.getByRole('dialog', { name: 'F55' });
  // del día siguiente a apuntarla hasta la fecha de comprobar: 4 cambios en 28 días (0,14 al día) frente a 1 al día → ha bajado un 86 %
  await expect(f.getByText(/Desde que se apuntó \(28 días\): Ha bajado un 86 %: parece que ha funcionado\./)).toBeVisible();
  await f.getByRole('button', { name: 'Ha funcionado', exact: true }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/acciones').length).toBe(1);
  expect(llamadas(ll, 'PATCH', '/rest/v1/acciones')[0]).toMatchObject({ estado: 'funciono', resultado: { f: hoy(), pct: -86 } });
});

test('desde la avería: Investigar y Apuntar acción unida a ella', async ({ page }) => {
  const ll = await abrir(page, 'averias');
  await page.getByRole('button', { name: /Nº 3 · F55 · Pistón roto/ }).click();
  const a = page.getByRole('dialog', { name: /Avería Nº 3/ });
  await a.getByRole('button', { name: '🔎 Investigar' }).click();
  await expect(page.getByRole('dialog', { name: 'Investigar: F55 · avería' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Investigar: F55 · avería' }).getByRole('button', { name: 'Cerrar', exact: true }).first().click();
  await a.getByRole('button', { name: 'Apuntar acción' }).click();
  const w = page.getByRole('dialog', { name: 'Apuntar acción' });
  await expect(w.getByLabel('Causa: ¿qué ha pasado?')).toHaveValue('Avería · Pistón roto');
  await w.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/acciones').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/acciones')[0]).toMatchObject({ averia_id: 'av1', estado: 'cerrada', accion: null, revisar: null });
});

test('desde la ficha del artículo', async ({ page }) => {
  await abrir(page, 'stock');
  await page.getByRole('button', { name: /Pistón Ø 80/ }).first().click();
  await page.getByRole('dialog', { name: 'Pistón Ø 80' }).getByRole('button', { name: '🔎 Investigar' }).click();
  const v = page.getByRole('dialog', { name: 'Investigar: Pistón Ø 80' });
  await expect(v.getByText(/^Hay 5 ud \(mínimo 2\)/)).toBeVisible();
  await expect(v.getByText('8 ud en los últimos 90 días (8 apuntes) · 200 €.')).toBeVisible();
  await expect(v.getByRole('region', { name: 'Por máquina (toca para ver solo esa)' })).toContainText('F16');
});
