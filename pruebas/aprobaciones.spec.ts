// Almacén → Por aprobar: aprobar, rechazar con motivo, «ya está corregido», avisos en Hoy y el ajuste. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'c7c7c7c7-0000-0000-0000-000000000001';
const BASE = ['almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.dotacion.editar'];
const sesion = (permisos: string[]) => ({ usuario: { id: USUARIO.id, nombre: 'Persona Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos }] });
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const item = (o: Record<string, unknown>) => ({ tipo: 'mov', id: 'm1', fecha: antes(1), texto: 'Motor de prueba × 1', detalle: 'Máquina X', eur: 450, estado: null, motivo: null, por: null, cuando: null, apunto: 'Persona B', ...o });
const tablas = () => ({
  familias: [], articulos: [], almacenes: [], centros: [], activos: [], proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'aprobaciones', valor: { desde: antes(30), salida_eur: 300, baja_eje: true } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.fichas': [], 'almacen.stock': [],
  'almacen.movimientos': [], 'almacen.aprobaciones': [],
});
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, permisos: string[], lista: unknown[], ruta = 'aprobaciones') {
  const ll = await simular(page, { dentro: true, sesion: sesion(permisos), tablas: tablas(), rpc: { por_aprobar: () => lista, guardar_ajuste: () => null } });
  await page.goto(`./#/m/almacen/${ruta}`);
  return ll;
}

test('quien da el visto bueno: aprobar y rechazar con motivo', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page, [...BASE, 'almacen.aprobacion.dar'], [item({}), item({ tipo: 'eje', id: 'e1', texto: 'Baja del eje 123', detalle: null, eur: null })]);
  await expect(page.getByText('Pendientes (2)')).toBeVisible();
  await expect(page.getByText('Motor de prueba × 1 · 450 €')).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar' }).first().click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/aprobaciones').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/aprobaciones')[0]).toMatchObject({ empresa_id: U, movimiento_id: 'm1', estado: 'ok' });
  await page.getByRole('button', { name: 'Rechazar' }).nth(1).click();
  await page.getByLabel('Por qué no').fill('No es de esta máquina');
  await page.getByRole('button', { name: 'Confirmar rechazo' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/aprobaciones').length).toBe(2);
  expect(llamadas(ll, 'POST', '/rest/v1/aprobaciones')[1]).toMatchObject({ eje_id: 'e1', estado: 'no', motivo: 'No es de esta máquina' });
  expect(await desbordes(page)).toEqual([]);
  expect(err).toEqual([]);
});

test('quien apunta: ve lo rechazado y lo marca como corregido; no puede aprobar', async ({ page }) => {
  const ll = await abrir(page, BASE, [item({}), item({ id: 'm2', texto: 'Bomba × 2', estado: 'no', motivo: 'Cantidad mal', por: 'Encargada', cuando: `${antes(0)}T09:00:00Z` })]);
  await expect(page.getByText('Esperando el visto bueno')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
  await expect(page.getByText(/Rechazado por Encargada .*«Cantidad mal»/)).toBeVisible();
  await page.getByRole('button', { name: 'Ya está corregido' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/aprobaciones').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/aprobaciones')[0]).toMatchObject({ movimiento_id: 'm2', estado: 'corr' });
});

test('Hoy avisa: pendientes a quien aprueba, rechazados a todos', async ({ page }) => {
  await abrir(page, [...BASE, 'almacen.aprobacion.dar'], [item({}), item({ id: 'm2', estado: 'no' })], 'hoy');
  await expect(page.getByText('1 apunte por aprobar')).toBeVisible();
  await expect(page.getByText('1 apunte rechazado: hay que corregir')).toBeVisible();
});

test('ajuste de aprobaciones', async ({ page }) => {
  const ll = await abrir(page, BASE, [], 'ajustes');
  const s = page.getByRole('region', { name: 'Aprobaciones' });
  await s.getByLabel('Salidas de más de (€, vacío = ninguna)').fill('500');
  await s.getByLabel('Las bajas de ejes').uncheck();
  await s.getByRole('button', { name: 'Guardar los ajustes de aprobaciones' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'aprobaciones', p_valor: { salida_eur: 500, baja_eje: false, desde: antes(30) } });
});

test('ajuste de lo que gasta Limpieza: desde cuándo y de qué almacén sale', async ({ page }) => {
  const t = tablas();
  t.articulos = [{ id: 'art-1', empresa_id: U, codigo: 'TAL', nombre: 'Taladrina', unidad: 'kg', minimo: 0, familia_id: null, baja: null }] as never;
  t.almacenes = [{ id: 'alm-1', empresa_id: U, codigo: 'bal', nombre: 'Baldas', tipo: 'general', centro_id: null, orden: 1, baja: null }] as never;
  const ll = await simular(page, { dentro: true, sesion: sesion(BASE), tablas: t, rpc: { por_aprobar: () => [], guardar_ajuste: () => null } });
  await page.goto('./#/m/almacen/ajustes');
  const s = page.getByRole('region', { name: 'Lo que gasta Limpieza' });
  await s.getByLabel(/^Descontar desde el/).fill(antes(0));
  await s.getByRole('button', { name: '+ Artículo' }).click();
  await s.getByLabel('Artículo 1').selectOption('art-1');
  await s.getByLabel('Almacén 1').selectOption('alm-1');
  await s.getByRole('button', { name: 'Guardar lo que gasta Limpieza' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'consumos', p_valor: { desde: antes(0), almacenes: { 'art-1': 'alm-1' }, reponer: {} } });
  expect(await desbordes(page)).toEqual([]);
});
