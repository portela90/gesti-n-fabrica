// Limpieza · corregir y abrir trabajos como en la app vieja: abrir con dónde, zona, detalles, urgente, fotos y «Ya lo he hecho»;
// corregir, quitar, reabrir y corregir el tiempo según lo que permita cada uno; lo urgente se ve. Unidades y personas inventadas.
import { test, expect } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const UNIDAD = '13131313-0000-0000-0000-000000000001';
const LEO = '13131313-0000-0000-0000-0000000000f1', MARTA = '13131313-0000-0000-0000-0000000000f2', ANA = '13131313-0000-0000-0000-0000000000f3';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const hoy = new Date().toLocaleDateString('sv-SE');
const NADA = { corregir: false, dia: false, todo: false, quitar: false, reabrir: false, tiempo: false };
const sesion = (permisos = ['limpieza.modulo.ver', 'limpieza.trabajo.apuntar']) => ({
  usuario: { id: USUARIO.id, nombre: 'Leo Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-m', nombre: 'Unidad M', modulos: ['limpieza'], permisos }],
});
const trabajo = (id: string, titulo: string, extra: Record<string, unknown> = {}) => ({
  id, empresa_id: UNIDAD, fecha: hoy, clase: 'suelto', titulo, descripcion: null, lugar: null, minutos_est: null, estado: 'pendiente', inicio: null,
  pausa_desde: null, pausado_min: 0, fin: null, minutos: null, nota: null, problema: null, fotos: [], atrasado: false, nombres: ['Leo Prueba'],
  maquina: null, zona: null, turno: null, mio: true, puedo: true, hecho_por_nombre: null, checklist: null, asignados: [LEO], todo_equipo: false, equipo_id: null,
  urgente: false, abierto_por: null, permite: NADA, ...extra,
});
const DIA = () => [
  trabajo('t1', 'Barrer pasillo', { clase: 'fija' }),
  trabajo('t2', 'Derrame junto a la F30', { urgente: true, lugar: 'F30', descripcion: 'Mucho aceite', abierto_por: 'Leo Prueba', permite: { ...NADA, corregir: true, quitar: true } }),
  trabajo('t3', 'Vaciar basuras', { estado: 'hecho', minutos: 15, fin: new Date().toISOString(), hecho_por_nombre: 'Leo Prueba', permite: { ...NADA, reabrir: true, tiempo: true } }),
];
const rpc = (dia = DIA()) => ({
  mi_dia: () => dia, puntos: () => [], poner_foto: () => null,
  habituales_para_mi: () => [{ id: 'h1', titulo: 'Cambiar taladrina', descripcion: null, grupo: 'limpieza', lugar: 'Nave 2', minutos_est: 15, maquina: null }],
  crear_trabajo: (b: Record<string, unknown>) => { dia.push(trabajo('t9', String(b.p_titulo ?? 'Cambiar taladrina'), { urgente: !!b.p_urgente, lugar: b.p_lugar ?? null, minutos_est: 15 })); return 't9'; },
  terminar: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { estado: 'hecho', minutos: b.p_minutos }); return null; },
  corregir_trabajo: (b: Record<string, unknown>) => { const p = b.p as Record<string, unknown>; Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { titulo: p.titulo, lugar: p.lugar, urgente: p.urgente }); return null; },
  quitar_trabajo: (b: Record<string, unknown>) => { dia.splice(dia.findIndex((x) => x.id === b.p_trabajo), 1); return null; },
  reabrir: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { estado: 'pendiente', minutos: null, fin: null, permite: NADA }); return null; },
  corregir_tiempo: (b: Record<string, unknown>) => { Object.assign(dia.find((x) => x.id === b.p_trabajo)!, { minutos: b.p_minutos }); return null; },
  repartir_lo_que_queda: () => 0, mi_equipo: () => null,
});
const tablas = () => ({
  usuarios: [{ id: USUARIO.id, nombre: 'Leo Prueba', persona_id: LEO }],
  ubicaciones: [{ id: 'u1', empresa_id: UNIDAD, codigo: 'muelle', nombre: 'Muelle', baja: null }],
  personas: [{ id: LEO, empresa_id: UNIDAD, nombre: 'Leo Prueba', baja: null }, { id: MARTA, empresa_id: UNIDAD, nombre: 'Marta Prueba', baja: null },
    { id: ANA, empresa_id: UNIDAD, nombre: 'Ana Prueba', baja: null }],
});
const cuerpo = (sim: { ruta: string; cuerpo: unknown }[], fn: string) => sim.filter((l) => l.ruta.includes(`/rpc/${fn}`)).map((l) => l.cuerpo as Record<string, unknown>);

test('lo urgente se ve en la lista y dentro; quién lo abrió', async ({ page }) => {
  const err = vigilar(page);
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await expect(page.locator('.fila', { hasText: 'Derrame junto a la F30' }).locator('.chapa.urgente')).toHaveText('Urgente');
  await expect(page.locator('.fila', { hasText: 'Barrer pasillo' }).locator('.chapa.urgente')).toHaveCount(0);
  await page.locator('.fila', { hasText: 'Derrame junto a la F30' }).click();
  const v = page.getByRole('dialog', { name: 'Derrame junto a la F30' });
  await expect(v.getByText('Urgente', { exact: true })).toBeVisible();
  await expect(v).toContainText('Abierto porLeo Prueba');
  expect(err).toEqual([]);
});

test('abrir un problema: si hubo algo parecido en el mismo sitio, «¿Es la misma o es otra cosa?» (cotejo, 30/11)', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: { ...rpc(),
    parecido: () => ({ id: 'tx', que: 'trabajo', titulo: 'Derrame de aceite', fecha: hoy, quien: 'Ana Prueba', fotos: [] }) } });
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  const v = page.getByRole('dialog', { name: 'Nuevo trabajo' });
  await v.getByLabel('¿Dónde?').fill('F30');
  await v.getByLabel('¿No está? Escríbelo').fill('Hay aceite');
  await v.getByRole('button', { name: 'Crear' }).click();
  const q = page.getByRole('dialog', { name: '¿Es la misma o es otra cosa?' });
  await expect(q).toContainText('ya hubo «Derrame de aceite» en el mismo sitio (Ana Prueba)');
  expect(cuerpo(sim, 'crear_trabajo')).toHaveLength(0);
  await q.getByRole('button', { name: 'No, es otra cosa' }).click();
  await expect.poll(() => cuerpo(sim, 'crear_trabajo').length).toBe(1);
  expect(cuerpo(sim, 'crear_trabajo')[0]).toMatchObject({ p_titulo: 'Hay aceite', p_lugar: 'F30', p_nota: expect.stringMatching(/^No es lo mismo que «Derrame de aceite» del /) });
  expect(cuerpo(sim, 'parecido')[0]).toMatchObject({ p_texto: 'Hay aceite', p_lugar: 'F30' });
});

test('abrir un trabajo con dónde, zona, detalles, urgente y fotos', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  const v = page.getByRole('dialog', { name: 'Nuevo trabajo' });
  await expect(v.getByLabel('Día')).toHaveCount(0);   // el operario, solo hoy
  await v.getByLabel('¿Dónde?').fill('Muelle de carga');
  await v.getByLabel('Zona').selectOption({ label: 'Muelle' });
  await v.getByLabel('Detalles (opcional)').fill('Se ha roto un palé');
  await v.getByLabel('Urgente').check();
  await v.locator('input[type=file][multiple]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
  await expect(v.getByText('2 fotos')).toBeVisible();
  await v.getByLabel('¿No está? Escríbelo').fill('Recoger palé roto');
  await v.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByRole('dialog', { name: 'Recoger palé roto' })).toBeVisible();
  expect(cuerpo(sim, 'crear_trabajo')[0]).toMatchObject({ p_empresa: UNIDAD, p_fecha: hoy, p_titulo: 'Recoger palé roto', p_lugar: 'Muelle de carga', p_ubicacion: 'u1',
    p_descripcion: 'Se ha roto un palé', p_urgente: true });
  await expect.poll(() => cuerpo(sim, 'poner_foto').length).toBe(2);
  expect(cuerpo(sim, 'poner_foto')[0]).toMatchObject({ p_trabajo: 't9' });
});

test('«Ya lo he hecho»: se crea y va directo a terminar', async ({ page }) => {
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  const v = page.getByRole('dialog', { name: 'Nuevo trabajo' });
  await v.getByLabel('Ya lo he hecho').check();
  await v.locator('.fila', { hasText: 'Cambiar taladrina' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Cambiar taladrina' });
  await expect(tv).toBeVisible();
  await tv.getByRole('button', { name: /Sí/ }).first().click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => cuerpo(sim, 'terminar')[0]?.p_trabajo).toBe('t9');
});

test('un problema sin decir dónde: avisa de que lo ponga', async ({ page }) => {
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: { ...rpc(), crear_trabajo: () => { throw new Error('FALTA_DONDE'); } } });
  await page.goto('./#/m/limpieza');
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  const v = page.getByRole('dialog', { name: 'Nuevo trabajo' });
  await v.getByLabel('¿No está? Escríbelo').fill('Derrame de aceite');
  await v.getByRole('button', { name: 'Crear' }).click();
  await expect(v.getByRole('alert')).toHaveText(/pon dónde es/);
});

test('el operario corrige y quita el que abrió; los demás, nada', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Barrer pasillo' }).click();
  await expect(page.getByRole('button', { name: /^(Corregir|Editar|Quitar|Reabrir)$/ })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.locator('.fila', { hasText: 'Derrame junto a la F30' }).click();
  await page.getByRole('button', { name: 'Corregir', exact: true }).click();
  const c = page.getByRole('dialog', { name: 'Corregir · Derrame junto a la F30' });
  await expect(c.getByLabel('Día en que se hace')).toHaveCount(0);
  await expect(c.getByLabel('Tiempo previsto (min)')).toHaveCount(0);
  await c.getByLabel('¿Qué hay que hacer?').fill('Derrame grande junto a la F30');
  await c.getByLabel('Urgente').uncheck();
  await c.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('.fila', { hasText: 'Derrame grande junto a la F30' })).toBeVisible();
  expect(cuerpo(sim, 'corregir_trabajo')[0]).toMatchObject({ p_trabajo: 't2', p: { titulo: 'Derrame grande junto a la F30', lugar: 'F30', descripcion: 'Mucho aceite', urgente: false } });
  await page.locator('.fila', { hasText: 'Derrame grande' }).click();
  await page.getByRole('button', { name: 'Quitar' }).click();
  await expect(page.locator('.fila', { hasText: 'Derrame grande' })).toHaveCount(0);
  expect(cuerpo(sim, 'quitar_trabajo')[0]).toEqual({ p_trabajo: 't2' });
});

test('un trabajo hecho: corregir el tiempo y reabrir', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const sim = await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await page.locator('.fila', { hasText: 'Vaciar basuras' }).click();
  await page.getByRole('button', { name: 'Corregir el tiempo' }).click();
  const tv = page.getByRole('dialog', { name: 'Corregir el tiempo · Vaciar basuras' });
  await expect(tv).toContainText('Ahora pone 15 min.');
  await tv.getByRole('button', { name: '30 min', exact: true }).click();
  await tv.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpo(sim, 'corregir_tiempo')[0]).toEqual({ p_trabajo: 't3', p_minutos: 30 });
  await expect(page.locator('.fila', { hasText: 'Vaciar basuras' })).toContainText('30 min');
  await page.locator('.fila', { hasText: 'Vaciar basuras' }).click();
  await page.getByRole('button', { name: 'Reabrir' }).click();
  await expect.poll(() => cuerpo(sim, 'reabrir')[0]).toEqual({ p_trabajo: 't3' });
  await expect(page.locator('.fila', { hasText: 'Vaciar basuras' }).locator('.chapa', { hasText: 'Hecho' })).toHaveCount(0);
});

test('el jefe: abre para otro día y para varias personas, y edita todo', async ({ page }) => {
  const PERM = ['limpieza.modulo.ver', 'limpieza.trabajo.apuntar', 'limpieza.trabajo.ver', 'limpieza.trabajo.corregir', 'limpieza.trabajo.repartir', 'limpieza.trabajo.editar', 'nucleo.persona.ver'];
  const dia = DIA(); dia[0].permite = { corregir: true, dia: false, todo: true, quitar: true, reabrir: false, tiempo: false };
  const sim = await simular(page, { dentro: true, sesion: sesion(PERM), tablas: tablas(), rpc: rpc(dia) });
  await page.goto('./#/m/limpieza/hoy');
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  const v = page.getByRole('dialog', { name: 'Nuevo trabajo' });
  const manana = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE');
  await v.getByLabel('Día').fill(manana);
  await v.getByLabel('Para quién').selectOption({ label: 'Varias personas…' });
  await v.getByRole('checkbox', { name: 'Marta Prueba' }).check();
  await v.getByRole('checkbox', { name: 'Ana Prueba' }).check();
  await expect(v.getByLabel('Ya lo he hecho')).toHaveCount(0);
  await v.getByLabel('¿No está? Escríbelo').fill('Limpiar la báscula');
  await v.getByRole('button', { name: 'Crear' }).click();
  await expect.poll(() => cuerpo(sim, 'crear_trabajo')[0]).toMatchObject({ p_fecha: manana, p_titulo: 'Limpiar la báscula', p_para: [MARTA, ANA] });
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.getByLabel('Día').fill(hoy);
  await page.locator('.fila', { hasText: 'Barrer pasillo' }).first().click();
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const c = page.getByRole('dialog', { name: 'Editar · Barrer pasillo' });
  await expect(c.getByLabel('Día en que se hace')).toHaveCount(0);   // una fija no cambia de día
  await c.getByLabel('Tiempo previsto (min)').fill('25');
  await c.getByLabel('Zona').selectOption({ label: 'Muelle' });
  await c.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpo(sim, 'corregir_trabajo')[0]).toMatchObject({ p_trabajo: 't1', p: { minutos_est: 25, ubicacion_id: 'u1' } });
});

test('a 320 px no se sale nada: nuevo trabajo, corregir y tiempo', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await simular(page, { dentro: true, sesion: sesion(), tablas: tablas(), rpc: rpc() });
  await page.goto('./#/m/limpieza');
  await expect(page.locator('.fila').first()).toBeVisible();
  expect(await desbordes(page), 'mi día').toEqual([]);
  await page.getByRole('button', { name: '+ Trabajo' }).click();
  expect(await desbordes(page), 'nuevo').toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.locator('.fila', { hasText: 'Derrame junto a la F30' }).click();
  await page.getByRole('button', { name: 'Corregir', exact: true }).click();
  expect(await desbordes(page), 'corregir').toEqual([]);
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await page.locator('.fila', { hasText: 'Vaciar basuras' }).click();
  await page.getByRole('button', { name: 'Corregir el tiempo' }).click();
  expect(await desbordes(page), 'tiempo').toEqual([]);
});
