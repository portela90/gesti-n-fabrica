// Coladas, trozo 4a: informes (cierre de mes con su cuadre, antes de cerrar, candado, comparar con la fábrica, Excel), movimientos y
// ficha del mes. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const U = 'eeeeeeee-0000-0000-0000-000000000001';
const N1 = 'eeeeeeee-0000-0000-0000-0000000000c1', N2 = 'eeeeeeee-0000-0000-0000-0000000000c2';
const A9 = 'eeeeeeee-0000-0000-0000-0000000000a9', A12 = 'eeeeeeee-0000-0000-0000-0000000000a2';
const AHORA = new Date('2026-11-18T10:00:00');
const PERM = ['coladas.stock.ver', 'coladas.apunte.apuntar', 'coladas.apunte.corregir', 'coladas.colada.editar', 'coladas.ajuste.editar', 'coladas.mes.cerrar', 'coladas.historial.ver', 'coladas.aprobacion.dar'];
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
    activos: [], ajustes: [{ empresa_id: U, modulo: 'coladas', clave: 'granalla', valor: { inicial: 1000, min: 500 } }],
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
    'coladas.horneros_dia': [] as Record<string, unknown>[], 'coladas.recuentos_fisicos': [] as Record<string, unknown>[], 'coladas.precios': [] as Record<string, unknown>[], 'coladas.plan_camiones': [] as Record<string, unknown>[], 'coladas.plan_entradas': [] as Record<string, unknown>[], 'coladas.incidencias': [] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.pedidos': [] as Record<string, unknown>[], 'coladas.aprobaciones': [] as Record<string, unknown>[],
  };
};
const RPC = { guardar_ajuste: () => null, horneros_lista: () => [], cerrar_mes: () => null, reabrir_mes: () => null, poner_motivo: () => null,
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


test('cierre de mes: el cuadre del mes anterior, antes de cerrar y cerrar el mes', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Cierre de mes' }).click();
  const c = page.getByRole('region', { name: 'Cierre de mes' });
  await expect(c.getByLabel('Mes')).toHaveValue('2026-10');
  await expect(c).toContainText('✓ Todo cuadra');
  // inventario 10 + 2 f, consumo 2, ajuste −1 → 9 f
  const fila = c.locator('.col-cierre tbody tr').first();
  await expect(fila).toContainText('Nave Uno');
  await expect(fila.locator('td').nth(3)).toContainText('2 f');
  await expect(fila.locator('td').nth(4)).toContainText('-1 f');
  await expect(fila.locator('td').nth(7)).toContainText('9 f');
  await expect(c).toContainText('✓ cuadra');
  const antes = page.getByRole('region', { name: 'Antes de cerrar' });
  await expect(antes).toContainText('Falta el recuento de cierre en Nave Uno nave');
  await expect(antes).toContainText('Todas las entradas tienen albarán');
  await c.getByRole('button', { name: 'Cerrar el mes' }).click();
  await expect(page.getByText('Octubre de 2026 cerrado')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/cerrar_mes')[0]).toMatchObject({ p_mes: '2026-10' });
  // el Excel del cierre
  const descarga = page.waitForEvent('download');
  await c.getByRole('button', { name: 'Informe de cierre (Excel)' }).click();
  expect((await descarga).suggestedFilename()).toBe('cierre-colada-2026-10.xlsx');
  expect(err).toEqual([]);
});

test('cierre: un mes cerrado se reabre; y el resumen para copiar', async ({ page }) => {
  const t = tablas(); t['coladas.meses_cerrados'] = [{ empresa_id: U, mes: '2026-10', cerrado: '2026-11-02T08:00:00Z', cerrado_por: 'Jefa Prueba' }] as never;
  const sim = await abrir(page, './#/m/coladas/informes', t);
  await page.getByRole('button', { name: 'Cierre de mes' }).click();
  const c = page.getByRole('region', { name: 'Cierre de mes' });
  await expect(c).toContainText('🔒 Octubre de 2026 cerrado el 02/11/2026 por Jefa Prueba');
  await c.getByRole('button', { name: 'Reabrir' }).click();
  expect(cuerpos(sim, 'POST', '/rpc/reabrir_mes')[0]).toMatchObject({ p_mes: '2026-10' });
});

test('comparar con la fábrica: dónde está la diferencia', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Cierre de mes' }).click();
  await page.getByText('Comparar con el cierre de la fábrica').click();
  await page.getByLabel('Final de la fábrica Nave Uno · AlSiNueve').fill('4.200');
  await page.getByRole('button', { name: 'Comparar' }).click();
  await expect(page.getByText('Cifras de la fábrica guardadas')).toBeVisible();
  const v = cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0] as { p_clave: string; p_valor: Record<string, Record<string, { fin: number }>> };
  expect(v.p_clave).toBe('fab');
  expect(v.p_valor['2026-10'][`${N1}|${A9}`]).toEqual({ fin: 4200 });
});

test('movimientos: filtros, consumo por nave y relevo, y la ficha del mes', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Movimientos' }).click();
  const m = page.getByRole('region', { name: 'Consultar movimientos' });
  await m.getByLabel('Tipo').selectOption('C');
  await expect(page.getByRole('region', { name: 'Detalle' })).toContainText('3 apuntes');
  await expect(page.getByRole('region', { name: 'Consumo por nave y relevo' })).toContainText('Mañana');
  // tocar la colada abre su ficha (cotejo, 30/11)
  await page.getByRole('region', { name: 'Detalle' }).getByRole('button', { name: 'COL-1' }).first().click();
  await expect(page.getByRole('dialog', { name: 'COL-1' })).toBeVisible();
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('button', { name: 'Cerrar' }).first().click();
  // la ficha del mes
  await page.getByRole('tab', { name: 'Octubre de 2026' }).click();
  await expect(page.getByRole('region', { name: 'Resumen de octubre de 2026' })).toContainText('✓ cuadra');
  await expect(page.getByRole('region', { name: 'Ajustes de recuento' })).toContainText('Las hojas apuntaron mal el consumo');
  await expect(page.getByRole('region', { name: 'Coladas al final del mes' })).toContainText('COL-1');
  expect(err).toEqual([]);
});

test('a 320 px no se sale nada: cierre, movimientos y ficha del mes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Cierre de mes' }).click();
  await expect(page.getByRole('region', { name: 'Cierre de mes' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  await page.getByRole('tab', { name: 'Octubre de 2026' }).click();
  expect(await desbordes(page)).toEqual([]);
});

test('repaso de la semana: el ajuste sin motivo se arregla aquí', async ({ page }) => {
  const t = tablas(); t['coladas.apuntes'].push(apunte('A', '2026-11-17', { colada_d: 'L1', fardos: 1, kg: 700 }) as never);
  const sim = await abrir(page, './#/m/coladas/informes', t);
  await page.getByRole('button', { name: 'Repaso de la semana' }).click();
  const r = page.getByRole('region', { name: 'Repaso de la semana' });
  await expect(r).toContainText('1 ajuste sin motivo');
  await r.getByRole('button', { name: /COL-1 · 17\/11 · \+1 f/ }).click();
  await page.getByLabel('Motivo').selectOption('colada');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Motivo guardado')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/poner_motivo')[0]).toMatchObject({ p_motivo: 'colada' });
});

test('registro de cambios, informe del año y aluminio por mes', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Registro de cambios' }).click();
  const r = page.getByRole('region', { name: 'Registro de cambios' });
  await expect(r).toContainText('Cambiado: Consumo · COL-1 · Nave Uno · 16/11 mañana');
  await expect(r).toContainText('fardos 3 → 4');
  await expect(r).not.toContainText('Nuevo:');
  await r.getByRole('button', { name: 'Todo' }).click();
  await expect(r).toContainText('directo en la base de datos');
  await r.getByRole('button', { name: 'Ajustes de la app' }).click();
  await expect(r).toContainText('Ajustes de la app: Mínimos');
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: 'Informe del año' }).click();
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar el año en Excel' }).click();
  expect((await descarga).suggestedFilename()).toBe('colada-ano-2026.xlsx');
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: 'Aluminio por mes' }).click();
  await expect(page.getByRole('img', { name: 'Consumo de aluminio por mes' })).toBeVisible();
  expect(err).toEqual([]);
});

test('por aprobar: los ajustes grandes piden el visto bueno', async ({ page }) => {
  const t = tablas(); t.ajustes.push({ empresa_id: U, modulo: 'coladas', clave: 'aprobaciones', valor: { desde: '2026-10-01', ajuste_kg: 500 } } as never);
  const sim = await abrir(page, './#/m/coladas/informes', t);
  await page.getByRole('button', { name: 'Por aprobar' }).click();
  const r = page.getByRole('region', { name: 'Por aprobar' });
  await expect(r).toContainText('Ajuste de −700 kg (1 f) · colada COL-1');
  await r.getByRole('button', { name: 'Rechazar' }).click();
  await r.getByLabel('Por qué no').fill('Cuéntalo otra vez');
  await r.getByRole('button', { name: 'Confirmar rechazo' }).click();
  await expect(page.getByText('Rechazado: queda marcado para corregir')).toBeVisible();
  expect(cuerpos(sim, 'POST', 'v1/aprobaciones')[0]).toMatchObject({ apunte_id: 'ap2', estado: 'no', motivo: 'Cuéntalo otra vez' });
  await expect(r).toContainText('Rechazados: hay que corregir (1)');
  await r.getByRole('button', { name: 'Ya está corregido' }).click();
  await expect(page.getByText('Marcado como corregido')).toBeVisible();
  expect(cuerpos(sim, 'POST', 'v1/aprobaciones')[1]).toMatchObject({ estado: 'corr' });
});

test('a 320 px no se sale nada: repaso, registro, por aprobar y gráficos', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const t = tablas(); t.ajustes.push({ empresa_id: U, modulo: 'coladas', clave: 'aprobaciones', valor: { ajuste_kg: 500 } } as never);
  await abrir(page, './#/m/coladas/informes', t);
  for (const n of ['Repaso de la semana', 'Registro de cambios', 'Por aprobar', 'Aluminio por mes']) {
    await page.getByRole('button', { name: n }).click();
    await expect(page.getByRole('region', { name: n })).toBeVisible();
    expect(await desbordes(page), n).toEqual([]);
    await page.getByRole('button', { name: '← Panel' }).first().click();
  }
});
