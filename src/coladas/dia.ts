// Coladas, el día a día: las cuentas de la vieja tal cual (02-huecos-sin-apuntar.js: calendario, máquinas, cargador, huecos, previsión;
// 03: reparto por FIFO; 03b: kilos de cada fardo; 03e: consumo del mes; 07: tamaño de un camión). Lo que en la vieja estaba escrito
// en el programa sale de la base de datos: las máquinas de cada nave (nucleo.activos), los relevos de cada día de la semana (ajuste
// «relevos_semana») y la aleación de cada máquina (en la vieja solo había «AlSi12 sí o no»; aquí, cualquiera de las aleaciones).
import {
  bloques, fmt, hoy, key, kgAp, lineas, mesDe, movsHasta, numES, saldos, sumarDias, type DatosColadas, type EvMaq, type Lote, type Mov, type Saldo,
} from './datos';

export const diaSig = (f: string) => sumarDias(f, 1);
export const diaAntes = (f: string) => sumarDias(f, -1);
const DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const diaSem = (f: string) => DSEM[new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)).getDay()];
export const finDeMes = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0); return `${m}-${String(d.getDate()).padStart(2, '0')}`; };
export const mesSig = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const TI = (D: DatosColadas, u?: string | null) => D.turnos.findIndex((t) => t.id === u);

/** El relevo de ahora, según el horario de cada relevo (en la vieja, mañana 6-14, tarde 14-22, noche 22-6). */
export function turnoAhora(D: DatosColadas, d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes(), mn = (t: string | null) => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);
  for (const t of D.turnos) {
    const a = mn(t.inicio), b = mn(t.fin); if (a == null || b == null) continue;
    if (a < b ? m >= a && m < b : m >= a || m < b) return t.id;
  }
  return D.turnos[0]?.id ?? '';
}
/** El relevo siguiente (el último pasa al primero del día siguiente). */
export function sigTurno(D: DatosColadas, f: string, t: string): [string, string] {
  const i = TI(D, t);
  return i < D.turnos.length - 1 ? [f, D.turnos[i + 1].id] : [diaSig(f), D.turnos[0].id];
}

// ---------- calendario ----------
/** Relevos que se trabajan un día: lo del calendario (fiestas, cambios) o lo de ese día de la semana. */
export const relevosDia = (D: DatosColadas, f: string) => {
  const c = D.calendario[f];
  return typeof c === 'number' ? c : D.relevosSemana[new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)).getDay()] ?? 0;
};
/** Días de trabajo equivalentes (un día completo = todos los relevos). */
export const laborables = (D: DatosColadas, desde: string, hasta: string) => {
  let n = 0; const T = D.turnos.length || 3;
  for (let f = desde; f <= hasta; f = diaSig(f)) n += relevosDia(D, f) / T;
  return Math.round(n * 100) / 100;
};

// ---------- máquinas ----------
export const CARG = (n: string) => `CARG|${n}`;
export const maqEventos = (D: DatosColadas) => D.maqEv.slice().sort((a, b) => (a.f || '').localeCompare(b.f || '') || TI(D, a.u) - TI(D, b.u) || a.i.localeCompare(b.i));
export const primerEvMaq = (D: DatosColadas) => { const e = maqEventos(D).filter((x) => !x.m.startsWith('CARG|')); return e.length ? e[0].f : null; };
export interface EstMaq { nave: string; on: boolean; cu: boolean; al: string | null }
/** Estado de cada máquina un día y relevo (sin relevo: al final del día). Un cambio vale desde su relevo hasta el siguiente cambio.
 *  Sin ningún cambio: en marcha, con la primera aleación y sin granalla de cobre. */
export function estadoMaq(D: DatosColadas, f: string, u?: string | null): Record<string, EstMaq> {
  const st: Record<string, EstMaq> = {}, al0 = D.aleaciones.find((a) => !a.baja)?.id ?? null;
  D.maquinas.forEach((m) => { st[m.id] = { nave: m.nave, on: true, cu: false, al: al0 }; });
  maqEventos(D).forEach((e) => {
    if (!st[e.m]) return;
    if (e.f < f || (e.f === f && (u == null || TI(D, e.u) <= TI(D, u)))) st[e.m] = { nave: st[e.m].nave, on: !!e.on, cu: !!e.cu, al: e.al ?? al0 };
  });
  return st;
}
/** Cuántas en marcha en una nave, cuántas con cada aleación y cuántas con granalla. */
export function cuentaMaq(D: DatosColadas, st: Record<string, EstMaq>, n: string) {
  const c = { on: 0, c: 0, al: {} as Record<string, number> };
  D.maquinas.filter((m) => m.nave === n).forEach((m) => { const x = st[m.id]; if (!x || !x.on) return; c.on++; if (x.al) c.al[x.al] = (c.al[x.al] || 0) + 1; if (x.cu) c.c++; });
  return c;
}
const antesOIgual = (D: DatosColadas, e: EvMaq, f: string, u?: string | null) => e.f < f || (e.f === f && (u == null || TI(D, e.u) <= TI(D, u)));
const evCarg = (D: DatosColadas, n: string) => maqEventos(D).filter((e) => e.m === CARG(n));
export function cargadorRoto(D: DatosColadas, f: string, u: string | null, n: string) { let r = false; evCarg(D, n).forEach((e) => { if (antesOIgual(D, e, f, u)) r = !e.on; }); return r; }
/** Relevos trabajados desde (f1,u1) incluido hasta (f2,u2) sin incluir. */
export function relevosEntre(D: DatosColadas, f1: string, u1: string | null, f2: string, u2: string | null) {
  let n = 0;
  for (let f = f1; f <= f2; f = diaSig(f)) {
    const nr = relevosDia(D, f) || 0;
    D.turnos.forEach((_, ti) => { if (ti >= nr) return; if (f === f1 && ti < TI(D, u1)) return; if (f === f2 && ti >= TI(D, u2)) return; n++; });
  }
  return n;
}
/** Fase del cargador en un relevo: ok, roto, o recupera (tras arreglarlo, tantos relevos como estuvo roto, entre 2 y 6). */
export function faseCargador(D: DatosColadas, f: string, u: string | null, n: string): 'ok' | 'roto' | 'recupera' {
  const ev = evCarg(D, n).filter((e) => antesOIgual(D, e, f, u)); if (!ev.length) return 'ok';
  const ult = ev[ev.length - 1]; if (!ult.on) return 'roto';
  const roto = [...ev].reverse().find((e) => !e.on && (e.f < ult.f || (e.f === ult.f && TI(D, e.u) < TI(D, ult.u)))); if (!roto) return 'ok';
  const dur = relevosEntre(D, roto.f, roto.u, ult.f, ult.u), ven = Math.max(2, Math.min(6, dur));
  return relevosEntre(D, ult.f, ult.u, f, u) < ven ? 'recupera' : 'ok';
}
export const desdeCargador = (D: DatosColadas, n: string) => { const ev = evCarg(D, n); const u = ev[ev.length - 1]; return u && !u.on ? u : null; };

// ---------- falta por apuntar ----------
export interface Hueco { f: string; t: string; n: string; g: boolean }
const naveDe = (D: DatosColadas, r: Mov) => { const l = D.lotes.find((x) => x.id === r.o); return l ? l.nave : r.nv; };
export const esParo = (D: DatosColadas, f: string, n: string, t: string, g: boolean) => D.paros.some((p) => p.f === f && p.nave === n && p.u === t && p.g === g);
/** Días de trabajo (y cualquier día con algo apuntado) de las dos últimas semanas, hasta ayer: cada nave debe tener consumo en cada relevo
 *  (si tiene alguna máquina en marcha), y la granalla en las naves que la usan. Un relevo marcado «No hubo consumo» deja de avisar. */
export function huecos(D: DatosColadas, d0?: string, d1?: string): { f: string; falta: Hueco[] }[] {
  const ms = D.movs.filter((r) => !r.h && r.f), cons = ms.filter((r) => r.t === 'C' && r.u), gran = ms.filter((r) => r.t === 'G' && !r.aj && (r.kg ?? 0) < 0 && r.u);
  if (!cons.length) return [];
  const ini = cons.map((r) => r.f).sort()[0], lim = d0 || sumarDias(hoy(), -14), desde = ini > lim ? ini : lim, ayer = d1 && d1 < diaAntes(hoy()) ? d1 : diaAntes(hoy());
  const conDatos = new Set(ms.map((r) => r.f));
  const gIni = gran.length ? gran.map((r) => r.f).sort()[0] : null, gNaves = D.naves.filter((n) => gran.some((r) => r.nv === n.id)).map((n) => n.id);
  const f0 = primerEvMaq(D), T = D.turnos.length;
  const out: { f: string; falta: Hueco[] }[] = [];
  for (let f = desde; f <= ayer; f = diaSig(f)) {
    const w = new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)).getDay();
    let nr = relevosDia(D, f); if (!nr) { if (!conDatos.has(f)) continue; nr = D.relevosSemana[w] || T; }
    const falta: Hueco[] = [];
    D.turnos.forEach((t, ti) => {
      if (ti >= nr) return;
      const st = f0 && f >= f0 ? estadoMaq(D, f, t.id) : null;
      D.naves.forEach((n) => {
        if (esParo(D, f, n.id, t.id, false)) return; if (st && !cuentaMaq(D, st, n.id).on) return;
        if (!cons.some((r) => r.f === f && r.u === t.id && naveDe(D, r) === n.id)) falta.push({ f, t: t.id, n: n.id, g: false });
      });
      (st ? D.naves.filter((n) => cuentaMaq(D, st, n.id).c > 0).map((n) => n.id) : gIni && f >= gIni ? gNaves : []).forEach((n) => {
        if (esParo(D, f, n, t.id, true) || esParo(D, f, n, t.id, false)) return;
        if (!gran.some((r) => r.f === f && r.u === t.id && r.nv === n)) falta.push({ f, t: t.id, n, g: true });
      });
    });
    if (falta.length) out.push({ f, falta });
  }
  return out;
}

// ---------- reparto por FIFO ----------
/** Reparte un total de fardos por las coladas en orden (la más antigua primero); lo que sobre, en la última. */
export function fifoReparto(lista: Lote[], tot: number, S: Record<string, Saldo>) {
  const rows: { lote: string; fa: string }[] = []; let rem = tot;
  for (const l of lista) { if (rem <= 0) break; const t = Math.min(rem, S[l.id].fa); if (t > 0) { rows.push({ lote: l.id, fa: String(t) }); rem -= t; } }
  if (rem > 0) { if (rows.length) rows[rows.length - 1].fa = String(numES(rows[rows.length - 1].fa) + rem); else rows.push({ lote: '', fa: String(tot) }); }
  return rows;
}

// ---------- consumo por kilos ----------
export const KIL_TOL = 0.06;
export const mediaCol = (b?: Saldo) => (b ? b.rx || b.ratio || 0 : 0);
/** Los números de una casilla de fardos: se separan con espacio, coma o punto («700,769,682» o «700.769.682»).
 *  Un número de miles con un solo separador («10.326», «10,326») es un total de kilos. */
export function numsFardos(t: string) {
  return String(t || '').trim().split(/[\s+/;]+/).filter(Boolean).flatMap((x) => {
    x = x.replace(/^[,.]+|[,.]+$/g, ''); if (!x) return [];
    if (/^\d{1,2}[.,]\d{3}$/.test(x)) return [Number(x.replace(/[.,]/, ''))];
    return x.split(/[.,]+/).filter(Boolean).map(Number);
  });
}
export function leerKilos(t: string, b?: Saldo): { k: number[]; kg: number; fa: number; total?: boolean; error?: string } {
  t = String(t || '').trim(); if (!t) return { k: [], kg: 0, fa: 0 };
  const m = mediaCol(b), nums = numsFardos(t);
  if (nums.some((n) => !(n > 0))) return { error: 'Hay algo que no es un número. Escribe los kilos de cada fardo separados por comas.', k: [], kg: 0, fa: 0 };
  if (nums.length === 1 && m > 0 && nums[0] > m * 1.5) return { total: true, k: [], kg: nums[0], fa: Math.max(1, Math.round(nums[0] / m)) };
  return { k: nums, kg: nums.reduce((a, x) => a + x, 0), fa: nums.length };
}
export const kgRaro = (v: number, b?: Saldo) => { const m = mediaCol(b); return m > 0 && Math.abs(v - m) / m > KIL_TOL; };
/** Coladas ya acabadas (0 fardos) con consumos pesados uno a uno a las que les sobran o faltan kilos. */
export function coladasConResto(D: DatosColadas) {
  const S = saldos(D);
  return D.lotes.filter((l) => { const b = S[l.id]; return b && b.fa === 0 && Math.abs(b.kg) >= 1 && D.movs.some((r) => r.t === 'C' && r.o === l.id && Array.isArray(r.extra?.pk)); })
    .map((l) => ({ l, kg: Math.round(S[l.id].kg) }));
}

// ---------- tamaño de un camión ----------
export const KG_CAM = 25000, FA_CAM = 37;
const nrm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
/** Tamaño real de un camión, aprendido de lo que llega (por aleación y, con 3 o más, por proveedor). Sin datos, 37 f / 25.000 kg. */
export function mediaCamion(D: DatosColadas, mat?: string | null, prov?: string | null) {
  const m: { mat: string; p: string; fa: number; kg: number }[] = [];
  D.movs.forEach((r) => { if (r.t === 'E' && !r.h && !r.extra?.ke && (r.fa ?? 0) > 0) { const l = D.lotes.find((x) => x.id === r.d); if (l) m.push({ mat: l.material, p: nrm(l.proveedor || ''), fa: r.fa!, kg: r.kg || 0 }); } });
  D.lotes.forEach((l) => { if (l.donde === 'externo' && l.fardosInv > 0 && !/^Parte de/.test(l.obs || '')) m.push({ mat: l.material, p: nrm(l.proveedor || ''), fa: l.fardosInv, kg: l.kgInv || 0 }); });
  const med = (a: typeof m) => (a.length ? { fa: a.reduce((s, x) => s + x.fa, 0) / a.length, kg: a.reduce((s, x) => s + x.kg, 0) / a.length, n: a.length } : null);
  const pp = prov ? med(m.filter((x) => x.mat === mat && x.p === nrm(prov))) : null; if (pp && pp.n >= 3) return pp;
  const pm = mat ? med(m.filter((x) => x.mat === mat)) : null; if (pm && pm.n >= 3) return pm;
  return med(m) || { fa: FA_CAM, kg: KG_CAM, n: 0 };
}

// ---------- previsión ----------
interface Modelo { dia: number; fuente: 'recta' | 'datos' | 'media'; pend: number | null; n: number }
/** Aprende el gasto por relevo de cada línea con las máquinas en marcha (recta gasto = a + b·máquinas con 8+ relevos; media con 6+;
 *  si no, la media diaria real), y cuánto cambia con el cargador de bebederos roto o recuperándose. */
export function prevision(D: DatosColadas) {
  const f0 = primerEvMaq(D), h = hoy(), lim = sumarDias(h, -60), T = D.turnos.length;
  const ms = D.movs.filter((r) => !r.h && r.f && r.u);
  const lot: Record<string, Lote> = {}; D.lotes.forEach((l) => { lot[l.id] = l; });
  const rel = [...new Set(ms.filter((r) => r.t === 'C').map((r) => `${r.f}|${r.u}`))].filter((x) => { const f = x.slice(0, 10); return f < h && f >= lim && !!f0 && f >= f0; }).sort();
  const A: Record<string, [number, number][]> = {}, X: Record<string, [number, number, string][]> = {};
  const acc = (k: string, v: number, md: number, fase?: string) => { if (fase && fase !== 'ok') { (X[k] = X[k] || []).push([md, v, fase]); return; } (A[k] = A[k] || []).push([md, v]); };
  rel.forEach((x) => {
    const f = x.slice(0, 10), u = x.slice(11), st = estadoMaq(D, f, u);
    D.naves.forEach((n) => {
      const c = cuentaMaq(D, st, n.id);
      D.aleaciones.forEach((al) => {
        const cnt = c.al[al.id] || 0;
        const fa = ms.filter((r) => r.t === 'C' && r.f === f && r.u === u && lot[r.o!] && lot[r.o!].nave === n.id && lot[r.o!].material === al.id).reduce((a, r) => a + (r.fa || 0), 0);
        if (cnt > 0 || fa > 0) acc(key(n.id, al.id), fa, cnt, faseCargador(D, f, u, n.id));
      });
      const g = ms.filter((r) => r.t === 'G' && !r.aj && (r.kg ?? 0) < 0 && r.f === f && r.u === u && r.nv === n.id).reduce((a, r) => a - (r.kg ?? 0), 0);
      if (c.c > 0 || g > 0) acc(`G|${n.id}`, g, c.c);
    });
  });
  const dias = [...new Set(rel.map((x) => x.slice(0, 10)))];
  const { B } = bloques(D), stH = estadoMaq(D, h);
  const gDias: Record<string, { kg: number; d: Set<string> }> = {};
  ms.filter((r) => r.t === 'G' && !r.aj && (r.kg ?? 0) < 0).forEach((r) => { const k = r.nv || ''; gDias[k] = gDias[k] || { kg: 0, d: new Set() }; gDias[k].kg -= r.kg ?? 0; gDias[k].d.add(r.f); });
  const modelo = (sm: [number, number][] | undefined, cnt: number, medDia: number): Modelo => {
    if (!(cnt > 0)) return { dia: 0, fuente: sm && sm.length >= 6 ? 'datos' : 'media', pend: null, n: sm ? sm.length : 0 };
    if (sm && sm.length >= 8 && new Set(sm.map((x) => x[0])).size >= 3) {
      const nn = sm.length, mx = sm.reduce((a, x) => a + x[0], 0) / nn, my = sm.reduce((a, x) => a + x[1], 0) / nn;
      const vx = sm.reduce((a, x) => a + (x[0] - mx) ** 2, 0), cv = sm.reduce((a, x) => a + (x[0] - mx) * (x[1] - my), 0), b = vx > 0 ? cv / vx : 0, a0 = my - b * mx;
      return { dia: Math.max(0, a0 + b * cnt) * T, fuente: 'recta', pend: b, n: nn };
    }
    if (sm && sm.length >= 6) { const my = sm.reduce((a, x) => a + x[1], 0) / sm.length; return { dia: my * T, fuente: 'datos', pend: null, n: sm.length }; }
    return { dia: medDia, fuente: 'media', pend: null, n: sm ? sm.length : 0 };
  };
  const out = { lineas: {} as Record<string, Modelo & { nave: string; mat: string; maq: number; fase: string; rRoto: number | null; rRecup: number | null; diaAhora: number }>,
    gran: {} as Record<string, Modelo & { maq: number }>, diasDatos: dias.length, relevos: rel.length, desde: f0 };
  const ahora = turnoAhora(D);
  D.naves.forEach((n) => {
    const c = cuentaMaq(D, stH, n.id);
    D.aleaciones.forEach((al) => {
      const cnt = c.al[al.id] || 0, k = key(n.id, al.id), m = modelo(A[k], cnt, B[k] ? B[k].medio : 0);
      const fr = (fase: string) => { const xs = (X[k] || []).filter((x) => x[2] === fase); if (xs.length < 2 || !(m.dia > 0)) return null;
        const pr = xs.reduce((a, x) => a + (m.pend != null ? Math.max(0, m.dia / T + m.pend * (x[0] - cnt)) : m.dia / T), 0);
        return pr > 0 ? xs.reduce((a, x) => a + x[1], 0) / pr : null; };
      const cg = D.cargador, fase = faseCargador(D, h, ahora, n.id), rR = fr('roto') || ((cg.roto ?? 0) > 0 ? 1 + cg.roto! / 100 : null), rC = fr('recupera') || ((cg.recup ?? 0) > 0 ? 1 - cg.recup! / 100 : null);
      const diaAhora = fase === 'roto' && rR ? m.dia * rR : fase === 'recupera' && rC ? m.dia * rC : m.dia;
      out.lineas[k] = { nave: n.id, mat: al.id, maq: cnt, fase, rRoto: rR, rRecup: rC, diaAhora, ...m };
    });
    const gd = gDias[n.id], m = modelo(A[`G|${n.id}`], c.c, gd && gd.d.size ? gd.kg / gd.d.size : 0);
    out.gran[n.id] = { maq: c.c, ...m };
  });
  return out;
}

// ---------- consumo del mes ----------
export const MESC3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** Este mes hasta hoy, el mes pasado hasta el mismo día, el mismo mes del año pasado y los últimos 6 meses. */
export function periodosCmp(h = hoy()) {
  const m = mesDe(h), dd = +h.slice(8, 10);
  const ant = (() => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const ah = (() => { const fin = finDeMes(ant); return `${ant}-${String(Math.min(dd, +fin.slice(8, 10))).padStart(2, '0')}`; })();
  const ym = `${+m.slice(0, 4) - 1}${m.slice(4)}`;
  const yh = (() => { const fin = finDeMes(ym); return `${ym}-${String(Math.min(dd, +fin.slice(8, 10))).padStart(2, '0')}`; })();
  const meses: string[] = []; for (let i = 5; i >= 0; i--) { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 - i, 1); meses.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  return { h, d1: `${m}-01`, a1: `${ant}-01`, ah, ym, y1: `${ym}-01`, yh, meses };
}
export function consumoCmp(D: DatosColadas, h = hoy()) {
  const PC = periodosCmp(h), S = saldos(D), M = D.movs.filter((r) => !r.h && r.t === 'C' && r.f);
  const L: Record<string, { nave: string; mat: string; a: number; b: number; y: number; serie: number[] }> = {};
  const tot = { a: 0, b: 0, y: 0, serie: PC.meses.map(() => 0) };
  const hayY = D.movs.some((r) => !r.h && r.f && r.f.slice(0, 7) === PC.ym);
  M.forEach((r) => {
    const l = D.lotes.find((x) => x.id === r.o); if (!l) return; const kg = Math.abs(kgAp(r, S) || 0), k = key(l.nave, l.material);
    const o = (L[k] = L[k] || { nave: l.nave, mat: l.material, a: 0, b: 0, y: 0, serie: PC.meses.map(() => 0) });
    if (r.f >= PC.d1 && r.f <= PC.h) { o.a += kg; tot.a += kg; } if (r.f >= PC.a1 && r.f <= PC.ah) { o.b += kg; tot.b += kg; } if (r.f >= PC.y1 && r.f <= PC.yh) { o.y += kg; tot.y += kg; }
    const i = PC.meses.indexOf(r.f.slice(0, 7)); if (i >= 0) { o.serie[i] += kg; tot.serie[i] += kg; }
  });
  const orden = lineas(D).map(([n, m]) => key(n, m));
  return { PC, tot, hayY, lineas: Object.entries(L).filter(([, x]) => x.a || x.b || x.serie.some(Boolean)).sort(([a], [b]) => orden.indexOf(a) - orden.indexOf(b)).map(([, x]) => x) };
}
export const pctCmp = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
export function cmpTxt(a: number, b: number) { const p = pctCmp(a, b); return p == null ? (a ? 'el mes pasado a esta fecha no había' : 'igual') : `${p > 0 ? '▲ ' : p < 0 ? '▼ ' : '= '}${p ? `${Math.abs(p)} %` : 'igual'}`; }

/** Apuntes de consumo (o granalla) ya hechos en un relevo. */
export const yaEnRelevo = (D: DatosColadas, f: string, u: string) => D.movs.filter((r) => (r.t === 'C' || (r.t === 'G' && !r.aj && (r.kg ?? 0) < 0)) && r.f === f && r.u === u);
export const textoYa = (D: DatosColadas, ya: Mov[]) => ya.map((r) => (r.t === 'G' ? `granalla de cobre ${fmt(-(r.kg ?? 0))} kg` : `${fmt(r.fa)} f de ${D.lotes.find((l) => l.id === r.o)?.nombre || '?'}${typeof r.kg === 'number' ? ` (${fmt(r.kg)} kg)` : ''}`)).join(' · ');
export { movsHasta };
