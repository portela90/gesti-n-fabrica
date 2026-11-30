// Almacén → Investigar → «Con el aluminio de Coladas»: pistones y gasto por tonelada (con los kilos que deja Coladas en el núcleo) y tolvas,
// pistones y roturas por hornero (con quién estaba en cada relevo, también del núcleo). Naves, máquinas y personas inventadas.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const U = 'cacacaca-0000-0000-0000-000000000001';
const N1 = 'cacacaca-0000-0000-0000-0000000000c1', N2 = 'cacacaca-0000-0000-0000-0000000000c2', GEN = 'cacacaca-0000-0000-0000-0000000000a1';
const P80 = 'cacacaca-0000-0000-0000-0000000000d1', TOL = 'cacacaca-0000-0000-0000-0000000000d2';
const F55 = 'cacacaca-0000-0000-0000-0000000000e1', F70 = 'cacacaca-0000-0000-0000-0000000000e2';
const ANA = 'cacacaca-0000-0000-0000-0000000000f1', BEA = 'cacacaca-0000-0000-0000-0000000000f2';
const ENCARGADO = ['almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.precio.editar'];
// el mes pasado (así los dos días caen en el mismo mes, sea qué día sea hoy)
const MES = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('sv-SE').slice(0, 7); })();
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-x', nombre: 'Fábrica X', modulos: ['almacen'], permisos: ENCARGADO }] };
const CONF = { familia: 'piston', diametros: ['Ø 80'], motivos: ['ROTURA', 'DESGASTE'], destinos: [], rebaje: { 'Ø 80': [] }, taller: null, plazo_defecto: 28 };
let k = 0;
const pc = (f: string, motivo: string, relevo: string | null, activo = F55) => ({ id: `pc${++k}`, empresa_id: U, fecha: f, activo_id: activo, diametro: 'Ø 80', cantidad: 1, motivo,
  destino: null, persona_id: null, quien_texto: null, relevo, gestor_id: null, nota: null, movimiento_id: null, origen: null, extra: {}, creado: `${f}T10:00:00Z`, creado_por: null });
const salida = (f: string, art: string, relevo: string | null) => ({ id: `m${++k}`, empresa_id: U, fecha: f, tipo: 'salida', articulo_id: art, almacen_id: GEN, destino_id: null, cantidad: 1,
  contado: null, teorico: null, centro_id: null, activos: [F55], persona_id: null, gestor_id: null, proveedor_id: null, albaran: null, pedido_en: null, motivo: null, perdida: false,
  nota: null, origen: null, extra: relevo ? { relevo } : {}, creado: `${f}T10:00:00Z`, creado_por: null });
// Dos días del mes pasado: Ana de mañana y Bea de tarde en la Nave 1.
const DA = `${MES}-10`, DB = `${MES}-11`;
const tablas = (conRelevos = true) => { k = 0; return ({
  familias: [{ id: 'fp', empresa_id: U, codigo: 'piston', nombre: 'Pistones', orden: 0, baja: null }, { id: 'fh', empresa_id: U, codigo: 'horno', nombre: 'Horno', orden: 1, baja: null }],
  articulos: [{ id: P80, empresa_id: U, codigo: 'P80', nombre: 'Pistón Ø 80', unidad: 'ud', minimo: 2, familia_id: 'fp', baja: null },
    { id: TOL, empresa_id: U, codigo: 'TOL', nombre: 'Tolva cerámica', unidad: 'ud', minimo: 1, familia_id: 'fh', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'n1', nombre: 'Nave 1', baja: null }, { id: N2, empresa_id: U, codigo: 'n2', nombre: 'Nave 2', baja: null }],
  activos: [{ id: F55, empresa_id: U, codigo: 'F55', nombre: null, centro_id: N1, baja: null }, { id: F70, empresa_id: U, codigo: 'F70', nombre: null, centro_id: N2, baja: null }],
  proveedores: [], personas: [{ id: ANA, empresa_id: U, nombre: 'Ana Prueba', baja: null }, { id: BEA, empresa_id: U, nombre: 'Bea Prueba', baja: null }],
  turnos: [{ id: 'TM', empresa_id: U, nombre: 'Mañana' }, { id: 'TT', empresa_id: U, nombre: 'Tarde' }],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'pistones', valor: CONF }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [],
  'almacen.precios': [{ empresa_id: U, articulo_id: P80, precio: 25, recuperado: null }, { empresa_id: U, articulo_id: TOL, precio: 100, recuperado: null }],
  'almacen.fichas': [{ articulo_id: P80, empresa_id: U, atributos: { diametro: 'Ø 80' }, maquinas: [], almacen_principal_id: GEN }],
  'almacen.stock': [], 'almacen.movimientos': [salida(DA, TOL, 'Tarde'), salida(DB, TOL, null),
    { ...salida(DB, TOL, 'Mañana'), perdida: true }],   // una pérdida no es gasto de la nave ni de nadie (cotejo, 30/11)
  // Ana: la rotura de su relevo (seguro) y el desgaste del día B (aprox.); Bea: el del día B. El de la Nave 2 no cuenta a nadie (no hay relevos ahí).
  'almacen.pistones': [pc(DA, 'ROTURA', 'Mañana'), pc(DB, 'DESGASTE', null), pc(DB, 'DESGASTE', 'Mañana', F70)],
  'almacen.sap': [], 'almacen.usados': [], 'almacen.eje_modelos': [], 'almacen.ejes': [], 'almacen.eje_reparaciones': [], 'almacen.eje_cuarentena': [],
  'almacen.averias': [], 'almacen.averia_enlaces': [], 'almacen.averia_revisados': [], 'almacen.acciones': [],
  produccion: [{ empresa_id: U, periodo: `mes:${MES}`, centro_id: N1, activo_id: null, kg: 2000 }, { empresa_id: U, periodo: `mes:${MES}`, centro_id: N1, activo_id: F55, kg: 2000 }],
  relevos_personas: conRelevos ? [DA, DB].flatMap((f) => [{ empresa_id: U, fecha: f, centro_id: N1, turno_id: 'TM', puesto: 'carga', personas: [ANA] },
    { empresa_id: U, fecha: f, centro_id: N1, turno_id: 'TT', puesto: 'carga', personas: [BEA] }]) : [],
}); };
async function abrir(page: Page, t = tablas()) {
  await simular(page, { dentro: true, sesion, tablas: t });
  await page.goto('./#/m/almacen/investigar');
  return page.getByRole('region', { name: 'Con el aluminio de Coladas' });
}

test('por tonelada de aluminio: pistones y gasto de cada nave entre lo que dice Coladas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });   // en el ordenador, en tabla
  const err = vigilar(page);
  const r = await abrir(page);
  const t = r.getByRole('region', { name: 'Por tonelada de aluminio' });
  // Nave 1: 2 pistones (50 €) + 2 tolvas (200 €) en 2 t (solo cuenta el total de la nave, no el de la máquina)
  await expect(t.locator('.res-frase')).toContainText('Nave 1: 1 pistones por tonelada y 125 € por tonelada (2 t)');
  await expect(t.locator('.res-frase')).toContainText('Nave 2: sin consumo de aluminio (0 t)');
  await expect(t.getByRole('table', { name: 'Por mes y nave' }).locator('tbody tr').filter({ hasText: 'Nave 1' }).locator('td'))
    .toHaveText([/./, 'Nave 1', '2', '2', '1', '50 €', '0 €', '200 €', '125 €']);
  expect(err).toEqual([]);
});

test('por hornero: pistones, roturas y tolvas por cada 10 relevos (seguros y del día)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const r = await abrir(page);
  const h = r.getByRole('region', { name: 'Por hornero' });
  await h.getByRole('button', { name: 'Cambios de pistón' }).click();
  const filas = h.getByRole('table', { name: 'Cambios de pistón por persona' }).locator('tbody tr');
  await expect(filas.nth(0).locator('td')).toHaveText(['Ana Prueba', '2', '1', '1', '10']);
  await expect(filas.nth(1).locator('td')).toHaveText(['Bea Prueba', '2', '0', '1', '5']);
  await expect(h.locator('.res-frase')).toContainText('Media 7,5');
  await h.getByRole('button', { name: 'Pistones rotos o agarrotados' }).click();
  await expect(h.getByRole('table', { name: 'Pistones rotos o agarrotados por persona' }).locator('tbody tr').first().locator('td')).toHaveText(['Ana Prueba', '2', '1', '0', '5']);
  // tolvas: la del día A dice «Tarde» (Bea, seguro); la del día B no dice relevo (las dos, aprox.)
  await h.getByRole('button', { name: 'Cambios de tolva' }).click();
  await expect(h.getByRole('table', { name: 'Cambios de tolva por persona' }).locator('tbody tr').first().locator('td')).toHaveText(['Bea Prueba', '2', '1', '1', '10']);
  // la cuchara no tiene relevos apuntados
  await h.getByLabel('Puesto').selectOption('cuchara');
  await expect(h.locator('.res-frase')).toContainText('no hay cambios de tolva en los relevos con cuchara apuntados');
});

test('si Coladas aún no ha dejado los relevos, lo dice; y a 320 px no se sale nada', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const r = await abrir(page, tablas(false));
  await expect(r.getByText('Coladas aún no ha dejado quién estaba en cada relevo')).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
});

test('en el móvil sale en lista y no se sale nada', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const r2 = await abrir(page);
  await expect(r2.getByRole('region', { name: 'Por tonelada de aluminio' }).locator('.fila', { hasText: 'Nave 1' })).toContainText('125 €');
  await r2.getByRole('button', { name: 'Cambios de pistón' }).click();
  await expect(r2.locator('.fila', { hasText: 'Ana Prueba' })).toContainText('10');
  expect(await desbordes(page)).toEqual([]);
});
