// Limpieza · «Hoy del equipo» y «Semana» como en la app vieja: cifras, filtros (también en el móvil), «Quién trabaja»,
// tabla personas × días con colores y cifras, y tocar una casilla (pasar a otro, darle trabajo, ver el día). Personas inventadas.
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
  personas: [LEO, MARTA, PEPE, EVA].map((id, i) => ({ id, empresa_id: UNIDAD, nombre: ['Leo Prueba', 'Marta Prueba', 'Pepe Prueba', 'Eva Prueba'][i], baja: null, equipo_id: EQ })),
  equipos: [{ id: EQ, empresa_id: UNIDAD, nombre: 'Semana', baja: null }],
});
const cuerpo = (sim: { ruta: string; cuerpo: unknown }[], fn: string) => sim.filter((l) => l.ruta.includes(`/rpc/${fn}`)).map((l) => l.cuerpo as Record<string, unknown>);
async function abrir(page: Page, ruta: string) {
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: tablas(), rpc: rpc() });
  await page.goto(ruta);
  return sim;
}

test('hoy del equipo: cifras y filtros por persona, estado y tipo (también en el móvil)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const err = vigilar(page);
  await abrir(page, './#/m/limpieza/hoy');
  await expect(page.locator('.cifras-ficha')).toHaveText('Total5Por hacer3En curso1Hechas1');
  await page.getByLabel('Persona').selectOption({ label: 'Marta Prueba' });
  await expect(page.getByText('Mostrando 2 de 5')).toBeVisible();
  await page.getByLabel('Estado').selectOption({ label: 'Hechas' });
  await expect(page.locator('.fila')).toHaveCount(1);
  await expect(page.locator('.fila')).toContainText('Fregar');
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await page.getByLabel('Tipo').selectOption({ label: 'Urgentes' });
  await expect(page.locator('.fila')).toHaveText([/Derrame F30/]);
  await page.getByLabel('Tipo').selectOption({ label: 'Abiertas por trabajadores' });
  await expect(page.locator('.fila')).toHaveText([/Derrame F30/]);
  await page.getByLabel('Tipo').selectOption({ label: 'Puestas por el jefe' });
  await expect(page.locator('.fila')).toHaveText([/Limpiar báscula/]);
  await page.getByLabel('Persona').selectOption({ label: 'Leo Prueba' });
  await expect(page.getByText('Ningún trabajo con esos filtros.')).toBeVisible();
  expect(err).toEqual([]);
});

test('hoy del equipo: quién trabaja, quién falta y le cubre, quién libra y sin horario', async ({ page }) => {
  await abrir(page, './#/m/limpieza/hoy');
  await page.getByText('Quién trabaja (2)').click();
  const q = page.locator('.quien-trabaja');
  await expect(q).toContainText('Leo Prueba · 08:00–13:00, 14:00–16:00 · 8 h de trabajo / 7 h de jornada · +1 h extra (Quedarse: Derrame)');
  await expect(q.locator('.error')).toHaveText('8 h de trabajo / 7 h de jornada');
  await expect(q).toContainText('Marta Prueba · 08:00–13:00, 14:00–16:00 · Baja · le cubre Pepe Prueba');
  await expect(q).toContainText('Pepe Prueba · 08:00–13:00, 14:00–16:00 · 5 h de trabajo / 7 h de jornada · cubre a Marta Prueba');
  await expect(q).toContainText('Sin horario puesto: Eva Prueba');
});

test('semana en el ordenador: tabla personas × días con colores y cifras', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await abrir(page, './#/m/limpieza/semana');
  const t = page.getByRole('table', { name: 'Personas por días' });
  await expect(t.getByRole('button', { name: /Leo Prueba, lunes.*: 8h\/7h/ })).toHaveClass(/pasa/);
  await expect(t.getByRole('button', { name: /Marta Prueba, lunes.*: Baja · le cubre Pepe Prueba/ })).toHaveClass(/falta/);
  await expect(t.getByRole('button', { name: /Leo Prueba, martes.*: 2h\/7h/ })).toHaveClass(/bien/);
  await expect(t.getByRole('button', { name: /Leo Prueba, sábado.*: Libra/ })).toHaveClass(/libra/);
  await expect(t.getByRole('row', { name: /Sin asignar/ })).toContainText('1 · 0,3h');
  await expect(page.locator('.cifras-ficha')).toContainText('Días pasados de horas1');
  await expect(page.getByText('Hay 1 trabajo sin tiempo previsto: cuentan 30 min cada uno.', { exact: false })).toBeVisible();
});

test('tocar una casilla: sus trabajos, pasar a otro y darle trabajo', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  const sim = await abrir(page, './#/m/limpieza/semana');
  await page.getByRole('button', { name: /Leo Prueba, lunes/ }).click();
  const v = page.getByRole('dialog', { name: /Leo Prueba · lunes/ });
  await expect(v).toContainText('Jornada: 08:00–13:00, 14:00–16:00 · trabajo asignado: 8 h de 7 h (se pasa 1 h)');
  await expect(v.locator('.fila')).toHaveCount(2);
  await v.locator('.fila', { hasText: 'Basuras' }).getByRole('button', { name: 'Pasar a otro' }).click();
  const r = page.getByRole('dialog', { name: '¿A quién le toca? · Basuras' });
  await r.getByLabel('Leo Prueba').uncheck();
  await r.getByLabel('Pepe Prueba').check();
  await r.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => cuerpo(sim, 'repartir')[0]).toMatchObject({ p_trabajo: 't1', p_personas: [PEPE] });
  await page.getByRole('button', { name: /Pepe Prueba, lunes/ }).click();
  await page.getByRole('button', { name: '＋ Darle trabajo' }).click();
  const n = page.getByRole('dialog', { name: 'Nuevo trabajo' });
  await expect(n.getByLabel('Para quién')).toHaveValue(PEPE);
  await expect(n.getByLabel('Día')).toHaveValue(HOY);
  await n.getByLabel('¿No está? Escríbelo').fill('Recoger cartones');
  await n.getByRole('button', { name: 'Crear' }).click();
  await expect.poll(() => cuerpo(sim, 'crear_trabajo')[0]).toMatchObject({ p_fecha: HOY, p_titulo: 'Recoger cartones', p_para: [PEPE] });
});

test('«Ver el día» abre Hoy del equipo de ese día con esa persona', async ({ page }) => {
  await abrir(page, './#/m/limpieza/semana');
  await page.locator('.dia-semana').first().getByRole('button', { name: /Marta Prueba: Baja/ }).click();   // en el móvil, la persona del día
  await page.getByRole('button', { name: 'Ver el día' }).click();
  await expect(page.locator('.cabecera b')).toHaveText('Hoy del equipo');
  await expect(page.getByLabel('Persona')).toHaveValue(MARTA);
  await expect(page.getByText('Mostrando 2 de 5')).toBeVisible();
});

test('a 320 px no se sale nada: hoy con filtros y quién trabaja, y la semana', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page, './#/m/limpieza/hoy');
  await page.getByText('Quién trabaja (2)').click();
  expect(await desbordes(page), 'hoy').toEqual([]);
  await page.goto('./#/m/limpieza/semana');
  await expect(page.locator('.dia-semana')).toHaveCount(7);
  expect(await desbordes(page), 'semana').toEqual([]);
  await page.locator('.dia-semana').first().getByRole('button', { name: /Leo Prueba/ }).click();
  expect(await desbordes(page), 'casilla').toEqual([]);
});
