// Ejes de inyección (trozo 2b): datos y cuentas, las de la app vieja (grupoEje, plantaG, pendDeGrupo, tasaRecup, plazoTaller,
// limPedido, «pedir al taller»…). Los motivos y lo aprendido de los agarrotados vienen del ajuste «ejes».
import { alm, hoy, todas } from './datos';

export type EstadoEje = 'planta' | 'preparado' | 'reparacion' | 'devuelto' | 'revisar' | 'baja';
export const ESTADOS: Record<EstadoEje, string> = { planta: 'En planta', preparado: 'Preparado para enviar', reparacion: 'En el taller', devuelto: 'Devuelto a reparar (NO-OK)',
  revisar: 'Llegado, por revisar', baja: 'No está' };
export interface Modelo { id: string; codigo: string; referencia: string | null; largo: string | null; rosca: string | null; diametro_piston: string | null; inyectoras: string[];
  minimo: number | null; precio_reparacion: number | null; geometria: Record<string, unknown>; revisiones: unknown[]; documentos: unknown[]; notas: string | null; baja: string | null }
export interface Eje { id: string; modelo_id: string; numero: number; codigo: string; estado: EstadoEje; maquina_id: string | null; maquina_desde: string | null; marcado: boolean;
  contado: string | null; revisado: string | null; alta: string | null; obs: string | null; extra: Record<string, unknown> }
export interface Reparacion { id: string; eje_id: string; maquina_id: string | null; alta: string; desperfecto: string | null; enviado: string | null; llegado: string | null;
  recibido: string | null; albaran: string | null; importe: number | null; resultado: 'ok' | 'anulada' | 'cerrada' | null; nook: boolean; devuelto: string | null; obs: string | null;
  traer: string | null; a_pedir: boolean; recuperado: boolean; recuento: boolean; cuarentena_id: string | null; creado: string }
export interface Cuarentena { id: string; fecha: string; maquina_id: string | null; modelos: string[]; piston_id: string | null; diametro: string | null; motivo: string | null;
  nota: string | null; manual: boolean; resuelta: 'preparado' | 'recuperado' | 'sin_reparar' | null; resuelta_en: string | null; reparacion_id: string | null; origen: string | null }
export interface ConfEjes { motivos_cuarentena: string[]; agarrotado: string; motivos_manual: string[]; agarr_base: { rec?: number; rep?: number }; revision_desde?: string }
export interface DatosEjes { modelos: Modelo[]; ejes: Eje[]; reps: Reparacion[]; cuarentena: Cuarentena[]; conf: ConfEjes }

export async function cargarEjes(emp: string, ajustes: Map<string, unknown>): Promise<DatosEjes> {
  const [modelos, ejes, reps, cuarentena] = await Promise.all([
    todas<Modelo>((a, b) => alm().from('eje_modelos').select('*').eq('empresa_id', emp).order('codigo').range(a, b)),
    todas<Eje>((a, b) => alm().from('ejes').select('*').eq('empresa_id', emp).order('codigo').range(a, b)),
    todas<Reparacion>((a, b) => alm().from('eje_reparaciones').select('*').eq('empresa_id', emp).order('alta').range(a, b)),
    todas<Cuarentena>((a, b) => alm().from('eje_cuarentena').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
  ]);
  const conf = { motivos_cuarentena: [], agarrotado: '', motivos_manual: [], agarr_base: {}, ...((ajustes.get('ejes') ?? {}) as Partial<ConfEjes>) } as ConfEjes;
  return { modelos: modelos.map((m) => ({ ...m, minimo: m.minimo == null ? null : Number(m.minimo), precio_reparacion: m.precio_reparacion == null ? null : Number(m.precio_reparacion) })),
    ejes, reps: reps.map((r) => ({ ...r, importe: r.importe == null ? null : Number(r.importe) })), cuarentena, conf };
}

const vivos = (D: DatosEjes) => D.modelos.filter((m) => !m.baja);
/** Los modelos que comparten alguna inyectora cuentan juntos (p. ej. 2.1.A y 2.1.A"). */
export function grupo(D: DatosEjes, m: Modelo): Modelo[] {
  const S = new Set([m.id]); let cambia = true;
  while (cambia) {
    cambia = false;
    for (const x of vivos(D)) {
      if (S.has(x.id) || !x.inyectoras.length) continue;
      if (vivos(D).some((y) => S.has(y.id) && y.inyectoras.some((i) => x.inyectoras.includes(i)))) { S.add(x.id); cambia = true; }
    }
  }
  return D.modelos.filter((x) => S.has(x.id));
}
export const claveGrupo = (D: DatosEjes, m: Modelo) => grupo(D, m).map((x) => x.id).sort().join('+');
export const nombreGrupo = (D: DatosEjes, m: Modelo) => grupo(D, m).map((x) => `${x.referencia ?? ''} (${x.codigo})`.trim()).join(' + ');
/** Grupos distintos (uno por grupo de modelos que comparten máquina). */
export const grupos = (D: DatosEjes) => vivos(D).filter((m, i, a) => a.findIndex((y) => claveGrupo(D, y) === claveGrupo(D, m)) === i);

export const abiertas = (D: DatosEjes) => D.cuarentena.filter((q) => !q.resuelta);
export const cuarentenaDeGrupo = (D: DatosEjes, m: Modelo) => { const ids = new Set(grupo(D, m).map((x) => x.id)); return abiertas(D).filter((q) => q.modelos.some((id) => ids.has(id))); };
const ejesDeGrupo = (D: DatosEjes, m: Modelo) => { const ids = new Set(grupo(D, m).map((x) => x.id)); return D.ejes.filter((e) => ids.has(e.modelo_id)); };
/** Ejes en planta del grupo, menos los que están en cuarentena. */
export const plantaGrupo = (D: DatosEjes, m: Modelo) => Math.max(0, ejesDeGrupo(D, m).filter((e) => e.estado === 'planta').length - cuarentenaDeGrupo(D, m).length);
export const maquinasGrupo = (D: DatosEjes, m: Modelo) => new Set(grupo(D, m).flatMap((x) => x.inyectoras)).size;
export const minimoGrupo = (D: DatosEjes, m: Modelo) => Math.max(0, ...grupo(D, m).map((x) => x.minimo ?? 0));

/** De los agarrotados, qué parte se recupera en planta (empieza en un 30 % y aprende de lo que se va marcando). */
export function tasaRecup(D: DatosEjes) {
  const ag = D.conf.agarrotado;
  const nuevos = D.cuarentena.filter((q) => !q.origen && q.motivo === ag && q.resuelta);
  const rec = (D.conf.agarr_base.rec ?? 0) + nuevos.filter((q) => q.resuelta === 'recuperado').length;
  const rep = (D.conf.agarr_base.rep ?? 0) + nuevos.filter((q) => q.resuelta === 'preparado').length;
  return (rec + 3) / (rec + rep + 10);
}

/** Días laborables (lunes a viernes) de a hasta b. */
export function laborables(a: string, b: string) {
  let n = 0; const d = new Date(a + 'T12:00'), fin = new Date(b + 'T12:00');
  while (d < fin) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}
/** Lo que suele tardar el taller desde que se le pide que traiga un eje hasta que vuelve (laborables). */
export function plazoTaller(D: DatosEjes) {
  const v = D.reps.filter((r) => r.resultado === 'ok' && r.traer && r.recibido && r.recibido >= r.traer).map((r) => laborables(r.traer!, r.recibido!)).sort((a, b) => a - b);
  const q = (p: number) => (v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : null);
  return { n: v.length, med: q(0.5), p80: q(0.8) };
}
/** A partir de cuántos días laborables un eje pedido al taller va con retraso. */
export const limPedido = (D: DatosEjes) => { const t = plazoTaller(D); return t.n >= 5 ? Math.max(t.p80 ?? 0, (t.med ?? 0) * 2, 5) : 10; };

export const abiertaDe = (D: DatosEjes, eje: string) => D.reps.filter((r) => r.eje_id === eje && !r.resultado).sort((a, b) => (a.enviado ?? a.alta).localeCompare(b.enviado ?? b.alta)).pop() ?? null;
export const repsDe = (D: DatosEjes, eje: string) => D.reps.filter((r) => r.eje_id === eje).sort((a, b) => (a.enviado ?? a.alta).localeCompare(b.enviado ?? b.alta));
export const ejeEnMaquina = (D: DatosEjes, maq: string) => D.ejes.find((e) => e.estado === 'planta' && e.maquina_id === maq) ?? null;
export const modelosDeMaquina = (D: DatosEjes, maq: string) => vivos(D).filter((m) => m.inyectoras.includes(maq));

export interface GrupoEstado { m: Modelo; planta: number; minimo: number; maquinas: number; taller: number; pedidos: number; llegados: number; sinPedir: Eje[]; pedir: number; falta: number }
/** Cómo está cada grupo de modelos y cuántos hay que pedir al taller (como la vieja). */
export function estadoGrupos(D: DatosEjes): GrupoEstado[] {
  return grupos(D).map((m) => {
    const E = ejesDeGrupo(D, m), planta = plantaGrupo(D, m), minimo = minimoGrupo(D, m);
    const enTaller = E.filter((e) => e.estado === 'reparacion' || e.estado === 'devuelto');
    const pedidos = enTaller.filter((e) => abiertaDe(D, e.id)?.traer).length;
    const sinPedir = enTaller.filter((e) => !abiertaDe(D, e.id)?.traer);
    const llegados = E.filter((e) => e.estado === 'revisar').length;
    const falta = Math.max(1, minimo - planta + 1);
    const pedir = minimo > 0 && planta <= minimo ? Math.max(0, Math.min(sinPedir.length, falta - pedidos - llegados)) : 0;
    return { m, planta, minimo, maquinas: maquinasGrupo(D, m), taller: enTaller.length, pedidos, llegados, sinPedir, pedir, falta };
  });
}

/** Avisos de ejes para «Hoy» y la pantalla de Ejes. */
export function avisosEjes(D: DatosEjes) {
  const sinNumero = abiertas(D).length;
  const preparados = D.ejes.filter((e) => e.estado === 'preparado').length;
  const revisar = D.ejes.filter((e) => e.estado === 'revisar').length;
  const G = estadoGrupos(D);
  const pedir = G.reduce((s, g) => s + g.pedir, 0);
  const bajo = G.filter((g) => g.minimo > 0 && g.planta < g.minimo).length;
  const lim = limPedido(D), h = hoy();
  const retrasados = D.reps.filter((r) => !r.resultado && r.traer && laborables(r.traer, h) > lim).length;
  return { sinNumero, preparados, revisar, pedir, bajo, retrasados };
}

/** Texto del WhatsApp al taller para que traiga unos ejes. */
export function textoPedirTaller(D: DatosEjes, ejes: Eje[]) {
  const mod = (e: Eje) => D.modelos.find((m) => m.id === e.modelo_id);
  return `Hola, por favor traednos estos ejes reparados:\n${ejes.map((e) => `- ${e.codigo}${mod(e)?.referencia ? ` (${mod(e)!.referencia})` : ''}${abiertaDe(D, e.id)?.enviado ? ` · enviado el ${abiertaDe(D, e.id)!.enviado!.split('-').reverse().join('/')}` : ''}`).join('\n')}\nGracias.`;
}
