// Pistones (trozo 2a): datos y cuentas, las de la app vieja (puEstado, puCambiosZona, puUrge, valor de la chatarra…).
// Diámetros, motivos, destinos, rebajes y taller vienen del ajuste «pistones» (Almacén → Ajustes), nunca del código.
import { alm, dias, hoy, nivel, plazoDe, stockDe, sumarDias, todas, type Articulo, type Catalogo } from './datos';
import { laborables } from './ejes';
import type { Guardada } from './cola';

export interface Destino { codigo: string; nombre: string; zona?: boolean; en_eje?: boolean }
export interface ConfPistones {
  familia: string; diametros: string[]; motivos: string[]; destinos: Destino[]; rebaje: Record<string, string[]>;
  taller: string | null; plazo_defecto: number;
}
export interface Cambio {
  id: string; fecha: string; activo_id: string; diametro: string; cantidad: number; motivo: string | null; destino: string | null;
  persona_id: string | null; quien_texto: string | null; relevo: string | null; gestor_id: string | null; nota: string | null;
  movimiento_id: string | null; origen: string | null; extra: Record<string, unknown>; creado: string; creado_por: string | null;
}
export interface Marca { id: string; piston_id: string | null; movimiento_id: string | null; fecha: string; creado_por: string | null }
export type TipoUsado = 'cuenta' | 'clasif' | 'envio' | 'recep' | 'chat' | 'saca' | 'pesa';
type PorD = Record<string, number>;
export interface Usado { id: string; fecha: string; tipo: TipoUsado; datos: Record<string, unknown>; movimientos: string[]; creado: string; creado_por: string | null }
export interface DatosPistones { conf: ConfPistones; cambios: Cambio[]; sap: Marca[]; usados: Usado[]; chatarra: { eur_kg_ref: number | null; pesos: PorD };
  informe: { nombre?: string; email?: string; telefono?: string; ultimo?: string; enviado_en?: string } }

export const CONF_VACIA: ConfPistones = { familia: 'piston', diametros: [], motivos: [], destinos: [], rebaje: {}, taller: null, plazo_defecto: 28 };

export async function cargarPistones(emp: string, ajustes: Map<string, unknown>): Promise<DatosPistones> {
  const [cambios, sap, usados] = await Promise.all([
    todas<Cambio>((a, b) => alm().from('pistones').select('*').eq('empresa_id', emp).order('fecha').order('creado').range(a, b)),
    todas<Marca>((a, b) => alm().from('sap').select('id, piston_id, movimiento_id, fecha, creado_por').eq('empresa_id', emp).range(a, b)),
    todas<Usado>((a, b) => alm().from('usados').select('*').eq('empresa_id', emp).order('fecha').order('creado').range(a, b)),
  ]);
  const ch = (ajustes.get('chatarra') ?? {}) as { eur_kg_ref?: number; pesos?: PorD };
  return {
    conf: { ...CONF_VACIA, ...((ajustes.get('pistones') ?? {}) as Partial<ConfPistones>) },
    cambios, sap, usados, chatarra: { eur_kg_ref: ch.eur_kg_ref ?? null, pesos: ch.pesos ?? {} },
    informe: (ajustes.get('informe_pistones') ?? {}) as DatosPistones['informe'],
  };
}

/** Lo apuntado sin red (cambios de pistón y usados), ya puesto en los datos para que se vea como si se hubiera mandado. */
export function conColaPistones(P: DatosPistones, G: Guardada[]): DatosPistones {
  const ya = new Set(P.cambios.map((x) => x.id)), yaU = new Set(P.usados.map((x) => x.id));
  const cambios = [...P.cambios], usados = [...P.usados];
  for (const a of G) {
    if (a.tipo !== 'rpc') continue;
    if (a.fn === 'apuntar_cambio_piston') {
      const p = a.args.p as Record<string, unknown>, id = String(p.id);
      if (ya.has(id)) continue;
      cambios.push({ id, fecha: String(p.fecha), activo_id: String(p.activo), diametro: String(p.diametro), cantidad: Number(p.cantidad) || 1,
        motivo: (p.motivo as string) || null, destino: (p.destino as string) || null, persona_id: (p.persona as string) || null, quien_texto: null,
        relevo: (p.relevo as string) || null, gestor_id: (p.gestor as string) || null, nota: (p.nota as string) || null,
        movimiento_id: p.descontar ? `cola-${id}` : null, origen: null, extra: { ...((p.extra as Record<string, unknown>) ?? {}), sin_enviar: true }, creado: a.en, creado_por: null });
    } else if (a.fn === 'apuntar_usados') {
      const id = String(a.args.p_id);
      if (yaU.has(id)) continue;
      usados.push({ id, fecha: String(a.args.p_fecha), tipo: a.args.p_tipo as TipoUsado, datos: { ...((a.args.p_datos as Record<string, unknown>) ?? {}), sin_enviar: true },
        movimientos: ((a.args.p_entradas as unknown[]) ?? []).map((_, i) => `cola-${id}-${i}`), creado: a.en, creado_por: null });
    }
  }
  if (cambios.length === P.cambios.length && usados.length === P.usados.length) return P;
  const ord = (x: { fecha: string; creado: string }, y: { fecha: string; creado: string }) => x.fecha.localeCompare(y.fecha) || x.creado.localeCompare(y.creado);
  return { ...P, cambios: cambios.sort(ord), usados: usados.sort(ord) };
}

const n = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const orden = (a: { fecha: string; creado: string }, b: { fecha: string; creado: string }) => a.fecha.localeCompare(b.fecha) || a.creado.localeCompare(b.creado);
const despues = (x: { fecha: string; creado: string }, m: { fecha: string; creado: string }) => x.fecha > m.fecha || (x.fecha === m.fecha && x.creado > m.creado);

/** El artículo del pistón de un diámetro: el de la familia de pistones con ese Ø en su ficha. */
export function articuloDe(c: Catalogo, conf: ConfPistones, d: string): Articulo | null {
  const fam = c.familias.find((f) => f.codigo === conf.familia)?.id;
  return c.articulos.find((a) => !a.baja && a.familia_id === fam && String(c.fichas.get(a.id)?.atributos?.diametro ?? '') === d) ?? null;
}
export const esPiston = (c: Catalogo, conf: ConfPistones, art: string) => {
  const fam = c.familias.find((f) => f.codigo === conf.familia)?.id;
  return !!fam && c.articulos.find((a) => a.id === art)?.familia_id === fam;
};
/** El diámetro del último cambio en esa máquina (para proponerlo). */
export const ultimoDiametro = (cambios: Cambio[], activo: string) => [...cambios].reverse().find((x) => x.activo_id === activo)?.diametro ?? null;
/** Nave (centro) de un cambio: la de su máquina. */
export const naveDe = (c: Catalogo, activo: string) => c.maquinas.find((m) => m.id === activo)?.centro_id ?? null;
/** A qué diámetros se puede rebajar uno al recuperarlo (vacío = no se recupera). */
export const rebajes = (conf: ConfPistones, d: string) => conf.rebaje[d] ?? [];

// =====================================================================================
// Zona de pistones usados: Z (sin seleccionar, por nave), R (para recuperar), M (en el taller), C (cajón de chatarra)
// =====================================================================================
export interface EstadoUsados {
  S: Record<string, { Z: number; R: number; M: number; C: number }>;
  ZN: Record<string, PorD>;   // zona de cada nave
  tot: { Z: number; R: number; M: number; C: number }; totN: Record<string, number>; desde: string;
}

/** Lo que hay en cada sitio, desde el primer recuento (como puEstado de la vieja). Null si nunca se ha contado. */
export function estadoUsados(c: Catalogo, P: DatosPistones): EstadoUsados | null {
  const ev = [...P.usados].sort(orden);
  const c0 = ev.find((e) => e.tipo === 'cuenta');
  if (!c0) return null;
  const naves = c.centros.filter((x) => !x.baja).map((x) => x.id);
  const D = P.conf.diametros;
  const S: EstadoUsados['S'] = {}, ZN: EstadoUsados['ZN'] = {};
  naves.forEach((nv) => { ZN[nv] = {}; });
  D.forEach((d) => { S[d] = { Z: 0, R: 0, M: 0, C: 0 }; naves.forEach((nv) => { ZN[nv][d] = 0; }); });
  const add = (b: 'R' | 'M' | 'C', o: unknown, sg: number) => Object.entries((o ?? {}) as PorD).forEach(([d, x]) => { if (S[d]) S[d][b] += sg * n(x); });
  const addZ = (nv: string, o: unknown, sg: number) => Object.entries((o ?? {}) as PorD).forEach(([d, x]) => { if (ZN[nv] && d in ZN[nv]) ZN[nv][d] += sg * n(x); });
  // retiradas sin nave (antiguas): primero de la primera nave y lo que sobre de las demás
  const quitaZ = (o: unknown) => Object.entries((o ?? {}) as PorD).forEach(([d, x]) => {
    let r = n(x); for (const nv of naves) { if (!(d in ZN[nv])) continue; const a = Math.min(r, Math.max(0, ZN[nv][d])); ZN[nv][d] -= a; r -= a; }
    if (r && naves.length) ZN[naves[naves.length - 1]][d] -= r;
  });
  const zonaCodigos = new Set(P.conf.destinos.filter((x) => x.zona).map((x) => x.codigo));
  const cambios = P.cambios.filter((x) => x.destino && zonaCodigos.has(x.destino) && despues(x, c0))
    .map((x) => ({ tipo: 'cambio' as const, fecha: x.fecha, creado: x.creado, d: x.diametro, n: x.cantidad, nv: naveDe(c, x.activo_id) }));
  const todo = [...ev.map((e) => ({ ...e, e })), ...cambios].sort(orden);
  for (const x of todo) {
    if (x.tipo === 'cambio') { if (x.nv && ZN[x.nv] && x.d in ZN[x.nv]) ZN[x.nv][x.d] += x.n; continue; }
    const e = (x as unknown as { e: Usado }).e, dt = e.datos as Record<string, unknown>;
    if (e.tipo === 'cuenta') {
      (['R', 'M', 'C'] as const).forEach((b) => { const o = dt[b] as PorD | undefined; if (o) D.forEach((d) => { if (o[d] != null) S[d][b] = n(o[d]); }); });
      const zonas = (dt.zonas ?? {}) as Record<string, PorD>;
      Object.entries(zonas).forEach(([nv, o]) => { if (ZN[nv]) D.forEach((d) => { if (o[d] != null) ZN[nv][d] = n(o[d]); }); });
    } else if (e.tipo === 'saca') {
      const nv = dt.centro as string, d = dt.d as string; if (ZN[nv] && d in ZN[nv]) ZN[nv][d] += n(dt.n) || 1;
    } else if (e.tipo === 'clasif') {
      if (dt.esp) { if (dt.centro) addZ(dt.centro as string, dt.esp, -1); else Object.keys(dt.esp as PorD).forEach((d) => naves.forEach((nv) => { if (d in ZN[nv]) ZN[nv][d] = 0; })); }
      else { quitaZ(dt.rec); quitaZ(dt.des); }
      add('R', dt.rec, 1); add('C', dt.des, 1);
    } else if (e.tipo === 'envio') { add('R', dt.c, -1); add('M', dt.c, 1); }
    else if (e.tipo === 'recep') { add('M', dt.ok, -1); add('M', dt.mal, -1); add('C', dt.mal, 1); }
    else if (e.tipo === 'chat') { add('C', dt.c, -1); }
  }
  D.forEach((d) => { S[d].Z = naves.reduce((s, nv) => s + ZN[nv][d], 0); });
  const tot = { Z: 0, R: 0, M: 0, C: 0 }, totN: Record<string, number> = {};
  naves.forEach((nv) => { totN[nv] = 0; });
  D.forEach((d) => { (['Z', 'R', 'M', 'C'] as const).forEach((b) => { tot[b] += S[d][b]; }); naves.forEach((nv) => { totN[nv] += ZN[nv][d]; }); });
  return { S, ZN, tot, totN, desde: c0.fecha };
}

/** Cambios (y pistones sacados de ejes) que dejaron el usado en la zona de una nave desde su última retirada o recuento. */
export function cambiosZona(c: Catalogo, P: DatosPistones, nv: string) {
  const marca = [...P.usados].filter((e) => e.tipo === 'cuenta' || (e.tipo === 'clasif' && e.datos.esp && (!e.datos.centro || e.datos.centro === nv)))
    .sort(orden).pop();
  if (!marca) return [];
  const zonaCodigos = new Set(P.conf.destinos.filter((x) => x.zona).map((x) => x.codigo));
  const sacados = P.usados.filter((e) => e.tipo === 'saca' && e.datos.centro === nv && despues(e, marca))
    .map((e) => ({ fecha: e.fecha, creado: e.creado, activo_id: (e.datos.maquina as string) ?? '', diametro: e.datos.d as string, cantidad: n(e.datos.n) || 1, sacado: true }));
  return [...P.cambios.filter((x) => x.destino && zonaCodigos.has(x.destino) && naveDe(c, x.activo_id) === nv && despues(x, marca))
    .map((x) => ({ fecha: x.fecha, creado: x.creado, activo_id: x.activo_id, diametro: x.diametro, cantidad: x.cantidad, sacado: false })), ...sacados].sort(orden);
}

/** Pistones que faltaron al retirar la zona este año. */
export const faltasAnio = (P: DatosPistones) => P.usados.filter((e) => e.tipo === 'clasif' && e.fecha.startsWith(hoy().slice(0, 4)))
  .reduce((s, e) => s + Object.values((e.datos.falta ?? {}) as PorD).reduce((t, x) => t + Math.max(0, n(x)), 0), 0);

/** «Urge recuperar»: un Ø bajo mínimo o para pedir y hay usados (zona o para recuperar) de uno mayor que se rebaja a él. */
export function urgeRecuperar(c: Catalogo, P: DatosPistones, E: EstadoUsados) {
  const out: { d: string; fuentes: { d: string; n: number }[] }[] = [];
  for (const d of P.conf.diametros) {
    const a = articuloDe(c, P.conf, d); if (!a) continue;
    const nv = nivel(c, a); if (nv !== 'bad' && nv !== 'warn') continue;
    const fuentes = P.conf.diametros.filter((s) => rebajes(P.conf, s).includes(d) && E.S[s] && E.S[s].Z + E.S[s].R > 0).map((s) => ({ d: s, n: E.S[s].Z + E.S[s].R }));
    if (fuentes.length) out.push({ d, fuentes });
  }
  return out;
}
/** Al enviar al taller: primero el Ø más grande de los que faltan; si no falta ninguno, el de siempre. */
export function rebajeAlEnviar(c: Catalogo, P: DatosPistones, d: string) {
  const o = rebajes(P.conf, d);
  const falta = o.filter((x) => { const a = articuloDe(c, P.conf, x); return a && ['bad', 'warn'].includes(nivel(c, a)); });
  return falta.length ? [falta[0], ...o.filter((x) => x !== falta[0])] : o;
}
/** Al recibir: primero el Ø que se pidió en el último envío de ese diámetro. */
export function rebajeAlRecibir(P: DatosPistones, d: string) {
  const o = rebajes(P.conf, d);
  const e = [...P.usados].filter((x) => x.tipo === 'envio' && (x.datos.a as Record<string, string> | undefined)?.[d]).sort(orden).pop();
  const p = (e?.datos.a as Record<string, string> | undefined)?.[d];
  return p && o.includes(p) ? [p, ...o.filter((x) => x !== p)] : o;
}

// =====================================================================================
// Stock por diámetro, consumo y chatarra
// =====================================================================================
export interface FilaDiametro { d: string; art: Articulo | null; total: number; minimo: number; consMes: number; cobertura: number | null; seAgota: string | null;
  minSugerido: number; estado: 'bad' | 'warn' | 'ok' | 'na' }

/** Una fila por diámetro (como la tarjeta «Stock de pistones» de la vieja: consumo de los últimos 60 días). */
export function filasDiametro(c: Catalogo, P: DatosPistones, h = hoy()): FilaDiametro[] {
  const desde = sumarDias(h, -60);
  const primero = P.cambios.reduce<string | null>((p, x) => (!p || x.fecha < p ? x.fecha : p), null);
  const ini = primero && primero > desde ? primero : desde;
  const diasP = Math.max(1, dias(ini, h) + 1);
  return P.conf.diametros.map((d) => {
    const art = articuloDe(c, P.conf, d);
    const gastados = P.cambios.filter((x) => x.diametro === d && x.fecha >= ini && x.fecha <= h).reduce((s, x) => s + x.cantidad, 0);
    const cd = gastados / diasP, total = art ? stockDe(c, art.id) : 0;
    const plazo = art ? plazoDe(c, art.id) || P.conf.plazo_defecto : P.conf.plazo_defecto;
    const cob = cd > 0 ? total / cd : null;
    return { d, art, total, minimo: art?.minimo ?? 0, consMes: cd * 30, cobertura: cob, seAgota: cob !== null ? sumarDias(h, Math.floor(cob)) : null,
      minSugerido: Math.ceil(cd * plazo * 1.5), estado: art ? nivel(c, art) : 'na' };
  });
}

/** €/kg de la chatarra: lo pagado ÷ kilos de los viajes en que se apuntó; si no, el precio de referencia. */
export function eurKg(P: DatosPistones) {
  const v = P.usados.filter((e) => e.tipo === 'chat' && n(e.datos.kg) > 0 && n(e.datos.eur) > 0);
  const kg = v.reduce((s, e) => s + n(e.datos.kg), 0), eur = v.reduce((s, e) => s + n(e.datos.eur), 0);
  return kg > 0 ? eur / kg : P.chatarra.eur_kg_ref ?? 0;
}
/** Peso de un pistón de un Ø: el puesto a mano; si no, la media de los últimos 5 viajes a la chatarrería (kg ÷ pistones). */
export function pesoPiston(P: DatosPistones, d: string) {
  if (P.chatarra.pesos[d] > 0) return P.chatarra.pesos[d];
  const v = [...P.usados].filter((e) => e.tipo === 'chat' && n(e.datos.kg) > 0).sort(orden).slice(-5);
  const kg = v.reduce((s, e) => s + n(e.datos.kg), 0), pz = v.reduce((s, e) => s + Object.values((e.datos.c ?? {}) as PorD).reduce((t, x) => t + n(x), 0), 0);
  return pz > 0 ? kg / pz : 0;
}
export const valorPiston = (P: DatosPistones, d: string) => pesoPiston(P, d) * eurKg(P);

/** Cambios de pistón y pérdidas de pistones que aún no están en SAP. */
export function pendientesSap(c: Catalogo, P: DatosPistones) {
  const conMarca = new Set(P.sap.map((m) => m.piston_id ?? m.movimiento_id));
  const cambios = P.cambios.filter((x) => !conMarca.has(x.id));
  const perdidas = c.movs.filter((m) => m.perdida && m.tipo === 'salida' && esPiston(c, P.conf, m.articulo_id) && !conMarca.has(m.id));
  return { cambios, perdidas, total: cambios.reduce((s, x) => s + x.cantidad, 0) + perdidas.reduce((s, m) => s + m.cantidad, 0) };
}

// ---------- por inyectora (como la vieja, 07-movimientos.js) ----------
export interface FilaIny { maq: string; n: number; c3: number; al: '' | 'warn' | 'bad'; ult: Cambio; dd: number; hh: number; media: number | null }
/** Cambios de cada máquina: en los últimos 3 meses (aviso «Alto» con 1,5 veces la media de la planta, «Vigilar» con 1,2; con 4 o más),
 *  el último, los días desde entonces (y las horas: laborables × 24) y la media de días entre cambios. */
export function porInyectora(P: DatosPistones, h: string) {
  const d3 = sumarDias(h, -91), cnt = new Map<string, number>();
  P.cambios.filter((x) => x.fecha >= d3).forEach((x) => cnt.set(x.activo_id, (cnt.get(x.activo_id) ?? 0) + (x.cantidad || 1)));
  const media = cnt.size ? [...cnt.values()].reduce((s, v) => s + v, 0) / cnt.size : 0;
  const porMaq = new Map<string, Cambio[]>();
  [...P.cambios].sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach((x) => porMaq.set(x.activo_id, [...(porMaq.get(x.activo_id) ?? []), x]));
  const F: FilaIny[] = [...porMaq].map(([maq, ps]) => {
    const u = ps[ps.length - 1]; let tot = 0; for (let i = 1; i < ps.length; i++) tot += dias(ps[i - 1].fecha, ps[i].fecha);
    const c3 = cnt.get(maq) ?? 0, al: FilaIny['al'] = c3 >= 4 && media > 0 ? (c3 >= media * 1.5 ? 'bad' : c3 >= media * 1.2 ? 'warn' : '') : '';
    return { maq, n: ps.length, c3, al, ult: u, dd: dias(u.fecha, h), hh: laborables(u.fecha, h) * 24, media: ps.length > 1 ? tot / (ps.length - 1) : null };
  }).sort((a, b) => Number(b.al === 'bad') - Number(a.al === 'bad') || Number(b.al === 'warn') - Number(a.al === 'warn') || b.c3 - a.c3 || a.dd - b.dd);
  return { F, media };
}
