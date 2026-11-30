// Coladas, tanda 6b: la campana de avisos, las reglas automáticas y el generador de informes. Todo inventado.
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
    'coladas.coladas': [colada('L1', 'COL-1', { fardos_ini: 10, kg_ini: 7000, entrada: '2026-09-20', proveedor_id: 'PR1' }), colada('L2', 'COL-2', { externo: true, entrada: '2026-11-05', proveedor_id: 'PR1' }),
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
    'coladas.plan_entradas': [ent('E1', '2026-11-20', N1, A9, { proveedor_id: 'PR1' }), ent('E2', '2026-11-24', null, null), ent('E3', '2026-11-10', N1, A9, { rec_fecha: '2026-11-10', rec_colada: 'L1', rec_centro: N1, rec_aleacion: A9 })] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.incidencias': [
      { id: 'I1', empresa_id: U, fecha: '2026-11-10', colada_id: 'L1', colada: 'COL-1', centro_id: N1, aleacion_id: A9, proveedor_id: 'PR1', tipo: 'Mojados o con humedad', estado: 'abierta', fardos: 2, kg: null, nota: 'con agua', foto: null, por: 'Jefa Prueba', f_reclamada: null, f_cerrada: null, creado: '2026-11-10T08:00:00Z' },
      { id: 'I2', empresa_id: U, fecha: '2026-10-02', colada_id: 'L4', colada: 'COL-ACABADA', centro_id: N1, aleacion_id: A9, proveedor_id: 'PR1', tipo: 'Faltan fardos', estado: 'cerrada', fardos: 1, kg: null, nota: null, foto: null, por: null, f_reclamada: '2026-10-03', f_cerrada: '2026-10-09', creado: '2026-10-02T08:00:00Z' },
    ] as Record<string, unknown>[], 'coladas.pedidos': [{ empresa_id: U, mes: '2026-11', proveedor_id: 'PR1', numero: '4500999' }] as Record<string, unknown>[], 'coladas.aprobaciones': [] as Record<string, unknown>[],
  };
};
const RPC = { marcar_plan: () => null, poner_certificado: () => null, publicar_produccion: () => null, registrar_entrada: () => 'NUEVA', poner_precio: () => null, poner_pedido: () => null, guardar_ajuste: () => null, horneros_lista: () => [], cerrar_mes: () => null, reabrir_mes: () => null, poner_motivo: () => null,
  aprobaciones_lista: (_: unknown, t: Record<string, Record<string, unknown>[]>) => (t['coladas.aprobaciones'] ?? []).map((a) => ({ ...a, por: 'Jefa Prueba', creado: '2026-11-18T09:00:00Z' })),
  registro: () => [
    { id: 2, en: '2026-11-17T10:15:00Z', tabla: 'apuntes', accion: 'cambiar', antes: { tipo: 'C', fecha: '2026-11-16', turno_id: 'M', colada_o: 'L1', fardos: 3 }, despues: { tipo: 'C', fecha: '2026-11-16', turno_id: 'M', colada_o: 'L1', fardos: 4 }, quien: 'Jefa Prueba' },
    { id: 1, en: '2026-11-16T08:00:00Z', tabla: 'apuntes', accion: 'crear', antes: null, despues: { tipo: 'C', fecha: '2026-11-16', colada_o: 'L1', fardos: 3 }, quien: null },
    { id: 3, en: '2026-11-15T08:00:00Z', tabla: 'ajustes', accion: 'cambiar', antes: { clave: 'minimos' }, despues: { clave: 'minimos', modulo: 'coladas' }, quien: 'Jefa Prueba' }] };
const cuerpos = (sim: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta)).map((l) => l.cuerpo as Record<string, unknown>);
const dialogos: string[] = [];
async function abrir(page: Page, ruta: string, t = tablas()) {
  dialogos.length = 0;
  page.on('dialog', (d) => { dialogos.push(d.message()); void d.accept(); });
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: t, rpc: RPC });
  await page.goto(ruta);
  return sim;
}






test('la campana: lo pendiente de Coladas y cada aviso lleva a su sitio', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/stock');
  const c = page.locator('.col-campana').getByRole('button', { name: /^Avisos: \d+ pendientes$/ });
  await expect(c).toBeVisible();
  await c.click();
  const v = page.getByRole('dialog', { name: 'Avisos' });
  await expect(v).toContainText('Cierra octubre de 2026 con el candado');
  await expect(v).toContainText('1 incidencia de proveedor abierta');
  await expect(v).toContainText('1 entrada sin albarán');
  await expect(v).toContainText('Recuento diario sin hacer hoy: Nave Uno');
  await v.getByRole('button', { name: /1 incidencia de proveedor abierta/ }).click();
  await expect(page).toHaveURL(/#\/m\/coladas\/informes$/);
  await expect(page.getByRole('region', { name: 'Incidencias del material' })).toBeVisible();
  // dentro de la misma pestaña también abre la ventana
  await page.locator('.col-campana').getByRole('button').click();
  await page.getByRole('dialog', { name: 'Avisos' }).getByRole('button', { name: /Cierra octubre/ }).click();
  await expect(page.getByRole('heading', { name: 'Cierre de mes', level: 2 })).toBeVisible();
  expect(err).toEqual([]);
});

test('reglas automáticas: montar una desde un ejemplo, con la vista previa', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Reglas automáticas' }).click();
  const r = page.getByRole('region', { name: 'Reglas automáticas' });
  await expect(r).toContainText('ninguna todavía');
  await r.getByRole('button', { name: '＋ Nueva regla' }).click();
  const v = page.getByRole('dialog', { name: 'Nueva regla' });
  await v.getByLabel('Empezar desde un ejemplo (opcional)').selectOption({ label: 'Menos de 20 fardos en la nave' });
  await expect(v.getByLabel('Cómo quedará')).toContainText('Avisar si los fardos que hay en la nave en alguna nave son menos de 20 fardos');
  await expect(v.getByLabel('Cómo quedará')).toContainText('Ahora mismo saltaría');
  await v.getByLabel('Nave (opcional)').selectOption({ label: 'Nave Uno' });
  await v.getByLabel('Aleación (opcional)').selectOption({ label: 'AlSiNueve' });
  await expect(v.getByLabel('Cómo quedará')).toContainText('Avisar si los fardos que hay en la nave en Nave Uno de AlSiNueve son menos de 20 fardos');
  await v.getByRole('group', { name: 'Cómo aviso' }).getByRole('button', { name: 'Urgente' }).click();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Regla guardada')).toBeVisible();
  const b = cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0] as { p_clave: string; p_valor: Record<string, unknown>[] };
  expect(b.p_clave).toBe('reglas');
  expect(b.p_valor[0]).toMatchObject({ m: 'fardos_nave', f: { nave: N1, mat: A9 }, op: '<', n: 20, niv: 'bad', activa: true });
  expect(err).toEqual([]);
});

test('reglas automáticas: lo que salta sale en la campana; apagar y quitar', async ({ page }) => {
  const t = tablas();
  t.ajustes.push({ empresa_id: U, modulo: 'coladas', clave: 'reglas', valor: [{ id: 'r1', m: 'consumo_kg', f: {}, p: 'mes', op: '>', n: 100, niv: 'info', activa: true }] });
  const sim = await abrir(page, './#/m/coladas/informes', t);
  await expect(page.getByRole('button', { name: 'Reglas automáticas' })).toContainText('1 regla · salta 1');
  await page.locator('.col-campana').getByRole('button').click();
  await expect(page.getByRole('dialog', { name: 'Avisos' })).toContainText('Nave Uno · AlSiNueve — consumido:');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Reglas automáticas' }).click();
  const r = page.getByRole('region', { name: 'Reglas automáticas' });
  const fila = r.getByLabel('Avisar si lo consumido en alguna nave este mes es más de 100 kg');
  await expect(fila).toContainText('salta ahora: 1 aviso');
  await expect(r).toContainText('Lo que salta ahora (1)');
  await fila.getByRole('button', { name: 'Apagar' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rpc/guardar_ajuste').length).toBe(1);
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'reglas', p_valor: [{ id: 'r1', activa: false }] });
  await fila.getByRole('button', { name: 'Quitar' }).click();
  await fila.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rpc/guardar_ajuste').length).toBe(2);
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[1]).toMatchObject({ p_clave: 'reglas', p_valor: [] });
});

test('generador de informes: uno de serie, el periodo, los campos y el Excel', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Generar informe' }).click();
  const g = page.getByRole('dialog', { name: 'Generar informe' });
  await g.getByRole('button', { name: /^Resumen del mes/ }).click();
  const v = page.getByRole('dialog', { name: 'Resumen del mes' });
  const ta = v.getByLabel('Vista previa');
  await expect(ta).toHaveValue(/^RESUMEN DEL MES · Fábrica E · Coladas\nDel 01\/10\/2026 al 31\/10\/2026/);
  await expect(ta).toHaveValue(/CONSUMO POR NAVE Y ALEACIÓN\n- Nave Uno · AlSiNueve: 2 fardos · 1400 kg/);
  await expect(ta).toHaveValue(/AJUSTES POR RECUENTO\n- 06\/10\/2026 Nave Uno · AlSiNueve · COL-1: −700 kg · Recuento diario: faltan 1 f/);
  await expect(ta).toHaveValue(/GRANALLA DE COBRE\nConsumida: 30 kg/);
  await v.getByRole('group', { name: 'Opciones de Consumo por nave y aleación' }).getByRole('button', { name: 'Kilos' }).click();
  await expect(ta).toHaveValue(/- Nave Uno · AlSiNueve: 2 fardos\n/);
  await v.getByRole('group', { name: 'Periodo' }).getByRole('button', { name: 'Este mes' }).click();
  await expect(ta).toHaveValue(/Del 01\/11\/2026 al 18\/11\/2026/);
  await expect(ta).toHaveValue(/- Nave Uno · AlSiNueve: 5 fardos\n/);
  await v.getByLabel('Consumo día a día').check();
  await expect(ta).toHaveValue(/CONSUMO DÍA A DÍA\n- 16\/11\/2026: Nave Uno AlSiNueve 5 f/);
  await expect(v.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=RESUMEN/);
  const descarga = page.waitForEvent('download');
  await v.getByRole('button', { name: 'Excel' }).click();
  expect((await descarga).suggestedFilename()).toBe('Resumen_del_mes_2026-11-01_a_2026-11-18.xlsx');
  expect(err).toEqual([]);
});

test('generador de informes: crear un informe especial y guardarlo', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Generar informe' }).click();
  await expect(page.getByRole('dialog', { name: 'Generar informe' })).toContainText('Todavía no tienes ninguno');
  await page.getByRole('button', { name: '＋ Crear informe especial' }).click();
  const v = page.getByRole('dialog', { name: 'Nuevo informe especial' });
  await v.getByRole('button', { name: 'Guardar informe especial' }).click();
  await expect(page.getByText('Ponle un nombre')).toBeVisible();
  await v.getByLabel('Nombre').fill('Para gerencia');
  await v.getByLabel('Entradas de aluminio').check();
  await v.getByLabel('Stock al final del periodo').check();
  await v.getByRole('button', { name: 'Guardar informe especial' }).click();
  await expect(page.getByText('Informe «Para gerencia» guardado')).toBeVisible();
  const b = cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0] as { p_clave: string; p_valor: Record<string, unknown>[] };
  expect(b.p_clave).toBe('informes');
  expect(b.p_valor[0]).toMatchObject({ nom: 'Para gerencia', bloques: ['c_ent', 'c_stk'], per: 'ud' });
});

test('a 320 px no se aplasta nada (campana, reglas y generador)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const t = tablas();
  t.ajustes.push({ empresa_id: U, modulo: 'coladas', clave: 'reglas', valor: [{ id: 'r1', m: 'consumo_kg', f: {}, p: 'mes', op: '>', n: 100, niv: 'info', activa: true }] });
  await abrir(page, './#/m/coladas/informes', t);
  expect(await desbordes(page), 'pestaña').toEqual([]);
  await page.locator('.col-campana').getByRole('button').click();
  expect(await desbordes(page), 'campana').toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Reglas automáticas' }).click();
  await expect(page.getByRole('region', { name: 'Reglas automáticas' })).toBeVisible();
  expect(await desbordes(page), 'reglas').toEqual([]);
  await page.getByRole('region', { name: 'Reglas automáticas' }).getByRole('button', { name: '＋ Nueva regla' }).click();
  expect(await desbordes(page), 'nueva regla').toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '← Panel' }).last().click();
  await page.getByRole('button', { name: 'Generar informe' }).first().click();
  await page.getByRole('dialog', { name: 'Generar informe' }).getByRole('button', { name: /^Resumen del mes/ }).click();
  await expect(page.getByRole('dialog', { name: 'Resumen del mes' })).toBeVisible();
  expect(await desbordes(page), 'generador').toEqual([]);
});
