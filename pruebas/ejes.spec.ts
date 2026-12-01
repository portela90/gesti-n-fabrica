// Almacén → Ejes (trozo 2b): cuarentena (poner número y preparar, recuperado con pistón salvado), enviar, recibir (OK / NO-OK),
// pedir al taller, modelos en el mínimo, ficha del eje (puesto en máquina) y avisos en Hoy. Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'c3c3c3c3-0000-0000-0000-000000000001';
const N2 = 'c3c3c3c3-0000-0000-0000-0000000000c2';
const F27 = 'c3c3c3c3-0000-0000-0000-0000000000e1', F56 = 'c3c3c3c3-0000-0000-0000-0000000000e2';
const MA = 'c3c3c3c3-0000-0000-0000-00000000aa01', MB = 'c3c3c3c3-0000-0000-0000-00000000aa02';
const TALLER = 'c3c3c3c3-0000-0000-0000-0000000000b1';
const PERM = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.movimiento.corregir', 'almacen.dotacion.editar', 'almacen.sap.apuntar'];
const hoy = () => new Date().toLocaleDateString('sv-SE');
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const eje = (id: string, codigo: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, modelo_id: MA, numero: Number(codigo.split('-')[1]), codigo, estado: 'planta',
  maquina_id: null, maquina_desde: null, marcado: true, contado: null, revisado: null, alta: null, obs: null, origen: null, extra: {}, ...o });
const rep = (id: string, eje_id: string, o: Record<string, unknown> = {}) => ({ id, empresa_id: U, eje_id, maquina_id: null, alta: antes(20), desperfecto: 'ROSCA ROTA', enviado: antes(19),
  llegado: null, recibido: null, albaran: null, importe: null, resultado: null, nook: false, devuelto: null, obs: null, traer: null, a_pedir: false, recuperado: false, recuento: false,
  cuarentena_id: null, origen: null, extra: {}, creado: `${antes(20)}T08:00:00Z`, ...o });
const tablas = () => ({
  centros: [{ id: N2, empresa_id: U, codigo: 'nave-2', nombre: 'NAVE 2', baja: null }],
  activos: [{ id: F27, empresa_id: U, codigo: 'F27', nombre: null, centro_id: N2, baja: null }, { id: F56, empresa_id: U, codigo: 'F56', nombre: null, centro_id: N2, baja: null }],
  proveedores: [{ id: TALLER, empresa_id: U, codigo: 'taller', nombre: 'Taller Inventado', contacto: { telefono: '600000000' }, baja: null }],
  personas: [], familias: [], articulos: [], almacenes: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'ejes', valor: { motivos_cuarentena: ['ROTURA', 'PISTÓN AGARROTADO'], agarrotado: 'PISTÓN AGARROTADO',
    motivos_manual: ['ROTURA', 'PISTÓN AGARROTADO', 'FUGA DE AGUA'], agarr_base: { rec: 1, rep: 1 } } },
    { empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'pistones', valor: { diametros: ['Ø 80', 'Ø 90'], taller: TALLER, destinos: [], motivos: [], rebaje: {} } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [], 'almacen.fichas': [], 'almacen.stock': [],
  'almacen.movimientos': [], 'almacen.pistones': [], 'almacen.sap': [], 'almacen.usados': [],
  'almacen.eje_modelos': [
    { id: MA, empresa_id: U, codigo: '2.7.A', referencia: 'MODELO A', largo: null, rosca: null, diametro_piston: null, inyectoras: [F27], minimo: 2, precio_reparacion: 200, geometria: {}, revisiones: [], documentos: [], notas: null, baja: null },
    { id: MB, empresa_id: U, codigo: '2.7.A"', referencia: 'MODELO A2', largo: null, rosca: null, diametro_piston: null, inyectoras: [F27, F56], minimo: 1, precio_reparacion: 200, geometria: {}, revisiones: [], documentos: [], notas: null, baja: null }],
  'almacen.ejes': [eje('e1', '2.7.A-1', { maquina_id: F27, maquina_desde: antes(30) }), eje('e2', '2.7.A-2', { maquina_id: F56 }), eje('e3', '2.7.A-3', { estado: 'reparacion', marcado: false }),
    eje('e4', '2.7.A-4', { estado: 'preparado' }), eje('e5', '2.7.A-5', { estado: 'revisar' })],
  'almacen.eje_reparaciones': [rep('r3', 'e3'), rep('r4', 'e4', { enviado: null }), rep('r5', 'e5', { llegado: antes(1) })],
  'almacen.eje_cuarentena': [{ id: 'q1', empresa_id: U, fecha: antes(2), maquina_id: F27, modelos: [MA], piston_id: 'p1', diametro: 'Ø 80', motivo: 'PISTÓN AGARROTADO', nota: null,
    manual: false, resuelta: null, resuelta_en: null, reparacion_id: null, origen: null }],
});
const rpc = { apuntar_usados: () => 'nuevo', guardar_ajuste: () => null };
const sesion = { usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null }, empresas: [{ id: U, codigo: 'fab', nombre: 'Fábrica P', modulos: ['almacen'], permisos: PERM }] };
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], metodo: string, ruta: string) => ll.filter((l) => l.metodo === metodo && l.ruta.startsWith(ruta)).map((l) => l.cuerpo);
async function abrir(page: Page) {
  const ll = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc });
  await page.goto('./#/m/almacen/ejes');
  await page.getByText(/ejes en planta/).waitFor();
  return ll;
}

test('cuentas: grupos de modelos que comparten máquina, en planta menos cuarentena, cuántos pedir', async () => {
  const { estadoGrupos, grupo, plantaGrupo, tasaRecup, laborables } = await import('../src/almacen/ejes');
  const t = tablas();
  const D = { modelos: t['almacen.eje_modelos'], ejes: t['almacen.ejes'], reps: t['almacen.eje_reparaciones'], cuarentena: t['almacen.eje_cuarentena'],
    conf: t.ajustes[0].valor } as never;
  const m = (D as { modelos: { id: string }[] }).modelos[0] as never;
  expect(grupo(D, m).length).toBe(2);           // 2.7.A y 2.7.A" comparten la F27
  expect(plantaGrupo(D, m)).toBe(1);            // 2 en planta − 1 en cuarentena
  const g = estadoGrupos(D)[0];
  expect(g).toMatchObject({ planta: 1, minimo: 2, maquinas: 2, taller: 1, llegados: 1 });
  expect(g.pedir).toBe(1);                      // falta = 2 − 1 + 1 = 2; menos 1 llegado = 1, y hay 1 sin pedir
  expect(tasaRecup(D)).toBeCloseTo(4 / 12, 5);
  expect(laborables('2026-11-20', '2026-11-24')).toBe(2);   // viernes → martes: lunes y martes
});

test('cuarentena: poner su número y prepararlo para enviar (propone el eje puesto en esa máquina)', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: /1 eje en cuarentena sin número/ }).click();
  await page.getByRole('button', { name: 'Poner número y preparar' }).click();
  const v = page.getByRole('dialog', { name: 'Eje de la F27' });
  await expect(v.getByLabel('Eje que se ha quitado')).toHaveValue('e1');
  await v.getByLabel('Desperfecto').fill('no se puede sacar el pistón');
  await v.getByRole('button', { name: 'Preparar para enviar' }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/eje_reparaciones').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'POST', '/rest/v1/eje_reparaciones')[0]).toMatchObject({ eje_id: 'e1', maquina_id: F27, desperfecto: 'NO SE PUEDE SACAR EL PISTÓN', cuarentena_id: 'q1' });
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/ejes').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/ejes')[0]).toMatchObject({ estado: 'preparado', maquina_id: null });
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/eje_cuarentena').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_cuarentena')[0]).toMatchObject({ resuelta: 'preparado' });
  expect(err).toEqual([]);
});

test('cuarentena de un agarrotado: recuperado en planta y el pistón sacado va a la zona de usados', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByText(/^Ejes en cuarentena/).click();
  await page.getByRole('button', { name: 'Recuperado en planta' }).click();
  const v = page.getByRole('dialog', { name: '¿Recuperado en planta?' });
  await v.getByRole('button', { name: 'Sí, lo hemos sacado' }).click();
  await expect(v.getByLabel(/Ø del pistón/)).toHaveValue('Ø 80');
  await v.getByRole('button', { name: 'Recuperado' }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/eje_cuarentena').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_cuarentena')[0]).toMatchObject({ resuelta: 'recuperado' });
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/apuntar_usados').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/apuntar_usados')[0]).toMatchObject({ p_tipo: 'saca', p_datos: { centro: N2, d: 'Ø 80', maquina: F27 } });
});

test('enviar preparados, recibir del taller (uno OK y otro NO-OK) y pedir al taller por WhatsApp', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: 'Enviar preparados (1)' }).click();
  await page.getByRole('dialog', { name: 'Enviar preparados al taller' }).getByRole('button', { name: 'Enviar (1)' }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones')[0]).toMatchObject({ enviado: hoy() });
  await page.getByRole('button', { name: 'Recibir del taller' }).click();
  const v = page.getByRole('dialog', { name: 'Recibir del taller' });
  await v.getByLabel(/2\.7\.A-3/).check();
  await v.getByLabel(/2\.7\.A-5/).check();
  await v.locator('.fila-recibir', { hasText: '2.7.A-5' }).getByLabel(/NO-OK/).check();
  await v.getByLabel('Por qué NO-OK 2.7.A-5').fill('sigue con fuga');
  await v.getByLabel('Albarán').fill('123A26');
  await v.getByRole('button', { name: 'Recibir (2)' }).click();
  await expect(v).toBeHidden();
  const p = llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones');
  expect(p).toContainEqual(expect.objectContaining({ resultado: 'ok', recibido: hoy(), albaran: '123A26' }));
  expect(p).toContainEqual(expect.objectContaining({ nook: true, obs: 'sigue con fuga' }));
  expect(llamadas(ll, 'PATCH', '/rest/v1/ejes')).toContainEqual(expect.objectContaining({ estado: 'devuelto' }));
});

test('pedir al taller: el WhatsApp lleva los ejes y «Ya lo he enviado» apunta el día', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: '⋯ Más' }).click();
  await page.getByRole('button', { name: 'Pedir al taller que traiga' }).click();
  const v = page.getByRole('dialog', { name: 'Pedir al taller que traiga' });
  await expect(v.locator('.texto-pedido')).toContainText('2.7.A-3');
  await expect(v.getByRole('link', { name: /WhatsApp a Taller Inventado/ })).toHaveAttribute('href', /wa\.me\/34600000000\?/);   // con el 34 delante (cotejo, 30/11)
  await v.getByRole('button', { name: /Ya lo he enviado/ }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones')[0]).toMatchObject({ traer: hoy(), a_pedir: false });
});

test('ficha del eje: puesto en otra máquina (el que estaba pasa a repuesto); avisos en Hoy', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByLabel('Buscar eje').fill('2.7.A-1');
  await page.locator('.lista .fila', { hasText: '2.7.A-1' }).click();
  const v = page.getByRole('dialog', { name: 'Eje 2.7.A-1' });
  await expect(v).toContainText('puesto en la F27');
  await v.getByRole('button', { name: 'Cambiar de máquina' }).click();
  await v.getByLabel('¿Dónde está puesto?').selectOption(F56);
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('.aviso')).toContainText('Puesto en la F56');
  const p = llamadas(ll, 'PATCH', '/rest/v1/ejes');
  expect(p[0]).toMatchObject({ maquina_id: null });            // el 2.7.A-2 deja la F56
  expect(p[1]).toMatchObject({ estado: 'planta', maquina_id: F56 });
  await page.goto('./#/m/almacen/hoy');
  const u = page.getByRole('region', { name: 'Lo urgente' });
  await expect(u).toContainText('1 eje en cuarentena sin número');
  await expect(u).toContainText('Pedir 1 eje al taller');
});

test('Ejes en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  expect(await desbordes(page), 'ejes').toEqual([]);
  await page.getByText(/^Modelos/).click();
  expect(await desbordes(page), 'modelos').toEqual([]);
  await page.getByText(/^Ejes en cuarentena/).click();
  expect(await desbordes(page), 'cuarentena').toEqual([]);
});

// ----- Tanda 2: recuento, revisión, costes y análisis -----
test('cuentas: costes por albarán o precio, ahorro de los recuperados y pistones perdidos en el taller', async () => {
  const { datosCostes, diametroDeTexto, buscarCodigo, analisis } = await import('../src/almacen/ejes');
  const t = tablas();
  const reps = [...t['almacen.eje_reparaciones'],
    rep('r6', 'e1', { resultado: 'ok', recibido: antes(5), importe: 150, albaran: 'A-1' }),
    rep('r7', 'e2', { resultado: 'ok', recibido: antes(4), albaran: 'A-1', nook: true }),
    rep('r8', 'e2', { desperfecto: 'PISTÓN AGARROTADO Ø90', enviado: antes(3) })];
  const cuar = [{ ...t['almacen.eje_cuarentena'][0], id: 'q2', resuelta: 'recuperado', resuelta_en: antes(2) }];
  const D = { modelos: t['almacen.eje_modelos'], ejes: t['almacen.ejes'], reps, cuarentena: cuar, conf: t.ajustes[0].valor } as never;
  const X = datosCostes(D, '12m', [{ fecha: antes(1), maquina: F27, d: 'Ø 80', n: 2, eur: 20 }], ['Ø 80', 'Ø 90'], (d) => (d === 'Ø 90' ? 12 : 10));
  expect(X.recib.length).toBe(2);
  expect(X.coste).toBe(350);                    // 150 del albarán + 200 del precio del modelo
  expect(X.recu.length).toBe(1); expect(X.ahorro).toBe(200);
  expect(X.nSal).toBe(2); expect(X.eurSal).toBe(20);
  expect(X.perd).toMatchObject([{ eje: '2.7.A-2', d: 'Ø 90', eur: 12 }]);
  expect(X.taller.length).toBe(3);              // r3, r5 y r8 siguen abiertas
  expect(diametroDeTexto('agarrotado 80', ['Ø 80', 'Ø 80 esp'])).toBe('Ø 80');
  expect(diametroDeTexto('agarrotado 80 esp', ['Ø 80', 'Ø 80 esp'])).toBe('Ø 80 esp');
  expect(buscarCodigo(D, '27a3').eje?.id).toBe('e3');
  expect(buscarCodigo(D, '2.7.A-9')).toMatchObject({ eje: null, numero: 9 });
  const A = analisis(D);
  expect(A.albaranes).toMatchObject([{ alb: 'A-1', n: 2, nk: 1 }]);
});

test('recuento: lo que veo vuelve a planta (cierra la reparación) y lo del taller abre una', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: '⋯ Más' }).click();
  await page.getByRole('button', { name: 'Recuento de ejes' }).click();
  const v = page.getByRole('dialog', { name: 'Recuento de ejes' });
  await v.getByRole('group', { name: 'Dónde está 2.7.A-3' }).getByRole('button', { name: 'Lo veo' }).click();
  await v.getByRole('group', { name: 'Dónde está 2.7.A-2' }).getByRole('button', { name: 'En taller' }).click();
  await expect(v.getByRole('status').first()).toContainText(/Cuadra|Sobran|Faltan/);
  await v.getByLabel('Número del eje nuevo').fill('9');
  await v.getByRole('button', { name: 'Añadir' }).click();
  await expect(v.getByText('2.7.A-9')).toBeVisible();
  await v.getByRole('button', { name: 'Guardar recuento' }).click();
  await expect(v).toBeHidden();
  const parches = () => llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones');
  await expect.poll(() => parches().length).toBeGreaterThan(0);
  expect(parches()).toContainEqual(expect.objectContaining({ resultado: 'ok', recuento: true }));
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/eje_reparaciones').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'POST', '/rest/v1/eje_reparaciones')[0]).toMatchObject({ eje_id: 'e2', desperfecto: 'SIN DATOS (RECUENTO)', recuento: true });
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/ejes').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'POST', '/rest/v1/ejes')[0]).toMatchObject({ codigo: '2.7.A-9', obs: 'Alta en recuento' });
  expect(llamadas(ll, 'PATCH', '/rest/v1/ejes')).toContainEqual(expect.objectContaining({ estado: 'reparacion', maquina_id: null }));
  expect(err).toEqual([]);
});

test('revisión: empezar, marcar por código grabado y avisar de un código ya revisado', async ({ page }) => {
  const err = vigilar(page);
  const t = tablas();
  (t.ajustes[0].valor as Record<string, unknown>).revision_desde = hoy();
  t['almacen.ejes'][0] = { ...t['almacen.ejes'][0], revisado: new Date().toISOString() };
  const ll = await simular(page, { dentro: true, sesion, tablas: t, rpc });
  await page.goto('./#/m/almacen/ejes');
  await page.getByText(/ejes en planta/).waitFor();
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: '⋯ Más' }).click();
  await page.getByRole('button', { name: 'Revisar ejes por código' }).click();
  const v = page.getByRole('dialog', { name: 'Revisar ejes' });
  await expect(v.getByText(/1 de 5 revisados/)).toBeVisible();
  await v.getByLabel('Código del eje').fill('2.7.A-1');
  await v.getByRole('button', { name: 'Revisado', exact: true }).click();
  await expect(v.getByText(/YA ESTÁ REVISADO/)).toBeVisible();
  await v.getByLabel('Código del eje').fill('27a3');
  await v.getByRole('button', { name: 'Revisado', exact: true }).click();
  await expect(v.getByText(/lo he pasado a planta/)).toBeVisible();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/ejes').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/ejes')[0]).toMatchObject({ estado: 'planta', contado: hoy() });
  await v.getByLabel('Código del eje').fill('2.7.A-9');
  await v.getByRole('button', { name: 'Revisado', exact: true }).click();
  await v.getByRole('button', { name: 'Dar de alta 2.7.A-9' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/ejes').length).toBeGreaterThan(0);
  await v.getByRole('button', { name: 'Empezar otra revisión' }).click();
  await expect.poll(() => llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'POST', '/rest/v1/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'ejes', p_valor: { revision_desde: hoy(), agarrotado: 'PISTÓN AGARROTADO' } });
  expect(err).toEqual([]);
});

test('costes y análisis a 320 px: cifras, Excel y nada se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await page.getByText(/^Costes de reparación y ahorro/).click();
  await expect(page.getByText('En el taller ahora')).toBeVisible();
  expect(await desbordes(page), 'costes').toEqual([]);
  await page.getByText(/^Análisis de reparaciones/).click();
  await expect(page.getByText('Ejes con más reparaciones')).toBeVisible();
  expect(await desbordes(page), 'análisis').toEqual([]);
  await page.getByRole('button', { name: '⋯ Más' }).click();
  await page.getByRole('button', { name: 'Recuento de ejes' }).click();
  expect(await desbordes(page), 'recuento').toEqual([]);
});

test('previsión de ejes: mínimo e ideal por grupo y «Aplicar lo sugerido» pone el mínimo de los modelos', async ({ page }) => {
  const { previsionEjes } = await import('../src/almacen/ejes');
  const t = tablas();
  const D = { modelos: t['almacen.eje_modelos'], ejes: t['almacen.ejes'], reps: t['almacen.eje_reparaciones'], cuarentena: t['almacen.eje_cuarentena'], conf: t.ajustes[0].valor } as never;
  const E = previsionEjes(D, 95);
  expect(E.L.length).toBe(1);                   // 2.7.A y 2.7.A" van juntos
  expect(E.L[0]).toMatchObject({ maquinas: 2, planta: 1, minimo: 5, bajo: true });
  expect(E.L[0].ideal).toBeGreaterThan(E.L[0].minimo);
  const err = vigilar(page);
  const ll = await simular(page, { dentro: true, sesion, tablas: t, rpc });
  await page.goto('./#/m/almacen/prevision');
  await page.getByText(/^Ejes de inyección/).click();
  await page.getByRole('button', { name: /MODELO A \(2\.7\.A\)/ }).click();
  await expect(page.getByRole('dialog').getByText('Ideal en planta')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('button', { name: 'Aplicar lo sugerido' }).click();
  const v = page.getByRole('dialog', { name: 'Aplicar lo sugerido' });
  await expect(v.getByLabel(/Mínimo en planta de cada modelo de eje \(2 cambian\)/)).toBeChecked();
  await v.getByRole('button', { name: 'Aplicar' }).click();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/eje_modelos').length).toBe(2);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_modelos')[0]).toEqual({ minimo: 5 });
  expect(err).toEqual([]);
});

test('albarán del taller con foto: el lector encuentra los códigos y quedan «llegado, por revisar»', async ({ page }) => {
  const { ejesEnTexto, cabeceraAlbaran } = await import('../src/almacen/ejes');
  const t = tablas();
  const L = [t['almacen.ejes'][2], { ...t['almacen.ejes'][0], id: 'e10', codigo: '2.7.A-10' }] as never[];
  expect([...ejesEnTexto('1 EJE 2.7.A-1O\nREPARACION EJE 2 7 A 3 ROSCA', L).keys()]).toEqual(['e3']);   // 2.7.A-10 mal leído no encaja con 2.7.A-1
  expect(cabeceraAlbaran('ALBARÁN Nº: AB-1234\nFecha 03/11/26')).toEqual({ albaran: 'AB-1234', fecha: '2026-11-03' });
  const err = vigilar(page);
  await page.addInitScript(() => { (window as unknown as { __OCR_MOCK: string }).__OCR_MOCK = 'TALLER INVENTADO\nALBARAN N. T-77 FECHA 02/01/2026\n1 EJE 2.7.A-3 REPARADO'; });
  const ll = await abrir(page);
  await page.getByRole('button', { name: '📷 Albarán' }).click();
  const v = page.getByRole('dialog', { name: 'Albarán del taller' });
  await v.getByLabel('Foto del albarán').setInputFiles({ name: 'alb.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') });
  await expect(v.getByText('En el albarán', { exact: true })).toBeVisible();
  await expect(v.getByLabel('Nº albarán')).toHaveValue('T-77');
  await expect(v.getByLabel('Fecha de llegada')).toHaveValue('2026-01-02');
  await v.getByRole('button', { name: 'Dar entrada, por revisar (1)' }).click();
  await expect(v).toBeHidden();
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_reparaciones')[0]).toEqual({ llegado: '2026-01-02', albaran: 'T-77' });
  await expect.poll(() => llamadas(ll, 'PATCH', '/rest/v1/ejes').length).toBeGreaterThan(0);
  expect(llamadas(ll, 'PATCH', '/rest/v1/ejes')[0]).toMatchObject({ estado: 'revisar' });
  expect(err).toEqual([]);
});

// ---------- sin red (1/12; como la vieja) ----------
test('sin red: preparar el eje de la cuarentena se guarda en el móvil, ya se ve hecho y se manda solo al volver la red', async ({ page }) => {
  const ll = await abrir(page);
  await page.route(/\/rest\/v1\/(ejes|eje_reparaciones|eje_cuarentena)\?|\/rest\/v1\/eje_reparaciones$/, (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort('internetdisconnected')));
  await page.getByRole('button', { name: /1 eje en cuarentena sin número/ }).click();
  await page.getByRole('button', { name: 'Poner número y preparar' }).click();
  const v = page.getByRole('dialog', { name: 'Eje de la F27' });
  await v.getByLabel('Desperfecto').fill('fuga de agua');
  await v.getByRole('button', { name: 'Preparar para enviar' }).click();
  await expect(v).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: '1 cosa por enviar' })).toBeVisible();
  await expect(page.getByRole('button', { name: /eje en cuarentena sin número/ })).toHaveCount(0);   // ya se ve hecho
  expect(llamadas(ll, 'POST', '/rest/v1/eje_reparaciones')).toHaveLength(0);
  await page.unroute(/\/rest\/v1\/(ejes|eje_reparaciones|eje_cuarentena)\?|\/rest\/v1\/eje_reparaciones$/);
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(page.getByText('por enviar')).toHaveCount(0);
  const rep = llamadas(ll, 'POST', '/rest/v1/eje_reparaciones')[0] as Record<string, unknown>;
  expect(rep).toMatchObject({ eje_id: 'e1', desperfecto: 'FUGA DE AGUA', cuarentena_id: 'q1' });
  expect(String(rep.id)).toMatch(/^[0-9a-f-]{36}$/);
  expect(llamadas(ll, 'PATCH', '/rest/v1/eje_cuarentena')[0]).toMatchObject({ resuelta: 'preparado', reparacion_id: rep.id });
  expect(llamadas(ll, 'PATCH', '/rest/v1/ejes')[0]).toMatchObject({ estado: 'preparado' });
});
