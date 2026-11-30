// «Mis trabajos» (cotejo, 30/11; como la vieja): el tablero privado en Inicio, añadir, mover entre columnas y borrar. Todo inventado.
import { test, expect } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const UNIDAD = '39393939-0000-0000-0000-000000000001';
const hoy = new Date().toLocaleDateString('sv-SE');
const sesion = (permisos: string[]) => ({ usuario: { id: USUARIO.id, nombre: 'Eva Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-m', nombre: 'Unidad M', modulos: ['limpieza'], permisos }] });
const tarea = (id: string, titulo: string, o: Record<string, unknown> = {}) => ({ id, user_id: USUARIO.id, titulo, nota: null, app: null, col: 'pend', prio: 0, limite: null, orden: 1, hecho_en: null, ...o });
const tablas = (L: Record<string, unknown>[] = []) => ({ usuarios: [{ id: USUARIO.id, nombre: 'Eva Prueba', persona_id: null }], mis_tareas: L });

test('Inicio: la tarjeta con las cifras y lo primero; el tablero: añadir, mover y borrar', async ({ page }) => {
  const err = vigilar(page);
  page.on('dialog', (d) => void d.accept());
  const sim = await simular(page, { dentro: true, sesion: sesion(['nucleo.persona.ver', 'limpieza.modulo.ver']),
    tablas: tablas([tarea('t1', 'Revisar el informe', { prio: 2, limite: hoy }), tarea('t2', 'Llamar al taller', { col: 'marcha' })]) });
  await page.goto('./');
  const c = page.getByRole('region', { name: 'Mis trabajos' });
  await expect(c).toContainText('Pendiente: 1 · En marcha: 1 · Esperando: 0 · 1 vencido');
  await expect(c.locator('li')).toHaveText(['Llamar al taller', /Revisar el informe · Hoy/]);
  await c.getByRole('button', { name: 'Abrir' }).click();
  const v = page.getByRole('dialog', { name: 'Mis trabajos' });
  await v.getByRole('button', { name: '+ Añadir' }).click();
  const n = page.getByRole('dialog', { name: 'Nuevo' });
  await n.getByLabel('Qué', { exact: true }).fill('Pedir guantes');
  await n.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => sim.find((l) => l.metodo === 'POST' && l.ruta.includes('/rest/v1/mis_tareas'))?.cuerpo).toMatchObject({ titulo: 'Pedir guantes', empresa_id: UNIDAD });
  await expect(v.getByRole('region', { name: 'Pendiente' })).toContainText('Pedir guantes');
  await v.getByRole('button', { name: '«Llamar al taller» a Esperando' }).click();
  await expect(v.getByRole('region', { name: 'Esperando' })).toContainText('Llamar al taller');
  await v.getByRole('region', { name: 'Esperando' }).getByRole('button', { name: /Llamar al taller/ }).first().click();
  await page.getByRole('dialog', { name: 'Cambiar' }).getByRole('button', { name: 'Borrar' }).click();
  await expect(v.getByRole('region', { name: 'Esperando' })).toContainText('Nada.');
  expect(err).toEqual([]);
});

test('quien no tiene nada apuntado ni lleva gente no ve la tarjeta', async ({ page }) => {
  await simular(page, { dentro: true, sesion: sesion(['limpieza.modulo.ver', 'limpieza.trabajo.apuntar']), tablas: tablas() });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Hola/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Mis trabajos' })).toHaveCount(0);
});

test('Mis trabajos en el móvil más estrecho: nada se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await simular(page, { dentro: true, sesion: sesion(['nucleo.persona.ver', 'limpieza.modulo.ver']), tablas: tablas([tarea('t1', 'Revisar el informe', { prio: 2, limite: hoy })]) });
  await page.goto('./');
  await page.getByRole('region', { name: 'Mis trabajos' }).getByRole('button', { name: 'Abrir' }).click();
  await expect(page.getByRole('dialog', { name: 'Mis trabajos' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
});
