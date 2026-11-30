// Limpieza, parte 7 del cotejo: la tarjeta «Aceites y taladrinas» del día y poner la nave a un consumo que no la tiene. Todo inventado.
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


const CONS = () => [
  { trabajo: 't1', titulo: 'Cambiar bidón', hora: `${HOY}T08:30:00Z`, articulo: 'Taladrina', unidad: 'kg', cantidad: 110, nave: 'Nave 1', maquina: 'F30', quien: 'Leo Prueba', fija: false, permite: { hecho: true } },
  { trabajo: 't2', titulo: 'Rellenar aceite', hora: `${HOY}T09:00:00Z`, articulo: 'Aceite hidráulico', unidad: 'l', cantidad: 20, nave: null, maquina: null, quien: 'Marta Prueba', fija: true, permite: { hecho: true } },
  { trabajo: 't3', titulo: 'Cambiar bidón', hora: `${HOY}T11:00:00Z`, articulo: 'Taladrina', unidad: 'kg', cantidad: 110, nave: 'Nave 1', maquina: 'F31', quien: 'Leo Prueba', fija: false, permite: { hecho: true } },
];
async function abrir(page: Page, cons = CONS()) {
  await page.clock.install({ time: AHORA });
  const sim = await simular(page, { dentro: true, sesion, tablas: { ...tablas(), centros: [{ id: 'n1', empresa_id: UNIDAD, nombre: 'Nave 1', baja: null }, { id: 'n2', empresa_id: UNIDAD, nombre: 'Nave 2', baja: null }] },
    rpc: { ...rpc(), actividad: () => [], consumos_dia: () => cons, corregir_hecho: () => null } });
  await page.goto('./#/m/limpieza/hoy');
  return sim;
}

test('aceites y taladrinas del día: por nave y producto, cada cambio, y poner la nave a lo que no la tiene', async ({ page }) => {
  const err = vigilar(page);
  const sim = await abrir(page);
  const a = page.getByRole('region', { name: 'Aceites y taladrinas' });
  await expect(a.locator('.col-hd')).toContainText('220 kg · 20 l · 1 sin nave');
  await expect(a.getByRole('table', { name: 'Por nave y producto' }).locator('tbody tr')).toHaveText(['Nave 1Taladrina220 kg2', 'Sin naveAceite hidráulico20 l1']);
  await expect(a.locator('.aceites-lineas li').nth(1)).toContainText('Rellenar aceite');
  await expect(a.locator('.aceites-lineas li').nth(1)).toContainText('20 l de Aceite hidráulico · sin nave · Marta Prueba');
  await a.getByRole('group', { name: '¿Qué nave? Rellenar aceite' }).getByRole('button', { name: 'Nave 2' }).click();
  await expect(page.getByText('Nave puesta')).toBeVisible();
  expect(sim.filter((l) => l.ruta.includes('/rpc/corregir_hecho')).map((l) => l.cuerpo)).toEqual([{ p_trabajo: 't2', p: { centro: 'n2' } }]);
  expect(err).toEqual([]);
});

test('sin consumos ese día no sale la tarjeta', async ({ page }) => {
  await abrir(page, []);
  await expect(page.locator('.fila').first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Aceites y taladrinas' })).toHaveCount(0);
});

test('a 320 px no se aplasta nada (aceites y taladrinas)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await abrir(page);
  await expect(page.getByRole('region', { name: 'Aceites y taladrinas' })).toBeVisible();
  expect(await desbordes(page)).toEqual([]);
});
