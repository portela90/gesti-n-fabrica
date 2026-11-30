// Coladas, tanda 6a: incidencias del material, certificado de calidad, proveedores del año, trazabilidad, «¿No cuadra?», producción para el
// Almacén y el aviso de la nave en la que descarga un proveedor. Todo inventado.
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
const RPC = { marcar_plan: () => null, poner_certificado: () => null, publicar_produccion: () => null, publicar_relevos: () => null, registrar_entrada: () => 'NUEVA', poner_precio: () => null, poner_pedido: () => null, guardar_ajuste: () => null, horneros_lista: () => [], cerrar_mes: () => null, reabrir_mes: () => null, poner_motivo: () => null,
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





const deColadas = (sim: { metodo: string; ruta: string; cuerpo: unknown; perfil: string | null }[], metodo: string, ruta: string, perfil: string) =>
  sim.filter((l) => l.metodo === metodo && l.ruta.includes(ruta) && l.perfil === perfil).map((l) => l.cuerpo as Record<string, unknown>);

test('ficha de una colada: sus incidencias, apuntar otra y el certificado de calidad', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/stock');
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  const f = page.getByRole('dialog', { name: 'COL-1' });
  const inc = f.getByRole('region', { name: 'Incidencias' });
  await expect(inc).toContainText('Mojados o con humedad');
  await expect(inc).toContainText('2 f · con agua · apuntó Jefa Prueba');
  await inc.getByRole('button', { name: '＋ Apuntar una incidencia con esta colada' }).click();
  const v = page.getByRole('dialog', { name: 'Incidencia con el material' });
  await expect(v).toContainText('COL-1 · Nave Uno · Aluminios Inventados');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v).toContainText('Elige qué ha pasado.');
  await v.getByLabel('¿Qué ha pasado?').selectOption('Faltan fardos');
  await v.getByLabel('Fardos afectados').fill('3');
  await v.getByLabel('Nota').fill('faltan en el camión');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Incidencia apuntada')).toBeVisible();
  expect(deColadas(sim, 'POST', '/rest/v1/incidencias', 'coladas')[0]).toMatchObject({ empresa_id: U, colada_id: 'L1', colada: 'COL-1', centro_id: N1, aleacion_id: A9,
    proveedor_id: 'PR1', tipo: 'Faltan fardos', fardos: 3, nota: 'faltan en el camión', por: 'Jefa Prueba' });
  // el certificado
  const c = f.getByRole('region', { name: 'Certificado de calidad' });
  await expect(c).toContainText('sin certificado');
  await c.getByLabel('Foto del certificado').setInputFiles({ name: 'cert.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no es una foto') });
  await expect(page.getByText('Certificado guardado')).toBeVisible();
  const b = cuerpos(sim, 'POST', '/rpc/poner_certificado')[0];
  expect(b).toMatchObject({ p_empresa: U, p_colada: 'L1' });
  expect((b.p_fotos as string[])[0]).toMatch(new RegExp(`^${U}/albaranes/.+\\.jpg$`));
  expect(err).toEqual([]);
});

test('ficha con certificado: se ve y se quita una foto', async ({ page }) => {
  const t = tablas();
  (t['coladas.coladas'][0] as Record<string, unknown>).extra = { cert: [`${U}/albaranes/c1.jpg`, `${U}/albaranes/c2.jpg`] };
  const sim = await abrir(page, './#/m/coladas/stock', t);
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  const c = page.getByRole('dialog', { name: 'COL-1' }).getByRole('region', { name: 'Certificado de calidad' });
  await expect(c).toContainText('2 fotos');
  await expect(c.getByRole('button', { name: 'Ver Certificado de COL-1 (2)' })).toBeVisible();
  await c.getByRole('button', { name: 'Quitar' }).first().click();
  await expect.poll(() => cuerpos(sim, 'POST', '/rpc/poner_certificado').length).toBe(1);
  expect(cuerpos(sim, 'POST', '/rpc/poner_certificado')[0]).toMatchObject({ p_colada: 'L1', p_fotos: [`${U}/albaranes/c2.jpg`] });
});

test('informes: las incidencias del material, con sus filtros, reclamar y cerrar', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page, './#/m/coladas/informes');
  await expect(page.getByRole('button', { name: 'Incidencias del material' })).toContainText('1 sin cerrar');
  await page.getByRole('button', { name: 'Incidencias del material' }).click();
  const r = page.getByRole('region', { name: 'Incidencias del material' });
  await expect(r).toContainText('1 sin cerrar');
  await expect(r.locator('.col-fila')).toHaveCount(1);
  await expect(r.locator('.col-fila')).toContainText('Mojados o con humedad · COL-1');
  await r.getByRole('button', { name: 'Cerradas' }).click();
  await expect(r.locator('.col-fila')).toContainText('Faltan fardos · COL-ACABADA');
  await expect(r.locator('.col-fila')).toContainText('reclamada el 03/10/2026 · cerrada el 09/10/2026');
  await r.getByRole('button', { name: 'Todas' }).click();
  await expect(r.locator('.col-fila')).toHaveCount(2);
  await r.getByRole('button', { name: 'Reclamada' }).click();
  await expect.poll(() => deColadas(sim, 'PATCH', '/rest/v1/incidencias', 'coladas').length).toBe(1);
  expect(deColadas(sim, 'PATCH', '/rest/v1/incidencias', 'coladas')[0]).toEqual({ estado: 'reclamada', f_reclamada: '2026-11-18' });
  await r.getByRole('button', { name: 'Reabrir' }).click();
  await expect.poll(() => deColadas(sim, 'PATCH', '/rest/v1/incidencias', 'coladas').length).toBe(2);
  expect(deColadas(sim, 'PATCH', '/rest/v1/incidencias', 'coladas')[1]).toEqual({ estado: 'abierta' });
  expect(err).toEqual([]);
});

test('informes: la ficha del mes enseña sus incidencias', async ({ page }) => {
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('tab', { name: 'Octubre de 2026' }).click();
  const r = page.getByRole('region', { name: 'Incidencias con el material' });
  await expect(r).toContainText('Faltan fardos · COL-ACABADA');
});

test('informes: proveedores del año y trazabilidad de un día', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page, './#/m/coladas/informes');
  await page.getByRole('button', { name: 'Proveedores del año' }).click();
  const p = page.getByRole('region', { name: 'Proveedores del año' });
  await expect(p.getByLabel('Año')).toHaveValue('2026');
  const fila = p.getByRole('row', { name: /Aluminios Inventados/ });
  await expect(fila).toContainText('100 %');
  await expect(fila).toContainText('2 · 1 abiertas');
  await expect(p.getByRole('row', { name: /Sin proveedor/ })).toBeVisible();
  await page.getByRole('button', { name: '← Panel' }).first().click();
  await page.getByRole('button', { name: '¿Qué colada se usaba ese día?' }).click();
  const t = page.getByRole('region', { name: '¿Qué colada se usaba ese día?' });
  await t.getByLabel('Día').fill('2026-11-16');
  await expect(t.getByLabel('Relevo Mañana')).toContainText('COL-1 (AlSiNueve, Aluminios Inventados): 3 f');
  await expect(t.getByLabel('Relevo Tarde')).toContainText('COL-ACABADA (AlSiNueve, sin proveedor): 2 f');
  await expect(t.getByLabel('Relevo Noche')).toContainText('Sin consumo apuntado en este relevo');
  await expect(t).toContainText('Al acabar ese día quedaban en la nave, por orden de entrada: COL-1 (AlSiNueve, 4 f) · COL-SIN (AlSiNueve, 10 f).');
  await t.getByRole('group', { name: 'Nave' }).getByRole('button', { name: 'Nave Dos' }).click();
  await expect(t.getByLabel('Relevo Mañana')).toContainText('Sin consumo apuntado');
  expect(err).toEqual([]);
});

test('«¿No cuadra?» al pie de la pantalla y en la ficha: se apunta con lo que se ve', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/stock');
  await page.getByRole('button', { name: '¿Algo no cuadra en esta pantalla?' }).click();
  const v = page.getByRole('dialog', { name: '¿Qué no cuadra?' });
  await expect(v).toContainText('Stock: cuéntalo con tus palabras');
  await v.getByRole('textbox').fill('dice 5 fardos y hay 4');
  await v.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('Enviado. Gracias')).toBeVisible();
  const b = deColadas(sim, 'POST', '/rest/v1/incidencias', 'nucleo')[0] as { texto: string; modulo: string; contexto: { no_cuadra: Record<string, unknown> } };
  expect(b.texto).toBe('No cuadra: dice 5 fardos y hay 4');
  expect(b.modulo).toBe('coladas');
  expect(b.contexto.no_cuadra).toMatchObject({ tipo: 'Pantalla', titulo: 'Stock', pant: 'stock' });
  expect(String(b.contexto.no_cuadra.ve)).toContain('Nave Uno');
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('button', { name: '¿No cuadra?' }).click();
  await page.getByRole('dialog', { name: '¿Qué no cuadra?' }).getByRole('textbox').fill('no es esa colada');
  await page.getByRole('dialog', { name: '¿Qué no cuadra?' }).getByRole('button', { name: 'Enviar' }).click();
  await expect.poll(() => deColadas(sim, 'POST', '/rest/v1/incidencias', 'nucleo').length).toBe(2);
  const c = deColadas(sim, 'POST', '/rest/v1/incidencias', 'nucleo')[1] as { contexto: { no_cuadra: Record<string, unknown> } };
  expect(c.contexto.no_cuadra).toMatchObject({ tipo: 'Colada', titulo: 'Colada COL-1', lote: 'L1', nave: 'Nave Uno', material: 'AlSiNueve' });
  expect(String(c.contexto.no_cuadra.ve)).toContain('Quedan');
});

test('producción para el Almacén: los kilos de cada nave por semana y por mes', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __prodMs: number }).__prodMs = 10; });
  const sim = await abrir(page, './#/m/coladas/stock');
  await expect.poll(() => cuerpos(sim, 'POST', '/rpc/publicar_produccion').length).toBe(1);
  const R = cuerpos(sim, 'POST', '/rpc/publicar_produccion')[0] as { p_empresa: string; p: { periodo: string; centro: string; activo: string; kg: number; dias: number }[] };
  expect(R.p_empresa).toBe(U);
  const mes = R.p.find((x) => x.periodo === 'mes:2026-11' && x.centro === N1 && !x.activo)!;
  const oct = R.p.find((x) => x.periodo === 'mes:2026-10' && x.centro === N1 && !x.activo)!;
  expect(mes.kg).toBeGreaterThan(0); expect(oct.kg).toBeGreaterThan(0);
  expect(R.p.some((x) => x.periodo === 'sem:2026-11-16' && x.centro === N1)).toBe(true);
});

test('quién estaba en cada relevo, para el Almacén (tolvas y pistones por hornero)', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __prodMs: number }).__prodMs = 10; });
  const t = tablas();
  t['coladas.horneros_dia'].push({ id: 'HD1', empresa_id: U, fecha: '2026-11-18', centro_id: N1, turno_id: 'M', puesto: 'carga', personas: ['P-HORNERO'] });
  const sim = await abrir(page, './#/m/coladas/stock', t);
  await expect.poll(() => cuerpos(sim, 'POST', '/rpc/publicar_relevos').length).toBe(1);
  const R = cuerpos(sim, 'POST', '/rpc/publicar_relevos')[0] as { p_empresa: string; p_desde: string; p: { fecha: string; centro: string; turno: string; puesto: string; personas: string[] }[] };
  expect(R.p_empresa).toBe(U);
  expect(R.p).toContainEqual({ fecha: '2026-11-18', centro: N1, turno: 'M', puesto: 'carga', personas: ['P-HORNERO'] });
  expect(R.p.every((x) => x.fecha >= R.p_desde && x.personas.length > 0)).toBe(true);
});

test('entrada: aviso si el proveedor solo descarga en otra nave', async ({ page }) => {
  const t = tablas();
  t.ajustes.push({ empresa_id: U, modulo: 'coladas', clave: 'nave_proveedor', valor: { PR1: N2 } });
  await abrir(page, './#/m/coladas/entrada', t);
  const f = page.getByRole('region', { name: 'Registrar entrada' });
  await f.getByLabel('Proveedor').selectOption('PR1');
  await f.getByLabel('Nº albarán').fill('AB-9');
  await f.getByLabel('Nº de colada').fill('C77');
  await f.getByRole('group', { name: 'Nave a la que pertenece' }).getByRole('button', { name: 'Nave Uno' }).click();
  await f.getByRole('group', { name: 'Aleación' }).getByRole('button', { name: 'AlSiNueve' }).click();
  await f.getByLabel('Kilos', { exact: true }).fill('25000');
  await f.getByLabel('Fardos', { exact: true }).fill('37');
  await f.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect.poll(() => dialogos.find((x) => x.includes('solo descarga en'))).toBe('Atención: Aluminios Inventados solo descarga en Nave Dos.\n\n¿Seguro que esta colada ha entrado en Nave Uno?');
});

test('ajustes: los tipos de incidencia', async ({ page }) => {
  const sim = await abrir(page, './#/m/coladas/ajustes');
  const r = page.getByRole('region', { name: 'Tipos de incidencia' });
  await expect(r.getByLabel('Tipos')).toHaveValue(/^Fardos sucios o con barro\nMojados o con humedad/);
  await r.getByLabel('Tipos').fill('Mojados\n\nRotos\nMojados');
  await r.getByRole('button', { name: 'Guardar los tipos' }).click();
  await expect(page.getByText('Tipos de incidencia guardados')).toBeVisible();
  expect(cuerpos(sim, 'POST', '/rpc/guardar_ajuste')[0]).toMatchObject({ p_clave: 'tipos_incidencia', p_valor: ['Mojados', 'Rotos'] });
});

test('a 320 px no se aplasta nada (incidencias, proveedores del año y trazabilidad)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page, './#/m/coladas/informes');
  for (const [b, r] of [['Incidencias del material', 'Incidencias del material'], ['Proveedores del año', 'Proveedores del año'], ['¿Qué colada se usaba ese día?', '¿Qué colada se usaba ese día?']]) {
    await page.getByRole('button', { name: b }).first().click();
    const reg = page.getByRole('region', { name: r });
    await expect(reg).toBeVisible();
    if (b === 'Incidencias del material') await reg.getByRole('button', { name: 'Todas' }).click();
    expect(await desbordes(page), b).toEqual([]);
    await page.getByRole('button', { name: '← Panel' }).last().click();
  }
  await page.goto('./#/m/coladas/stock');
  await page.getByRole('button', { name: 'Nave Uno · AlSiNueve' }).click();
  await page.getByRole('table', { name: 'Coladas con existencias' }).getByRole('button', { name: 'COL-1' }).click();
  await page.getByRole('dialog', { name: 'COL-1' }).getByRole('region', { name: 'Incidencias' }).getByRole('button', { name: /Apuntar una incidencia/ }).scrollIntoViewIfNeeded();
  expect(await desbordes(page), 'ficha').toEqual([]);
});
