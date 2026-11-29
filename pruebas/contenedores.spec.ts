// Almacén → Contenedores (trozo 2d): panel largo × Ø, inventario rápido, cambio en una máquina (con aviso de Ø), ficha e historial,
// y los ajustes del panel. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b5b5b5b5-0000-0000-0000-000000000001';
const F28 = 'b5b5b5b5-0000-0000-0000-0000000000e1', F29 = 'b5b5b5b5-0000-0000-0000-0000000000e2', F23 = 'b5b5b5b5-0000-0000-0000-0000000000e3';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.dotacion.editar'];
const CONF = {
  largos: [{ letra: 'A', mm: 250, color: '#F2E32B', maquinas: [F23] }, { letra: 'D', mm: 470, color: '#F4B223', maquinas: [F28, F29] }],
  diametros: [{ num: '1', d: 60 }, { num: '4', d: 90 }, { num: '5', d: 100 }], tipos: ['A1', 'D4', 'D5'], pegatinas: ['verde', 'naranja', 'roja'], pegatina_retirar: 'roja',
};
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const k = (id: string, codigo: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, codigo, tipo: codigo.split('-')[0], numero: codigo.split('-')[1], estado: 'estanteria',
  maquina_id: null, maquina_desde: null, pegatina: null, grabado: null, notas: null, alta: '2026-11-02', origen: null, ...o });
const tablas = () => ({
  familias: [], articulos: [], almacenes: [], centros: [], proveedores: [], personas: [],
  activos: [{ id: F28, empresa_id: U, codigo: 'F28', nombre: null, centro_id: null, baja: null }, { id: F29, empresa_id: U, codigo: 'F29', nombre: null, centro_id: null, baja: null },
    { id: F23, empresa_id: U, codigo: 'F23', nombre: null, centro_id: null, baja: null }],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'contenedores', valor: CONF }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.fichas': [], 'almacen.stock': [],
  'almacen.movimientos': [], 'almacen.pistones': [{ id: 'p1', empresa_id: U, fecha: '2026-11-20', activo_id: F28, diametro: 'Ø 100', cantidad: 1, motivo: null, destino: null,
    persona_id: null, quien_texto: null, relevo: null, gestor_id: null, nota: null, movimiento_id: null, origen: null, extra: {}, creado: '2026-11-20T10:00:00Z', creado_por: null }],
  'almacen.sap': [], 'almacen.usados': [],
  'almacen.contenedores': [k('k1', 'D5-01', { maquina_id: F29, maquina_desde: '2026-11-10' }), k('k2', 'D5-02', { pegatina: 'verde' }), k('k3', 'D4-01'), k('k4', 'A1-01', { estado: 'taller' })],
  'almacen.contenedor_eventos': [],
  'almacen.contenedor_cambios': [{ id: 'h1', empresa_id: U, fecha: '2026-11-10', maquina_id: F29, puesto_id: 'k1', quitado_id: null, destino: null, persona_id: null, quien_texto: 'Operario 7', creado: '2026-11-10T08:00:00Z' }],
});
const rpc = { cambiar_contenedor: () => null, guardar_ajuste: () => null, evento_contenedor: () => null };
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page) {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc });
  await page.goto('./#/m/almacen/contenedores');
  await page.getByRole('table', { name: 'Contenedores por largo y diámetro' }).waitFor();
  return ll;
}

test('cuentas: dónde está cada uno, por tipo, sin repuesto y los que valen para una máquina', async () => {
  const { cuentaTipo, sinRepuesto, paraMaquina, letraDe, textoTipo } = await import('../src/almacen/contenedores');
  const t = tablas(), D = { lista: t['almacen.contenedores'], cambios: [] } as never;
  expect(cuentaTipo(D, 'D5')).toEqual({ tot: 2, est: 1, maq: 1, tal: 0, rojas: 0 });
  expect(sinRepuesto(CONF, D)).toEqual(['A1']);              // el único A1 está en el taller
  expect(letraDe(CONF, F28)).toBe('D');
  expect(textoTipo(CONF, 'D5')).toBe('D5 · 470 mm · Ø100');
  expect(paraMaquina(CONF, D, F28, 100).map((x) => x.codigo)).toEqual(['D5-02', 'D5-01', 'D4-01']);   // su Ø primero; en la estantería antes que puesto
});

test('panel y cambio en una máquina: propone su largo, avisa del Ø y el quitado va al taller', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await expect(page.getByText('Sin ninguno de repuesto en la estantería: A1.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'D5: 1 en la estantería, 1 puestos, 0 en el taller' })).toBeVisible();
  await page.getByText(/^Qué lleva cada máquina/).click();
  await page.getByRole('button', { name: /F29 · D5-01/ }).click();
  const v = page.getByRole('dialog', { name: 'Cambio de contenedor · F29' });
  await expect(v.getByLabel('Contenedor que se pone').getByRole('option')).toHaveCount(3);   // «Elige…» + D5-02 y D4-01 (el A1 no es de su largo)
  await v.getByLabel('Contenedor que se pone').selectOption('k3');
  await v.getByRole('group', { name: 'El que se quita' }).getByRole('button', { name: 'Al taller' }).click();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/cambiar_contenedor').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/cambiar_contenedor')[0]).toMatchObject({ p: { maquina: F29, poner: 'k3', destino: 'taller' } });
  expect(err).toEqual([]);
});

test('cambio en la F28: avisa si el contenedor no es del Ø del pistón; solo quitar no sale si no tiene ninguno', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Cambio en una máquina' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'F28' }).click();
  const v = page.getByRole('dialog', { name: 'Cambio de contenedor · F28' });
  await expect(v.getByText(/pistón Ø100/)).toBeVisible();
  await v.getByLabel('Contenedor que se pone').selectOption('k3');
  await expect(v.getByText('Ojo: el D4-01 es Ø90 y la máquina lleva pistón Ø100.')).toBeVisible();
  await expect(v.getByRole('button', { name: /Solo quitar/ })).toHaveCount(0);
});

test('inventario rápido y ficha con su historial', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Inventario rápido' }).click();
  const v = page.getByRole('dialog', { name: 'Inventario rápido de contenedores' });
  await v.getByRole('group', { name: 'Tipo' }).getByRole('button', { name: 'D5' }).click();
  await expect(v.getByRole('button', { name: 'D5-01' })).toBeDisabled();
  await v.getByRole('button', { name: 'D5-03' }).click();
  await v.getByRole('button', { name: 'D5-04' }).click();
  await v.getByRole('button', { name: 'Dar de alta' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/contenedores').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/contenedores')[0]).toEqual([
    expect.objectContaining({ codigo: 'D5-03', tipo: 'D5', numero: '03' }), expect.objectContaining({ codigo: 'D5-04', tipo: 'D5', numero: '04' })]);
  await page.getByText(/^Todos los contenedores/).click();
  await page.getByLabel('Buscar contenedor').fill('f29');
  await page.getByRole('button', { name: /^D5-01/ }).click();
  const f = page.getByRole('dialog', { name: 'Contenedor D5-01' });
  await expect(f.getByText(/Puesto en la F29 desde el 10\/11/)).toBeVisible();
  await expect(f.getByText(/puesto en la F29 · Operario 7/)).toBeVisible();
  await f.getByRole('group', { name: 'Pegatina' }).getByRole('button', { name: 'Naranja' }).click();
  await f.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor')[0]).toMatchObject({ p: { accion: 'pegatina', contenedor: 'k1', pegatina: 'naranja' } });
  expect(llamadas(ll, 'PATCH', '/rest/v1/contenedores')[0]).toMatchObject({ codigo: 'D5-01' });
  expect(llamadas(ll, 'PATCH', '/rest/v1/contenedores')[0]).not.toHaveProperty('estado');   // puesto: el estado no se toca
  expect(err).toEqual([]);
});

test('ajustes de contenedores: los largos con sus máquinas, Ø y tipos', async ({ page }) => {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc });
  await page.goto('./#/m/almacen/ajustes');
  const s = page.getByRole('region', { name: 'Contenedores' });
  await s.getByRole('button', { name: /Máquinas: F23/ }).click();
  await s.getByRole('group', { name: 'Máquinas del largo A' }).getByRole('button', { name: 'F28' }).click();
  await s.getByLabel(/Tipos que existen/).fill('a1 D4, d5 E5');
  await s.getByRole('button', { name: 'Guardar los ajustes de contenedores' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'contenedores', p_valor: { tipos: ['A1', 'D4', 'D5', 'E5'],
    largos: [{ letra: 'A', maquinas: [F23, F28] }, { letra: 'D' }], diametros: [{ num: '1', d: 60 }, { num: '4', d: 90 }, { num: '5', d: 100 }] } });
});

test('Contenedores en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  expect(await desbordes(page), 'panel').toEqual([]);
  await page.getByText(/^Qué lleva cada máquina/).click();
  expect(await desbordes(page), 'máquinas').toEqual([]);
  await page.getByRole('button', { name: /F29 · D5-01/ }).click();
  expect(await desbordes(page), 'cambio').toEqual([]);
});

test('pegatina roja: pregunta si se puede ampliar; para el taller, mandar y vuelve ampliado con código nuevo', async ({ page }) => {
  const err = vigilar(page);
  const t = tablas();
  t['almacen.contenedores'].push(k('k5', 'D4-03', { pegatina: 'roja' }), k('k6', 'D4-02', { estado: 'taller', pegatina: 'roja' }));
  const ll = await simular(page, { dentro: true, sesion, tablas: t, rpc });
  await page.goto('./#/m/almacen/contenedores');
  // D4: el D4-03 rojo no cuenta como repuesto (queda el D4-01)
  await expect(page.getByRole('cell', { name: /^D4: 1 en la estantería, 0 puestos, 1 en el taller, 1 para el taller/ })).toBeVisible();
  await page.getByRole('button', { name: /1 para mandar al taller a ampliar/ }).click();
  await page.getByRole('button', { name: 'Mandar al taller', exact: true }).click();
  const v = page.getByRole('dialog', { name: 'Mandar al taller a ampliar' });
  await v.getByLabel('Nº albarán (opcional)').fill('E-9');
  await v.getByRole('button', { name: 'Mandar (1)' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor')[0]).toMatchObject({ p: { accion: 'enviar', contenedores: ['k5'], albaran: 'E-9' } });
  // el D4-02 vuelve ampliado: propone D5 y el siguiente número libre (D5-03)
  await page.locator('.fila', { hasText: 'D4-02' }).getByRole('button', { name: 'Ha vuelto' }).click();
  const w = page.getByRole('dialog', { name: 'Ha vuelto del taller: D4-02' });
  await expect(w.getByLabel('Ahora es')).toHaveValue('D5');
  await expect(w.getByLabel('Número que se le graba')).toHaveValue('03');
  await expect(w.getByText(/Pasará a ser el D5-03/)).toBeVisible();
  await w.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor').length).toBe(2);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor')[1]).toMatchObject({ p: { accion: 'vuelta', contenedor: 'k6', ampliado: true, tipo: 'D5', numero: '03' } });
  expect(err).toEqual([]);
});

test('poner la roja a uno de la estantería: pide si se puede ampliar; filtrar por pegatina', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByText(/^Todos los contenedores/).click();
  await page.getByRole('group', { name: 'Filtrar por pegatina' }).getByRole('button', { name: /^Verde \(1\)/ }).click();
  await expect(page.getByRole('button', { name: /^D5-02/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^D4-01/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^D5-02/ }).click();
  const f = page.getByRole('dialog', { name: 'Contenedor D5-02' });
  await f.getByRole('group', { name: 'Pegatina' }).getByRole('button', { name: 'Roja' }).click();
  await f.getByRole('button', { name: 'Guardar' }).click();
  await expect(f).toBeVisible();                                   // falta decir si se puede ampliar
  await f.getByRole('group', { name: 'Se puede ampliar' }).getByRole('button', { name: /No: de baja/ }).click();
  await f.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/evento_contenedor')[0]).toMatchObject({ p: { accion: 'pegatina', contenedor: 'k2', pegatina: 'roja', ampliar: false } });
});
