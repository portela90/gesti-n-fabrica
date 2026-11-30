// Coladas · Hoja del cobre (como la vieja, 03f-hoja-del-cobre.js, del 30/11): pasar la hoja de papel de la granalla de cobre línea a línea,
// como está escrita: nº de operario · fecha · hora · máquina · kilos de aluminio · kilos de cobre.
// Cada carga va sola a su relevo por la hora (con las horas de los turnos del núcleo; la noche que pasa de medianoche es del día anterior)
// y a la nave de su máquina, y se guarda como un consumo de granalla (tipo G, kg en negativo) de ese relevo y nave, como los de «Por relevo»:
// el stock, el cierre y «Falta por apuntar» la cuentan sin más. Lo de la hoja va en extra.cg = { f, h, mq, op, al }.
// No toca la base de datos.
import { hoy, numES, type DatosColadas, type Mov } from './datos';
import { relevoAhora } from './Recuento';
import { cuentaMaq, esParo, estadoMaq, primerEvMaq } from './dia';

export interface LineaCu { op: string; f: string; h: string; mq: string; al: string; cu: string }
export interface CargaCu { f: string | null; h: string | null; mq: string | null; nave: string | null; cu: number; al: number | null; op: string;
  mal: string[]; ok: boolean; R: { f: string; u: string } | null; ya: boolean }

/** Kilos de cobre: «3,370» o «3.370» son 3,37 kg (una carga nunca es de miles de kilos). */
export const kgCobre = (v: unknown) => { const t = String(v ?? '').replace(/\s/g, '').replace(',', '.'); return t === '' ? NaN : Number(t); };
/** Con 3 decimales, como en la hoja (3,370). */
export const kg3 = (v: number) => (Math.round((v || 0) * 1000) / 1000).toLocaleString('es-ES', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
export const kgCorto = (v: number) => (Math.round((v || 0) * 1000) / 1000).toLocaleString('es-ES', { maximumFractionDigits: 3 });
export const cargasCobre = (D: DatosColadas) => D.movs.filter((r) => r.t === 'G' && !r.h && r.extra?.cg);
export const cg = (r: Mov) => (r.extra?.cg ?? {}) as { f?: string; h?: string; mq?: string; op?: string; al?: number };

/** Fecha: «27» (de ese mes, o del anterior si aún no ha llegado), «27/11», «2711», «27-11-26», «27/11/2026». */
export function leerFechaCu(t: string, base = hoy()): string | null {
  t = String(t || '').trim(); if (!t) return null;
  let d: number, m: number | undefined, y: number | undefined;
  const p = t.split(/[/\-.\s]+/).filter(Boolean);
  if (p.length === 1 && /^\d{3,4}$/.test(p[0])) { const s = p[0].padStart(4, '0'); d = +s.slice(0, 2); m = +s.slice(2); }
  else if (p.length === 1) d = +p[0];
  else { d = +p[0]; m = +p[1]; if (p[2]) y = +p[2]; }
  if (y != null && y < 100) y += 2000;
  if (!(d >= 1 && d <= 31)) return null;
  let Y = y || +base.slice(0, 4), M = m || +base.slice(5, 7); if (!(M >= 1 && M <= 12)) return null;
  const txt = () => `${Y}-${String(M).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  let f = txt();
  if (!m && f > hoy()) { M--; if (M < 1) { M = 12; Y--; } f = txt(); }
  return new Date(Y, M - 1, d).getMonth() === M - 1 ? f : null;
}
/** Hora: «11» → 11:00 · «1100», «11:00» o «11.00» → 11:00 · «710», «7.10» o «7,10» → 07:10. */
export function leerHoraCu(t: string): string | null {
  t = String(t || '').trim(); if (!t) return null;
  let h: number, mi: number;
  const p = t.split(/[:.,h\s]+/).filter(Boolean);
  if (p.length >= 2) { h = +p[0]; mi = +p[1].padEnd(2, '0').slice(0, 2); }
  else if (/^\d{1,2}$/.test(t)) { h = +t; mi = 0; }
  else if (/^\d{3,4}$/.test(t)) { h = +t.slice(0, t.length - 2); mi = +t.slice(-2); }
  else return null;
  return h >= 0 && h < 24 && mi >= 0 && mi < 60 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : null;
}
const nCod = (s: string) => s.toUpperCase().replace(/[\s\-_.]/g, '');
/** Máquina: «22», «f22» o «F-22» → la máquina F22 (de las dadas de alta); devuelve su código y su nave. */
export function leerMaqCu(D: DatosColadas, t: string) {
  const s = nCod(String(t || '')); if (!s) return null;
  const m = D.maquinas.find((x) => nCod(x.codigo) === s) ?? (/^\d+$/.test(s) ? D.maquinas.find((x) => nCod(x.codigo).replace(/^[A-Z]+/, '') === s) : undefined);
  return m ? { codigo: m.codigo, nave: m.nave } : null;
}
/** El relevo de una carga por su hora (con las horas de los turnos; la noche que pasa de medianoche es del día anterior). */
export const relevoCobre = (D: DatosColadas, f: string, h: string) => (D.turnos.some((t) => t.inicio && t.fin) ? relevoAhora(D, new Date(`${f}T${h}:00`)) : null);

/** Una línea escrita → la carga que sale (o lo que le falta). */
export function cargaDeLinea(D: DatosColadas, x: LineaCu, base: string): CargaCu {
  const m = leerMaqCu(D, x.mq);
  const o: CargaCu = { f: leerFechaCu(x.f, base), h: leerHoraCu(x.h), mq: m?.codigo ?? null, nave: m?.nave ?? null, cu: kgCobre(x.cu),
    al: x.al === '' || x.al == null ? null : numES(x.al), op: String(x.op || '').trim(), mal: [], ok: false, R: null, ya: false };
  if (!o.f) o.mal.push(x.f ? 'fecha' : 'falta la fecha'); else if (o.f > hoy()) o.mal.push('la fecha aún no ha llegado');
  if (!o.h) o.mal.push(x.h ? 'hora' : 'falta la hora');
  if (!o.mq) o.mal.push(x.mq ? `no conozco la máquina «${x.mq}»` : 'falta la máquina');
  if (!(o.cu > 0)) o.mal.push(x.cu ? 'kilos de cobre' : 'faltan los kilos de cobre'); else if (o.cu > 60) o.mal.push(`${kg3(o.cu)} kg de cobre en una carga es mucho`);
  if (o.al != null && !(o.al > 0)) o.mal.push('kilos de aluminio');
  if (!o.mal.length) { o.R = relevoCobre(D, o.f!, o.h!); if (!o.R) o.mal.push('los turnos no tienen horas (ponlas en Configuración)'); }
  o.ok = !o.mal.length;
  // ¿ya está apuntada? (misma fecha, hora, máquina y kilos)
  if (o.ok) o.ya = cargasCobre(D).some((r) => { const c = cg(r); return c.f === o.f && c.h === o.h && c.mq === o.mq && Math.abs(-(r.kg ?? 0) - o.cu) < 0.0005; });
  return o;
}
export const lineaNuevaCu = (p?: LineaCu): LineaCu => ({ op: p?.op ?? '', f: p?.f ?? '', h: '', mq: p?.mq ?? '', al: '', cu: '' });
export const lineaVacia = (x: LineaCu) => !x.h && !x.cu && !x.al;

// ---------- ficha del cobre al guardar el recuento de una nave (como la vieja, 30/11) ----------
/** ¿Se echa cobre en esa nave en ese relevo? La misma regla que «Falta por apuntar»: las máquinas con cobre de la nave o, si no están
 *  puestas, las naves que ya han tenido granalla. */
export function naveUsaCobre(D: DatosColadas, n: string, f: string, u: string) {
  const f0 = primerEvMaq(D);
  if (f0 && f >= f0) return cuentaMaq(D, estadoMaq(D, f, u), n).c > 0;
  const G = D.movs.filter((r) => r.t === 'G' && !r.aj && !r.h && (r.kg ?? 0) < 0 && r.u && r.f); if (!G.length) return false;
  return f >= G.map((r) => r.f).sort()[0] && G.some((r) => r.nv === n);
}
/** Los relevos ya terminados (de los del recuento) en que se echa cobre en esa nave. */
export function relevosCobrePaso(D: DatosColadas, nave: string, R: { f: string; u: string }[]) {
  const RA = relevoAhora(D), TI = (u: string) => D.turnos.findIndex((t) => t.id === u);
  return R.filter((r) => !(r.f === RA.f && r.u === RA.u) && (r.f < RA.f || TI(r.u) < TI(RA.u)) && naveUsaCobre(D, nave, r.f, r.u));
}
/** El cobre de un relevo en una nave: kilos apuntados, «no hubo consumo» o pendiente. */
export function estCobre(D: DatosColadas, nave: string, r: { f: string; u: string }) {
  const L = D.movs.filter((x) => x.t === 'G' && !x.aj && !x.h && x.nv === nave && x.f === r.f && x.u === r.u && (x.kg ?? 0) < 0);
  const kg = L.reduce((s, x) => s - (x.kg ?? 0), 0), paro = esParo(D, r.f, nave, r.u, true) || esParo(D, r.f, nave, r.u, false);
  return { kg, n: L.filter((x) => x.extra?.cg).length, paro, hecho: kg > 0 || paro };
}
/** «Ahora no»: lo que se dejó para luego, en este dispositivo; se recuerda a las 2 horas y, si se pospone, cada hora. */
export interface CobrePend { [nave: string]: { av: number; R: { f: string; u: string }[] } }
const kPend = (emp: string) => `coladas.cobre.pend.${emp}`;
export const leerPend = (emp: string): CobrePend => { try { return JSON.parse(localStorage.getItem(kPend(emp)) ?? '{}') as CobrePend; } catch { return {}; } };
export const ponerPend = (emp: string, P: CobrePend) => { try { localStorage.setItem(kPend(emp), JSON.stringify(P)); } catch { /* sin almacenamiento */ } };
/** Lo dejado para luego que aún falta (lo ya hecho se quita solo). */
export function cobrePendiente(D: DatosColadas) {
  const P = leerPend(D.emp), out: { nave: string; av: number; quedan: { f: string; u: string }[] }[] = []; let cambia = false;
  Object.keys(P).forEach((n) => { const quedan = (P[n].R || []).filter((r) => !estCobre(D, n, r).hecho); if (!quedan.length) { delete P[n]; cambia = true; } else out.push({ nave: n, av: P[n].av, quedan }); });
  if (cambia) ponerPend(D.emp, P);
  return out;
}
