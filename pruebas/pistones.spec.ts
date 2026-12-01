// Almacén → Pistones (trozo 2a): registrar un cambio, stock por Ø, zona de usados (retirar, taller, chatarra), SAP e informe,
// y las cuentas de la zona como la vieja. Unidad, máquinas, personas y pistones inventados.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'b2b2b2b2-0000-0000-0000-000000000001';
const N1 = 'b2b2b2b2-0000-0000-0000-0000000000c1', N2 = 'b2b2b2b2-0000-0000-0000-0000000000c2';
const GEN = 'b2b2b2b2-0000-0000-0000-0000000000a1', PN2 = 'b2b2b2b2-0000-0000-0000-0000000000a2';
const P80 = 'b2b2b2b2-0000-0000-0000-0000000000d1', P90 = 'b2b2b2b2-0000-0000-0000-0000000000d2';
const F27 = 'b2b2b2b2-0000-0000-0000-0000000000e1', F30 = 'b2b2b2b2-0000-0000-0000-0000000000e2';
const OP = 'b2b2b2b2-0000-0000-0000-0000000000f1';
const TALLER = 'b2b2b2b2-0000-0000-0000-0000000000b1';
const ENCARGADO = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.pedido.apuntar',
  'almacen.dotacion.editar', 'almacen.sap.apuntar'];
const hoy = () => new Date().toLocaleDateString('sv-SE');
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const CONF = { familia: 'piston', diametros: ['Ø 80', 'Ø 90'], motivos: ['DESGASTE', 'ROTURA'], taller: TALLER, plazo_defecto: 28,
  destinos: [{ codigo: 'zona', nombre: 'Zona de pistones usados', zona: true }, { codigo: 'eje', nombre: 'Queda puesto en el eje', en_eje: true }, { codigo: 'desechado', nombre: 'Desechado' }],
  rebaje: { 'Ø 80': [], 'Ø 90': ['Ø 80'] } };
const sesion = (permisos: string[]) => ({ usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos }] });
let k = 0;
const cambio = (o: Record<string, unknown>) => ({ id: `pc${++k}`, empresa_id: U, fecha: antes(5), activo_id: F27, diametro: 'Ø 80', cantidad: 1, motivo: 'DESGASTE', destino: 'zona',
  persona_id: null, quien_texto: 'KEPA', relevo: 'Mañana', gestor_id: null, nota: null, movimiento_id: null, origen: null, extra: {}, creado: `${antes(5)}T10:0${k}:00Z`, creado_por: null, ...o });
const tablas = () => { k = 0; return ({
  familias: [{ id: 'fp', empresa_id: U, codigo: 'piston', nombre: 'Pistones', orden: 0, baja: null }],
  articulos: [{ id: P80, empresa_id: U, codigo: 'PIST-80', nombre: 'Pistón Ø 80', unidad: 'ud', minimo: 4, familia_id: 'fp', baja: null },
    { id: P90, empresa_id: U, codigo: 'PIST-90', nombre: 'Pistón Ø 90', unidad: 'ud', minimo: 1, familia_id: 'fp', baja: null }],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null },
    { id: PN2, empresa_id: U, codigo: 'n2', nombre: 'Almacén producción N2', tipo: 'produccion', centro_id: N2, orden: 2, baja: null }],
  centros: [{ id: N1, empresa_id: U, codigo: 'nave', nombre: 'NAVE 1', baja: null }, { id: N2, empresa_id: U, codigo: 'nave-2', nombre: 'NAVE 2', baja: null }],
  activos: [{ id: F27, empresa_id: U, codigo: 'F27', nombre: null, centro_id: N2, baja: null }, { id: F30, empresa_id: U, codigo: 'F30', nombre: null, centro_id: N1, baja: null }],
  proveedores: [{ id: TALLER, empresa_id: U, codigo: 'taller-x', nombre: 'Taller Inventado', contacto: {}, baja: null }],
  personas: [{ id: OP, empresa_id: U, nombre: 'Operario 37', baja: null }],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'pistones', valor: CONF },
    { empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'chatarra', valor: { eur_kg_ref: 8 } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.eje_modelos': [], 'almacen.ejes': [], 'almacen.eje_reparaciones': [], 'almacen.eje_cuarentena': [],
  'almacen.fichas': [{ articulo_id: P80, empresa_id: U, atributos: { diametro: 'Ø 80' }, maquinas: [], almacen_principal_id: GEN },
    { articulo_id: P90, empresa_id: U, atributos: { diametro: 'Ø 90' }, maquinas: [], almacen_principal_id: GEN }],
  'almacen.stock': [{ empresa_id: U, articulo_id: P80, almacen_id: GEN, cantidad: 6 }, { empresa_id: U, articulo_id: P80, almacen_id: PN2, cantidad: 2 }],
  'almacen.movimientos': [],
  'almacen.pistones': [cambio({}), cambio({ diametro: 'Ø 90', destino: 'zona' }), cambio({ activo_id: F30, destino: 'desechado' })],
  'almacen.sap': [{ id: 's1', empresa_id: U, piston_id: 'pc3', movimiento_id: null, fecha: antes(4), creado_por: null }],
  'almacen.usados': [{ id: 'u1', empresa_id: U, fecha: antes(10), tipo: 'cuenta', datos: { zonas: { [N1]: { 'Ø 90': 1 }, [N2]: {} }, R: { 'Ø 90': 2 }, M: {}, C: { 'Ø 80': 3 } },
    movimientos: [], creado: `${antes(10)}T08:00:00Z`, creado_por: null }],
}); };
const rpc = { apuntar_cambio_piston: () => 'nuevo', apuntar_usados: () => 'nuevo', guardar_ajuste: () => null };
const posts = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], ruta: string) => ll.filter((l) => l.metodo === 'POST' && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page, t = tablas()) {
  const ll = await simular(page, { dentro: true, sesion: sesion(ENCARGADO), tablas: t, rpc });
  await page.goto('./#/m/almacen/pistones');
  await page.getByRole('region', { name: 'Stock de pistones' }).waitFor();
  return ll;
}

test('cuentas de la zona de usados: los cambios «a la zona» se suman en la zona de su nave desde el recuento', async () => {
  const { estadoUsados, urgeRecuperar } = await import('../src/almacen/pistones');
  const t = tablas();
  const c = { centros: t.centros, maquinas: t.activos, familias: t.familias, articulos: t.articulos, fichas: new Map(t['almacen.fichas'].map((f) => [f.articulo_id, f])),
    stock: new Map([[P80, new Map([[GEN, 1]])]]), movs: [], proveedores: [], ajustes: { prevision: { plazo: 7 } } } as never;
  const P = { conf: CONF, cambios: t['almacen.pistones'], sap: [], usados: t['almacen.usados'], chatarra: { eur_kg_ref: 8, pesos: {} }, informe: {} } as never;
  const E = estadoUsados(c, P)!;
  expect(E.ZN[N2]['Ø 80']).toBe(1);   // F27 está en la Nave 2
  expect(E.ZN[N2]['Ø 90']).toBe(1);
  expect(E.ZN[N1]['Ø 90']).toBe(1);   // del recuento; el desechado de la F30 no suma
  expect(E.S['Ø 90']).toMatchObject({ Z: 2, R: 2, M: 0 });
  expect(E.tot.C).toBe(3);
  // Ø 80 bajo mínimo (hay 1, mínimo 4) y hay Ø 90 usados que se rebajan a 80
  expect(urgeRecuperar(c, P, E)).toEqual([{ d: 'Ø 80', fuentes: [{ d: 'Ø 90', n: 4 }] }]);
});

test('registrar un cambio de pistón: máquina, Ø por botones (propone el último), usado, motivo, y se descuenta del almacén de su nave', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Registrar cambio' }).click();
  const v = page.getByRole('dialog', { name: 'Cambio de pistón' });
  await v.getByRole('button', { name: 'No se sabe' }).click();
  await v.getByLabel('Inyectora').selectOption({ label: 'F27' });
  await expect(v.getByRole('group', { name: 'Diámetro' }).getByRole('button', { name: 'Ø 90' })).toHaveAttribute('aria-pressed', 'true');   // el último de la F27
  await v.getByRole('group', { name: 'Diámetro' }).getByRole('button', { name: 'Ø 80' }).click();
  await v.getByRole('group', { name: 'Qué ha sido del pistón usado' }).getByRole('button', { name: 'Zona de pistones usados' }).click();
  await v.getByRole('group', { name: 'Motivo del cambio' }).getByRole('button', { name: 'ROTURA' }).click();
  await expect(v.getByLabel('De almacén')).toHaveValue(PN2);   // la F27 es de la Nave 2 y allí hay
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => posts(ll, '/rest/v1/rpc/apuntar_cambio_piston').length).toBeGreaterThan(0);
  expect(posts(ll, '/rest/v1/rpc/apuntar_cambio_piston')[0]).toMatchObject({ p: { empresa: U, activo: F27, diametro: 'Ø 80', cantidad: 1, motivo: 'ROTURA', destino: 'zona',
    extra: { quien_no_se_sabe: true }, descontar: { articulo: P80, almacen: PN2 } } });
  expect(err).toEqual([]);
});

test('sin motivo avisa una vez; un consumo de pistón suelto se manda a «Registrar cambio»', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Registrar cambio' }).click();
  const v = page.getByRole('dialog', { name: 'Cambio de pistón' });
  await v.getByLabel('Inyectora').selectOption({ label: 'F30' });
  await v.getByRole('group', { name: 'Diámetro' }).getByRole('button', { name: 'Ø 90' }).click();
  await v.getByRole('group', { name: 'Qué ha sido del pistón usado' }).getByRole('button', { name: 'Desechado' }).click();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v.getByRole('alert')).toContainText('Falta el motivo');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => posts(ll, '/rest/v1/rpc/apuntar_cambio_piston').length).toBeGreaterThan(0);
  expect(posts(ll, '/rest/v1/rpc/apuntar_cambio_piston')[0]).toMatchObject({ p: { motivo: '', descontar: { articulo: P90, almacen: GEN } } });   // sin stock: su almacén principal
  await page.goto('./#/m/almacen/apuntar');
  await page.getByRole('button', { name: 'Consumo', exact: true }).click();
  const f = page.getByRole('dialog', { name: 'Apuntar un movimiento' });
  await f.getByLabel('Buscar artículo').fill('pistón ø 80');
  await expect(f.locator('.aviso-linea')).toContainText('Es un pistón');
});

test('zona de usados: retirar en dos pasos (contar y separar) y enviar al taller rebajados', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const ll = await abrir(page);
  await page.getByText(/^Pistones usados/).click();
  const tabla = page.getByRole('table', { name: 'Pistones usados por sitio' });
  await expect(tabla.locator('tr', { hasText: 'Ø 90' })).toContainText('2');
  await page.getByRole('button', { name: 'Retirar de la zona de NAVE 2' }).click();
  let v = page.getByRole('dialog', { name: /Retirar de la zona de NAVE 2 · 1\/2/ });
  await v.getByLabel('hay Ø 80').fill('1');
  await v.getByRole('button', { name: 'Siguiente' }).click();
  await expect(v.getByRole('alert')).toContainText('Ø 90');
  await v.getByLabel('hay Ø 90').fill('0');
  await v.getByRole('button', { name: 'Siguiente' }).click();
  v = page.getByRole('dialog', { name: /2\/2 separar/ });
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => posts(ll, '/rest/v1/rpc/apuntar_usados').length).toBeGreaterThan(0);
  expect(posts(ll, '/rest/v1/rpc/apuntar_usados')[0]).toMatchObject({ p_tipo: 'clasif', p_datos: { centro: N2, esp: { 'Ø 80': 1, 'Ø 90': 1 }, enc: { 'Ø 80': 1, 'Ø 90': 0 },
    falta: { 'Ø 90': 1 }, des: { 'Ø 80': 1 } } });
  // enviar al taller lo que está para recuperar (2 de Ø 90, rebajados a Ø 80)
  await page.getByRole('button', { name: 'Enviar a Taller Inventado' }).click();
  v = page.getByRole('dialog', { name: 'Enviar a Taller Inventado' });
  await v.getByLabel('c Ø 90').fill('2');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v).toBeHidden();
  expect(posts(ll, '/rest/v1/rpc/apuntar_usados')[1]).toMatchObject({ p_tipo: 'envio', p_datos: { c: { 'Ø 90': 2 }, a: { 'Ø 90': 'Ø 80' } } });
});

test('SAP: los pendientes, marcarlos y el informe diario', async ({ page }) => {
  const ll = await abrir(page);
  await expect(page.getByRole('button', { name: /2 pistones sin pasar a SAP/ })).toBeVisible();
  await page.getByRole('button', { name: /2 pistones sin pasar a SAP/ }).click();
  await page.getByRole('button', { name: 'Elegir todos' }).click();
  await page.getByRole('button', { name: /Marcar 2 como metidos en SAP/ }).click();
  await expect.poll(() => posts(ll, '/rest/v1/sap').length).toBeGreaterThan(0);
  expect((posts(ll, '/rest/v1/sap')[0] as unknown[]).length).toBe(2);
  await page.getByRole('button', { name: '⋯ Más' }).click();
  await page.getByRole('button', { name: 'Informe diario' }).click();
  const v = page.getByRole('dialog', { name: 'Informe diario de pistones' });
  await v.getByLabel('Desde').fill(antes(30));
  await expect(v.locator('.texto-pedido')).toContainText('- Ø 80 [PIST-80]: 2');
  await v.getByRole('button', { name: 'Marcar como enviado' }).click();
  await expect.poll(() => posts(ll, '/rest/v1/rpc/guardar_ajuste').length).toBeGreaterThan(0);
  expect(posts(ll, '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'informe_pistones', p_valor: { ultimo: hoy() } });
});

test('informe diario: lo apuntado tarde sí sale, lo ya enviado no se repite, y lleva las pérdidas (cotejo, 30/11)', async ({ page }) => {
  const t = tablas();
  t.ajustes.push({ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'informe_pistones', valor: { ultimo: antes(5), enviado_en: `${antes(5)}T12:00:00.000Z` } } as never);
  t['almacen.pistones'].push(cambio({ diametro: 'Ø 90', creado: `${antes(5)}T15:00:00Z` }));   // con fecha ya enviada, apuntado después de enviar
  t['almacen.movimientos'].push({ id: 'mp', empresa_id: U, fecha: antes(2), tipo: 'salida', articulo_id: P80, almacen_id: GEN, destino_id: null, cantidad: 1, contado: null, teorico: null,
    centro_id: null, activos: [], persona_id: null, gestor_id: null, proveedor_id: null, albaran: null, pedido_en: null, motivo: null, perdida: true, nota: 'robado', origen: null, extra: {},
    creado: `${antes(2)}T09:00:00Z`, creado_por: null } as never);
  const ll = await abrir(page, t);
  await page.getByRole('button', { name: '⋯ Más' }).click();
  await page.getByRole('button', { name: 'Informe diario' }).click();
  const v = page.getByRole('dialog', { name: 'Informe diario de pistones' });
  await expect(v.locator('.texto-pedido')).toContainText('- Ø 90 [PIST-90]: 1');
  await expect(v.locator('.texto-pedido')).not.toContainText('Ø 80 [PIST-80]');
  await expect(v.locator('.texto-pedido')).toContainText('PERDIDOS O ROBADOS (dar como consumidos)');
  await expect(v.locator('.texto-pedido')).toContainText('Ø 80: 1 · robado');
  await v.getByLabel('Incluir también lo ya enviado').check();
  await expect(v.locator('.texto-pedido')).toContainText('- Ø 80 [PIST-80]: 2');
  await v.getByRole('button', { name: 'Marcar como enviado' }).click();
  await expect.poll(() => posts(ll, '/rest/v1/rpc/guardar_ajuste').length).toBeGreaterThan(0);
  const g = posts(ll, '/rest/v1/rpc/guardar_ajuste')[0] as { p_valor: { ultimo: string; enviado_en: string } };
  expect(g.p_valor.ultimo).toBe(hoy()); expect(Date.parse(g.p_valor.enviado_en)).toBeGreaterThan(Date.now() - 60000);
});

test('ajustes de pistones: diámetros, motivos, destinos, rebaje y chatarra', async ({ page }) => {
  const ll = await simular(page, { dentro: true, sesion: sesion(ENCARGADO), tablas: tablas(), rpc });
  await page.goto('./#/m/almacen/ajustes');
  const s = page.getByRole('region', { name: 'Pistones' });
  await s.getByLabel('Diámetros (uno por línea, en orden)').fill('Ø 80\nØ 90\nØ 100');
  await s.locator('tr').filter({ has: page.locator('td > b', { hasText: /^Ø 100$/ }) }).getByLabel('Ø 90').check();
  await s.getByLabel('€/kg').fill('7,5');
  await s.getByRole('button', { name: 'Guardar los ajustes de pistones' }).click();
  await expect(page.locator('.aviso')).toContainText('Ajustes de pistones guardados');
  await expect.poll(() => posts(ll, '/rest/v1/rpc/guardar_ajuste').length).toBeGreaterThan(0);
  const g = posts(ll, '/rest/v1/rpc/guardar_ajuste') as { p_clave: string; p_valor: Record<string, unknown> }[];
  expect(g[0]).toMatchObject({ p_clave: 'pistones', p_valor: { diametros: ['Ø 80', 'Ø 90', 'Ø 100'], rebaje: { 'Ø 100': ['Ø 90'], 'Ø 90': ['Ø 80'] } } });
  expect(g[1]).toMatchObject({ p_clave: 'chatarra', p_valor: { eur_kg_ref: 7.5 } });
});

test('Pistones en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  expect(await desbordes(page), 'pistones').toEqual([]);
  await page.getByText(/^Pistones usados/).click();
  expect(await desbordes(page), 'usados').toEqual([]);
  await page.getByRole('button', { name: 'Registrar cambio' }).click();
  expect(await desbordes(page), 'cambio').toEqual([]);
});

test('por inyectora: cambios en 3 meses con «Alto» o «Vigilar» frente a la media y el consumo de cada máquina (cotejo, 30/11)', async ({ page }) => {
  const { porInyectora } = await import('../src/almacen/pistones');
  const ch = (m: string, f: string) => ({ activo_id: m, fecha: f, cantidad: 1, diametro: 'Ø 80' });
  const P = { cambios: [...[1, 5, 9, 13, 20, 30].map((d) => ch('A', antes(d))), ch('B', antes(3)), ch('C', antes(4))] } as never;
  const { F, media } = porInyectora(P, hoy());
  expect(Math.round(media * 100) / 100).toBe(2.67);
  expect(F[0]).toMatchObject({ maq: 'A', c3: 6, al: 'bad', dd: 1 });
  expect(F.find((x) => x.maq === 'B')!.al).toBe('');
  await abrir(page);
  await page.getByText(/^Por inyectora/).click();
  await expect(page.locator('.fila', { hasText: 'F27' }).first()).toContainText('2 en 3 meses');
  await expect(page.getByRole('region', { name: 'Consumo por máquina' }).or(page.locator('[aria-label="Consumo por máquina"]'))).toContainText('F27');
});

// ---------- sin red (1/12; como la vieja) ----------
test('sin red: el cambio de pistón se guarda en el móvil y se manda solo al volver la red, con su id (no se repite)', async ({ page }) => {
  const ll = await abrir(page);
  await page.route('**/rest/v1/rpc/apuntar_cambio_piston*', (r) => r.abort('internetdisconnected'));
  await page.getByRole('button', { name: /Registrar cambio/ }).first().click();
  const v = page.getByRole('dialog', { name: 'Cambio de pistón' });
  await v.getByRole('button', { name: 'No se sabe' }).click();
  await v.getByLabel('Inyectora').selectOption({ label: 'F30' });
  await expect(v.getByRole('group', { name: 'Diámetro' }).getByRole('button', { name: 'Ø 80' })).toHaveAttribute('aria-pressed', 'true');   // el último de la F30
  await v.getByRole('group', { name: 'Qué ha sido del pistón usado' }).getByRole('button', { name: 'Desechado' }).click();
  await v.getByRole('group', { name: 'Motivo del cambio' }).getByRole('button', { name: 'DESGASTE' }).click();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: '1 cosa por enviar' })).toBeVisible();
  expect(posts(ll, '/rest/v1/rpc/apuntar_cambio_piston')).toHaveLength(0);
  await page.unroute('**/rest/v1/rpc/apuntar_cambio_piston*');
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(page.getByText('por enviar')).toHaveCount(0);
  const p = (posts(ll, '/rest/v1/rpc/apuntar_cambio_piston')[0] as { p: Record<string, unknown> }).p;
  expect(p).toMatchObject({ activo: F30, diametro: 'Ø 80', motivo: 'DESGASTE', destino: 'desechado' });
  expect(String(p.id)).toMatch(/^[0-9a-f-]{36}$/);
});

test('sin red: Pistones se abre con lo último leído', async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(500);   // la copia se guarda en el móvil
  await page.route('**/rest/v1/pistones?**', (r) => r.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('region', { name: 'Stock de pistones' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' })).toBeVisible();
});
