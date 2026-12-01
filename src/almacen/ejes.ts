// Ejes de inyección (trozo 2b): datos y cuentas, las de la app vieja (grupoEje, plantaG, pendDeGrupo, tasaRecup, plazoTaller,
// limPedido, «pedir al taller»…). Los motivos y lo aprendido de los agarrotados vienen del ajuste «ejes».
import { alm, hoy, todas } from './datos';
import { cuantil } from './reponer';
import { aplicarOps, opsPendientes, alta, cambio as cambioFila, type Guardada, type Op } from './cola';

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

/** Lo apuntado sin red en los ejes, ya puesto en los datos (altas y cambios guardados en el móvil). */
export function conColaEjes(D: DatosEjes, G: Guardada[]): DatosEjes {
  const O = opsPendientes(G, ['ejes', 'eje_reparaciones', 'eje_cuarentena']);
  if (!O.length) return D;
  const rep0: Partial<Reparacion> = { maquina_id: null, desperfecto: null, enviado: null, llegado: null, recibido: null, albaran: null, importe: null, resultado: null, nook: false,
    devuelto: null, obs: null, traer: null, a_pedir: false, recuperado: false, recuento: false, cuarentena_id: null, creado: new Date().toISOString() };
  const q0: Partial<Cuarentena> = { maquina_id: null, modelos: [], piston_id: null, diametro: null, motivo: null, nota: null, manual: true, resuelta: null, resuelta_en: null, reparacion_id: null, origen: null };
  const e0: Partial<Eje> = { maquina_id: null, maquina_desde: null, marcado: false, contado: null, revisado: null, alta: null, obs: null, extra: {}, estado: 'planta' };
  return { ...D, ejes: aplicarOps(D.ejes, O, 'ejes', e0), reps: aplicarOps(D.reps, O, 'eje_reparaciones', rep0), cuarentena: aplicarOps(D.cuarentena, O, 'eje_cuarentena', q0) };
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
  // un agarrotado que se preparó para el taller y al final se recuperó en planta cuenta como recuperado
  const recDespues = (q: Cuarentena) => q.resuelta === 'preparado' && D.reps.some((r) => r.id === q.reparacion_id && r.recuperado);
  const rec = (D.conf.agarr_base.rec ?? 0) + nuevos.filter((q) => q.resuelta === 'recuperado' || recDespues(q)).length;
  const rep = (D.conf.agarr_base.rep ?? 0) + nuevos.filter((q) => q.resuelta === 'preparado' && !recDespues(q)).length;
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

// ===== Tanda 2: cambiar de estado dejando las reparaciones coherentes (recuento y revisión), costes y análisis =====
export type Paso = Op;
/** Los «devueltos» cuentan como en el taller en el recuento y la revisión. */
export const estR = (e: Eje): EstadoEje => (e.estado === 'devuelto' ? 'reparacion' : e.estado);
/** Pasos para pasar un eje a otro estado (como cambiarEstadoEje de la vieja). */
export function pasosEstado(D: DatosEjes, e: Eje, nu: 'planta' | 'preparado' | 'reparacion' | 'baja', f: string, extra: Record<string, unknown>, emp: string, yo: string | null, porque: string): Paso[] {
  const ant = estR(e), ab = abiertaDe(D, e.id), P: Paso[] = [];
  const cambio: Record<string, unknown> = { ...extra };
  if (ant !== nu) {
    cambio.estado = nu;
    if (nu !== 'planta') { cambio.maquina_id = null; cambio.maquina_desde = null; }
    if (nu === 'baja' && ab) P.push(cambioFila('eje_reparaciones', { resultado: 'anulada', recibido: f, obs: `Baja en ${porque}` }, ab.id));
    if (nu === 'planta' && ab) P.push(cambioFila('eje_reparaciones', ant === 'reparacion' || ant === 'revisar' ? { resultado: 'ok', recibido: f, recuento: true } : { resultado: 'anulada', recibido: f }, ab.id));
    if (nu === 'reparacion') {
      if (ab && !ab.enviado) P.push(cambioFila('eje_reparaciones', { enviado: f }, ab.id));
      if (!ab) P.push(alta('eje_reparaciones', { empresa_id: emp, eje_id: e.id, alta: f, enviado: f, desperfecto: `SIN DATOS (${porque.toUpperCase()})`, recuento: true, creado_por: yo }));
    }
    if (nu === 'preparado') {
      if (!ab) P.push(alta('eje_reparaciones', { empresa_id: emp, eje_id: e.id, alta: f, desperfecto: `SIN DATOS (${porque.toUpperCase()})`, recuento: true, creado_por: yo }));
      else if (ab.enviado) P.push(cambioFila('eje_reparaciones', { enviado: null }, ab.id));
    }
  }
  if (Object.keys(cambio).length) P.push(cambioFila('ejes', cambio, e.id));
  return P;
}

/** Quita espacios, puntos y guiones para comparar códigos grabados («2.3.C-4» = «23C4»). */
export const codN = (c: string) => c.toUpperCase().replace(/[\s.\-_]/g, '');
export const revisado = (D: DatosEjes, e: Eje) => !!(D.conf.revision_desde && e.revisado && e.revisado.slice(0, 10) >= D.conf.revision_desde);
/** Busca un eje por el código grabado; si no está, el modelo al que se parece y el número. */
export function buscarCodigo(D: DatosEjes, raw: string): { eje: Eje | null; modelo: Modelo | null; numero: number | null } {
  const n = codN(raw), eje = D.ejes.find((z) => codN(z.codigo) === n) ?? null;
  if (eje) return { eje, modelo: null, numero: null };
  const m = vivos(D).slice().sort((a, b) => b.codigo.length - a.codigo.length).find((x) => n.startsWith(codN(x.codigo))) ?? null;
  const num = m ? parseInt(n.slice(codN(m.codigo).length), 10) : NaN;
  return { eje: null, modelo: m, numero: num > 0 ? num : null };
}
/** Cuadre de un grupo: los que hay en planta sin ver/revisar frente a las máquinas que lo llevan. d > 0 sobran, d < 0 faltan. */
export function cuadreGrupo(D: DatosEjes, m: Modelo, final: (e: Eje) => EstadoEje, visto: (e: Eje) => boolean) {
  const ids = new Set(grupo(D, m).map((x) => x.id)), M = maquinasGrupo(D, m);
  const es = D.ejes.filter((e) => ids.has(e.modelo_id));
  const sinVer = es.filter((e) => final(e) === 'planta' && !visto(e));
  return { maquinas: M, sinVer: sinVer.length, d: sinVer.length - M };
}

export const precioModelo = (D: DatosEjes, id: string | undefined) => { const m = D.modelos.find((x) => x.id === id); return m?.precio_reparacion && m.precio_reparacion > 0 ? m.precio_reparacion : 0; };
export const modeloDeEje = (D: DatosEjes, eje: string) => D.ejes.find((e) => e.id === eje)?.modelo_id;
/** Coste de una reparación: el importe del albarán si lo hay; si no, el precio del modelo. */
export function costeRep(D: DatosEjes, r: Reparacion) {
  if (r.importe && r.importe > 0) return { v: r.importe, o: 'albarán' };
  const p = precioModelo(D, modeloDeEje(D, r.eje_id));
  return p ? { v: p, o: 'precio del modelo' } : { v: 0, o: 'sin precio' };
}
export type Periodo = 'mes' | 'mesant' | 'ano' | '12m';
export function periodo(k: Periodo, h = hoy()) {
  const y = h.slice(0, 4), m = h.slice(0, 7);
  if (k === 'mes') return { d: `${m}-01`, h, t: 'Este mes' };
  if (k === 'mesant') { const p = new Date(`${m}-01T12:00`); p.setDate(0); const f = p.toISOString().slice(0, 10); return { d: `${f.slice(0, 7)}-01`, h: f, t: 'El mes pasado' }; }
  if (k === 'ano') return { d: `${y}-01-01`, h, t: `Año ${y}` };
  const d = new Date(`${h}T12:00`); d.setDate(d.getDate() - 365); return { d: d.toISOString().slice(0, 10), h, t: 'Últimos 12 meses' };
}
/** El Ø de un pistón que viene escrito en el desperfecto («AGARROTADO Ø90»), entre los diámetros de los ajustes. */
export function diametroDeTexto(t: string | null, diametros: string[]) {
  const x = /\b(50|60|70|80|90|100)\s*(e\b|esp\b)?/i.exec(String(t ?? '').replace(/[øØ]/g, ' '));
  if (!x) return null;
  const c = diametros.filter((d) => new RegExp(`\\b${x[1]}\\b`).test(d));
  return (x[2] ? c.find((d) => /esp/i.test(d)) : c.find((d) => !/esp/i.test(d))) ?? c[0] ?? null;
}
export interface Salvado { fecha: string; maquina: string | null; d: string; n: number; eur: number }
export interface Perdido { fecha: string; eje: string; modelo: string | undefined; d: string | null; eur: number; desperfecto: string }
export interface PorX { rep: number; coste: number; rec: number; ahorro: number }
/** Costes de reparación y ahorro por recuperar en planta (como datosIC de la vieja). valorPiston: € de un pistón de ese Ø. */
export function datosCostes(D: DatosEjes, k: Periodo, salvados: Salvado[], diametros: string[], valorPiston: (d: string) => number, h = hoy()) {
  const P = periodo(k, h), en = (f: string | null) => !!f && f >= P.d && f <= P.h;
  const reps = D.reps.filter((r) => r.resultado !== 'anulada');
  const recib = reps.filter((r) => r.resultado === 'ok' && en(r.recibido)).map((r) => ({ r, mod: modeloDeEje(D, r.eje_id), c: costeRep(D, r) }));
  const env = reps.filter((r) => en(r.enviado));
  const taller = reps.filter((r) => r.enviado && !r.resultado).map((r) => ({ r, mod: modeloDeEje(D, r.eje_id), c: costeRep(D, r) }));
  const recu = [...D.cuarentena.filter((q) => q.resuelta === 'recuperado' && en(q.resuelta_en ?? q.fecha)).map((q) => ({ f: q.resuelta_en ?? q.fecha, mod: q.modelos[0], ah: precioModelo(D, q.modelos[0]), maq: q.maquina_id, ini: q.fecha })),
    // un eje preparado que al final se arregla en planta («Recuperado en planta» en su ficha) también es ahorro
    ...D.reps.filter((r) => r.recuperado && r.resultado === 'anulada' && en(r.recibido ?? r.alta)).map((r) => { const mod = modeloDeEje(D, r.eje_id); return { f: r.recibido ?? r.alta, mod, ah: mod ? precioModelo(D, mod) : 0, maq: r.maquina_id, ini: r.alta }; })];
  const vacio = (): PorX => ({ rep: 0, coste: 0, rec: 0, ahorro: 0 });
  const porMod = new Map<string, PorX>(), porMes = new Map<string, PorX>();
  const de = (M: Map<string, PorX>, k2: string) => { if (!M.has(k2)) M.set(k2, vacio()); return M.get(k2)!; };
  recib.forEach((x) => { const a = de(porMod, x.mod ?? '—'), b = de(porMes, x.r.recibido!.slice(0, 7)); a.rep++; a.coste += x.c.v; b.rep++; b.coste += x.c.v; });
  recu.forEach((x) => { const a = de(porMod, x.mod ?? '—'), b = de(porMes, x.f.slice(0, 7)); a.rec++; a.ahorro += x.ah; b.rec++; b.ahorro += x.ah; });
  const sinPrecio = [...new Set([...recib.filter((x) => !x.c.v).map((x) => x.mod), ...recu.filter((x) => !x.ah).map((x) => x.mod), ...taller.filter((x) => !x.c.v).map((x) => x.mod)])]
    .filter(Boolean).map((id) => D.modelos.find((m) => m.id === id)?.codigo ?? '').filter(Boolean);
  const sal = salvados.filter((s) => en(s.fecha));
  const perd: Perdido[] = reps.filter((r) => en(r.enviado) && /agarr/i.test(r.desperfecto ?? '')).map((r) => {
    const d = diametroDeTexto(r.desperfecto, diametros);
    return { fecha: r.enviado!, eje: D.ejes.find((e) => e.id === r.eje_id)?.codigo ?? '', modelo: modeloDeEje(D, r.eje_id), d, eur: d ? valorPiston(d) : 0, desperfecto: r.desperfecto ?? '' };
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const nEnv = env.length, pctPlanta = recu.length + nEnv ? Math.round((recu.length / (recu.length + nEnv)) * 1000) / 10 : null;
  const suma = <T,>(L: T[], f: (x: T) => number) => L.reduce((s, x) => s + f(x), 0);
  return { P, recib, env, taller, recu, pctPlanta, porMod, porMes, sinPrecio, sal, nSal: suma(sal, (x) => x.n), eurSal: suma(sal, (x) => x.eur), perd, eurPerd: suma(perd, (x) => x.eur),
    coste: suma(recib, (x) => x.c.v), ahorro: suma(recu, (x) => x.ah), costeTaller: suma(taller, (x) => x.c.v) };
}
export type DatosCostes = ReturnType<typeof datosCostes>;

const diasEntre = (a: string, b: string) => Math.round((new Date(`${b}T12:00`).getTime() - new Date(`${a}T12:00`).getTime()) / 864e5);
/** Análisis de reparaciones (como analisisEjes de la vieja): por mes del año, los ejes que más van y plazo/calidad por albarán. */
export function analisis(D: DatosEjes, h = hoy()) {
  const all = D.reps.filter((r) => r.enviado && r.resultado !== 'anulada'), ano = h.slice(0, 4);
  const meses = new Map<number, { e: number; r: number }>();
  const mes = (n: number) => { if (!meses.has(n)) meses.set(n, { e: 0, r: 0 }); return meses.get(n)!; };
  all.forEach((r) => { if (r.enviado!.startsWith(ano)) mes(+r.enviado!.slice(5, 7)).e++; if (r.resultado === 'ok' && r.recibido?.startsWith(ano)) mes(+r.recibido.slice(5, 7)).r++; });
  const pe = new Map<string, { n: number; d: number; u: string }>();
  all.forEach((r) => { const x = pe.get(r.eje_id) ?? { n: 0, d: 0, u: '' }; x.n++; x.d += diasEntre(r.enviado!, r.resultado && r.recibido ? r.recibido : h); if (r.enviado! > x.u) x.u = r.enviado!; pe.set(r.eje_id, x); });
  const top = [...pe.entries()].sort((a, b) => b[1].n - a[1].n || b[1].d - a[1].d).slice(0, 10).map(([id, x]) => ({ eje: D.ejes.find((e) => e.id === id), ...x }));
  const pa = new Map<string, { n: number; d: number; nk: number; f: string }>();
  all.filter((r) => r.albaran && r.resultado).forEach((r) => { const x = pa.get(r.albaran!) ?? { n: 0, d: 0, nk: 0, f: '' }; x.n++; x.d += diasEntre(r.enviado!, r.recibido ?? r.enviado!); if (r.nook) x.nk++; if ((r.recibido ?? '') > x.f) x.f = r.recibido ?? ''; pa.set(r.albaran!, x); });
  const albaranes = [...pa.entries()].sort((a, b) => b[1].f.localeCompare(a[1].f)).slice(0, 15).map(([alb, x]) => ({ alb, ...x }));
  return { ano, meses: [...meses.entries()].sort((a, b) => a[0] - b[0]), top, albaranes };
}

// ===== Previsión de ejes (como sugEjes de la vieja) =====
export interface PrevEje { m: Modelo; nombre: string; n: number; ritmo: number; mes: number; maquinas: number; planta: number; repuesto: number; taller: number; preparados: number;
  total: number; pend: number; pedidos: number; minimo: number; ideal: number; ahora: number; bajo: boolean; pedir: number; faltan: number }
/** Mínimo e ideal en planta por grupo de modelos: los puestos en máquina + los que pueden ir a reparar mientras el taller trae uno
 *  (Poisson con el ritmo del último año, al nivel de servicio). Si en planta quedan el mínimo o menos, pedir hasta el ideal (un mes). */
export function previsionEjes(D: DatosEjes, nivel: 90 | 95 | 99, h = hoy()) {
  const t = plazoTaller(D), taller = t.n >= 5 ? Math.max(1, Math.round(t.med ?? 7)) : 7;
  const fecha = (r: Reparacion) => r.alta || r.enviado || '';
  const rs = D.reps.filter((r) => r.resultado !== 'anulada' && !r.recuento && fecha(r));
  const dm = (() => { const d = new Date(`${h.slice(0, 7)}-01T12:00`); d.setMonth(d.getMonth() + 2, 0); return d.getDate(); })();
  if (!rs.length) return { taller, dias: 0, dm, L: [] as PrevEje[] };
  const hace = new Date(`${h}T12:00`); hace.setDate(hace.getDate() - 365);
  const f0 = rs.map(fecha).sort()[0], lim = hace.toISOString().slice(0, 10), ini = f0 < lim ? lim : f0;
  const dias = Math.max(1, Math.round((new Date(`${h}T12:00`).getTime() - new Date(`${ini}T12:00`).getTime()) / 864e5) + 1);
  const tr = tasaRecup(D), q = (mu: number) => cuantil(mu, mu, nivel, true);
  const L = grupos(D).map((m): PrevEje => {
    const ids = new Set(grupo(D, m).map((x) => x.id)), es = D.ejes.filter((e) => ids.has(e.modelo_id));
    const pd = cuarentenaDeGrupo(D, m), pend = pd.length;
    const n = rs.filter((r) => fecha(r) >= ini && ids.has(modeloDeEje(D, r.eje_id) ?? '')).length + pd.reduce((s, x) => s + (x.motivo === D.conf.agarrotado ? 1 - tr : 1), 0);
    const ritmo = n / dias, maquinas = maquinasGrupo(D, m);
    const planta = Math.max(0, es.filter((e) => e.estado === 'planta').length - pend);
    const enTaller = es.filter((e) => e.estado === 'reparacion' || e.estado === 'devuelto'), tal = enTaller.length;
    const minimo = maquinas + q(ritmo * taller), ideal = Math.max(minimo + (ritmo > 0 ? 1 : 0), maquinas + q(ritmo * (taller + 30)));
    const pedidos = enTaller.filter((e) => abiertaDe(D, e.id)?.traer).length, llegados = es.filter((e) => e.estado === 'revisar').length;
    const bajo = planta <= minimo;
    const pedir = bajo ? Math.max(0, Math.min(tal, Math.max(0, ideal - planta - llegados)) - pedidos) : 0;
    const faltan = bajo ? Math.max(0, ideal - planta - tal - llegados) : 0;
    return { m, nombre: nombreGrupo(D, m), n, ritmo, mes: ritmo * dm, maquinas, planta, repuesto: Math.max(0, planta - maquinas), taller: tal, preparados: es.filter((e) => e.estado === 'preparado').length,
      total: es.length, pend, pedidos, minimo, ideal, ahora: minimoGrupo(D, m), bajo, pedir, faltan };
  });
  return { taller, dias, dm, L };
}

// ===== Albarán del taller leído con una foto =====
/** El código de un eje en un texto, con separadores flexibles y sin pegarse a otra cifra (2.8.J-1 no es 2.8.J-10). */
function reEje(cod: string) {
  const cs = cod.toUpperCase().replace(/[^A-Z0-9]/g, '').split('');
  if (cs.length < 3) return null;
  return new RegExp(`(?:^|[^A-Z0-9])${cs.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s.\\-/_]*')}(?![0-9])`);
}
/** Los ejes de la lista que salen en el texto (si dos encajan en la misma línea, el de código más largo). */
export function ejesEnTexto(texto: string, lista: Eje[]) {
  const vistos = new Map<string, string>();
  texto.replace(/\r/g, '').split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach((l) => {
    const T = l.toUpperCase();
    let mejor: Eje | null = null;
    lista.forEach((e) => { const r = reEje(e.codigo); if (r && r.test(T) && (!mejor || e.codigo.length > mejor.codigo.length)) mejor = e; });
    if (mejor && !vistos.has((mejor as Eje).id)) vistos.set((mejor as Eje).id, l);
  });
  return vistos;
}
/** Nº de albarán y fecha que se leen en el texto. */
export function cabeceraAlbaran(texto: string) {
  const m = texto.match(/alb[aá]r[aá]n[^\n\d]{0,25}?([A-Z]{0,4}[-/]?\d[\dA-Z\-/]{1,})/i), fm = texto.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  let fecha = '';
  if (fm) { let y = +fm[3]; if (y < 100) y += 2000; const mm = +fm[2], dd = +fm[1]; if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) fecha = `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; }
  return { albaran: m ? m[1] : '', fecha };
}
