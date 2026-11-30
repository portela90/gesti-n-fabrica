// Limpieza, parte 6 del cotejo: mandar el día y un trabajo por WhatsApp, y la actividad reciente. Personas y teléfonos inventados.
import { test, expect, type Page } from '@playwright/test';
import { simular, desbordes, vigilar, USUARIO } from './simulador';

const UNIDAD = '15151515-0000-0000-0000-000000000001';
const LEO = '15151515-0000-0000-0000-0000000000f1', MARTA = '15151515-0000-0000-0000-0000000000f2', PEPE = '15151515-0000-0000-0000-0000000000f3', EVA = '15151515-0000-0000-0000-0000000000f4';
const EQ = '15151515-0000-0000-0000-0000000000e1';
// el lunes 16/11/2026 a las 10:00
const AHORA = new Date('2026-11-16T10:00:00');
const HOY = '2026-11-16';
const dias = Array.from({ length: 7 }, (_, i) => `2026-11-${16 + i}`);
const JEFE = ['nucleo.persona.ver', 'limpieza.modulo.ver', 'limpieza.plan.ver', 'limpieza.trabajo.ver', 'limpieza.trabajo.apuntar', 'limpieza.trabajo.corregir', 'limpieza.trabajo.repartir'];
const sesion = { usuario: { id: USUARIO.id, nombre: 'Jefa Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-s', nombre: 'Unidad S', modulos: ['limpieza'], permisos: JEFE }] };
const trabajo = (id: string, titulo: string, extra: Record<string, unknown> = {}) => ({
  id, empresa_id: UNIDAD, fecha: HOY, clase: 'fija', titulo, descripcion: null, lugar: null, minutos_est: 20, estado: 'pendiente', inicio: null,
  pausa_desde: null, pausado_min: 0, fin: null, minutos: null, nota: null, problema: null, fotos: [], atrasado: false, nombres: [],
  maquina: null, zona: null, turno: null, mio: false, puedo: true, hecho_por_nombre: null, checklist: null, asignados: [], todo_equipo: false, equipo_id: EQ,
  urgente: false, abierto_por: null, ...extra,
});
const DIA = () => [
  trabajo('t1', 'Basuras', { asignados: [LEO], nombres: ['Leo Prueba'] }),
  trabajo('t2', 'Derrame F30', { clase: 'suelto', urgente: true, asignados: [LEO], nombres: ['Leo Prueba'], abierto_por: 'Leo Prueba' }),
  trabajo('t3', 'Limpiar báscula', { clase: 'suelto', asignados: [MARTA], nombres: ['Marta Prueba'], abierto_por: 'Jefa Prueba' }),
  trabajo('t4', 'Fregar', { clase: 'habitual', asignados: [MARTA], nombres: ['Marta Prueba'], estado: 'hecho', minutos: 30 }),
  trabajo('t5', 'Pasillo', { estado: 'en_curso', asignados: [], nombres: [] }),
];
const persona = (id: string, nombre: string, o: Record<string, unknown> = {}) => ({ persona_id: id, nombre, horario_min: 420, ausencia: null, trabajo_min: 0, horario: '08:00–13:00, 14:00–16:00',
  sin_horario: false, cubre: null, cubierto_por: null, extra_h: null, extra_nota: null, ...o });
const SEMANA = () => dias.map((f, i) => ({
  fecha: f,
  trabajos: i === 0 ? [
    { id: 't1', titulo: 'Basuras', minutos_est: 240, estado: 'pendiente', previsto: false, todo_equipo: false, equipo: null, equipo_id: EQ, aviso: null, nombres: ['Leo Prueba'], asignados: [LEO], urgente: false },
    { id: 't2', titulo: 'Derrame F30', minutos_est: null, estado: 'pendiente', previsto: false, todo_equipo: false, equipo: null, aviso: null, nombres: ['Leo Prueba'], asignados: [LEO], urgente: true },
    { id: 't5', titulo: 'Pasillo', minutos_est: 20, estado: 'pendiente', previsto: false, todo_equipo: false, equipo: null, aviso: null, nombres: [], asignados: [], urgente: false },
  ] : [],
  personas: i === 0 ? [
    persona(LEO, 'Leo Prueba', { trabajo_min: 480, extra_h: 1, extra_nota: 'Quedarse: Derrame' }),
    persona(MARTA, 'Marta Prueba', { ausencia: 'baja', cubierto_por: 'Pepe Prueba' }),
    persona(PEPE, 'Pepe Prueba', { trabajo_min: 300, cubre: 'Marta Prueba' }),
    persona(EVA, 'Eva Prueba', { horario_min: 0, horario: null, sin_horario: true }),
  ] : [persona(LEO, 'Leo Prueba', { trabajo_min: i === 1 ? 120 : 0, horario_min: i >= 5 ? 0 : 420 })],
}));
const rpc = (d = DIA()) => ({
  mi_dia: () => d, puntos: () => [], semana: () => SEMANA(), mi_equipo: () => null, repartir_lo_que_queda: () => 0, quedarse_lista: () => [], mi_jornada: () => null,
  repartir: () => null, habituales_para_mi: () => [], crear_trabajo: () => 't9',
});
const tablas = () => ({
  usuarios: [{ id: USUARIO.id, nombre: 'Jefa Prueba', persona_id: null }],
  personas: [LEO, MARTA, PEPE, EVA].map((id, i) => ({ id, empresa_id: UNIDAD, nombre: ['Leo Prueba', 'Marta Prueba', 'Pepe Prueba', 'Eva Prueba'][i], baja: null, equipo_id: EQ, telefono: i === 0 ? '612 34 56 78' : null })),
  equipos: [{ id: EQ, empresa_id: UNIDAD, nombre: 'Semana', baja: null }],
});
const cuerpo = (sim: { ruta: string; cuerpo: unknown }[], fn: string) => sim.filter((l) => l.ruta.includes(`/rpc/${fn}`)).map((l) => l.cuerpo as Record<string, unknown>);

const min = (n: number) => new Date(AHORA.getTime() - n * 60000).toISOString();
const ACT = [
  { en: min(10), que: 'Terminado (20 min)', titulo: 'Barrer', quien: 'Leo Prueba', trabajo: 't1' },
  { en: min(30), que: 'Foto añadida', titulo: 'Derrame F30', quien: 'Leo Prueba', trabajo: 't2' },
  { en: min(32), que: 'Foto añadida', titulo: 'Derrame F30', quien: 'Leo Prueba', trabajo: 't2' },
  { en: min(35), que: 'Foto añadida', titulo: 'Derrame F30', quien: 'Leo Prueba', trabajo: 't2' },
  { en: min(60 * 26), que: 'Incidencia urgente', titulo: 'Gotea la máquina', lugar: 'F30', quien: 'Marta Prueba', incidencia: 'i1', urgente: true },
  { en: min(60 * 30), que: 'Cambiado a quién le toca: Pepe Prueba', titulo: 'Fregar', quien: null, trabajo: 't4' },
  ...Array.from({ length: 12 }, (_, i) => ({ en: min(60 * 48 + i), que: 'Empezado', titulo: `Tarea ${i}`, quien: 'Eva Prueba', trabajo: `x${i}` })),
];
async function abrir(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.install({ time: AHORA });
  const d = [...DIA(), trabajo('t6', 'Recoger patio', { todo_equipo: true, equipo_id: EQ, lugar: 'Patio' })];
  const sim = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc: { ...rpc(d), actividad: () => ACT, ...extra } });
  await page.goto('./#/m/limpieza/hoy');
  return sim;
}
const textoDe = (href: string | null) => decodeURIComponent((href ?? '').split('?text=')[1] ?? '');

test('WhatsApp del día: un mensaje por persona (también lo de todo el equipo) y la lista entera a un grupo', async ({ page }) => {
  const err = vigilar(page);
  await abrir(page);
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  const v = page.getByRole('dialog', { name: 'Enviar por WhatsApp' });
  await expect(v.locator('.fila-wa')).toHaveCount(4);
  const leo = v.getByRole('link', { name: 'WhatsApp a Leo Prueba' });
  await expect(leo).toHaveAttribute('href', /^https:\/\/wa\.me\/34612345678\?text=/);
  expect(textoDe(await leo.getAttribute('href'))).toMatch(/^Hola Leo, tus trabajos de hoy, lunes, 16 de noviembre:\n• Basuras\n• Derrame F30 URGENTE\n• Recoger patio \(Patio\)\n\nMárcalos en la app: http.*#\/m\/limpieza$/);
  await expect(v.locator('.fila-wa', { hasText: 'Marta Prueba' })).toContainText('2 trabajos · sin teléfono: elegirás el chat');
  await expect(v.getByRole('link', { name: 'WhatsApp a Marta Prueba' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
  const g = v.getByRole('link', { name: 'Enviar la lista entera a un grupo' });
  expect(textoDe(await g.getAttribute('href'))).toContain('*Pepe Prueba*\n• Recoger patio (Patio)');
  await expect(v).toContainText('Pon los teléfonos en la ficha de cada trabajador');
  expect(err).toEqual([]);
});

test('WhatsApp de un trabajo suelto, a la persona que lo tiene', async ({ page }) => {
  await abrir(page);
  await page.locator('.fila', { hasText: 'Limpiar báscula' }).first().click();
  await page.getByRole('dialog', { name: 'Limpiar báscula' }).getByRole('button', { name: 'WhatsApp' }).click();
  const v = page.getByRole('dialog', { name: 'Enviar por WhatsApp' });
  const l = v.getByRole('link', { name: 'WhatsApp a Marta Prueba' });
  expect(textoDe(await l.getAttribute('href'))).toMatch(/^Hola Marta, tienes este trabajo hoy:\n• Limpiar báscula\n\nMárcalo en la app/);
});

test('actividad reciente: lo último, quién y hace cuánto; las fotos seguidas van juntas', async ({ page }) => {
  await abrir(page);
  const a = page.getByRole('region', { name: 'Actividad reciente' });
  await expect(a.locator('.act-it')).toHaveCount(12);
  await expect(a.locator('.act-it').nth(0)).toContainText('Terminado (20 min): «Barrer»Leo Prueba · hace 10 min');
  await expect(a.locator('.act-it').nth(1)).toContainText('3 fotos en «Derrame F30»');
  await expect(a.locator('.act-it').nth(2)).toContainText('Incidencia urgente en F30: Gotea la máquinaMarta Prueba · ayer');
  await expect(a.locator('.act-it').nth(3)).toContainText('La app · ');
  await a.getByRole('button', { name: 'Ver más (4)' }).click();
  await expect(a.locator('.act-it')).toHaveCount(16);
});

test('sin permiso para la actividad no sale la tarjeta', async ({ page }) => {
  await abrir(page, { actividad: () => { throw new Error('NO_PERMISO'); } });
  await expect(page.locator('.fila').first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Actividad reciente' })).toHaveCount(0);
});

test('a 320 px no se aplasta nada (WhatsApp y actividad)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page);
  await expect(page.getByRole('region', { name: 'Actividad reciente' })).toBeVisible();
  expect(await desbordes(page), 'hoy').toEqual([]);
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click();
  expect(await desbordes(page), 'whatsapp').toEqual([]);
});
