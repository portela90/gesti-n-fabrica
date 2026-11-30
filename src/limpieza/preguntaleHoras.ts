// «Pregúntale», parte 9 del cotejo: las preguntas de horas que la vieja entendía y la nueva no (horas por sustitución, bolsa de horas,
// horas de más o de menos frente a su horario, qué horario tiene y trabajo en festivo). Usa las mismas cuentas que el Resumen
// (sustDelDia) y que el Excel mensual de Personal (la bolsa semana a semana). No toca la base de datos.
import { fCorta, fDM, sustDelDia, sumaD, type DiaH, type Sust } from './informe';
import type { DiaHoras } from '../componentes/horasPersonas';

export interface Fila { frase: string; cols: string[] | null; filas: (string | number)[][] }
export interface DatosHoras { dias: DiaHoras[]; sust: Sust[]; bolsaInicio: string | null; d0: string; d1: string; t: string; hoy: string; pers: string[]; menos: boolean }

const n = (x: unknown) => Number(x ?? 0) || 0;
const h = (x: number) => `${(Math.round(x * 100) / 100).toLocaleString('es-ES')} h`;
const hs = (x: number) => (x > 0 ? '+' : '') + h(x);
const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DOW = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const lim = (d1: string, hoy: string) => (d1 < hoy ? d1 : sumaD(hoy, -1));

function porPersona(dias: DiaHoras[], pers: string[]) {
  const M = new Map<string, DiaHoras[]>();
  dias.filter((d) => !pers.length || pers.includes(d.nombre)).forEach((d) => M.set(d.persona_id, [...(M.get(d.persona_id) ?? []), d]));
  return [...M.values()].map((ds) => ds.sort((a, b) => a.fecha.localeCompare(b.fecha)));
}
const sinDatos = (X: DatosHoras): Fila => ({ frase: X.pers.length ? `No hay horas de ${X.pers.join(' y ')} ${X.t}.` : `No hay horas ${X.t}.`, cols: null, filas: [] });

/** Horas por sustitución: cuántas, cuántos días y a quién cubre (lo que pasa de su horario hasta las horas del que falta). */
export function sustituciones(X: DatosHoras): Fila {
  const L = lim(X.d1, X.hoy), todos = X.dias as DiaH[];
  const P = porPersona(X.dias, X.pers).map((ds) => {
    const det = ds.filter((d) => d.fecha >= X.d0 && d.fecha <= L).map((d) => ({ d, s: sustDelDia(d as DiaH, X.sust, todos) })).filter((x) => x.s.h > 0);
    return { nombre: ds[0].nombre, h: det.reduce((s, x) => s + x.s.h, 0), det, a: [...new Set(det.map((x) => x.s.aQuien ?? 'alguien'))] };
  }).filter((p) => p.h > 0 || X.pers.length);
  if (!P.length) return { frase: `Nadie ha hecho horas por sustitución ${X.t}.`, cols: null, filas: [] };
  if (P.length === 1 && X.pers.length) {
    const p = P[0];
    return { frase: p.h ? `${p.nombre} ${X.t}: ${h(p.h)} por sustitución en ${p.det.length} ${p.det.length === 1 ? 'día' : 'días'}, cubriendo a ${p.a.join(', ')}.`
      : `${p.nombre} no ha hecho horas por sustitución ${X.t}.`,
      cols: ['Día', 'Horas', 'Por sustitución', 'Cubre a'], filas: p.det.map((x) => [fCorta(x.d.fecha), h(n(x.d.horas)), h(x.s.h), x.s.aQuien ?? ''] as (string | number)[]) };
  }
  P.sort((a, b) => (X.menos ? a.h - b.h : b.h - a.h) || a.nombre.localeCompare(b.nombre, 'es'));
  const tot = P.reduce((s, p) => s + p.h, 0);
  return { frase: `Horas por sustitución ${X.t}: ${h(tot)} entre ${P.length} ${P.length === 1 ? 'persona' : 'personas'}; quien más, ${P[0].nombre} (${h(P[0].h)}).`,
    cols: ['Persona', 'Horas por sustitución', 'Días', 'Cubre a'], filas: P.map((p) => [p.nombre, h(p.h), p.det.length, p.a.join(', ')]) };
}

/**
 * Bolsa de horas como el Excel mensual: cada semana (lunes a domingo) de jornada completa, lo trabajado menos la extra pagada frente a su
 * contrato (35 h si no tiene) proporcional a los días, quitando bajas, vacaciones y días del calendario que no se trabajan. Empieza a 0 el
 * lunes de «bolsa_inicio»; una semana cuenta en el periodo si su domingo cae dentro. Al empezar, variación y ahora.
 */
export function bolsa(X: DatosHoras): Fila {
  if (!X.bolsaInicio) return { frase: 'La bolsa de horas no está puesta: falta decir desde qué lunes cuenta (en Personal → Horas).', cols: null, filas: [] };
  const L = lim(X.d1, X.hoy);
  const R = porPersona(X.dias, X.pers).filter((ds) => ds[0].jornada === 'completa').map((ds) => {
    const c = ds[0].horas_semana ?? 35;
    let b = 0, ini: number | null = null, varr = 0;
    const sem: { lunes: string; trab: number; cap: number; dl: number; b: number }[] = [];
    let wk: { ini: string; W: number; n: number; paid: number; exc: number } | null = null;
    for (const d of ds.filter((x) => x.fecha <= L)) {
      if (!wk) wk = { ini: d.fecha, W: 0, n: 0, paid: 0, exc: 0 };
      const hh = n(d.horas), em = Math.min(hh, n(d.extra_mano));
      wk.n++; wk.W += hh; wk.paid += em;
      if (['baja', 'vacaciones', 'permiso', 'formacion'].includes(d.falta ?? '') || (['festivo', 'cierre', 'descanso'].includes(d.tipo_dia ?? '') && hh === 0)) wk.exc += n(d.horario);
      if (d.dow === 0) {
        const cap = (c * wk.n) / 7 - wk.exc, dl = wk.ini < X.bolsaInicio! ? 0 : wk.W - wk.paid - cap;
        if (d.fecha >= X.d0 && d.fecha <= X.d1) { if (ini === null) ini = b; varr += dl; b += dl; sem.push({ lunes: wk.ini, trab: wk.W - wk.paid, cap, dl, b }); }
        else b += dl;
        wk = null;
      }
    }
    return { nombre: ds[0].nombre, ini: ini ?? b, varr, fin: b, sem };
  });
  if (!R.length) return X.pers.length ? { frase: `${X.pers.join(' y ')} no ${X.pers.length === 1 ? 'tiene' : 'tienen'} bolsa de horas (solo la jornada completa).`, cols: null, filas: [] } : sinDatos(X);
  if (R.length === 1 && X.pers.length) {
    const r = R[0];
    return { frase: `Bolsa de ${r.nombre} ${X.t}: empezó con ${hs(r.ini)}, ${r.varr >= 0 ? 'ha sumado' : 'ha restado'} ${h(Math.abs(r.varr))} y ahora tiene ${hs(r.fin)}`
      + (r.sem.length ? ` (${r.sem.length} ${r.sem.length === 1 ? 'semana entera' : 'semanas enteras'}).` : '. No hay ninguna semana entera en el periodo.'),
      cols: ['Semana', 'Trabajadas', 'Le tocaban', 'Diferencia', 'Bolsa'], filas: r.sem.map((s) => [`del ${fDM(s.lunes)}`, h(s.trab), h(s.cap), hs(s.dl), hs(s.b)]) };
  }
  R.sort((a, b) => (X.menos ? a.fin - b.fin : b.fin - a.fin) || a.nombre.localeCompare(b.nombre, 'es'));
  return { frase: `Bolsa de horas ${X.t} (solo jornada completa, por semanas enteras): quien ${X.menos ? 'menos' : 'más'} tiene ahora, ${R[0].nombre} (${hs(R[0].fin)}).`,
    cols: ['Persona', 'Al empezar', 'Variación', 'Ahora'], filas: R.map((r) => [r.nombre, hs(r.ini), hs(r.varr), hs(r.fin)]) };
}

/** Horas de más o de menos frente a lo que le tocaba ese día (su horario con el calendario y las faltas), día a día. */
export function frenteHorario(X: DatosHoras): Fila {
  const L = lim(X.d1, X.hoy);
  const R = porPersona(X.dias, X.pers).map((ds) => {
    const det = ds.filter((d) => d.fecha >= X.d0 && d.fecha <= L).map((d) => ({ d, x: n(d.horas) - n(d.prevista) })).filter((y) => Math.abs(y.x) >= 0.01);
    return { nombre: ds[0].nombre, mas: det.filter((y) => y.x > 0).reduce((s, y) => s + y.x, 0), menos: det.filter((y) => y.x < 0).reduce((s, y) => s - y.x, 0), det };
  });
  if (!R.length) return sinDatos(X);
  if (R.length === 1 && X.pers.length) {
    const r = R[0];
    return { frase: `${r.nombre} ${X.t}, frente a su horario: ${h(r.mas)} de más y ${h(r.menos)} de menos (${hs(r.mas - r.menos)} en total)` + (r.det.length ? `, en ${r.det.length} ${r.det.length === 1 ? 'día' : 'días'}.` : '. Todos los días justo su horario.'),
      cols: ['Día', 'Le tocaban', 'Ha hecho', 'Diferencia', 'Nota'], filas: r.det.map((y) => [fCorta(y.d.fecha), h(n(y.d.prevista)), h(n(y.d.horas)), hs(y.x), y.d.nota ?? (y.d.falta ? may(y.d.falta) : '')]) };
  }
  const neto = (r: typeof R[number]) => r.mas - r.menos;
  R.sort((a, b) => (X.menos ? neto(a) - neto(b) : neto(b) - neto(a)) || a.nombre.localeCompare(b.nombre, 'es'));
  return { frase: `Frente a su horario ${X.t}: quien ${X.menos ? 'menos' : 'más'} ha hecho, ${R[0].nombre} (${hs(neto(R[0]))}).`,
    cols: ['Persona', 'De más', 'De menos', 'En total'], filas: R.map((r) => [r.nombre, h(r.mas), h(r.menos), hs(neto(r))]) };
}

/** Qué horario tiene: la jornada, las horas a la semana y las horas de cada día de la semana (las más repetidas en el periodo). */
export function horario(X: DatosHoras): Fila {
  const R = porPersona(X.dias, X.pers).map((ds) => {
    const p = ds[ds.length - 1];
    const porDow = DOW.map((_, i) => { const C = new Map<number, number>(); ds.filter((d) => d.dow === i && !d.falta && d.tipo_dia !== 'festivo').forEach((d) => C.set(n(d.horario), (C.get(n(d.horario)) ?? 0) + 1));
      return [...C].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; });
    return { nombre: p.nombre, jornada: p.jornada === 'completa' ? 'completa' : p.jornada === 'parcial' ? 'parcial' : 'sin poner', semana: p.horas_semana, porDow };
  });
  if (!R.length) return sinDatos(X);
  const orden = [1, 2, 3, 4, 5, 6, 0];
  const txt = (r: typeof R[number]) => {
    const g: { h: number | null; d: number[] }[] = [];
    orden.forEach((i) => { const u = g[g.length - 1]; if (u && u.h === r.porDow[i]) u.d.push(i); else g.push({ h: r.porDow[i], d: [i] }); });
    return g.filter((x) => x.h).map((x) => `${x.d.length > 1 ? `${DOW[x.d[0]]} a ${DOW[x.d[x.d.length - 1]]}` : DOW[x.d[0]]} ${h(x.h!)}`).join(', ') || 'sin horas puestas';
  };
  if (R.length === 1) { const r = R[0];
    return { frase: `${r.nombre}: jornada ${r.jornada}${r.semana ? `, ${h(r.semana)} a la semana` : ''}; ${txt(r)}.`, cols: ['Día', 'Horas'],
      filas: orden.map((i) => [may(DOW[i]), r.porDow[i] ? h(r.porDow[i]!) : '—']) }; }
  return { frase: `El horario de cada uno (${R.length} personas).`, cols: ['Persona', 'Jornada', 'A la semana', 'Horario'],
    filas: R.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((r) => [r.nombre, may(r.jornada), r.semana ? h(r.semana) : '', txt(r)]) };
}

/** Quién ha trabajado en festivo y cuántas horas. */
export function festivos(X: DatosHoras): Fila {
  const L = lim(X.d1, X.hoy);
  const R = porPersona(X.dias, X.pers).map((ds) => { const det = ds.filter((d) => d.fecha >= X.d0 && d.fecha <= L && d.tipo_dia === 'festivo' && n(d.horas) > 0);
    return { nombre: ds[0].nombre, h: det.reduce((s, d) => s + n(d.horas), 0), det }; }).filter((r) => r.h > 0);
  if (!R.length) return { frase: `${X.pers.length ? X.pers.join(' y ') + ' no ha' : 'Nadie ha'} trabajado en festivo ${X.t}.`, cols: null, filas: [] };
  if (R.length === 1 && X.pers.length) { const r = R[0];
    return { frase: `${r.nombre} ${X.t}: ${r.det.length} ${r.det.length === 1 ? 'festivo' : 'festivos'} trabajados, ${h(r.h)}.`, cols: ['Día', 'Festivo', 'Horas', 'Nota'],
      filas: r.det.map((d) => [fCorta(d.fecha), d.nombre_dia ?? 'Festivo', h(n(d.horas)), d.nota ?? '']) }; }
  R.sort((a, b) => b.h - a.h || a.nombre.localeCompare(b.nombre, 'es'));
  return { frase: `En festivo ${X.t} han trabajado ${R.length} ${R.length === 1 ? 'persona' : 'personas'}, ${h(R.reduce((s, r) => s + r.h, 0))} en total; quien más, ${R[0].nombre} (${h(R[0].h)}).`,
    cols: ['Persona', 'Festivos', 'Horas'], filas: R.map((r) => [r.nombre, r.det.length, h(r.h)]) };
}

/** Reparto de días u horas: entre semana, sábados y domingos o festivos (como la vieja al preguntar días trabajados de todos). */
export function reparto(ds: DiaHoras[], horas: boolean) {
  const R = { entre: 0, sab: 0, dom: 0 };
  ds.filter((d) => n(d.horas) > 0).forEach((d) => { const v = horas ? n(d.horas) : 1; if (d.tipo_dia === 'festivo' || d.dow === 0) R.dom += v; else if (d.dow === 6) R.sab += v; else R.entre += v; });
  return R;
}
/** La extra pagada separada como en el Excel: entre semana, sábado, y festivo o domingo. */
export function extraPorDia(ds: DiaHoras[]) {
  const R = { entre: 0, sab: 0, dom: 0 };
  ds.forEach((d) => { const em = Math.min(n(d.horas), n(d.extra_mano)); if (!em) return; if (d.tipo_dia === 'festivo' || d.dow === 0) R.dom += em; else if (d.dow === 6) R.sab += em; else R.entre += em; });
  return R;
}
