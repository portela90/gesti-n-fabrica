// Almacén → Informes (trozo 4b): informe de consumo por persona (resumen, por nave y detalle), marcar como enviado y qué lleva cada uno.
// Personas, naves y productos inventados.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b9b9b9b9-0000-0000-0000-000000000001';
const N1 = 'b9b9b9b9-0000-0000-0000-0000000000c1', N2 = 'b9b9b9b9-0000-0000-0000-0000000000c2';
const GEN = 'b9b9b9b9-0000-0000-0000-0000000000a1', AC = 'b9b9b9b9-0000-0000-0000-0000000000d1', GU = 'b9b9b9b9-0000-0000-0000-0000000000d2';
const F1 = 'b9b9b9b9-0000-0000-0000-0000000000e1';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.dotacion.editar'];
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const mov = (id: string, articulo_id: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, fecha: antes(2), tipo: 'salida', articulo_id, almacen_id: GEN, destino_id: null,
  cantidad: 1, contado: null, teorico: null, centro_id: null, activos: [], persona_id: null, gestor_id: null, proveedor_id: null, albaran: null, pedido_en: null, motivo: null,
  perdida: false, nota: null, origen: null, extra: {}, creado: `${antes(2)}T10:00:00Z`, creado_por: null, ...o });
const tablas = () => ({
  familias: [{ id: 'fc', empresa_id: U, codigo: 'consumible', nombre: 'Consumibles', orden: 0, baja: null }],
  articulos: [{ id: AC, empresa_id: U, codigo: 'AC', nombre: 'Aceite hidráulico', unidad: 'l', minimo: 0, familia_id: 'fc', baja: null },
    { id: GU, empresa_id: U, codigo: 'GU', nombre: 'Guantes', unidad: 'ud', minimo: 0, familia_id: 'fc', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'n1', nombre: 'Nave 1', baja: null }, { id: N2, empresa_id: U, codigo: 'n2', nombre: 'Nave 2', baja: null }],
  activos: [{ id: F1, empresa_id: U, codigo: 'F1', nombre: null, centro_id: N2, baja: null }], proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'informes', valor: { personas: [{ codigo: 'pa', nombre: 'Persona A', articulos: [AC], ultimo: antes(5) }] } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.fichas': [], 'almacen.stock': [],
  'almacen.movimientos': [mov('m1', AC, { centro_id: N1, cantidad: 20 }), mov('m2', AC, { activos: [F1], cantidad: 5 }), mov('m3', GU, { cantidad: 3 }), mov('m4', AC, { fecha: antes(9), cantidad: 99 })],
});
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page) {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc: { guardar_ajuste: () => null } });
  await page.goto('./#/m/almacen/informes');
  return ll;
}

test('informe para una persona: solo sus productos, desde el día siguiente al último, por nave; marcar como enviado', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: /Informe para Persona A/ }).click();
  const v = page.getByRole('dialog', { name: 'Informe para Persona A' });
  const t = v.getByLabel('Texto del informe');
  await expect(t).toHaveValue(/Aceite hidráulico: 25 l \(Nave 1 20 l · Nave 2 5 l\)/);
  await expect(t).not.toHaveValue(/Guantes/);
  await expect(t).not.toHaveValue(/99/);                     // el de antes del último envío, no
  await expect(t).toHaveValue(/POR NAVE\nNAVE 1\n- Aceite hidráulico: 20 l/);
  await v.getByRole('button', { name: 'Marcar como enviado' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'informes', p_valor: { personas: [{ codigo: 'pa', ultimo: antes(0) }] } });
  expect(err).toEqual([]);
});

test('qué lleva cada uno: marcar un producto y poner el correo', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Qué lleva cada uno' }).click();
  const v = page.getByRole('dialog', { name: 'Qué lleva cada uno' });
  await v.getByRole('button', { name: 'Persona A: Guantes' }).click();
  await v.getByLabel('Correo (opcional)').fill('persona.a@ejemplo.invalid');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_valor: { personas: [{ codigo: 'pa', articulos: [AC, GU], email: 'persona.a@ejemplo.invalid' }] } });
});

test('el informe: retocar el texto, WhatsApp con el teléfono guardado y PDF', async ({ page }) => {
  const t0 = tablas();
  (t0.ajustes[0].valor as { personas: Record<string, unknown>[] }).personas[0].telefono = '612 00 00 00';
  await simular(page, { dentro: true, sesion, tablas: t0, rpc: { guardar_ajuste: () => null } });
  await page.goto('./#/m/almacen/informes');
  await page.getByRole('button', { name: /Informe para Persona A/ }).click();
  const v = page.getByRole('dialog', { name: 'Informe para Persona A' });
  const t = v.getByLabel('Texto del informe');
  await t.fill('Solo esto, retocado');
  const wa = v.getByRole('link', { name: 'WhatsApp' });
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/34612000000\?text=/);
  expect(decodeURIComponent((await wa.getAttribute('href'))!.split('?text=')[1])).toMatch(/^Hola Persona A, te paso el consumo de .*\n\nSolo esto, retocado$/);
  const descarga = page.waitForEvent('download');
  await v.getByRole('button', { name: 'PDF' }).click();
  expect((await descarga).suggestedFilename()).toMatch(/^consumo-persona-a-\d{4}-\d\d-\d\d(-a-\d{4}-\d\d-\d\d)?\.pdf$/);
});

test('qué lleva cada uno: el teléfono para el WhatsApp', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Qué lleva cada uno' }).click();
  const v = page.getByRole('dialog', { name: 'Qué lleva cada uno' });
  await v.getByLabel('Teléfono (opcional)').fill(' 612 00 00 00 ');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_valor: { personas: [{ codigo: 'pa', telefono: '612 00 00 00' }] } });
});

test('Informes en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await page.getByRole('button', { name: /Informe para Persona A/ }).click();
  expect(await desbordes(page), 'informe').toEqual([]);
});
