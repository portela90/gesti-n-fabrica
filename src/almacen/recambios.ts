// Barras, tornillos y horno (trozo 2c): datos y cuentas, las de la app vieja (artsBT, cambiosBT, brecPend, tolvas quitadas…).
// Las secciones, los motivos, los grupos del horno y las tolvas vienen del ajuste «recambios», no del código.
import { alm, todas, type Articulo, type Catalogo, type Mov } from './datos';

export interface Seccion { codigo: string; nombre: string; uno: string; familia: string; por_maquina: number; recuperar?: boolean; tolvas?: boolean; grupos?: string[] }
export interface ConfRecambios { secciones: Seccion[]; motivos: string[]; motivos_rotura: string[]; tolvas: { patron: string; desde: string; base: Record<string, number> } }
export const CONF_RECAMBIOS: ConfRecambios = { secciones: [], motivos: [], motivos_rotura: [], tolvas: { patron: 'tolva', desde: '2026-01-01', base: {} } };
export function confRecambios(c: Catalogo): ConfRecambios {
  const v = (c.ajustesCrudos.get('recambios') ?? {}) as Partial<ConfRecambios>;
  return { ...CONF_RECAMBIOS, ...v, tolvas: { ...CONF_RECAMBIOS.tolvas, ...(v.tolvas ?? {}) },
    secciones: (v.secciones ?? []).map((s) => ({ ...s, por_maquina: Number(s.por_maquina) || 1 })) };
}

export interface Fuera { id: string; clase: 'recuperar' | 'reparar'; fecha: string; articulo_id: string; cantidad: number; maquina_id: string | null; movimiento_id: string | null;
  enviado: string | null; proveedor_id: string | null; albaran: string | null; nota: string | null; extra: Record<string, unknown>; creado: string }
export interface Vuelta { id: string; fuera_id: string; fecha: string; tipo: 'vuelta' | 'chatarra'; cantidad: number; articulo_id: string | null; importe: number | null;
  albaran: string | null; movimiento_id: string | null }
export interface DatosFuera { fuera: Fuera[]; vueltas: Vuelta[] }
export async function cargarFuera(emp: string): Promise<DatosFuera> {
  const [fuera, vueltas] = await Promise.all([
    todas<Fuera>((a, b) => alm().from('fuera').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
    todas<Vuelta>((a, b) => alm().from('fuera_vueltas').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
  ]);
  return { fuera, vueltas: vueltas.map((v) => ({ ...v, importe: v.importe == null ? null : Number(v.importe) })) };
}

const porCodigo = (a: Articulo, b: Articulo) => (a.codigo || `~${a.nombre}`).localeCompare(b.codigo || `~${b.nombre}`, 'es', { numeric: true });
/** Las piezas de una sección (los artículos de su familia). */
export function piezas(c: Catalogo, s: Seccion) {
  const fam = c.familias.find((f) => f.codigo === s.familia)?.id;
  return fam ? c.articulos.filter((a) => !a.baja && a.familia_id === fam).sort(porCodigo) : [];
}
export const nombrePieza = (a: Articulo) => (a.codigo && !a.nombre.includes(a.codigo) ? `${a.codigo} · ${a.nombre}` : a.nombre);
/** Cuántas lleva cada máquina: lo de la ficha; si no, lo de la sección. */
export const porMaquina = (c: Catalogo, s: Seccion, a: Articulo) => Number(c.fichas.get(a.id)?.por_maquina) || s.por_maquina || 1;
export const maquinasDe = (c: Catalogo, a: Articulo) => (c.fichas.get(a.id)?.maquinas ?? []).filter((id) => c.maquinas.some((m) => m.id === id));
export const grupoDe = (c: Catalogo, a: Articulo) => String(c.fichas.get(a.id)?.atributos?.grupo ?? '') || 'Otros';
/** Las piezas por grupo (horno), en el orden de los grupos del ajuste. */
export function porGrupos(c: Catalogo, s: Seccion, A: Articulo[]): [string | null, Articulo[]][] {
  if (!s.grupos?.length) return [[null, A]];
  const g = new Map<string, Articulo[]>();
  A.forEach((a) => { const k = grupoDe(c, a); g.set(k, [...(g.get(k) ?? []), a]); });
  const i = (k: string) => { const n = s.grupos!.indexOf(k); return n < 0 ? 99 : n; };
  return [...g.entries()].sort((x, y) => i(x[0]) - i(y[0]) || x[0].localeCompare(y[0], 'es'));
}
/** Los cambios (salidas) de las piezas de una sección, del más nuevo al más viejo. */
export function cambios(c: Catalogo, s: Seccion, desde?: string) {
  const ids = new Set(piezas(c, s).map((a) => a.id));
  return c.movs.filter((m) => m.tipo === 'salida' && ids.has(m.articulo_id) && (!desde || m.fecha >= desde))
    .sort((a, b) => (b.fecha + b.creado).localeCompare(a.fecha + a.creado));
}
export const maquinaDe = (m: Mov) => m.activos?.[0] ?? null;

// ----- lo que está fuera -----
const suma = (L: Vuelta[], t?: Vuelta['tipo']) => L.filter((v) => !t || v.tipo === t).reduce((s, v) => s + v.cantidad, 0);
export const vueltasDe = (D: DatosFuera, f: Fuera) => D.vueltas.filter((v) => v.fuera_id === f.id);
/** Barra rota: guardadas (sin mandar) y en el taller; tolva: en el taller. */
export function pendiente(D: DatosFuera, f: Fuera) {
  const V = vueltasDe(D, f), vu = suma(V, 'vuelta'), ch = suma(V, 'chatarra');
  return f.enviado ? { guardadas: 0, taller: Math.max(0, f.cantidad - vu - ch) } : { guardadas: Math.max(0, f.cantidad - ch), taller: 0 };
}
export const esTolva = (c: Catalogo, conf: ConfRecambios, a: Articulo) => {
  const p = conf.tolvas.patron.trim().toLowerCase();
  return !!p && (a.nombre.toLowerCase().includes(p) || grupoDe(c, a).toLowerCase().includes(p));
};
/** Tolvas quitadas esperando ir al taller: las de partida + cada cambio desde ese día − las que salen (al taller o sin arreglo). */
export function quitadas(c: Catalogo, conf: ConfRecambios, D: DatosFuera, art: string) {
  const ini = conf.tolvas.desde;
  const sal = c.movs.filter((m) => m.articulo_id === art && m.tipo === 'salida' && !m.perdida && m.fecha >= ini).reduce((s, m) => s + m.cantidad, 0);
  const fue = D.fuera.filter((f) => f.clase === 'reparar' && f.articulo_id === art && f.fecha >= ini).reduce((s, f) => s + f.cantidad, 0);
  return (Number(conf.tolvas.base[art]) || 0) + sal - fue;
}
/** Barras recuperadas este año: cuántas, lo que ha costado y lo ahorrado frente a comprarlas nuevas. */
export function cuentasRecuperar(c: Catalogo, D: DatosFuera, ano: string) {
  let n = 0, eur = 0, ahorro = 0;
  const ids = new Set(D.fuera.filter((f) => f.clase === 'recuperar').map((f) => f.id));
  D.vueltas.filter((v) => ids.has(v.fuera_id) && v.tipo === 'vuelta' && v.fecha.startsWith(ano)).forEach((v) => {
    n += v.cantidad; eur += v.importe ?? 0;
    const p = v.articulo_id ? c.precios.get(v.articulo_id)?.precio : null;
    if (p) ahorro += v.cantidad * p - (v.importe ?? 0);
  });
  return { n, eur, ahorro };
}
