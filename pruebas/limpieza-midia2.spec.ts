// Limpieza, parte 4 del cotejo: «Mi día» como la vieja (orden con lo urgente, «Ya lo he hecho», lo que lleva contando, el turno, a quién
// cubres, la carga del día, el historial del trabajo y volver a la app). Unidades, personas y máquinas inventadas.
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


const conJornada = (base: ReturnType<typeof rpc>, j: Record<string, unknown>, hist: unknown[] = []) => ({ ...base, mi_jornada: () => j, quedarse_lista: () => [], historial_trabajo: () => hist });

test('mi día: el turno, lo hecho, a quién cubres y aviso si hay más trabajo que jornada', async ({ page }) => {
  const errores = vigilar(page);
  const dia = DIA();
  dia.push(trabajo('t6', 'Limpieza grande', { minutos_est: 500, aviso_reparto: 'Cubre a Ana Prueba' }));
  await page.clock.install({ time: new Date(`${hoy}T05:00:00`) });   // así no salta «Se acaba tu jornada»
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: conJornada(rpc(dia), { fin: '23:59', tramos: [['06:00', '14:00']], cubre: ['Ana Prueba'] }) });
  await page.goto('./#/m/limpieza');
  await expect(page.getByText('Tu turno: 06:00–14:00')).toBeVisible();
  await expect(page.getByLabel('Lo hecho hoy')).toContainText('1 de 4 hechos');
  await expect(page.getByText('Hoy cubres a Ana Prueba: haces sus trabajos en lugar de los tuyos.')).toBeVisible();
  await expect(page.getByText('Hoy tienes 9 h 25 min de trabajo (1 h 5 min tuyos y 8 h 20 min de los que cubres) y tu jornada es de 8 h: avisa a tu encargado.')).toBeVisible();
  expect(errores).toEqual([]);
});

test('mi día: lo urgente sube y lo atrasado va primero; lo empezado dice a qué hora y lo que lleva', async ({ page }) => {
  const dia = DIA();
  dia.push(trabajo('t7', 'Derrame en F30', { clase: 'suelto', urgente: true, minutos_est: 10 }));
  await page.clock.install({ time: new Date(`${hoy}T10:00:00`) });
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: conJornada(rpc(dia), {}) });
  await page.goto('./#/m/limpieza');
  await expect(page.locator('.fila-grande')).toContainText('Recoger cartones');
  const despues = page.getByRole('heading', { name: 'Después' }).locator('xpath=following-sibling::div[1]').locator('.fila');
  await expect(despues.first()).toContainText('Derrame en F30');
  await page.locator('.fila', { hasText: 'Limpieza F77' }).click();
  await page.getByRole('dialog', { name: 'Limpieza F77' }).getByRole('button', { name: 'Empezar' }).click();
  await page.keyboard.press('Escape');
  const f77 = page.locator('.fila', { hasText: 'Limpieza F77' });
  await expect(f77).toContainText('Empezó a las 10:00 · lleva 0 min de ~30 min');
  await page.clock.runFor(35 * 60 * 1000);
  await expect(f77).toContainText('lleva 35 min de ~30 min');
  await expect(f77.locator('.se-pasa')).toBeVisible();
});

test('«Ya lo he hecho» en un trabajo sin empezar: va directo a terminar', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: conJornada(rpc(), {}) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Barrer pasillo' }).click();
  const v = page.getByRole('dialog', { name: 'Barrer pasillo' });
  await v.getByRole('button', { name: 'Ya lo he hecho' }).click();
  const t = page.getByRole('dialog', { name: 'Terminar: Barrer pasillo' });
  await expect(t).toContainText('No pulsaste «Empezar».');
  await t.getByRole('group', { name: '¿Has tardado 20 min?' }).getByRole('button', { name: 'Sí' }).click();
  await t.getByRole('button', { name: 'Terminar', exact: true }).click();
  await expect(page.getByText('Trabajo terminado')).toBeVisible();
  await expect.poll(() => sim.filter((l) => l.ruta.includes('/rpc/terminar')).length).toBe(1);
  expect(sim.find((l) => l.ruta.includes('/rpc/terminar'))!.cuerpo).toMatchObject({ p_trabajo: 't2', p_minutos: 20 });
});

test('el historial del trabajo: qué le ha pasado, cuándo y quién', async ({ page }) => {
  const H = [{ en: `${hoy}T08:00:00Z`, que: 'Creado', quien: 'Jon Jefe' }, { en: `${hoy}T08:30:00Z`, que: 'Cambiado a quién le toca: Leo Prueba', quien: 'Jon Jefe' },
    { en: `${hoy}T09:00:00Z`, que: 'Empezado', quien: 'Leo Prueba' }];
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: conJornada(rpc(), {}, H) });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Limpieza F77' }).click();
  const v = page.getByRole('dialog', { name: 'Limpieza F77' });
  await v.getByRole('button', { name: 'Ver el historial' }).click();
  const h = v.getByRole('region', { name: 'Historial del trabajo' });
  await expect(h.locator('li')).toHaveCount(3);
  await expect(h.locator('li').nth(1)).toContainText('Cambiado a quién le toca: Leo Prueba');
  await expect(h.locator('li').nth(1)).toContainText('Jon Jefe');
});

test('al volver a la app se recarga el día', async ({ page }) => {
  let n = 0;
  const base = rpc();
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: conJornada({ ...base, mi_dia: () => { n++; return base.mi_dia(); } }, {}) });
  await page.goto('./#/m/limpieza');
  await expect(page.locator('.fila-grande')).toBeVisible();
  const antes = n;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => n).toBeGreaterThan(antes);
});

test('a 320 px no se aplasta nada (Mi día con turno, avisos y el historial)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const dia = DIA(); dia.push(trabajo('t6', 'Limpieza grande', { minutos_est: 600, aviso_reparto: 'Cubre a Ana Prueba' }));
  await page.clock.install({ time: new Date(`${hoy}T05:00:00`) });
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: conJornada(rpc(dia), { fin: '23:59', tramos: [['06:00', '10:00'], ['11:00', '14:00']], cubre: ['Ana Prueba'] },
    [{ en: `${hoy}T08:00:00Z`, que: 'Cambiado a quién le toca: Leo Prueba y Marta Prueba', quien: 'Jon Jefe' }]) });
  await page.goto('./#/m/limpieza');
  await expect(page.getByText(/avisa a tu encargado/)).toBeVisible();
  expect(await desbordes(page), 'mi día').toEqual([]);
  await page.locator('.fila', { hasText: 'Limpieza F77' }).click();
  await page.getByRole('button', { name: 'Ver el historial' }).click();
  await expect(page.getByRole('region', { name: 'Historial del trabajo' }).locator('li')).toHaveCount(1);
  expect(await desbordes(page), 'trabajo').toEqual([]);
});
