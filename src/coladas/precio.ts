// Coladas: los precios del aluminio, como la vieja (07 precioDe, precioMedio, pedidoDe, eurKg, deKg). Se meten y se ven en €/kg; se guardan
// en €/tonelada. Un mes sin precio para un proveedor usa el del último mes anterior que lo tenga; si no, el general de esa aleación.
import { numES, type DatosColadas } from './datos';
import type { InformeMes } from './informe';

export function precioDe(D: DatosColadas, mes: string, prov: string | null | undefined, mat: string): { v: number; m: string | null } {
  const P = D.precios.filter((x) => x.mes <= mes && x.mat === mat).sort((a, b) => b.mes.localeCompare(a.mes));
  if (prov) { const x = P.find((p) => p.prov === prov); if (x) return { v: x.eur, m: x.mes }; }
  const g = P.find((p) => p.prov === null); if (g) return { v: g.eur, m: g.mes };
  return { v: 0, m: null };
}
/** El precio propio de ese mes (sin buscar en los anteriores). */
export const precioPropio = (D: DatosColadas, mes: string, prov: string | null, mat: string) => D.precios.find((x) => x.mes === mes && x.prov === prov && x.mat === mat)?.eur ?? 0;
/** Las entradas de un mes (también las anteriores a la app) con su proveedor. */
export const entradasMes = (D: DatosColadas, mes: string) => D.movs.filter((r) => r.t === 'E' && r.f && r.f.slice(0, 7) === mes).map((r) => {
  const l = D.lotes.find((x) => x.id === r.d);
  return { r, prov: l?.proveedor_id || r.p || null, mat: l ? l.material : r.ml || '', kg: typeof r.kg === 'number' ? r.kg : 0 };
});
/** El precio del mes para valorar el cierre: la media de lo que ha entrado (cada camión a su precio); si no entró nada, la de la tarifa. */
export function precioMedio(D: DatosColadas, mes: string, mat: string) {
  let k = 0, e = 0, n = 0, sin = 0;
  entradasMes(D, mes).filter((x) => x.mat === mat).forEach((x) => { const p = precioDe(D, mes, x.prov, mat).v; if (p > 0 && x.kg > 0) { k += x.kg; e += x.kg * p; n++; } else sin++; });
  if (k > 0) return { v: e / k, fuente: 'entradas' as const, n, sin };
  const ps = D.provAlu.map((p) => precioDe(D, mes, p, mat).v).filter((v) => v > 0);
  if (ps.length) return { v: ps.reduce((a, b) => a + b, 0) / ps.length, fuente: 'tarifa' as const, n: ps.length, sin };
  return { v: 0, fuente: '' as const, n: 0, sin };
}
export const pedidoDe = (D: DatosColadas, mes: string, prov?: string | null) => (prov ? D.pedidos.find((x) => x.mes === mes && x.prov === prov)?.numero ?? '' : '');
export const eur = (n: number) => `${(Math.round((n || 0) * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** 2787,5 €/t → «2,7875» (€/kg). */
export const eurKg = (v: number) => (v / 1000).toLocaleString('es-ES', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
export const kgTxt = (v: number) => (v ? (Math.round(v * 10) / 10000).toLocaleString('es-ES', { minimumFractionDigits: 3, maximumFractionDigits: 4, useGrouping: false }) : '');
/** Lo que se escribe en €/kg → €/t para guardar (si alguien pone el de la tonelada, más de 100, se entiende como €/t). */
export const deKg = (t: string) => { const v = numES(t); if (!(v > 0)) return v; return Math.round((v > 100 ? v : v * 1000) * 100) / 100; };
/** Los proveedores de aluminio, por nombre. */
export const provsAlu = (D: DatosColadas) => D.proveedores.filter((p) => D.provAlu.includes(p.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

/** La valoración del cierre: todo al precio del mes de cada aleación; y cada entrada a su precio de proveedor. */
export function valoracion(D: DatosColadas, I: InformeMes) {
  const precio: Record<string, ReturnType<typeof precioMedio>> = {};
  D.aleaciones.forEach((a) => { precio[a.id] = precioMedio(D, I.m, a.id); });
  const filas = I.filas.map((x) => { const pv = precio[x.mat]?.v ?? 0, e = (o: { kg: number }) => (o.kg / 1000) * pv;
    return { x, ini: e(x.ini), ent: e(x.ent), con: e(x.con), aju: e(x.aju), fin: e(x.fin), finN: (x.fin.kgN / 1000) * pv, finE: (x.fin.kgE / 1000) * pv }; });
  const entradas = I.entradas.map((e) => { const p = precioDe(D, I.m, e.l.proveedor_id ?? e.r.p ?? null, e.l.material).v; return { e, precio: p, importe: (e.kg / 1000) * p }; });
  return { precio, filas, entradas };
}
