// Ronda de consumos (trozo 3c): los pasos (ajuste «ronda») y cuándo está hecho cada uno, como la app vieja: por los datos (lecturas
// de hoy, cambios de pistón o salidas apuntadas hoy) o por la marca «✓ Revisado / Ninguno / Hecho» (almacen.ronda_marcas).
import { alm, todas, type Catalogo } from './datos';
import type { DatosAceites } from './aceites';
import type { DatosPistones } from './pistones';

export type TipoPaso = 'contadores' | 'pistones' | 'consumo' | 'hecho';
export interface Paso { id: string; tipo: TipoPaso; titulo: string; sub?: string; contadores?: string[]; centro?: string | null; articulo?: string | null;
  almacen?: string | null; cantidad?: number; unidad?: string; enlace?: string | null }
export interface Marca { id: string; fecha: string; paso: string; nada: boolean; creado: string; creado_por: string | null }
export const TIPOS: Record<TipoPaso, string> = { contadores: 'Leer contadores', pistones: 'Revisar los pistones de una nave', consumo: 'Apuntar el consumo de un artículo', hecho: 'Marcar como hecho (con un enlace)' };

export const pasosDe = (c: Catalogo): Paso[] => ((c.ajustesCrudos.get('ronda') ?? {}) as { pasos?: Paso[] }).pasos ?? [];
export const cargarMarcas = async (emp: string, desde: string) =>
  todas<Marca>((a, b) => alm().from('ronda_marcas').select('*').eq('empresa_id', emp).gte('fecha', desde).order('creado').range(a, b));

/** ¿Se ha apuntado hoy? (por la fecha, o porque se ha apuntado hoy aunque sea de un relevo de ayer, como la vieja) */
const deHoy = (fecha: string, creado: string, h: string) => fecha === h || new Date(creado).toLocaleDateString('sv-SE') === h;
export interface Estado { marcas: Marca[]; D: DatosAceites | null; P: DatosPistones | null }
export const marcaHoy = (E: Estado, p: Paso, h: string) => [...E.marcas].reverse().find((m) => m.paso === p.id && m.fecha === h) ?? null;
export const marcaAntes = (E: Estado, p: Paso, h: string) => [...E.marcas].reverse().find((m) => m.paso === p.id && m.fecha < h) ?? null;
export const lecturaHoy = (E: Estado, k: string, h: string) => E.D?.lecturas.find((l) => l.contador_id === k && l.fecha === h) ?? null;
export const cambiosHoy = (c: Catalogo, E: Estado, p: Paso, h: string) =>
  (E.P?.cambios ?? []).filter((x) => c.maquinas.find((m) => m.id === x.activo_id)?.centro_id === p.centro && deHoy(x.fecha, x.creado, h));
export const consumoHoy = (c: Catalogo, p: Paso, h: string) =>
  c.movs.filter((m) => m.tipo === 'salida' && m.articulo_id === p.articulo && (!p.almacen || m.almacen_id === p.almacen) && deHoy(m.fecha, m.creado, h));

export function hecho(c: Catalogo, E: Estado, p: Paso, h: string) {
  if (p.tipo === 'contadores') return !!p.contadores?.length && p.contadores.every((k) => lecturaHoy(E, k, h));
  if (p.tipo === 'pistones') return !!marcaHoy(E, p, h) || cambiosHoy(c, E, p, h).length > 0;
  if (p.tipo === 'consumo') return !!marcaHoy(E, p, h) || consumoHoy(c, p, h).length > 0;
  return !!marcaHoy(E, p, h);
}
export function estadoRonda(c: Catalogo, E: Estado, h: string) {
  const P = pasosDe(c), H = P.filter((p) => hecho(c, E, p, h));
  return { pasos: P, n: H.length, tot: P.length, sig: P.find((p) => !hecho(c, E, p, h)) ?? null };
}
// la ronda empezada hoy (para la barra «Volver a la ronda» en las demás pantallas)
const CLAVE = 'gf-ronda';
export const rondaSigue = (h: string) => { try { sessionStorage.setItem(CLAVE, h); } catch { /* sin almacenamiento */ } };
export const rondaActiva = (h: string) => { try { return sessionStorage.getItem(CLAVE) === h; } catch { return false; } };
export const rondaTermina = () => { try { sessionStorage.removeItem(CLAVE); } catch { /* */ } };
