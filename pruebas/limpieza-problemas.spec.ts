// Limpieza, parte 8 del cotejo: problemas que se repiten (el encargado los ve sin gestionarlos, fotos de cada vez, ver los cerrados y
// reabrir, el aviso en «Hoy del equipo») y abrir un trabajo sin conexión. Unidades, personas y máquinas inventadas.
import { test, expect } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const UNIDAD = '38383838-0000-0000-0000-000000000001';
const LEO = '38383838-0000-0000-0000-0000000000f1';
const hoy = new Date().toLocaleDateString('sv-SE');
const ADMIN = ['nucleo.persona.ver', 'limpieza.modulo.ver', 'limpieza.trabajo.ver', 'limpieza.trabajo.apuntar', 'limpieza.incidencia.editar'];
const ENCARGADO = ['nucleo.persona.ver', 'limpieza.modulo.ver', 'limpieza.trabajo.ver', 'limpieza.trabajo.apuntar', 'limpieza.trabajo.corregir', 'limpieza.trabajo.repartir'];
const OPERARIO = ['limpieza.modulo.ver', 'limpieza.trabajo.apuntar'];
const sesion = (permisos: string[]) => ({
  usuario: { id: USUARIO.id, nombre: 'Eva Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-p', nombre: 'Unidad P', modulos: ['limpieza'], permisos }],
});
const tablas = () => ({
  usuarios: [{ id: USUARIO.id, nombre: 'Eva Prueba', persona_id: LEO }],
  personas: [{ id: LEO, empresa_id: UNIDAD, nombre: 'Leo Prueba', baja: null }],
  activos: [{ id: 'a7', empresa_id: UNIDAD, codigo: 'M7', nombre: null, baja: null }],
  incidencias: [] as Record<string, unknown>[],
});
const abierto = (gestiona: boolean) => ({ id: 'p1', tema: 'Aceite', lugar: 'M7', lugar_clave: 'M7', estado: 'pendiente', primera: hoy, ultima: hoy, reabierto: 0, gestiona,
  casos: [{ caso: 'c1', fecha: hoy, titulo: 'Derrame de aceite', quien: 'Leo Prueba', fotos: [`${UNIDAD}/trabajos/c1/1.jpg`, `${UNIDAD}/trabajos/c1/2.jpg`] },
    { caso: 'c2', fecha: hoy, titulo: 'Mancha de aceite', quien: 'Leo Prueba', fotos: [] }], notas: [] });
const cerrado = { ...abierto(true), id: 'p2', tema: 'Agua', lugar: 'Pasillo', lugar_clave: 'Pasillo', estado: 'solucionado',
  notas: [{ texto: 'Arreglada la tubería', estado: 'solucionado', creado: `${hoy}T09:00:00Z`, quien: 'Eva Prueba' }] };
const rpc = (gestiona = true) => ({
  problemas_lista: (b: Record<string, unknown>) => (b.p_cerrados ? [abierto(gestiona), cerrado] : [abierto(gestiona)]),
  problema_estado: () => null, problema_quitar: () => null, mi_dia: () => [], puntos: () => [],
});

test('el encargado ve los problemas que se repiten, con las fotos de cada vez, pero no los gestiona', async ({ page }) => {
  const errores = vigilar(page);
  await simular(page, { dentro: true, sesion: sesion(ENCARGADO), tablas: tablas(), rpc: rpc(false) });
  await page.goto('./#/m/limpieza/incidencias');
  await page.locator('.fila', { hasText: 'Aceite en M7' }).click();
  const v = page.getByRole('dialog', { name: 'Aceite en M7' });
  await expect(v.locator('.fila-caso b')).toHaveText(['Derrame de aceite', 'Mancha de aceite']);
  await expect(v.locator('.fila-caso', { hasText: 'Derrame' }).locator('.fotos-mini > *')).toHaveCount(2);
  await expect(v.getByText('Los gestiona el administrador.')).toBeVisible();
  await expect(v.getByRole('button', { name: 'No es lo mismo' })).toHaveCount(0);
  await expect(v.getByRole('button', { name: 'Solucionado' })).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('el operario no ve los problemas que se repiten', async ({ page }) => {
  await simular(page, { dentro: true, sesion: sesion(OPERARIO), tablas: tablas(),
    rpc: { ...rpc(), problemas_lista: () => { throw new Error('NO_PERMISO'); } } });
  await page.goto('./#/m/limpieza/incidencias');
  await expect(page.getByText('Aquí ves las incidencias que has abierto tú')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Problemas que se repiten' })).toHaveCount(0);
});

test('el administrador: ver también los cerrados y reabrir uno con nota', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(ADMIN), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza/incidencias');
  await expect(page.locator('.fila', { hasText: 'Aceite en M7' })).toBeVisible();
  await expect(page.locator('.fila', { hasText: 'Agua en Pasillo' })).toHaveCount(0);
  await page.getByLabel('Ver también los cerrados').check();
  await page.locator('.fila', { hasText: 'Agua en Pasillo' }).click();
  const v = page.getByRole('dialog', { name: 'Agua en Pasillo' });
  await expect(v.locator('.seguimiento')).toContainText('Arreglada la tubería');
  await expect(v.getByRole('button', { name: 'No es lo mismo' })).toHaveCount(0);   // cerrado: ya no se quitan casos
  await v.getByLabel('Nota').fill('Vuelve a gotear');
  await v.getByRole('button', { name: 'Reabrir' }).click();
  await expect.poll(() => sim.find((l) => l.ruta.includes('/rpc/problema_estado'))?.cuerpo).toEqual({ p_id: 'p2', p_estado: 'pendiente', p_nota: 'Vuelve a gotear' });
  expect(sim.some((l) => l.ruta.includes('/rpc/problemas_lista') && (l.cuerpo as Record<string, unknown>).p_cerrados === true)).toBe(true);
});

test('«Hoy del equipo»: el aviso de problemas que se repiten lleva a Incidencias', async ({ page }) => {
  await simular(page, { dentro: true, sesion: sesion(ENCARGADO), tablas: tablas(), rpc: rpc(false) });
  await page.goto('./#/m/limpieza');
  const a = page.locator('.problemas-repetidos');
  await expect(a).toContainText('Problemas que se repiten (1)');
  await expect(a).toContainText('Aceite en M7');
  await a.click();
  await expect(page).toHaveURL(/#\/m\/limpieza\/incidencias/);
});

test('abrir un trabajo sin conexión: sale ya en la lista y se manda solo al volver la red, con el mismo id', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(OPERARIO), tablas: tablas(), rpc: {
    mi_dia: () => [], puntos: () => [], crear_trabajo: (b: Record<string, unknown>) => b.p_id,
    habituales_para_mi: () => [{ id: 'h1', titulo: 'Cambiar taladrina', descripcion: null, grupo: null, lugar: null, minutos_est: 15, maquina: 'M7' }] } });
  await page.goto('./#/m/limpieza');
  await page.route('**/rest/v1/rpc/crear_trabajo', (r) => r.abort('internetdisconnected'));
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  await page.locator('.fila', { hasText: 'Cambiar taladrina' }).click();
  await expect(page.getByRole('dialog', { name: 'Cambiar taladrina' })).toBeVisible();   // se abre aunque no haya red
  await expect(page.getByRole('status').filter({ hasText: '1 cosa por enviar' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.locator('.fila', { hasText: 'Cambiar taladrina' })).toBeVisible();
  // vuelve la red
  await page.unroute('**/rest/v1/rpc/crear_trabajo');
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(page.getByText('por enviar')).toHaveCount(0);
  const llamadas = sim.filter((l) => l.ruta.includes('/rpc/crear_trabajo')).map((l) => l.cuerpo as Record<string, unknown>);
  expect(llamadas.at(-1)).toMatchObject({ p_empresa: UNIDAD, p_fecha: hoy, p_tarea: 'h1' });
  expect(String(llamadas.at(-1)!.p_id)).toMatch(/^[0-9a-f-]{36}$/);
  expect(new Set(llamadas.map((c) => c.p_id)).size).toBe(1);   // el mismo id: si llega dos veces, no se repite
});

test('problemas en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await simular(page, { dentro: true, sesion: sesion(ADMIN), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza/incidencias');
  await page.locator('.fila', { hasText: 'Aceite en M7' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'No es lo mismo' }).first().click();
  expect(await desbordes(page), 'detalle').toEqual([]);
});
