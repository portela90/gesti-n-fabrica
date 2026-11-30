// Coladas, tanda 6c: el buscador (entender la pregunta, contestar, el reparto que se toca y lo que aprende). Todo inventado.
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







const deCol = (sim: { metodo: string; ruta: string; cuerpo: unknown; perfil: string | null }[], metodo: string, ruta: string) =>
  sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta) && l.perfil === 'coladas').map((l) => l.cuerpo as Record<string, unknown>);
async function pregunta(page: Page, q: string) {
  await page.getByLabel('Pregunta', { exact: true }).fill(q);
  return page.getByRole('region', { name: 'Pregunta lo que necesites' });
}

test('buscador: una pregunta normal, la frase, el reparto que se toca y la lista', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/informes');
  await expect(page.getByRole('button', { name: 'Cierre de mes' })).toBeVisible();
  const r = await pregunta(page, 'cuánto se ha consumido este mes en nave uno');
  await expect(page.getByRole('button', { name: 'Cierre de mes' })).toBeHidden();
  await expect(r.locator('.col-bq-resp')).toHaveText('Este mes se han consumido 3500 kg (5 fardos) en Nave Uno.');
  await expect(r.locator('.col-bq-ent')).toContainText('Buscando en consumo');
  const rep = r.getByRole('group', { name: 'Por nave' });
  await expect(rep).toContainText('Nave Uno');
  await rep.getByRole('button', { name: 'Por relevo' }).click();
  const rel = r.getByRole('group', { name: 'Por relevo' });
  await expect(rel.locator('.col-bq-it').first()).toContainText('Mañana');
  await rel.getByRole('button', { name: /^Tarde/ }).click();
  await expect(r.locator('.col-bq-chips').first()).toContainText('Tarde  ✕');
  await expect(r.getByRole('table', { name: '1 apunte' })).toContainText('COL-ACABADA');
  await r.getByRole('button', { name: 'Tarde  ✕' }).click();
  await expect(r.getByRole('table', { name: '2 apuntes' })).toBeVisible();
  // borrar la pregunta vuelve a enseñar el panel
  await page.getByLabel('Pregunta', { exact: true }).fill('');
  await expect(page.getByRole('button', { name: 'Cierre de mes' })).toBeVisible();
  expect(err).toEqual([]);
});

test('buscador: preguntas con intención (revisar, FIFO, planificado, todo sobre una colada y el Almacén)', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/informes');
  let r = await pregunta(page, 'qué colada toca gastar en nave uno');
  await expect(r.locator('.col-bq-resp')).toHaveText('Nave Uno · AlSiNueve: COL-1.');
  r = await pregunta(page, 'qué camiones tienen que entrar');
  await expect(r.locator('.col-bq-resp')).toHaveText('De aquí en adelante tienen que entrar 2 camiones del proveedor (74 fardos).');
  r = await pregunta(page, 'qué hay que revisar');
  await expect(r.locator('.col-bq-resp')).toContainText('que revisar');
  await r.getByRole('button', { name: /entrada sin albarán/ }).click();
  await expect(page.getByLabel('Pregunta', { exact: true })).toHaveValue('sin albarán');
  await expect(r.locator('.col-bq-resp')).toHaveText('Hay 1 entrada metidas sin albarán, con los kilos estimados.');
  r = await pregunta(page, 'todo sobre la colada COL-1');
  await expect(r.locator('.col-bq-resp')).toHaveText('La colada COL-1 (Nave Uno · AlSiNueve) tiene 4 fardos (2800 kg) en la nave. Se han consumido 5 fardos (3500 kg) en 2 días.');
  await r.getByRole('button', { name: 'Abrir la ficha de la colada' }).click();
  await expect(page.getByRole('dialog', { name: 'COL-1' })).toBeVisible();
  await page.keyboard.press('Escape');
  r = await pregunta(page, 'pistones por tonelada');
  await expect(r.locator('.col-bq-resp')).toContainText('Esto mezcla datos del Almacén');
  r = await pregunta(page, 'precio de aluminios inventados');
  await expect(r.getByRole('table')).toContainText('Aluminios Inventados');
  expect(err).toEqual([]);
});

test('buscador: aprende (palabras enseñadas, habituales, ¿te ha servido?, enseñar una palabra)', async ({ page }) => {
  const t = tablas();
  t['coladas.sinonimos'] = [{ id: 'S1', empresa_id: U, palabra: 'blancas', significa: 'alsinueve' }];
  t['coladas.preguntas'] = [1, 2].map((i) => ({ id: `P${i}`, empresa_id: U, q: 'coladas en externo', util: null, entendida: true, creado: `2026-11-1${i}T08:00:00Z` }));
  const sim = await abrir(page, './#/m/coladas/informes', t);
  const hab = page.getByRole('group', { name: 'Tus preguntas habituales' });
  await expect(hab.getByRole('button', { name: 'Coladas en externo' })).toBeVisible();
  let r = await pregunta(page, 'stock de blancas');
  await expect(r.locator('.col-bq-resp')).toHaveText('Hay 23.800 kg (34 fardos) de AlSiNueve en 3 coladas.');
  await expect.poll(() => deCol(sim, 'POST', '/rest/v1/preguntas').length, { timeout: 8000 }).toBe(1);
  expect(deCol(sim, 'POST', '/rest/v1/preguntas')[0]).toMatchObject({ empresa_id: U, q: 'stock de blancas', entendida: true, ignoradas: [] });
  await r.getByRole('button', { name: '👍 Sí' }).click();
  await expect(r).toContainText('Gracias. Lo tendré en cuenta.');
  expect(deCol(sim, 'PATCH', '/rest/v1/preguntas')[0]).toEqual({ util: 1 });
  r = await pregunta(page, 'coladas rojas');
  await expect(r).toContainText('No he encontrado «rojas»');
  const e = r.getByRole('group', { name: 'Enseñar «rojas»' });
  await e.getByRole('button', { name: 'AlSiDoce' }).click();
  await expect(page.getByText('Aprendido: «rojas» = «AlSiDoce»').first()).toBeVisible();
  expect(deCol(sim, 'POST', '/rest/v1/sinonimos')[0]).toMatchObject({ empresa_id: U, palabra: 'rojas', significa: 'AlSiDoce' });
  // ya no pregunta por «rojas»: lo cambia por la aleación (en estos datos no hay de esa con stock)
  await expect(r).toContainText('No he encontrado «alsidoce»');
});

test('buscador: los ejemplos salen con los nombres de la unidad de trabajo', async ({ page }) => {
  await abrir(page, './#/m/coladas/informes');
  await page.getByText('Ver ejemplos de preguntas').click();
  await page.getByRole('button', { name: 'qué colada toca gastar en nave uno' }).click();
  await expect(page.getByRole('region', { name: 'Pregunta lo que necesites' }).locator('.col-bq-resp')).toHaveText('Nave Uno · AlSiNueve: COL-1.');
});

test('la lupa en cualquier pestaña abre el buscador (cotejo, 30/11; como la vieja)', async ({ page }) => {
  await abrir(page, './#/m/coladas/stock');
  await page.getByRole('button', { name: 'Buscar en Coladas' }).click();
  const v = page.getByRole('dialog', { name: 'Buscar en Coladas' });
  await v.getByLabel('Pregunta', { exact: true }).fill('cuánto se ha consumido este mes en nave uno');
  await expect(v.locator('.col-bq-resp')).toHaveText('Este mes se han consumido 3500 kg (5 fardos) en Nave Uno.');
});

test('a 320 px no se aplasta nada (buscador)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page, './#/m/coladas/informes');
  await page.getByText('Ver ejemplos de preguntas').click();
  expect(await desbordes(page), 'ejemplos').toEqual([]);
  for (const q of ['consumo de este mes', 'cuántos camiones han entrado este mes', 'todo sobre la colada COL-1', 'qué camiones tienen que entrar']) {
    await pregunta(page, q);
    await expect(page.locator('.col-bq-resp').first()).toBeVisible();
    expect(await desbordes(page), q).toEqual([]);
  }
});
