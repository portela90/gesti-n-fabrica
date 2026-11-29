// Almacén → planos de barras y de modelos de eje: el dibujo con las medidas (cajetín del ajuste), cambiar medidas → Rev. 02 con
// «qué cambia» relleno solo, subir un plano (PDF) como Rev. 01, el historial, el plano del modelo de eje y que nada se salga a 320 px.
// Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

(globalThis as Record<string, unknown>).__VERSION__ = 'pruebas';
const U = 'd4d4d4d4-0000-0000-0000-000000000001';
const N2 = 'd4d4d4d4-0000-0000-0000-0000000000c2';
const GEN = 'd4d4d4d4-0000-0000-0000-0000000000a1';
const BE1 = 'd4d4d4d4-0000-0000-0000-0000000000d1', BE2 = 'd4d4d4d4-0000-0000-0000-0000000000d2';
const F27 = 'd4d4d4d4-0000-0000-0000-0000000000e1';
const MA = 'd4d4d4d4-0000-0000-0000-00000000aa01';
const PERM = ['nucleo.persona.ver', 'almacen.stock.ver', 'almacen.movimiento.apuntar', 'almacen.dotacion.editar', 'almacen.plano.editar'];
const antes = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const CAJ = { empresa: 'Talleres Inventados', material: 'Acero de prueba', familias: ['barra'] };
const REV1 = { n: 1, f: antes(200), ts: 1, by: 'Persona Prueba', cambio: 'Plano inicial', gen: { L: 400, d: 30, lr: 25, ec: 25, rd: 'M20', ext: 'M16i', nota: '' },
  cotas: [{ n: 'Longitud importante', v: '400 ±0.2' }], stock: 2, stockAlm: {} };
const sesion = (permisos = PERM) => ({ usuario: { id: USUARIO.id, nombre: 'Encargada Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: U, codigo: 'fab-p', nombre: 'Fábrica P', modulos: ['almacen'], permisos }] });
const art = (id: string, codigo: string, nombre: string) => ({ id, empresa_id: U, codigo, nombre, unidad: 'ud', minimo: 0, familia_id: 'fb', baja: null });
const ficha = (articulo_id: string, atributos: Record<string, unknown>) => ({ articulo_id, empresa_id: U, atributos, maquinas: [F27], almacen_principal_id: GEN });
const tablas = () => ({
  familias: [{ id: 'fb', empresa_id: U, codigo: 'barra', nombre: 'Barras expulsoras', orden: 0, baja: null }],
  articulos: [art(BE1, 'BE-01', 'Barra expulsora 01'), art(BE2, 'BE-02', 'Barra expulsora 02')],
  almacenes: [{ id: GEN, empresa_id: U, codigo: 'gen', nombre: 'Almacén general', tipo: 'general', centro_id: null, orden: 1, baja: null }],
  centros: [{ id: N2, empresa_id: U, codigo: 'nave-2', nombre: 'NAVE 2', baja: null }],
  activos: [{ id: F27, empresa_id: U, codigo: 'F27', nombre: null, centro_id: N2, baja: null }],
  proveedores: [], personas: [],
  ajustes: [{ empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'recambios', valor: { secciones: [{ codigo: 'barra', nombre: 'Barras', uno: 'barra expulsora', familia: 'barra', por_maquina: 4 }], motivos: [], motivos_rotura: [] } },
    { empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'planos', valor: CAJ },
    { empresa_id: U, modulo: 'almacen', centro_id: null, clave: 'ejes', valor: { motivos_cuarentena: [], agarrotado: '', motivos_manual: [], agarr_base: {} } }],
  'almacen.gestores': [], 'almacen.sinonimos': [], 'almacen.notas': [], 'almacen.dotacion': [], 'almacen.bajar': [], 'almacen.precios': [],
  'almacen.fichas': [ficha(BE1, { geometria: REV1.gen, revisiones: [REV1], tipo_inyectora: 'BUHLER P' }), ficha(BE2, {})],
  'almacen.stock': [{ empresa_id: U, articulo_id: BE1, almacen_id: GEN, cantidad: 3 }],
  'almacen.movimientos': [], 'almacen.fuera': [], 'almacen.fuera_vueltas': [], 'almacen.pistones': [], 'almacen.sap': [], 'almacen.usados': [],
  'almacen.eje_modelos': [{ id: MA, empresa_id: U, codigo: '2.7.A', referencia: 'MODELO A', largo: null, rosca: null, diametro_piston: null, inyectoras: [F27], minimo: 1,
    precio_reparacion: null, geometria: {}, revisiones: [], documentos: [], notas: null, baja: null }],
  'almacen.ejes': [{ id: 'e1', empresa_id: U, modelo_id: MA, numero: 1, codigo: '2.7.A-1', estado: 'planta', maquina_id: F27, maquina_desde: null, marcado: true, contado: null,
    revisado: null, alta: null, obs: null, origen: null, extra: {} }],
  'almacen.eje_reparaciones': [], 'almacen.eje_cuarentena': [],
});
type T = ReturnType<typeof tablas>;
// imita almacen.nueva_revision: añade la revisión donde toca
const rpc = {
  nueva_revision: (b: Record<string, unknown>, t: Record<string, unknown[]>) => {
    const r = b.p_rev as Record<string, unknown>;
    const lista = (x: { revisiones?: unknown[] }) => (x.revisiones ?? []) as { n: number }[];
    if (b.p_articulo) {
      const f = (t['almacen.fichas'] as { articulo_id: string; atributos: Record<string, unknown> }[]).find((x) => x.articulo_id === b.p_articulo)!;
      const R = lista(f.atributos as never), n = R.length + 1;
      f.atributos = { ...f.atributos, revisiones: [...R, { ...r, n, f: new Date().toLocaleDateString('sv-SE'), by: r.por, antes: n > 1 ? n - 1 : null, stock: 3 }], ...(r.gen ? { geometria: r.gen } : {}) };
      return n;
    }
    const m = (t['almacen.eje_modelos'] as { id: string; revisiones: unknown[]; geometria: unknown }[]).find((x) => x.id === b.p_modelo)!;
    const n = m.revisiones.length + 1;
    m.revisiones = [...m.revisiones, { ...r, n, f: new Date().toLocaleDateString('sv-SE'), by: r.por, antes: n > 1 ? n - 1 : null, stock: 1 }];
    if (r.gen) m.geometria = r.gen;
    return n;
  },
  guardar_ajuste: () => null,
};
const llamadas = (ll: { metodo: string; ruta: string; cuerpo: unknown }[], ruta: string) => ll.filter((l) => l.metodo === 'POST' && l.ruta.startsWith(ruta)).map((l) => l.cuerpo as Record<string, unknown>);
async function abrir(page: Page, t: T = tablas(), permisos = PERM) {
  const ll = await simular(page, { dentro: true, sesion: sesion(permisos), tablas: t, rpc });
  await page.goto('./#/m/almacen/recambios');
  await page.getByText(/^Barras \(2\)/).click();
  return ll;
}

test('dibujo: el cajetín sale del ajuste y las diferencias de medidas', async () => {
  const P = await import('../src/almacen/planos-dibujo');
  const svg: string = P.svgBarra({ cod: 'BE-01', maquinas: ['F27'] }, { n: 2, f: '2026-01-02', by: 'Persona Prueba', gen: { L: 405 }, antes: 1 }, [REV1], CAJ);
  expect(svg).toContain('Talleres Inventados');
  expect(svg).toContain('Acero de prueba');
  expect(svg).toContain('F-27');
  expect(svg).toContain('Rev. 02');
  expect(P.difGeo({ L: 400 }, { L: 405 })).toEqual(['Longitud importante 400 → 405']);
  const eje: string = P.svgEje({ cod: '2.7.A', ref: 'MODELO A', maquinas: ['F27'] }, { n: 1, f: '2026-01-02', gen: {} }, [], CAJ);
  expect(eje).toContain('Talleres Inventados');
  expect(P.difEje({ L: 780 }, { L: 790 })).toEqual(['Cota importante 780 → 790']);
});

test('barra: cambiar medidas hace la Rev. 02 con «qué cambia» relleno solo', async ({ page }) => {
  const err = vigilar(page);
  const ll = await abrir(page);
  await page.getByRole('button', { name: /BE-01/ }).first().click();
  const f = page.getByRole('dialog', { name: 'Barra expulsora 01' });
  await expect(f.getByText('Plano · Rev. 01 vigente')).toBeVisible();
  await expect(f.getByText(/Cotas críticas: Longitud importante 400 ±0.2/)).toBeVisible();
  await f.getByRole('button', { name: 'Cambiar medidas (nueva revisión)' }).click();
  const v = page.getByRole('dialog', { name: /Modificar medidas · BE-01 · Rev. 02/ });
  await v.getByLabel('Longitud importante (±0.2)').fill('405');
  await expect(v.getByLabel(/Qué cambia/)).toHaveValue('Longitud importante 400 → 405');
  await expect(v.getByLabel('Cómo queda el plano')).toContainText('Talleres Inventados');
  await v.getByLabel('Por qué (opcional)').fill('Se quedaba corta');
  await v.getByRole('button', { name: 'Guardar Rev. 02' }).click();
  const c = llamadas(ll, '/rest/v1/rpc/nueva_revision');
  expect(c).toHaveLength(1);
  expect(c[0]).toMatchObject({ p_empresa: U, p_articulo: BE1, p_modelo: null,
    p_rev: { por: 'Encargada Prueba', cambio: 'Longitud importante 400 → 405', motivo: 'Se quedaba corta', gen: { L: 405, d: 30 } } });
  expect((c[0].p_rev as { cotas: { n: string; v: string }[] }).cotas[0]).toEqual({ n: 'Longitud importante', v: '405 ±0.2' });
  // la ficha se queda abierta con la nueva vigente; el historial con las dos
  await expect(f.getByText('Plano · Rev. 02 vigente')).toBeVisible();
  await expect(f.getByText(/Modificado hace 0 días/)).toBeVisible();
  await f.getByRole('button', { name: 'Historial (2)' }).click();
  const h = page.getByRole('dialog', { name: 'Historial del plano · BE-01' });
  await expect(h.getByText(/Rev. 02 · vigente/)).toBeVisible();
  await expect(h.getByText(/Rev. 01 · obsoleta/)).toBeVisible();
  await expect(h.getByText(/Cotas: Longitud importante: 400 ±0.2 → 405 ±0.2/)).toBeVisible();
  await h.getByRole('button', { name: 'Ver plano' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Plano BE-01 · Rev. 02' })).toBeVisible();
  expect(err).toEqual([]);
});

test('barra sin plano (su familia lleva plano): subir el PDF como Rev. 01', async ({ page }) => {
  const ll = await abrir(page);
  await page.getByRole('button', { name: /BE-02/ }).first().click();
  const f = page.getByRole('dialog', { name: 'Barra expulsora 02' });
  await expect(f.getByText('Plano · sin plano')).toBeVisible();
  await f.getByRole('button', { name: 'Subir plano (Rev. 01)' }).click();
  const v = page.getByRole('dialog', { name: /Plano · BE-02 · Rev. 01/ });
  await v.getByRole('button', { name: 'Guardar Rev. 01' }).click();
  await expect(page.getByText('Elige el archivo del plano.')).toBeVisible();
  await v.getByLabel('Plano (PDF o foto)').setInputFiles({ name: 'plano-be02.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prueba') });
  await v.getByRole('button', { name: '＋ Cota crítica' }).click();
  await v.getByLabel('Cota', { exact: true }).fill('Ø cuerpo');
  await v.getByLabel(/^Valor/).fill('Ø30 ±0.25');
  await v.getByRole('button', { name: 'Guardar Rev. 01' }).click();
  await expect(f.getByText('Plano · Rev. 01 vigente')).toBeVisible();
  const c = llamadas(ll, '/rest/v1/rpc/nueva_revision');
  const doc = (c[0].p_rev as { doc: { ruta: string; nombre: string; tipo: string } }).doc;
  expect(doc.ruta).toMatch(new RegExp(`^${U}/planos/[0-9a-f-]+\\.pdf$`));
  expect(doc).toMatchObject({ nombre: 'plano-be02.pdf', tipo: 'application/pdf' });
  expect(c[0].p_rev).toMatchObject({ cambio: 'Plano inicial', cotas: [{ n: 'Ø cuerpo', v: 'Ø30 ±0.25' }] });
  expect(llamadas(ll, `/storage/v1/object/almacen/${U}/planos/`)).toHaveLength(1);
});

test('sin permiso de planos: se ven, pero no se cambian', async ({ page }) => {
  await abrir(page, tablas(), PERM.filter((p) => p !== 'almacen.plano.editar'));
  await page.getByRole('button', { name: /BE-01/ }).first().click();
  const f = page.getByRole('dialog', { name: 'Barra expulsora 01' });
  await expect(f.getByText('Plano · Rev. 01 vigente')).toBeVisible();
  await expect(f.getByRole('button', { name: 'Ver plano' })).toBeVisible();
  await expect(f.getByRole('button', { name: /Cambiar medidas|Subir/ })).toHaveCount(0);
});

test('modelo de eje: crear el plano con las medidas', async ({ page }) => {
  const ll = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc });
  await page.goto('./#/m/almacen/ejes');
  await page.getByText(/^Modelos/).click();
  await page.getByRole('button', { name: 'Plano 2.7.A', exact: true }).click();
  const f = page.getByRole('dialog', { name: 'Plano del modelo 2.7.A' });
  await f.getByRole('button', { name: 'Crear plano con las medidas' }).click();
  const v = page.getByRole('dialog', { name: /Plano · 2.7.A · MODELO A · Rev. 01/ });
  await v.getByLabel('Cota importante (±0.5)').fill('790');
  await v.getByLabel('Cotas de juntas').fill('120, 130');
  await v.getByRole('button', { name: 'Guardar Rev. 01' }).click();
  const c = llamadas(ll, '/rest/v1/rpc/nueva_revision');
  expect(c[0]).toMatchObject({ p_articulo: null, p_modelo: MA, p_rev: { cambio: 'Plano inicial', gen: { L: 790, juntas: [120, 130] } } });
  await expect(page.getByRole('button', { name: 'Plano 2.7.A · Rev. 01' })).toBeVisible();
});

test('a 320 px no se sale nada: ficha con plano, formulario y Modificaciones de planos', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const t = tablas();
  (t['almacen.fichas'][0].atributos as { revisiones: unknown[] }).revisiones.push({ ...REV1, n: 2, ts: 2, f: antes(3), cambio: 'Longitud importante 400 → 405', gen: { ...REV1.gen, L: 405 }, antes: 1 });
  await abrir(page, t);
  await page.getByText('Modificaciones de planos').click();
  await expect(page.getByText(/BE-01 · Rev. 02/)).toBeVisible();
  expect(await desbordes(page), 'barras').toEqual([]);
  await page.getByRole('button', { name: /BE-01 · Rev. 02/ }).click();
  expect(await desbordes(page), 'ficha').toEqual([]);
  await page.getByRole('button', { name: 'Cambiar medidas (nueva revisión)' }).click();
  expect(await desbordes(page), 'medidas').toEqual([]);
});
