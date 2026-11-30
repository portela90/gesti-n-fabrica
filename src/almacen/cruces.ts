// Cruces con el aluminio de Coladas (decidido por Cristian el 30/11; las preguntas de la vieja 11c-buscador-fichas-y-cruces.js «pisttn»,
// «gastotn» y las de horneros de 03d-horneros.js «tolvas», «pist» y «aver»). Se contestan aquí, en el Almacén, con lo que Coladas deja en el
// núcleo: los kilos gastados por nave y mes (nucleo.produccion) y quién estaba en cada relevo (nucleo.relevos_personas).
// No toca la base de datos: recibe los datos y devuelve las cuentas.
import { nombreDe, plano, type Catalogo } from './datos';
import type { Apunte } from './investigar';
import type { DatosPistones } from './pistones';
import { esTolva, type ConfRecambios } from './recambios';

export interface Prod { periodo: string; centro_id: string | null; activo_id: string | null; kg: number }
export interface RelevoP { fecha: string; centro_id: string; turno_id: string; puesto: 'carga' | 'cuchara'; personas: string[] }
export interface Turno { id: string; nombre: string }

const naveMaq = (c: Catalogo, maq: string | null | undefined) => (maq ? c.maquinas.find((m) => m.id === maq)?.centro_id ?? null : null);
const finMes = (m: string) => { const [a, n] = m.split('-').map(Number); return new Date(a, n, 0).toLocaleDateString('sv-SE'); };

/** Los últimos n meses (el actual el último), como «2026-11». */
export function mesesAtras(hoyF: string, n: number) {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) { const d = new Date(+hoyF.slice(0, 4), +hoyF.slice(5, 7) - 1 - i, 1); out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  return out;
}

export interface FilaTn { mes: string; nave: string; t: number; np: number; ep: number; er: number; es: number }
/**
 * Por tonelada de aluminio, por mes y nave: pistones cambiados (y su €), reparaciones de eje y el resto de consumibles, entre las toneladas
 * que Coladas dice que se gastaron en esa nave. El aluminio va por nave (no por máquina), así que el cruce es por nave.
 */
export function porTonelada(c: Catalogo, A: Apunte[], prod: Prod[], meses: string[], hoyF: string): FilaTn[] {
  const L: FilaTn[] = [];
  meses.forEach((m) => {
    const d0 = `${m}-01`, d1 = finMes(m) < hoyF ? finMes(m) : hoyF;
    c.centros.filter((n) => !n.baja).forEach((n) => {
      const kg = prod.filter((p) => p.periodo === `mes:${m}` && p.centro_id === n.id && !p.activo_id).reduce((s, p) => s + Number(p.kg), 0);
      const en = A.filter((e) => e.fecha >= d0 && e.fecha <= d1 && (naveMaq(c, e.maq) ?? e.centro) === n.id);
      const f: FilaTn = { mes: m, nave: n.nombre, t: kg / 1000, np: 0, ep: 0, er: 0, es: 0 };
      en.forEach((e) => { if (e.k === 'p') { f.np += e.cant; f.ep += e.eur; } else if (e.k === 'r') f.er += e.eur; else f.es += e.eur; });
      if (f.t || f.np || f.ep || f.er || f.es) L.push(f);
    });
  });
  return L;
}

export type Que = 'tol' | 'pis' | 'rot';
export const QUE: Record<Que, string> = { tol: 'cambios de tolva', pis: 'cambios de pistón', rot: 'pistones rotos o agarrotados' };
export interface FilaH { id: string; nombre: string; rel: number; seg: number; dia: number; por10: number }

/**
 * Por hornero (carga o cuchara): cambios de tolva, de pistón o pistones rotos de las máquinas de la nave, por cada 10 relevos trabajados.
 * «Seguros»: el apunte dice su relevo y cuenta para quien estaba en él. «Del día»: no dice el relevo y cuenta para todos los de ese día en
 * esa nave (aproximado, como la vieja). El relevo del Almacén se busca por el nombre del turno.
 */
export function porHornero(c: Catalogo, P: DatosPistones | null, conf: ConfRecambios, rel: RelevoP[], turnos: Turno[], d0: string, d1: string,
  que: Que, puesto: 'carga' | 'cuchara', nave: string | null): FilaH[] {
  const R = rel.filter((r) => r.puesto === puesto && r.fecha >= d0 && r.fecha <= d1 && (!nave || r.centro_id === nave));
  const S = new Map<string, FilaH>();
  const fila = (id: string) => { let x = S.get(id); if (!x) { x = { id, nombre: nombreDe(c.personas, id) || 'Sin nombre', rel: 0, seg: 0, dia: 0, por10: 0 }; S.set(id, x); } return x; };
  R.forEach((r) => r.personas.forEach((id) => { fila(id).rel++; }));
  const turnoDe = (relevo: unknown) => (relevo ? turnos.find((t) => plano(t.nombre) === plano(relevo))?.id ?? null : null);
  const ev: { fecha: string; nave: string | null; turno: string | null; n: number }[] = [];
  if (que === 'tol') c.movs.forEach((m) => {
    if (m.tipo !== 'salida' || m.perdida || m.fecha < d0 || m.fecha > d1) return;
    const a = c.articulos.find((x) => x.id === m.articulo_id); if (!a || !esTolva(c, conf, a)) return;
    ev.push({ fecha: m.fecha, nave: naveMaq(c, m.activos?.[0]) ?? m.centro_id, turno: turnoDe(m.extra?.relevo), n: Number(m.cantidad) || 1 });
  });
  else (P?.cambios ?? []).forEach((x) => {
    if (x.fecha < d0 || x.fecha > d1) return;
    if (que === 'rot' && !/rotur|rot[oa]|rompe|agarrot/i.test(x.motivo ?? '')) return;
    ev.push({ fecha: x.fecha, nave: naveMaq(c, x.activo_id), turno: turnoDe(x.relevo), n: x.cantidad || 1 });
  });
  ev.forEach((e) => {
    if (!e.nave || (nave && e.nave !== nave)) return;
    const del = R.filter((r) => r.fecha === e.fecha && r.centro_id === e.nave);
    const suyo = e.turno ? del.find((r) => r.turno_id === e.turno) : null;
    if (suyo) suyo.personas.forEach((id) => { fila(id).seg += e.n; });
    else if (!e.turno) [...new Set(del.flatMap((r) => r.personas))].forEach((id) => { fila(id).dia += e.n; });
  });
  return [...S.values()].filter((x) => x.rel > 0).map((x) => ({ ...x, por10: Math.round(((x.seg + x.dia) / x.rel) * 100) / 10 }))
    .sort((a, b) => b.por10 - a.por10 || a.nombre.localeCompare(b.nombre, 'es'));
}
/** La media de todos, por cada 10 relevos. */
export const media10 = (L: FilaH[]) => { const r = L.reduce((s, x) => s + x.rel, 0); return r ? Math.round((L.reduce((s, x) => s + x.seg + x.dia, 0) / r) * 100) / 10 : 0; };
