// Coladas → Consumo → Recuento diario, como la vieja (03c-recuento-diario.js). Cada mañana, en cada nave:
//  1) de las hojas, los fardos que ha gastado cada relevo desde el último recuento (o los kilos de cada fardo, separados por comas);
//  2) los fardos que se cuentan en nave de cada colada.
// La app compara las dos cosas, avisa si no cuadran, apunta los consumos de cada relevo en las coladas que han bajado (aunque no sigan el
// FIFO) y deja cada colada en lo contado con un ajuste si hace falta. Luego da el parte para compras. Los relevos ya apuntados se restan
// solos: en cada relevo se escribe el total de la hoja. Los fardos gastados sin etiqueta en la hoja quedan «pendientes de etiqueta».
// «¿Hay fardos que no salen en la lista?»: «Ha subido del externo» (de esa nave y aleación) y «Ha llegado un camión» (abre la Entrada ya
// rellena, con el camión previsto del Plan si se elige, y al guardar se vuelve aquí).
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import {
  aFila, candado, col, colorAl, dmy, fifoLista, fmt, hoy, key, lineas, nombreAl, nombreNave, nomLote, numES, saldos, sumarDias,
  type DatosColadas, type Lote, type Mov, type PlanEnt, type Saldo,
} from './datos';
import { fifoReparto, mediaCol, numsFardos, relevosDia, turnoAhora } from './dia';
import { quienTxt } from './Horneros';
import { recuentoHoy, textoParteCompras, ultRecuento, VentanaTexto } from './Parte';
import { subirExterno } from './Lotes';
import { pendientesPlan } from './plan';
import { CobrePaso, CobreRD } from './Cobre';
import { cobrePendiente, relevosCobrePaso } from './cobre';
import { diaSem as diaSemC } from './dia';
import { IR_ENTRADA } from './Entrada';

const RD_MAX = 12;
const NOMDIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const fDate = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
export const PE_N = ' · falta la etiqueta en la hoja';
export interface Rel { f: string; u: string }

/** El relevo en marcha: el que pasa de medianoche (la noche) todavía es del día anterior hasta que acaba. */
export function relevoAhora(D: DatosColadas, d = new Date()): Rel {
  const u = turnoAhora(D, d), t = D.turnos.find((x) => x.id === u);
  const mn = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5), m = d.getHours() * 60 + d.getMinutes();
  if (t?.inicio && t?.fin && mn(t.inicio) > mn(t.fin) && m < mn(t.fin)) return { f: sumarDias(d.toLocaleDateString('sv-SE'), -1), u };
  return { f: d.toLocaleDateString('sv-SE'), u };
}
const nombreT = (D: DatosColadas, u: string) => D.turnos.find((t) => t.id === u)?.nombre ?? '';
const naveDe = (D: DatosColadas, id?: string | null) => D.lotes.find((l) => l.id === id)?.nave;
/** Los relevos desde el del último recuento de la nave hasta el de ahora (sin volver a pedir los ya apuntados). */
export function relevosRD(D: DatosColadas, nave: string, ahora = new Date()): Rel[] {
  const RA = relevoAhora(D, ahora), h = RA.f, T = D.turnos.map((t) => t.id), ta = T.indexOf(RA.u), R: Rel[] = [];
  const ult = ultRecuento(D, nave);
  let f = ult ? ult.f : sumarDias(h, -1), i0 = ult ? Math.max(0, T.indexOf(ult.u ?? '')) : 0;
  if (!ult) for (let k = 0; relevosDia(D, f) === 0 && k < 10; k++) f = sumarDias(f, -1);
  for (let k = 0; k < 40 && f <= h; k++, f = sumarDias(f, 1), i0 = 0) {
    const n = Math.min(relevosDia(D, f), T.length);
    for (let t = i0; t < n; t++) { if (f === h && t > ta) break; R.push({ f, u: T[t] }); }
  }
  // se empieza en el último relevo que ya tiene consumo (puede estar a medias) y se siguen los que faltan
  const ms = D.movs.filter((r) => r.t === 'C' && !r.h && naveDe(D, r.o) === nave); let j = -1;
  R.forEach((r, i) => { if (ms.some((x) => x.f === r.f && x.u === r.u)) j = i; });
  return R.slice(Math.max(0, j)).slice(-RD_MAX);
}
export const pendientesEt = (D: DatosColadas, nave?: string) => D.movs.filter((r) => r.t === 'C' && r.extra?.pe && !r.h && (!nave || naveDe(D, r.o) === nave))
  .sort((a, b) => (a.f + (a.u ?? '')).localeCompare(b.f + (b.u ?? '')));
const relTxt = (D: DatosColadas, r: { f: string; u?: string | null }) => `${NOMDIA[fDate(r.f).getDay()]} ${dmy(r.f)} ${nombreT(D, r.u ?? '').toLowerCase()}`;

async function cierraPend(D: DatosColadas, r: Mov, como: 'pegada' | 'perdida', kg: number) {
  const c = candado(D, [r.f]); if (c) { aviso(c); return false; }
  const { pe: _pe, ...extra } = r.extra; void _pe;
  const cambio: Record<string, unknown> = { nota: String(r.n || '').replace(PE_N, '') + (como === 'perdida' ? ' · etiqueta perdida' : ' · etiqueta pegada después'), extra };
  if (kg > 0) { cambio.kg = Math.round(kg * 100) / 100; cambio.extra = { ...extra, pk: [cambio.kg] }; }
  const { error } = await col().from('apuntes').update(cambio).eq('id', r.i);
  if (error) { aviso('No se pudo guardar'); return false; }
  return true;
}

/** Lo escrito en un relevo: un número pequeño = fardos; números de cientos = kilos de cada fardo; uno muy grande = kilos totales. */
export function leerRD(t: string | undefined, media: number): null | { error: string } | { fa: number; k: number[]; kgT?: number } {
  t = String(t || '').trim(); if (!t) return null;
  const nums = numsFardos(t);
  if (!nums.length) return null; if (nums.some((n) => !(n >= 0))) return { error: 'Hay algo que no es un número.' };
  if (nums.length === 1 && nums[0] < 100) { if (!Number.isInteger(nums[0])) return { error: 'Los fardos van sin decimales.' }; return { fa: nums[0], k: [] }; }
  if (nums.length === 1 && nums[0] > 1500) { const fa = media > 0 ? Math.max(1, Math.round(nums[0] / media)) : 0; return fa ? { fa, kgT: nums[0], k: [] } : { error: 'No sé cuántos fardos son esos kilos.' }; }
  if (nums.some((n) => n < 100)) return { error: 'Mezcla de fardos y kilos: escribe o el número de fardos o los kilos de cada fardo.' };
  return { fa: nums.length, k: nums };
}
type Leido = { fa: number; k: number[]; kgT?: number };
const esErr = (p: ReturnType<typeof leerRD>): p is { error: string } => !!p && 'error' in p;

/** Lo escrito en la pantalla. */
export interface Borrador { R: Record<string, Record<number, string>>; C: Record<string, string>; K: Record<string, Record<number, Record<string, string>>>; M: Record<string, string>; PR: Record<string, number> }
interface PorCol { id: string; cierra: Mov[]; nuevo: number; kNuevo: number[]; kgT: number }
interface RelO { r: Rel; ya: Mov[]; yaFa: number; p: ReturnType<typeof leerRD>; nuevo: number; kNuevo: number[]; err?: string; cierra?: Mov[]; kgT?: number; por?: PorCol[]; porFa?: number }
interface ColO { l: Lote; s: number; fifo: number; c: number; vacio: boolean; err?: string; gas?: number }
type Msg = ['i' | 'b' | 'w' | 'ok', string];
export interface LineaRD { n: string; m: string; lista: Lote[]; media: number; rel: RelO[]; tRel: number; C: ColO[]; tCnt: number; msg: Msg[] }

function cubrePend(L: Mov[], q: number) { const out: Mov[] = []; for (const r of L) { if (q <= 0) break; if ((r.fa || 0) <= q) { out.push(r); q -= r.fa || 0; } } return out; }

export function calcRD(D: DatosColadas, S: Record<string, Saldo>, nave: string, R: Rel[], d: Borrador) {
  let err = 0, avisos = 0, algo = false; const out: Record<string, LineaRD> = {};
  const lins = lineas(D).filter(([n, m]) => n === nave && fifoLista(D, n, m, S).length);
  const yaDe = (r: Rel, n: string, m: string) => D.movs.filter((x) => x.t === 'C' && x.f === r.f && x.u === r.u && x.o && (() => { const l = D.lotes.find((y) => y.id === x.o); return l && l.nave === n && l.material === m; })());
  lins.forEach(([n, m]) => {
    const k = key(n, m), lista = fifoLista(D, n, m, S), media = lista.length ? mediaCol(S[lista[0].id]) : 0;
    const rel = R.map((r, j): RelO => {
      const ya = yaDe(r, n, m), yaFa = ya.reduce((a, x) => a + (x.fa || 0), 0); const p = leerRD((d.R[k] || {})[j], media);
      const o: RelO = { r, ya, yaFa, p, nuevo: 0, kNuevo: [] };
      if (esErr(p)) { o.err = p.error; err++; }
      else if (p) {
        const peL = ya.filter((x) => x.extra?.pe), pend = peL.reduce((a, x) => a + (x.fa || 0), 0), min = yaFa - pend;
        if (p.fa < min) { o.err = `Ya hay ${min} f apuntados en este relevo: escribe el total de la hoja (como mínimo ${min}).`; err++; }
        else { o.nuevo = Math.max(0, p.fa - yaFa); o.cierra = cubrePend(peL, p.fa - min); o.kNuevo = p.k.length ? p.k.slice(yaFa) : []; if (p.kgT) o.kgT = p.kgT; if (o.nuevo) algo = true; }
      }
      // pesos por colada (cuando han bajado varias): mandan sobre la casilla del relevo
      const K = ((d.K[k] || {})[j]) || {}, ids = lista.map((l) => l.id).filter((id) => String(K[id] || '').trim());
      if (ids.length && !esErr(p)) {
        const por: PorCol[] = []; let tf = 0, mal = '';
        ids.forEach((id) => {
          const q = leerRD(K[id], mediaCol(S[id])); if (!q) return; if (esErr(q)) { mal = `${nomLote(D, id)}: ${q.error}`; return; }
          const yl = ya.filter((x) => x.o === id).reduce((a, x) => a + (x.fa || 0), 0), peL = ya.filter((x) => x.o === id && x.extra?.pe), yp = peL.reduce((a, x) => a + (x.fa || 0), 0);
          if (q.fa < yl - yp) { mal = `${nomLote(D, id)}: ya hay ${yl - yp} f apuntados de esta colada en este relevo.`; return; }
          tf += q.fa; por.push({ id, cierra: cubrePend(peL, q.fa - (yl - yp)), nuevo: Math.max(0, q.fa - yl), kNuevo: q.k.length ? q.k.slice(yl) : [], kgT: q.kgT ? (q.kgT * (q.fa - yl)) / q.fa : 0 });
        });
        const yaSin = yaFa - ya.filter((x) => x.extra?.pe).reduce((a, x) => a + (x.fa || 0), 0);
        if (!mal && tf < yaSin) mal = `La suma por colada (${tf} f) es menos que lo ya apuntado en este relevo (${yaSin} f).`;
        if (!mal && p && (p as Leido).fa !== tf) mal = `La casilla del relevo dice ${(p as Leido).fa} f y la suma por colada ${tf} f.`;
        if (mal) { o.err = mal; err++; o.nuevo = 0; o.kNuevo = []; }
        else { o.por = por; o.porFa = tf; o.cierra = por.flatMap((x) => x.cierra); o.nuevo = por.reduce((a, x) => a + x.nuevo, 0); o.kNuevo = []; o.kgT = 0; if (o.nuevo) algo = true; }
      }
      return o;
    });
    const tRel = rel.reduce((a, o) => a + o.nuevo, 0);
    const exp: Record<string, number> = {}; fifoReparto(lista, tRel, S).forEach((x) => { if (x.lote) exp[x.lote] = (exp[x.lote] || 0) + numES(x.fa); });
    const C = lista.map((l): ColO => {
      const s = S[l.id].fa, t = (d.C[l.id] == null ? '' : String(d.C[l.id])).trim(), c = t === '' ? NaN : Number(t.replace(',', '.'));
      const o: ColO = { l, s, fifo: s - (exp[l.id] || 0), c, vacio: t === '' };
      if (t !== '' && !(c >= 0 && Number.isInteger(c))) { o.err = 'Escribe un número entero de fardos.'; err++; }
      else if (t === '') err++; else { o.gas = s - c; algo = true; }
      return o;
    });
    const tCnt = C.reduce((a, o) => a + (o.gas || 0), 0);
    const msg: Msg[] = [];
    const faltan = C.filter((o) => o.vacio).length; if (faltan) msg.push(['i', `Falta contar ${faltan} colada${faltan === 1 ? '' : 's'}. Si no ha cambiado, pulsa su número «Por FIFO».`]);
    C.forEach((o) => { if ((o.gas ?? 0) < 0) { msg.push(['b', `${o.l.nombre}: has contado ${o.c} y en la app quedaban ${o.s}. Si es así se apunta un ajuste de +${-(o.gas ?? 0)} f; si ha subido algo del externo, apunta antes el traslado.`]); avisos++; } });
    if (!faltan && !C.some((o) => o.err) && !rel.some((o) => o.err)) {
      if (tCnt !== tRel) {
        avisos++; const yaT = rel.reduce((a, o) => a + (o.p && !o.err ? Math.min(o.yaFa, (o.p as Leido).fa) : 0), 0);
        msg.push(['w', `Las hojas dicen ${tRel} fardos${yaT ? ` nuevos (${tRel + yaT} en total menos ${yaT} que ya se apuntaron en el recuento anterior)` : ''} y el recuento dice que se han gastado ${tCnt}${tCnt > tRel ? `: en las hojas falta${tCnt - tRel === 1 ? ' 1 fardo' : `n ${tCnt - tRel} fardos`}` : `: en las hojas sobra${tRel - tCnt === 1 ? ' 1 fardo' : `n ${tRel - tCnt} fardos`}`}${d.M[k] === 'pend' && tCnt > tRel ? '. Se guarda lo contado y la diferencia queda como fardo pendiente de etiqueta, sin ajuste.' : '. Se guarda lo contado y la diferencia queda como ajuste.'}`]);
      } else if (tRel) msg.push(['ok', `Cuadra: ${tRel} fardo${tRel === 1 ? '' : 's'} en las hojas y en el recuento.`]);
      { const ce = rel.reduce((a, o) => a + (o.cierra || []).reduce((b, r) => b + (r.fa || 0), 0), 0);
        if (ce) msg.push(['ok', `Etiqueta pegada: ${ce === 1 ? 'el fardo pendiente se cierra' : `${ce} fardos pendientes se cierran`} (ya contaba${ce === 1 ? '' : 'n'} como consumo, no se suma otra vez).`]); }
      const usadas = C.filter((o) => (o.gas ?? 0) > 0);
      const fuera = usadas.length > 1 || (usadas.some((o) => (o.gas ?? 0) > (exp[o.l.id] || 0)) && C.some((o) => (exp[o.l.id] || 0) > 0 && (o.gas || 0) < exp[o.l.id]));
      if (usadas.length && fuera) msg.push(['i', `No han seguido el FIFO: se ha gastado de ${usadas.map((o) => `${o.l.nombre} (${o.gas})`).join(', ')}. Se apunta así, en las coladas que han bajado.`]);
    }
    rel.forEach((o) => { if (o.err) msg.push(['b', `${dmy(o.r.f)} ${nombreT(D, o.r.u).toLowerCase()}: ${o.err}`]); });
    out[k] = { n, m, lista, media, rel, tRel, C, tCnt, msg };
  });
  return { out, err, avisos, algo };
}

const motAuto = (A: Mov[]) => (A.some((r) => r.o) && A.some((r) => r.d) ? 'colada' : 'con');
/** El reparto: los fardos nuevos de cada relevo, por orden, a las coladas que han bajado (la más antigua primero); si las hojas dicen
 *  más, lo que sobra va por FIFO; luego cada colada se deja en lo contado con un ajuste. */
export function planRD(D: DatosColadas, S: Record<string, Saldo>, R: Rel[], d: Borrador, C: ReturnType<typeof calcRD>, ahora = new Date()) {
  const recs: Mov[] = [], aj: Mov[] = []; let n0 = 0; const RA = relevoAhora(D, ahora);
  const nuevo = (x: Omit<Mov, 'i' | 'ts' | 'extra'> & { extra?: Record<string, unknown> }): Mov => ({ ...x, i: `tmp${++n0}`, ts: Date.now() + n0, extra: x.extra ?? {} });
  Object.values(C.out).forEach((o) => {
    const cap: Record<string, number> = {}; o.C.forEach((x) => { cap[x.l.id] = Math.max(0, x.gas || 0); }); const asig: Record<string, number> = {};
    const orden = o.C.map((x) => x.l.id);
    o.rel.forEach((rr) => {
      let rem = rr.nuevo; const kk = rr.kNuevo.slice(); if (!rem) return;
      const tomar = (id: string, q: number, lst?: number[], kgT?: number | null, tot?: number) => {
        const pk = (lst || kk).splice(0, q);
        let nota = 'Recuento diario', kg: number | undefined; const extra: Record<string, unknown> = {};
        // fuera de FIFO: se gasta de esta colada quedando fardos de una más antigua
        const iO = orden.indexOf(id); if (iO > 0 && orden.slice(0, iO).some((j) => S[j].fa - (asig[j] || 0) > 0)) nota += ' · Fuera de FIFO';
        if (pk.length === q && q) { extra.pk = pk; kg = Math.round(pk.reduce((a, b) => a + b, 0) * 100) / 100; }
        else if (kgT != null ? kgT : rr.kgT) { kg = Math.round(((kgT != null ? kgT : rr.kgT!) * q) / (tot || rr.nuevo)); nota += ' · kilos totales del relevo'; }
        recs.push(nuevo({ t: 'C', f: rr.r.f, u: rr.r.u, o: id, fa: q, kg, n: nota, extra }));
        asig[id] = (asig[id] || 0) + q; cap[id] = Math.max(0, (cap[id] || 0) - q); rem -= q;
      };
      if (rr.por) { rr.por.forEach((x) => { if (x.nuevo > 0) tomar(x.id, x.nuevo, x.kNuevo.slice(), x.kgT || null, x.nuevo); }); return; }
      for (const id of orden) { if (rem <= 0) break; const q = Math.min(rem, cap[id]); if (q > 0) tomar(id, q); }
      for (const id of orden) { if (rem <= 0) break; const libre = S[id].fa - (asig[id] || 0); const q = Math.min(rem, Math.max(0, libre)); if (q > 0) tomar(id, q); }
      if (rem > 0 && orden.length) tomar(orden[orden.length - 1], rem);
    });
    o.C.forEach((x) => {
      const queda = x.s - (asig[x.l.id] || 0), df = queda - x.c; if (!df) return; const rx = S[x.l.id].rx || S[x.l.id].ratio || 0;
      aj.push(nuevo({ t: 'A', f: RA.f, u: RA.u, fa: Math.abs(df), kg: Math.round(Math.abs(df) * rx), n: `Recuento diario: ${df > 0 ? 'faltan ' : 'sobran '}${Math.abs(df)} f frente a las hojas`,
        ...(df > 0 ? { o: x.l.id } : { d: x.l.id }), extra: { rel: R.map((z) => `${z.f}|${z.u}`) } }));
    });
    {
      const mia = aj.filter((r) => o.C.some((x) => x.l.id === (r.o || r.d))); const mk = d.M[key(o.n, o.m)] || motAuto(mia);
      if (mk === 'pend' && mia.some((r) => r.o)) {
        const j = d.PR[key(o.n, o.m)], rr = R[j != null && R[j] ? j : R.length - 1] || RA;
        mia.forEach((r) => { if (r.o) { recs.push({ ...r, t: 'C', f: rr.f, u: rr.u, n: `Recuento diario${PE_N}`, extra: { pe: 1 } }); aj.splice(aj.indexOf(r), 1); } else r.extra.mot = 'con'; });
      } else mia.forEach((r) => { r.extra.mot = mk === 'pend' ? 'con' : mk; });
    }
  });
  return { recs, aj };
}

const vacio = (): Borrador => ({ R: {}, C: {}, K: {}, M: {}, PR: {} });
const BORRADOR_RD = 'coladas.rdiario.borrador';
export const IR_COBRE = 'coladas.cobre.ir';
export function RecuentoDiario({ D, recargar, alCobre }: { D: DatosColadas; recargar: () => void; alCobre?: () => void }) {
  const { puede } = useSesion();
  const apunta = puede('coladas.apunte.apuntar');
  // lo escrito se guarda en el móvil mientras tanto: si se va a «Ha llegado un camión» y se vuelve, sigue ahí (como la vieja)
  const guardado = (() => { try { return JSON.parse(sessionStorage.getItem(BORRADOR_RD) ?? 'null') as { d: Borrador; nave: string } | null; } catch { return null; } })();
  const [d, setD] = useState<Borrador>(() => guardado?.d ?? vacio());
  const [naveSel, setNaveSel] = useState(guardado?.nave ?? '');
  // la ficha del cobre al guardar una nave (o desde el aviso de lo dejado para luego)
  const [cuPaso, setCuPaso] = useState<{ nave: string; R: Rel[]; sig: string | null; aviso?: boolean } | null>(() => {
    try { const n = sessionStorage.getItem(IR_COBRE); sessionStorage.removeItem(IR_COBRE); const p = n ? cobrePendiente(D).find((x) => x.nave === n) : null;
      return p ? { nave: p.nave, R: p.quedan, sig: null, aviso: true } : null; } catch { return null; } });
  useEffect(() => { try { sessionStorage.setItem(BORRADOR_RD, JSON.stringify({ d, nave: naveSel })); } catch { /* sin almacenamiento */ } }, [d, naveSel]);
  const [pend, setPend] = useState<Mov | null>(null);
  const [parte, setParte] = useState(false);
  const [yendo, setYendo] = useState(false);
  const S = saldos(D);
  const navesL = D.naves.filter((n) => lineas(D).some(([a, m]) => a === n.id && fifoLista(D, a, m, S).length)).map((n) => n.id);
  const nave = navesL.includes(naveSel) ? naveSel : navesL.find((n) => !recuentoHoy(D, n)) || navesL[0] || D.naves[0]?.id || '';
  const R = relevosRD(D, nave);
  const C = calcRD(D, S, nave, R, d);
  let P: ReturnType<typeof planRD> | null = null; try { P = C.err ? null : planRD(D, S, R, d, C); } catch { P = null; }
  const O = Object.values(C.out);
  const ult = ultRecuento(D, nave);
  const cambia = (f: (x: Borrador) => void) => setD((x) => { const y: Borrador = JSON.parse(JSON.stringify(x)); f(y); return y; });
  const relLbl = (r: Rel) => `${NOMDIA[fDate(r.f).getDay()]} ${dmy(r.f)} ${nombreT(D, r.u).toLowerCase()}`;
  const RA = relevoAhora(D);
  const relSub = (r: Rel, j: number) => (r.f === RA.f && r.u === RA.u ? 'hasta ahora' : j === 0 && ult && ult.f === r.f && ult.u === r.u ? 'entera, de la hoja' : '');
  const estado = (o: LineaRD) => { const bad = o.msg.some((z) => z[0] === 'b'), w = o.msg.some((z) => z[0] === 'w'), ok = o.msg.some((z) => z[0] === 'ok'); return { bad, w, ok }; };

  async function guardar() {
    if (C.err || !P) return;
    const res: string[] = [];
    O.forEach((o) => {
      const deL = (id?: string | null) => { const l = D.lotes.find((y) => y.id === id); return l && l.nave === o.n && l.material === o.m; };
      const c = P!.recs.filter((r) => deL(r.o)), a = P!.aj.filter((r) => deL(r.o || r.d));
      const cp = c.filter((r) => r.extra.pe).reduce((s, r) => s + (r.fa ?? 0), 0), ce = o.rel.flatMap((x) => x.cierra || []).filter((r) => D.lotes.find((y) => y.id === r.o)?.material === o.m).reduce((s, r) => s + (r.fa || 0), 0);
      res.push(`${nombreNave(D, o.n)} · ${nombreAl(D, o.m)}: ${c.length ? `${c.reduce((s, r) => s + (r.fa ?? 0), 0)} f de consumo${cp ? ` (${cp} pendiente${cp === 1 ? '' : 's'} de etiqueta)` : ''}` : 'sin consumo nuevo'}${ce ? ` · ${ce} f de etiqueta pegada (ya contaban)` : ''}${a.length ? ` · ajustes: ${a.map((r) => `${r.o ? '−' : '+'}${r.fa} f ${nomLote(D, r.o || r.d)}`).join(', ')}` : ''}`);
    });
    const txt = res.join('\n') + (C.avisos ? '\n\nHay descuadre con las hojas. Se guarda lo que has contado como lo correcto.' : '');
    if (!confirm(`Guardar recuento de ${nombreNave(D, nave)}\n\n${txt}`)) return;
    const todo = P.recs.concat(P.aj);
    const cd = candado(D, todo.map((r) => r.f)); if (cd) return aviso(cd);
    setYendo(true);
    try {
      if (todo.length) { const { error } = await col().from('apuntes').insert(todo.map((r) => aFila(r, D.emp))); if (error) throw error; }
      for (const r of O.flatMap((o) => o.rel.flatMap((x) => x.cierra || []))) if (!(await cierraPend(D, r, 'pegada', 0))) throw new Error('pend');
      const cont: Record<string, number> = {}; O.forEach((o) => o.C.forEach((x) => { cont[x.l.id] = x.c; }));
      const ah = relevoAhora(D);
      const { error } = await col().from('recuentos').insert({ empresa_id: D.emp, centro_id: nave, fecha: ah.f, turno_id: ah.u || null, hora: new Date().toTimeString().slice(0, 5), contado: cont });
      if (error) throw error;
      const falta = navesL.find((n) => n !== nave && !recuentoHoy(D, n));
      aviso(`${nombreNave(D, nave)} guardada${todo.length ? `: ${todo.length} apunte${todo.length === 1 ? '' : 's'}` : ''}${falta ? `. Ahora la ${nombreNave(D, falta)}` : ''}`);
      setD(vacio());
      const Rcu = relevosCobrePaso(D, nave, R);
      if (Rcu.length) setCuPaso({ nave, R: Rcu, sig: falta ?? null }); else if (falta) setNaveSel(falta); else setParte(true);
      recargar();
    } catch { aviso('No se pudo guardar'); }
    setYendo(false);
  }

  const P_ = pendientesEt(D, nave);
  const nOk = O.filter((o) => { const e = estado(o); return e.ok && !e.bad && !e.w; }).length, nW = O.filter((o) => estado(o).w).length, nB = O.filter((o) => estado(o).bad).length, nV = O.filter((o) => o.C.some((x) => x.vacio)).length;
  const barTxt = `${nombreNave(D, nave)} · ${O.length}${O.length === 1 ? ' línea' : ' líneas'}${nOk ? ` · ${nOk} cuadra${nOk === 1 ? '' : 'n'}` : ''}${nW ? ` · ${nW} con descuadre` : ''}${nB ? ` · ${nB} para revisar` : ''}${nV ? ` · ${nV} sin contar` : ''}`;
  if (cuPaso) return <CobrePaso D={D} nave={cuPaso.nave} R={cuPaso.R} sig={cuPaso.sig} aviso={cuPaso.aviso} recargar={recargar}
    alSeguir={() => { const p = cuPaso; setCuPaso(null); if (p.sig) setNaveSel(p.sig); else if (!p.aviso) setParte(true); }} />;
  const pendCu = cobrePendiente(D);
  return (
    <>
      {pendCu.length > 0 && <p className="aviso-linea">Cobre dejado para luego: {pendCu.map((p) => `${nombreNave(D, p.nave)} (${p.quedan.length} relevo${p.quedan.length === 1 ? '' : 's'})`).join(' · ')}{' '}
        {pendCu.map((p) => <button key={p.nave} type="button" className="boton sec peq" onClick={() => setCuPaso({ nave: p.nave, R: p.quedan, sig: null, aviso: true })}>Apuntar {nombreNave(D, p.nave)}</button>)}</p>}
      {navesL.length > 1 && <div className="botones-eleccion" role="group" aria-label="Nave">{navesL.map((n) =>
        <button key={n} type="button" className={'boton peq' + (n === nave ? '' : ' sec')} aria-pressed={n === nave} onClick={() => { setNaveSel(n); }}>{nombreNave(D, n)}{recuentoHoy(D, n) ? ' ✓' : ''}</button>)}</div>}
      <section className="tarjeta-seccion" aria-label="Desde el último recuento">
        <div className="col-hd"><h3>Desde el último recuento · {nombreNave(D, nave)}</h3><span className="nota" style={{ margin: 0 }}>{ult ? `último: ${dmy(ult.f)} ${ult.hora || nombreT(D, ult.u ?? '').toLowerCase()}` : 'primera vez'}</span></div>
        <p className="nota">En cada relevo escribe el total de fardos de la hoja (lo ya apuntado se resta solo) o los kilos de cada fardo separados por comas: «700,769,682». Luego cuenta los fardos de cada colada en nave. Si has subido algo del externo, apunta antes el traslado.</p>
      </section>
      {P_.length > 0 && <section className="tarjeta-seccion" aria-label="Fardos pendientes de etiqueta">
        <div className="col-hd"><h3>Fardos pendientes de etiqueta</h3><span className="chapa pendiente">{P_.reduce((a, r) => a + (r.fa || 0), 0)} f</span></div>
        <p className="nota">Gastados pero sin etiqueta en la hoja. Ya cuentan como consumo. Cuando escribas el total de la hoja de su relevo con la etiqueta ya pegada, se cierran solos; si no, tócalos para cerrarlos.</p>
        <div className="botones-eleccion">{P_.map((r) => { const dd = Math.round((fDate(hoy()).getTime() - fDate(r.f).getTime()) / 864e5);
          return <button key={r.i} type="button" className={'boton sec peq' + (dd > 7 ? ' col-warn' : '')} onClick={() => setPend(r)}>{nomLote(D, r.o)} · {relTxt(D, r)} · {fmt(r.fa)} f{dd > 0 ? ` · hace ${dd}${dd === 1 ? ' día' : ' días'}` : ''}</button>; })}</div>
      </section>}
      {O.length > 1 && <div className="col-rd-resumen">{O.map((o) => { const e = estado(o), vac = o.C.some((x) => x.vacio);
        return <div key={key(o.n, o.m)} className="col-rd-rs"><span className="col-dot" style={{ background: colorAl(D, o.m) }} /><b>{nombreNave(D, o.n)} · {nombreAl(D, o.m)}</b>
          <span className="num">hojas {o.tRel} f · contado {vac ? '—' : `${o.tCnt} f`}</span>
          <span className={'chapa ' + (e.bad ? 'sin-cuadrar' : e.w ? 'pendiente' : e.ok ? 'firmado' : 'sin')}>{e.bad ? 'Revisar' : e.w ? (o.tCnt > o.tRel ? `Faltan ${o.tCnt - o.tRel} f` : `Sobran ${o.tRel - o.tCnt} f`) : e.ok ? 'Cuadra' : vac ? 'Falta contar' : 'Sin datos'}</span></div>; })}</div>}
      {O.length ? O.map((o) => <CardLinea key={key(o.n, o.m)} D={D} S={S} o={o} R={R} d={d} cambia={cambia} relLbl={relLbl} relSub={relSub} plan={P} estado={estado(o)} />)
        : <p className="vacio">No hay coladas en nave.</p>}
      <CobreRD D={D} nave={nave} R={R} alHoja={alCobre} />
      <div className="col-rd-bar">
        <span>{barTxt}</span>
        <button type="button" className="boton sec peq" onClick={() => setParte(true)}>Ver parte</button>
        {apunta && <button type="button" className="boton" disabled={C.err > 0 || !O.length || yendo} onClick={guardar}>Guardar recuento de {nombreNave(D, nave)}</button>}
      </div>
      {pend && <DlgPend D={D} r={pend} alCerrar={() => setPend(null)} recargar={recargar} />}
      {parte && <VentanaTexto D={D} titulo="Parte para compras" texto={textoParteCompras(D)} asunto={`Parte de aluminio ${dmy(hoy())}`} alCerrar={() => setParte(false)} recargar={recargar} />}
    </>
  );
}

function CardLinea({ D, S, o, R, d, cambia, relLbl, relSub, plan, estado }: {
  D: DatosColadas; S: Record<string, Saldo>; o: LineaRD; R: Rel[]; d: Borrador; cambia: (f: (x: Borrador) => void) => void;
  relLbl: (r: Rel) => string; relSub: (r: Rel, j: number) => string; plan: ReturnType<typeof planRD> | null; estado: { bad: boolean; w: boolean; ok: boolean };
}) {
  const k = key(o.n, o.m);
  const info = (x: RelO) => {
    const p = x.p as Leido | null;
    return x.por && !x.err ? `por colada: ${x.porFa} f` : p && !x.err && p.k?.length ? `${p.fa} f · ${fmt(p.k.reduce((a, b) => a + b, 0))} kg` : p && p.kgT ? `≈ ${p.fa} f`
      : p && !x.err && x.yaFa ? `${p.fa} de la hoja − ${x.yaFa} ya apuntados = ${x.nuevo} nuevos` : x.yaFa ? `ya apuntados ${x.yaFa} f` : '';
  };
  // ¿por qué no cuadra?
  const A = plan ? plan.aj.filter((r) => o.C.some((x) => x.l.id === (r.o || r.d))) : [];
  const peP = !!plan && plan.recs.some((r) => r.extra.pe && o.C.some((x) => x.l.id === r.o));
  const verMot = A.length > 0 || peP, falta = peP || A.some((r) => r.o);
  const mot = d.M[k] && (d.M[k] !== 'pend' || falta) ? d.M[k] : motAuto(A);
  const pr = d.PR[k] != null && R[d.PR[k]] ? d.PR[k] : R.length - 1;
  // pesos de cada colada (han bajado varias)
  const usadas = new Set(o.C.filter((x) => (x.gas ?? 0) > 0).map((x) => x.l.id));
  const grupos = R.map((r, j) => {
    const ro = o.rel[j], hay = !!(ro.p && !esErr(ro.p) && (ro.p as Leido).fa > ro.yaFa) || o.lista.some((l) => String(d.K[k]?.[j]?.[l.id] || '').trim());
    const filas = o.lista.filter((l) => { const v = String(d.K[k]?.[j]?.[l.id] || '').trim(); return hay && ((usadas.size > 1 && usadas.has(l.id)) || !!v); });
    return { r, j, filas, ya: ro.ya };
  }).filter((g) => g.filas.length);
  return (
    <section className="tarjeta-seccion col-rd" aria-label={`${nombreNave(D, o.n)} · ${nombreAl(D, o.m)}`}>
      <div className="col-hd"><span className="col-dot" style={{ background: colorAl(D, o.m) }} /><h3>{nombreNave(D, o.n)} · {nombreAl(D, o.m)}</h3>
        <span className={'chapa ' + (estado.bad ? 'sin-cuadrar' : estado.w ? 'pendiente' : estado.ok ? 'firmado' : 'sin')}>{estado.bad ? 'Revisar' : estado.w ? 'Descuadre' : estado.ok ? 'Cuadra' : o.tRel ? `${o.tRel} f` : 'Sin datos'}</span></div>
      <div className="col-rd-2col">
        <div>
          <div className="col-rd-sec">1 · Fardos de cada relevo (total de la hoja)</div>
          {R.map((r, j) => { const x = o.rel[j], sub = relSub(r, j), quien = quienTxt(D, r.f, o.n, r.u);
            return <label key={j} className="col-rd-rel"><span className="col-rd-rl">{relLbl(r)}{sub && <small> ({sub})</small>}{quien && <small className="col-rd-quien"> · {quien}</small>}</span>
              <input className="num" type="text" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={x.yaFa ? String(x.yaFa) : '0'} value={d.R[k]?.[j] ?? ''}
                aria-label={`Fardos ${relLbl(r)} ${nombreNave(D, o.n)} ${nombreAl(D, o.m)}`} onChange={(e) => cambia((y) => { (y.R[k] ??= {})[j] = e.target.value; })} />
              <span className={'col-rd-ya' + (x.err ? ' mal' : '')}>{info(x)}</span></label>; })}
          <div className="col-rd-tot"><span>Nuevos según las hojas</span><b className="num">{o.tRel} f</b></div>
        </div>
        <div>
          <div className="col-rd-sec">2 · Fardos que cuentas ahora en nave</div>
          <div className="col-rd-col hdr"><span>Colada</span><span>Por FIFO</span><span>Contados</span><span>Gasto</span></div>
          {o.C.map((x) => <div key={x.l.id} className="col-rd-col">
            <span className="col-rd-n"><b>{x.l.nombre}</b><small> · en la app {fmt(S[x.l.id].fa)} f</small></span>
            <button type="button" className="boton sec peq num" title="Poner este número en «Contados»" aria-label={`Por FIFO ${x.l.nombre}: ${x.fifo}`} onClick={() => cambia((y) => { y.C[x.l.id] = String(x.fifo); })}>{x.fifo}</button>
            <input className={'num' + (x.err || (x.gas ?? 0) < 0 ? ' mal' : '')} type="text" inputMode="numeric" autoComplete="off" value={d.C[x.l.id] ?? ''} aria-label={`Fardos contados de ${x.l.nombre}`}
              onChange={(e) => cambia((y) => { y.C[x.l.id] = e.target.value; })} />
            <span className={'num col-rd-gas' + ((x.gas ?? 0) < 0 ? ' mal' : '')}>{x.gas == null ? '' : x.gas > 0 ? `−${x.gas}` : x.gas < 0 ? `+${-x.gas}` : '0'}</span>
          </div>)}
          <div className="col-rd-tot"><span>Gastado según el recuento</span><b className="num">{o.C.some((x) => x.vacio) ? '—' : `${o.tCnt} f`}</b></div>
        </div>
      </div>
      {grupos.length > 0 && <div className="col-rd-var">
        <div className="col-rd-sec">3 · Pesos de cada colada (han bajado varias)</div>
        <p className="nota" style={{ margin: 0 }}>Opcional. Para que cada peso vaya a su colada, escribe en cada relevo los kilos de los fardos de cada una («700,769») o solo sus fardos. Si lo dejas vacío, los pesos de la casilla del relevo se reparten empezando por la más antigua.</p>
        {grupos.map((g) => <div key={g.j} className="col-rd-vg"><div className="col-rd-rl">{relLbl(g.r)}</div>
          {g.filas.map((l) => { const v = String(d.K[k]?.[g.j]?.[l.id] || '').trim(), yl = g.ya.filter((x) => x.o === l.id).reduce((a, x) => a + (x.fa || 0), 0);
            const q = v ? leerRD(v, mediaCol(S[l.id])) : null;
            return <div key={l.id} className="col-rd-vf"><span className="col-rd-n">{l.nombre}</span>
              <input className="num" type="text" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={yl ? String(yl) : ''} value={d.K[k]?.[g.j]?.[l.id] ?? ''}
                aria-label={`Pesos de ${l.nombre} en ${relLbl(g.r)}`} onChange={(e) => cambia((y) => { ((y.K[k] ??= {})[g.j] ??= {})[l.id] = e.target.value; })} />
              <span className="col-rd-ya">{q && !esErr(q) ? (q.k.length ? `${q.fa} f · ${fmt(q.k.reduce((a, b) => a + b, 0))} kg` : `${q.fa} f`) : yl ? `ya ${yl} f` : ''}</span></div>; })}
        </div>)}
      </div>}
      <AccionesRD D={D} S={S} n={o.n} m={o.m} />
      {o.msg.map(([t, x], i) => <p key={i} className={t === 'i' ? 'nota' : t === 'ok' ? 'aviso-linea ok' : t === 'w' ? 'aviso-linea' : 'aviso-linea mal'}>{x}</p>)}
      {verMot && <div className="col-rd-mot">
        <label className="campo"><span>¿Por qué no cuadra?</span>
          <select value={mot} aria-label="Motivo del ajuste" onChange={(e) => cambia((y) => { y.M[k] = e.target.value; })}>
            <option value="con">Las hojas apuntaron mal el consumo (cuenta como consumo)</option>
            <option value="colada">Se apuntó en otra colada (el total no cambia)</option>
            <option value="ent">Error en una entrada (camión)</option>
            <option value="nose">No se sabe</option>
            {falta && <option value="pend">Falta la etiqueta en la hoja (queda pendiente)</option>}
          </select></label>
        {mot === 'pend' && <label className="campo"><span>¿En qué relevo se gastó? (en su hoja pegarán la etiqueta)</span>
          <select value={String(pr)} aria-label="Relevo en que se gastó" onChange={(e) => cambia((y) => { y.PR[k] = +e.target.value; })}>{R.map((r, j) => <option key={j} value={String(j)}>{relLbl(r)}</option>)}</select></label>}
      </div>}
    </section>
  );
}

export function DlgPend({ D, r, alCerrar, recargar }: { D: DatosColadas; r: Mov; alCerrar: () => void; recargar: () => void }) {
  const l = D.lotes.find((x) => x.id === r.o);
  const [kg, setKg] = useState('');
  const [yendo, setYendo] = useState(false);
  async function va(como: 'pegada' | 'perdida') {
    const k = Number(String(kg).replace(',', '.'));
    if (como === 'pegada' && kg.trim() && !(k > 0)) return aviso('Los kilos no son un número');
    setYendo(true);
    if (await cierraPend(D, r, como, como === 'pegada' ? k : 0)) { aviso(como === 'perdida' ? 'Cerrado: etiqueta perdida' : 'Cerrado: etiqueta pegada'); alCerrar(); recargar(); } else setYendo(false);
  }
  return (
    <Ventana titulo="Fardo pendiente de etiqueta" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton sec" disabled={yendo} onClick={() => va('perdida')}>Etiqueta perdida</button>
      <button type="button" className="boton" disabled={yendo} onClick={() => va('pegada')}>Etiqueta pegada</button></>}>
      <p className="nota">{l?.nombre || '?'} · {nombreNave(D, l?.nave)} · {relTxt(D, r)} · {fmt(r.fa || 0)} f{r.kg ? ` · ${fmt(r.kg)} kg (peso medio)` : ''}</p>
      <p className="nota">Ya cuenta como consumo de ese relevo. Si ya han pegado la etiqueta en la hoja, ciérralo (y si quieres, pon los kilos de la etiqueta). Si la etiqueta se ha perdido, ciérralo como perdida: se queda con el peso medio.</p>
      <label className="campo"><span>Kilos de la etiqueta</span><input className="num" type="text" inputMode="decimal" placeholder="Opcional: kilos de la etiqueta" value={kg} onChange={(e) => setKg(e.target.value)} /></label>
    </Ventana>
  );
}

/** ¿Hay fardos que no salen en la lista? Lo que ha subido del externo (de esa nave y aleación) o un camión que ha llegado. */
function AccionesRD({ D, S, n, m }: { D: DatosColadas; S: Record<string, Saldo>; n: string; m: string }) {
  const { puede } = useSesion();
  const [subida, setSubida] = useState(false);
  if (!puede('coladas.apunte.apuntar')) return null;
  const ext = D.lotes.filter((l) => l.nave === n && l.material === m && l.donde === 'externo' && S[l.id] && S[l.id].fa > 0).sort((a, b) => (a.entrada || '').localeCompare(b.entrada || ''));
  const [elegir, setElegir] = useState(false);
  const cam = pendientesPlan(D).filter((x) => x.k === key(n, m) && x.f <= sumarDias(hoy(), 1));
  const ir = (x: PlanEnt | null) => {
    const ps = x ? [...new Set(D.planCam.filter((c) => c.mes === x.f.slice(0, 7) && c.m === m).map((c) => c.p))] : [];
    try { sessionStorage.setItem(IR_ENTRADA, JSON.stringify({ fecha: hoy(), nave: n, mat: m, donde: 'nave', volver: 'rdiario', ...(x ? { fardos: String(x.fa), prov: x.p || (ps.length === 1 ? ps[0] : ''), plan: x.id } : {}) })); } catch { /* sin almacenamiento */ }
    location.hash = '#/m/coladas/entrada';
  };
  const camion = () => { if (cam.length) setElegir(true); else ir(null); };
  return (
    <div className="col-rd-acc"><span className="nota" style={{ margin: 0 }}>¿Hay fardos que no salen en la lista?</span>
      {ext.length > 0 && <button type="button" className="boton sec peq" onClick={() => setSubida(true)}>Ha subido del externo ({ext.length})</button>}
      <button type="button" className="boton sec peq" onClick={camion}>Ha llegado un camión{cam.length ? ` (${cam.length} previsto${cam.length === 1 ? '' : 's'})` : ''}</button>
      {elegir && <Ventana titulo={`¿Qué camión ha llegado? · ${nombreNave(D, n)} · ${nombreAl(D, m)}`} alCerrar={() => setElegir(false)} pie={<button type="button" className="boton sec" onClick={() => setElegir(false)}>Cancelar</button>}>
        {cam.map((x) => <button key={x.id} type="button" className="col-ym" onClick={() => ir(x)}><b>{D.proveedores.find((p) => p.id === x.p)?.nombre || 'Proveedor sin poner'} · {fmt(x.fa)} f</b>
          <span className="nota" style={{ margin: 0 }}>previsto el {diaSemC(x.f)} {dmy(x.f)}{x.f < hoy() ? ' · con retraso' : ''}</span></button>)}
        <button type="button" className="col-ym" onClick={() => ir(null)}><b>Otro camión</b><span className="nota" style={{ margin: 0 }}>no estaba en el calendario</span></button>
        <p className="nota">Se abre la entrada ya rellena: pon el número de colada y los kilos del albarán. Al guardar vuelves al recuento.</p>
      </Ventana>}
      {subida && <SubidaRD D={D} S={S} n={n} m={m} ext={ext} alCerrar={() => setSubida(false)} />}
    </div>
  );
}
function SubidaRD({ D, S, n, m, ext, alCerrar }: { D: DatosColadas; S: Record<string, Saldo>; n: string; m: string; ext: Lote[]; alCerrar: () => void }) {
  const [st, setSt] = useState({ id: ext[0].id, modo: 'entera', n: '' });
  const [yendo, setYendo] = useState(false);
  const b = S[st.id], l = ext.find((x) => x.id === st.id)!;
  async function ok() {
    const nf = st.modo === 'entera' ? b.fa : parseInt(st.n, 10);
    if (!(nf > 0)) return aviso('Pon cuántos fardos han subido');
    if (nf > b.fa) return aviso(`En el externo solo hay ${fmt(b.fa)} fardos`);
    setYendo(true);
    try { await subirExterno(D, l, b, nf); aviso(`${fmt(nf)} f de ${l.nombre} subidos a ${nombreNave(D, n)}: ya salen en el recuento`); alCerrar(); window.dispatchEvent(new Event('coladas-recargar')); }
    catch { aviso('No se pudo guardar'); setYendo(false); }
  }
  return (
    <Ventana titulo={`Ha subido del externo · ${nombreNave(D, n)} · ${nombreAl(D, m)}`} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={yendo} onClick={ok}>Apuntar subida</button></>}>
      <p className="nota">Solo salen las coladas del externo de esta nave y aleación.</p>
      <div className="botones-eleccion">{ext.map((x, i) => <button key={x.id} type="button" className={'boton peq' + (st.id === x.id ? '' : ' sec')} aria-pressed={st.id === x.id} onClick={() => setSt({ ...st, id: x.id })}>
        {x.nombre} · {fmt(S[x.id].fa)} f{i === 0 ? ' · la más antigua' : ''}</button>)}</div>
      <div className="botones-eleccion" role="group" aria-label="Cuánto ha subido">{[['entera', `Entera (${fmt(b.fa)} f)`], ['parte', 'Solo una parte']].map(([v, t]) =>
        <button key={v} type="button" className={'boton peq' + (st.modo === v ? '' : ' sec')} aria-pressed={st.modo === v} onClick={() => setSt({ ...st, modo: v })}>{t}</button>)}</div>
      {st.modo === 'parte' && <label className="campo"><span>Fardos que han subido</span><input className="num" inputMode="numeric" value={st.n} onChange={(e) => setSt({ ...st, n: e.target.value })} /></label>}
      {ext[0].id !== st.id && <p className="aviso-linea">Por FIFO tocaría subir antes {ext[0].nombre}.</p>}
    </Ventana>
  );
}
