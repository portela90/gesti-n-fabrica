// Leer el albarán de entrada con una foto (decidido por Cristian el 29/11; como «leer albarán» de la app vieja, solo lo gratuito):
// cuentas y lector sin IA. Lo que devuelve la IA (función «almacen-albaran») y lo que saca el lector del móvil tienen la misma forma
// (Leido) y pasan por la misma revisión. Lo aprendido (texto de la línea → artículo) está en almacen.albaran_textos; cómo son los
// albaranes de cada proveedor (pista para la IA, reglas para el lector) está en su contacto (albaran_pista, albaran_lee).
import { alm, sumarDias, hoy, todas, type Articulo, type Catalogo, type Proveedor } from './datos';

/** El texto en minúsculas, sin acentos ni signos (como la vieja: así se reconoce lo aprendido). */
export const nq = (t: unknown) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ø]+/g, ' ').trim();

export interface LineaLeida { texto: string; cantidad: number | null; unidad?: string | null; art: string | null; desde?: string | null; hasta?: string | null; especial?: boolean; ok?: boolean }
export interface Leido { proveedor: string | null; albaran: string | null; fecha: string | null; tipo?: 'compra' | 'recuperacion'; lineas: LineaLeida[]; notas?: string | null;
  confianza?: 'alta' | 'media' | 'baja'; ocr?: boolean }
interface LeeProv { num?: string; fecha?: string; cant?: 'decimal'; dec?: 'punto' }
const leeDe = (p: Proveedor) => ((p.contacto?.albaran_lee ?? {}) as LeeProv);
export const pistaDe = (p: Proveedor) => (typeof p.contacto?.albaran_pista === 'string' && p.contacto.albaran_pista.trim() ? p.contacto.albaran_pista.trim() : null);
const cifDe = (p: Proveedor) => String(p.contacto?.cif ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^ES(?=[A-Z]\d)/, '');

/** Lo aprendido: texto normalizado → artículo. */
export async function cargarAprendidos(emp: string) {
  const L = await todas<{ texto: string; articulo_id: string }>((a, b) => alm().from('albaran_textos').select('texto, articulo_id').eq('empresa_id', emp).range(a, b));
  return new Map(L.map((x) => [x.texto, x.articulo_id]));
}

const vivos = (c: Catalogo) => c.articulos.filter((a) => !a.baja);
const codigos = (c: Catalogo, a: Articulo) => [a.codigo, c.fichas.get(a.id)?.ref_proveedor].filter((x): x is string => !!x);

/** Lo que se manda a la IA: los proveedores, el catálogo (con ids cortos: a1, a2…) y las pistas de cada proveedor. */
export function paraLaIA(c: Catalogo) {
  const A = vivos(c), ids = new Map(A.map((a, i) => [`a${i + 1}`, a.id]));
  return {
    ids,
    cuerpo: {
      proveedores: c.proveedores.filter((p) => !p.baja).map((p) => p.nombre),
      articulos: A.map((a, i) => { const env = c.fichas.get(a.id)?.envase;
        return { id: `a${i + 1}`, t: `${a.nombre} · en ${a.unidad}${env ? ` (envase de ${env})` : ''}${codigos(c, a).map((x) => ` [${x}]`).join('')}` }; }),
      pistas: c.proveedores.filter((p) => !p.baja && pistaDe(p)).map((p) => `${p.nombre}${cifDe(p) ? ` (CIF ${cifDe(p)})` : ''}: ${pistaDe(p)}`),
      hoy: hoy(),
    },
  };
}

const numOCR = (t: string) => { let x = String(t).trim(); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x)) x = x.replace(/\./g, ''); return Number(x.replace(',', '.')); };
const fechaDe = (d: number, m: number, y: number) => { if (y < 100) y += 2000; return d >= 1 && d <= 31 && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; };
const escapa = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** El proveedor del albarán: primero por su CIF (lo más seguro), luego por las palabras de su nombre. */
export function proveedorEnTexto(c: Catalogo, texto: string): Proveedor | null {
  const TC = texto.toUpperCase().replace(/[^A-Z0-9]/g, ''), nT = ` ${nq(texto)} `, P = c.proveedores.filter((p) => !p.baja);
  const porCif = P.find((p) => cifDe(p).length >= 8 && TC.includes(cifDe(p)));
  if (porCif) return porCif;
  let mejor: Proveedor | null = null, pt = 0;
  P.forEach((p) => { const ws = nq(p.nombre).split(' ').filter((w) => w.length >= 4); if (!ws.length) return;
    const n = ws.filter((w) => nT.includes(` ${w} `)).length, sc = n / ws.length + (nT.includes(` ${nq(p.nombre)} `) ? 1 : 0);
    if (n && sc > pt) { pt = sc; mejor = p; } });
  return mejor;
}

/** Lector sin IA: del texto que saca el móvil, proveedor, nº, fecha y las líneas con un artículo conocido (como interpretarOCR de la vieja). */
export function interpretarTexto(c: Catalogo, texto: string, aprendidos: Map<string, string>): Leido {
  const T = String(texto || '').replace(/\r/g, ''), lineas = T.split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean), T1 = T.replace(/\n/g, ' ');
  const D: Leido = { proveedor: null, albaran: null, fecha: null, lineas: [], confianza: 'media', ocr: true };
  const PV = proveedorEnTexto(c, T); if (PV) D.proveedor = PV.nombre;
  const LEE = PV ? leeDe(PV) : {};
  const numP = (x: string) => (LEE.dec === 'punto' && /^\d+\.\d{3}$/.test(x) ? Number(x) : numOCR(x));
  if (LEE.num) try { const m = T1.match(new RegExp(LEE.num, 'i')); if (m?.[1]) D.albaran = m[1].replace(/\s+/g, ' ').trim(); } catch { /* regla mal escrita */ }
  if (!D.albaran) {
    const m = T.match(/alb[aá]r[aá]n[^\n\d]{0,25}?([A-Z]{0,4}[-/]?\d[\dA-Z\-/]{1,})/i) ?? T.match(/(?:n[º°o]\.?\s*(?:de\s*)?(?:documento|doc\.?|delivery|nota)|delivery\s*note)[^\n\d]{0,10}([A-Z]{0,4}[-/]?\d[\dA-Z\-/]{2,})/i);
    if (m) D.albaran = m[1].replace(/[/-]$/, '');
  }
  if (LEE.fecha) try { const m = T1.match(new RegExp(LEE.fecha, 'i')); if (m) D.fecha = fechaDe(+m[1], +m[2], +m[3]); } catch { /* regla mal escrita */ }
  if (!D.fecha) { const re = /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/g; let m; while ((m = re.exec(T))) { const y = +m[3] < 100 ? +m[3] + 2000 : +m[3]; const f = fechaDe(+m[1], +m[2], y); if (f && y >= 2020 && y <= 2099) { D.fecha = f; break; } } }
  const recup = /recup/i.test(T); if (recup) D.tipo = 'recuperacion';
  const A = vivos(c), cods = A.map((a) => ({ a, cs: codigos(c, a).map(nq).filter((x) => x.length >= 3) }));
  const nombre = (a: Articulo) => nq(a.nombre).split(' ').filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  const vistos = new Set<string>();
  lineas.forEach((L) => {
    const nL = ` ${nq(L)} `; if (nL.trim().length < 3) return;
    if (/^(total|subtotal|base|iva|importe|portes|forma de pago|vencim|observ|firma|transport|cif|nif|tel|fax|www|e-?mail)/i.test(L)) return;
    const desc = L.split(' ').filter((w) => !/^[\d.,€%x]+$/i.test(w)).join(' ').replace(/\s+/g, ' ').trim(); if (desc.replace(/[^a-záéíóúñ]/gi, '').length < 3) return;
    let art: string | null = null, sc = 0, cod: string | null = null;
    const k = nq(desc); const ap = aprendidos.get(k); if (ap && A.some((a) => a.id === ap)) { art = ap; sc = 100; }
    if (!art) cods.forEach(({ a, cs }) => cs.forEach((x) => { if (nL.includes(` ${x} `) && x.length + 50 > sc) { art = a.id; sc = x.length + 50; cod = x; } }));
    if (!art) {
      const toks = nL.trim().split(' '), pre = (w: string) => w.slice(0, Math.min(6, w.length - 1));
      const hay = (w: string) => toks.some((t) => t === w || (w.length >= 5 && t.length >= 5 && pre(t) === pre(w)));
      A.forEach((a) => { const ws = nombre(a); if (!ws.length) return; const n = ws.filter(hay).length, f = n / ws.length;
        if (n >= Math.min(2, ws.length) && (ws.length > 1 || ws[0].length >= 6) && f >= 0.6 && f * 50 > sc) { art = a.id; sc = f * 50; } });
    }
    let resto = L; if (cod) resto = resto.replace(new RegExp((cod as string).split(' ').map(escapa).join('[\\s\\-./]*'), 'i'), ' ');
    const nums = (resto.match(/(?:^|\s)(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?=\s|$|[a-z]{1,3}\b)/gi) ?? []).map((x) => x.trim());
    const aA = art ? A.find((a) => a.id === art) : null;
    const noC = new Set(aA ? `${nq(aA.nombre)} ${codigos(c, aA).map(nq).join(' ')}`.split(' ').filter((w) => /^\d+$/.test(w)) : []);
    const numsC = nums.filter((x) => !noC.has(x));
    let cant: number | null = null;
    if (LEE.cant === 'decimal') { const x = numsC.find((y) => /[.,]\d+$/.test(y) && numP(y) > 0 && numP(y) <= 100000); if (x != null) cant = numP(x); }
    if (cant == null) for (const x of numsC) { const v = numP(x); if (!(v > 0) || v > 100000) continue; cant = v; break; }
    if (!art && cant == null) return;
    let desde: string | null = null, hasta: string | null = null;
    if (recup) { const r = L.match(/(\d{2,3})\D{1,12}?\ba\s*[øo0]?\s*(\d{2,3})\b/i); if (r) { desde = r[1]; hasta = r[2]; } }
    const clave = `${art ?? ''}|${k}`; if (vistos.has(clave)) return; vistos.add(clave);
    D.lineas.push({ texto: desc, cantidad: cant, unidad: null, art, ok: !!art || !!hasta, desde, hasta, especial: /esp/i.test(L) });
  });
  if (!D.lineas.some((l) => l.ok)) D.confianza = 'baja';
  return D;
}

/** Una cantidad que puede estar mal leída (como cantRara de la vieja): mucho más que lo mayor que ha entrado en un año. */
export function cantidadRara(c: Catalogo, art: string, q: number): string | null {
  const a = c.articulos.find((x) => x.id === art); if (!a || !(q > 0)) return null;
  const d0 = sumarDias(hoy(), -365), H = c.movs.filter((m) => m.tipo === 'entrada' && m.articulo_id === art && m.fecha >= d0 && m.cantidad > 0).map((m) => m.cantidad);
  if (H.length >= 3) { const mx = Math.max(...H); if (q > 3 * mx && q - mx >= 3) return `es mucho más de lo normal (lo mayor que ha entrado en un año: ${mx} ${a.unidad})`; }
  else if ((a.minimo ?? 0) > 0 && q > 20 * (a.minimo ?? 0)) return `es mucho para un artículo con mínimo ${a.minimo}`;
  return null;
}

/** El Ø de un número leído («70», especial o no), si está en la lista de pistones. */
export const diametroDe = (diametros: string[], n: unknown, especial?: boolean) =>
  diametros.find((d) => d.replace(/\D/g, '') === String(n ?? '').replace(/\D/g, '') && /esp/i.test(d) === !!especial) ?? null;
