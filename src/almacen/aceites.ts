// Aceites y contadores (trozo 3a): datos y cuentas, las de la app vieja (tramos, lecturas raras, cotejo con los GRG, depósito de
// glicol, previsión de aceites con el gasto real). Los contadores son filas (almacen.contadores); los grupos de productos, la nave de
// los GRG y el depósito, el ajuste «aceites».
import { alm, todas, type Catalogo, type Mov } from './datos';
import { laborables } from './ejes';

export interface Contador { id: string; codigo: string; nombre: string; centro_id: string | null; grupo: string | null; articulo_id: string | null; unidad: string;
  densidad: number | null; capacidad: number | null; dias: 'laborables' | 'todos'; contar_desde: string | null; orden: number; baja: string | null; pista?: string | null }
export interface Lectura { id: string; contador_id: string; fecha: string; valor: number; persona_id: string | null; quien_texto: string | null; creado: string }
export interface GrgNivel { id: string; grupo: string; fecha: string; abajo: number; arriba: number | null }
export interface Deposito { id: string; grupo: string; fecha: string; tipo: 'recarga' | 'nivel'; kg: number | null; densidad: number | null; litros: number | null;
  antes: number | null; despues: number | null; nivel: number | null; albaran: string | null }
export interface ConfAceites { grupos: { codigo: string; nombre: string }[]; centro_grg: string | null; plazo_defecto: number; deposito: string | null }
export interface DatosAceites { contadores: Contador[]; lecturas: Lectura[]; grg: GrgNivel[]; depositos: Deposito[] }

export const confAceites = (c: Catalogo): ConfAceites => ({ grupos: [], centro_grg: null, plazo_defecto: 7, deposito: null, ...((c.ajustesCrudos.get('aceites') ?? {}) as Partial<ConfAceites>) });
const num = (x: unknown) => (x == null ? null : Number(x));
export async function cargarAceites(emp: string): Promise<DatosAceites> {
  const [contadores, lecturas, grg, depositos] = await Promise.all([
    todas<Contador>((a, b) => alm().from('contadores').select('*').eq('empresa_id', emp).order('orden').range(a, b)),
    todas<Lectura>((a, b) => alm().from('lecturas').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
    todas<GrgNivel>((a, b) => alm().from('grg_niveles').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
    todas<Deposito>((a, b) => alm().from('depositos').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
  ]);
  return {
    contadores: contadores.map((k) => ({ ...k, densidad: num(k.densidad), capacidad: num(k.capacidad) })),
    lecturas: lecturas.map((l) => ({ ...l, valor: Number(l.valor) })),
    grg: grg.map((g) => ({ ...g, abajo: Number(g.abajo), arriba: num(g.arriba) })),
    depositos: depositos.map((d) => ({ ...d, kg: num(d.kg), densidad: num(d.densidad), litros: num(d.litros), antes: num(d.antes), despues: num(d.despues), nivel: num(d.nivel) })),
  };
}

export const vivos = (D: DatosAceites) => D.contadores.filter((k) => !k.baja);
const ms = (f: string) => Date.parse(`${f}T12:00:00`);
const diasNat = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 864e5);
export const sumarDias = (f: string, n: number) => { const d = new Date(`${f}T12:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const finde = (f: string) => { const w = new Date(`${f}T12:00`).getDay(); return w === 0 || w === 6; };
/** Las lecturas que cuentan de un contador (las de después de «contar desde»), por fecha. */
export const lecturasDe = (D: DatosAceites, k: Contador) => D.lecturas.filter((l) => l.contador_id === k.id && (!k.contar_desde || l.fecha > k.contar_desde)).sort((a, b) => a.fecha.localeCompare(b.fecha));

export interface Tramo { k: Contador; f0: string; f: string; dif: number; dias: number; lpd: number; normal: number | null; raro: '' | 'baja' | 'alto'; l: Lectura }
/** Tramos entre dos lecturas seguidas: litros, días (laborables o todos) y litros por día; raro si baja o se dispara. */
export function tramos(D: DatosAceites, k: Contador): Tramo[] {
  const L = lecturasDe(D, k), out: Tramo[] = [];
  const agua = k.dias === 'todos', lim = agua ? 1 : 20;
  for (let i = 1; i < L.length; i++) {
    const a = L[i - 1], b = L[i], dif = Math.round((b.valor - a.valor) * 100) / 100, dd = Math.max(1, agua ? diasNat(a.fecha, b.fecha) : laborables(a.fecha, b.fecha));
    out.push({ k, f0: a.fecha, f: b.fecha, dif, dias: dd, lpd: dif / dd, normal: null, raro: '', l: b });
  }
  out.forEach((t, i) => {
    const prev = out.slice(Math.max(0, i - 20), i).filter((x) => x.dif >= 0).map((x) => x.lpd).sort((x, y) => x - y);
    const med = prev.length ? prev[Math.floor(prev.length / 2)] : null;
    t.normal = med;
    t.raro = t.dif < 0 ? 'baja' : prev.length >= 5 && med != null && t.lpd > Math.max(med * 2, med + lim) && t.dif > (agua ? 1 : 10) ? 'alto' : '';
  });
  return out;
}
export const raros = (D: DatosAceites, desde: string) => vivos(D).flatMap((k) => tramos(D, k).filter((t) => t.raro && t.f >= desde));
const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

/** Antes de guardar: marca menos que antes, parece la de otro contador del mismo sitio, o más de 3 veces lo normal. */
export function avisoLectura(D: DatosAceites, k: Contador, fecha: string, valor: number) {
  const L = lecturasDe(D, k), ant = L.filter((l) => l.fecha < fecha).pop();
  if (!ant) return null;
  const d = Math.round((valor - ant.valor) * 100) / 100, dd = Math.max(1, k.dias === 'todos' ? diasNat(ant.fecha, fecha) : laborables(ant.fecha, fecha));
  const T = tramos(D, k).filter((t) => t.dif >= 0).slice(-20).map((t) => t.lpd), med = mediana(T);
  const mucho = med != null && T.length >= 5 && d / dd > Math.max(med * 3, med + (k.dias === 'todos' ? 1 : 20)) && d > (k.dias === 'todos' ? 1 : 10);
  if (d < 0 || mucho) {
    const cerca = (v: number) => Math.max(50, Math.abs(v) * 0.02);
    const otro = vivos(D).filter((o) => o.id !== k.id && o.centro_id === k.centro_id && o.centro_id).map((o) => ({ o, u: lecturasDe(D, o).filter((l) => l.fecha < fecha).pop() }))
      .find(({ u }) => u && Math.abs(u.valor - ant.valor) > cerca(ant.valor) && Math.abs(valor - u.valor) < Math.abs(valor - ant.valor) && Math.abs(valor - u.valor) <= cerca(u.valor));
    if (otro) return `${valor.toLocaleString('es-ES')} se parece a la lectura del ${otro.o.nombre} (${otro.u!.valor.toLocaleString('es-ES')}), no a la del ${k.nombre} (${ant.valor.toLocaleString('es-ES')}). ¿Lo has apuntado en la casilla de otro contador?`;
  }
  if (d < 0) return `Marca menos que la lectura anterior (${ant.valor.toLocaleString('es-ES')} el ${ant.fecha.split('-').reverse().slice(0, 2).join('/')}). ¿Error al leer o contador cambiado?`;
  if (mucho) return `${d.toLocaleString('es-ES')} ${k.unidad}${dd > 1 ? ` en ${dd} días` : ''}: más de 3 veces lo normal (${Math.round(med! * 10) / 10} ${k.unidad}/día).`;
  return null;
}

/** Los sitios donde se leen los contadores: cada nave, y los que no tienen nave (el agua), cada uno aparte. */
export function sitios(D: DatosAceites, c: Catalogo) {
  const S = new Map<string, { clave: string; nombre: string; contadores: Contador[] }>();
  vivos(D).sort((a, b) => a.orden - b.orden).forEach((k) => {
    const clave = k.centro_id ?? k.id, nombre = k.centro_id ? c.centros.find((x) => x.id === k.centro_id)?.nombre ?? 'Nave' : k.nombre;
    if (!S.has(clave)) S.set(clave, { clave, nombre, contadores: [] });
    S.get(clave)!.contadores.push(k);
  });
  return [...S.values()];
}
/** Sitios a los que les falta la lectura de hoy (solo entre semana). */
export function faltaHoy(D: DatosAceites, c: Catalogo, h: string) {
  if (finde(h)) return [];   // como la vieja: entre semana (el agua también, aunque su consumo cuente todos los días)
  return sitios(D, c).filter((s) => s.contadores.some((k) => lecturasDe(D, k).length && !lecturasDe(D, k).some((l) => l.fecha === h)));
}
export const litrosMes = (D: DatosAceites, k: Contador, mes: string) => tramos(D, k).filter((t) => t.f.startsWith(mes) && t.dif > 0).reduce((s, t) => s + t.dif, 0);
/** Litros que marcan unos contadores entre dos fechas (repartiendo cada tramo por días). cub = hay lecturas desde el principio. */
function litrosEntre(D: DatosAceites, K: Contador[], d0: string, d1: string | null) {
  let s = 0, cub = K.length > 0;
  K.forEach((k) => {
    const L = lecturasDe(D, k);
    if (!L.length || L[0].fecha > d0) cub = false;
    tramos(D, k).forEach((t) => {
      if (!(t.dif > 0)) return;
      const a = Math.max(ms(t.f0), ms(d0)), z = Math.min(ms(t.f), d1 ? ms(d1) : Infinity), tot = ms(t.f) - ms(t.f0);
      if (z <= a || tot <= 0) return;
      s += (t.dif * (z - a)) / tot;
    });
  });
  return { s, cub };
}

// ----- cotejo de los contadores con los GRG (como cotejo() de la vieja) -----
export interface Grupo { grupo: string; nombre: string; contadores: Contador[]; articulo_id: string | null; densidad: number; capacidad: number }
/** Los grupos con GRG: contadores que comparten grupo y tienen la capacidad del GRG puesta. */
export function gruposGrg(D: DatosAceites): Grupo[] {
  const G = new Map<string, Contador[]>();
  vivos(D).filter((k) => k.grupo && k.capacidad).forEach((k) => G.set(k.grupo!, [...(G.get(k.grupo!) ?? []), k]));
  return [...G.entries()].map(([grupo, K]) => ({ grupo, nombre: K[0].nombre, contadores: K, articulo_id: K.find((k) => k.articulo_id)?.articulo_id ?? null,
    densidad: K.find((k) => k.densidad)?.densidad ?? 1, capacidad: K[0].capacidad ?? 1000 }));
}
export interface Intervalo { f: string; fl: string; kg: number | null; l: number; ab: number | null; ar?: number | null; nivel?: boolean; hasta: string | null; cont: number; cub: boolean;
  esp: number | null; exacto: boolean; des: number | null; pct: number | null; queda: number | null }
export function cotejo(D: DatosAceites, movs: Mov[], g: Grupo) {
  const N = D.grg.filter((x) => x.grupo === g.grupo).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const usada = new Set<GrgNivel>(N.filter((x) => x.arriba != null));
  type Cam = { f: string; fl?: string; kg: number | null; l: number; ab: number | null; ar?: number | null; nivel?: boolean };
  const cam: Cam[] = (g.articulo_id ? movs.filter((m) => m.tipo === 'salida' && m.articulo_id === g.articulo_id && !m.perdida) : [])
    .map((m) => ({ f: m.fecha, kg: m.cantidad, l: m.cantidad / g.densidad, ab: null as number | null })).sort((a, b) => a.f.localeCompare(b.f));
  cam.forEach((c) => {
    const cand = N.filter((x) => !usada.has(x) && x.arriba == null && Math.abs(ms(x.fecha) - ms(c.f)) <= 3 * 864e5).sort((a, b) => Math.abs(ms(a.fecha) - ms(c.f)) - Math.abs(ms(b.fecha) - ms(c.f)))[0];
    if (cand) { usada.add(cand); c.ab = cand.abajo; c.fl = cand.fecha; }
  });
  const sueltas = N.filter((x) => !usada.has(x));
  N.filter((x) => x.arriba != null).forEach((x) => cam.push({ f: x.fecha, fl: x.fecha, ab: x.abajo, ar: x.arriba, l: x.arriba as number, kg: null, nivel: true }));
  cam.sort((a, b) => (a.fl ?? a.f).localeCompare(b.fl ?? b.f));
  const iv: Intervalo[] = cam.map((c, i) => {
    const sig = cam[i + 1], d0 = c.fl ?? c.f, d1 = sig ? sig.fl ?? sig.f : null, r = litrosEntre(D, g.contadores, d0, d1);
    const exacto = !!sig && c.ab != null && sig.ab != null, abI = c.ab ?? sig?.ab ?? 0, abJ = sig ? sig.ab ?? abI : 0;
    const esp = sig ? c.l + abI - ((sig.nivel ? sig.ar ?? 0 : 0) + abJ) : null, des = esp != null ? r.s - esp : null;
    return { f: c.f, fl: d0, kg: c.kg, l: c.l, ab: c.ab, ar: c.ar, nivel: c.nivel, hasta: sig ? sig.f : null, cont: r.s, cub: r.cub, esp, exacto, des,
      pct: esp ? Math.round((des! / esp) * 100) : null, queda: sig ? null : Math.max(0, c.l - r.s) };
  });
  const cer = iv.filter((x) => x.hasta && x.cub);
  let acu: { n: number; desde: string; hasta: string; esp: number; cont: number; pct: number; exacto: boolean } | null = null;
  if (cer.length >= 2) { const esp = cer.reduce((t, x) => t + (x.esp ?? 0), 0), cont = cer.reduce((t, x) => t + x.cont, 0);
    acu = { n: cer.length, desde: cer[0].f, hasta: cer[cer.length - 1].hasta!, esp, cont, pct: esp ? Math.round(((cont - esp) / esp) * 100) : 0, exacto: cer.every((x) => x.exacto) }; }
  const malos = cer.filter((x, i) => x.pct != null && Math.abs(x.pct) >= 10 && (x.exacto || (() => { const y = cer[i - 1]; return !!y && !y.exacto && y.pct != null && Math.abs(y.pct) >= 10 && Math.sign(y.pct) === Math.sign(x.pct); })()));
  const acuMal = !!acu && Math.abs(acu.pct) >= 10 && (acu.exacto || acu.n >= 5);
  return { iv, acu, malos, acuMal, sueltas };
}

// ----- depósito (glicol) -----
export function cotejoDeposito(D: DatosAceites, grupo: string, h: string) {
  const K = vivos(D).filter((k) => k.grupo === grupo);
  const ev = D.depositos.filter((d) => d.grupo === grupo).map((d) => d.tipo === 'nivel' ? { d, f: d.fecha, tipo: d.tipo, l: 0, antes: d.nivel, desp: d.nivel }
    : { d, f: d.fecha, tipo: d.tipo, l: d.litros ?? 0, antes: d.antes, desp: d.despues ?? (d.antes != null ? d.antes + (d.litros ?? 0) : null) });
  const iv = ev.map((e, i) => {
    const sig = ev[i + 1], r = litrosEntre(D, K, e.f, sig ? sig.f : null), exacto = !!sig && e.desp != null && sig.antes != null;
    const esp = sig ? (exacto ? e.desp! - sig.antes! : sig.tipo === 'recarga' ? sig.l : null) : null, des = esp != null ? r.s - esp : null;
    const albDes = e.tipo === 'recarga' && e.d.antes != null && e.d.despues != null && e.l ? Math.round(((e.d.despues - e.d.antes - e.l) / e.l) * 100) : null;
    return { ...e, hasta: sig ? sig.f : null, cont: r.s, cub: r.cub, esp, exacto, des, pct: esp ? Math.round((des! / esp) * 100) : null, albDes, queda: sig ? null : e.desp != null ? Math.max(0, e.desp - r.s) : null };
  });
  const cer = iv.filter((x) => x.hasta && x.cub && x.esp != null);
  const malos = cer.filter((x) => x.pct != null && Math.abs(x.pct) >= 10 && (x.exacto || cer.filter((y) => !y.exacto && y.pct != null && Math.sign(y.pct) === Math.sign(x.pct!) && Math.abs(y.pct) >= 10).length >= 2));
  const albMal = iv.filter((x) => x.albDes != null && Math.abs(x.albDes) >= 5);
  const d30 = sumarDias(h, -30), l30 = K.reduce((s, k) => s + tramos(D, k).filter((t) => t.f > d30 && t.dif >= 0).reduce((a, t) => a + t.dif, 0), 0);
  const lpd = l30 / Math.max(1, laborables(d30, h)), u = iv[iv.length - 1], dias = u && u.queda != null && lpd > 0 ? Math.floor(u.queda / lpd) : null;
  return { iv, malos, albMal, lpd, dias, u };
}

// ----- previsión de aceites con el gasto real -----
/** Gasto de un grupo en los últimos 60 días (litros por día natural); vale con 14 días o más de lecturas. */
export function gasto(D: DatosAceites, g: Grupo, h: string) {
  const K = g.contadores.filter((k) => lecturasDe(D, k).length);
  if (!K.length) return null;
  const d0 = sumarDias(h, -60);
  let ini: string | null = null, fin: string | null = null;
  K.forEach((k) => { const L = lecturasDe(D, k); const a = L[0].fecha > d0 ? L[0].fecha : d0, z = L[L.length - 1].fecha; if (!ini || a < ini) ini = a; if (!fin || z > fin) fin = z; });
  const l = litrosEntre(D, K, d0, null).s, dd = ini && fin ? diasNat(ini, fin) : 0;
  return { l, dias: dd, lpd: dd > 0 ? l / dd : 0, ok: dd >= 14 };
}
/** Lo que trae un GRG en kg: la mediana de las salidas grandes; si no, capacidad × densidad. */
export function kgGrg(movs: Mov[], g: Grupo) {
  const q = movs.filter((m) => m.tipo === 'salida' && m.articulo_id === g.articulo_id && m.cantidad >= 100).map((m) => m.cantidad);
  return mediana(q) ?? Math.round(g.capacidad * g.densidad);
}

/** Lo que ya está puesto en el punto de consumo y aún no se ha gastado: el aceite de los GRG de la instalación (lo que había al último
 *  cambio o nivel, arriba y abajo, menos lo que han marcado los contadores desde entonces), en kg por artículo. Cuenta para saber si hay
 *  que pedir, no como stock del almacén (como la vieja, 26/11). */
export function puestosAceite(D: DatosAceites, movs: Mov[]): Record<string, number> {
  const P: Record<string, number> = {};
  gruposGrg(D).filter((g) => g.articulo_id).forEach((g) => {
    const R = cotejo(D, movs, g), u = R.iv[R.iv.length - 1];
    const kg = u && !u.hasta && u.cub ? Math.max(0, u.l + (u.ab ?? 0) - u.cont) * g.densidad : 0;
    if (kg > 0) P[g.articulo_id!] = (P[g.articulo_id!] ?? 0) + kg;
  });
  return P;
}
