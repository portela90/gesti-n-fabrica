// Coladas: carga y cuentas. Las cuentas son las de la app vieja pasadas tal cual (00-principio.js: saldos, kgAp, bloques, estado,
// fifoLista; 06: dondeEn; 09: kgVis) para que el stock salga igual. Lo que en la vieja estaba escrito en el programa (las naves, las
// aleaciones, los relevos) sale de la base de datos: naves = nucleo.centros, aleaciones = coladas.aleaciones, relevos = nucleo.turnos.
// Por dentro se usa la misma forma que la vieja: un apunte es {t, i, f, u, o, d, fa, kg, …} y una colada {id, nombre, nave, material, …},
// con nave = id del centro y material = id de la aleación.
import { useCallback, useEffect, useState } from 'react';
import type { Regla } from '../componentes/Reglas';
import type { DefInf } from '../componentes/Generador';
import { nucleo, supabase } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';

export const col = () => supabase.schema('coladas');

export interface Aleacion { id: string; codigo: string; nombre: string; color: string; palabras: string[]; orden: number; baja: string | null }
export interface Nave { id: string; nombre: string; orden: number }
export interface Turno { id: string; nombre: string; orden: number; inicio: string | null; fin: string | null }
export interface Proveedor { id: string; nombre: string }
/** Una colada, con la forma de la vieja. */
export interface Lote {
  id: string; nombre: string; nave: string; material: string; donde: 'nave' | 'externo'; kgInv: number; fardosInv: number;
  entrada: string | null; albaran: string | null; proveedor: string | null; proveedor_id: string | null; obs: string | null; sinAlb: boolean;
  /** Fotos del certificado de calidad que manda el proveedor. */
  cert?: string[];
}
/** Un apunte, con la forma de la vieja. */
export interface Mov {
  i: string; t: 'E' | 'C' | 'A' | 'G' | 'T'; f: string; u?: string | null; o?: string | null; d?: string | null; fa?: number | null; kg?: number | null;
  nv?: string | null; ml?: string | null; n?: string | null; a?: string | null; p?: string | null; ft?: string | null; kb?: number | null;
  h?: boolean; aj?: boolean; sa?: boolean; ed?: string | null; ts: number; extra: Record<string, unknown>;
}
export interface Maquina { id: string; codigo: string; nave: string }
/** Un cambio de máquina (o del cargador de una nave), con la forma de la vieja: m = id de la máquina o «CARG|<nave>». */
export interface EvMaq { i: string; f: string; u: string | null; m: string; on: boolean; al: string | null; cu: boolean }
export interface Paro { id: string; f: string; nave: string; u: string; g: boolean }
/** Un recuento diario de una nave (rdh de la vieja): c = {colada: fardos contados}. */
export interface Recuento { id: string; nave: string; f: string; u: string | null; hora: string | null; ts: number; c: Record<string, number> }
/** Un hornero: su ficha de trabajador (id = la persona). */
export interface Hornero { id: string; n: string; baja: boolean }
/** Una casilla de horneros: de una semana (lunes) o de un día (fecha). */
export interface CasillaHorn { id: string; lunes?: string; fecha?: string; nave: string; u: string; puesto: 'carga' | 'cuchara'; personas: string[] }
export interface DatosColadas {
  emp: string; aleaciones: Aleacion[]; naves: Nave[]; turnos: Turno[]; proveedores: Proveedor[];
  lotes: Lote[]; movs: Mov[]; cerrados: Set<string>;
  minimos: Record<string, number>; granalla: { inicial: number; min: number };
  maquinas: Maquina[]; maqEv: EvMaq[]; paros: Paro[];
  relevosSemana: number[]; calendario: Record<string, number>; cargador: { roto?: number; recup?: number };
  recuentos: Recuento[]; horneros: Hornero[]; hornSem: CasillaHorn[]; hornDia: CasillaHorn[];
  rotacion: Record<string, string>; envioParte: { tel?: string; email?: string };
  /** Cierre de mes: quién y cuándo cerró cada mes, los recuentos físicos, las cifras de la fábrica y los cierres mandados. */
  cerradoInfo: Record<string, { ts: string; por: string | null }>; recFis: RecFis[];
  fab: Record<string, Record<string, { ini?: number; ent?: number; con?: number; fin?: number }>>; cierres: Record<string, { enviado?: string; omitido?: string; a?: string }>;
  /** Qué ajustes piden visto bueno: desde un día, de más de X kg. */
  aprob: { desde?: string; ajuste_kg?: number };
  /** Precios del aluminio (€/t) por mes, proveedor (null = general) y aleación; nº de pedido por mes y proveedor; los proveedores de aluminio. */
  precios: { mes: string; prov: string | null; mat: string; eur: number }[]; pedidos: { mes: string; prov: string; numero: string }[]; provAlu: string[];
  /** El plan: camiones contratados, camiones del calendario, consumo previsto forzado, nave de cada proveedor, colores y reglas de descarga. */
  planCam: PlanCam[]; planEnt: PlanEnt[]; planConsumo: Record<string, Record<string, number>>; naveProv: Record<string, string>; colorProv: Record<string, string>;
  descargas: { max?: Record<string, number>; sin?: number[] };
  /** Incidencias del material (para reclamar al proveedor) y los tipos que se ofrecen. */
  incid: Incid[]; tiposIncid: string[];
  /** Reglas automáticas (avisan en la campana) e informes especiales del generador. */
  reglas: Regla[]; informes: DefInf[];
}
/** Una incidencia con una colada: estado abierta → reclamada → cerrada. */
export interface Incid {
  id: string; f: string; lote: string | null; colada: string | null; nave: string | null; mat: string | null; prov: string | null; tipo: string;
  estado: 'abierta' | 'reclamada' | 'cerrada'; fa: number | null; kg: number | null; nota: string | null; ft: string | null; por: string | null; fr: string | null; fc: string | null; ts: number;
}
/** Los de la vieja, si la unidad de trabajo no ha puesto los suyos. */
export const TIPOS_INCID = ['Fardos sucios o con barro', 'Mojados o con humedad', 'Aleación o colada equivocada', 'Faltan fardos', 'El peso no cuadra',
  'Etiqueta mal o sin etiqueta', 'Fardos rotos o mal flejados', 'Llegó tarde o fuera de horario', 'Otro'];
export interface PlanCam { id: string; mes: string; p: string; m: string; n: number; orden: number }
/** Un camión del calendario, con la forma de la vieja: k = «nave|aleación» o '' (por decidir); o = C (camión) o B (del externo). */
export interface PlanEnt { id: string; f: string; k: string; fa: number; o: 'C' | 'B'; p: string | null; extra: boolean; auto: boolean; rec: null | { f: string; l: string | null; k: string | null; parte: boolean } }
/** Un recuento físico (cfg.recuentos de la vieja): n contadas de las que había (de) y los ajustes (dif). */
export interface RecFis { f: string; nave: string; donde: 'nave' | 'externo'; n: number; de: number; dif: number }

interface FilaApunte {
  id: string; tipo: Mov['t']; fecha: string; turno_id: string | null; colada_o: string | null; colada_d: string | null; fardos: number | null; kg: number | null;
  centro_id: string | null; aleacion_id: string | null; nota: string | null; albaran: string | null; proveedor_id: string | null; foto: string | null;
  kg_bascula: number | null; historico: boolean; es_ajuste: boolean; sin_albaran: boolean; editado: string | null; orden: number; extra: Record<string, unknown>;
}
interface FilaColada {
  id: string; nombre: string; aleacion_id: string; centro_id: string; externo: boolean; proveedor_id: string | null; albaran: string | null; entrada: string | null;
  fardos_ini: number; kg_ini: number; obs: string | null; sin_albaran: boolean; extra?: Record<string, unknown> | null;
}
const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));
export const aMov = (r: FilaApunte): Mov => ({
  i: r.id, t: r.tipo, f: r.fecha, u: r.turno_id, o: r.colada_o, d: r.colada_d, fa: num(r.fardos), kg: num(r.kg), nv: r.centro_id, ml: r.aleacion_id, n: r.nota,
  a: r.albaran, p: r.proveedor_id, ft: r.foto, kb: num(r.kg_bascula), h: r.historico, aj: r.es_ajuste, sa: r.sin_albaran, ed: r.editado, ts: Number(r.orden), extra: r.extra ?? {},
});
/** Un apunte de la forma de la vieja → fila de la base de datos. */
export const aFila = (m: Mov, emp: string) => ({
  empresa_id: emp, tipo: m.t, fecha: m.f, turno_id: m.u ?? null, colada_o: m.o ?? null, colada_d: m.d ?? null, fardos: m.fa ?? null, kg: m.kg ?? null,
  centro_id: m.nv ?? null, aleacion_id: m.ml ?? null, nota: m.n ?? null, albaran: m.a ?? null, proveedor_id: m.p ?? null, foto: m.ft ?? null, kg_bascula: m.kb ?? null,
  historico: !!m.h, es_ajuste: !!m.aj, sin_albaran: !!m.sa, editado: m.ed ?? null, orden: m.ts, extra: m.extra ?? {},
});

async function todas<T>(q: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const o: T[] = [];
  for (let a = 0; ; a += 1000) {
    const { data, error } = await q(a, a + 999);
    if (error) throw new Error(error.message);
    const L = (data ?? []) as T[]; o.push(...L);
    if (L.length < 1000) return o;
  }
}

export async function cargarColadas(emp: string): Promise<DatosColadas> {
  // precios y pedidos: si todavía no están en la base de datos (o no se pueden ver), sin ellos
  const suave = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
  const [al, nv, tu, pr, co, ap, mc, aj, ac, me, pa, rc, hn, hs, hd, rf, pc, pd, plc, ple, inc] = await Promise.all([
    col().from('aleaciones').select('*').eq('empresa_id', emp).order('orden').order('codigo'),
    nucleo().from('centros').select('id, nombre, orden').eq('empresa_id', emp).is('baja', null).order('orden').order('nombre'),
    nucleo().from('turnos').select('id, nombre, orden, inicio, fin').eq('empresa_id', emp).is('baja', null).order('orden'),
    nucleo().from('proveedores').select('id, nombre').eq('empresa_id', emp),
    todas<FilaColada>((a, b) => col().from('coladas').select('*').eq('empresa_id', emp).order('entrada').range(a, b)),
    todas<FilaApunte>((a, b) => col().from('apuntes').select('*').eq('empresa_id', emp).order('fecha').order('orden').range(a, b)),
    col().from('meses_cerrados').select('mes, cerrado, cerrado_por').eq('empresa_id', emp),
    nucleo().from('ajustes').select('clave, valor').eq('empresa_id', emp).eq('modulo', 'coladas'),
    nucleo().from('activos').select('id, codigo, centro_id, tipos_activo(codigo)').eq('empresa_id', emp).is('baja', null),
    todas<{ id: string; fecha: string; turno_id: string | null; clase: string; activo_id: string | null; centro_id: string | null; en_marcha: boolean; aleacion_id: string | null; granalla: boolean }>(
      (a, b) => col().from('maquinas_eventos').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
    todas<{ id: string; fecha: string; centro_id: string; turno_id: string; granalla: boolean }>((a, b) => col().from('paros').select('*').eq('empresa_id', emp).range(a, b)),
    todas<{ id: string; centro_id: string; fecha: string; turno_id: string | null; hora: string | null; contado: Record<string, number>; creado: string }>(
      (a, b) => col().from('recuentos').select('*').eq('empresa_id', emp).order('creado').range(a, b)),
    col().rpc('horneros_lista', { p_empresa: emp }),
    todas<{ id: string; lunes: string; centro_id: string; turno_id: string; puesto: 'carga' | 'cuchara'; personas: string[] }>((a, b) => col().from('horneros_semana').select('*').eq('empresa_id', emp).range(a, b)),
    todas<{ id: string; fecha: string; centro_id: string; turno_id: string; puesto: 'carga' | 'cuchara'; personas: string[] }>((a, b) => col().from('horneros_dia').select('*').eq('empresa_id', emp).range(a, b)),
    todas<{ fecha: string; centro_id: string; externo: boolean; contadas: number; de: number; ajustes: number }>((a, b) => col().from('recuentos_fisicos').select('*').eq('empresa_id', emp).range(a, b)),
    suave(todas<{ mes: string; proveedor_id: string | null; aleacion_id: string; eur_t: number }>((a, b) => col().from('precios').select('mes, proveedor_id, aleacion_id, eur_t').eq('empresa_id', emp).range(a, b))),
    suave(todas<{ mes: string; proveedor_id: string; numero: string }>((a, b) => col().from('pedidos').select('mes, proveedor_id, numero').eq('empresa_id', emp).range(a, b))),
    suave(todas<{ id: string; mes: string; proveedor_id: string; aleacion_id: string; camiones: number; orden: number }>((a, b) => col().from('plan_camiones').select('*').eq('empresa_id', emp).range(a, b))),
    suave(todas<{ id: string; fecha: string; centro_id: string | null; aleacion_id: string | null; fardos: number; tipo: 'C' | 'B'; proveedor_id: string | null; extra: boolean; auto: boolean;
      rec_fecha: string | null; rec_colada: string | null; rec_centro: string | null; rec_aleacion: string | null; rec_parte: boolean }>((a, b) => col().from('plan_entradas').select('*').eq('empresa_id', emp).range(a, b))),
    suave(todas<{ id: string; fecha: string; colada_id: string | null; colada: string | null; centro_id: string | null; aleacion_id: string | null; proveedor_id: string | null; tipo: string;
      estado: Incid['estado']; fardos: number | null; kg: number | null; nota: string | null; foto: string | null; por: string | null; f_reclamada: string | null; f_cerrada: string | null; creado: string }>(
      (a, b) => col().from('incidencias').select('*').eq('empresa_id', emp).range(a, b))),
  ]);
  for (const r of [al, nv, tu, pr, mc, aj, ac, hn]) if (r.error) throw new Error(r.error.message);
  const proveedores = (pr.data ?? []) as Proveedor[];
  const pn = new Map(proveedores.map((p) => [p.id, p.nombre]));
  const ajustes = new Map(((aj.data ?? []) as { clave: string; valor: unknown }[]).map((x) => [x.clave, x.valor]));
  const g = (ajustes.get('granalla') ?? {}) as { inicial?: number; min?: number };
  return {
    emp, aleaciones: ((al.data ?? []) as Aleacion[]).sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo, 'es', { numeric: true })),
    naves: ((nv.data ?? []) as Nave[]).sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es', { numeric: true })),
    turnos: ((tu.data ?? []) as Turno[]).sort((a, b) => a.orden - b.orden), proveedores,
    lotes: co.map((c) => ({
      id: c.id, nombre: c.nombre, nave: c.centro_id, material: c.aleacion_id, donde: c.externo ? 'externo' : 'nave', kgInv: Number(c.kg_ini) || 0, fardosInv: Number(c.fardos_ini) || 0,
      entrada: c.entrada, albaran: c.albaran, proveedor: c.proveedor_id ? pn.get(c.proveedor_id) ?? null : null, proveedor_id: c.proveedor_id, obs: c.obs, sinAlb: c.sin_albaran,
      cert: Array.isArray(c.extra?.cert) ? (c.extra!.cert as string[]) : undefined,
    })),
    movs: ap.map(aMov),
    cerrados: new Set(((mc.data ?? []) as { mes: string }[]).map((x) => x.mes)),
    minimos: (ajustes.get('minimos') ?? {}) as Record<string, number>,
    granalla: { inicial: Number(g.inicial) || 0, min: Number(g.min) || 0 },
    // las máquinas de Coladas: las inyectoras del núcleo que tienen nave
    maquinas: ((ac.data ?? []) as unknown as { id: string; codigo: string; centro_id: string | null; tipos_activo: { codigo: string } | null }[])
      .filter((a) => a.centro_id && (a.tipos_activo?.codigo ?? 'inyectora') === 'inyectora')
      .map((a) => ({ id: a.id, codigo: a.codigo, nave: a.centro_id! }))
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })),
    maqEv: me.map((e) => ({ i: e.id, f: e.fecha, u: e.turno_id, m: e.clase === 'cargador' ? `CARG|${e.centro_id}` : e.activo_id!, on: e.en_marcha, al: e.aleacion_id, cu: e.granalla })),
    paros: pa.map((p) => ({ id: p.id, f: p.fecha, nave: p.centro_id, u: p.turno_id, g: p.granalla })),
    relevosSemana: Array.isArray(ajustes.get('relevos_semana')) ? (ajustes.get('relevos_semana') as number[]) : [0, 3, 3, 3, 3, 2, 0],
    calendario: (ajustes.get('calendario') ?? {}) as Record<string, number>,
    cargador: (ajustes.get('cargador') ?? {}) as { roto?: number; recup?: number },
    recuentos: rc.map((r) => ({ id: r.id, nave: r.centro_id, f: r.fecha, u: r.turno_id, hora: r.hora, ts: new Date(r.creado).getTime(), c: r.contado ?? {} })).sort((a, b) => a.ts - b.ts),
    horneros: ((hn.data ?? []) as { persona_id: string; nombre: string; baja: string | null }[]).map((h) => ({ id: h.persona_id, n: h.nombre, baja: !!h.baja }))
      .sort((a, b) => a.n.localeCompare(b.n, 'es')),
    hornSem: hs.map((x) => ({ id: x.id, lunes: x.lunes, nave: x.centro_id, u: x.turno_id, puesto: x.puesto, personas: x.personas ?? [] })),
    hornDia: hd.map((x) => ({ id: x.id, fecha: x.fecha, nave: x.centro_id, u: x.turno_id, puesto: x.puesto, personas: x.personas ?? [] })),
    rotacion: (ajustes.get('rotacion') ?? {}) as Record<string, string>,
    envioParte: (ajustes.get('envio_parte') ?? {}) as { tel?: string; email?: string },
    cerradoInfo: Object.fromEntries(((mc.data ?? []) as { mes: string; cerrado: string; cerrado_por: string | null }[]).map((x) => [x.mes, { ts: x.cerrado, por: x.cerrado_por }])),
    recFis: rf.map((x) => ({ f: x.fecha, nave: x.centro_id, donde: x.externo ? 'externo' : 'nave', n: x.contadas, de: x.de, dif: x.ajustes })),
    fab: (ajustes.get('fab') ?? {}) as DatosColadas['fab'],
    cierres: (ajustes.get('cierres') ?? {}) as DatosColadas['cierres'],
    aprob: (ajustes.get('aprobaciones') ?? {}) as DatosColadas['aprob'],
    precios: pc.map((x) => ({ mes: x.mes, prov: x.proveedor_id, mat: x.aleacion_id, eur: Number(x.eur_t) })),
    pedidos: pd.map((x) => ({ mes: x.mes, prov: x.proveedor_id, numero: x.numero })),
    // los proveedores de aluminio: los del ajuste o, si no está, los que tienen alguna colada
    provAlu: Array.isArray(ajustes.get('proveedores')) ? (ajustes.get('proveedores') as string[])
      : [...new Set(co.map((c) => c.proveedor_id).filter(Boolean) as string[])],
    planCam: plc.map((x) => ({ id: x.id, mes: x.mes, p: x.proveedor_id, m: x.aleacion_id, n: x.camiones, orden: x.orden })).sort((a, b) => a.orden - b.orden),
    planEnt: ple.map((x) => ({ id: x.id, f: x.fecha, k: x.centro_id && x.aleacion_id ? key(x.centro_id, x.aleacion_id) : '', fa: x.fardos, o: x.tipo, p: x.proveedor_id, extra: x.extra, auto: x.auto,
      rec: x.rec_fecha ? { f: x.rec_fecha, l: x.rec_colada, k: x.rec_centro && x.rec_aleacion ? key(x.rec_centro, x.rec_aleacion) : null, parte: x.rec_parte } : null }))
      .sort((a, b) => a.f.localeCompare(b.f) || a.id.localeCompare(b.id)),
    planConsumo: (ajustes.get('plan_consumo') ?? {}) as Record<string, Record<string, number>>,
    naveProv: (ajustes.get('nave_proveedor') ?? {}) as Record<string, string>,
    colorProv: (ajustes.get('color_proveedor') ?? {}) as Record<string, string>,
    descargas: (ajustes.get('descargas') ?? {}) as DatosColadas['descargas'],
    incid: inc.map((x) => ({ id: x.id, f: x.fecha, lote: x.colada_id, colada: x.colada, nave: x.centro_id, mat: x.aleacion_id, prov: x.proveedor_id, tipo: x.tipo, estado: x.estado,
      fa: num(x.fardos), kg: num(x.kg), nota: x.nota, ft: x.foto, por: x.por, fr: x.f_reclamada, fc: x.f_cerrada, ts: new Date(x.creado).getTime() }))
      .sort((a, b) => b.f.localeCompare(a.f) || b.ts - a.ts),
    reglas: Array.isArray(ajustes.get('reglas')) ? (ajustes.get('reglas') as Regla[]) : [],
    informes: Array.isArray(ajustes.get('informes')) ? (ajustes.get('informes') as DefInf[]) : [],
    tiposIncid: Array.isArray(ajustes.get('tipos_incidencia')) && (ajustes.get('tipos_incidencia') as string[]).length ? (ajustes.get('tipos_incidencia') as string[]) : TIPOS_INCID,
  };
}

export function useColadas() {
  const { empresa } = useSesion();
  const [D, setD] = useState<DatosColadas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cargar = useCallback(async () => {
    try { setD(await cargarColadas(empresa!.id)); setError(null); } catch (e) { setError((e as Error).message); }
  }, [empresa]);
  useEffect(() => { void cargar(); }, [cargar]);
  // lo que se guarda desde una ventana que no tiene a mano «recargar» (p. ej. la subida del externo del recuento)
  useEffect(() => { const f = () => { void cargar(); }; window.addEventListener('coladas-recargar', f); return () => window.removeEventListener('coladas-recargar', f); }, [cargar]);
  return { D, error, cargar };
}

// =====================================================================================
// Utilidades de la vieja
// =====================================================================================
export const hoy = () => new Date().toLocaleDateString('sv-SE');
export const mesDe = (f?: string | null) => (f || hoy()).slice(0, 7);
export const key = (n: string, m: string) => `${n}|${m}`;
export const fmt = (n: number | null | undefined) => Math.round(n || 0).toLocaleString('es-ES');
export const numES = (v: unknown) => parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
export const dmy = (f?: string | null) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : '—');
export const dmyA = (f?: string | null) => (f ? f.split('-').reverse().join('/') : '');
export const sumarDias = (f: string, n: number) => { const d = new Date(f + 'T12:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
export const nombreNave = (D: DatosColadas, id?: string | null) => D.naves.find((n) => n.id === id)?.nombre ?? '';
export const aleacion = (D: DatosColadas, id?: string | null) => D.aleaciones.find((a) => a.id === id);
export const nombreAl = (D: DatosColadas, id?: string | null) => aleacion(D, id)?.nombre ?? '';
export const colorAl = (D: DatosColadas, id?: string | null) => aleacion(D, id)?.color ?? '#94a3b8';
export const nombreTurno = (D: DatosColadas, id?: string | null) => D.turnos.find((t) => t.id === id)?.nombre ?? '';
export const nomLote = (D: DatosColadas, id?: string | null) => D.lotes.find((l) => l.id === id)?.nombre ?? '?';
/** Las líneas: cada nave con cada aleación (en la vieja, «Nave 1 · AlSi9», «Nave 1 · AlSi12», «Nave 2 · AlSi9»…). */
export const lineas = (D: DatosColadas): [string, string][] => D.naves.flatMap((n) => D.aleaciones.filter((a) => !a.baja).map((a) => [n.id, a.id] as [string, string]));
export const nombreLinea = (D: DatosColadas, n: string, m: string) => `${nombreNave(D, n)} · ${nombreAl(D, m)}`;
export const mesCerrado = (D: DatosColadas, m: string) => D.cerrados.has(m);
const nomMesL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nomMes = (m: string) => `${nomMesL[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
/** El candado: un mes cerrado no se toca. Devuelve el aviso, o null si se puede. */
export function candado(D: DatosColadas, fechas: (string | null | undefined)[]) {
  const c = [...new Set(fechas.filter(Boolean).map((f) => mesDe(f)))].find((m) => mesCerrado(D, m));
  if (!c) return null;
  const nm = nomMes(c);
  return `${nm.charAt(0).toUpperCase() + nm.slice(1)} está cerrado: no se puede apuntar, cambiar ni borrar nada con fecha de ese mes. Apunta la corrección con fecha de hoy.`;
}

// =====================================================================================
// Cuentas (las de la vieja)
// =====================================================================================
/** Los apuntes hasta un día (el «corte» de la vieja). */
export const movsHasta = (D: DatosColadas, corte?: string | null) => (corte ? D.movs.filter((r) => !r.f || r.f <= corte) : D.movs);

export interface Saldo { l: Lote; ent: Mov[]; sal: Mov[]; ratio: number; rx: number; kgC: Record<string, number>; kg: number; fa: number }
export function saldos(D: DatosColadas, corte?: string | null): Record<string, Saldo> {
  const act = movsHasta(D, corte).filter((r) => !r.h);
  const res: Record<string, Saldo> = {};
  const TI = (u?: string | null) => D.turnos.findIndex((t) => t.id === u);
  D.lotes.forEach((l) => {
    const ent = act.filter((r) => r.d === l.id), sal = act.filter((r) => r.o === l.id);
    let kN = l.kgInv || 0, fN = l.fardosInv || 0;
    // los ajustes solo de kilos (0 fardos, p. ej. la diferencia de peso al acabar una colada) no cambian los kg por fardo
    ent.forEach((r) => { if (r.t === 'A' && !((r.fa ?? 0) > 0)) return; if (typeof r.kg === 'number') kN += r.kg; if (typeof r.fa === 'number') fN += r.fa; });
    res[l.id] = { l, ent, sal, ratio: fN > 0 ? Math.round((kN / fN) * 100) / 100 : 0, rx: fN > 0 ? kN / fN : 0, kgC: {}, kg: 0, fa: 0 };
  });
  // Tras cada consumo (en fardos), la colada se queda justo en fardos que quedan × kg por fardo, y ese consumo se lleva la diferencia
  // (así los redondeos no se van sumando).
  const ord = (r: Mov) => `${r.f || ''}|${TI(r.u) + 1}|${String(r.ts || 0).padStart(15, '0')}`;
  for (const id in res) {
    const s = res[id], rx = s.rx;
    const L = s.ent.map((r) => ({ r, io: 1, n: 0 })).concat(s.sal.filter((r) => r.d !== id).map((r) => ({ r, io: -1, n: 0 }))).filter((x) => !(x.io === 1 && x.r.o === id));
    L.forEach((x, n) => { x.n = n; });
    L.sort((a, b) => ord(a.r).localeCompare(ord(b.r)) || a.n - b.n);
    let kg = s.l.kgInv || 0, fa = s.l.fardosInv || 0;
    L.forEach(({ r, io }) => {
      const f = typeof r.fa === 'number' ? r.fa : 0;
      if (io === 1) { kg += typeof r.kg === 'number' ? r.kg : 0; fa += f; return; }
      if (typeof r.kg === 'number') { kg -= r.kg; fa -= f; return; }
      if (r.t === 'C' && f && rx > 0) {
        const nf = fa - f, obj = nf > 0 ? Math.round(nf * rx) : nf === 0 ? 0 : kg - Math.round(f * rx);
        s.kgC[r.i] = kg - obj; kg = obj; fa = nf; return;
      }
      fa -= f;
    });
    s.kg = kg; s.fa = fa;
  }
  return res;
}
/** Los kilos de un apunte (los de consumo en fardos, con los kilos por fardo de su colada). */
export function kgAp(r: Mov, S: Record<string, Saldo>) {
  if (typeof r.kg === 'number') return r.kg;
  if (r.t === 'C' && typeof r.fa === 'number' && r.o && S[r.o]) { const k = S[r.o].kgC?.[r.i]; return k != null ? k : Math.round(r.fa * S[r.o].ratio); }
  return 0;
}
/** Consumo medio = fardos consumidos / nº de días distintos con consumo (la fórmula del Excel de Cristian). */
export const diasConConsumo = (D: DatosColadas, corte?: string | null) => new Set(movsHasta(D, corte).filter((r) => r.t === 'C' && r.f).map((r) => r.f)).size;

export interface Bloque { nave: string; mat: string; kg: number; fa: number; kgN: number; faN: number; kgE: number; faE: number; cFa: number; cUd: number; cUdFa: number; eMes: number; medio: number; dias: number | null }
export function bloques(D: DatosColadas, diaFijo?: string | null, corte?: string | null) {
  const S = saldos(D, corte), dias = diasConConsumo(D, corte) || 1, mesAct = mesDe(hoy()), ms = movsHasta(D, corte);
  const ud = diaFijo || (() => { const f = ms.filter((r) => r.t === 'C' && !r.h && r.f).map((r) => r.f).sort(); return f.length ? f[f.length - 1] : null; })();
  const B: Record<string, Bloque> = {};
  lineas(D).forEach(([n, m]) => { B[key(n, m)] = { nave: n, mat: m, kg: 0, fa: 0, kgN: 0, faN: 0, kgE: 0, faE: 0, cFa: 0, cUd: 0, cUdFa: 0, eMes: 0, medio: 0, dias: null }; });
  D.lotes.forEach((l) => {
    const s = S[l.id]; if (!s) return; const b = B[key(l.nave, l.material)]; if (!b) return;
    b.kg += s.kg; b.fa += s.fa; if (l.donde === 'externo') { b.kgE += s.kg; b.faE += s.fa; } else { b.kgN += s.kg; b.faN += s.fa; }
  });
  ms.forEach((r) => {
    const l = D.lotes.find((x) => x.id === (r.o || r.d));
    const nv = l ? l.nave : r.nv, ml = l ? l.material : r.ml;
    if (!nv || !ml) return; const b = B[key(nv, ml)]; if (!b) return;
    if (r.t === 'C') { b.cFa += typeof r.fa === 'number' ? r.fa : 0; if (r.f === ud) { b.cUd += Math.abs(kgAp(r, S)); b.cUdFa += typeof r.fa === 'number' ? r.fa : 0; } }
    if (r.t === 'E' && !r.h && r.f && r.f.slice(0, 7) === mesAct) b.eMes += kgAp(r, S);
  });
  for (const k in B) { const b = B[k]; b.medio = Math.round((b.cFa / dias) * 100) / 100; b.dias = b.medio > 0 ? Math.round(b.faN / b.medio) : null; }
  return { S, B, ud, dias };
}
export const granallaKg = (D: DatosColadas, corte?: string | null) => movsHasta(D, corte).reduce((k, r) => (r.t === 'G' && typeof r.kg === 'number' ? k + r.kg : k), D.granalla.inicial || 0);
export type Est = 'bad' | 'warn' | 'ok' | 'na';
export function estado(b: Bloque, minimo: number): [Est, string] {
  if (b.kg < 0 || b.fa < 0) return ['bad', 'Negativo'];
  const m = minimo || 0;
  if (m <= 0) return ['na', 'Sin mínimo'];
  if (b.faN < m) return ['bad', 'Bajo mínimo'];
  if (b.faN < m * 1.35) return ['warn', 'Cerca del mínimo'];
  return ['ok', 'OK'];
}
export const minimoDe = (D: DatosColadas, n: string, m: string) => Number(D.minimos[key(n, m)]) || 0;
/** FIFO: la colada más antigua en nave de esa nave y aleación. */
export const fifoLista = (D: DatosColadas, nave: string, mat: string, S: Record<string, Saldo>) =>
  D.lotes.filter((l) => l.nave === nave && l.material === mat && l.donde === 'nave' && S[l.id] && S[l.id].fa > 0)
    .sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '') || a.nombre.localeCompare(b.nombre, 'es'));
/** Dónde estaba una colada un día: si después se subió entera del externo, ese día estaba en el externo. */
export const dondeEn = (D: DatosColadas, l: Lote, f: string) =>
  l.donde === 'nave' && D.movs.some((r) => r.t === 'T' && r.o === l.id && r.d === l.id && r.f > f) ? 'externo' : l.donde;
/** Con 0 fardos, los kg sueltos son redondeo del kg/fardo: se muestran como 0. */
export const kgVis = (b: { fa: number; kg: number; ratio?: number }) => (b.fa === 0 && Math.abs(b.kg) < Math.max(1, b.ratio || 0) ? 0 : b.kg);
