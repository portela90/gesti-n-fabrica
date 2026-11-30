// Coladas, trozo 5a: precios del aluminio (heredados del mes anterior, el general), nº de pedido, precio para el cierre, valoración del
// cierre, el precio en la entrada y los proveedores de aluminio. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const U = 'eeeeeeee-0000-0000-0000-000000000001';
const N1 = 'eeeeeeee-0000-0000-0000-0000000000c1', N2 = 'eeeeeeee-0000-0000-0000-0000000000c2';
const A9 = 'eeeeeeee-0000-0000-0000-0000000000a9', A12 = 'eeeeeeee-0000-0000-0000-0000000000a2';
const AHORA = new Date('2026-11-18T10:00:00');
const PERM = ['coladas.stock.ver', 'coladas.apunte.apuntar', 'coladas.apunte.corregir', 'coladas.colada.editar', 'coladas.ajuste.editar', 'coladas.mes.cerrar', 'coladas.historial.ver', 'coladas.aprobacion.dar', 'coladas.precio.ver', 'coladas.precio.editar'];
const sesion = { usuario: { id: USUARIO.id, nombre: 'Jefa Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-e', nombre: 'Fábrica E', modulos: ['coladas'], permisos: PERM }] };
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
    proveedores: [{ id: 'PR1', empresa_id: U, nombre: 'Aluminios Inventados' }],
    activos: [], ajustes: [{ empresa_id: U, modulo: 'coladas', clave: 'granalla', valor: { inicial: 1000, min: 500 } }, { empresa_id: U, modulo: 'coladas', clave: 'proveedores', valor: ['PR1'] }],
    'coladas.aleaciones': [{ id: A9, empresa_id: U, codigo: 'AL-9', nombre: 'AlSiNueve', color: '#a6b0b8', palabras: [], orden: 1, baja: null },
      { id: A12, empresa_id: U, codigo: 'AL-12', nombre: 'AlSiDoce', color: '#63a6dc', palabras: [], orden: 2, baja: null }],
    'coladas.coladas': [colada('L1', 'COL-1', { fardos_ini: 10, kg_ini: 7000, entrada: '2026-09-20' }), colada('L2', 'COL-2', { externo: true, entrada: '2026-11-05' }),
      colada('L3', 'COL-SIN', { sin_albaran: true, entrada: '2026-11-15' }), colada('L4', 'COL-ACABADA', { fardos_ini: 2, kg_ini: 1400, entrada: '2026-10-01' })],
    'coladas.apuntes': [
      apunte('C', '2026-10-05', { turno_id: 'M', colada_o: 'L1', fardos: 2 }),
      apunte('A', '2026-10-06', { colada_o: 'L1', fardos: 1, kg: 700, nota: 'Recuento diario: faltan 1 f', extra: { mot: 'con' } }),
      apunte('G', '2026-10-07', { turno_id: 'M', kg: -30, centro_id: N1 }),
      apunte('E', '2026-11-05', { colada_d: 'L2', fardos: 20, kg: 14000, albaran: 'AB-2', foto: `${U}/albaranes/f2.jpg`, extra: { pb: 1 } }),
      apunte('E', '2026-11-15', { colada_d: 'L3', fardos: 10, kg: 7000, sin_albaran: true, extra: { ke: 1, np: 1 } }),
      apunte('C', '2026-11-16', { turno_id: 'M', colada_o: 'L1', fardos: 3 }),
      apunte('C', '2026-11-16', { turno_id: 'T', colada_o: 'L4', fardos: 2 }),
    ],
    'coladas.meses_cerrados': [], 'coladas.maquinas_eventos': [] as Record<string, unknown>[], 'coladas.paros': [] as Record<string, unknown>[],
    'coladas.recuentos': [] as Record<string, unknown>[], 'coladas.horneros': [] as Record<string, unknown>[], 'coladas.horneros_semana': [] as Record<string, unknown>[],
    'coladas.horneros_dia': [] as Record<string, unknown>[], 'coladas.recuentos_fisicos': [] as Record<string, unknown>[], 'coladas.precios': [{ empresa_id: U, mes: '2026-09', proveedor_id: 'PR1', aleacion_id: A9, eur_t: 2800 }, { empresa_id: U, mes: '2026-10', proveedor_id: null, aleacion_id: A12, eur_t: 2950 }] as Record<string, unknown>[], 'coladas.plan_camiones': [] as Record<string, unknown>[], 'coladas.plan_entradas': [] as Record<string, unknown>[], 'coladas.incidencias': [] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.pedidos': [{ empresa_id: U, mes: '2026-11', proveedor_id: 'PR1', numero: '4500999' }] as Record<string, unknown>[], 'coladas.aprobaciones': [] as Record<string, unknown>[],
  };
};
const RPC = { poner_precio: () => null, poner_pedido: () => null, guardar_ajuste: () => null, horneros_lista: () => [], cerrar_mes: () => null, reabrir_mes: () => null, poner_motivo: () => null,
  aprobaciones_lista: (_: unknown, t: Record<string, Record<string, unknown>[]>) => (t['coladas.aprobaciones'] ?? []).map((a) => ({ ...a, por: 'Jefa Prueba', creado: '2026-11-18T09:00:00Z' })),
  registro: () => [
    { id: 2, en: '2026-11-17T10:15:00Z', tabla: 'apuntes', accion: 'cambiar', antes: { tipo: 'C', fecha: '2026-11-16', turno_id: 'M', colada_o: 'L1', fardos: 3 }, despues: { tipo: 'C', fecha: '2026-11-16', turno_id: 'M', colada_o: 'L1', fardos: 4 }, quien: 'Jefa Prueba' },
    { id: 1, en: '2026-11-16T08:00:00Z', tabla: 'apuntes', accion: 'crear', antes: null, despues: { tipo: 'C', fecha: '2026-11-16', colada_o: 'L1', fardos: 3 }, quien: null },
    { id: 3, en: '2026-11-15T08:00:00Z', tabla: 'ajustes', accion: 'cambiar', antes: { clave: 'minimos' }, despues: { clave: 'minimos', modulo: 'coladas' }, quien: 'Jefa Prueba' }] };
const cuerpos = (sim: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta)).map((l) => l.cuerpo as Record<string, unknown>);
async function abrir(page: Page, ruta: string, t = tablas()) {
  page.on('dialog', (d) => d.accept());
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: t, rpc: RPC });
  await page.goto(ruta);
  return sim;
}



test('precios: el del mes anterior en gris, poner uno nuevo, el pedido y el precio para el cierre', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/precios');
  const r = page.getByRole('region', { name: 'Precios del aluminio' });
  await expect(r.getByLabel('Mes')).toHaveValue('2026-11');
  const c = r.getByLabel('Aluminios Inventados AlSiNueve €/kg');
  await expect(c).toHaveAttribute('placeholder', '2,800 (sep)');
  await expect(r.getByLabel('Otros AlSiDoce €/kg')).toHaveAttribute('placeholder', '2,950 (oct)');
  await expect(r.getByLabel('Nº de pedido de Aluminios Inventados')).toHaveValue('4500999');
  await c.fill('2,7875'); await c.blur();
  await expect(page.getByText('Precio guardado')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/poner_precio')[0]).toMatchObject({ p_mes: '2026-11', p_proveedor: 'PR1', p_aleacion: A9, p_eur_t: 2787.5 });
  const p = r.getByLabel('Nº de pedido de Aluminios Inventados');
  await p.fill('4501000'); await p.blur();
  await expect(page.getByText('Pedido guardado')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/poner_pedido')[0]).toMatchObject({ p_mes: '2026-11', p_proveedor: 'PR1', p_numero: '4501000' });
  await expect(page.getByRole('region', { name: 'Precio para el cierre' })).toContainText('sin entradas: media de la tarifa');
  expect(err).toEqual([]);
});

test('cierre: la valoración al precio del mes, también en el resumen', async ({ page }) => {
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Cierre de mes' }).click();
  const c = page.getByRole('region', { name: 'Cierre de mes' });
  await expect(c).toContainText('Al precio del mes: AlSiNueve 2,800 €/kg');
  // consumo de octubre: 2 f de COL-1 (700 kg/f) = 1.400 kg × 2,8 €/kg
  await expect(c.locator('.col-val tbody tr').first().locator('td').nth(3)).toHaveText('3920,00 €');
});

test('entrada: el precio del proveedor y el importe', async ({ page }) => {
  await abrir(page, './#/m/coladas/entrada');
  const f = page.getByRole('region', { name: 'Registrar entrada' });
  await expect(f.getByLabel('Proveedor').locator('option')).toHaveCount(2);
  await f.getByLabel('Proveedor').selectOption('PR1');
  await f.getByRole('group', { name: 'Aleación' }).getByRole('button', { name: 'AlSiNueve' }).click();
  await f.getByLabel('Kilos', { exact: true }).fill('25000');
  await expect(f).toContainText('Precio Aluminios Inventados AlSiNueve: 2,800 €/kg (de septiembre de 2026) · importe 70.000,00 €');
});

test('ajustes: los proveedores de aluminio; y a 320 px no se sale nada', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const sim = await abrir(page, './#/m/coladas/ajustes');
  const r = page.getByRole('region', { name: 'Proveedores de aluminio' });
  await expect(r.getByRole('checkbox', { name: 'Aluminios Inventados' })).toBeChecked();
  await r.getByRole('button', { name: 'Guardar los proveedores' }).click();
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'proveedores', p_valor: ['PR1'] });
  await page.goto('./#/m/coladas/precios');
  await expect(page.getByRole('region', { name: 'Precios del aluminio' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  await page.goto('./#/m/coladas/informes');
  await page.getByRole('button', { name: 'Cierre de mes' }).click();
  await expect(page.getByRole('region', { name: 'Cierre de mes' })).toContainText('Valoración');
  expect(await desbordes(page)).toEqual([]);
});
