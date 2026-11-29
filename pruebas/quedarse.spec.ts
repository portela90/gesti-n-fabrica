// Limpieza · pedir quedarse y aviso de fin de jornada; checklists con «No aplica» y puntos de texto (como la app vieja). Todo inventado.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const UNIDAD = '14141414-0000-0000-0000-000000000001';
const LEO = '14141414-0000-0000-0000-0000000000f1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
// las 16:00 de un martes: la jornada acaba a las 16:20
const AHORA = new Date('2026-11-17T16:00:00');
const HOY = '2026-11-17';
const NADA = { corregir: false, dia: false, todo: false, quitar: false, reabrir: false, tiempo: false };
const sesion = (permisos = ['limpieza.modulo.ver', 'limpieza.trabajo.apuntar']) => ({
  usuario: { id: USUARIO.id, nombre: 'Leo Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-q', nombre: 'Unidad Q', modulos: ['limpieza'], permisos }],
});
const trabajo = (id: string, titulo: string, extra: Record<string, unknown> = {}) => ({
  id, empresa_id: UNIDAD, fecha: HOY, clase: 'suelto', titulo, descripcion: null, lugar: null, minutos_est: null, estado: 'pendiente', inicio: null,
  pausa_desde: null, pausado_min: 0, fin: null, minutos: null, nota: null, problema: null, fotos: [], atrasado: false, nombres: ['Leo Prueba'],
  maquina: null, zona: null, turno: null, mio: true, puedo: true, hecho_por_nombre: null, checklist: null, asignados: [LEO], todo_equipo: false, equipo_id: null,
  urgente: false, permite: NADA, ...extra,
});
const pet = (o: Record<string, unknown> = {}) => ({ id: 'q1', trabajo_id: 't1', titulo: 'Limpiar el foso', fecha: HOY, persona_id: LEO, minutos: 60, motivo: 'Sigue saliendo agua',
  foto: `${UNIDAD}/trabajos/t1/1-quedarse.jpg`, urgente: true, estado: 'pendiente', respuesta: null, respondido: null, creado: '2026-11-17T15:58:00Z', nombre: 'Leo Prueba',
  lugar: 'F30', respondido_por_nombre: null, ...o });
const PUNTOS = [{ texto: 'Robot', tipo: 'ok', plantilla: 'Inyectoras' }, { texto: 'Bidones', tipo: 'num', minimo: 2, plantilla: 'Inyectoras' }, { texto: 'Observaciones', tipo: 'texto', plantilla: 'Inyectoras' }];
const rpc = (o: { fin?: string | null; pets?: unknown[]; dia?: Record<string, unknown>[] } = {}) => {
  const dia = o.dia ?? [trabajo('t1', 'Limpiar el foso', { minutos_est: 45, urgente: true })];
  return {
    mi_dia: () => dia, puntos: () => PUNTOS, poner_foto: () => null, terminar: () => null, empezar: () => null,
    mi_jornada: () => (o.fin === null ? null : { fin: o.fin ?? '16:20' }), quedarse_lista: () => o.pets ?? [],
    pedir_quedarse: () => 'q1', responder_quedarse: () => null, repartir_lo_que_queda: () => 0, mi_equipo: () => null,
  };
};
const tablas = () => ({ usuarios: [{ id: USUARIO.id, nombre: 'Leo Prueba', persona_id: LEO }] });
const cuerpo = (sim: { ruta: string; cuerpo: unknown }[], fn: string) => sim.filter((l) => l.ruta.includes(`/rpc/${fn}`)).map((l) => l.cuerpo as Record<string, unknown>);
async function abrir(page: Page, o: Parameters<typeof rpc>[0] = {}, permisos?: string[], ruta = './#/m/limpieza') {
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion: sesion(permisos), tablas: tablas(), rpc: rpc(o) });
  await page.goto(ruta);
  return sim;
}

test('se acaba la jornada y el trabajo no da tiempo: avisa y pide permiso con foto', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page);
  const v = page.getByRole('dialog', { name: 'Se acaba tu jornada' });
  await expect(v).toContainText('Tu jornada termina a las 16:20: te quedan 20 min.');
  await expect(v).toContainText('Este trabajo es URGENTE.');
  await v.getByRole('button', { name: 'No me da tiempo: pedir permiso' }).click();
  const p = page.getByRole('dialog', { name: '¿Necesitas quedarte?' });
  await expect(p.getByRole('group', { name: 'Cuánto tiempo más' }).getByRole('button', { name: '+30 min' })).toHaveAttribute('aria-pressed', 'true');
  await p.getByRole('button', { name: '+1 h' }).click();
  await p.getByRole('button', { name: 'Pedir permiso' }).click();
  await expect(page.getByText('Escribe por qué hace falta hoy.')).toBeVisible();
  await p.getByLabel('¿Por qué hace falta hoy?').fill('Sigue saliendo agua');
  await p.getByRole('button', { name: 'Pedir permiso' }).click();
  await expect(page.getByText('Haz una foto de cómo está el trabajo.')).toBeVisible();
  await p.getByLabel('Foto de cómo está').setInputFiles({ name: 'foso.png', mimeType: 'image/png', buffer: PNG });
  await expect(p.getByRole('img', { name: 'Foto de cómo está' })).toBeVisible();
  await p.getByRole('button', { name: 'Pedir permiso' }).click();
  await expect(page.getByText('Enviado. Espera la respuesta antes de quedarte.')).toBeVisible();
  const c = cuerpo(sim, 'pedir_quedarse')[0];
  expect(c).toMatchObject({ p_trabajo: 't1', p_minutos: 60, p_motivo: 'Sigue saliendo agua' });
  expect(String(c.p_foto)).toMatch(new RegExp(`^${UNIDAD}/trabajos/t1/\\d+-quedarse\\.jpg$`));
  expect(sim.some((l) => l.ruta.includes(`/storage/v1/object/limpieza/${UNIDAD}/trabajos/t1/`))).toBe(true);
  expect(err).toEqual([]);
});

test('sin horario, no avisa', async ({ page }) => {
  await abrir(page, { fin: null });
  await expect(page.locator('.fila', { hasText: 'Limpiar el foso' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Se acaba tu jornada' })).toHaveCount(0);
  await page.reload();
});

test('«Me da tiempo» cierra y no vuelve a salir al recargar', async ({ page }) => {
  await abrir(page);
  await page.getByRole('dialog', { name: 'Se acaba tu jornada' }).getByRole('button', { name: 'Me da tiempo', exact: true }).click();
  await page.reload();
  await expect(page.locator('.fila', { hasText: 'Limpiar el foso' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Se acaba tu jornada' })).toHaveCount(0);
});

test('el trabajador ve la respuesta al abrir la app y en la fila', async ({ page }) => {
  await abrir(page, { pets: [pet({ estado: 'si', respuesta: 'Vale, pero no más', respondido: '2026-11-17T16:01:00Z', respondido_por_nombre: 'Jon Jefe' })] });
  const v = page.getByRole('dialog', { name: 'Puedes quedarte' });
  await expect(v).toContainText('Puedes quedarte +1 h.');
  await expect(v).toContainText('Jon: «Vale, pero no más»');
  await v.getByRole('button', { name: 'Entendido' }).click();
  await expect(page.locator('.fila', { hasText: 'Limpiar el foso' })).toContainText('Puede quedarse +1 h');
  await expect(page.getByRole('dialog', { name: 'Se acaba tu jornada' })).toHaveCount(0);   // ya pidió: no avisa
});

test('«Necesito quedarme» desde el trabajo', async ({ page }) => {
  await abrir(page, { fin: '22:00' });
  await page.locator('.fila', { hasText: 'Limpiar el foso' }).click();
  await page.getByRole('button', { name: 'Necesito quedarme' }).click();
  await expect(page.getByRole('dialog', { name: '¿Necesitas quedarte?' })).toBeVisible();
});

test('el jefe: «Piden quedarse» en Hoy del equipo y contesta que sí con un mensaje', async ({ page }) => {
  const JEFE = ['limpieza.modulo.ver', 'limpieza.trabajo.ver', 'limpieza.trabajo.repartir', 'limpieza.quedarse.responder', 'nucleo.persona.ver'];
  const sim = await abrir(page, { pets: [pet(), pet({ id: 'q0', estado: 'no', titulo: 'Barrer', respuesta: 'Mañana', respondido: '2026-11-17T15:00:00Z' })], dia: [] }, JEFE, './#/m/limpieza/hoy');
  const caja = page.getByRole('region', { name: 'Piden quedarse' });
  await expect(caja.getByRole('heading')).toHaveText('Piden quedarse (1)');
  await expect(caja).toContainText('Leo pide quedarse +1 h');
  await expect(caja).toContainText('Sigue saliendo agua');
  await expect(caja.locator('.chapa.urgente')).toHaveText('Urgente');
  await expect(page.getByText('Peticiones contestadas (1)')).toBeVisible();
  await caja.getByRole('button', { name: 'Sí', exact: true }).click();
  const v = page.getByRole('dialog', { name: 'Sí, puede quedarse' });
  await expect(v).toContainText('Se apunta solo como hora extra de hoy');
  await v.getByLabel('Mensaje para Leo (opcional)').fill('Vale');
  await v.getByRole('button', { name: 'Sí, que se quede' }).click();
  await expect.poll(() => cuerpo(sim, 'responder_quedarse')[0]).toEqual({ p_id: 'q1', p_si: true, p_nota: 'Vale' });
});

test('checklist al terminar: «No aplica» y punto de texto', async ({ page }) => {
  const sim = await abrir(page, { fin: '22:00', dia: [trabajo('t1', 'Limpieza F77', { estado: 'en_curso', inicio: '2026-11-17T15:30:00' })] });
  await page.locator('.fila', { hasText: 'Limpieza F77' }).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  const tv = page.getByRole('dialog', { name: 'Terminar: Limpieza F77' });
  await tv.getByRole('group', { name: 'Robot' }).getByRole('button', { name: 'No aplica' }).click();
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect(tv.getByRole('alert')).toHaveText('Pon el número de «Bidones» o «No aplica».');
  await tv.getByLabel('No aplica').check();
  await tv.getByLabel('Observaciones').fill('Todo limpio');
  await tv.getByRole('button', { name: 'Terminar' }).click();
  await expect.poll(() => cuerpo(sim, 'terminar')[0]?.p_checklist).toEqual([{ valor: 'na' }, { valor: 'na' }, { valor: 'Todo limpio' }]);
});

test('a 320 px no se sale nada: el aviso, pedir y Piden quedarse', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await expect(page.getByRole('dialog', { name: 'Se acaba tu jornada' })).toBeVisible();
  expect(await desbordes(page), 'aviso').toEqual([]);
  await page.getByRole('button', { name: 'No me da tiempo: pedir permiso' }).click();
  expect(await desbordes(page), 'pedir').toEqual([]);
});
