// Limpieza, parte 5 del cotejo: corregir después de terminar (la cantidad y la nave, las piezas, cuándo y quién), quitar una foto y, en la
// ficha de la máquina, corregir o anular un registro del horno. Unidades, personas y máquinas inventadas.
import { test, expect } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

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


const NAVES = [{ id: 'n1', empresa_id: UNIDAD, nombre: 'Nave 1', baja: null }, { id: 'n2', empresa_id: UNIDAD, nombre: 'Nave 2', baja: null }];
const PERS = [{ id: LEO, empresa_id: UNIDAD, nombre: 'Leo Prueba', baja: null }, { id: 'p-jon', empresa_id: UNIDAD, nombre: 'Jon Jefe', baja: null }];
const PM = { corregir: false, dia: false, todo: false, quitar: false, reabrir: true, tiempo: true, hecho: true, fotos: false, cuando: false };
const bidon = (extra: Record<string, unknown> = {}) => trabajo('tb', 'Cambiar bidón de taladrina', { clase: 'habitual', estado: 'hecho', minutos: 10, fin: new Date().toISOString(),
  material: { articulo: 'Taladrina', unidad: 'kg', cantidad: null }, material_cantidad: 50, material_centro: 'n1', permite: PM, ...extra });
const cono = (extra: Record<string, unknown> = {}) => trabajo('tc', 'Cambio de cono · H-F77', { clase: 'suelto', estado: 'hecho', minutos: 30, fin: new Date().toISOString(), motivo: 'Tolva atascada',
  piezas_info: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono', nombre: 'Cono inventado' }, { articulo_id: 'a-junta', cantidad: 2, grupo: 'Cono', nombre: 'Junta inventada' }], permite: PM, ...extra });
const rpcs = (dia: ReturnType<typeof trabajo>[]) => ({ ...rpc(dia), corregir_hecho: () => null, quitar_foto: () => null, mi_jornada: () => ({}), quedarse_lista: () => [] });
const cuerpo = (sim: { ruta: string; cuerpo: unknown }[], fn: string) => sim.filter((l) => l.ruta.includes(`/rpc/${fn}`)).map((l) => l.cuerpo as Record<string, unknown>);

test('corregir lo hecho: la cantidad y la nave de lo que gastó', async ({ page }) => {
  const errores = vigilar(page);
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: { ...tablas(), centros: NAVES }, rpc: rpcs([bidon()]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Cambiar bidón' }).click();
  await page.getByRole('dialog', { name: 'Cambiar bidón de taladrina' }).getByRole('button', { name: 'Corregir lo hecho' }).click();
  const v = page.getByRole('dialog', { name: 'Corregir: Cambiar bidón de taladrina' });
  await expect(v.getByLabel('Cantidad (kg)')).toHaveValue('50');
  await expect(v.getByLabel('Nave')).toHaveValue('n1');
  await expect(v.getByLabel('Cuándo se terminó')).toHaveCount(0);   // el día y la hora, solo el jefe
  await v.getByLabel('Cantidad (kg)').fill('110');
  await v.getByLabel('Nave').selectOption('n2');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Corregido')).toBeVisible();
  expect(cuerpo(sim, 'corregir_hecho')[0]).toEqual({ p_trabajo: 'tb', p: { cantidad: 110, centro: 'n2' } });
  expect(errores).toEqual([]);
});

test('corregir lo hecho: desmarcar una pieza que al final no se cambió', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpcs([cono()]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Cambio de cono' }).click();
  await page.getByRole('dialog', { name: 'Cambio de cono · H-F77' }).getByRole('button', { name: 'Corregir lo hecho' }).click();
  const v = page.getByRole('dialog', { name: 'Corregir: Cambio de cono · H-F77' });
  await expect(v.getByRole('checkbox', { name: 'Junta inventada' })).toBeChecked();
  await expect(v.getByLabel('Cuántas: Junta inventada')).toHaveValue('2');
  await v.getByRole('checkbox', { name: 'Junta inventada' }).uncheck();
  await v.getByLabel('Nota').fill('Las juntas estaban bien');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpo(sim, 'corregir_hecho').length).toBe(1);
  expect(cuerpo(sim, 'corregir_hecho')[0]).toEqual({ p_trabajo: 'tc', p: { piezas: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono' }], nota: 'Las juntas estaban bien' } });
});

test('el jefe: el día, la hora y quién lo hizo, y quitar una foto', async ({ page }) => {
  const fin = `${hoy}T09:30:00`;
  const t = bidon({ fin: new Date(fin).toISOString(), hecho_por: LEO, fotos: [{ ruta: `${UNIDAD}/trabajos/tb/a.jpg`, momento: 'trabajo' }],
    permite: { ...PM, fotos: true, cuando: true, todo: true } });
  const sim = await simular(page, { dentro: true, sesion: sesion(['limpieza.modulo.ver', 'limpieza.trabajo.apuntar', 'limpieza.trabajo.editar']),
    tablas: { ...tablas(), centros: NAVES, personas: PERS }, archivos: [[`limpieza/${UNIDAD}/trabajos/tb/a.jpg`, PNG]], rpc: rpcs([t]) });
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Cambiar bidón' }).click();
  const f = page.getByRole('dialog', { name: 'Cambiar bidón de taladrina' });
  await f.getByRole('button', { name: 'Quitar la foto 1' }).click();
  await expect.poll(() => cuerpo(sim, 'quitar_foto').length).toBe(1);
  expect(cuerpo(sim, 'quitar_foto')[0]).toEqual({ p_trabajo: 'tb', p_ruta: `${UNIDAD}/trabajos/tb/a.jpg` });
  await page.locator('.fila', { hasText: 'Cambiar bidón' }).click();
  await page.getByRole('dialog', { name: 'Cambiar bidón de taladrina' }).getByRole('button', { name: 'Corregir lo hecho' }).click();
  const v = page.getByRole('dialog', { name: 'Corregir: Cambiar bidón de taladrina' });
  await expect(v.getByLabel('Cuándo se terminó')).toHaveValue(`${hoy}T09:30`);
  await v.getByLabel('Cuándo se terminó').fill(`${hoy}T08:15`);
  await v.getByLabel('Quién lo hizo').selectOption('p-jon');
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpo(sim, 'corregir_hecho').length).toBe(1);
  expect(cuerpo(sim, 'corregir_hecho')[0]).toEqual({ p_trabajo: 'tb', p: { fin: new Date(`${hoy}T08:15`).toISOString(), hecho_por: 'p-jon' } });
});

test('ficha de la máquina: corregir y anular un registro del horno', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(['limpieza.modulo.ver', 'limpieza.trabajo.apuntar', 'limpieza.trabajo.editar']), tablas: tablas(), rpc: { ...rpcs([]),
    quitar_trabajo: () => null,
    maquinas_estado: () => [{ activo_id: 'act-h', codigo: 'H-F77', nombre: 'Horno mantenedor F77', tipo: 'Horno mantenedor', nave: 'Nave 1', horno_id: 'h1', vaciar_dias: null, vaciado_excepcion: null,
      ult_limpieza: null, ult_limpieza_quien: null, ult_vaciado: null, ult_otra: null, ult_otra_que: null, ult_otra_quien: null, abiertos: 0 }],
    maquina_ficha: () => ({ activo: 'act-h', codigo: 'H-F77', nombre: 'Horno mantenedor F77', tipo: 'Horno mantenedor', nave: 'Nave 1', ve_precios: false,
      horno: { id: 'h1', maquina: 'F77', vaciar_dias: null, vaciado_ref: null, vaciado_excepcion: null, modelo: null, capacidad_kg: null },
      piezas: [{ articulo_id: 'a-cono', grupo: 'Cono', nombre: 'Cono inventado', cantidad: 1, marcada: true, precio: null },
        { articulo_id: 'a-tolva', grupo: 'Tolva', nombre: 'Tolva inventada', cantidad: 1, marcada: false, precio: null }],
      historial: [{ id: 'r1', fin: `${hoy}T10:00:00Z`, fecha: hoy, estado: 'hecho', titulo: 'Cambio de cono · H-F77', accion: 'Cambio de cono', motivo: 'Tolva atascada', nota: null,
        minutos: 30, quien: 'Leo Prueba', hecho_por: LEO, eur: null, permite: { ...PM, quitar: true, cuando: true, fotos: true },
        piezas: [{ articulo_id: 'a-cono', nombre: 'Cono inventado', cantidad: 1, grupo: 'Cono' }] }] }) } });
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: 'Máquinas', exact: true }).click();
  await page.getByRole('dialog', { name: 'Inyectoras y hornos' }).getByRole('button', { name: /Horno mantenedor F77/ }).click();
  await page.getByRole('dialog', { name: 'Horno mantenedor F77' }).getByRole('button', { name: /Cambio de cono/ }).last().click();
  const d = page.getByRole('dialog', { name: 'Cambio de cono · H-F77' });
  await d.getByRole('button', { name: 'Editar registro' }).click();
  const v = page.getByRole('dialog', { name: 'Corregir: Cambio de cono' });
  await expect(v.getByRole('checkbox', { name: 'Tolva inventada' })).not.toBeChecked();   // las demás piezas de su horno, sin marcar
  await v.getByRole('checkbox', { name: 'Tolva inventada' }).check();
  await v.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpo(sim, 'corregir_hecho').length).toBe(1);
  expect(cuerpo(sim, 'corregir_hecho')[0]).toEqual({ p_trabajo: 'r1', p: { piezas: [{ articulo_id: 'a-cono', cantidad: 1, grupo: 'Cono' }, { articulo_id: 'a-tolva', cantidad: 1, grupo: 'Tolva' }] } });
  await page.getByRole('dialog', { name: 'Horno mantenedor F77' }).getByRole('button', { name: /Cambio de cono/ }).last().click();
  await page.getByRole('dialog', { name: 'Cambio de cono · H-F77' }).getByRole('button', { name: 'Anular registro' }).click();
  await expect.poll(() => cuerpo(sim, 'quitar_trabajo').length).toBe(1);
  expect(cuerpo(sim, 'quitar_trabajo')[0]).toEqual({ p_trabajo: 'r1' });
});

test('a 320 px no se aplasta nada (corregir lo hecho)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await simular(page, { dentro: true, sesion: sesion(), tablas: { ...tablas(), centros: NAVES, personas: PERS }, rpc: rpcs([cono({ permite: { ...PM, cuando: true } })]) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Cambio de cono' }).click();
  await page.getByRole('button', { name: 'Corregir lo hecho' }).click();
  await expect(page.getByRole('dialog', { name: 'Corregir: Cambio de cono · H-F77' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
});
