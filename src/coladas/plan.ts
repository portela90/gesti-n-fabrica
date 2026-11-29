// Coladas: las cuentas del plan del mes, las de la vieja tal cual (07 vPlan0: consumo previsto, proyección, urgencia; stockInicio, pendPlan;
// 07b naveProv, permiteNave, colProv; 08 pedidoSiguiente y el planificador automático). La proyección cuenta SOLO los fardos que están en
// fábrica: lo del almacén externo no entra hasta que se marca una traída («B»). Lo que en la vieja estaba escrito en el programa (GRUPAL ART
// solo en Nave 2, los colores de los proveedores, 2 cargas de AlSi9 y 1 de AlSi12 al día, los viernes no se descarga) son ajustes.
import { hoy, key, lineas, minimoDe, saldos, sumarDias, type Bloque, type DatosColadas } from './datos';
import { finDeMes, laborables, mediaCamion, mesSig, prevision, primerEvMaq, relevosDia } from './dia';

export const diasMes = (m: string) => { const fin = +finDeMes(m).slice(8, 10); return Array.from({ length: fin }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`); };
const T = (D: DatosColadas) => D.turnos.length || 3;
export const naveProv = (D: DatosColadas, p?: string | null) => (p ? D.naveProv[p] ?? '' : '');
export const permiteNave = (D: DatosColadas, p: string | null | undefined, k: string) => { const n = naveProv(D, p); return !n || !k || k.split('|')[0] === n; };
const PAL = ['#9A6B14', '#6B4FA0', '#2A7F86', '#A6497C', '#5D6B78', '#1F5FBF', '#C62828', '#2E7D32'];
export const colProv = (D: DatosColadas, p: string | null | undefined, provs: string[]) => {
  if (!p) return '#94a3b8'; if (D.colorProv[p]) return D.colorProv[p];
  const otros = provs.filter((x) => !D.colorProv[x]), i = otros.indexOf(p); return PAL[(i < 0 ? otros.length : i) % PAL.length];
};
export const mesDeF = (f: string) => f.slice(0, 7);
export const entradasDelMes = (D: DatosColadas, m: string) => D.planEnt.filter((x) => mesDeF(x.f) === m);
export const camionesDelMes = (D: DatosColadas, m: string) => D.planCam.filter((x) => x.mes === m);
/** Lo que falta por llegar de todos los planes (con su línea). */
export const pendPlan = (D: DatosColadas) => D.planEnt.filter((x) => !x.rec && x.k);
/** Los camiones del proveedor que faltan por llegar (no las traídas del externo). */
export const pendientesPlan = (D: DatosColadas) => D.planEnt.filter((x) => !x.rec && x.o !== 'B');

/** El consumo previsto de cada línea (fardos al día completo): el forzado en el plan del mes o, si no, la previsión con las máquinas en
 *  marcha (si hay cambios de máquinas apuntados) o el gasto medio real. */
export function consumoPrevisto(D: DatosColadas, m: string, B: Record<string, Bloque>) {
  const PM = primerEvMaq(D) ? prevision(D) : null;
  const base = (k: string) => (PM && PM.lineas[k] ? Math.round(PM.lineas[k].dia * 10) / 10 : B[k]?.medio ?? 0);
  const F = D.planConsumo[m] || {}, cons: Record<string, number> = {}, bases: Record<string, number> = {};
  lineas(D).forEach(([n, mm]) => { const k = key(n, mm); bases[k] = base(k); cons[k] = F[k] != null ? F[k] : bases[k]; });
  return { cons, bases, conPrev: !!PM };
}
/** El stock con el que empieza un mes (para el mes en curso, el de hoy); y lo del externo que queda libre quitando las traídas planificadas. */
export function stockInicio(D: DatosColadas, m: string, cons: Record<string, number>, B: Record<string, Bloque>) {
  const h = hoy(), d1 = `${m}-01`, ini: Record<string, number> = {}, ext: Record<string, number> = {};
  const pend = pendPlan(D).map((x) => (x.f < h ? { ...x, f: h } : x));
  lineas(D).forEach(([n, mm]) => { const k = key(n, mm); ini[k] = B[k].faN; ext[k] = B[k].faE; });
  if (d1 <= h) return { ini, ext, futuro: false };
  for (let d = h; d < d1; d = sumarDias(d, 1)) {
    pend.filter((x) => x.f === d).forEach((x) => { if (ini[x.k] != null) ini[x.k] += x.fa; if (x.o === 'B' && ext[x.k] != null) ext[x.k] = Math.max(0, ext[x.k] - x.fa); });
    Object.keys(ini).forEach((k) => { ini[k] = Math.max(0, ini[k] - ((cons[k] || 0) * relevosDia(D, d)) / T(D)); });
  }
  Object.keys(ini).forEach((k) => { ini[k] = Math.round(ini[k] * 10) / 10; });
  return { ini, ext, futuro: true };
}
/** La proyección de cada línea: los días hábiles que quedan, lo que empieza, entra, gasta y queda, y el día que se acaba. */
export function proyeccion(D: DatosColadas, m: string, cons: Record<string, number>, B: Record<string, Bloque>) {
  const h = hoy(), ents = entradasDelMes(D, m), SIp = stockInicio(D, m, cons, B);
  const dh = diasMes(m).filter((d) => relevosDia(D, d) > 0 && d >= h);
  return lineas(D).map(([n, mm]) => {
    const k = key(n, mm); let f = SIp.ini[k]; let corte: string | null = null;
    const filas = dh.map((d) => {
      const dia = ents.filter((x) => x.f === d && x.k === k && !x.rec), ent = dia.reduce((a, x) => a + x.fa, 0), bp = dia.some((x) => x.o === 'B');
      const rel = relevosDia(D, d), con = Math.round(((cons[k] || 0) * rel) / T(D) * 10) / 10, ini = f; f = f + ent - con;
      if (corte === null && f < 0) corte = d;
      return { d, ini, ent, bp, con, rel, fin: Math.round(f * 10) / 10 };
    });
    return { k, nave: n, mat: mm, filas, corte, ini: Math.round(SIp.ini[k]), ext: SIp.ext[k] };
  }).filter((p) => p.ini > 0 || p.ext > 0 || p.filas.some((f) => f.ent > 0));
}
/** Qué línea aguanta menos (donde conviene meter un camión por decidir). */
export const urgencia = (D: DatosColadas, cons: Record<string, number>, B: Record<string, Bloque>) => lineas(D).map(([n, mm]) => { const k = key(n, mm), c = cons[k];
  return { k, dias: c > 0 ? Math.round(B[k].faN / c) : null }; }).filter((x) => x.dias != null).sort((a, b) => a.dias! - b.dias!) as { k: string; dias: number }[];
/** El stock al empezar cada día del mes (desde hoy), con la misma cuenta que la proyección (para el calendario de camiones). */
export function stockCadaDia(D: DatosColadas, m: string, cons: Record<string, number>, SIp: ReturnType<typeof stockInicio>, ks: string[]) {
  const h = hoy(), ents = entradasDelMes(D, m), out: Record<string, Record<string, number>> = {};
  ks.forEach((k) => { let f = SIp.ini[k] || 0; out[k] = {}; diasMes(m).forEach((d) => { if (d < h) return; out[k][d] = Math.round(f);
    f = f + ents.filter((x) => x.f === d && x.k === k && !x.rec).reduce((a, x) => a + x.fa, 0) - ((cons[k] || 0) * relevosDia(D, d)) / T(D); }); });
  return out;
}

// ---------- pedido propuesto para el mes siguiente ----------
/** Stock con el que se acaba este mes (lo que hay + lo que falta por llegar − el consumo previsto), el consumo del siguiente con sus días
 *  de trabajo y un colchón (mínimo + 2 días de gasto). Lo que se traiga del externo se resta. Reparto por proveedor en la misma
 *  proporción que los contratados de este mes. */
export function pedidoSiguiente(D: DatosColadas, m: string, cons: Record<string, number>, B: Record<string, Bloque>, bpUsar: Record<string, number>) {
  const h = hoy(), sig = mesSig(m), dSig = laborables(D, `${sig}-01`, finDeMes(sig)), ents = entradasDelMes(D, m);
  const quedan = diasMes(m).filter((d) => d >= h), SI = stockInicio(D, m, cons, B);
  const filas = lineas(D).map(([n, mt]) => {
    const k = key(n, mt), c = cons[k] || 0, mn = minimoDe(D, n, mt);
    const llega = ents.filter((x) => !x.rec && x.k === k).reduce((a, x) => a + x.fa, 0);
    const finPlan = SI.ini[k] + llega - quedan.reduce((a, d) => a + (c * relevosDia(D, d)) / T(D), 0);
    const corto = finPlan < mn, fin = Math.max(0, finPlan);
    const extPlan = ents.filter((x) => !x.rec && x.k === k && x.o === 'B').reduce((a, x) => a + x.fa, 0), extLibre = Math.max(0, SI.ext[k] - extPlan);
    const consSig = c * dSig, colchon = mn + 2 * c, necesita = Math.max(0, consSig + colchon - fin), bp = Math.min(bpUsar[k] || 0, extLibre);
    const mc = mediaCamion(D, mt), cam = necesita - bp > 0 ? Math.ceil((necesita - bp) / mc.fa) : 0;
    return { k, n, mt, c, fin, finPlan, corto, consSig, colchon, necesita, extLibre, bp, cam, faCam: mc.fa, kgCam: mc.kg };
  }).filter((x) => x.c > 0 || x.fin > 0);
  const reparto: Record<string, { p: string | null; n: number }[]> = {};
  D.aleaciones.forEach((a) => { const mt = a.id, tot = filas.filter((x) => x.mt === mt).reduce((s, x) => s + x.cam, 0); if (!tot) return;
    const base: Record<string, number> = {}; camionesDelMes(D, m).filter((c) => c.m === mt).forEach((c) => { base[c.p] = (base[c.p] || 0) + (c.n || 0); });
    const sb = Object.values(base).reduce((s, b) => s + b, 0);
    if (!sb) { reparto[mt] = [{ p: null, n: tot }]; return; }
    const r = Object.keys(base).map((p) => ({ p, x: (tot * base[p]) / sb, n: 0 })); r.forEach((o) => { o.n = Math.floor(o.x); });
    let falta = tot - r.reduce((s, o) => s + o.n, 0); r.slice().sort((x, y) => (y.x - y.n) - (x.x - x.n)).forEach((o) => { if (falta > 0) { o.n++; falta--; } });
    reparto[mt] = r.filter((o) => o.n > 0).sort((x, y) => y.n - x.n).map(({ p, n }) => ({ p, n }));
  });
  return { sig, dSig, filas, reparto };
}

// ---------- planificador automático de cargas ----------
/** Simula el mes día a día y coloca una carga el último día de descarga posible antes de que una línea baje de su mínimo. Días de
 *  descarga: los laborables menos los del ajuste «descargas» (en la vieja, el viernes); como mucho las cargas al día de cada aleación del
 *  ajuste (en la vieja, 2 de AlSi9 y 1 de AlSi12; las traídas del externo también cuentan). Primero los camiones contratados del mes (por
 *  proveedor); si se acaban, traída del externo de esa línea (la colada más antigua); si tampoco hay, camión extra a pedir. */
export interface Nueva { f: string; k: string; o: 'C' | 'B'; p?: string; fa: number; extra?: boolean; col?: string }
export function planificar(D: DatosColadas, m: string, cons: Record<string, number>, B: Record<string, Bloque>, desdeCero: boolean) {
  const h = hoy(), dias = diasMes(m).filter((d) => d >= h), ents = entradasDelMes(D, m);
  const sin = new Set(D.descargas.sin ?? []), maxDia = (mt: string) => D.descargas.max?.[mt] ?? 1;
  const diaDescarga = (f: string) => !sin.has(new Date(f + 'T12:00').getDay()) && relevosDia(D, f) > 0;
  const fijas = ents.filter((x) => x.rec || x.f <= h || !desdeCero), quitar = ents.filter((x) => !fijas.includes(x));
  const pend = fijas.filter((x) => !x.rec && x.k).map((x) => (x.f < h ? { ...x, f: h } : x));
  const quedan: Record<string, Record<string, number>> = {};
  camionesDelMes(D, m).forEach((c) => { (quedan[c.m] ??= {}); quedan[c.m][c.p] = (quedan[c.m][c.p] || 0) + (c.n || 0); });
  const mat0 = D.aleaciones[0]?.id ?? '';
  fijas.filter((x) => x.o !== 'B').forEach((x) => { const mt = x.k ? x.k.split('|')[1] : mat0, q = quedan[mt] || {};
    const p = x.p && q[x.p] > 0 ? x.p : Object.keys(q).sort((a, b) => q[b] - q[a])[0]; if (p && q[p] > 0) q[p]--; });
  const S = saldos(D), ext: Record<string, { nombre: string; fa: number; entrada: string }[]> = {};
  D.lotes.filter((l) => l.donde === 'externo').forEach((l) => { const b = S[l.id]; if (b && b.fa > 0) (ext[key(l.nave, l.material)] ??= []).push({ nombre: l.nombre, fa: b.fa, entrada: l.entrada || '' }); });
  Object.values(ext).forEach((a) => a.sort((x, y) => x.entrada.localeCompare(y.entrada)));
  fijas.filter((x) => x.o === 'B' && !x.rec && x.k).concat(pendPlan(D).filter((x) => x.o === 'B' && x.f < `${m}-01`)).forEach((x) => {
    let r = x.fa; const a = ext[x.k] || []; while (r > 0 && a.length) { const t = Math.min(r, a[0].fa); a[0].fa -= t; r -= t; if (a[0].fa <= 0) a.shift(); } });
  const SI = stockInicio(D, m, cons, B), ks = lineas(D).map(([n, mm]) => key(n, mm)).filter((k) => (cons[k] || 0) > 0 || B[k].faN > 0);
  const stock: Record<string, number> = {}; ks.forEach((k) => { stock[k] = SI.ini[k]; });
  const nuevas: Nueva[] = [], uso: Record<string, number> = {}; const usado = (d: string, mt: string) => uso[d + mt] || 0;
  fijas.filter((x) => !x.rec && x.k).forEach((x) => { const mt = x.k.split('|')[1]; uso[x.f + mt] = (uso[x.f + mt] || 0) + 1; });
  const llega = (d: string) => [...pend.map((x) => ({ f: x.f, k: x.k, fa: x.fa })), ...nuevas].filter((x) => x.f === d);
  const gasto = (k: string, d: string) => ((cons[k] || 0) * relevosDia(D, d)) / T(D);
  const sigDescarga = (i: number) => { for (let j = i + 1; j < dias.length; j++) if (diaDescarga(dias[j]) && dias[j] > h) return j; return dias.length; };
  dias.forEach((d, i) => {
    llega(d).forEach((x) => { if (stock[x.k] != null) stock[x.k] += x.fa; });
    if (d > h && diaDescarga(d)) {
      const nx = sigDescarga(i);
      const bajo = (k: string) => { let s0 = stock[k], lo = Infinity; for (let j = i; j < nx; j++) { if (j > i) llega(dias[j]).forEach((x) => { if (x.k === k) s0 += x.fa; }); s0 -= gasto(k, dias[j]); lo = Math.min(lo, s0); } return lo; };
      const mn = (k: string) => { const [n, mt] = k.split('|'); return minimoDe(D, n, mt); };
      for (let vuelta = 0; vuelta < 50; vuelta++) {
        const cand = ks.map((k) => ({ k, lo: bajo(k) })).filter((x) => x.lo < mn(x.k) && usado(d, x.k.split('|')[1]) < maxDia(x.k.split('|')[1])).sort((a, b) => (a.lo - mn(a.k)) - (b.lo - mn(b.k)));
        if (!cand.length) break;
        const k = cand[0].k, mt = k.split('|')[1], q = quedan[mt] || {};
        const prov = Object.keys(q).filter((p) => q[p] > 0 && permiteNave(D, p, k)).sort((a, b) => q[b] - q[a])[0];
        let e: Nueva;
        if (prov) { q[prov]--; e = { f: d, k, o: 'C', p: prov, fa: Math.round(mediaCamion(D, mt, D.proveedores.find((x) => x.id === prov)?.nombre).fa) }; }
        else if ((ext[k] || []).length) { const c = ext[k].shift()!; e = { f: d, k, o: 'B', fa: Math.round(c.fa), col: c.nombre }; }
        else e = { f: d, k, o: 'C', fa: Math.round(mediaCamion(D, mt).fa), extra: true };
        nuevas.push(e); stock[k] += e.fa; uso[d + mt] = usado(d, mt) + 1;
      }
    }
    ks.forEach((k) => { stock[k] -= gasto(k, d); });
  });
  const sobran: { p: string; mt: string; n: number }[] = [];
  Object.keys(quedan).forEach((mt) => Object.keys(quedan[mt]).forEach((p) => { if (quedan[mt][p] > 0) sobran.push({ p, mt, n: quedan[mt][p] }); }));
  return { nuevas, quitar, fin: stock, ks, sobran, extra: nuevas.filter((x) => x.extra).length };
}
