// Limpieza, parte 9 del cotejo: «Pregúntale» entiende las preguntas de horas que la vieja entendía (sustituciones, bolsa de horas, horas de
// más o de menos frente a su horario, qué horario tiene, festivos, días de la semana) y «Enséñale» ya tiene las personas y los temas antes
// de preguntar nada. Personas inventadas.
import { test, expect } from '@playwright/test';
import { simular, vigilar, USUARIO } from './simulador';
import { Ayudas, contesta, entiende, type Contexto, type DatosPreg } from '../src/limpieza/preguntale';
import type { DiaHoras } from '../src/componentes/horasPersonas';

const HOY = '2026-11-20';
const ANA = '76767676-0000-0000-0000-0000000000f1', BEA = '76767676-0000-0000-0000-0000000000f2';
/**
 * Ana: 30 h a la semana, 6 h de lunes a viernes. Bea: 35 h, 7 h de lunes a viernes. El lunes 9/11 es festivo (Fiesta local): Ana va 5 h.
 * El jueves 12/11 Ana hace 8 h (1 h extra pagada «Pedido urgente») y el sábado 14/11 va 4 h. Bea está de baja del 16 al 18/11 y Ana la
 * cubre esos días haciendo 7 h (1 h más de su horario cada día).
 */
function dias(): DiaHoras[] {
  const out: DiaHoras[] = [];
  for (const [id, nombre, hd, sem] of [[ANA, 'Ana Prueba', 6, 30], [BEA, 'Bea Prueba', 7, 35]] as const)
    for (let d = new Date('2026-10-26T12:00:00'); d.toLocaleDateString('sv-SE') <= HOY; d.setDate(d.getDate() + 1)) {
      const f = d.toLocaleDateString('sv-SE'), dw = d.getDay(), horario = dw >= 1 && dw <= 5 ? hd : 0;
      const fest = f === '2026-11-09', baja = id === BEA && f >= '2026-11-16' && f <= '2026-11-18';
      const prevista = fest || baja ? 0 : horario;
      let horas = baja || fest ? 0 : horario, extra: number | null = null, nota: string | null = baja ? 'Gripe' : null;
      if (id === ANA && fest) horas = 5;
      if (id === ANA && f === '2026-11-12') { horas = 8; extra = 1; nota = 'Pedido urgente'; }
      if (id === ANA && f === '2026-11-14') horas = 4;
      if (id === ANA && f >= '2026-11-16' && f <= '2026-11-18') horas = 7;
      out.push({ persona_id: id, nombre, jornada: 'completa', horas_semana: sem, fecha: f, dow: dw, tipo_dia: fest ? 'festivo' : null, nombre_dia: fest ? 'Fiesta local' : null,
        horario, prevista, vacaciones: false, apuntado: horas !== horario, trabajadas: horas, fuera: 0, extra_mano: extra, falta: baja ? 'baja' : null, nota, horas });
    }
  return out;
}
const D: DatosPreg = { unidad: 'Unidad H', trabajos: [], problemas: [], tareas: [], horarios: [], detalles: [], temas: [], naves: [], maquinas: [] };
const ctx = (): Contexto => ({ D, dias: dias(), dic: [], aj: { limite: 85, hueco: 30 }, hoy: HOY, pantalla: { d0: '2026-11-01', d1: HOY, t: 'este mes' },
  sust: [{ ausente: BEA, sustituto: ANA, desde: '2026-11-16', hasta: '2026-11-18', nota: null }], bolsaInicio: '2026-11-02' });
const pregunta = (q: string) => { const C = ctx(), A = new Ayudas(C), E = entiende(q, C, A); return { E, r: contesta(E, C, A) }; };

test('horas por sustitución: cuántas, cuántos días y a quién cubre', () => {
  const a = pregunta('¿Cuántas horas por sustitución este mes?');
  expect(a.E).toMatchObject({ int: 'personas', medida: 'sust' });
  expect(a.r.frase).toBe('Horas por sustitución este mes: 3 h entre 1 persona; quien más, Ana Prueba (3 h).');
  expect(a.r.filas).toEqual([['Ana Prueba', '3 h', 3, 'Bea Prueba']]);
  const b = pregunta('¿A quién ha sustituido Ana este mes?');
  expect(b.r.frase).toBe('Ana Prueba este mes: 3 h por sustitución en 3 días, cubriendo a Bea Prueba.');
  expect(b.r.filas[0]).toEqual(['lun 16/11', '7 h', '1 h', 'Bea Prueba']);
});

test('bolsa de horas: al empezar, variación y ahora, por semanas enteras', () => {
  const a = pregunta('¿Cómo va la bolsa de horas este mes?');
  expect(a.E.medida).toBe('bolsa');
  // semana del 9/11: Ana 5 + 6 + 6 + 8 + 6 + 4 = 35, menos 1 h pagada = 34 frente a 30 → +4; Bea, el festivo no le resta → 0
  expect(a.r.filas).toEqual([['Ana Prueba', '0 h', '+4 h', '+4 h'], ['Bea Prueba', '0 h', '0 h', '0 h']]);
  const b = pregunta('bolsa de Bea este mes');
  expect(b.r.frase).toBe('Bolsa de Bea Prueba este mes: empezó con 0 h, ha sumado 0 h y ahora tiene 0 h (3 semanas enteras).');
});

test('horas de más o de menos frente a su horario, día a día', () => {
  const a = pregunta('¿Cuántas horas de más ha hecho Ana este mes?');
  expect(a.E.medida).toBe('difh');
  expect(a.r.frase).toBe('Ana Prueba este mes, frente a su horario: 14 h de más y 0 h de menos (+14 h en total), en 6 días.');
  expect(a.r.filas).toContainEqual(['jue 12/11', '6 h', '8 h', '+2 h', 'Pedido urgente']);
  const b = pregunta('¿Quién hace más horas frente a su horario este mes?');
  expect(b.r.filas[0]).toEqual(['Ana Prueba', '14 h', '0 h', '+14 h']);
});

test('qué horario tiene, festivos trabajados y filtrar por día de la semana', () => {
  expect(pregunta('¿Qué horario tiene Ana?').r.frase).toBe('Ana Prueba: jornada completa, 30 h a la semana; lunes a viernes 6 h.');
  const f = pregunta('¿Quién ha trabajado en festivo este mes?');
  expect(f.E.medida).toBe('festivo');
  expect(f.r.frase).toBe('En festivo este mes han trabajado 1 persona, 5 h en total; quien más, Ana Prueba (5 h).');
  const s = pregunta('¿Cuántos sábados ha trabajado cada uno este mes?');
  expect(s.E).toMatchObject({ medida: 'dias', dsem: [6] });
  expect(s.r.filas.find((x) => x[0] === 'Ana Prueba')!.slice(0, 2)).toEqual(['Ana Prueba', '1']);
  // días trabajados de todos, con el reparto como la vieja
  const d = pregunta('¿Cuántos días ha trabajado cada uno este mes?');
  expect(d.r.cols).toEqual(['Persona', 'Días trabajados', 'Entre semana', 'Sábados', 'Domingos y festivos']);
  expect(d.r.filas.find((x) => x[0] === 'Ana Prueba')).toEqual(['Ana Prueba', '15', '13', '1', '1']);
  // la extra separada como en el Excel
  expect(pregunta('¿Quién ha hecho más horas extra este mes?').r.filas[0]).toEqual(['Ana Prueba', '1 h', '1 h', '0 h', '0 h']);
});

// ---------- la pantalla ----------
const UNIDAD = '76767676-0000-0000-0000-000000000001';
const ADMIN = ['nucleo.persona.ver', 'limpieza.modulo.ver', 'limpieza.trabajo.ver', 'limpieza.plan.ver', 'limpieza.informe.ver', 'limpieza.informe.todo', 'personal.horas.editar'];
const sesion = { usuario: { id: USUARIO.id, nombre: 'Jefa Prueba', superadmin: false, empresa_actual: null },
  empresas: [{ id: UNIDAD, codigo: 'unidad-h', nombre: 'Unidad H', modulos: ['limpieza', 'personal'], permisos: ADMIN }] };
const rpc = {
  investigar: () => ({ alcance: 'todo', personas: [], ...D }),
  horas_dias: (b: Record<string, unknown>) => dias().filter((d) => d.fecha >= String(b.p_desde) && d.fecha <= String(b.p_hasta)),
};
const tablas = () => ({
  'limpieza.preguntas_dic': [] as Record<string, unknown>[], 'limpieza.preguntas': [] as Record<string, unknown>[],
  ajustes: [{ empresa_id: UNIDAD, modulo: 'personal', clave: 'bolsa_inicio', centro_id: null, valor: '2026-11-02' }],
  personas: [{ id: ANA, empresa_id: UNIDAD, nombre: 'Ana Prueba', baja: null }, { id: BEA, empresa_id: UNIDAD, nombre: 'Bea Prueba', baja: null }],
  temas: [{ id: 'tm1', empresa_id: UNIDAD, nombre: 'Aceite', palabras: ['aceite'], orden: 1, baja: null }],
  sustituciones: [{ empresa_id: UNIDAD, ausente: BEA, sustituto: ANA, desde: '2026-11-16', hasta: '2026-11-18', nota: null }],
});

test('pantalla: «Enséñale» tiene las personas y los temas sin haber preguntado nada', async ({ page }) => {
  const errores = vigilar(page);
  await simular(page, { dentro: true, sesion, tablas: tablas(), rpc });
  await page.goto('./#/m/limpieza/resumen/investigar');
  await page.getByRole('button', { name: 'Enséñale' }).click();
  await page.getByRole('button', { name: '＋ Enseñarle algo' }).click();
  const e = page.getByRole('dialog', { name: 'Enséñale' });
  await e.getByLabel('¿Qué le enseñas?').selectOption('persona');
  await expect(e.getByLabel('Es…').locator('option')).toHaveText(['Elige', 'Ana Prueba', 'Bea Prueba']);
  await e.getByLabel('¿Qué le enseñas?').selectOption('problema');
  await expect(e.getByLabel('Es un problema de…').locator('option')).toHaveText(['Elige', 'Aceite']);
  expect(errores).toEqual([]);
});

test('pantalla: pregunta de sustituciones con lo que hay en Limpieza', async ({ page }) => {
  await simular(page, { dentro: true, sesion, tablas: tablas(), rpc });
  await page.goto('./#/m/limpieza/resumen/investigar');
  await page.getByLabel('Tu pregunta').fill('¿Cuántas horas por sustitución del 1/11/2026 al 20/11/2026?');
  await page.getByRole('button', { name: 'Preguntar' }).click();
  await expect(page.locator('.res-entendido')).toContainText('Quiero saber: las horas por sustitución');
  await expect(page.locator('.res-frase')).toContainText('quien más, Ana Prueba (3 h)');
});
