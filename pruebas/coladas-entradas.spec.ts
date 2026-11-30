// Coladas, trozo 3: entrada (con y sin albarán, báscula, foto), completar con el albarán, poner el peso, lotes (ajustar, traer a nave,
// agotadas), recuento físico y, desde el recuento diario, «Ha subido del externo» y «Ha llegado un camión». Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const U = 'eeeeeeee-0000-0000-0000-000000000001';
const N1 = 'eeeeeeee-0000-0000-0000-0000000000c1', N2 = 'eeeeeeee-0000-0000-0000-0000000000c2';
const A9 = 'eeeeeeee-0000-0000-0000-0000000000a9', A12 = 'eeeeeeee-0000-0000-0000-0000000000a2';
const AHORA = new Date('2026-11-18T10:00:00');
const PERM = ['coladas.stock.ver', 'coladas.apunte.apuntar', 'coladas.apunte.corregir', 'coladas.colada.editar', 'coladas.ajuste.editar'];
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
    'coladas.coladas': [colada('L1', 'COL-1', { fardos_ini: 10, kg_ini: 7000 }), colada('L2', 'COL-2', { externo: true, entrada: '2026-11-05' }),
      colada('L3', 'COL-SIN', { sin_albaran: true, entrada: '2026-11-15' }), colada('L4', 'COL-ACABADA', { fardos_ini: 2, kg_ini: 1400, entrada: '2026-10-01' })],
    'coladas.apuntes': [
      apunte('E', '2026-11-05', { colada_d: 'L2', fardos: 20, kg: 14000, albaran: 'AB-2', foto: `${U}/albaranes/f2.jpg`, extra: { pb: 1 } }),
      apunte('E', '2026-11-15', { colada_d: 'L3', fardos: 10, kg: 7000, sin_albaran: true, extra: { ke: 1, np: 1 } }),
      apunte('C', '2026-11-16', { turno_id: 'M', colada_o: 'L1', fardos: 3 }),
      apunte('C', '2026-11-16', { turno_id: 'T', colada_o: 'L4', fardos: 2 }),
    ],
    'coladas.meses_cerrados': [], 'coladas.maquinas_eventos': [] as Record<string, unknown>[], 'coladas.paros': [] as Record<string, unknown>[],
    'coladas.recuentos': [] as Record<string, unknown>[], 'coladas.horneros': [] as Record<string, unknown>[], 'coladas.horneros_semana': [] as Record<string, unknown>[],
    'coladas.horneros_dia': [] as Record<string, unknown>[], 'coladas.recuentos_fisicos': [] as Record<string, unknown>[], 'coladas.precios': [] as Record<string, unknown>[], 'coladas.plan_camiones': [] as Record<string, unknown>[], 'coladas.plan_entradas': [] as Record<string, unknown>[], 'coladas.incidencias': [] as Record<string, unknown>[], 'coladas.preguntas': [] as Record<string, unknown>[], 'coladas.sinonimos': [] as Record<string, unknown>[], 'coladas.pedidos': [] as Record<string, unknown>[],
  };
};
const RPC = { guardar_ajuste: () => null, horneros_lista: () => [], registrar_entrada: () => 'NUEVA', completar_entrada: () => null, poner_bascula: () => null, subir_externo: () => 'L2' };
const cuerpos = (sim: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta)).map((l) => l.cuerpo as Record<string, unknown>);
async function abrir(page: Page, ruta: string, t = tablas()) {
  page.on('dialog', (d) => d.accept());
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: t, rpc: RPC });
  await page.goto(ruta);
  return sim;
}

test('entrada: una colada nueva con su albarán; sin báscula queda pendiente de pesar', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/entrada');
  const f = page.getByRole('region', { name: 'Registrar entrada' });
  await f.getByLabel('Proveedor').selectOption('PR1');
  await f.getByLabel('Nº albarán').fill('AB-9');
  await f.getByLabel('Nº de colada').fill('C25058-C25066');
  await f.getByRole('group', { name: 'Nave a la que pertenece' }).getByRole('button', { name: 'Nave Dos' }).click();
  await f.getByRole('group', { name: 'Aleación' }).getByRole('button', { name: 'AlSiDoce' }).click();
  await f.getByLabel('Kilos', { exact: true }).fill('25000');
  await f.getByLabel('Fardos', { exact: true }).fill('37');
  await expect(f).toContainText('675,68 kg por fardo');
  await expect(f).toContainText('Sin peso de báscula: quedará pendiente de pesar.');
  await f.getByLabel('Kilos de báscula (fábrica)').fill('25200');
  await expect(f).toContainText('Báscula − albarán: +200 kg (+0,8 %)');
  await f.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(page.getByText('Entrada registrada: 25.000 kg')).toBeVisible();
  const b = cuerpos(sim, 'POST', '/rpc/registrar_entrada')[0];
  expect(b.p).toMatchObject({ nombre: 'C25058-C25066', aleacion_id: A12, centro_id: N2, externo: false, proveedor_id: 'PR1', albaran: 'AB-9', fecha: '2026-11-18',
    kg: 25000, fardos: 37, kg_bascula: 25200, no_pesa: false, sin_albaran: false, kg_estimado: false });
  expect(err).toEqual([]);
});

test('entrada sin albarán: los kilos estimados con los kg por fardo de media', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/entrada');
  const f = page.getByRole('region', { name: 'Registrar entrada' });
  await f.getByLabel('No tengo el albarán todavía').check();
  await f.getByLabel('Coladas que sepas').fill('C25070');
  await f.getByRole('group', { name: 'Nave a la que pertenece' }).getByRole('button', { name: 'Nave Uno' }).click();
  await f.getByRole('group', { name: 'Aleación' }).getByRole('button', { name: 'AlSiNueve' }).click();
  await f.getByRole('group', { name: 'Dónde se descarga' }).getByRole('button', { name: 'Almacén externo' }).click();
  await f.getByLabel('Fardos', { exact: true }).fill('10');
  await expect(f).toContainText('Sin kilos: se apuntan 7000 kg estimados (700 kg/fardo de media).');
  await f.getByLabel('No se va a pesar').check();
  await f.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(page.getByText('Entrada registrada sin albarán: 7000 kg estimados')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/registrar_entrada')[0].p).toMatchObject({ externo: true, kg: 7000, fardos: 10, no_pesa: true, sin_albaran: true, kg_estimado: true, kg_bascula: null });
});

test('completar con el albarán y poner el peso de báscula después', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/entrada');
  const sa = page.getByRole('region', { name: 'Sin albarán' });
  await expect(sa).toContainText('COL-SIN');
  await expect(sa).toContainText('7000 kg (estimados)');
  await sa.getByRole('button', { name: 'Completar' }).click();
  const v = page.getByRole('dialog', { name: 'Completar con el albarán' });
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v.getByText('Pon el nº de albarán. Pon los kilos del albarán.')).toBeVisible();
  await v.getByLabel('Nº albarán').fill('AB-30');
  await v.getByLabel('Kilos del albarán').fill('7120');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Entrada completada con el albarán AB-30')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/completar_entrada')[0]).toMatchObject({ p_apunte: 'ap2', p: { albaran: 'AB-30', nombre: 'COL-SIN', kg: 7120, fardos: 10 } });
  const pb = page.getByRole('region', { name: 'Pendientes de pesar' });
  await expect(pb).toContainText('COL-2');
  await pb.getByRole('button', { name: 'Poner peso' }).click();
  const w = page.getByRole('dialog', { name: 'Peso de báscula' });
  await w.getByLabel('Kilos que da la báscula de la fábrica').fill('14500');
  await expect(w.getByText('Báscula − albarán: +500 kg (+3,6 %)')).toBeVisible();
  await w.getByRole('button', { name: 'Guardar' }).click();
  expect(cuerpos(sim, 'POST', '/rpc/poner_bascula')[0]).toMatchObject({ p_apunte: 'ap1', p_kg: 14500 });
});

test('lotes: la más antigua, ajustar una colada, traer a nave una parte y las agotadas', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/lotes');
  const nave = page.getByRole('region', { name: 'Nave Uno — En la nave' });
  await expect(nave).toContainText('COL-1');
  await expect(nave).toContainText('Consumir ésta');
  await nave.getByRole('button', { name: 'Ajustar' }).first().click();
  await page.getByLabel('¿Cuántos hay de verdad?').fill('6');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Ajuste apuntado')).toBeVisible();
  const aj = cuerpos(sim, 'POST', '/apuntes')[0];
  expect(aj).toMatchObject({ tipo: 'A', colada_o: 'L1', fardos: 1, kg: 700, nota: 'Ajuste por recuento físico: 6 fardos (la app tenía 7)' });
  const ext = page.getByRole('region', { name: 'Nave Uno — En el almacén externo' });
  await expect(ext).toContainText('Traer ésta primero');
  await expect(ext.getByRole('button', { name: 'Ver el albarán de COL-2' })).toBeVisible();
  await ext.getByRole('button', { name: 'Traer a nave' }).click();
  await page.getByLabel('Fardos que suben').fill('5');
  await page.getByRole('button', { name: 'Subir' }).click();
  await expect(page.getByText('5 fardos subidos a Nave Uno')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/subir_externo')[0]).toMatchObject({ p_colada: 'L2', p_fardos: 5, p_kg: 3500, p_entera: false });
  await page.getByText('Coladas agotadas').click();
  await expect(page.getByRole('cell', { name: /COL-ACABADA/ })).toBeVisible();
  expect(err).toEqual([]);
});

test('recuento físico: lo contado de cada colada y la granalla; se apuntan los ajustes y el recuento', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/lotes');
  await page.getByRole('button', { name: 'Hacer recuento' }).click();
  await page.getByLabel('Fardos contados de COL-1').fill('8');
  await expect(page.getByRole('cell', { name: '+1' })).toBeVisible();
  await page.getByLabel('Kg de granalla de cobre contados').fill('990');
  await expect(page.getByText('2 diferencias para ajustar · 1 de 2 coladas contadas')).toBeVisible();
  await page.getByRole('button', { name: 'Apuntar ajustes' }).click();
  await expect(page.getByText('2 ajustes apuntados')).toBeVisible();
  const ap = cuerpos(sim, 'POST', '/apuntes')[0] as unknown as Record<string, unknown>[];
  expect(ap.map((a) => [a.tipo, a.colada_d, a.fardos, a.kg, a.es_ajuste])).toEqual([['A', 'L1', 1, 700, false], ['G', null, null, -10, true]]);
  expect(cuerpos(sim, 'POST', '/recuentos_fisicos')[0]).toMatchObject({ centro_id: N1, externo: false, contadas: 1, de: 2, ajustes: 2 });
});

test('recuento diario: ha subido del externo y ha llegado un camión (la entrada ya rellena, y se vuelve)', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/consumo');
  await page.getByRole('button', { name: 'Recuento diario' }).click();
  const s = page.getByRole('region', { name: 'Nave Uno · AlSiNueve' });
  await s.getByRole('button', { name: 'Ha subido del externo (1)' }).click();
  await page.getByRole('button', { name: 'Apuntar subida' }).click();
  await expect(page.getByText('20 f de COL-2 subidos a Nave Uno: ya salen en el recuento')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/subir_externo')[0]).toMatchObject({ p_colada: 'L2', p_fardos: 20, p_entera: true });
  await s.getByRole('button', { name: 'Ha llegado un camión' }).click();
  await expect(page.getByText('Vienes del recuento diario')).toBeVisible();
  const f = page.getByRole('region', { name: 'Registrar entrada' });
  await expect(f.getByRole('group', { name: 'Nave a la que pertenece' }).getByRole('button', { name: 'Nave Uno' })).toHaveAttribute('aria-pressed', 'true');
  await expect(f.getByRole('group', { name: 'Aleación' }).getByRole('button', { name: 'AlSiNueve' })).toHaveAttribute('aria-pressed', 'true');
  await f.getByLabel('Nº de colada').fill('C9');
  await f.getByLabel('Kilos', { exact: true }).fill('700');
  await f.getByLabel('Fardos', { exact: true }).fill('1');
  await f.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(page.getByRole('region', { name: 'Nave Uno · AlSiNueve' })).toBeVisible();
});

test('a 320 px no se sale nada: entrada, lotes y recuento físico', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page, './#/m/coladas/entrada');
  await expect(page.getByRole('region', { name: 'Registrar entrada' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  await page.goto('./#/m/coladas/lotes');
  await expect(page.getByRole('region', { name: 'Nave Uno — En la nave' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
  await page.getByRole('button', { name: 'Hacer recuento' }).click();
  expect(await desbordes(page)).toEqual([]);
});
