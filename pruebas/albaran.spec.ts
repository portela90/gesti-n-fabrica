// Almacén → Apuntar → «📷 Leer albarán»: lo leído por la IA (simulada) o por el lector del móvil (texto simulado) se revisa y se guarda;
// lo corregido se aprende; recuperación de pistones con su llegada en Pistones usados. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'c8c8c8c8-0000-0000-0000-000000000001';
const GEN = 'c8c8c8c8-0000-0000-0000-0000000000a1';
const GU = 'c8c8c8c8-0000-0000-0000-0000000000d1', TR = 'c8c8c8c8-0000-0000-0000-0000000000d2', P80 = 'c8c8c8c8-0000-0000-0000-0000000000d3', P90 = 'c8c8c8c8-0000-0000-0000-0000000000d4';
const PV = 'c8c8c8c8-0000-0000-0000-0000000000b1', TALLER = 'c8c8c8c8-0000-0000-0000-0000000000b2';
const PERMISOS = ['almacen.stock.ver', 'almacen.movimiento.apuntar'];
const hoy = () => new Date().toLocaleDateString('sv-SE');
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const sesion = { usuario: { id: USUARIO.id, nombre: 'Persona Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos: PERMISOS }] };
const CONF = { familia: 'piston', diametros: ['Ø 80', 'Ø 90'], motivos: [], destinos: [], rebaje: { 'Ø 80': [], 'Ø 90': ['Ø 80'] }, taller: TALLER, plazo_defecto: 28 };
const mov = (o: Record<string, unknown>) => ({ id: `m${Math.random()}`, empresa_id: U, fecha: antes(20), tipo: 'entrada', articulo_id: GU, almacen_id: GEN, destino_id: null, cantidad: 10, contado: null,
  teorico: null, centro_id: null, activos: [], persona_id: null, gestor_id: null, proveedor_id: PV, albaran: null, pedido_en: null, motivo: null, perdida: false, nota: null, origen: null, extra: {},
  creado: `${antes(20)}T10:00:00Z`, creado_por: null, ...o });
const tablas = () => ({
  familias: [{ id: 'fc', empresa_id: U, codigo: 'consumible', nombre: 'Consumibles', orden: 0, baja: null }, { id: 'fp', empresa_id: U, codigo: 'piston', nombre: 'Pistones', orden: 1, baja: null }],
  articulos: [{ id: GU, empresa_id: U, codigo: 'GU-9', nombre: 'Guantes de nitrilo', unidad: 'ud', minimo: 0, familia_id: 'fc', baja: null },
    { id: TR, empresa_id: U, codigo: 'TR', nombre: 'Trapos', unidad: 'kg', minimo: 0, familia_id: 'fc', baja: null },
    { id: P80, empresa_id: U, codigo: 'P80', nombre: 'Pistón Ø 80', unidad: 'ud', minimo: 0, familia_id: 'fp', baja: null },
    { id: P90, empresa_id: U, codigo: 'P90', nombre: 'Pistón Ø 90', unidad: 'ud', minimo: 0, familia_id: 'fp', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [], activos: [], personas: [],
  proveedores: [{ id: PV, empresa_id: U, codigo: 'sum', nombre: 'Suministros Inventados', contacto: { cif: 'B12345678' }, baja: null },
    { id: TALLER, empresa_id: U, codigo: 'taller', nombre: 'Taller Inventado', contacto: {}, baja: null }],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'pistones', valor: CONF }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.stock': [], 'almacen.pistones': [], 'almacen.sap': [],
  'almacen.fichas': [{ articulo_id: P80, empresa_id: U, atributos: { diametro: 'Ø 80' }, maquinas: [], almacen_principal_id: GEN },
    { articulo_id: P90, empresa_id: U, atributos: { diametro: 'Ø 90' }, maquinas: [], almacen_principal_id: GEN }],
  'almacen.usados': [{ id: 'u1', empresa_id: U, fecha: antes(10), tipo: 'cuenta', datos: { zonas: {}, R: {}, M: { 'Ø 90': 4 }, C: {} }, movimientos: [], creado: `${antes(10)}T08:00:00Z`, creado_por: null }],
  'almacen.movimientos': [mov({ albaran: 'A-77' }), mov({}), mov({})],
  'almacen.albaran_textos': [{ id: 't1', empresa_id: U, texto: 'trapo blanco algodon', articulo_id: TR }],
});
const posts = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], ruta: string) => ll.filter((l) => l.metodo === 'POST' && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, mock: { ia?: unknown; ocr?: string }) {
  await page.addInitScript((m) => { const w = window as unknown as Record<string, unknown>; if (m.ia) w.__ALB_MOCK = m.ia; if (m.ocr != null) w.__OCR_MOCK = m.ocr; }, mock);
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc: { apuntar_usados: () => 'nuevo' } });
  await page.goto('./#/m/almacen/apuntar');
  await page.getByLabel('Foto del albarán').setInputFiles({ name: 'alb.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff]) });
  return ll;
}

test('leído por la IA: revisar, corregir un artículo (se aprende) y guardar las entradas', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page, { ia: { datos: { proveedor: 'Suministros Inventados', albaran: 'A-91', fecha: antes(1), tipo: 'compra', confianza: 'alta',
    lineas: [{ texto: 'GUANTE NITRILO T9', cantidad: 12, unidad: 'ud', art: 'a1' }, { texto: 'TRAPO BLANCO ALGODÓN', cantidad: 5, unidad: 'kg', art: null },
      { texto: 'BAYETA AZUL', cantidad: 3, unidad: 'ud', art: null }] } } });
  const v = page.getByRole('dialog', { name: 'Albarán leído' });
  await expect(v.getByLabel('Proveedor')).toHaveValue(PV);
  await expect(v.getByLabel('Nº de albarán')).toHaveValue('A-91');
  await expect(v.getByLabel('Artículo de GUANTE NITRILO T9')).toHaveValue(GU);           // el que dice la IA
  await expect(v.getByLabel('Artículo de TRAPO BLANCO ALGODÓN')).toHaveValue(TR);        // lo aprendido
  await v.getByLabel('Artículo de BAYETA AZUL').selectOption(TR);                          // a mano: se aprende
  expect(await desbordes(page)).toEqual([]);
  await v.getByRole('button', { name: 'Guardar entradas' }).click();
  await expect.poll(() => posts(ll, '/rest/v1/movimientos').length).toBe(1);
  const filas = posts(ll, '/rest/v1/movimientos')[0] as Record<string, unknown>[];
  expect(filas).toHaveLength(3);
  expect(filas[0]).toMatchObject({ tipo: 'entrada', articulo_id: GU, cantidad: 12, almacen_id: GEN, proveedor_id: PV, albaran: 'A-91', fecha: antes(1), empresa_id: U });
  await expect.poll(() => posts(ll, '/rest/v1/albaran_textos').length).toBe(1);
  // se aprende lo confirmado que no estaba (lo de la IA y lo elegido a mano); lo ya aprendido, no
  expect(posts(ll, '/rest/v1/albaran_textos')[0]).toEqual([{ empresa_id: U, texto: 'guante nitrilo t9', articulo_id: GU, creado_por: USUARIO.id },
    { empresa_id: U, texto: 'bayeta azul', articulo_id: TR, creado_por: USUARIO.id }]);
  expect(err).toEqual([]);
});

test('avisa si el albarán ya está y si una cantidad es rara; hay que confirmarla', async ({ page }) => {
  const ll = await abrir(page, { ia: { datos: { proveedor: null, albaran: 'A-77', fecha: null, lineas: [{ texto: 'GUANTE NITRILO', cantidad: 500, art: 'a1' }] } } });
  const v = page.getByRole('dialog', { name: 'Albarán leído' });
  await expect(v.getByText(/el albarán A-77 ya está apuntado/)).toBeVisible();
  await expect(v.getByRole('alert')).toContainText('es mucho más de lo normal');
  await v.getByRole('button', { name: 'Guardar entradas' }).click();
  await page.waitForTimeout(200);
  expect(posts(ll, '/rest/v1/movimientos')).toHaveLength(0);
  await v.getByRole('button', { name: 'Están bien' }).click();
  await v.getByRole('button', { name: 'Guardar entradas' }).click();
  await expect.poll(() => posts(ll, '/rest/v1/movimientos').length).toBe(1);
});

test('sin IA, el lector del móvil: proveedor por el CIF, nº, fecha y líneas conocidas', async ({ page }) => {
  const ll = await abrir(page, { ocr: 'SUMINISTROS SL  CIF B-12345678\nAlbarán nº 2026/0415\nFecha 03/11/2026\nGU-9 Guantes de nitrilo talla 9  20  1,20\nTrapo blanco algodon 7,5\nTOTAL 31,00\nCosa rara sin numero' });
  const v = page.getByRole('dialog', { name: 'Albarán leído' });
  await expect(v.getByText('Leído sin IA')).toBeVisible();
  await expect(v.getByLabel('Proveedor')).toHaveValue(PV);
  await expect(v.getByLabel('Nº de albarán')).toHaveValue('2026/0415');
  await expect(v.getByLabel('Fecha')).toHaveValue('2026-11-03');
  await expect(v.getByLabel(/^Artículo de GU-9 Guantes/)).toHaveValue(GU);
  await expect(v.getByLabel(/^Cantidad de GU-9 Guantes/)).toHaveValue('20');
  await expect(v.getByLabel('Cantidad de Trapo blanco algodon')).toHaveValue('7,5');
  await v.getByRole('button', { name: 'Guardar entradas' }).click();
  await expect.poll(() => posts(ll, '/rest/v1/movimientos').length).toBe(1);
  expect((posts(ll, '/rest/v1/movimientos')[0] as unknown[]).length).toBe(2);
});

test('recuperación de pistones: entran como recuperados y, si cuadra con el taller, la llegada en Pistones usados', async ({ page }) => {
  const ll = await abrir(page, { ia: { datos: { proveedor: 'Taller Inventado', albaran: 'R-5', fecha: hoy(), tipo: 'recuperacion',
    lineas: [{ texto: 'RECUP. PISTONES DE Ø90 A Ø80', cantidad: 3, desde: '90', hasta: '80', especial: false, art: null }] } } });
  const v = page.getByRole('dialog', { name: 'Albarán leído' });
  await expect(v.getByLabel('Artículo de RECUP. PISTONES DE Ø90 A Ø80')).toHaveValue(P80);
  await expect(v.getByText('Era Ø 90 → vuelve como Ø 80')).toBeVisible();
  await expect(v.getByRole('button', { name: 'Recuperados' })).toHaveAttribute('aria-pressed', 'true');
  await v.getByRole('button', { name: 'Guardar entradas' }).click();
  await expect.poll(() => posts(ll, '/rest/v1/rpc/apuntar_usados').length).toBe(1);
  expect(posts(ll, '/rest/v1/rpc/apuntar_usados')[0]).toMatchObject({ p_tipo: 'recep', p_datos: { ok: { 'Ø 90': 3 }, como: { 'Ø 90': 'Ø 80' }, albaran: 'R-5', almacen: GEN },
    p_entradas: [{ articulo: P80, cantidad: 3, nota: 'Recuperado por Taller Inventado (era Ø 90)' }] });
  expect(posts(ll, '/rest/v1/movimientos')).toHaveLength(0);
  expect(posts(ll, '/rest/v1/albaran_textos')).toHaveLength(0);   // las recuperaciones no se aprenden
});
