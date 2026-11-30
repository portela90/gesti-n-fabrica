// Limpieza · «Mi día» del operario: siguiente / después / atrasados / hechos, empezar, pausar, terminar con checklist,
// fotos, sin red y crear un trabajo de la lista. Unidades, personas y máquinas inventadas.
import { test, expect } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO, abrirMenu } from './simulador';

const UNIDAD = '12121212-0000-0000-0000-000000000001';
const LEO = '12121212-0000-0000-0000-0000000000f1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const hoy = new Date().toLocaleDateString('sv-SE');
const sesion = (permisos = ['limpieza.modulo.ver', 'limpieza.trabajo.apuntar']) => ({
  usuario: { id: USUARIO.id, nombre: 'Leo Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-l', nombre: 'Unidad L', modulos: ['limpieza'], permisos }],
});
const trabajo = (id: string, titulo: string, extra: Record<string, unknown> = {}) => ({
  id, empresa_id: UNIDAD, fecha: hoy, clase: 'fija', titulo, descripcion: null, lugar: null, minutos_est: null, estado: 'pendiente', inicio: null,
  pausa_desde: null, pausado_min: 0, fin: null, minutos: null, nota: null, problema: null, fotos: [], atrasado: false, nombres: ['Leo Prueba'],
  maquina: null, zona: null, turno: null, mio: true, puedo: true, hecho_por_nombre: null, checklist: null, ...extra,
});
const DIA = () => [
  trabajo('t1', 'Limpieza F77', { maquina: 'F77', minutos_est: 30, turno: 'Tarde', nombres: ['Leo Prueba', 'Marta Prueba'] }),
  trabajo('t2', 'Barrer pasillo', { minutos_est: 20 }),
  trabajo('t3', 'Recoger cartones', { clase: 'suelto', atrasado: true, fecha: '2000-01-01' }),
  trabajo('t4', 'Vaciar basuras', { estado: 'hecho', minutos: 15, fin: new Date().toISOString() }),
  trabajo('t5', 'De otra persona', { mio: false }),
];
const PUNTOS = [{ texto: 'Robot', tipo: 'ok', foto_si_mal: true, plantilla: 'Inyectoras' }, { texto: 'Bidones', tipo: 'num', minimo: 2, plantilla: 'Inyectoras' }];
const rpc = (dia = DIA()) => ({
  mi_dia: () => dia, puntos: (b: Record<string, unknown>) => (b.p_trabajo === 't1' ? PUNTOS : []),
  // como la base de datos: cambian el trabajo (así, al recargar, sale como quedó)
  empezar: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { estado: 'en_curso', inicio: b.p_cuando }); return null; },
  pausar: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { estado: 'pausado', pausa_desde: b.p_cuando }); return null; },
  seguir: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { estado: 'en_curso', pausa_desde: null }); return null; },
  terminar: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { estado: 'hecho', minutos: b.p_minutos, fin: b.p_cuando }); return null; },
  poner_foto: () => null,
  avisar_problema: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { problema: b.p_texto }); return null; },
  habituales_para_mi: () => [{ id: 'h1', titulo: 'Cambiar taladrina', descripcion: null, grupo: 'limpieza', lugar: null, minutos_est: 15, maquina: 'M7' }],
  crear_trabajo: (b: Record<string, unknown>, t: Record<string, Record<string, unknown>[]>) => { dia.push(trabajo('t9', 'Cambiar taladrina', { clase: 'habitual', maquina: 'M7' })); void b; void t; return 't9'; },
});
const tablas = () => ({ usuarios: [{ id: USUARIO.id, nombre: 'Leo Prueba', persona_id: LEO }] });

test('mi día: lo siguiente, lo de después, lo atrasado y lo hecho; solo lo mío', async ({ page }) => {
  const errores = vigilar(page);
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await expect(page.getByRole('heading', { name: 'Siguiente' })).toBeVisible();
  // como la vieja: lo atrasado va primero
  const sig = page.locator('.fila-grande');
  await expect(sig).toContainText('Recoger cartones');
  await expect(sig.locator('.chapa')).toHaveText('Atrasado');
  const f77 = page.locator('.fila', { hasText: 'Limpieza F77' });
  await expect(f77).toContainText('F77 · Tarde · suele llevar 30 min');
  await expect(f77).toContainText('Con Leo Prueba, Marta Prueba');
  await expect(page.getByLabel('Lo hecho hoy')).toContainText('de');
  await expect(page.locator('.fila', { hasText: 'Barrer pasillo' })).toBeVisible();
  await expect(page.locator('.fila', { hasText: 'Vaciar basuras' }).locator('.chapa')).toHaveText('Hecho');
  await expect(page.locator('.fila', { hasText: 'De otra persona' })).toHaveCount(0);
  await abrirMenu(page);
  await expect(page.getByRole('navigation', { name: 'Limpieza' }).getByRole('button')).toHaveText(['Mi día', 'Incidencias']); // el operario no ve Tareas ni Checklists
  expect(errores).toEqual([]);
});

test('trabajo: empezar, pausar, seguir y terminar con la checklist (foto obligatoria si está mal)', async ({ page }) => {
  const errores = vigilar(page);
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Limpieza F77' }).click();
  const v = page.getByRole('dialog', { name: 'Limpieza F77' });
  await v.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.locator('.fila-grande .chapa')).toHaveText('En curso');
  await v.getByRole('button', { name: 'Pausar' }).click();
  await expect(page.locator('.fila-grande .chapa')).toHaveText('En pausa');
  await v.getByRole('button', { name: 'Seguir' }).click();
  await v.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Limpieza F77' });
  await tv.getByRole('group', { name: 'Robot' }).getByRole('button', { name: 'Mal' }).click();
  await tv.getByLabel('Bidones').fill('1');
  await expect(tv.getByText('Por debajo del mínimo: avisa a tu encargado.')).toBeVisible();
  // acaba de empezar: pregunta el tiempo
  await expect(tv.getByText('Has pulsado «Empezar» y «Terminar» casi a la vez. ¿Cuánto has tardado?')).toBeVisible();
  await tv.getByRole('button', { name: 'Sí, 30 min' }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect(tv.getByRole('alert')).toHaveText('«Robot» está mal: haz una foto.');
  await tv.getByLabel('Foto de Robot').setInputFiles({ name: 'robot.png', mimeType: 'image/png', buffer: PNG });
  await expect(tv.getByText('Foto hecha ✓ (cambiar)')).toBeVisible();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByText('Trabajo terminado')).toBeVisible();
  await expect.poll(() => sim.some((l) => l.ruta.includes('/rpc/terminar'))).toBe(true);
  const nombres = sim.filter((l) => l.ruta.includes('/rpc/') || l.ruta.includes('/storage/')).map((l) => l.ruta.replace(/\?.*$/, '').replace(/^.*\/(rpc|object)\//, ''));
  expect(nombres.filter((n) => !['mi_dia', 'puntos', 'mi_sesion', 'mi_jornada', 'quedarse_lista'].some((x) => n.startsWith(x)))).toEqual(
    ['empezar', 'pausar', 'seguir', expect.stringMatching(new RegExp(`^limpieza/${UNIDAD}/trabajos/t1/\\d+-punto-1\\.jpg$`)), 'poner_foto', 'terminar']);
  const b = sim.find((l) => l.ruta.includes('/rpc/terminar'))!.cuerpo as Record<string, unknown>;
  expect(b).toMatchObject({ p_trabajo: 't1', p_minutos: 30, p_nota: null });
  expect(b.p_checklist).toEqual([{ valor: 'mal', foto: expect.stringMatching(/\/trabajos\/t1\//) }, { valor: 1 }]);
  expect(sim.find((l) => l.ruta.includes('/rpc/empezar'))!.perfil).toBe('limpieza');
  await expect(page.locator('.fila', { hasText: 'Limpieza F77' }).locator('.chapa')).toHaveText('Hecho');
  expect(errores).toEqual([]);
});

test('sin red: lo que hace se queda en el móvil y se manda solo al volver la red', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await expect(page.locator('.fila-grande')).toBeVisible();
  await page.route('**/rest/v1/rpc/empezar', (r) => r.abort('internetdisconnected'));
  await page.locator('.fila', { hasText: 'Barrer pasillo' }).click();
  await page.getByRole('dialog', { name: 'Barrer pasillo' }).getByRole('button', { name: 'Empezar' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 cosa por enviar' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.locator('.fila', { hasText: 'Barrer pasillo' }).locator('.chapa')).toHaveText('En curso'); // cambia al momento
  // vuelve la red
  await page.unroute('**/rest/v1/rpc/empezar');
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(page.getByText('por enviar')).toHaveCount(0);
  const b = sim.filter((l) => l.ruta.includes('/rpc/empezar')).at(-1)!.cuerpo as Record<string, unknown>;
  expect(b.p_trabajo).toBe('t2');
  expect(Date.parse(String(b.p_cuando))).toBeLessThanOrEqual(Date.now()); // con la hora a la que lo pulsó
});

test('hay un problema y crear un trabajo de la lista', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Barrer pasillo' }).click();
  await page.getByRole('button', { name: 'Hay un problema' }).click();
  await page.getByLabel('¿Qué pasa?').fill('No hay escoba');
  await page.getByRole('button', { name: 'Avisar' }).click();
  await expect(page.getByText('Aviso: No hay escoba')).toBeVisible();
  await expect.poll(() => (sim.find((l) => l.ruta.includes('/rpc/avisar_problema'))?.cuerpo as Record<string, unknown>)?.p_texto).toBe('No hay escoba');
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  await page.getByLabel('Buscar en la lista').fill('tala');
  await page.locator('.fila', { hasText: 'Cambiar taladrina' }).click();
  await expect(page.getByRole('dialog', { name: 'Cambiar taladrina' })).toBeVisible();
  expect(sim.find((l) => l.ruta.includes('/rpc/crear_trabajo'))!.cuerpo).toMatchObject({ p_empresa: UNIDAD, p_fecha: hoy, p_tarea: 'h1', p_titulo: null });
});

test('terminar sin haber pulsado Empezar y sin tiempo previsto: elige cuánto', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc([trabajo('t6', 'Fregar oficina')]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Fregar oficina' });
  await tv.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '45 min' }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => (sim.find((l) => l.ruta.includes('/rpc/terminar'))?.cuerpo as Record<string, unknown>)?.p_minutos).toBe(45);
});

test('un trabajo que se quedó en marcha 19 h: pregunta cuánto se tardó de verdad', async ({ page }) => {
  const inicio = new Date(Date.now() - 19 * 3600e3).toISOString();
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(),
    rpc: rpc([trabajo('t7', 'Derrame de aceite', { estado: 'en_curso', inicio, minutos_est: 30 })]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Derrame de aceite' });
  await expect(tv).toContainText('Lleva 19 h en marcha: seguramente se quedó sin terminar.');
  await tv.getByRole('button', { name: 'No, otro' }).click();
  await tv.getByLabel('U otro (minutos)').fill('25');
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => (sim.find((l) => l.ruta.includes('/rpc/terminar'))?.cuerpo as Record<string, unknown>)?.p_minutos).toBe(25);
});

test('el tiempo medido se puede corregir', async ({ page }) => {
  const inicio = new Date(Date.now() - 50 * 60e3).toISOString();
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc([trabajo('t8', 'Fregar', { estado: 'en_curso', inicio })]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Fregar' });
  await expect(tv).toContainText('Has tardado 50 min.');
  await tv.getByRole('button', { name: 'No, he tardado otra cosa' }).click();
  await tv.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '30 min', exact: true }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => (sim.find((l) => l.ruta.includes('/rpc/terminar'))?.cuerpo as Record<string, unknown>)?.p_minutos).toBe(30);
});

test('Mi día en el móvil más estrecho: nada se aplasta ni se sale', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await expect(page.locator('.fila-grande')).toBeVisible();
  expect(await desbordes(page), 'mi día').toEqual([]);
  await page.locator('.fila', { hasText: 'Limpieza F77' }).click();
  expect(await desbordes(page), 'trabajo').toEqual([]);
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  await page.getByRole('group', { name: 'Robot' }).getByRole('button', { name: 'Mal' }).click();
  expect(await desbordes(page), 'terminar').toEqual([]);
});

test('material del almacén de cantidad variable: pide cuánto y la nave al terminar', async ({ page }) => {
  const t = { ...tablas(), centros: [{ id: 'nv1', empresa_id: UNIDAD, nombre: 'Nave 1', baja: null }, { id: 'nv2', empresa_id: UNIDAD, nombre: 'Nave 2', baja: null }] };
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: t,
    rpc: rpc([trabajo('t7', 'Reponer Pistonwax', { clase: 'habitual', minutos_est: 10, material: { articulo: 'Pistonwax', unidad: 'kg', cantidad: null } })]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Reponer Pistonwax' });
  await tv.getByRole('button', { name: /^Sí,/ }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect(tv.getByRole('alert')).toHaveText('Pon cuánto kg de Pistonwax has gastado.');
  await tv.getByLabel('Cuánto Pistonwax (kg)').fill('110');
  await tv.getByLabel('Nave').selectOption({ label: 'Nave 1' });
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => (sim.find((l) => l.ruta.includes('/rpc/terminar'))?.cuerpo as Record<string, unknown>)?.p_cantidad).toBe(110);
  expect(sim.find((l) => l.ruta.includes('/rpc/terminar'))!.cuerpo).toMatchObject({ p_trabajo: 't7', p_centro: 'nv1' });
});

test('material de cantidad fija: dice lo que se descuenta y no pregunta', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(),
    rpc: rpc([trabajo('t8', 'Cambiar bidón', { clase: 'habitual', minutos_est: 10, material: { articulo: 'Taladrina', unidad: 'kg', cantidad: 190 } })]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Cambiar bidón' });
  await expect(tv.getByText('Al terminar se descuenta del almacén: 190 kg de Taladrina.')).toBeVisible();
  await tv.getByRole('button', { name: /^Sí,/ }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => sim.some((l) => l.ruta.includes('/rpc/terminar'))).toBe(true);
  expect(sim.find((l) => l.ruta.includes('/rpc/terminar'))!.cuerpo).not.toHaveProperty('p_cantidad');
});

test('horno: vaciado y cambio de cono con sus piezas (salen marcadas), motivo y tiempo', async ({ page }) => {
  const t = { ...tablas(),
    activos: [{ id: 'act-h', empresa_id: UNIDAD, codigo: 'H-F77', nombre: null, baja: null }],
    hornos: [{ id: 'h1', empresa_id: UNIDAD, activo_id: 'act-h', maquina: 'F77' }],
    horno_piezas: [{ id: 'p1', empresa_id: UNIDAD, horno_id: 'h1', grupo: 'Cono', articulo_id: 'a-cono', cantidad: 1, marcada: true, orden: 1 },
      { id: 'p2', empresa_id: UNIDAD, horno_id: 'h1', grupo: 'Cono', articulo_id: 'a-junta', cantidad: 2, marcada: true, orden: 2 },
      { id: 'p3', empresa_id: UNIDAD, horno_id: 'h1', grupo: 'Tolva', articulo_id: 'a-tolva', cantidad: 1, marcada: false, orden: 3 }],
    horno_motivos: [{ id: 'm1', empresa_id: UNIDAD, texto: 'Tolva atascada', codigo: 'ATASCO', orden: 1, baja: null }] };
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: t, rpc: { ...rpc([]),
    articulos_para_consumo: () => [{ id: 'a-cono', codigo: 'C', nombre: 'Cono inventado', unidad: 'ud' }, { id: 'a-junta', codigo: 'J', nombre: 'Junta inventada', unidad: 'ud' },
      { id: 'a-tolva', codigo: 'T', nombre: 'Tolva inventada', unidad: 'ud' }], registrar_horno: () => 'nuevo', abrir_en_maquina: () => 'ot1',
    maquinas_estado: () => [
      { activo_id: 'act-h', codigo: 'H-F77', nombre: 'Horno mantenedor F77', tipo: 'Horno mantenedor', nave: 'Nave 1', horno_id: 'h1', vaciar_dias: 180, vaciado_excepcion: null,
        ult_limpieza: null, ult_limpieza_quien: null, ult_vaciado: null, ult_otra: '2026-11-10T10:00:00Z', ult_otra_que: 'Cambio de cono', ult_otra_quien: 'Leo Prueba', abiertos: 0 },
      { activo_id: 'act-f', codigo: 'F77', nombre: null, tipo: 'Inyectora', nave: 'Nave 1', horno_id: null, vaciar_dias: null, vaciado_excepcion: null,
        ult_limpieza: new Date(Date.now() - 3 * 864e5).toISOString(), ult_limpieza_quien: 'Ana Prueba', ult_vaciado: null, ult_otra: null, ult_otra_que: null, ult_otra_quien: null, abiertos: 1 }],
    maquina_ficha: () => ({ activo: 'act-h', codigo: 'H-F77', nombre: 'Horno mantenedor F77', tipo: 'Horno mantenedor', nave: 'Nave 1', ve_precios: true,
      horno: { id: 'h1', maquina: 'F77', vaciar_dias: 180, vaciado_ref: null, vaciado_excepcion: null, modelo: 'Modelo inventado', capacidad_kg: 650 },
      piezas: [{ grupo: 'Cono', nombre: 'Cono inventado', cantidad: 1, marcada: true, precio: 300 }, { grupo: 'Cono', nombre: 'Junta inventada', cantidad: 2, marcada: true, precio: 10 },
        { grupo: 'Tolva', nombre: 'Tolva inventada', cantidad: 1, marcada: false, precio: 500 }],
      historial: [{ id: 'r2', fin: `${new Date().getFullYear()}-01-10T10:00:00Z`, fecha: `${new Date().getFullYear()}-01-10`, estado: 'hecho', titulo: 'Cambio de cono · H-F77',
        accion: 'Cambio de cono', motivo: 'Tolva atascada', nota: null, minutos: 30, quien: 'Leo Prueba', eur: 320,
        piezas: [{ nombre: 'Cono inventado', cantidad: 1, grupo: 'Cono' }, { nombre: 'Junta inventada', cantidad: 2, grupo: 'Cono' }] }] }) } });
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: 'Máquinas', exact: true }).click();
  const lista = page.getByRole('dialog', { name: 'Inyectoras y hornos' });
  await expect(lista.getByRole('button', { name: /Horno mantenedor F77.*Sin limpieza apuntada.*Vaciado: sin fecha/ })).toBeVisible();
  await expect(lista.getByRole('button', { name: /F77.*1 abierta.*Limpiado hace 3 días/ })).toBeVisible();
  await lista.getByRole('button', { name: /Toca vaciar \(1\)/ }).click();
  await expect(lista.getByRole('button', { name: /F77/ })).toHaveCount(1);
  await lista.getByRole('button', { name: /Horno mantenedor F77/ }).click();
  const f = page.getByRole('dialog', { name: 'Horno mantenedor F77' });
  await expect(f.getByText('Vaciado: sin fecha (se vacía cada 180 días)')).toBeVisible();
  await expect(f.getByRole('region', { name: 'Lo último' })).toContainText('Cambio de cono10/1 · Leo Prueba · motivo: Tolva atascada');
  await expect(f.getByRole('region', { name: 'Qué se descuenta en cada cambio' })).toContainText('Cambio de cono: Cono inventado (300 €) · 2 × Junta inventada (10 €)');
  await expect(f.getByRole('region', { name: 'Qué se descuenta en cada cambio' })).toContainText('Tolva inventada (500 €) (se elige)');
  const g = f.getByRole('region', { name: 'Gasto de este horno' });
  await expect(g).toContainText('Cono1');
  await expect(g).toContainText('Gasto320 €');
  expect(await desbordes(page)).toEqual([]);
  // + Abrir OT: un cambio de cono, con sus piezas marcadas y el motivo
  await f.getByRole('button', { name: '+ Abrir OT' }).click();
  const o = page.getByRole('dialog', { name: 'Abrir OT en Horno mantenedor F77' });
  await o.getByRole('group', { name: 'Qué hay que hacer' }).getByRole('button', { name: 'Cambio de cono' }).click();
  await o.getByRole('group', { name: 'Por qué' }).getByRole('button', { name: 'Tolva atascada' }).click();
  await o.getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect.poll(() => sim.some((l) => l.ruta.includes('/rpc/abrir_en_maquina'))).toBe(true);
  expect(sim.find((l) => l.ruta.includes('/rpc/abrir_en_maquina'))!.cuerpo).toMatchObject({ p_activo: 'act-h', p_hecho: 'Cambio de cono', p_motivo: 'Tolva atascada', p_para: null,
    p_piezas: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono' }, { articulo_id: 'a-junta', cantidad: 2, grupo: 'Cono' }] });
  // Registrar en el horno
  await page.getByRole('button', { name: 'Máquinas', exact: true }).click();
  await page.getByRole('dialog', { name: 'Inyectoras y hornos' }).getByRole('button', { name: /Horno mantenedor F77/ }).click();
  await page.getByRole('dialog', { name: 'Horno mantenedor F77' }).getByRole('button', { name: 'Registrar en el horno' }).click();
  const v = page.getByRole('dialog', { name: 'Apuntar en H-F77' });
  await expect(v.getByLabel('Qué horno')).toHaveValue('h1');
  await v.getByRole('group', { name: 'Qué se ha hecho' }).getByRole('button', { name: 'Vaciado' }).click();
  await v.getByRole('group', { name: 'Qué se ha hecho' }).getByRole('button', { name: 'Cambio de cono' }).click();
  await expect(v.getByLabel('Cono inventado', { exact: true })).toBeChecked();
  await expect(v.getByLabel('Cuántos Junta inventada')).toHaveValue('2');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(v.getByRole('alert')).toHaveText('Elige por qué se ha cambiado.');
  await v.getByRole('group', { name: 'Por qué' }).getByRole('button', { name: 'Tolva atascada' }).click();
  await v.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '20 min' }).click();
  expect(await desbordes(page)).toEqual([]);
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => sim.some((l) => l.ruta.includes('/rpc/registrar_horno'))).toBe(true);
  expect(sim.find((l) => l.ruta.includes('/rpc/registrar_horno'))!.cuerpo).toMatchObject({ p_empresa: UNIDAD, p_horno: 'h1', p_hecho: 'Vaciado + Cambio de cono', p_motivo: 'Tolva atascada',
    p_minutos: 20, p_fecha: null, p_piezas: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono' }, { articulo_id: 'a-junta', cantidad: 2, grupo: 'Cono' }] });
});

test('terminar una OT de cambio de horno: se desmarca la pieza que al final no se cambió', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(),
    rpc: rpc([trabajo('t9', 'Cambio de cono · H-F77', { clase: 'suelto', minutos_est: null,
      piezas_info: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono', nombre: 'Cono inventado' }, { articulo_id: 'a-junta', cantidad: 2, grupo: 'Cono', nombre: 'Junta inventada' }] })]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Cambio de cono · H-F77' });
  const s = tv.getByRole('region', { name: 'Piezas cambiadas' });
  await expect(s.getByLabel('Cono inventado', { exact: true })).toBeChecked();
  await s.getByLabel('Cono inventado', { exact: true }).uncheck();
  await s.getByLabel('Cuántos Junta inventada').fill('1');
  await tv.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '30 min', exact: true }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => sim.some((l) => l.ruta.includes('/rpc/terminar'))).toBe(true);
  expect(sim.find((l) => l.ruta.includes('/rpc/terminar'))!.cuerpo).toMatchObject({ p_trabajo: 't9', p_piezas: [{ articulo_id: 'a-junta', cantidad: 1, grupo: 'Cono' }] });
});

test('terminar la limpieza de un horno diciendo que se cambió el cono: lo hecho, el motivo y las piezas', async ({ page }) => {
  const t = { ...tablas(),
    hornos: [{ id: 'h1', empresa_id: UNIDAD, activo_id: 'act-h', maquina: 'F77' }],
    horno_piezas: [{ id: 'p1', empresa_id: UNIDAD, horno_id: 'h1', grupo: 'Cono', articulo_id: 'a-cono', cantidad: 1, marcada: true, orden: 1 }],
    horno_motivos: [{ id: 'm1', empresa_id: UNIDAD, texto: 'Tolva atascada', codigo: 'ATASCO', orden: 1, baja: null }],
    activos: [{ id: 'act-h', empresa_id: UNIDAD, codigo: 'H-F77', nombre: null, baja: null }] };
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: t,
    rpc: { ...rpc([trabajo('t10', 'Limpieza horno F77', { clase: 'habitual', maquina: 'H-F77', horno_id: 'h1' })]),
      articulos_para_consumo: () => [{ id: 'a-cono', codigo: 'C', nombre: 'Cono inventado', unidad: 'ud' }] } });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila-grande').click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Limpieza horno F77' });
  const c = tv.getByRole('region', { name: 'Cambios en el horno' });
  await c.getByRole('button', { name: 'Sí' }).click();
  await c.getByRole('button', { name: 'Cambio de cono' }).click();
  await expect(c.getByLabel('Cono inventado', { exact: true })).toBeChecked();
  await tv.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '30 min', exact: true }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect(tv.getByRole('alert')).toHaveText('Elige por qué se ha cambiado.');
  await c.getByRole('group', { name: 'Por qué' }).getByRole('button', { name: 'Tolva atascada' }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => sim.some((l) => l.ruta.includes('/rpc/terminar'))).toBe(true);
  expect(sim.find((l) => l.ruta.includes('/rpc/terminar'))!.cuerpo).toMatchObject({ p_trabajo: 't10', p_cambios: ['Cambio de cono'], p_motivo: 'Tolva atascada',
    p_piezas: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono' }] });
});

test('máquinas con frecuencia de limpieza: «Atrasado», «Toca hoy» o «Al día», lo más urgente primero (cotejo, 30/11)', async ({ page }) => {
  const hace = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const m = (id: string, codigo: string, d: number) => ({ activo_id: id, codigo, nombre: null, tipo: 'Inyectora', nave: 'Nave 1', horno_id: null, vaciar_dias: null, vaciado_excepcion: null,
    ult_limpieza: hace(d), ult_limpieza_quien: 'Ana Prueba', ult_vaciado: null, ult_otra: null, ult_otra_que: null, ult_otra_quien: null, abiertos: 0 });
  const t = { ...tablas(), frecuencias: [{ activo_id: 'a1', empresa_id: UNIDAD, dias: 7 }, { activo_id: 'a2', empresa_id: UNIDAD, dias: 2 }, { activo_id: 'a3', empresa_id: UNIDAD, dias: 3 }] };
  await simular(page, { dentro: true, sesion: sesion(), tablas: t, rpc: { ...rpc([]), maquinas_estado: () => [m('a1', 'F10', 1), m('a2', 'F20', 3), m('a3', 'F30', 3), m('a4', 'F40', 5)] } });
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: 'Máquinas', exact: true }).click();
  const lista = page.getByRole('dialog', { name: 'Inyectoras y hornos' });
  await expect(lista.locator('.lista .fila')).toHaveText([/F20.*Atrasado 1 día/, /F30.*Toca hoy/, /F10.*Al día · toca en 6 d/, /F40.*Limpiado hace 5 días/]);
});

test('el jefe termina el trabajo de otro: «¿Quién lo ha hecho?», por defecto quien lo tenía (como la vieja, 30/11)', async ({ page }) => {
  const OTRO = '12121212-0000-0000-0000-0000000000f2';
  const sim = await simular(page, { dentro: true, sesion: sesion(['limpieza.modulo.ver', 'limpieza.trabajo.apuntar', 'limpieza.trabajo.corregir', 'limpieza.trabajo.ver']), tablas: tablas(),
    rpc: rpc([trabajo('t7', 'Fregar oficina', { mio: false, asignados: [OTRO], nombres: ['Marta Prueba'] })]) });
  await page.goto('./#/m/limpieza/mi-dia');
  await page.locator('.fila', { hasText: 'Fregar oficina' }).first().click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Fregar oficina' });
  await expect(tv.getByLabel('¿Quién lo ha hecho?')).toHaveValue(OTRO);
  await tv.getByRole('group', { name: 'Minutos' }).getByRole('button', { name: '45 min' }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => (sim.find((l) => l.ruta.includes('/rpc/terminar'))?.cuerpo as Record<string, unknown>)?.p_por).toBe(OTRO);
});
