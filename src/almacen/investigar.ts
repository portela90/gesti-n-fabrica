// Investigar (decidido por Cristian el 29/11; como «investigar» y las conclusiones de la app vieja): cuentas.
// Una base de apuntes (cambios de pistón, salidas de material y ejes al taller) con lo mismo en todos: fecha, qué, cuánto, €, máquina,
// motivo y quién. Un filtro dice qué apuntes forman lo que se investiga; se reparte por motivo, máquina, artículo y quién, se compara
// con lo normal (las 12 semanas de antes), con el periodo anterior o con el año pasado, y se señala lo que llama la atención.
// Las acciones (almacen.acciones) guardan el gasto al día de entonces para comprobar después si ha bajado.
import { alm, dias, fCorta, fmt, hoy, lunes, nombreDe, sumarDias, todas, type Catalogo } from './datos';
import { articuloDe, type DatosPistones } from './pistones';
import { costeRep, type DatosEjes } from './ejes';
import { confRecambios } from './recambios';
import type { DatosAverias } from './averias';

export interface Apunte { k: 'p' | 'm' | 'r'; id: string; fecha: string; maq: string | null; centro: string | null; art: string | null; ref: string; fam: string;
  cant: number; ud: string; eur: number; mot: string; quien: string; nota: string; pideMotivo: boolean }
export interface Filtro { t: string; d0: string; d1: string; per?: string; arts?: string[]; maq?: string; centro?: string; fam?: string; mot?: string; quien?: string;
  cmp?: 'normal' | 'ant' | 'ano' }
export type Comparar = NonNullable<Filtro['cmp']>;

const cap = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : t);
const precio = (c: Catalogo, art: string | null) => (art ? c.precios.get(art)?.precio ?? 0 : 0);

/** Todos los apuntes que se pueden investigar. */
export function apuntes(c: Catalogo, P: DatosPistones | null, E: DatosEjes | null): Apunte[] {
  const L: Apunte[] = [], persona = (id: string | null) => (id ? nombreDe(c.personas, id) : '');
  const famRec = new Set(confRecambios(c).secciones.map((s) => c.familias.find((f) => f.codigo === s.familia)?.id).filter(Boolean));
  const deCambio = new Set((P?.cambios ?? []).map((x) => x.movimiento_id).filter(Boolean));
  (P?.cambios ?? []).forEach((x) => { const a = P ? articuloDe(c, P.conf, x.diametro) : null, n = x.cantidad || 1;
    L.push({ k: 'p', id: x.id, fecha: x.fecha, maq: x.activo_id, centro: null, art: a?.id ?? null, ref: `Pistón ${x.diametro}`, fam: 'Pistones', cant: n, ud: 'ud', eur: n * precio(c, a?.id ?? null),
      mot: (x.motivo ?? '').trim(), quien: (x.quien_texto ?? '').trim() || persona(x.persona_id), nota: x.nota ?? '', pideMotivo: true }); });
  c.movs.forEach((m) => {
    // las pérdidas (robo, caducado, rotura al manipular) no son gasto de la máquina ni de la nave (como la vieja)
    if (m.tipo !== 'salida' || m.perdida || deCambio.has(m.id)) return;
    const a = c.articulos.find((x) => x.id === m.articulo_id); if (!a) return;
    L.push({ k: 'm', id: m.id, fecha: m.fecha, maq: m.activos?.[0] ?? null, centro: m.centro_id, art: a.id, ref: a.nombre, fam: nombreDe(c.familias, a.familia_id) || 'Sin familia',
      cant: m.cantidad, ud: a.unidad, eur: m.cantidad * precio(c, a.id), mot: (m.motivo ?? '').trim(), quien: persona(m.persona_id), nota: m.nota ?? '', pideMotivo: famRec.has(a.familia_id ?? '') });
  });
  (E?.reps ?? []).forEach((r) => {
    if (!r.enviado || r.resultado === 'anulada' || r.recuento || !E) return;
    const ok = r.resultado === 'ok' && !!r.recibido;
    L.push({ k: 'r', id: r.id, fecha: r.enviado, maq: r.maquina_id, centro: null, art: null, ref: `Eje ${E.ejes.find((x) => x.id === r.eje_id)?.codigo ?? '?'}`, fam: 'Reparación de ejes',
      cant: 1, ud: 'eje', eur: ok ? costeRep(E, r).v : 0, mot: cap((r.desperfecto ?? '').trim()), quien: '', nota: r.obs ?? '', pideMotivo: false });
  });
  return L.filter((e) => e.fecha);
}

const naveDe = (c: Catalogo, e: Apunte) => (e.maq ? c.maquinas.find((m) => m.id === e.maq)?.centro_id ?? null : null) ?? e.centro;
export function casa(c: Catalogo, F: Filtro, e: Apunte) {
  if (F.mot != null && (e.mot ? cap(e.mot) : 'Sin motivo') !== F.mot) return false;
  if (F.quien != null && (e.quien || 'Sin responsable') !== F.quien) return false;
  if (F.arts && !(e.art && F.arts.includes(e.art))) return false;
  if (F.fam && e.fam !== F.fam) return false;
  if (F.maq && e.maq !== F.maq) return false;
  if (F.centro && naveDe(c, e) !== F.centro) return false;
  return true;
}

export interface Grupo { k: string; v: number; n: number; normal: number; L: Apunte[]; id?: string }
export interface Pista { niv: 'bad' | 'warn' | 'ok' | 'info'; t: string }
export interface Datos { F: Filtro; cmp: Comparar; cN: string; en: Apunte[]; tot: number; totB: number; eurT: number; modo: 'u' | 'e' | 'n'; ud: string; fmt: (v: number) => string;
  mot: Grupo[]; maq: Grupo[]; artG: Grupo[]; qui: Grupo[]; serie: { k: string; v: number; dentro: boolean }[]; largo: boolean; hint: Pista[]; falta: string[]; len: number }
const anioAntes = (x: string) => `${+x.slice(0, 4) - 1}${x.slice(4).replace('-02-29', '-02-28')}`;
export const eur = (n: number) => `${fmt(Math.round(n * 100) / 100)} €`;

export function datos(c: Catalogo, A: Apunte[], F: Filtro, AV?: DatosAverias | null): Datos {
  const E = A.filter((e) => casa(c, F, e)), { d0, d1 } = F, len = Math.max(1, dias(d0, d1) + 1), cmp: Comparar = F.cmp ?? 'normal';
  const B0 = cmp === 'ant' ? sumarDias(d0, -len) : cmp === 'ano' ? anioAntes(d0) : sumarDias(d0, -84), B1 = cmp === 'ano' ? anioAntes(d1) : sumarDias(d0, -1), kB = cmp === 'normal' ? len / 84 : 1;
  const cN = cmp === 'ant' ? 'el periodo anterior' : cmp === 'ano' ? 'el mismo periodo del año pasado' : 'lo normal';
  const cL = cmp === 'normal' ? 'lo normal serían unos' : `en ${cN} fueron`;
  const en = E.filter((e) => e.fecha >= d0 && e.fecha <= d1).sort((a, b) => b.fecha.localeCompare(a.fecha)), base = E.filter((e) => e.fecha >= B0 && e.fecha <= B1);
  // en qué se mide: unidades si todo es lo mismo; si no, euros (si hay precios); si no, apuntes
  const todo = [...en, ...base], uds = [...new Set(todo.map((e) => e.ud))], conEur = todo.filter((e) => e.eur > 0).length;
  const modo: Datos['modo'] = uds.length === 1 ? 'u' : conEur > 0 && conEur >= 0.8 * todo.length ? 'e' : 'n';
  const val = (e: Apunte) => (modo === 'u' ? e.cant : modo === 'e' ? e.eur : 1), ud = modo === 'u' ? uds[0] : modo === 'e' ? '€' : 'apuntes';
  const fmtV = (v: number) => (modo === 'e' ? eur(v) : `${fmt(Math.round(v * 10) / 10)}${modo === 'u' ? ` ${ud}` : ''}`);
  const grupo = (f: (e: Apunte) => string | null, X: Apunte[]) => { const G = new Map<string, Grupo>(); X.forEach((e) => { const k = f(e); if (k == null) return;
    const g = G.get(k) ?? { k, v: 0, n: 0, normal: 0, L: [] }; g.v += val(e); g.n++; g.L.push(e); G.set(k, g); }); return G; };
  const reparte = (f: (e: Apunte) => string | null) => { const a = grupo(f, en), b = grupo(f, base);
    return [...[...a.values()].map((g) => ({ ...g, normal: (b.get(g.k)?.v ?? 0) * kB })), ...[...b.values()].filter((g) => !a.has(g.k)).map((g) => ({ k: g.k, v: 0, n: 0, L: [], normal: g.v * kB }))]
      .filter((g) => g.v > 0 || g.normal >= 0.5).sort((x, y) => y.v - x.v || y.normal - x.normal); };
  const tot = en.reduce((s, e) => s + val(e), 0), totB = base.reduce((s, e) => s + val(e), 0) * kB, eurT = en.reduce((s, e) => s + e.eur, 0);
  const codM = (e: Apunte) => (e.maq ? c.maquinas.find((m) => m.id === e.maq)?.codigo ?? null : null);
  const mot = reparte((e) => (e.mot ? cap(e.mot) : 'Sin motivo'));
  const maq = F.maq ? [] : reparte((e) => codM(e) ?? (naveDe(c, e) ? nombreDe(c.centros, naveDe(c, e)) : 'Sin máquina'))
    .map((g) => ({ ...g, id: c.maquinas.find((m) => m.codigo === g.k)?.id }));
  const artG = F.arts?.length === 1 ? [] : reparte((e) => e.ref).map((g) => ({ ...g, id: (g.L[0] ?? E.find((e) => e.ref === g.k))?.art ?? undefined }));
  const qui = reparte((e) => e.quien || 'Sin responsable');
  // cuándo: 14 semanas (o 12 meses si el periodo es largo)
  const largo = len > 70, claves: string[] = [];
  if (largo) { let m = d1.slice(0, 7); for (let i = 0; i < 12; i++) { claves.unshift(m); m = sumarDias(`${m}-01`, -1).slice(0, 7); } }
  else { let w = lunes(d1); for (let i = 0; i < 14; i++) { claves.unshift(w); w = sumarDias(w, -7); } }
  const kOf = (f: string) => (largo ? f.slice(0, 7) : lunes(f)), ini = largo ? d0.slice(0, 7) : lunes(d0), fin = largo ? d1.slice(0, 7) : lunes(d1);
  const serie = claves.map((k) => ({ k, v: 0, dentro: k >= ini && k <= fin })), ix = new Map(claves.map((k, i) => [k, i]));
  E.forEach((e) => { const i = ix.get(kOf(e.fecha)); if (i != null) serie[i].v += val(e); });
  // lo que llama la atención
  const hint: Pista[] = [], pct = totB > 0 ? Math.round((tot / totB - 1) * 100) : null, hayBase = base.length > 0;
  if (pct != null && Math.abs(pct) >= 30 && Math.abs(tot - totB) >= (modo === 'e' ? 20 : 1.5))
    hint.push({ niv: pct > 0 ? 'bad' : 'ok', t: `${pct > 0 ? `Un ${pct} % más` : `Un ${-pct} % menos`}${cmp === 'normal' ? ' de lo normal' : ` que ${cN}`} (${fmtV(tot)} frente a ${fmtV(totB)}).` });
  if (!hayBase && tot > 0) hint.push({ niv: 'info', t: cmp === 'normal' ? 'En las 12 semanas de antes no hay nada apuntado, así que no se puede comparar con lo normal.' : `En ${cN} no hay nada apuntado, así que no se puede comparar.` });
  if (hayBase) mot.filter((g) => g.k !== 'Sin motivo' && g.n >= 2 && g.v >= 2 * Math.max(g.normal, 0.5)).slice(0, 2)
    .forEach((g) => hint.push({ niv: 'bad', t: `Se ha disparado «${g.k.toLowerCase()}»: ${fmtV(g.v)}${g.normal >= 0.05 ? ` cuando ${cL} ${fmtV(g.normal)}` : ' y antes no había ninguno'}.` }));
  if (maq.length > 1 && tot > 0) { const g = maq[0]; if (g.v / tot >= 0.5 && g.n >= 2)
    hint.push({ niv: 'warn', t: `El ${Math.round((g.v / tot) * 100)} % es de la ${g.k}${!hayBase ? '' : g.normal >= 0.05 ? ` (${cL.replace(' serían', ' ahí serían')} ${fmtV(g.normal)})` : ' (antes no gastaba)'}.` }); }
  if (base.length) artG.filter((g) => g.v > 0 && g.normal < 0.01).slice(0, 3).forEach((g) => hint.push({ niv: 'warn', t: `${g.k}: antes no se gastaba y ahora ${fmtV(g.v)}.` }));
  if (qui.length > 1 && en.length >= 4) { const g = qui[0]; if (g.k !== 'Sin responsable' && g.n / en.length >= 0.6) hint.push({ niv: 'info', t: `${g.n} de ${en.length} apuntes son de ${g.k}.` }); }
  if (AV) {
    const de = (e: Apunte) => AV.enlaces.find((x) => (e.k === 'p' && x.piston_id === e.id) || (e.k === 'm' && x.movimiento_id === e.id) || (e.k === 'r' && x.reparacion_id === e.id))?.averia_id;
    const conAv = en.filter(de), ids = [...new Set(conAv.map(de))], avs = ids.map((id) => AV.averias.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
    if (avs.length) hint.push({ niv: 'warn', t: `${conAv.length} ${conAv.length === 1 ? 'apunte es' : 'apuntes son'} de averías: ${avs.slice(0, 3).map((a) => `Nº ${a.numero} ${a.que}${a.causa ? ` (${a.causa.toLowerCase()})` : ''}`).join(', ')}${avs.length > 3 ? '…' : ''}.` });
  }
  const sm = en.filter((e) => e.pideMotivo && !e.mot).length, sr = en.filter((e) => e.k !== 'r' && !e.quien).length;
  const sq = en.filter((e) => !e.maq && !e.centro && e.k !== 'r').length, sp = modo === 'e' ? en.filter((e) => !(e.eur > 0)).length : 0;
  const falta = [sm ? `${sm} sin motivo` : null, sr ? `${sr} sin responsable` : null, sq ? `${sq} sin máquina` : null, sp ? `${sp} sin precio` : null].filter((x): x is string => !!x);
  return { F, cmp, cN, en, tot, totB, eurT, modo, ud, fmt: fmtV, mot, maq, artG, qui, serie, largo, hint, falta, len };
}
export const perTxt = (F: Filtro) => F.per || `del ${fCorta(F.d0)} al ${fCorta(F.d1)}`;
/** Lo que se propone como causa: el motivo que más pesa y la máquina, si casi todo es de una. */
export function sugerencia(D: Datos) {
  if (!D.tot) return '';
  const t = D.mot.find((g) => g.k !== 'Sin motivo' && g.v > 0), m = D.maq[0];
  return [t ? `${t.n} de ${D.en.length} por ${t.k.toLowerCase()}` : null, m && m.k !== 'Sin máquina' && m.v / D.tot >= 0.4 ? `sobre todo en la ${m.k}` : null].filter(Boolean).join(', ');
}

// ===================================== acciones =====================================
export interface Accion { id: string; fecha: string; titulo: string; filtro: Partial<Filtro>; causa: string; accion: string | null; responsable: string | null; revisar: string | null;
  antes: { pd?: number; modo?: string; ud?: string; per?: string; tot?: number; normal?: number }; estado: 'abierta' | 'cerrada' | 'funciono' | 'no';
  resultado: { f?: string; pd?: number | null; pct?: number | null } | null; averia_id: string | null; creado: string }
export async function cargarAcciones(emp: string) {
  return todas<Accion>((a, b) => alm().from('acciones').select('*').eq('empresa_id', emp).order('fecha').range(a, b));
}
/** El filtro sin fechas (lo que se guarda en la acción). */
export const sinFechas = (F: Filtro) => { const o: Partial<Filtro> = {}; (['t', 'arts', 'maq', 'centro', 'fam', 'mot', 'quien', 'cmp'] as const).forEach((k) => { if (F[k] != null) (o as Record<string, unknown>)[k] = F[k]; }); return o; };
/** Comprobar: el gasto al día desde que se apuntó frente al gasto al día del periodo investigado. */
export function evaluar(c: Catalogo, A: Apunte[], x: Accion, h = hoy()) {
  const d1 = x.revisar && x.revisar < h ? x.revisar : h, d0 = sumarDias(x.fecha, 1);
  if (d0 > d1) return { pend: true, pd: 0, pct: null as number | null, dias: 0, fmt: (v: number) => fmt(v) };
  const D = datos(c, A, { t: x.titulo, ...x.filtro, d0, d1 } as Filtro), n = Math.max(1, dias(d0, d1) + 1), pd = D.tot / n, a = x.antes?.pd ?? 0;
  return { pend: !x.revisar || x.revisar > h, pd, pct: a > 0 ? Math.round((pd / a - 1) * 100) : null, dias: n, fmt: D.fmt };
}
export const resultadoTxt = (pct: number | null) => (pct == null ? 'No se puede comparar (antes no había gasto)' : pct <= -20 ? `Ha bajado un ${-pct} %: parece que ha funcionado`
  : pct >= 20 ? `Ha subido un ${pct} %: no ha funcionado` : `Sigue más o menos igual (${pct > 0 ? '+' : ''}${pct} %)`);
export const porComprobar = (L: Accion[], h = hoy()) => L.filter((x) => x.estado === 'abierta' && x.revisar && x.revisar <= h);

/** Franjas de tiempo para elegir. */
export function periodos(h = hoy()) {
  const y = +h.slice(0, 4), ini = `${h.slice(0, 7)}-01`, mp = sumarDias(ini, -1);
  return [['Este mes', ini, h], ['Mes pasado', `${mp.slice(0, 7)}-01`, mp], ['Últimos 30 días', sumarDias(h, -29), h], ['Últimos 90 días', sumarDias(h, -89), h],
    ['Este año', `${y}-01-01`, h]].map(([t, d0, d1]) => ({ t, d0, d1 }));
}
