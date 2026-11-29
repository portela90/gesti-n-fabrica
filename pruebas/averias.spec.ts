// Almacén → Averías (trozo 4a): abrir a mano, ficha (causa, evitable, cerrar, lo cambiado con su coste, añadir), «¿es por una avería?»
// al apuntar una rotura, revisar los cambios de horno de Limpieza y ajustes. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b8b8b8b8-0000-0000-0000-000000000001';
const N1 = 'b8b8b8b8-0000-0000-0000-0000000000c1', GEN = 'b8b8b8b8-0000-0000-0000-0000000000a1';
const RES = 'b8b8b8b8-0000-0000-0000-0000000000d1', BE = 'b8b8b8b8-0000-0000-0000-0000000000d2';
const F55 = 'b8b8b8b8-0000-0000-0000-0000000000e1', F16 = 'b8b8b8b8-0000-0000-0000-0000000000e2';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.dotacion.editar', 'almacen.precio.editar'];
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const mov = (id: string, articulo_id: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, fecha: antes(3), tipo: 'salida', articulo_id, almacen_id: GEN, destino_id: null,
  cantidad: 1, contado: null, teorico: null, centro_id: N1, activos: [F55], persona_id: null, gestor_id: null, proveedor_id: null, albaran: null, pedido_en: null, motivo: 'ROTURA',
  perdida: false, nota: null, origen: null, extra: {}, creado: `${antes(3)}T10:00:00Z`, creado_por: null, ...o });
const CONF = { causas: [{ nombre: 'Desgaste normal', evitable: false }, { nombre: 'Trabajando sin pistonwax', evitable: true }], preguntar: ['ROTURA', 'DOBLADA'],
  que: ['Eje roto', 'Fuga de agua'], limpieza: { origen: ':hor_', desde: antes(30), motivos: ['ROTURA', 'FALLO'] } };
const tablas = () => ({
  familias: [{ id: 'fb', empresa_id: U, codigo: 'barra', nombre: 'Barras', orden: 0, baja: null }, { id: 'fh', empresa_id: U, codigo: 'horno', nombre: 'Horno', orden: 1, baja: null }],
  articulos: [{ id: RES, empresa_id: U, codigo: 'RES', nombre: 'Resistencia', unidad: 'ud', minimo: 0, familia_id: 'fh', baja: null },
    { id: BE, empresa_id: U, codigo: 'BE-01', nombre: 'Barra expulsora 01', unidad: 'ud', minimo: 0, familia_id: 'fb', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'n1', nombre: 'Nave 1', baja: null }],
  activos: [{ id: F55, empresa_id: U, codigo: 'F55', nombre: null, centro_id: N1, baja: null }, { id: F16, empresa_id: U, codigo: 'F16', nombre: null, centro_id: N1, baja: null }],
  proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'averias', valor: CONF },
    { empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'recambios', valor: { secciones: [{ codigo: 'barra', nombre: 'Barras', uno: 'barra expulsora', familia: 'barra', por_maquina: 4 }], motivos: ['ROTURA', 'DESGASTE'], motivos_rotura: [], tolvas: { patron: '', desde: antes(30), base: {} } } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [],
  'almacen.precios': [{ empresa_id: U, articulo_id: RES, precio: 80, recuperado: null }, { empresa_id: U, articulo_id: BE, precio: 30, recuperado: null }],
  'almacen.fichas': [{ articulo_id: BE, empresa_id: U, atributos: {}, maquinas: [F55], almacen_principal_id: GEN }],
  'almacen.stock': [{ empresa_id: U, articulo_id: BE, almacen_id: GEN, cantidad: 10 }, { empresa_id: U, articulo_id: RES, almacen_id: GEN, cantidad: 4 }],
  'almacen.movimientos': [mov('m1', RES, { origen: 'colada-mapri:alm_mov:hor_ab12_1', motivo: 'FALLO' }), mov('m2', RES, { fecha: antes(2), creado: `${antes(2)}T10:00:00Z`, motivo: 'ROTURA' })],
  'almacen.eje_modelos': [], 'almacen.ejes': [], 'almacen.eje_reparaciones': [], 'almacen.eje_cuarentena': [], 'almacen.pistones': [], 'almacen.sap': [], 'almacen.usados': [],
  'almacen.fuera': [], 'almacen.fuera_vueltas': [],
  'almacen.averias': [{ id: 'av1', empresa_id: U, numero: 1, maquina_id: F55, fecha: antes(2), que: 'Resistencia con fallo', causa: null, evitable: null, responsable: null, nota: null,
    estado: 'abierta', cerrada: null, creado: `${antes(2)}T11:00:00Z` }],
  'almacen.averia_enlaces': [], 'almacen.averia_revisados': [],
});
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, ruta = 'averias', t = tablas()) {
  const ll = await simular(page, { dentro: true, sesion, tablas: t, rpc: { guardar_ajuste: () => null, apuntar_cambio_recambio: () => 'mov-nuevo' } });
  await page.goto(`./#/m/almacen/${ruta}`);
  return ll;
}

test('ficha: añadir lo cambiado (con su coste), poner la causa y cerrar', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: /Nº 1 · F55 · Resistencia con fallo/ }).click();
  const v = page.getByRole('dialog', { name: /Avería Nº 1/ });
  await v.getByRole('button', { name: 'Añadir un cambio de la F55' }).click();
  await v.getByRole('button', { name: /Resistencia × 1 · rotura/ }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/averia_enlaces').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/averia_enlaces')[0]).toMatchObject({ averia_id: 'av1', movimiento_id: 'm2' });
  await expect(v.getByText('80 €').first()).toBeVisible();
  await v.getByRole('group', { name: 'Causa' }).getByRole('button', { name: 'Trabajando sin pistonwax' }).click();
  await expect(v.getByRole('group', { name: 'Evitable' }).getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
  await v.getByRole('button', { name: 'Cerrar avería' }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/averias').length).toBe(1);
  expect(llamadas(ll, 'PATCH', '/rest/v1/averias')[0]).toMatchObject({ causa: 'Trabajando sin pistonwax', evitable: true, estado: 'cerrada' });
  expect(err).toEqual([]);
});

test('abrir avería a mano', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Abrir avería' }).click();
  const v = page.getByRole('dialog', { name: 'Abrir avería' });
  await v.getByLabel('Inyectora').selectOption({ label: 'F16' });
  await v.getByRole('button', { name: 'Eje roto' }).click();
  await v.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/averias').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/averias')[0]).toMatchObject({ maquina_id: F16, que: 'Eje roto' });
});

test('al apuntar una barra rota pregunta «¿es por una avería?» y la añade a la abierta de esa máquina', async ({ page }) => {
  const ll = await abrir(page, 'recambios');
  await page.getByRole('button', { name: 'Registrar cambio' }).click();
  const v = page.getByRole('dialog', { name: 'Cambio de barra expulsora' });
  await v.getByLabel('Inyectora').selectOption({ label: 'F55' });
  await v.getByRole('group', { name: 'Motivo' }).getByRole('button', { name: 'Rotura' }).click();
  await v.getByRole('button', { name: 'Guardar', exact: true }).click();
  const q = page.getByRole('dialog', { name: '¿Es por una avería?' });
  await q.getByRole('button', { name: /Añadir a: Nº 1/ }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/averia_enlaces').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/averia_enlaces')[0]).toMatchObject({ averia_id: 'av1', movimiento_id: 'mov-nuevo' });
});

test('revisar los cambios de horno de Limpieza: «No es avería»', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: /1 cambio de horno de Limpieza por revisar/ }).click();
  const v = page.getByRole('dialog', { name: 'Cambios de horno de Limpieza' });
  await expect(v.getByText(/F55 · Resistencia × 1/)).toBeVisible();
  await v.getByRole('button', { name: 'No es avería' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/averia_revisados').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/averia_revisados')[0]).toEqual([expect.objectContaining({ movimiento_id: 'm1' })]);
});

test('Averías en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await expect(page.getByText('Abiertas').first()).toBeVisible();
  expect(await desbordes(page), 'averías').toEqual([]);
  await page.getByRole('button', { name: /Nº 1 · F55/ }).click();
  expect(await desbordes(page), 'ficha').toEqual([]);
});

test('ficha: pistas para la causa (cuánto duró el pistón, si se repite en la máquina, quién lo cambió)', async ({ page }) => {
  const t = tablas();
  const pc = (id: string, n: number, motivo: string, quien: string) => ({ id, empresa_id: U, fecha: antes(n), activo_id: F55, diametro: 'Ø 80', cantidad: 1, motivo, destino: null,
    persona_id: null, quien_texto: quien, relevo: null, gestor_id: null, nota: null, movimiento_id: null, origen: null, extra: {}, creado: `${antes(n)}T10:00:00Z`, creado_por: null });
  t['almacen.pistones'] = [pc('p1', 70, 'DESGASTE', 'ANA'), pc('p2', 50, 'DESGASTE', 'ANA'), pc('p3', 30, 'ROTURA', 'KEPA'), pc('p4', 10, 'ROTURA', 'KEPA'), pc('p5', 2, 'ROTURA', 'KEPA')];
  t['almacen.averia_enlaces'] = [{ id: 'en1', empresa_id: U, averia_id: 'av1', piston_id: 'p5', movimiento_id: null, reparacion_id: null, cuarentena_id: null }];
  await abrir(page, 'averias', t);
  await page.getByRole('button', { name: /Nº 1 · F55 · Resistencia con fallo/ }).click();
  const g = page.getByRole('dialog', { name: /Avería Nº 1/ }).getByRole('group', { name: 'Pistas' });
  await expect(g).toContainText('El pistón duró 8 días; en la F55 suelen durar unos 20 días. Mucho menos de lo normal');
  await expect(g).toContainText('En los 2 meses anteriores la F55 tuvo 2 pistones rotos o agarrotados. Se repite en la máquina');
  await expect(g).toContainText('Kepa: 3 cambios en 90 días, 100 % por rotura o agarrotado (los demás, 0 %). Por encima de lo normal.');
  expect(await desbordes(page)).toEqual([]);
});
