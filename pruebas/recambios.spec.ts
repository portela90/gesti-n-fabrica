// Almacén → Barras y horno (trozo 2c): pestañas por sección, registrar un cambio (barra rota guardada y tornillo roto con ella),
// mandar a recuperar y que vuelvan convertidas en otra, tolvas quitadas y al taller, y los ajustes. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b3b3b3b3-0000-0000-0000-000000000001';
const N2 = 'b3b3b3b3-0000-0000-0000-0000000000c2';
const GEN = 'b3b3b3b3-0000-0000-0000-0000000000a1', PN2 = 'b3b3b3b3-0000-0000-0000-0000000000a2';
const BE1 = 'b3b3b3b3-0000-0000-0000-0000000000d1', BE2 = 'b3b3b3b3-0000-0000-0000-0000000000d2', TT = 'b3b3b3b3-0000-0000-0000-0000000000d3';
const TOL = 'b3b3b3b3-0000-0000-0000-0000000000d4', CONO = 'b3b3b3b3-0000-0000-0000-0000000000d5';
const F27 = 'b3b3b3b3-0000-0000-0000-0000000000e1', F30 = 'b3b3b3b3-0000-0000-0000-0000000000e2';
const TALLER = 'b3b3b3b3-0000-0000-0000-0000000000b1';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.dotacion.editar'];
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const CONF = {
  secciones: [{ codigo: 'barra', nombre: 'Barras', uno: 'barra expulsora', familia: 'barra', por_maquina: 4, recuperar: true },
    { codigo: 'tornillo', nombre: 'Tornillos', uno: 'tornillo tope', familia: 'tornillo', por_maquina: 1 },
    { codigo: 'horno', nombre: 'Horno', uno: 'pieza de horno', familia: 'horno', por_maquina: 1, tolvas: true, grupos: ['Conos', 'Tolvas'] }],
  motivos: ['ROTURA', 'DESGASTE', 'OTRO'], motivos_rotura: ['ROTURA'], tolvas: { patron: 'tolva', desde: antes(30), base: { [TOL]: 1 } },
};
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: ENCARGADO }] };
const art = (id: string, codigo: string, nombre: string, familia_id: string, minimo = 0) => ({ id, empresa_id: U, codigo, nombre, unidad: 'ud', minimo, familia_id, baja: null });
const ficha = (articulo_id: string, maquinas: string[], o: Record<string, unknown> = {}) => ({ articulo_id, empresa_id: U, atributos: {}, maquinas, almacen_principal_id: GEN, ...o });
const mov = (id: string, articulo_id: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, fecha: antes(3), tipo: 'salida', articulo_id, almacen_id: GEN, destino_id: null,
  cantidad: 1, contado: null, teorico: null, centro_id: N2, activos: [F27], persona_id: null, gestor_id: null, proveedor_id: null, albaran: null, pedido_en: null, motivo: 'DESGASTE',
  perdida: false, nota: null, origen: null, extra: {}, creado: `${antes(3)}T10:00:00Z`, creado_por: null, ...o });
const tablas = () => ({
  familias: [{ id: 'fb', empresa_id: U, codigo: 'barra', nombre: 'Barras expulsoras', orden: 0, baja: null }, { id: 'ft', empresa_id: U, codigo: 'tornillo', nombre: 'Tornillos tope', orden: 1, baja: null },
    { id: 'fh', empresa_id: U, codigo: 'horno', nombre: 'Recambios de horno', orden: 2, baja: null }],
  articulos: [art(BE1, 'BE-01', 'Barra expulsora 01', 'fb', 6), art(BE2, 'BE-02', 'Barra expulsora 02', 'fb'), art(TT, 'TT-1', 'Tornillo tope 1', 'ft'),
    art(TOL, 'TOL-H', 'Tolva de hierro', 'fh'), art(CONO, 'CO-1', 'Cono de prueba', 'fh')],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null },
    { id: PN2, empresa_id: U, codigo: 'n2', nombre: 'Almacén producción N2', tipo: 'produccion', centro_id: N2, orden: 2, baja: null }],
  centros: [{ id: N2, empresa_id: U, codigo: 'nave-2', nombre: 'NAVE 2', baja: null }],
  activos: [{ id: F27, empresa_id: U, codigo: 'F27', nombre: null, centro_id: N2, baja: null }, { id: F30, empresa_id: U, codigo: 'F30', nombre: null, centro_id: N2, baja: null }],
  proveedores: [{ id: TALLER, empresa_id: U, codigo: 'taller', nombre: 'Taller Inventado', contacto: {}, baja: null }],
  personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'recambios', valor: CONF }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [],
  'almacen.fichas': [ficha(BE1, [F27]), ficha(BE2, [F30]), ficha(TT, [F27]), ficha(TOL, [F27], { atributos: { grupo: 'Tolvas' } }), ficha(CONO, [F27], { atributos: { grupo: 'Conos' } })],
  'almacen.stock': [{ empresa_id: U, articulo_id: BE1, almacen_id: PN2, cantidad: 3 }, { empresa_id: U, articulo_id: BE2, almacen_id: GEN, cantidad: 5 },
    { empresa_id: U, articulo_id: TT, almacen_id: GEN, cantidad: 4 }, { empresa_id: U, articulo_id: TOL, almacen_id: GEN, cantidad: 2 }],
  'almacen.movimientos': [mov('m1', BE1, { motivo: 'ROTURA', cantidad: 2 }), mov('m2', TOL, { fecha: antes(2) })],
  'almacen.fuera': [{ id: 'g1', empresa_id: U, clase: 'recuperar', fecha: antes(3), articulo_id: BE1, cantidad: 2, maquina_id: F27, movimiento_id: 'm1', enviado: null, proveedor_id: null,
    albaran: null, nota: null, extra: {}, creado: `${antes(3)}T10:00:00Z` },
    { id: 't1', empresa_id: U, clase: 'reparar', fecha: antes(1), articulo_id: TOL, cantidad: 1, maquina_id: null, movimiento_id: null, enviado: antes(1), proveedor_id: TALLER,
      albaran: null, nota: null, extra: {}, creado: `${antes(1)}T10:00:00Z` }],
  'almacen.fuera_vueltas': [],
});
const rpc = { apuntar_cambio_recambio: () => 'nuevo', apuntar_vuelta_fuera: () => null, guardar_ajuste: () => null };
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, t = tablas()) {
  const ll = await simular(page, { dentro: true, sesion, tablas: t, rpc });
  await page.goto('./#/m/almacen/recambios');
  await page.getByRole('group', { name: 'Sección' }).waitFor();
  return ll;
}

test('cuentas: piezas por sección, lo pendiente fuera y las tolvas quitadas', async () => {
  const { piezas, pendiente, quitadas, esTolva, confRecambios } = await import('../src/almacen/recambios');
  const t = tablas();
  const c = { familias: t.familias, articulos: t.articulos, fichas: new Map(t['almacen.fichas'].map((f) => [f.articulo_id, f])), maquinas: t.activos,
    movs: t['almacen.movimientos'], ajustesCrudos: new Map([['recambios', CONF]]) } as never;
  const conf = confRecambios(c);
  expect(piezas(c, conf.secciones[0]).map((a) => a.codigo)).toEqual(['BE-01', 'BE-02']);
  const D = { fuera: t['almacen.fuera'], vueltas: [{ id: 'v1', fuera_id: 'g1', fecha: antes(1), tipo: 'chatarra', cantidad: 1, articulo_id: null, importe: null, albaran: null, movimiento_id: null }] } as never;
  expect(pendiente(D, (D as { fuera: never[] }).fuera[0])).toEqual({ guardadas: 1, taller: 0 });
  expect(pendiente(D, (D as { fuera: never[] }).fuera[1])).toEqual({ guardadas: 0, taller: 1 });
  expect(esTolva(c, conf, t.articulos[3] as never)).toBe(true);
  expect(quitadas(c, conf, D, TOL)).toBe(1);    // 1 de partida + 1 cambio − 1 al taller
});

test('registrar un cambio: barra rota guardada para recuperar y el tornillo roto con ella', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Registrar cambio' }).click();
  const v = page.getByRole('dialog', { name: 'Cambio de barra expulsora' });
  await v.getByLabel('Inyectora').selectOption({ label: 'F27' });
  await expect(v.getByLabel('Barra expulsora')).toHaveValue(BE1);           // la única de la F27
  await expect(v.getByLabel('Sale de')).toHaveValue(PN2);                   // producción de su nave, con stock
  await v.getByRole('group', { name: 'Cuántas' }).getByRole('button', { name: '2' }).click();
  await v.getByRole('group', { name: 'Motivo' }).getByRole('button', { name: 'Rotura' }).click();
  await v.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(v.getByRole('alert')).toContainText('guardarla para recuperar');
  await v.getByRole('group', { name: 'Pieza rota' }).getByRole('button', { name: 'Guardar para recuperar' }).click();
  await v.getByLabel('También se ha roto el tornillo tope').check();
  await v.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/apuntar_cambio_recambio').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/apuntar_cambio_recambio')[0]).toMatchObject({ p: { maquina: F27, articulo: BE1, almacen: PN2, cantidad: 2, motivo: 'ROTURA', seccion: 'barra',
    guardar: true, tornillo: { articulo: TT, almacen: GEN, cantidad: 1 } } });
  expect(err).toEqual([]);
});

test('barras rotas: mandar a recuperar y que vuelvan convertidas en otra (una a chatarra)', async ({ page }) => {
  const err = vigilar(page);
  const t = tablas();
  const ll = await abrir(page, t);
  const s = page.getByRole('region', { name: 'Barras rotas para recuperar' });
  await expect(s.getByText('BE-01 · Barra expulsora 01 × 2')).toBeVisible();
  await expect(s.getByText(/Faltan barras y hay 2 guardadas/)).toBeVisible();
  await s.getByRole('button', { name: 'Mandar a recuperar' }).click();
  const v = page.getByRole('dialog', { name: 'Mandar barras a recuperar' });
  await v.getByLabel('Taller').selectOption(TALLER);
  await v.getByRole('button', { name: 'Mandar (1)' }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/fuera').length).toBe(1);
  expect(llamadas(ll, 'PATCH', '/rest/v1/fuera')[0]).toMatchObject({ proveedor_id: TALLER });
  // ya en el taller (lo que devuelve la base de datos al recargar)
  t['almacen.fuera'][0] = { ...t['almacen.fuera'][0], enviado: antes(1), proveedor_id: TALLER } as never;
  const ll2 = await abrir(page, t);
  await page.getByRole('region', { name: 'Barras rotas para recuperar' }).getByRole('button', { name: 'Han vuelto' }).click();
  const w = page.getByRole('dialog', { name: 'Han vuelto del taller' });
  await w.getByLabel('Convertidas en').selectOption(BE2);
  await w.getByLabel('Cuántas vuelven').fill('1');
  await w.getByLabel('A chatarra (sin arreglo)').fill('1');
  await w.getByLabel('Importe del albarán (€)').fill('35,5');
  await w.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => llamadas(ll2, 'POST', '/rest/v1/rpc/apuntar_vuelta_fuera').length).toBe(1);
  expect(llamadas(ll2, 'POST', '/rest/v1/rpc/apuntar_vuelta_fuera')[0]).toMatchObject({ p: { fuera: 'g1', cantidad: 1, chatarra: 1, articulo: BE2, importe: 35.5 } });
  expect(err).toEqual([]);
});

test('horno: piezas por grupo y tolvas (quitadas, en el taller, enviar)', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('group', { name: 'Sección' }).getByRole('button', { name: 'Horno' }).click();
  const s = page.getByRole('region', { name: 'Tolvas del horno' });
  await expect(s.getByText('Tolva de hierro: quitadas')).toBeVisible();
  await expect(s.getByText(/Tolva de hierro × 1/)).toBeVisible();
  await s.getByRole('button', { name: 'Enviar a reparar' }).click();
  const v = page.getByRole('dialog', { name: 'Enviar tolvas a reparar' });
  await expect(v.getByLabel(/Tolva de hierro · cuántas \(hay 1 quitadas\)/)).toHaveValue('1');
  await v.getByRole('button', { name: 'Enviar' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/fuera').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/fuera')[0]).toMatchObject({ clase: 'reparar', articulo_id: TOL, cantidad: 1 });
  await page.getByText(/^Horno \(2\)/).click();
  await expect(page.getByRole('heading', { name: 'Conos (1)' })).toBeVisible();
  expect(err).toEqual([]);
});

test('ajustes de barras y horno: guardar secciones y motivos', async ({ page }) => {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc });
  await page.goto('./#/m/almacen/ajustes');
  const s = page.getByRole('region', { name: 'Barras y horno' });
  await s.getByLabel(/Motivos del cambio/).fill('ROTURA\nfuga\nOTRO');
  await s.getByRole('button', { name: 'Guardar los ajustes de barras y horno' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBe(1);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'recambios', p_valor: { motivos: ['ROTURA', 'FUGA', 'OTRO'],
    secciones: [{ codigo: 'barra', por_maquina: 4, recuperar: true }, { codigo: 'tornillo' }, { codigo: 'horno', grupos: ['Conos', 'Tolvas'] }] } });
});

test('Barras y horno en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  expect(await desbordes(page), 'barras').toEqual([]);
  await page.getByText(/^Por inyectora/).click();
  await page.getByLabel('Inyectora').selectOption({ label: 'F27' });
  expect(await desbordes(page), 'por inyectora').toEqual([]);
  await page.getByRole('button', { name: 'Registrar cambio', exact: true }).click();
  expect(await desbordes(page), 'cambio').toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('group', { name: 'Sección' }).getByRole('button', { name: 'Horno' }).click();
  expect(await desbordes(page), 'horno').toEqual([]);
});
