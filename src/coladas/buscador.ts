// Coladas, tanda 6c: el buscador («pregunta lo que necesites»), como la vieja (11-buscador.js, 11b, 11c y las consultas de horneros de
// 03d). Entiende las preguntas con las palabras de siempre y contesta con una frase, un reparto que se puede tocar y la lista.
// Lo que en la vieja estaba escrito en el programa (Nave 1 y 2, AlSi9 y AlSi12 con sus «blancas» y «azules», Mañana, Tarde y Noche, las
// máquinas) sale de los datos: las naves, las aleaciones con sus palabras, los relevos, las máquinas, los proveedores y los horneros.
// Aquí: normalizar, periodos, entender y la búsqueda general (coladas y apuntes). Las demás preguntas están en buscador2.ts.
import { dmyA, fmt, hoy, kgAp, nombreAl, nombreNave, nombreTurno, nomMes, saldos, sumarDias, type DatosColadas, type Lote, type Mov, type Saldo } from './datos';
import { Mayus } from './informe';

// ---------- la respuesta (la pinta Buscador.tsx) ----------
export type Accion = { a: 'pon'; q: string } | { a: 'ficha'; id: string } | { a: 'alb'; alb: string } | { a: 'ir'; tab: string; v?: string }
  | { a: 'grupo'; g: string } | { a: 'ef'; g: string; v: string } | { a: 'quitaEf'; i: number } | { a: 'copiar'; txt: string };
export interface ItemB { t1: string; t2?: (string | null | undefined | false)[]; der?: string | null; der2?: string | null; acc?: Accion; bar?: number }
export type BloqueB =
  | { k: 'frase'; t: string } | { k: 'nota'; t: string } | { k: 'aviso'; t: string } | { k: 'pre'; t: string }
  | { k: 'lista'; tit?: string; sub?: string; items: ItemB[]; chips?: { t: string; acc: Accion }[] }
  | { k: 'tabla'; tit?: string; cab: string[]; filas: string[][]; der?: number[]; acc?: (Accion | undefined)[] }
  | { k: 'botones'; b: { t: string; acc: Accion; sec?: boolean }[] }
  | { k: 'chips'; t: string; chips: { t: string; acc: Accion; on?: boolean }[] }
  | { k: 'ult'; sub: string; big: string; det?: string; extra?: string[]; b?: { t: string; acc: Accion }[] };
export interface Respuesta { ent: { t: string; chips: string[]; pre?: string; post?: string }; bloques: BloqueB[]; ignoradas: string[]; modo: string; vacio?: boolean }

// ---------- palabras ----------
export const nq = (t: unknown) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ\s.-]/g, ' ').replace(/\s+/g, ' ')
  .replace(/\ban (entrado|llegado|consumido|gastado|salido|venido|traido|subido)\b/g, 'han $1').trim();
export const raiz = (w: string) => (w.length > 4 && /es$/.test(w) && !/(ces|ses)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) ? w.slice(0, -1) : w);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const reC = (a: string) => new RegExp(`(^|[\\s/,.(])${esc(a)}${/\d$/.test(a) ? '(?![0-9])' : ''}`);
const STOP = new Set(('han ha hemos he sido llevamos lleva llevan que qu cual cuales cuantos cuantas cuanto hay tenemos tiene tienen de del la el los las lo con en y a al por para son es '
  + 'esta estan dame dime ver lista todos todas todo un una unos unas se sus su me tengo necesito quiero saber estoy estamos an fabrica kg kilos fardos fardo aluminio coladas colada '
  + 'lotes lote stock queda quedan total mas menos vez fue ultimo ultima primer primera cuando quien').split(' '));
export const MES_C = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const TIPO: Record<string, string> = { C: 'Consumo', E: 'Entrada', A: 'Ajuste', G: 'Granalla de cobre', T: 'Traslado' };
const NUM: Record<string, string> = { 1: 'uno', 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis' };
/** La expresión de un nombre: «nave 1» vale también «nave1» y «nave uno». */
const reNombre = (n: string) => esc(nq(n)).replace(/\\?\s+/g, '\\s*').replace(/\d/g, (d) => (NUM[d] ? `(?:${d}|${NUM[d]})` : d));
export const ymd = (d: Date) => d.toLocaleDateString('sv-SE');
export const diaLargo = (f: string) => `${new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)).toLocaleDateString('es-ES', { weekday: 'long' })} ${dmyA(f)}`;

// ---------- el contexto: lo que se puede nombrar, sacado de los datos ----------
export interface Ctx {
  D: DatosColadas; S: Record<string, Saldo>; h: string;
  naves: { id: string; nom: string; re: RegExp; t: string }[]; mats: { id: string; nom: string; re: RegExp; t: string }[];
  turnos: { id: string; nom: string; re: RegExp; t: string }[]; provs: { id: string; nom: string; t: string }[];
}
export function contexto(D: DatosColadas): Ctx {
  const reB = (s: string) => new RegExp(`\\b(?:${s})\\b`);
  return {
    D, S: saldos(D), h: hoy(),
    naves: D.naves.map((n) => ({ id: n.id, nom: n.nombre, re: reB(reNombre(n.nombre)), t: nq(n.nombre) })),
    // la aleación: su nombre, su código y sus palabras («blancas», «azules»…), las más largas primero
    mats: D.aleaciones.filter((a) => !a.baja).map((a) => {
      const ws = [...new Set([a.nombre, a.codigo, ...(a.palabras ?? [])].map(nq).filter(Boolean))].sort((x, y) => y.length - x.length);
      return { id: a.id, nom: a.nombre, re: reB(ws.map((w) => (w === nq(a.codigo) ? esc(w).replace(/-/g, '-?') : reNombre(w)) + (/[a-z]$/.test(w) ? '(?:e?s)?' : '')).join('|')), t: nq(a.nombre) };
    }),
    turnos: D.turnos.map((t) => ({ id: t.id, nom: t.nombre, re: reB(reNombre(t.nombre)), t: nq(t.nombre) })),
    provs: D.proveedores.filter((p) => D.provAlu.includes(p.id) || D.lotes.some((l) => l.proveedor_id === p.id)).map((p) => ({ id: p.id, nom: p.nombre, t: nq(p.nombre) })),
  };
}
export const naveQ = (C: Ctx, q: string) => C.naves.find((n) => n.re.test(q))?.id ?? null;
export const matQ = (C: Ctx, q: string) => C.mats.find((m) => m.re.test(q))?.id ?? null;
export const provQ = (C: Ctx, q: string) => C.provs.find((p) => p.t && reC(raiz(p.t)).test(` ${q} `))?.id ?? null;
export const nomProv = (C: Ctx, id?: string | null) => (id ? C.D.proveedores.find((p) => p.id === id)?.nombre ?? '' : '');

// ---------- periodos ----------
export interface Per { d: string; h: string; t: string; re?: RegExp; def?: boolean; todo?: boolean }
const finM = (a: number, b: number) => `${a}-${String(b).padStart(2, '0')}-${String(new Date(a, b, 0).getDate()).padStart(2, '0')}`;
const iniM = (a: number, b: number) => `${a}-${String(b).padStart(2, '0')}-01`;
/** Lo que tiene que venir: «mañana», «esta semana», «este mes»… contando desde hoy. */
export function periodoFut(q: string): Per {
  const h = hoy(), y = +h.slice(0, 4), mo = +h.slice(5, 7), mas = (n: number) => sumarDias(h, n), dw = (new Date().getDay() + 6) % 7;
  if (/\bpasado manana\b/.test(q)) return { d: mas(2), h: mas(2), t: 'pasado mañana' };
  if (/\bmanana\b/.test(q)) return { d: mas(1), h: mas(1), t: 'mañana' };
  if (/\bhoy\b/.test(q)) return { d: h, h, t: 'hoy' };
  if (/\b(la )?(proxima|siguiente) semana\b|\bsemana que viene\b/.test(q)) { const a = 7 - dw; return { d: mas(a), h: mas(a + 6), t: 'la semana que viene' }; }
  if (/\besta semana\b/.test(q)) return { d: h, h: mas(6 - dw), t: 'esta semana' };
  if (/\b(el )?(proximo|siguiente) mes\b|\bmes que viene\b/.test(q)) { const a = mo === 12 ? y + 1 : y, b = mo === 12 ? 1 : mo + 1; return { d: iniM(a, b), h: finM(a, b), t: 'el mes que viene' }; }
  const mi = MES_C.findIndex((x) => new RegExp(`\\b${x}\\b`).test(q));
  if (mi >= 0) { const a = mi + 1 < mo ? y + 1 : y, d0 = iniM(a, mi + 1); return { d: d0 < h ? h : d0, h: finM(a, mi + 1), t: `en ${MES_C[mi]}` }; }
  if (/\beste mes\b/.test(q)) return { d: h, h: finM(y, mo), t: 'lo que queda de mes' };
  return { d: h, h: '9999-12-31', t: 'de aquí en adelante', todo: true };
}
export const RE_FUT = /\b(tiene|tienen|tenemos) que (entrar|llegar|venir|traer)|\bvan? a (entrar|llegar|venir)|\bprevist\w*|\bplanificad\w*|\bpendientes? de (entrar|llegar)|\bfalta(n)? por (entrar|llegar|venir)|\bquedan? por (entrar|llegar|venir)|\b(entrara|entraran|llegara|llegaran|vendra|vendran)\b|\bpasado manana\b|\bsemana que viene\b|\bmes que viene\b|\bproxim[oa]s? (camion|camiones|entradas?)\b/;
/** Un día suelto: «20/10/26», «el 26/10» (las barras llegan como espacios). Sin año, el último que ya ha pasado. */
export function diaSuelto(C: Ctx, q: string) {
  const h = hoy(); let s = q; C.naves.forEach((n) => { s = s.replace(n.re, ' '); });
  for (const m of s.matchAll(/\b(?:(?:el|dia) )?(\d{1,2})[ .-](\d{1,2})(?:[ .-](\d{2}|20\d\d))?\b/g)) {
    const tx = m[0], d = +m[1], mo = +m[2]; if (!/^(el|dia) /.test(tx) && !m[3]) continue; if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
    const fy = (y: number) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, y0 = +h.slice(0, 4);
    const f = m[3] ? fy(m[3].length === 2 ? 2000 + +m[3] : +m[3]) : fy(y0);
    return { d: !m[3] && f > h ? fy(y0 - 1) : f, re: new RegExp(`\\b${esc(tx)}\\b`) };
  }
  return null;
}
export function periodo(C: Ctx, q: string): Per | null {
  const h = hoy(), y = +h.slice(0, 4), mo = +h.slice(5, 7), menos = (n: number) => sumarDias(h, -n); let m: RegExpMatchArray | null;
  const D = diaSuelto(C, q); if (D) return { d: D.d, h: D.d, t: `el ${dmyA(D.d)}`, re: D.re };
  if (/\bhoy\b/.test(q)) return { d: h, h, t: 'hoy', re: /\bhoy\b/ };
  if (/\bayer\b/.test(q)) return { d: menos(1), h: menos(1), t: 'ayer', re: /\bayer\b/ };
  if (/\besta semana\b/.test(q)) return { d: menos((new Date().getDay() + 6) % 7), h, t: 'esta semana', re: /\besta semana\b/ };
  if (/\beste mes\b/.test(q)) return { d: iniM(y, mo), h, t: 'este mes', re: /\beste mes\b/ };
  if (/\b(el )?(mes pasado|ultimo mes|mes anterior)\b/.test(q)) { const a = mo === 1 ? y - 1 : y, b = mo === 1 ? 12 : mo - 1; return { d: iniM(a, b), h: finM(a, b), t: `${Mayus(MES_C[b - 1])} ${a}`, re: /\b(el )?(mes pasado|ultimo mes|mes anterior)\b/ }; }
  if (/\b(el )?ano pasado\b/.test(q)) return { d: `${y - 1}-01-01`, h: `${y - 1}-12-31`, t: `el año ${y - 1}`, re: /\b(el )?ano pasado\b/ };
  if (/\b(este|el) ano\b|\ben lo que va de ano\b/.test(q)) return { d: `${y}-01-01`, h, t: 'este año', re: /\b(en lo que va de|este|el) ano\b/ };
  if ((m = q.match(/\bultim[oa]s? (\d+) (dias?|semanas?|meses|mes)\b/))) { const n = +m[1], u = m[2][0];
    return { d: menos(u === 'd' ? n : u === 's' ? n * 7 : n * 30), h, t: `últimos ${n} ${u === 'd' ? 'días' : u === 's' ? 'semanas' : 'meses'}`, re: /\bultim[oa]s? \d+ (dias?|semanas?|meses|mes)\b/ }; }
  const mi = MES_C.findIndex((x) => new RegExp(`\\b${x}\\b`).test(q));
  if (mi >= 0) { const ya = q.match(/\b(20\d\d)\b/), a = ya ? +ya[1] : mi + 1 > mo ? y - 1 : y; return { d: iniM(a, mi + 1), h: finM(a, mi + 1), t: `${Mayus(MES_C[mi])} ${a}`, re: new RegExp(`\\b(en |de )?${MES_C[mi]}( de)?( 20\\d\\d)?\\b`) }; }
  if ((m = q.match(/\b(20\d\d)\b/))) return { d: `${m[1]}-01-01`, h: `${m[1]}-12-31`, t: `el año ${m[1]}`, re: /\b(en |el )?20\d\d\b/ };
  return null;
}
/** «hoy», «en octubre de 2026», «en los últimos 30 días»: para escribir la respuesta como una frase. */
export function perTxt(P: Per) {
  const t = P.t; if (/^(hoy|ayer|esta |este )/.test(t)) return t; if (/^últimos/.test(t)) return `en los ${t}`; if (/^el año/.test(t)) return `en ${t.slice(7)}`;
  if (t === 'todo el historial') return 'en total'; if (/^[A-Z]/.test(t)) { const [m, a] = t.split(' '); return `en ${m.toLowerCase()}${a && a !== hoy().slice(0, 4) ? ` de ${a}` : ''}`; }
  return t;
}

// ---------- los datos: coladas (lo que hay) y apuntes (lo que ha pasado) ----------
interface FilaB { [k: string]: unknown; l?: Lote; r?: Mov; f: string; kg: number; fa: number }
const COLS_L: [string, string][] = [['Colada', 'colada'], ['Aleación', 'aleacion'], ['Nave', 'nave'], ['Dónde', 'donde'], ['Proveedor', 'prov'], ['Albarán', 'alb'], ['Entrada', 'entrada'], ['Kg', 'kg'], ['Fardos', 'fa'], ['Estado', 'estado']];
const COLS_M: [string, string][] = [['Fecha', 'dia'], ['Tipo', 'tipo'], ['Colada', 'colada'], ['Aleación', 'aleacion'], ['Nave', 'nave'], ['Relevo', 'relevo'], ['Proveedor', 'prov'], ['Albarán', 'alb'], ['Kg', 'kg'], ['Fardos', 'fa'], ['Nota', 'nota']];
function filasColadas(C: Ctx): FilaB[] {
  return C.D.lotes.map((l) => { const b = C.S[l.id] ?? { kg: 0, fa: 0 };
    return { l, f: l.entrada || '', colada: l.nombre, aleacion: nombreAl(C.D, l.material), nave: nombreNave(C.D, l.nave), donde: l.donde === 'externo' ? 'Almacén externo' : 'En nave',
      prov: l.proveedor || 'Sin proveedor', alb: l.albaran || '', entrada: l.entrada || '', mesE: l.entrada ? Mayus(nomMes(l.entrada.slice(0, 7))) : '', kg: Math.round(b.kg), fa: b.fa,
      estado: b.fa > 0 || b.kg > 0 ? 'Con stock' : 'Gastada' }; });
}
function filasApuntes(C: Ctx): FilaB[] {
  return C.D.movs.filter((r) => r.f).map((r) => {
    const l = C.D.lotes.find((x) => x.id === (r.o || r.d)), kg = Math.abs(kgAp(r, C.S)), fa = Math.abs(typeof r.fa === 'number' ? r.fa : 0);
    return { r, l, f: r.f, tipo: r.t === 'G' && r.aj ? 'Ajuste granalla' : TIPO[r.t] || r.t, colada: l ? l.nombre : r.t === 'G' ? 'Granalla de cobre' : '',
      aleacion: l ? nombreAl(C.D, l.material) : r.ml ? nombreAl(C.D, r.ml) : r.t === 'G' ? 'Cobre' : '', nave: nombreNave(C.D, l ? l.nave : r.nv),
      prov: l?.proveedor || nomProv(C, r.p), alb: r.a || l?.albaran || '', relevo: nombreTurno(C.D, r.u), kg, fa, nota: r.n || '', mes: Mayus(nomMes(r.f.slice(0, 7))), dia: dmyA(r.f), hist: !!r.h };
  });
}
const txtFila = (x: FilaB, cols: [string, string][]) => ` ${nq(cols.map((c) => x[c[1]]).join(' '))} `;

// ---------- entender ----------
export interface Filtro { t: string; alt: string }
export interface Entendido {
  q: string; modo: string; filtros: Filtro[]; tipos: string[]; per: Per | null; grupo: string | null; sup?: string; supG?: string; ultimo?: boolean; primero?: boolean; todas?: boolean;
  nave: string | null; mat: string | null; prov: string | null; cobre?: boolean; soloCobre?: boolean; [k: string]: unknown;
}
/** Las palabras de lo que se puede nombrar (para enseñar al buscador y para no ignorarlas). */
export const ideas = (C: Ctx) => [...C.mats.map((m) => m.nom), ...C.naves.map((n) => n.nom), 'externo', 'consumo', 'entradas', ...C.provs.map((p) => p.nom)];

export function entenderBase(C: Ctx, q: string): Entendido {
  const out: Entendido = { q, modo: 'col', filtros: [], tipos: [], per: null, grupo: null, nave: naveQ(C, q), mat: matQ(C, q), prov: provQ(C, q) };
  let rest = ` ${q} `;
  // «para cuántos días tengo aluminio en nave 1»
  if (/\b(para )?cuantos dias\b|\bdias de (material|aluminio|stock|cobre|granalla)\b|\bcuanto (me |nos )?(dura|duran|aguanta|aguantan)\b|\bhasta cuando\b|\bautonomia\b|\bcobertura\b/.test(q)) {
    out.modo = 'dias'; out.cobre = /\b(cobre|granalla)\b/.test(q); out.soloCobre = out.cobre && !/\baluminio\b/.test(q) && !out.nave && !out.mat; return out;
  }
  // «qué camiones tienen que entrar mañana»: lo planificado
  if (RE_FUT.test(q) || (/\bmanana\b/.test(q) && /\b(camion(es)?|entradas?|entrar|llegar|venir|bp|aluminio)\b/.test(q) && !/\b(relevo|turno|por la)\b/.test(q))) {
    out.modo = 'fut'; out.per = periodoFut(q); out.ext = /\b(externo|bp)\b/.test(q); return out;
  }
  // «qué relevo consume más», «qué proveedor ha traído más»
  const sup = q.match(/\b(mas|menos)\b/);
  const supG: [string, RegExp][] = [['relevo', /\b(relevos?|turnos?)\b/], ['nave', /\bnaves?\b(?!\s*\d)/], ['prov', /\bproveedor(es)?\b/], ['colada', /\bcoladas?\b/], ['dia', /\bdias?\b/],
    ['mes', /\bmes(es)?\b(?! (pasado|anterior|que viene))/], ['aleacion', /\b(aleacion(es)?|material)\b/]];
  if (sup && /\b(que|cual|cuales|quien)\b/.test(q)) { const g = supG.find((x) => x[1].test(q.replace(/\b(este|esta|el|ultimo|ultimos|cada) (mes|dia|dias)\b/g, ' '))); if (g) { out.sup = sup[1]; out.supG = g[0]; } }
  const P = periodo(C, q); if (P?.re) rest = rest.replace(P.re, ' '); if (P && P.d === P.h) rest = rest.replace(/\b(este|el) ano\b/, ' ');
  out.ultimo = /\b(ultim[oa]|ultima vez|mas reciente|cuando)\b/.test(q) && !/\bultim[oa]s? \d+/.test(q) && !/\bultimo mes\b/.test(q); out.primero = /\b(primer[oa]?|primera vez)\b/.test(q);
  ([['C', /\b(consum\w*|gast\w*|usad\w*|salidas?|fundid\w*)\b/], ['E', /\b(entrad\w*|entrado|entrar|entra|entran|entro|entraron|camion(es)?|llegad\w*|llego|llegaron|recibid\w*|albaran(es)?|compras?|comprad\w*|traid\w*)\b/],
    ['A', /\b(ajustes?|recuentos?)\b/], ['G', /\b(granalla|cobre)\b/], ['T', /\b(traslad\w*)\b/]] as [string, RegExp][])
    .forEach(([k, re]) => { if (re.test(rest)) { out.tipos.push(k); rest = rest.replace(new RegExp(re.source, 'g'), ' '); } });
  const precio = /\bprecios?\b|\bcuesta\b|\bvale\b|\beuros?\b/.test(q); rest = rest.replace(/\bprecios?\b|\bcuesta\b|\bvale\b|\beuros?\b/g, ' ');
  if (out.sup && !out.tipos.length) out.tipos.push('C');
  const mov = out.tipos.length || P || out.ultimo || out.primero || /\b(apuntes?|movimientos?|historial|relevos?|turnos?)\b/.test(q);
  out.modo = precio ? 'precio' : mov ? 'mov' : 'col';
  out.per = P || (out.modo === 'mov' ? (out.ultimo || out.primero ? { d: '0000-00-00', h: hoy(), t: 'todo el historial' } : { d: sumarDias(hoy(), -29), h: hoy(), t: 'últimos 30 días', def: true }) : null);
  const G: [string, RegExp][] = [['mes', /\bpor mes(es)?\b|\bcada mes\b|\bmensual\w*\b/], ['dia', /\bpor dias?\b|\bcada dia\b|\bdiari\w*\b/], ['relevo', /\bpor (relevos?|turnos?)\b|\brelevos?\b|\bturnos?\b/],
    ['nave', /\bpor naves?\b/], ['aleacion', /\bpor aleacion(es)?\b|\baleaciones\b|\bpor material\b/], ['prov', /\bpor proveedor(es)?\b|\bproveedores\b/], ['colada', /\bpor coladas?\b/], ['donde', /\bpor (donde|sitio|almacen)\b/]];
  const g = G.find((x) => x[1].test(q)); out.grupo = out.supG || (g ? g[0] : null);
  if (out.supG) supG.forEach((x) => { if (x[0] === out.supG) rest = rest.replace(new RegExp(x[1].source, 'g'), ' '); });
  G.forEach((x) => { rest = rest.replace(new RegExp(x[1].source, 'g'), ' '); });
  // lo que se nombra (nave, aleación, relevo, externo, gastada) con su valor de la fila
  const F: [RegExp, string][] = [...C.naves.map((n) => [n.re, n.t] as [RegExp, string]), ...C.mats.map((m) => [m.re, m.t] as [RegExp, string]),
    [/\b(externo|fuera)\b/, 'almacen externo'], ...C.turnos.map((t) => [t.re, t.t] as [RegExp, string]), [/\b(gastadas?|agotadas?|vacias?)\b/, 'gastada']];
  F.forEach(([re, v]) => { if (re.test(rest)) { out.filtros.push({ t: v, alt: v }); rest = rest.replace(re, ' '); } });
  rest.split(' ').filter((w) => w && !STOP.has(w) && w.length > 1 && !/^(apuntes?|movimientos?|historial|relevos?|turnos?|tipos?|cuanta|cuanto)$/.test(w)).forEach((w) => out.filtros.push({ t: w, alt: raiz(w) }));
  out.todas = /\b(todas|gastadas?|agotadas?)\b/.test(q);
  return out;
}
function donde(C: Ctx, ok: Filtro[]) {
  const p = ok.map((f) => {
    const t = f.t, n = C.naves.find((x) => x.t === t), m = C.mats.find((x) => x.t === t), u = C.turnos.find((x) => x.t === t);
    if (n) return `en ${n.nom}`; if (m) return `de ${m.nom}`; if (u) return `en el relevo de ${u.nom.toLowerCase()}`; if (t === 'almacen externo') return 'en el externo';
    return `de ${/\d/.test(t) ? t.toUpperCase() : Mayus(t)}`;
  });
  return p.length ? ` ${p.join(' ')}` : '';
}

// ---------- la búsqueda general (coladas o apuntes) ----------
const NOMG: Record<string, string> = { mes: 'mes', dia: 'día', relevo: 'relevo', nave: 'nave', aleacion: 'aleación', prov: 'proveedor', colada: 'colada', donde: 'dónde está', tipo: 'tipo' };
export function busqueda(C: Ctx, E: Entendido, st: { g: string | null; ef: { g: string; v: string }[] }, q0: string): Respuesta {
  const mov = E.modo === 'mov', cols = mov ? COLS_M : COLS_L, B: BloqueB[] = [];
  let L = mov ? filasApuntes(C).filter((x) => x.f >= E.per!.d && x.f <= E.per!.h && (!E.tipos.length || E.tipos.includes(x.r!.t))) : filasColadas(C).filter((x) => E.todas || x.estado === 'Con stock');
  // palabras que no casan: se avisa y no cuentan
  const ok: Filtro[] = [], ign: string[] = [];
  E.filtros.forEach((f) => { if (L.some((x) => reC(f.alt).test(txtFila(x, cols)))) ok.push(f); else ign.push(f.t); });
  L = L.filter((x) => ok.every((f) => reC(f.alt).test(txtFila(x, cols))));
  const gk = st.g || E.grupo || (mov ? (E.tipos.length === 1 && E.tipos[0] === 'E' ? 'prov' : E.per && E.per.d === E.per.h ? 'relevo' : 'nave') : 'aleacion');
  const ef = st.ef.filter((f) => NOMG[f.g]); L = L.filter((x) => ef.every((f) => String(x[f.g] || '—') === f.v));
  const ent = { t: mov ? (E.tipos.length ? E.tipos.map((t) => TIPO[t].toLowerCase()).join(' y ') : 'todos los apuntes') : `coladas${E.todas ? '' : ' con stock'}`,
    chips: [...(mov ? [E.per!.t] : []), ...ok.map((f) => (/\d/.test(f.t) && !/\s/.test(f.t) ? f.t.toUpperCase() : f.t))], post: ` · por ${NOMG[gk]}` };
  if (ign.length) B.push({ k: 'nota', t: `No he encontrado «${ign.join('», «')}», así que no lo he tenido en cuenta.` });
  if (mov && E.per!.def) B.push({ k: 'chips', t: 'Periodo:', chips: ['hoy', 'ayer', 'este mes', 'el mes pasado', 'este año'].map((t) => ({ t, acc: { a: 'pon', q: `${q0} ${t}` } })) });
  if (ef.length) B.push({ k: 'chips', t: 'Solo:', chips: ef.map((f, i) => ({ t: `${f.v}  ✕`, on: true, acc: { a: 'quitaEf', i } })) });
  if (!L.length) { B.push({ k: 'aviso', t: 'No hay nada que cumpla todo eso. Prueba con menos palabras.' }); return { ent, bloques: B, ignoradas: ign, modo: E.modo, vacio: true }; }
  const sKg = L.reduce((a, x) => a + x.kg, 0), sFa = L.reduce((a, x) => a + x.fa, 0);
  if (mov && (E.ultimo || E.primero)) {
    const x = E.primero ? L.slice().sort((a, b) => a.f.localeCompare(b.f))[0] : L.slice().sort((a, b) => b.f.localeCompare(a.f))[0];
    B.push({ k: 'ult', sub: `${E.primero ? 'La primera' : 'La última'} ${x.tipo === 'Entrada' ? 'entrada' : String(x.tipo).toLowerCase()}${ok.length ? ` (${ok.map((f) => f.t).join(', ')})` : ''}`, big: dmyA(x.f),
      det: [x.colada, x.aleacion, x.nave, x.relevo, `${fmt(x.kg)} kg`, x.fa ? `${fmt(x.fa)} fardos` : null, x.prov, x.alb ? `albarán ${x.alb}` : null].filter(Boolean).join(' · '),
      b: [...(x.l ? [{ t: 'Ver la colada', acc: { a: 'ficha', id: x.l.id } as Accion }] : []), ...(x.alb ? [{ t: 'Ver el albarán', acc: { a: 'alb', alb: String(x.alb) } as Accion }] : [])] });
  }
  const dond = donde(C, ok), faT = (n: number) => `${fmt(n)}${n === 1 ? ' fardo' : ' fardos'}`, soloE = E.tipos.length === 1 && E.tipos[0] === 'E', soloC = E.tipos.length === 1 && E.tipos[0] === 'C';
  const nAlb = mov ? new Set(L.map((x) => x.r!.a || x.r!.i)).size : 0;
  const frase = !mov ? `Hay ${fmt(sKg)} kg (${faT(sFa)})${dond} en ${L.length}${L.length === 1 ? ' colada.' : ' coladas.'}`
    : soloE ? `${Mayus(perTxt(E.per!))} ${L.length === 1 ? 'ha entrado' : 'han entrado'} ${fmt(sKg)} kg (${faT(sFa)})${dond}, en ${nAlb}${nAlb === 1 ? ' entrada.' : ' entradas.'}`
    : soloC ? `${Mayus(perTxt(E.per!))} se ${sKg === 1 ? 'ha' : 'han'} consumido ${fmt(sKg)} kg (${faT(sFa)})${dond}.`
    : `${Mayus(perTxt(E.per!))}: ${fmt(sKg)} kg (${faT(sFa)})${dond} en ${L.length}${L.length === 1 ? ' apunte.' : ' apuntes.'}`;
  if (!E.sup) B.push({ k: 'frase', t: frase });
  // el reparto que se toca
  const Gr: Record<string, { kg: number; fa: number; n: number; ult: string; rel: Set<string> }> = {};
  L.forEach((x) => { const k = String(x[gk] || '—'), g = (Gr[k] ??= { kg: 0, fa: 0, n: 0, ult: '', rel: new Set() }); g.kg += x.kg; g.fa += x.fa; g.n++; if (x.relevo) g.rel.add(`${x.f}|${x.relevo}`); if (x.f > g.ult) g.ult = x.f; });
  const ordT = (t: string) => C.D.turnos.findIndex((z) => z.nombre === t);
  const GL = Object.entries(Gr).sort((a, b) => (E.sup ? (E.sup === 'menos' ? a[1].kg - b[1].kg : b[1].kg - a[1].kg) : gk === 'mes' || gk === 'dia' ? b[1].ult.localeCompare(a[1].ult)
    : gk === 'relevo' ? ordT(a[0]) - ordT(b[0]) : b[1].kg - a[1].kg));
  const mx = Math.max(1, ...GL.map((g) => g[1].kg));
  const media = (g: { kg: number; rel: Set<string> }) => (gk === 'relevo' && g.rel.size ? ` · ${fmt(g.kg / g.rel.size)} kg de media en ${g.rel.size}${g.rel.size === 1 ? ' relevo' : ' relevos'}` : '');
  if (E.sup && GL.length) {
    const [k, g] = GL[0], pc = sKg ? Math.round((g.kg / sKg) * 100) : 0, sig = GL[1];
    const verbo = soloE ? (E.sup === 'mas' ? 'más ha traído' : 'menos ha traído') : E.sup === 'mas' ? 'más consume' : 'menos consume';
    const extra: string[] = [];
    if (sig) extra.push(`Le sigue ${sig[0]} con ${fmt(sig[1].kg)} kg${sKg ? ` (${Math.round((sig[1].kg / sKg) * 100)} %)` : ''}.`);
    if (gk === 'relevo' && GL.some(([, x]) => x.rel.size)) {
      const o = GL.filter(([, x]) => x.rel.size).slice().sort((a, b) => (E.sup === 'menos' ? -1 : 1) * (b[1].kg / b[1].rel.size - a[1].kg / a[1].rel.size))[0];
      extra.push(o[0] === k ? `Y también es el que ${E.sup === 'menos' ? 'menos' : 'más'} gasta de media en cada relevo trabajado.`
        : `Ojo: suma más porque ha trabajado más relevos. De media por relevo trabajado, el que ${E.sup === 'menos' ? 'menos' : 'más'} gasta es ${o[0]} (${fmt(o[1].kg / o[1].rel.size)} kg por relevo).`);
    }
    B.push({ k: 'ult', sub: `El ${NOMG[gk]} que ${verbo} · ${perTxt(E.per!)}${dond}`, big: k, det: `${fmt(g.kg)} kg (${faT(g.fa)}), el ${pc} % del total${media(g)}.`, extra });
  }
  const otros = (mov ? ['nave', 'relevo', 'aleacion', 'prov', 'mes', 'dia', 'colada', 'tipo'] : ['aleacion', 'nave', 'donde', 'prov', 'colada']).filter((k) => k !== gk && !ef.some((f) => f.g === k));
  B.push({ k: 'lista', tit: `Por ${NOMG[gk]}`, chips: otros.map((k) => ({ t: `Por ${NOMG[k]}`, acc: { a: 'grupo', g: k } })),
    items: GL.map(([k, g]) => ({ t1: k, t2: [`${g.n}${mov ? (g.n === 1 ? ' apunte' : ' apuntes') : g.n === 1 ? ' colada' : ' coladas'}${media(g)}${sKg ? ` · ${Math.round((g.kg / sKg) * 100)} %` : ''}`],
      der: `${fmt(g.kg)} kg`, der2: `${fmt(g.fa)}${g.fa === 1 ? ' fardo' : ' fardos'}`, bar: Math.round((g.kg / mx) * 100), acc: { a: 'ef', g: gk, v: k } })) });
  // la lista
  const R = (mov ? L.slice().sort((a, b) => b.f.localeCompare(a.f)) : L.slice().sort((a, b) => b.kg - a.kg)).slice(0, 300);
  const cs = cols.filter((c) => R.some((x) => x[c[1]] !== '' && x[c[1]] != null));
  B.push({ k: 'tabla', tit: `${L.length}${mov ? (L.length === 1 ? ' apunte' : ' apuntes') : L.length === 1 ? ' colada' : ' coladas'}`, cab: cs.map((c) => c[0]),
    filas: R.map((x) => cs.map((c) => (c[1] === 'kg' || c[1] === 'fa' ? fmt(x[c[1]] as number) : String(x[c[1]] ?? '')))), der: cs.map((c, i) => (c[1] === 'kg' || c[1] === 'fa' ? i : -1)).filter((i) => i >= 0),
    acc: R.map((x) => (x.l ? { a: 'ficha', id: x.l.id } as Accion : undefined)) });
  if (L.length > 300) B.push({ k: 'nota', t: 'Salen los 300 primeros. Acota con más palabras o un periodo.' });
  return { ent, bloques: B, ignoradas: ign, modo: E.modo };
}
