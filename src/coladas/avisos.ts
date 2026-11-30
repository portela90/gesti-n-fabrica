// Coladas, tanda 6b: la campana de avisos y las reglas automáticas (como la vieja, 06h-reglas.js y campanaCol de 10-generador…).
// Lo que se puede mirar en las reglas sale de los datos (naves y aleaciones son filas); las reglas son el ajuste «reglas».
import type { AvisoCampana, FiltroRegla, ItemRegla, Metrica, Periodo, Regla } from '../componentes/Reglas';
import { evaluar } from '../componentes/Reglas';
import { bloques, fifoLista, fmt, hoy, key, kgAp, lineas, mesCerrado, mesDe, nombreAl, nombreLinea, nombreNave, nomMes, saldos, type DatosColadas } from './datos';
import { huecos } from './dia';
import { recuentoHoy } from './Parte';
import { incidAbiertas } from './Incidencias';

/** Ir a una pestaña de Coladas y, dentro, a una de sus ventanas (la pestaña la lee al abrirse con leerIr). */
export function irA(tab: string, vista?: string) {
  try { if (vista) sessionStorage.setItem(`coladas.${tab}.ir`, vista); } catch { /* sin almacenamiento */ }
  location.hash = `#/m/coladas/${tab}`;
  window.dispatchEvent(new Event('coladas-ir'));
}
export function leerIr(tab: string): string {
  try { const v = sessionStorage.getItem(`coladas.${tab}.ir`) ?? ''; sessionStorage.removeItem(`coladas.${tab}.ir`); return v; } catch { return ''; }
}

export const sinAlbaran = (D: DatosColadas) => D.movs.filter((r) => r.t === 'E' && r.sa && !r.h && D.lotes.some((l) => l.id === r.d));
const mesAnterior = (m: string) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

// ---------- reglas: qué se puede mirar ----------
const blOk = (f: Record<string, string>, n: string, m: string) => (!f.nave || n === f.nave) && (!f.mat || m === f.mat);
/** Kilos por nave y aleación de un tipo de apunte (C consumo, E entrada, A ajuste) entre dos fechas. */
function kgPorBloque(D: DatosColadas, t: 'C' | 'E' | 'A', d0: string | null, d1: string) {
  const S = saldos(D), G: Record<string, { nave: string; mat: string; kg: number }> = {};
  D.movs.forEach((r) => {
    if (r.h || r.t !== t || !r.f || (d0 && r.f < d0) || r.f > d1) return;
    const l = D.lotes.find((x) => x.id === (r.o || r.d)), nv = l ? l.nave : r.nv, ml = l ? l.material : r.ml; if (!nv || !ml) return;
    const k = key(nv, ml); (G[k] ??= { nave: nv, mat: ml, kg: 0 }).kg += Math.abs(kgAp(r, S) || 0);
  });
  return Object.values(G);
}
export function filtrosColadas(D: DatosColadas): Record<string, FiltroRegla> {
  return {
    nave: { e: 'Nave', todos: 'Todas', opts: () => D.naves.map((n) => [n.id, n.nombre]), txt: (v) => ` en ${nombreNave(D, v)}` },
    mat: { e: 'Aleación', todos: 'Todas', opts: () => D.aleaciones.filter((a) => !a.baja).map((a) => [a.id, a.nombre]), txt: (v) => ` de ${nombreAl(D, v)}` },
  };
}
export function metricasColadas(D: DatosColadas): Record<string, Metrica> {
  const B = () => Object.values(bloques(D).B);
  const porBloque = (t: 'C' | 'E' | 'A', tab: string, vista?: string) => (f: Record<string, string>, P: { d0: string | null; d1: string }): ItemRegla[] =>
    kgPorBloque(D, t, P.d0, P.d1).filter((b) => blOk(f, b.nave, b.mat)).map((b) => ({ nom: nombreLinea(D, b.nave, b.mat), v: Math.round(b.kg), btn: 'Ver', ir: () => irA(tab, vista) }));
  const per: Periodo[] = ['7d', 'hoy', '30d', 'mes', 'mesant'];
  return {
    dias_material: { g: 'Stock', e: 'Días de material en la nave', d: 'Para cuántos días llega lo que hay en la nave, al ritmo de consumo de estos días.', s: 'los días de material que quedan', pl: true,
      t: 'días de material', u: 'días', f: ['nave', 'mat'], cada: ' en alguna nave', cadaF: 'nave', op: '<', def: 5,
      calc: (f) => B().filter((b) => b.dias != null && blOk(f, b.nave, b.mat)).map((b) => ({ nom: nombreLinea(D, b.nave, b.mat), v: b.dias!, btn: 'Ver stock', ir: () => irA('stock') })) },
    fardos_nave: { g: 'Stock', e: 'Fardos en la nave', s: 'los fardos que hay en la nave', pl: true, t: 'fardos en la nave', u: 'fardos', f: ['nave', 'mat'], cada: ' en alguna nave', cadaF: 'nave', op: '<', def: 20,
      calc: (f) => B().filter((b) => blOk(f, b.nave, b.mat)).map((b) => ({ nom: nombreLinea(D, b.nave, b.mat), v: Math.round(b.faN), btn: 'Ver stock', ir: () => irA('stock') })) },
    stock_kg: { g: 'Stock', e: 'Kilos en stock (nave y fuera)', s: 'los kilos en stock', pl: true, t: 'kilos en stock', u: 'kg', f: ['nave', 'mat'], cada: ' en alguna nave', cadaF: 'nave', op: '<', def: 20000,
      calc: (f) => B().filter((b) => blOk(f, b.nave, b.mat)).map((b) => ({ nom: nombreLinea(D, b.nave, b.mat), v: Math.round(b.kg), det: `${fmt(b.kgN)} kg en la nave y ${fmt(b.kgE)} kg fuera`, btn: 'Ver stock', ir: () => irA('stock') })) },
    consumo_kg: { g: 'Movimientos', e: 'Kilos consumidos', s: 'lo consumido', t: 'consumido', u: 'kg', f: ['nave', 'mat'], cada: ' en alguna nave', cadaF: 'nave', per, op: '>', def: 30000, calc: porBloque('C', 'consumo', 'mes') },
    entradas_kg: { g: 'Movimientos', e: 'Kilos que han entrado', s: 'lo que ha entrado', t: 'ha entrado', u: 'kg', f: ['nave', 'mat'], cada: ' en alguna nave', cadaF: 'nave', per: ['mes', '7d', '30d', 'mesant', 'hoy'], op: '<', def: 50000, calc: porBloque('E', 'entrada') },
    ajustes_kg: { g: 'Movimientos', e: 'Kilos de ajustes', d: 'Suma de los ajustes de stock (en positivo o en negativo).', s: 'los kilos ajustados', pl: true, t: 'kilos ajustados', u: 'kg', f: ['nave', 'mat'], cada: ' en alguna nave', cadaF: 'nave',
      per: ['mes', '7d', '30d', 'mesant'], op: '>', def: 1000, calc: porBloque('A', 'informes', 'mov') },
    relevos_sin: { g: 'Pendientes', e: 'Relevos sin consumo apuntado', d: 'De las dos últimas semanas.', s: 'el número de relevos sin apuntar', t: 'relevos sin apuntar', u: 'relevos', op: '>', def: 0,
      calc: () => [{ v: huecos(D).reduce((s, d) => s + d.falta.length, 0), btn: 'Ver huecos', ir: () => irA('consumo', 'huecos') }] },
    sin_albaran: { g: 'Pendientes', e: 'Entradas sin albarán', s: 'el número de entradas sin albarán', t: 'entradas sin albarán', u: 'entradas', op: '>', def: 0,
      calc: () => [{ v: sinAlbaran(D).length, btn: 'Ver entradas', ir: () => irA('entrada') }] },
    incid_abiertas: { g: 'Pendientes', e: 'Incidencias de proveedor abiertas', s: 'el número de incidencias abiertas', t: 'incidencias abiertas', u: 'incidencias', op: '>', def: 0,
      calc: () => [{ v: incidAbiertas(D), btn: 'Ver', ir: () => irA('informes', 'incid') }] },
  };
}
export const EJEMPLOS: { nom: string; r: Partial<Regla> }[] = [
  { nom: 'Quedan menos de 3 días de material', r: { m: 'dias_material', op: '<', n: 3, niv: 'bad' } },
  { nom: 'Menos de 20 fardos en la nave', r: { m: 'fardos_nave', op: '<', n: 20 } },
  { nom: 'Consumo de la semana de más de 30.000 kg', r: { m: 'consumo_kg', p: '7d', op: '>', n: 30000, niv: 'info' } },
  { nom: 'Han entrado menos de 50.000 kg este mes', r: { m: 'entradas_kg', p: 'mes', op: '<', n: 50000, niv: 'info' } },
  { nom: 'Ajustes de más de 1.000 kg en el mes', r: { m: 'ajustes_kg', p: 'mes', op: '>', n: 1000 } },
  { nom: 'Algún relevo sin consumo apuntado', r: { m: 'relevos_sin', op: '>', n: 0 } },
];

// ---------- la campana ----------
/** Todo lo pendiente de Coladas (como campanaCol de la vieja). porAprobar: los ajustes grandes sin visto bueno (null = no se miran). */
export function avisosColadas(D: DatosColadas, porAprobar: number | null, ahora = new Date()): AvisoCampana[] {
  const L: AvisoCampana[] = [];
  Object.values(bloques(D).B).forEach((b) => {
    if (b.dias != null && b.dias <= 5) L.push({ niv: b.dias <= 2 ? 'bad' : 'warn', t: `Queda material para ${b.dias} ${b.dias === 1 ? 'día' : 'días'} en ${nombreLinea(D, b.nave, b.mat)}`,
      d: `${fmt(b.fa)} fardos · ${fmt(b.kg)} kg`, ir: () => irA('stock') });
  });
  const nh = huecos(D).reduce((s, d) => s + d.falta.length, 0);
  if (nh) L.push({ niv: 'bad', t: `${nh} ${nh === 1 ? 'relevo sin consumo apuntado' : 'relevos sin consumo apuntado'}`, d: 'Últimas dos semanas', ir: () => irA('consumo', 'huecos') });
  const sa = sinAlbaran(D).length;
  if (sa) L.push({ niv: 'warn', t: `${sa} ${sa === 1 ? 'entrada sin albarán' : 'entradas sin albarán'}`, d: 'Pendientes de completar', ir: () => irA('entrada') });
  const mp = mesAnterior(mesDe(hoy()));
  if (D.movs.some((r) => !r.h && r.f?.startsWith(mp)) && !mesCerrado(D, mp))
    L.push({ niv: 'warn', t: `Cierra ${nomMes(mp)} con el candado`, d: 'Para que no se cambien los apuntes de ese mes', ir: () => irA('informes', 'cierre') });
  const ni = incidAbiertas(D);
  if (ni) L.push({ niv: 'warn', t: `${ni} ${ni === 1 ? 'incidencia de proveedor abierta' : 'incidencias de proveedor abiertas'}`, ir: () => irA('informes', 'incid') });
  if (porAprobar) L.push({ niv: 'warn', t: `${porAprobar} ${porAprobar === 1 ? 'ajuste por aprobar' : 'ajustes por aprobar'}`, d: 'Piden tu visto bueno', ir: () => irA('informes', 'aprob') });
  const S = saldos(D);
  const nf = D.naves.filter((n) => lineas(D).some(([a, m]) => a === n.id && fifoLista(D, a, m, S).length) && !recuentoHoy(D, n.id));
  if (nf.length && ahora.getHours() >= 7) L.push({ niv: 'info', t: `Recuento diario sin hacer hoy: ${nf.map((n) => n.nombre).join(' y ')}`, ir: () => irA('consumo', 'rdiario') });
  evaluar(metricasColadas(D), D.reglas, hoy()).forEach((x) => L.push({ niv: x.niv, t: x.t, d: x.d, ir: x.ir }));
  return L;
}
