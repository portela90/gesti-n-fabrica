// Averías (trozo 4a): datos y cuentas, las de la app vieja (avLinks, avCoste, datosAverias, limpPorRevisar). Las causas, los motivos
// que preguntan «¿es por una avería?» y cómo se reconocen los cambios de Limpieza son el ajuste «averias».
import { alm, todas, type Catalogo, type Mov } from './datos';
import { costeRep, type DatosEjes } from './ejes';
import { articuloDe, type DatosPistones } from './pistones';

export interface Causa { nombre: string; evitable: boolean | null }
export interface ConfAverias { causas: Causa[]; preguntar: string[]; que: string[]; limpieza: { origen: string; desde: string; motivos: string[] } }
export const confAverias = (c: Catalogo): ConfAverias => {
  const v = (c.ajustesCrudos.get('averias') ?? {}) as Partial<ConfAverias>;
  return { causas: v.causas ?? [], preguntar: v.preguntar ?? [], que: v.que ?? [], limpieza: { origen: '', desde: '2000-01-01', motivos: [], ...(v.limpieza ?? {}) } };
};
export interface Averia { id: string; numero: number; maquina_id: string; fecha: string; que: string; causa: string | null; evitable: boolean | null; responsable: string | null;
  nota: string | null; estado: 'abierta' | 'cerrada'; cerrada: string | null; creado: string }
export interface Enlace { id: string; averia_id: string; piston_id: string | null; movimiento_id: string | null; reparacion_id: string | null; cuarentena_id: string | null }
export interface DatosAverias { averias: Averia[]; enlaces: Enlace[]; revisados: Set<string> }
export async function cargarAverias(emp: string): Promise<DatosAverias> {
  const [averias, enlaces, rev] = await Promise.all([
    todas<Averia>((a, b) => alm().from('averias').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
    todas<Enlace>((a, b) => alm().from('averia_enlaces').select('*').eq('empresa_id', emp).range(a, b)),
    todas<{ movimiento_id: string }>((a, b) => alm().from('averia_revisados').select('movimiento_id').eq('empresa_id', emp).range(a, b)),
  ]);
  return { averias, enlaces, revisados: new Set(rev.map((x) => x.movimiento_id)) };
}

export interface Linea { clave: string; enlace?: Enlace; fecha: string; texto: string; detalle: string; eur: number; aprox?: boolean; sinPrecio?: boolean }
const precio = (c: Catalogo, art: string) => c.precios.get(art)?.precio ?? null;
const costeMov = (c: Catalogo, m: Mov) => { const p = precio(c, m.articulo_id); return p == null ? null : m.cantidad * p; };
const nombreArt = (c: Catalogo, id: string) => c.articulos.find((a) => a.id === id)?.nombre ?? '?';
/** Lo que cuelga de una avería, con su coste. */
export function lineas(c: Catalogo, A: DatosAverias, av: Averia, E: DatosEjes | null, P: DatosPistones | null): Linea[] {
  return A.enlaces.filter((e) => e.averia_id === av.id).map((e): Linea => {
    if (e.movimiento_id) {
      const m = c.movs.find((x) => x.id === e.movimiento_id);
      if (!m) return { clave: e.id, enlace: e, fecha: av.fecha, texto: 'Salida de material', detalle: 'más antigua que 13 meses', eur: 0 };
      const v = costeMov(c, m);
      return { clave: e.id, enlace: e, fecha: m.fecha, texto: `${nombreArt(c, m.articulo_id)} × ${m.cantidad}`, detalle: [m.motivo, m.nota].filter(Boolean).join(' · '), eur: v ?? 0, sinPrecio: v == null };
    }
    if (e.piston_id) {
      const x = P?.cambios.find((p) => p.id === e.piston_id);
      if (!x) return { clave: e.id, enlace: e, fecha: av.fecha, texto: 'Cambio de pistón', detalle: '', eur: 0 };
      const m = x.movimiento_id ? c.movs.find((y) => y.id === x.movimiento_id) : null;
      const a = P ? articuloDe(c, P.conf, x.diametro) : null, v = m ? costeMov(c, m) : a && precio(c, a.id) != null ? precio(c, a.id)! * x.cantidad : null;
      return { clave: e.id, enlace: e, fecha: x.fecha, texto: `Pistón ${x.diametro}${x.cantidad > 1 ? ` × ${x.cantidad}` : ''}`, detalle: [x.motivo, x.quien_texto].filter(Boolean).join(' · '), eur: v ?? 0, sinPrecio: v == null };
    }
    if (e.reparacion_id) {
      const r = E?.reps.find((y) => y.id === e.reparacion_id);
      if (!r || !E) return { clave: e.id, enlace: e, fecha: av.fecha, texto: 'Reparación de eje', detalle: '', eur: 0 };
      const k = costeRep(E, r), eje = E.ejes.find((y) => y.id === r.eje_id)?.codigo ?? '?';
      return { clave: e.id, enlace: e, fecha: r.enviado ?? r.alta, texto: `Eje ${eje}`, detalle: [r.desperfecto, r.resultado === 'ok' ? 'vuelto del taller' : r.enviado ? 'en el taller' : 'pendiente de enviar'].filter(Boolean).join(' · '),
        eur: k.v, aprox: k.o !== 'albarán', sinPrecio: !k.v };
    }
    const q = E?.cuarentena.find((y) => y.id === e.cuarentena_id);
    if (!q || !E) return { clave: e.id, enlace: e, fecha: av.fecha, texto: 'Eje en cuarentena', detalle: '', eur: 0 };
    const r = E.reps.find((y) => y.cuarentena_id === q.id);
    if (r) { const k = costeRep(E, r); return { clave: e.id, enlace: e, fecha: q.fecha, texto: `Eje ${E.ejes.find((y) => y.id === r.eje_id)?.codigo ?? '?'}`, detalle: r.desperfecto ?? '', eur: k.v, aprox: k.o !== 'albarán', sinPrecio: !k.v }; }
    if (q.resuelta === 'recuperado' || q.resuelta === 'sin_reparar') return { clave: e.id, enlace: e, fecha: q.fecha, texto: 'Eje en cuarentena', detalle: q.resuelta === 'recuperado' ? 'recuperado en planta: no cuesta' : 'no hubo que repararlo', eur: 0 };
    const p = E.modelos.find((m) => m.id === q.modelos[0])?.precio_reparacion ?? 0;
    return { clave: e.id, enlace: e, fecha: q.fecha, texto: 'Eje en cuarentena', detalle: 'sin número todavía', eur: p, aprox: true, sinPrecio: !p };
  });
}
export const coste = (L: Linea[]) => L.reduce((s, x) => s + x.eur, 0);

export function datos(c: Catalogo, A: DatosAverias, desde: string, hasta: string, E: DatosEjes | null, P: DatosPistones | null) {
  const L = A.averias.filter((a) => a.fecha >= desde && a.fecha <= hasta).map((a) => ({ a, eur: coste(lineas(c, A, a, E, P)) }));
  const G = (f: (a: Averia) => string) => { const o = new Map<string, { k: string; n: number; eur: number }>(); L.forEach((x) => { const k = f(x.a); const g = o.get(k) ?? { k, n: 0, eur: 0 }; g.n++; g.eur += x.eur; o.set(k, g); });
    return [...o.values()].sort((p, q) => q.eur - p.eur || q.n - p.n); };
  return { L, tot: L.reduce((s, x) => s + x.eur, 0), evit: L.filter((x) => x.a.evitable === true).reduce((s, x) => s + x.eur, 0), nEvit: L.filter((x) => x.a.evitable === true).length,
    causa: G((a) => a.causa || 'Sin saber todavía'), maquina: G((a) => c.maquinas.find((m) => m.id === a.maquina_id)?.codigo ?? '?'), que: G((a) => a.que), sinCausa: L.filter((x) => !x.a.causa).length };
}

/** Ya está en alguna avería o revisado. */
const usado = (A: DatosAverias, campo: keyof Enlace, id: string) => A.enlaces.some((e) => e[campo] === id);
/** Cambios de horno que manda Limpieza por revisar (¿es avería?): agrupados por su orden de Limpieza. */
export function limpiezaPorRevisar(c: Catalogo, A: DatosAverias) {
  const L = confAverias(c).limpieza;
  if (!L.origen) return [];
  const G = new Map<string, { clave: string; maquina: string; fecha: string; movs: Mov[]; motivo: string }>();
  c.movs.forEach((m) => {
    if (m.tipo !== 'salida' || !m.origen?.includes(L.origen) || !m.activos?.[0] || m.fecha < L.desde || A.revisados.has(m.id) || usado(A, 'movimiento_id', m.id)) return;
    if (m.motivo && !L.motivos.includes(m.motivo.toUpperCase())) return;
    const k = m.origen.replace(/_(c\d+_)?\d+$/, '');
    const g = G.get(k) ?? { clave: k, maquina: m.activos[0], fecha: m.fecha, movs: [], motivo: m.motivo ?? '' };
    g.movs.push(m); G.set(k, g);
  });
  return [...G.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}
/** Cambios de esa máquina que se pueden añadir a una avería (15 días antes de abrirla hasta hoy, que no estén en otra). */
export function candidatos(c: Catalogo, A: DatosAverias, av: Averia, E: DatosEjes | null, P: DatosPistones | null, h: string) {
  const d = new Date(`${av.fecha}T12:00`); d.setDate(d.getDate() - 15); const d0 = d.toLocaleDateString('sv-SE');
  const enRango = (f: string) => f >= d0 && f <= h;
  const out: { texto: string; fecha: string; campo: 'piston_id' | 'movimiento_id' | 'cuarentena_id'; id: string }[] = [];
  const pistMov = new Set((P?.cambios ?? []).map((p) => p.movimiento_id).filter(Boolean));
  (P?.cambios ?? []).filter((p) => p.activo_id === av.maquina_id && enRango(p.fecha) && !usado(A, 'piston_id', p.id))
    .forEach((p) => out.push({ texto: `Pistón ${p.diametro}${p.motivo ? ` · ${p.motivo.toLowerCase()}` : ''}`, fecha: p.fecha, campo: 'piston_id', id: p.id }));
  c.movs.filter((m) => m.tipo === 'salida' && m.activos?.includes(av.maquina_id) && enRango(m.fecha) && !pistMov.has(m.id) && !usado(A, 'movimiento_id', m.id))
    .forEach((m) => out.push({ texto: `${nombreArt(c, m.articulo_id)} × ${m.cantidad}${m.motivo ? ` · ${m.motivo.toLowerCase()}` : ''}`, fecha: m.fecha, campo: 'movimiento_id', id: m.id }));
  (E?.cuarentena ?? []).filter((q) => q.maquina_id === av.maquina_id && enRango(q.fecha) && !usado(A, 'cuarentena_id', q.id))
    .forEach((q) => out.push({ texto: `Eje en cuarentena${q.motivo ? ` · ${q.motivo.toLowerCase()}` : ''}`, fecha: q.fecha, campo: 'cuarentena_id', id: q.id }));
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
