// Coladas, tanda 5b: el plan del mes (calendario de camiones, contratados, calendario de entradas, «Ha llegado», plan automático, días de
// trabajo, consumo previsto, pedido para el mes siguiente y proyección). Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const U = 'eeeeeeee-0000-0000-0000-000000000001';
const N1 = 'eeeeeeee-0000-0000-0000-0000000000c1', N2 = 'eeeeeeee-0000-0000-0000-0000000000c2';
const A9 = 'eeeeeeee-0000-0000-0000-0000000000a9', A12 = 'eeeeeeee-0000-0000-0000-0000000000a2';
const AHORA = new Date('2026-11-18T10:00:00');
const PERM = ['coladas.stock.ver', 'coladas.apunte.apuntar', 'coladas.apunte.corregir', 'coladas.colada.editar', 'coladas.ajuste.editar', 'coladas.mes.cerrar', 'coladas.historial.ver', 'coladas.aprobacion.dar', 'coladas.precio.ver', 'coladas.precio.editar', 'coladas.plan.editar'];
const sesion = { usuario: { id: USUARIO.id, nombre: 'Jefa Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-e', nombre: 'Fábrica E', modulos: ['coladas'], permisos: PERM }] };
const colada = (id: string, nombre: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, nombre, aleacion_id: A9, centro_id: N1, externo: false, proveedor_id: null,
  albaran: null, entrada: '2026-11-01', fardos_ini: 0, kg_ini: 0, obs: null, sin_albaran: false, extra: {}, origen: null, ...o });
let n = 0;
const apunte = (tipo: string, fecha: string, o: Record<string, unknown> = {}) => ({ id: `ap${++n}`, empresa_id: U, tipo, fecha, turno_id: null, colada_o: null, colada_d: null,
  fardos: null, kg: null, centro_id: null, aleacion_id: null, nota: null, albaran: null, proveedor_id: null, foto: null, kg_bascula: null, historico: false, es_ajuste: false,
  sin_albaran: false, editado: null, orden: n, extra: {}, origen: null, ...o });
const ent = (id: string, fecha: string, centro: string | null, al: string | null, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, fecha, centro_id: centro, aleacion_id: al, fardos: 37, tipo: 'C', proveedor_id: null,
  extra: false, auto: false, rec_fecha: null, rec_colada: null, rec_centro: null, rec_aleacion: null, rec_parte: false, ...o });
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
    'coladas.horneros_dia': [] as Record<string, unknown>[], 'coladas.recuentos_fisicos': [] as Record<string, unknown>[], 'coladas.precios': [{ empresa_id: U, mes: '2026-09', proveedor_id: 'PR1', aleacion_id: A9, eur_t: 2800 }, { empresa_id: U, mes: '2026-10', proveedor_id: null, aleacion_id: A12, eur_t: 2950 }] as Record<string, unknown>[], 'coladas.plan_camiones': [{ id: 'PC1', empresa_id: U, mes: '2026-11', proveedor_id: 'PR1', aleacion_id: A9, camiones: 4, orden: 1 }] as Record<string, unknown>[],
    'coladas.plan_entradas': [ent('E1', '2026-11-20', N1, A9, { proveedor_id: 'PR1' }), ent('E2', '2026-11-24', null, null), ent('E3', '2026-11-10', N1, A9, { rec_fecha: '2026-11-10', rec_colada: 'L1', rec_centro: N1, rec_aleacion: A9 })] as Record<string, unknown>[], 'coladas.incidencias': [] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.pedidos': [{ empresa_id: U, mes: '2026-11', proveedor_id: 'PR1', numero: '4500999' }] as Record<string, unknown>[], 'coladas.aprobaciones': [] as Record<string, unknown>[],
  };
};
const RPC = { marcar_plan: () => null, registrar_entrada: () => 'NUEVA', poner_precio: () => null, poner_pedido: () => null, guardar_ajuste: () => null, horneros_lista: () => [], cerrar_mes: () => null, reabrir_mes: () => null, poner_motivo: () => null,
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




test('plan: el calendario de camiones, mover uno de día y el pincel de proveedor', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/plan');
  await expect(page.getByLabel('Mes del plan')).toHaveValue('2026-11');
  await page.getByRole('button', { name: 'Calendario de camiones' }).click();
  const c = page.getByRole('region', { name: 'Calendario de camiones' });
  await expect(c).toContainText('3 de 4 camiones colocados');
  await c.getByRole('button', { name: 'Camión de Aluminios Inventados · 37 f' }).click();
  const v = page.getByRole('dialog', { name: 'Camión de Aluminios Inventados' });
  await v.getByLabel('Día').fill('2026-11-23');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Camión movido: lun 23/11 · Nave Uno · AlSiNueve')).toBeVisible();
  expect(cuerpos(sim, 'PATCH', '/plan_entradas')[0]).toMatchObject({ fecha: '2026-11-23', centro_id: N1, aleacion_id: A9, proveedor_id: 'PR1' });
  await expect(c.getByRole('button', { name: /Camión · 37 f · ya ha llegado/ })).toBeVisible();
  expect(err).toEqual([]);
});

test('plan: camiones contratados, la nave en la que descarga y el pedido del mes siguiente', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/plan');
  await page.getByRole('button', { name: 'Camiones contratados' }).click();
  const r = page.getByRole('region', { name: 'Camiones contratados' });
  await expect(r).toContainText('4 camiones · 100 Ton');
  await r.getByLabel('Dónde descarga Aluminios Inventados').selectOption(N2);
  await expect(page.getByText('Aluminios Inventados: solo descarga en Nave Dos')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'nave_proveedor', p_valor: { PR1: N2 } });
  await r.getByLabel('Proveedor').selectOption('PR1'); await r.getByLabel('Aleación').selectOption(A12); await r.getByLabel('Camiones', { exact: true }).fill('2');
  await r.getByRole('button', { name: 'Añadir al plan' }).click();
  await expect(page.getByText('Añadido')).toBeVisible();
  expect(cuerpos(sim, 'POST', 'v1/plan_camiones')[0]).toMatchObject({ mes: '2026-11', proveedor_id: 'PR1', aleacion_id: A12, camiones: 2 });
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: 'Pedido para diciembre de 2026' }).click();
  const p = page.getByRole('region', { name: 'Pedido para diciembre de 2026' });
  await expect(p.locator('tbody tr').first()).toContainText('Nave Uno');
  await p.getByRole('button', { name: 'Pasar a camiones contratados de diciembre de 2026' }).click();
  await expect(page.getByText('Pedido pasado a diciembre de 2026')).toBeVisible();
});

test('plan: «Ha llegado» abre la entrada con el camión y al registrarla queda recibido', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/plan');
  await page.getByRole('button', { name: 'Calendario de entradas' }).click();
  const r = page.getByRole('region', { name: 'Calendario de entradas' });
  await r.getByRole('button', { name: 'Ha llegado' }).first().click();
  await expect(page.getByText('Camión previsto del 20/11 para Nave Uno · AlSiNueve (37 f).')).toBeVisible();
  const f = page.getByRole('region', { name: 'Registrar entrada' });
  await expect(f.getByLabel('Fardos', { exact: true })).toHaveValue('37');
  await f.getByLabel('Nº de colada').fill('C30'); await f.getByLabel('Kilos', { exact: true }).fill('25000');
  await f.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(page.getByText('Entrada registrada y camión del plan marcado como recibido')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/marcar_plan')[0]).toMatchObject({ p_entrada: 'E1', p_rec: { colada: 'NUEVA', fecha: '2026-11-18', centro: N1, aleacion: A9 } });
});

test('plan automático, días de trabajo y consumo previsto', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/plan');
  await page.getByRole('button', { name: 'Calendario de entradas' }).click();
  await page.getByRole('button', { name: 'Completar plan automáticamente' }).click();
  const v = page.getByRole('dialog', { name: 'Completar el plan · noviembre de 2026' });
  await expect(v).toContainText('Se respeta todo lo que ya tienes colocado.');
  await v.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: 'Días de trabajo' }).click();
  await page.getByRole('button', { name: '19/11/2026: 3 relevos' }).click();
  await expect(page.getByText('19/11/2026: sin noche')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'calendario', p_valor: { '2026-11-19': 2 } });
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: 'Consumo previsto por día' }).click();
  const c = page.getByLabel('Fardos al día Nave Uno · AlSiNueve');
  await c.fill('6'); await c.blur();
  await expect(page.getByText('Guardado')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[1]).toMatchObject({ p_clave: 'plan_consumo', p_valor: { '2026-11': { [`${N1}|${A9}`]: 6 } } });
});

test('a 320 px no se sale nada: calendario de camiones, entradas, contratados y pedido', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page, './#/m/coladas/plan');
  for (const n of ['Calendario de camiones', 'Calendario de entradas', 'Camiones contratados', 'Pedido para diciembre de 2026', 'Días de trabajo']) {
    await page.getByRole('button', { name: n }).click();
    await expect(page.getByRole('region', { name: n })).toBeVisible();
    expect(await desbordes(page), n).toEqual([]);
    await page.getByRole('button', { name: '← Panel' }).first().click();
  }
});
