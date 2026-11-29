// Averías (trozo 4a): datos y cuentas, las de la app vieja (avLinks, avCoste, datosAverias, limpPorRevisar). Las causas, los motivos
// que preguntan «¿es por una avería?» y cómo se reconocen los cambios de Limpieza son el ajuste «averias».
import { alm, codMaq, dias, nombreDe, sumarDias, todas, type Catalogo, type Mov } from './datos';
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
  const G = new Map<string, { clave: string; maquina: string; fecha: string; movs: Mov[]; motivo: string }>();
  c.movs.forEach((m) => {
    // los copiados de la vieja (su origen lleva L.origen) y los que apunta la Limpieza nueva al cambiar piezas de un horno (grupo «horno:…»)
    const grupo = typeof m.extra?.grupo === 'string' && m.extra.grupo.startsWith('horno:') ? m.extra.grupo : null;
    if (m.tipo !== 'salida' || !(grupo || (L.origen && m.origen?.includes(L.origen))) || !m.activos?.[0] || m.fecha < L.desde || A.revisados.has(m.id) || usado(A, 'movimiento_id', m.id)) return;
    if (m.motivo && !L.motivos.includes(m.motivo.toUpperCase())) return;
    const k = grupo ?? m.origen!.replace(/_(c\d+_)?\d+$/, '');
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

/** Pistas para decidir la causa, sacadas de lo que ya se apunta (como pistasAveria de la vieja). «Rotura» = un cambio con uno de los
 *  motivos que preguntan «¿es por una avería?» (Ajustes → Averías). w = llama la atención. */
export interface Pista { w: boolean; texto: string }
export function pistas(c: Catalogo, A: DatosAverias, av: Averia, P: DatosPistones | null): Pista[] {
  const out: Pista[] = []; if (!P) return out;
  const maq = codMaq(c, av.maquina_id), rot = new Set(confAverias(c).preguntar.map((x) => x.toUpperCase()));
  const esRot = (m: string | null) => !!m && rot.has(m.trim().toUpperCase());
  const quien = (x: { persona_id: string | null; quien_texto: string | null }) => (x.quien_texto?.trim() || (x.persona_id ? nombreDe(c.personas, x.persona_id) : '')).toUpperCase();
  const L = P.cambios.filter((x) => x.activo_id === av.maquina_id).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado.localeCompare(b.creado));
  const idP = A.enlaces.find((e) => e.averia_id === av.id && e.piston_id)?.piston_id, pr = idP ? L.find((x) => x.id === idP) ?? null : null;
  // 1) cuánto duró el pistón frente a lo normal en esa máquina
  if (pr) {
    const i = L.indexOf(pr), ant = i > 0 ? L[i - 1] : null;
    const fs = [...new Set(L.map((x) => x.fecha))].sort(), iv = fs.slice(1).map((f, k) => dias(fs[k], f)).filter((x) => x > 0).sort((a, b) => a - b);
    const med = iv.length >= 3 ? iv[Math.floor(iv.length / 2)] : null;
    if (ant) { const d = dias(ant.fecha, pr.fecha), poco = !!med && d < 0.5 * med;
      out.push({ w: poco, texto: `El pistón duró ${d === 1 ? '1 día' : `${d} días`}${med ? `; en la ${maq} suelen durar unos ${med} días${poco ? '. Mucho menos de lo normal: suele ser cómo se ha trabajado, no desgaste.' : d > 1.5 * med ? '. Más de lo normal: puede ser desgaste.' : '.'}` : '.'}` }); }
  }
  // 2) roturas y averías de esa máquina en los 2 meses anteriores
  const d60 = sumarDias(av.fecha, -60);
  const nr = L.filter((x) => x.fecha >= d60 && x.fecha <= av.fecha && esRot(x.motivo) && x.id !== pr?.id).length;
  const na = A.averias.filter((x) => x.id !== av.id && x.maquina_id === av.maquina_id && x.fecha >= d60 && x.fecha <= av.fecha).length;
  if (nr || na) out.push({ w: nr + na >= 2, texto: `En los 2 meses anteriores la ${maq} tuvo ${[nr ? `${nr} ${nr === 1 ? 'pistón roto o agarrotado' : 'pistones rotos o agarrotados'}` : null,
    na ? `${na} ${na === 1 ? 'avería' : 'averías'}` : null].filter(Boolean).join(' y ')}.${nr + na >= 2 ? ' Se repite en la máquina: mira refrigeración, eje y molde.' : ''}` });
  else out.push({ w: false, texto: `La ${maq} no tuvo roturas ni averías en los 2 meses anteriores.` });
  // 3) quien hizo ese cambio frente a los demás (90 días)
  const q = pr ? quien(pr) : '';
  if (q) {
    const d90 = sumarDias(av.fecha, -90), T = P.cambios.filter((x) => x.fecha >= d90 && x.fecha <= av.fecha), suyo = T.filter((x) => quien(x) === q), otros = T.filter((x) => quien(x) !== q);
    if (suyo.length >= 3) {
      const r1 = suyo.filter((x) => esRot(x.motivo)).length / suyo.length, s1 = suyo.filter((x) => !x.motivo?.trim()).length;
      const r0 = otros.length ? otros.filter((x) => esRot(x.motivo)).length / otros.length : 0, alto = r1 >= 0.4 && r1 >= 2 * Math.max(r0, 0.05);
      const nom = q.charAt(0) + q.slice(1).toLowerCase();
      out.push({ w: alto || s1 >= 2, texto: `${nom}: ${suyo.length} cambios en 90 días, ${Math.round(r1 * 100)} % por rotura o agarrotado (los demás, ${Math.round(r0 * 100)} %)${s1 ? `; ${s1} sin motivo` : ''}.${alto ? ' Por encima de lo normal.' : ''}` });
    }
  }
  return out;
}
