// Coladas, tanda 6c: las demás preguntas del buscador (como la vieja, 11b-buscador-mas-preguntas.js, 11c-buscador-fichas-y-cruces.js y las
// consultas de horneros de 03d-horneros.js): lo que hay que revisar, dinero, comparar, planificación, camiones, albaranes, máquinas, el
// cargador, «todo sobre la colada», relevos raros, descuadres y horneros. Las preguntas que en la vieja cruzaban con el Almacén (pistones y
// gasto por tonelada, tolvas y pistones por hornero) no se contestan aquí: cada módulo solo lee lo suyo y el núcleo.
import { bloques, dmy, dmyA, dondeEn, estado, fifoLista, fmt, granallaKg, hoy, key, kgAp, lineas, mesDe, minimoDe, nombreAl, nombreLinea, nombreNave, nombreTurno, nomMes, saldos, sumarDias, type Lote, type Mov } from './datos';
import { cuentaMaq, diaAntes, diaSig, estadoMaq, FA_CAM, finDeMes, huecos, KG_CAM, maqEventos, mediaCamion, prevision, primerEvMaq, relevosDia, turnoAhora } from './dia';
import { Mayus } from './informe';
import { entradasMes, eurKg, precioDe, precioMedio } from './precio';
import { nomHorn, quienEn, type Puesto } from './Horneros';
import { sinAlbaran } from './avisos';
import {
  busqueda, contexto, diaLargo, entenderBase, MES_C, matQ, naveQ, nomProv, nq, periodo, periodoFut, perTxt, provQ, reC, type Accion, type BloqueB, type Ctx, type Entendido,
  type ItemB, type Per, type Respuesta, diaSuelto, ymd,
} from './buscador';

const eurE = (v: number) => `${Math.round(v).toLocaleString('es-ES')} €`;
const pc = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('es-ES');
const elDia = (f: string) => (f === hoy() ? 'hoy' : f === diaSig(hoy()) ? `mañana (${diaLargo(f)})` : `el ${diaLargo(f)}`);
export const albKey = (a: string) => String(a || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const lin = (C: Ctx, k: string) => { const [n, m] = k.split('|'); return nombreLinea(C.D, n, m); };

/** Los albaranes que hay: el número, el proveedor, el día y sus coladas. */
export function albaranes(C: Ctx) {
  const A: Record<string, { alb: string; prov: string; f: string; lotes: Lote[] }> = {};
  const pon = (alb: string, l: Lote | undefined, f: string, prov: string) => { const k = albKey(alb); if (k.length < 2) return; const a = (A[k] ??= { alb, prov, f, lotes: [] });
    if (l && !a.lotes.includes(l)) a.lotes.push(l); if (!a.f || (f && f < a.f)) a.f = f; if (!a.prov) a.prov = prov; };
  C.D.movs.forEach((r) => { if (r.t === 'E' && r.a) { const l = C.D.lotes.find((x) => x.id === r.d); pon(r.a, l, r.f, l?.proveedor || nomProv(C, r.p)); } });
  C.D.lotes.forEach((l) => { if (l.albaran) pon(l.albaran, l, l.entrada || '', l.proveedor || ''); });
  return A;
}

/** Lo que se va armando: el encabezado y los bloques de la respuesta. */
function R(modo: string) {
  const r: Respuesta = { ent: { t: '', chips: [] }, bloques: [], ignoradas: [], modo };
  const add = (b: BloqueB) => { r.bloques.push(b); };
  return {
    r, add,
    ent: (t: string, chips: (string | null | undefined | false)[] = []) => { r.ent = { t, chips: chips.filter(Boolean) as string[] }; },
    frase: (t: string) => add({ k: 'frase', t }), nota: (t: string) => add({ k: 'nota', t }), aviso: (t: string) => add({ k: 'aviso', t }),
    lista: (items: ItemB[], tit?: string, sub?: string) => add({ k: 'lista', items, tit, sub }),
    tabla: (cab: string[], filas: string[][], der: number[] = [], tit?: string) => add({ k: 'tabla', cab, filas, der, tit }),
    boton: (t: string, acc: Accion) => add({ k: 'botones', b: [{ t, acc, sec: true }] }),
    copiar: (t: string, txt: string) => add({ k: 'botones', b: [{ t, acc: { a: 'copiar', txt }, sec: true }] }),
  };
}
const it = (t1: string, t2: ItemB['t2'] | string | null, der?: string | null, der2?: string | null, acc?: Accion): ItemB => ({ t1, t2: Array.isArray(t2) ? t2 : [t2], der, der2, acc });

// ---------- entender las preguntas con intención ----------
/** «el lunes», «el 12/10», «ayer», «hoy»: un día concreto (para máquinas). */
function diaQ(C: Ctx, q: string) {
  const h = hoy(); const D = diaSuelto(C, q); if (D) return D.d;
  if (/\bayer\b/.test(q)) return diaAntes(h); if (/\bantes de ayer|anteayer\b/.test(q)) return diaAntes(diaAntes(h));
  const ds = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], i = ds.findIndex((d) => new RegExp(`\\b${d}\\b`).test(q));
  if (i >= 0) { let f = h; for (let n = 0; n < 7; n++) { if (new Date(f + 'T12:00').getDay() === i) return f; f = diaAntes(f); } }
  return h;
}
const hornQ = (C: Ctx, q: string) => C.D.horneros.filter((x) => { const w = nq(x.n); return w && new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(q); });
function intencion2(C: Ctx, q: string): Entendido | null {
  const dosNaves = C.naves.filter((n) => n.re.test(q)).length > 1;
  const o: Entendido = { q, modo: '', filtros: [], tipos: [], per: null, grupo: null, nave: dosNaves ? null : naveQ(C, q), mat: matQ(C, q), prov: provQ(C, q) };
  const M = (modo: string, x: Record<string, unknown> = {}) => Object.assign(o, { modo }, x);
  if (/\bcargador(es)?\b/.test(q)) return M('cargador');
  // por hornero (o el de la cuchara)
  const quien = hornQ(C, q);
  const temas = /\b(fifo|apunta\w*|hoja|descuadr\w*|gasta\w*|consum\w*|aluminio|fardos|averi\w*|rotur\w*|rompe\w*|piston\w*|tolvas?|trabaja\w*|resumen|ranking|compara\w*)\b/;
  if (/\bhorner[oa]s?\b|\bcuchara\b|\brepart\w*\b/.test(q) || (/\bquien(es)?\b|\bcon quien\b/.test(q) && temas.test(q) && !/\b(proveedor|camion\w*|colada)\b/.test(q)) || (quien.length && (temas.test(q) || /\b(como|datos|ficha)\b/.test(q)))) {
    const per = periodo(C, q) || { d: sumarDias(hoy(), -30), h: hoy(), t: 'los últimos 30 días' };
    const met = /\b(tolvas?|piston\w*|rotur\w*|rompe\w*|agarrot\w*|averi\w*)\b/.test(q) ? 'almacen' : quien.length && !/\b(fifo|hoja|descuadr\w*)\b/.test(q) ? 'ficha'
      : /\bfifo\b|\borden\b/.test(q) ? 'fifo' : /\b(apunta\w*|hoja|descuadr\w*)\b/.test(q) ? 'hoja' : /\b(resumen|ranking|todo|todos)\b/.test(q) ? 'todo' : 'cons';
    return M('horn', { per, met, rol: /\b(cuchara|repart\w*)\b/.test(q) ? 'cuchara' : 'carga', quien: quien.length ? quien[0].id : null });
  }
  if (/\b(cuant\w*|que)\b/.test(q) && !/\bcuando\b/.test(q) && /\b(tengo|hay|tenemos|debo|debemos)( que| de)? (pedir|comprar|traer)\b|\b(necesito|necesitamos)\b|\b(hace|haria) falta\b/.test(q) && !/\bpiston\w*\b/.test(q)) {
    const F = periodoFut(q); return M('pedirkg', { per: F.todo || (!/\bmes\b|\bsemana\b|\bmanana\b/.test(q) && !MES_C.some((x) => q.includes(x))) ? periodoFut('mes que viene') : F });
  }
  if (/\b(camion(es)?|cargas?|viajes?)\b/.test(q) && /\bexterno\b/.test(q) && /\b(tenemos|tengo|hay|queda|quedan)\b/.test(q) && !/\b(entrad\w*|llegad\w*|subid\w*|por traer)\b/.test(q)) return M('extcarg');
  { const tk = q.split(' ').find((w) => w.length >= 5 && /[a-z]/.test(w) && /\d/.test(w));
    if (tk) { const k = albKey(tk), A = Object.values(albaranes(C)).filter((a) => albKey(a.alb).includes(k)); if (A.length && !A.some((a) => albKey(a.alb) === k)) return M('albs', { per: periodo(C, q), tok: k }); } }
  if (/\balbaran(es)?\b/.test(q) && !/\bsin albaran|\bpendientes?\b|\bpor completar\b|\bultim[oa]\b|\bprimer[oa]?\b/.test(q) && (o.prov || /\b(dame|dime|lista|listado|ver|que|cuales|cuantos|todos)\b/.test(q))) return M('albs', { per: periodo(C, q) });
  if ((/\b(camion(es)?|cargas?|viajes?|bp)\b/.test(q) || /\bentradas?\b.*\bdel? proveedor\b/.test(q)) && !/\b(quedan?|faltan?|por traer|contratad\w*|tiene que|tienen que|va a|van a|previst\w*|planificad\w*|manana|pasado manana|proxim\w*|pedir|pido|necesit\w*)\b/.test(q)
    && (/\b(cuantos|cuantas|que|entrad\w*|entrado|entro|entraron|llegad\w*|llegado|llego|llegaron|venido|traid\w*|externo|proveedor(es)?|bp|subid\w*)\b/.test(q) || o.prov || periodo(C, q)) && !/\bultim[oa]\b/.test(q)) return M('camiones', { per: periodo(C, q) });
  { const c = [/\b(tengo|tenemos|hay|stock|queda|quedan|existencias)\b/, /\b(entrad\w*|entrado|llegad\w*|recibid\w*)\b/, /\b(consum\w*|gastad\w*|gasto)\b/].filter((re) => re.test(q)).length;
    if (c >= 2 || /\b(informe|balance|movimiento) (de|del|por) (cada )?naves?\b|\b(informe|balance) (del )?aluminio\b|\bcada nave\b.*\b(informe|balance)\b/.test(q)) return M('balance', { per: periodo(C, q) }); }
  if (/\bresumen (del|de este|de) mes\b|\bresumen mensual\b|\bcomo (ha ido|va) el mes\b/.test(q)) return M('resumen', { per: periodo(C, q) });
  if (/\bpor tonelada\b|\bpor cada tonelada\b|\bpor (cada )?(1000|mil) kg\b|\bpor tn\b/.test(q)) return M('almacen');
  if (/\b(todo (sobre|de)|ficha (de|completa)|historia de|informacion (de|sobre)|dime todo)\b/.test(q)) { const l = C.D.lotes.find((x) => reC(nq(x.nombre)).test(` ${q} `)); return M('todocol', { lote: l ?? null }); }
  if (/\brelevos?\b.*\b(mas de lo normal|anormal\w*|raro|se ha disparado|fuera de lo normal|demasiado)\b|\b(mas de lo normal|demasiado)\b.*\brelevos?\b/.test(q)) return M('relraro');
  if (/\bmenos kilos\b|\bkilos de menos\b|\bfaltan kilos\b|\bfalta(n)? (aluminio|material|fardos)\b|\bdiferencias?\b.*\b(albaran|proveedor|recuento)\b|\b(no cuadra|descuadre)\b/.test(q)) return M('descuadre');
  if (/\bpor maquina\b|\bpor cada maquina\b|\brendimiento\b|\bkg por maquina\b|\bkilos por maquina\b/.test(q) && /\b(aluminio|kg|kilos|fardos|gasta|gastan|consum\w*|rendimiento)\b/.test(q)) return M('kgmaq');
  if (/\b(cuanto|que) (me |nos )?(va|van) a costar\b|\bcoste previsto\b|\bprevision de coste\b|\bcuanto (voy|vamos) a gastar\b/.test(q)) return M('costemes');
  return null;
}
function intencion1(C: Ctx, q: string): Entendido | null {
  const o: Entendido = { q, modo: '', filtros: [], tipos: [], per: null, grupo: null, nave: naveQ(C, q), mat: matQ(C, q), prov: provQ(C, q) };
  const M = (modo: string, x: Record<string, unknown> = {}) => Object.assign(o, { modo }, x);
  if (/\b(que (hay que|tengo que|falta) revisar|que va mal|algo mal|algun problema|problemas|avisos|que falla)\b/.test(q)) return M('revisar');
  if (/\bnegativ\w*|\ben rojo\b|\bmenos de cero\b/.test(q)) return M('negativo');
  if (/\b(no se (han|ha) apuntado|sin apuntar|falta(n)? (por )?apuntar|huecos?|que relevos? faltan?|relevos? sin)\b/.test(q)) return M('huecos', { per: periodo(C, q) });
  if (/\bsin albaran(es)?\b|\b(falta(n)?|quedan?) por completar\b|\bsin completar\b|\bpor completar\b|\balbaran(es)? pendientes?\b/.test(q)) return M('sinalb');
  if (/\bminimos?\b/.test(q)) return M('minimo');
  if (/\b(cuanto vale|valor de|valor del|valorad\w*|cuanto dinero hay)\b.*\b(stock|tengo|hay|almacen|externo|aluminio)\b|\bvalor del stock\b/.test(q)) return M('valor');
  if (/\b(mas barat\w*|mas car[oa]s?|mejor precio|peor precio|precio mas bajo|precio mas alto)\b/.test(q)) return M('barato', { sup: /car|peor|alto/.test(q) ? 'car' : 'bar' });
  if (/\b(costado|coste|costes|gastado en (euros|dinero)|cuanto dinero|euros)\b/.test(q) && !/\bprecio\b/.test(q)) return M('coste', { per: periodo(C, q) });
  if (/\b(pesa|peso)\b.*\bfardos?\b|\bkg (por|cada|de cada) fardo\b|\bkilos (por|cada|de cada) fardo\b/.test(q)) return M('peso');
  if (/\bcompar\w*\b|\bfrente al?\b|\brespecto (al?|del)\b|\bcontra el\b|\bvs\b|\bque el (mes|ano) pasado\b|\bque la semana pasada\b/.test(q)) return M('comp', { tipo: /\b(entrad\w*|camion\w*)\b/.test(q) ? 'E' : 'C', sem: /\bsemana\b/.test(q) });
  if (/\bcuando (tengo|hay|tenemos|debo|debemos) que pedir\b|\bcuando pido\b|\bpedir (un |otro )?camion\b|\bcuando se (acaba|termina)\b|\bcuando me quedo sin\b|\bcuando (baja|bajo|bajamos) del minimo\b|\bcuando (necesito|hace falta) (un |otro )?camion\b/.test(q)) return M('pedir');
  if (/\b(acabo|acabamos|termino|terminamos|cierro|cerramos|acabare|quedara|quedare|tendre) (el |a final de |al final del? )?mes\b|\bfin(al)? de(l)? mes\b|\bstock (final|al final)\b/.test(q)) return M('finmes');
  if (/\bcuantos camiones\b|\bcamiones? (contratados|por traer|que quedan|que faltan|quedan|faltan)\b|\b(quedan|faltan) por traer\b/.test(q) && !/\b(manana|hoy|pasado)\b/.test(q)) return M('camq');
  if (/\b(que|cual|cuales) coladas? (toca|tocan|hay que|tengo que|tenemos que|se debe|debo) (gastar|usar|consumir|meter|fundir)\b|\bsiguiente colada\b|\bcolada que toca\b|\bfifo\b|\bque toca gastar\b/.test(q)) return M('fifo');
  if (/\b(cuanto tiempo|cuantos dias|desde cuando) (lleva|llevan|esta|estan)\b|\b(llevan|lleva) mas tiempo\b|\bmas antiguas?\b/.test(q)) { const l = C.D.lotes.find((x) => reC(nq(x.nombre)).test(` ${q} `)); return M('antig', { lote: l ?? null, ext: /\bexterno\b/.test(q) }); }
  const maq = C.D.maquinas.find((m) => new RegExp(`\\b${nq(m.codigo).replace(/^([a-z]+)(\d+)$/, '$1\\s?$2')}\\b`).test(q));
  if (/\bmaquinas?\b|\binyectoras?\b|\bparad[oa]s?\b|\ben marcha\b|\bfuncionando\b/.test(q) || (maq && /\b(esta|estaba|como|historial|cambios|lleva|parad|marcha)\b/.test(q)))
    return M('maq', { f: diaQ(C, q), u: C.turnos.find((t) => new RegExp(`\\b(relevo de |turno de |por la )?${t.t}\\b`).test(q) && (t.t !== 'manana' || /\b(relevo de |turno de |por la )manana\b/.test(q)))?.id ?? null, maq: maq?.id ?? null,
      que: /\bparad\w*\b|\bno funcionan?\b/.test(q) ? 'paradas' : /\bcobre|granalla\b/.test(q) ? 'cobre' : o.mat ? 'al' : /\b(marcha|funcionando|trabajando)\b/.test(q) ? 'marcha' : null });
  return null;
}
/** Qué se pregunta: primero las preguntas con intención, si no la búsqueda general. aplicar = las palabras enseñadas ya cambiadas. */
export function entender(C: Ctx, q0: string, aplicada?: string): Entendido {
  const q = nq(q0), E0 = intencion2(C, q);
  if (E0?.tok) return E0;   // un trozo de albarán se busca tal cual, aunque se haya enseñado como otra cosa
  const qa = nq(aplicada ?? q0);
  return intencion2(C, qa) || intencion1(C, qa) || entenderBase(C, qa);
}

// ---------- simulación de los próximos días por línea (fin de mes, «cuándo pedir», lo que hay que pedir) ----------
function simLineas(C: Ctx, hasta: string) {
  const { B } = bloques(C.D), h = hoy(), PM = primerEvMaq(C.D) ? prevision(C.D) : null, T = C.D.turnos.length || 3;
  const dia = (k: string) => (PM?.lineas[k] ? PM.lineas[k].diaAhora ?? PM.lineas[k].dia : B[k]?.medio ?? 0);
  const hoyC: Record<string, number> = {};
  C.D.movs.forEach((r) => { if (r.t === 'C' && r.f === h) { const l = C.D.lotes.find((x) => x.id === r.o); if (l) { const k = key(l.nave, l.material); hoyC[k] = (hoyC[k] || 0) + (r.fa || 0); } } });
  const pend = C.D.planEnt.filter((x) => !x.rec && x.k && x.f).map((x) => ({ ...x, f: x.f < h ? h : x.f }));
  const out: Record<string, { k: string; b: (typeof B)[string]; dia: number; min: number; dias: { f: string; faN: number; faE: number; g: number }[]; pend: typeof pend }> = {};
  lineas(C.D).forEach(([n, m]) => {
    const k = key(n, m), b = B[k]; if (!b) return; let faN = b.faN, faE = b.faE; const d = dia(k) || 0, min = minimoDe(C.D, n, m), dias: { f: string; faN: number; faE: number; g: number }[] = [];
    for (let f = h; f <= hasta; f = diaSig(f)) {
      pend.filter((x) => x.f === f && x.k === k).forEach((x) => { faN += x.fa; if (x.o === 'B') faE = Math.max(0, faE - x.fa); });
      let g = (d * relevosDia(C.D, f)) / T; if (f === h) g = Math.max(0, g - (hoyC[k] || 0)); faN = Math.max(0, faN - g); dias.push({ f, faN, faE, g });
    }
    out[k] = { k, b, dia: d, min, dias, pend: pend.filter((x) => x.k === k) };
  });
  return out;
}
const diaDescarga = (C: Ctx, f: string) => !(C.D.descargas.sin ?? []).includes(new Date(f + 'T12:00').getDay()) && relevosDia(C.D, f) > 0;
const lineasDe = (C: Ctx, E: Entendido) => lineas(C.D).filter(([n, m]) => (!E.nave || n === E.nave) && (!E.mat || m === E.mat)).map(([n, m]) => key(n, m));
const nomN = (C: Ctx, id: string | null) => (id ? nombreNave(C.D, id) : null), nomA = (C: Ctx, id: string | null) => (id ? nombreAl(C.D, id) : null);
const kgFaMat = (C: Ctx, m: string) => { const M = mediaCamion(C.D, m); return M && M.fa ? M.kg / M.fa : KG_CAM / FA_CAM; };

// ---------- responder ----------
export function responder(C: Ctx, q0: string, st: { g: string | null; ef: { g: string; v: string }[] }, aplicada?: string): Respuesta {
  const E = entender(C, q0, aplicada), S = C.S, h = hoy();
  let res: Respuesta;
  if (E.modo === 'col' || E.modo === 'mov') res = busqueda(C, E, st, q0);
  else res = intencion(C, E);
  // un trozo de albarán en la pregunta: se ofrece abrirlo
  const qa = nq(q0).replace(/\s/g, ''), hit = Object.values(albaranes(C)).filter((a) => { const k = albKey(a.alb); return k.length >= 4 && qa.includes(k); }).slice(0, 3);
  if (hit.length) res.bloques.unshift({ k: 'ult', sub: hit.length === 1 ? 'Albarán encontrado' : 'Albaranes encontrados', big: '', b: hit.map((a) => ({ t: `Abrir el albarán ${a.alb}${a.prov ? ` · ${a.prov}` : ''}${a.f ? ` · ${dmyA(a.f)}` : ''}`, acc: { a: 'alb', alb: a.alb } as Accion })) });
  void S; void h;
  return res;
}

function intencion(C: Ctx, E: Entendido): Respuesta {
  const { r, ent, frase, nota, aviso, lista, tabla, boton, copiar } = R(E.modo);
  const S = C.S, h = hoy(), D = C.D;
  const filtros = [nomN(C, E.nave), nomA(C, E.mat), nomProv(C, E.prov)];
  const ficha = (id: string): Accion => ({ a: 'ficha', id });

  if (E.modo === 'precio') {
    const mes = E.per ? E.per.d.slice(0, 7) : mesDe(h), mats = E.mat ? [E.mat] : D.aleaciones.filter((a) => !a.baja).map((a) => a.id);
    const provs = C.provs.filter((p) => D.provAlu.includes(p.id) && (!E.prov || p.id === E.prov));
    ent(`precio del aluminio · ${Mayus(nomMes(mes))}`);
    if (!provs.length) { aviso(`No encuentro ese proveedor. Los que hay: ${C.provs.filter((p) => D.provAlu.includes(p.id)).map((p) => p.nom).join(', ')}.`); return r; }
    tabla(['Proveedor', ...mats.map((m) => `${nombreAl(D, m)} €/kg`)], provs.map((p) => [p.nom, ...mats.map((m) => { const pr = precioDe(D, mes, p.id, m); return pr.v ? `${eurKg(pr.v)}${pr.m !== mes && pr.m ? ` (${nomMes(pr.m).split(' ')[0]})` : ''}` : '—'; })]), mats.map((_, i) => i + 1));
    nota('Entre paréntesis, si ese mes no tiene precio propio y se usa el del mes anterior. Se cambian en la pestaña Precios.'); return r;
  }
  if (E.modo === 'fut') {
    const P = E.per!, T = D.planEnt.filter((x) => !x.rec && x.f).filter((x) => { const [n, m] = (x.k || '').split('|'); return (!E.nave || !n || n === E.nave) && (!E.mat || !m || m === E.mat) && (!E.ext || x.o === 'B'); }).sort((a, b) => a.f.localeCompare(b.f));
    const L = T.filter((x) => x.f >= P.d && x.f <= P.h), atras = T.filter((x) => x.f < h);
    const kgF = (x: (typeof T)[number]) => { const m = (x.k || '').split('|')[1]; const M = mediaCamion(D, m || D.aleaciones[0]?.id); return M && M.fa ? Math.round((x.fa * M.kg) / M.fa) : 0; };
    const fila = (x: (typeof T)[number]) => it(x.k ? lin(C, x.k) : 'Destino por decidir', `${Mayus(diaLargo(x.f))} · ${x.o === 'B' ? 'del almacén externo (BP)' : 'camión del proveedor'}${x.p ? ` · ${nomProv(C, x.p)}` : ''}`, `${fmt(x.fa)} fardos`, kgF(x) ? `≈ ${fmt(kgF(x))} kg` : null);
    const filt = [nomN(C, E.nave), nomA(C, E.mat), E.ext ? 'del externo' : null].filter(Boolean).join(', ');
    ent('entradas planificadas', [P.t, filt]);
    const fa = L.reduce((a, x) => a + x.fa, 0), nC = L.filter((x) => x.o !== 'B').length, nB = L.length - nC;
    const queT = [nC ? `${nC}${nC === 1 ? ' camión del proveedor' : ' camiones del proveedor'}` : null, nB ? `${nB}${nB === 1 ? ' traída del externo' : ' traídas del externo'}` : null].filter(Boolean).join(' y ');
    const cuando = P.t === 'mañana' || P.t === 'pasado mañana' || P.t === 'hoy' ? `${Mayus(P.t)}, ${diaLargo(P.d)},` : Mayus(P.t);
    frase(L.length ? `${cuando} ${L.length === 1 ? 'tiene que entrar' : 'tienen que entrar'} ${queT} (${fmt(fa)} fardos)${filt ? ` · ${filt}` : ''}.` : `${cuando} no hay ninguna entrada planificada${filt ? ` (${filt})` : ''}.`);
    if (L.length) lista(L.map(fila)); else { const sig = T.find((x) => x.f > P.h); if (sig) lista([fila(sig)], 'La siguiente'); }
    if (atras.length) aviso(`Hay ${atras.length}${atras.length === 1 ? ' entrada planificada' : ' entradas planificadas'} para días que ya han pasado y no se han apuntado como recibidas (${atras.map((x) => dmy(x.f)).join(', ')}). Revísalas en Plan.`);
    nota('Sale lo que hay colocado en el calendario de la pestaña Plan.'); boton('Abrir el Plan', { a: 'ir', tab: 'plan' }); return r;
  }
  if (E.modo === 'dias') {
    const { B } = bloques(D), d30 = sumarDias(h, -30);
    const Cm = D.movs.filter((x) => x.t === 'C' && x.f && x.f >= d30 && x.f <= h), dd = new Set(Cm.map((x) => x.f)).size || 1, c30: Record<string, number> = {};
    Cm.forEach((x) => { const l = D.lotes.find((z) => z.id === x.o); if (!l) return; const k = key(l.nave, l.material); c30[k] = (c30[k] || 0) + (typeof x.fa === 'number' ? x.fa : 0); });
    const pend: Record<string, number> = {}; D.planEnt.forEach((x) => { if (!x.rec && x.k && x.f && x.o !== 'B') pend[x.k] = (pend[x.k] || 0) + x.fa; });
    const ks = Object.keys(B).filter((k) => { const b = B[k]; return (!E.nave || b.nave === E.nave) && (!E.mat || b.mat === E.mat) && (b.fa > 0 || c30[k] || pend[k]); });
    const dTx = (n: number | null) => (n == null ? '—' : n < 1 ? 'menos de 1 día' : `≈ ${fmt(n)}${Math.round(n) === 1 ? ' día' : ' días'}`);
    ent('para cuántos días hay', [[nomN(C, E.nave), nomA(C, E.mat)].filter(Boolean).join(' · ') || (E.soloCobre ? 'granalla de cobre' : 'todas las líneas')]);
    if (!E.soloCobre) {
      if (!ks.length) aviso('No hay material ni consumo en esa línea.');
      const F = ks.map((k) => { const b = B[k], dia = c30[k] ? c30[k] / dd : 0; return { k, b, dia, dN: dia ? b.faN / dia : null, dT: dia ? b.fa / dia : null, dP: dia && pend[k] ? (b.fa + pend[k]) / dia : null }; })
        .sort((a, b) => (a.dN ?? 1e9) - (b.dN ?? 1e9));
      if (F.length && F[0].dN != null) { const f0 = F[0]; frase(`${F.length > 1 ? `La que menos aguanta es ${lin(C, f0.k)}: ` : `${lin(C, f0.k)}: `}${dTx(f0.dN)} con lo que hay en la nave${f0.b.faE > 0 ? ` y ${dTx(f0.dT).replace('≈ ', '')} contando el externo` : ''}.`); }
      lista(F.map((x) => it(lin(C, x.k), [`${fmt(x.b.faN)} fardos en la nave${x.b.faE > 0 ? ` · ${fmt(x.b.faE)} en el externo` : ''} · gasta ${x.dia ? `${f1(x.dia)} fardos al día` : 'nada en 30 días'}`,
        x.dT != null && x.b.faE > 0 ? `Contando el externo: ${dTx(x.dT)}` : null, x.dP != null ? `Con los camiones planificados (+${fmt(pend[x.k])} fardos): ${dTx(x.dP)}` : null,
        x.b.medio > 0 ? `Con la media de siempre (Stock): ${dTx(x.b.faN / x.b.medio)} en nave` : null], x.dN == null ? '—' : x.dN < 1 ? '<1' : fmt(x.dN), 'días en nave')));
    }
    if (E.cobre) {
      const gk = granallaKg(D), G = D.movs.filter((x) => x.t === 'G' && !x.aj && x.f && x.f >= d30 && x.f <= h && typeof x.kg === 'number' && x.kg < 0), gg = G.reduce((a, x) => a - (x.kg ?? 0), 0), dia = G.length ? gg / dd : 0;
      frase(`Granalla de cobre: ${fmt(gk)} kg${dia ? `, para ${dTx(gk / dia).replace('≈ ', 'unos ')} (gasta unos ${fmt(dia)} kg al día).` : '. No hay consumo apuntado en los últimos 30 días.'}`);
    }
    nota(`Días de trabajo, al ritmo de los últimos 30 días: fardos gastados entre los ${dd} días con consumo. Los camiones planificados son los del calendario de Plan que aún no se han recibido; las traídas del externo no suman porque ese material ya está contado.`);
    return r;
  }
  if (E.modo === 'revisar') {
    ent('todo lo que hay que revisar'); const { B } = bloques(D), hu = huecos(D), sa = sinAlbaran(D);
    const neg = D.lotes.filter((l) => S[l.id] && (S[l.id].fa < 0 || S[l.id].kg < -1)), bajo = Object.keys(B).filter((k) => { const e = estado(B[k], minimoDe(D, B[k].nave, B[k].mat))[0]; return e === 'bad' || e === 'warn'; });
    const atras = D.planEnt.filter((x) => !x.rec && x.f && x.f < h), nH = hu.reduce((a, d) => a + d.falta.length, 0);
    const L: [number, string, string, string][] = [[nH, nH === 1 ? 'relevo sin apuntar' : 'relevos sin apuntar', 'relevos sin apuntar en los últimos 14 días', 'huecos'],
      [sa.length, sa.length === 1 ? 'entrada sin albarán' : 'entradas sin albarán', 'entradas por completar', 'sin albarán'], [bajo.length, bajo.length === 1 ? 'línea bajo o cerca del mínimo' : 'líneas bajo o cerca del mínimo', 'líneas bajo o cerca del mínimo', 'mínimos'],
      [neg.length, neg.length === 1 ? 'colada en negativo' : 'coladas en negativo', 'coladas en negativo', 'negativo'], [atras.length, 'entradas planificadas de días pasados sin recibir', 'entradas planificadas sin recibir de días pasados', 'qué camiones tienen que entrar hoy']];
    const malos = L.filter((x) => x[0] > 0);
    frase(malos.length ? `Hay ${malos.length}${malos.length === 1 ? ' cosa' : ' cosas'} que revisar.` : 'Todo en orden: no hay huecos, entradas sin albarán, mínimos, negativos ni camiones atrasados.');
    lista(L.map((x) => it(`${x[0] ? `${x[0]} ` : 'Sin '}${x[0] ? x[1] : x[2]}`, x[0] ? 'Toca para verlo' : null, x[0] ? '⚠' : '✓', null, x[0] ? { a: 'pon', q: x[3] } : undefined))); return r;
  }
  if (E.modo === 'negativo') {
    ent('coladas y líneas en negativo'); const { B } = bloques(D), neg = D.lotes.filter((l) => S[l.id] && (S[l.id].fa < 0 || S[l.id].kg < -1)), ln = Object.keys(B).filter((k) => B[k].fa < 0 || B[k].kg < 0);
    frase(neg.length || ln.length ? `Hay ${neg.length}${neg.length === 1 ? ' colada' : ' coladas'} en negativo${ln.length ? ` y ${ln.length}${ln.length === 1 ? ' línea' : ' líneas'} (${ln.map((k) => lin(C, k)).join(', ')})` : ''}.` : 'No hay nada en negativo.');
    if (neg.length) { lista(neg.map((l) => it(l.nombre, [`${nombreLinea(D, l.nave, l.material)} · ${l.donde === 'externo' ? 'externo' : 'nave'}`, 'Toca para ver su historia y corregirla'], `${fmt(S[l.id].fa)} fardos`, `${fmt(S[l.id].kg)} kg`, ficha(l.id))), 'Coladas en negativo');
      nota('Suele ser un consumo apuntado en la colada equivocada o una entrada sin apuntar. Un recuento (pestaña Lotes) lo deja bien.'); }
    return r;
  }
  if (E.modo === 'huecos') {
    const P = E.per, hu = huecos(D).filter((d) => !P || (d.f >= P.d && d.f <= P.h)).map((d) => ({ ...d, falta: d.falta.filter((x) => !E.nave || x.n === E.nave) })).filter((d) => d.falta.length);
    ent('relevos sin apuntar', [P ? P.t : 'últimos 14 días', nomN(C, E.nave)]); const n = hu.reduce((a, d) => a + d.falta.length, 0);
    frase(n ? `Faltan por apuntar ${n}${n === 1 ? ' relevo' : ' relevos'} en ${hu.length}${hu.length === 1 ? ' día.' : ' días.'}` : `No falta ningún relevo por apuntar${P ? ` ${perTxt(P)}` : ' en los últimos 14 días'}.`);
    if (n) { lista(hu.slice().reverse().map((d) => it(Mayus(diaLargo(d.f)), d.falta.map((x) => `${x.g ? 'Granalla de cobre' : 'Aluminio'} · ${nombreNave(D, x.n)} · ${nombreTurno(D, x.t)}`)))); boton('Apuntar en Consumo', { a: 'ir', tab: 'consumo', v: 'huecos' }); }
    nota('No cuentan los relevos marcados como paro ni los días sin trabajo del calendario. Si un relevo no se trabajó, márcalo como paro en Stock › Falta por apuntar.'); return r;
  }
  if (E.modo === 'sinalb') {
    const L = sinAlbaran(D); ent('entradas sin albarán');
    frase(L.length ? `Hay ${L.length}${L.length === 1 ? ' entrada' : ' entradas'} metidas sin albarán, con los kilos estimados.` : 'No hay ninguna entrada pendiente de completar.');
    if (L.length) { lista(L.map((x) => { const l = D.lotes.find((z) => z.id === x.d)!; return it(l.nombre, [`${diaLargo(x.f)} · ${nombreLinea(D, l.nave, l.material)}`, `${l.proveedor || 'Sin proveedor'} · ${fmt(x.fa)} fardos`], `≈ ${fmt(x.kg)} kg`, 'estimados', ficha(l.id)); }));
      boton('Completarlas en Entrada', { a: 'ir', tab: 'entrada' }); }
    return r;
  }
  if (E.modo === 'minimo') {
    const { B } = bloques(D), ks = lineasDe(C, E).filter((k) => B[k] && (B[k].fa > 0 || minimoDe(D, B[k].nave, B[k].mat) > 0)); ent('mínimos', [nomN(C, E.nave), nomA(C, E.mat)]);
    const est = ks.map((k) => { const m = minimoDe(D, B[k].nave, B[k].mat); return { k, e: estado(B[k], m), b: B[k], m }; }), mal = est.filter((x) => x.e[0] === 'bad'), cerca = est.filter((x) => x.e[0] === 'warn');
    frase(mal.length ? `Bajo mínimo: ${mal.map((x) => `${lin(C, x.k)} (${fmt(x.b.faN)} de ${fmt(x.m)} fardos)`).join(', ')}.` : cerca.length ? `Nada bajo mínimo, pero cerca: ${cerca.map((x) => lin(C, x.k)).join(', ')}.` : 'Ninguna línea está bajo mínimo ni cerca.');
    lista(est.map((x) => it(lin(C, x.k), [x.m ? `Mínimo ${fmt(x.m)} fardos en nave` : 'Sin mínimo puesto', x.e[1]], `${fmt(x.b.faN)} fardos`, `en nave · ${x.e[0] === 'bad' ? '⚠ bajo' : x.e[0] === 'warn' ? 'cerca' : 'bien'}`)));
    nota('Los mínimos se cambian en Stock › Mínimos.'); return r;
  }
  if (E.modo === 'valor') {
    const mes = mesDe(h), ext = /\bexterno\b/.test(E.q); let tot = 0, sin = 0; const G: Record<string, { v: number; kg: number }> = {};
    D.lotes.forEach((l) => { const s = S[l.id]; if (!s || !(s.kg > 0)) return; if (E.nave && l.nave !== E.nave) return; if (E.mat && l.material !== E.mat) return; if (E.prov && l.proveedor_id !== E.prov) return; if (ext && l.donde !== 'externo') return;
      const p = precioDe(D, mes, l.proveedor_id, l.material).v || precioMedio(D, mes, l.material).v; if (!p) { sin += s.kg; return; } const v = (s.kg * p) / 1000; tot += v;
      const k = `${nombreLinea(D, l.nave, l.material)}${l.donde === 'externo' ? ' · externo' : ' · en nave'}`; const g = (G[k] ??= { v: 0, kg: 0 }); g.v += v; g.kg += s.kg; });
    ent('valor del stock', [...filtros, ext ? 'externo' : null]); frase(`Lo que hay vale unos ${eurE(tot)} a los precios de ${nomMes(mes)}.`);
    lista(Object.entries(G).sort((a, b) => b[1].v - a[1].v).map(([k, g]) => it(k, `${fmt(g.kg)} kg`, eurE(g.v))));
    nota(`Cada colada a su precio de proveedor del mes (si no lo tiene, la media del mes).${sin ? ` Sin precio: ${fmt(sin)} kg, que no se han contado.` : ''}`); return r;
  }
  if (E.modo === 'barato') {
    const mes = mesDe(h), mats = E.mat ? [E.mat] : D.aleaciones.filter((a) => !a.baja).map((a) => a.id), blo: string[] = [], provs = C.provs.filter((p) => D.provAlu.includes(p.id)); ent(`precios de ${nomMes(mes)}`);
    const sub = E.sup === 'car';
    mats.forEach((m) => { const L = provs.map((p) => ({ p, pr: precioDe(D, mes, p.id, m) })).filter((x) => x.pr.v > 0).sort((a, b) => (sub ? b.pr.v - a.pr.v : a.pr.v - b.pr.v)); if (!L.length) return;
      blo.push(`${nombreAl(D, m)}: ${sub ? 'el más caro es' : 'el más barato es'} ${L[0].p.nom} (${eurKg(L[0].pr.v)} €/kg)${L[1] ? `, luego ${L[1].p.nom} (${eurKg(L[1].pr.v)})` : ''}`);
      lista(L.map((x, i) => it(x.p.nom, i ? `+${eurKg(Math.abs(x.pr.v - L[0].pr.v))} €/kg que ${L[0].p.nom}` : sub ? 'el más caro' : 'el más barato', `${eurKg(x.pr.v)} €/kg`, x.pr.m && x.pr.m !== mes ? `precio de ${nomMes(x.pr.m)}` : null)), nombreAl(D, m)); });
    if (!blo.length) { frase(`No hay precios puestos para ${nomMes(mes)}. Se meten en la pestaña Precios.`); return r; }
    r.bloques.unshift({ k: 'frase', t: `${blo.join('. ')}.` });
    const m0 = mats[0], P0 = provs.map((p) => precioDe(D, mes, p.id, m0).v).filter((v) => v > 0).sort((a, b) => a - b);
    if (P0.length > 1) nota(`Entre el más barato y el más caro de ${nombreAl(D, m0)} hay unos ${eurE(((P0[P0.length - 1] - P0[0]) * KG_CAM) / 1000)} por camión de ${fmt(KG_CAM / 1000)} t.`);
    return r;
  }
  if (E.modo === 'coste') {
    const P = E.per || { d: `${mesDe(h)}-01`, h, t: 'este mes' }; let tot = 0, kgT = 0, sin = 0; const G: Record<string, { v: number; kg: number }> = {};
    D.movs.filter((x) => x.t === 'C' && x.f && x.f >= P.d && x.f <= P.h).forEach((x) => {
      const l = D.lotes.find((z) => z.id === x.o), nv = l ? l.nave : x.nv, ml = l ? l.material : x.ml; if (!nv || !ml) return; if (E.nave && nv !== E.nave) return; if (E.mat && ml !== E.mat) return;
      const kg = Math.abs(kgAp(x, S)), p = precioMedio(D, x.f.slice(0, 7), ml).v; if (!p) { sin += kg; return; } const v = (kg * p) / 1000; tot += v; kgT += kg;
      const k = nombreLinea(D, nv, ml); const g = (G[k] ??= { v: 0, kg: 0 }); g.v += v; g.kg += kg; });
    ent('coste del aluminio consumido', [P.t, nomN(C, E.nave), nomA(C, E.mat)]);
    frase(`${Mayus(perTxt(P))} el aluminio consumido${E.nave ? ` en ${nombreNave(D, E.nave)}` : ''}${E.mat ? ` de ${nombreAl(D, E.mat)}` : ''} ha costado unos ${eurE(tot)} (${fmt(kgT)} kg${kgT ? `, ${eurKg((tot / kgT) * 1000)} €/kg de media` : ''}).`);
    if (Object.keys(G).length) lista(Object.entries(G).sort((a, b) => b[1].v - a[1].v).map(([k, g]) => it(k, `${fmt(g.kg)} kg · ${tot ? Math.round((g.v / tot) * 100) : 0} %`, eurE(g.v))), 'Por línea');
    nota(`Se valora como en el cierre: cada mes al precio medio de lo que entró ese mes (si no entró nada, la media de la tarifa).${sin ? ` ${fmt(sin)} kg sin precio no se han contado.` : ''}`); return r;
  }
  if (E.modo === 'peso') {
    const G: Record<string, { p: string; m: string; kg: number; fa: number; n: number }> = {};
    D.movs.forEach((x) => { if (x.t !== 'E' || x.h || x.extra?.ke || x.sa || !((x.fa ?? 0) > 0) || !((x.kg ?? 0) > 0)) return; const l = D.lotes.find((z) => z.id === x.d); if (!l) return;
      if (E.mat && l.material !== E.mat) return; const pid = l.proveedor_id || x.p || ''; if (E.prov && pid !== E.prov) return; const p = nomProv(C, pid) || 'Sin proveedor';
      const k = `${p}|${l.material}`; const g = (G[k] ??= { p, m: l.material, kg: 0, fa: 0, n: 0 }); g.kg += x.kg!; g.fa += x.fa!; g.n++; });
    const L = Object.values(G).sort((a, b) => b.kg / b.fa - a.kg / a.fa); ent('peso de los fardos', [nomProv(C, E.prov), nomA(C, E.mat)]);
    if (!L.length) { frase('No hay entradas con kilos y fardos para calcularlo.'); return r; }
    if (L.length === 1) frase(`Un fardo de ${L[0].p} (${nombreAl(D, L[0].m)}) pesa de media ${fmt(L[0].kg / L[0].fa)} kg, según ${L[0].n}${L[0].n === 1 ? ' entrada.' : ' entradas.'}`);
    else { const mx = L[0], mn = L[L.length - 1]; frase(`Los fardos más pesados son los de ${mx.p} (${fmt(mx.kg / mx.fa)} kg) y los más ligeros los de ${mn.p} (${fmt(mn.kg / mn.fa)} kg).`); }
    lista(L.map((g) => it(`${g.p} · ${nombreAl(D, g.m)}`, `${g.n}${g.n === 1 ? ' entrada' : ' entradas'} · ${fmt(g.fa)} fardos · ${fmt(g.kg / g.n)} kg por camión`, `${fmt(g.kg / g.fa)} kg`, 'por fardo')));
    nota('Solo entradas con albarán (kilos reales), sin las de kilos estimados.'); return r;
  }
  if (E.modo === 'comp') {
    const tipo = E.tipo as 'C' | 'E';
    const sum = (d: string, hh: string) => { const o: Record<string, { kg: number; fa: number }> = {}; let tot = 0, fa = 0; const dias = new Set<string>();
      D.movs.forEach((x) => { if (x.t !== tipo || !x.f || x.f < d || x.f > hh) return; const l = D.lotes.find((z) => z.id === (x.o || x.d)), nv = l ? l.nave : x.nv, ml = l ? l.material : x.ml; if (!nv || !ml) return;
        if (E.nave && nv !== E.nave) return; if (E.mat && ml !== E.mat) return; const kg = Math.abs(kgAp(x, S)), k = nombreLinea(D, nv, ml); o[k] ??= { kg: 0, fa: 0 }; o[k].kg += kg; o[k].fa += x.fa || 0; tot += kg; fa += x.fa || 0; dias.add(x.f); });
      return { o, tot, fa, dias: dias.size }; };
    let P1 = periodo(C, E.q) as Per | null, P0: Per;
    if (E.sem && !P1) P1 = { d: sumarDias(h, -((new Date().getDay() + 6) % 7)), h, t: 'esta semana' };
    if (!P1) P1 = { d: `${mesDe(h)}-01`, h, t: 'este mes' };
    const len = Math.round((new Date(P1.h).getTime() - new Date(P1.d).getTime()) / 864e5);
    if (/^\d{4}-\d\d-01$/.test(P1.d) && !E.sem) { const y = +P1.d.slice(0, 4), m = +P1.d.slice(5, 7), a = m === 1 ? y - 1 : y, b = m === 1 ? 12 : m - 1, mm = `${a}-${String(b).padStart(2, '0')}`; P0 = { d: `${mm}-01`, h: finDeMes(mm), t: Mayus(nomMes(mm)) }; }
    else P0 = { d: sumarDias(P1.d, -len - 1), h: sumarDias(P1.d, -1), t: E.sem ? 'la semana pasada' : 'el periodo anterior' };
    const A = sum(P1.d, P1.h), Bp = sum(P0.d, P0.h), tN = tipo === 'E' ? 'entrado' : 'consumido', m1 = A.dias ? A.tot / A.dias : 0, m0 = Bp.dias ? Bp.tot / Bp.dias : 0, cm = pc(m1, m0);
    ent(`${tipo === 'E' ? 'entradas' : 'consumo'}: ${P1.t} frente a ${P0.t.toLowerCase()}`, [nomN(C, E.nave), nomA(C, E.mat)]);
    frase(`${Mayus(P1.t)} se ha${tipo === 'E' ? 'n ' : ' '}${tN} ${fmt(A.tot)} kg y ${P0.t.toLowerCase()} ${fmt(Bp.tot)} kg.${tipo === 'C' && cm != null ? ` Por día de trabajo, ${fmt(m1)} kg frente a ${fmt(m0)} kg: ${cm > 0 ? `un ${cm} % más.` : cm < 0 ? `un ${-cm} % menos.` : 'lo mismo.'}` : ''}`);
    const ks = [...new Set([...Object.keys(A.o), ...Object.keys(Bp.o)])].sort();
    tabla(['Línea', Mayus(P1.t), P0.t, tipo === 'C' ? 'Por día ahora' : 'Fardos ahora', tipo === 'C' ? 'Por día antes' : 'Fardos antes', 'Cambio'], ks.map((k) => {
      const a = A.o[k] || { kg: 0, fa: 0 }, b = Bp.o[k] || { kg: 0, fa: 0 }, x = tipo === 'C' ? (A.dias ? a.kg / A.dias : 0) : a.fa, y = tipo === 'C' ? (Bp.dias ? b.kg / Bp.dias : 0) : b.fa, c = pc(x, y);
      return [k, `${fmt(a.kg)} kg`, `${fmt(b.kg)} kg`, fmt(x), fmt(y), c == null ? '—' : `${c > 0 ? '+' : ''}${c} %`]; }), [1, 2, 3, 4, 5], 'Por línea');
    if (tipo === 'C') nota(`Por día = kilos entre los días con consumo apuntado (${A.dias} ahora, ${Bp.dias} antes). Así se puede comparar un mes a medias con uno entero.`); return r;
  }
  if (E.modo === 'finmes') {
    const fin = finDeMes(mesDe(h)), SM = simLineas(C, fin), ks = lineasDe(C, E).filter((k) => SM[k] && (SM[k].b.fa > 0 || SM[k].dia > 0 || SM[k].pend.length));
    ent(`stock a final de mes (${dmyA(fin)})`, [nomN(C, E.nave), nomA(C, E.mat)]);
    const X = ks.map((k) => { const s = SM[k], u = s.dias[s.dias.length - 1] || { faN: s.b.faN, faE: s.b.faE }; return { k, s, u, bajo: s.dias.find((x) => s.min && x.faN < s.min), cero: s.dias.find((x) => x.faN <= 0 && x.g > 0) }; });
    const malos = X.filter((x) => x.cero || x.bajo);
    frase(malos.length ? `A final de mes ${malos.map((x) => `${lin(C, x.k)}${x.cero ? ` se queda sin material ${elDia(x.cero.f)}` : ` baja del mínimo ${elDia(x.bajo!.f)}`}`).join('; ')}.` : 'Con lo planificado, todas las líneas llegan a final de mes por encima del mínimo.');
    lista(X.map((x) => { const en = x.s.pend.filter((p) => p.f <= fin && p.o !== 'B').reduce((a, p) => a + p.fa, 0);
      return it(lin(C, x.k), [`Ahora ${fmt(x.s.b.faN)} en nave${x.s.b.faE ? ` + ${fmt(x.s.b.faE)} en externo` : ''}`, `Gasta ≈ ${fmt(x.s.dia)} fardos al día${en ? ` · entran ${fmt(en)} planificados` : ''}`, x.s.min ? `Mínimo ${fmt(x.s.min)}` : null],
        `${fmt(x.u.faN)} fardos`, `en nave el ${dmy(fin)}${x.u.faE ? ` · ${fmt(x.u.faE)} externo` : ''}`); }));
    nota('Previsión con el gasto de ahora (máquinas en marcha) y los relevos del calendario, sumando las entradas planificadas del Plan que aún no se han recibido.'); boton('Abrir el Plan', { a: 'ir', tab: 'plan' }); return r;
  }
  if (E.modo === 'pedir') {
    const SM = simLineas(C, sumarDias(h, 60)), ks = lineasDe(C, E).filter((k) => SM[k]?.dia > 0); ent('cuándo hace falta camión', [nomN(C, E.nave), nomA(C, E.mat)]);
    const X = ks.map((k) => { const s = SM[k], bajo = s.dias.find((x) => x.faN < (s.min || 0.001)), cero = s.dias.find((x) => x.faN <= 0 && x.g > 0); let tope: string | null = null;
      if (bajo) { let f = diaAntes(bajo.f); for (let n = 0; n < 10 && f >= h; n++) { if (diaDescarga(C, f)) { tope = f; break; } f = diaAntes(f); } } return { k, s, bajo, cero, tope }; })
      .sort((a, b) => ((a.bajo ? a.bajo.f : '9') < (b.bajo ? b.bajo.f : '9') ? -1 : 1));
    const r0 = X.find((x) => x.bajo);
    frase(!r0 ? 'Con lo que hay y lo planificado no hace falta ningún camión en los próximos 60 días.'
      : `${lin(C, r0.k)} es la primera que lo necesita: baja ${r0.s.min ? `del mínimo (${fmt(r0.s.min)} fardos)` : 'a cero'} ${elDia(r0.bajo!.f)}${r0.tope ? `. El camión tendría que descargar como tarde ${elDia(r0.tope)}.` : r0.bajo!.f <= h ? ': hace falta cuanto antes.' : '.'}`);
    lista(X.map((x) => it(lin(C, x.k), [x.bajo ? `${x.s.min ? 'Baja del mínimo el ' : 'Se acaba el '}${diaLargo(x.bajo.f)}` : 'Aguanta más de 60 días', x.tope ? `Descargar como tarde el ${diaLargo(x.tope)}` : null,
      x.cero && x.bajo && x.cero.f !== x.bajo.f ? `Sin material el ${diaLargo(x.cero.f)}` : null, x.s.pend.length ? `Ya cuenta ${x.s.pend.length}${x.s.pend.length === 1 ? ' entrada planificada' : ' entradas planificadas'}` : 'Sin entradas planificadas',
      x.bajo && x.s.b.faE > 0 ? `En el externo hay ${fmt(x.s.b.faE)} fardos: puedes subir una BP en vez de pedir camión` : null], x.bajo ? dmy(x.bajo.f) : '—', x.bajo ? 'baja del mínimo' : '')));
    nota('Los días sin descarga (reglas del plan) y los días sin trabajo no cuentan para descargar. Se cuentan las entradas que ya hay en el Plan; si pides un camión, colócalo allí y esto se recalcula.'); boton('Abrir el Plan', { a: 'ir', tab: 'plan' }); return r;
  }
  if (E.modo === 'camq') {
    const mes = mesDe(h), ents = entradasMes(D, mes).filter((x) => !x.r.h);
    const col = D.planEnt.filter((x) => x.f.startsWith(mes) && !x.rec && x.o !== 'B' && x.f >= h).length;
    const L = D.planCam.filter((c) => c.mes === mes && (!E.prov || c.p === E.prov) && (!E.mat || c.m === E.mat)).map((c) => { const ll = ents.filter((x) => x.prov === c.p && x.mat === c.m).length; return { c, ll, q: Math.max(0, (c.n || 0) - ll) }; });
    ent(`camiones contratados de ${nomMes(mes)}`, [nomProv(C, E.prov), nomA(C, E.mat)]);
    if (!L.length) { frase(`No hay camiones contratados apuntados${E.prov ? ` de ${nomProv(C, E.prov)}` : ''} para ${nomMes(mes)}. Se apuntan en la pestaña Plan.`); return r; }
    const tq = L.reduce((a, x) => a + x.q, 0), tn = L.reduce((a, x) => a + (x.c.n || 0), 0);
    frase(`Quedan por traer ${tq}${tq === 1 ? ' camión' : ' camiones'} de ${tn} contratados${E.prov ? ` de ${nomProv(C, E.prov)}` : ''} este mes.${!E.prov && col ? ` En el calendario hay ${col} colocados de aquí a fin de mes.` : ''}`);
    lista(L.map((x) => it(`${nomProv(C, x.c.p)} · ${nombreAl(D, x.c.m)}`, `Contratados ${x.c.n} · han entrado ${x.ll}`, String(x.q), x.q === 1 ? 'queda' : 'quedan')));
    nota('«Han entrado» cuenta las entradas del mes de ese proveedor y aleación.'); return r;
  }
  if (E.modo === 'fifo') {
    ent('qué colada toca gastar', [nomN(C, E.nave), nomA(C, E.mat)]);
    const X = lineasDe(C, E).map((k) => { const [n, m] = k.split('|'); return { k, L: fifoLista(D, n, m, S) }; }).filter((x) => x.L.length);
    if (!X.length) { frase(`No hay coladas con stock en la nave${E.nave ? ` en ${nombreNave(D, E.nave)}` : ''}.`); return r; }
    frase(`${X.map((x) => `${lin(C, x.k)}: ${x.L[0].nombre}`).join(' · ')}.`);
    X.forEach((x) => lista(x.L.slice(0, 4).map((l, i) => it(`${i ? `${i + 1}ª · ` : 'Toca ahora · '}${l.nombre}`, [`Entró el ${l.entrada ? dmyA(l.entrada) : '—'}${l.proveedor ? ` · ${l.proveedor}` : ''}`], `${fmt(S[l.id].fa)} fardos`, `${fmt(S[l.id].kg)} kg`, ficha(l.id))),
      lin(C, x.k), `${x.L.length}${x.L.length === 1 ? ' colada en nave' : ' coladas en nave'}`));
    nota('Orden de entrada: primero la más antigua que hay en la nave (las del externo no cuentan hasta que se suben).'); return r;
  }
  if (E.modo === 'antig') {
    const dd = (f: string) => Math.round((new Date(h).getTime() - new Date(f).getTime()) / 864e5);
    const entExt = (l: Lote) => D.movs.filter((x) => x.t === 'T' && x.d === l.id && x.o !== l.id).map((x) => x.f).sort().pop() || l.entrada;
    const lote = E.lote as Lote | null;
    if (lote) { const l = lote, s = S[l.id], ex = l.donde === 'externo', f = ex ? entExt(l) : l.entrada; ent('antigüedad de la colada', [l.nombre]);
      frase(`La colada ${l.nombre}${ex ? ` lleva ${fmt(f ? dd(f) : 0)} días en el almacén externo` : ` está en ${nombreNave(D, l.nave)}${f ? `; entró hace ${fmt(dd(f))} días` : ''}`}${f ? ` (desde el ${diaLargo(f)})` : ''}. Le quedan ${fmt(s ? s.fa : 0)} fardos.`);
      boton('Ver la colada', ficha(l.id)); return r; }
    const L = D.lotes.filter((l) => S[l.id] && S[l.id].fa > 0 && (!E.ext || l.donde === 'externo') && (!E.nave || l.nave === E.nave) && (!E.mat || l.material === E.mat) && (!E.prov || l.proveedor_id === E.prov))
      .map((l) => ({ l, f: l.donde === 'externo' ? entExt(l) : l.entrada })).filter((x) => x.f).sort((a, b) => a.f!.localeCompare(b.f!));
    ent(`coladas más antiguas${E.ext ? ' del externo' : ''}`, filtros);
    if (!L.length) { frase('No hay coladas con stock que cumplan eso.'); return r; }
    frase(`La más antigua es ${L[0].l.nombre}: lleva ${fmt(dd(L[0].f!))} días${L[0].l.donde === 'externo' ? ' en el externo' : ` en ${nombreNave(D, L[0].l.nave)}`}.`);
    lista(L.slice(0, 20).map((x) => it(x.l.nombre, [`${nombreLinea(D, x.l.nave, x.l.material)} · ${x.l.donde === 'externo' ? 'externo' : 'nave'}${x.l.proveedor ? ` · ${x.l.proveedor}` : ''}`, `Desde el ${dmyA(x.f!)}`], `${fmt(dd(x.f!))} días`, `${fmt(S[x.l.id].fa)} fardos`, ficha(x.l.id)))); return r;
  }
  if (E.modo === 'maq') {
    if (!primerEvMaq(D)) { frase('Todavía no hay estado de máquinas apuntado. Se apunta en Stock › Máquinas.'); return r; }
    const tx = (x: { on: boolean; al: string | null; cu: boolean }) => (x.on ? `en marcha · ${nombreAl(D, x.al)}${x.cu ? ' · con cobre' : ''}` : 'parada');
    const cod = (id: string) => D.maquinas.find((m) => m.id === id)?.codigo ?? '?';
    const mq = E.maq as string | null;
    if (mq && !/\b(cuantas|cuales|que maquinas)\b/.test(E.q)) {
      const ev = maqEventos(D).filter((e) => e.m === mq).slice().reverse(), st = estadoMaq(D, h)[mq]; ent('máquina', [cod(mq)]);
      frase(`${cod(mq)} (${nombreNave(D, st.nave)}) está ahora ${tx(st)}.${ev[0] ? ` Último cambio: ${diaLargo(ev[0].f)}, relevo de ${nombreTurno(D, ev[0].u).toLowerCase()}.` : ` No tiene cambios apuntados: cuenta en marcha con ${nombreAl(D, D.aleaciones.find((a) => !a.baja)?.id)}.`}`);
      if (ev.length) lista(ev.slice(0, 15).map((e) => it(Mayus(diaLargo(e.f)), `Relevo de ${nombreTurno(D, e.u).toLowerCase()}`, tx({ on: e.on, al: e.al, cu: e.cu }))), 'Cambios apuntados');
      return r;
    }
    const f = E.f as string, u = (E.u as string | null) || (f === h ? turnoAhora(D) : null), st = estadoMaq(D, f, u ?? undefined), naves = E.nave ? [E.nave] : D.naves.map((n) => n.id);
    const cuando = `${f === h ? 'Ahora' : Mayus(diaLargo(f))}${u && f !== h ? `, relevo de ${nombreTurno(D, u).toLowerCase()}` : ''}`;
    ent('máquinas', [f === h ? 'ahora' : dmyA(f), u && f !== h ? nombreTurno(D, u) : null, nomN(C, E.nave)]);
    const que = E.que as string | null, fil = (x: { on: boolean; cu: boolean; al: string | null }) => (que === 'paradas' ? !x.on : que === 'cobre' ? x.on && x.cu : que === 'al' ? x.on && x.al === E.mat : que === 'marcha' ? x.on : true);
    const ms = (n: string) => D.maquinas.filter((m) => m.nave === n).map((m) => ({ m: m.id, ...st[m.id] }));
    const fr = naves.map((n) => { const c = cuentaMaq(D, st, n), L = ms(n).filter(fil), nn = nombreNave(D, n), tot = D.maquinas.filter((m) => m.nave === n).length;
      if (que === 'paradas') return `${nn}: ${L.length ? `${L.length}${L.length === 1 ? ' parada (' : ' paradas ('}${L.map((x) => cod(x.m)).join(', ')})` : 'ninguna parada'}`;
      if (que === 'cobre') return `${nn}: ${L.length ? `${L.length} con cobre (${L.map((x) => cod(x.m)).join(', ')})` : 'ninguna con cobre'}`;
      if (que === 'al') return `${nn}: ${L.length ? `${L.length} con ${nombreAl(D, E.mat)} (${L.map((x) => cod(x.m)).join(', ')})` : `ninguna con ${nombreAl(D, E.mat)}`}`;
      return `${nn}: ${c.on} en marcha (${Object.entries(c.al).map(([a, k]) => `${k} ${nombreAl(D, a)}`).join(', ') || 'sin aleación'}, ${c.c} con cobre) y ${tot - c.on}${tot - c.on === 1 ? ' parada' : ' paradas'}`; });
    frase(`${cuando}. ${fr.join('. ')}.`);
    naves.forEach((n) => lista(ms(n).filter(fil).map((x) => it(cod(x.m), x.on ? `${nombreAl(D, x.al)}${x.cu ? ' · con cobre' : ''}` : 'Parada', x.on ? '●' : '○', x.on ? 'en marcha' : 'parada', { a: 'pon', q: `cómo está la ${cod(x.m)}` })), nombreNave(D, n)));
    nota('Sale del estado de máquinas que se apunta en Stock › Máquinas. Toca una máquina para ver sus cambios.'); return r;
  }
  return intencion2r(C, E, { r, ent, frase, nota, aviso, lista, tabla, boton, copiar });
}

type Herr = ReturnType<typeof R>;
function intencion2r(C: Ctx, E: Entendido, H: Pick<Herr, 'r' | 'ent' | 'frase' | 'nota' | 'aviso' | 'lista' | 'tabla' | 'boton' | 'copiar'>): Respuesta {
  const { r, ent, frase, nota, lista, tabla, boton, copiar } = H;
  const D = C.D, S = C.S, h = hoy(), ficha = (id: string): Accion => ({ a: 'ficha', id });
  const consNave = (d: string, hh: string) => { const o: Record<string, number> = {}; D.movs.forEach((x) => { if (x.t !== 'C' || !x.f || x.f < d || x.f > hh) return; const l = D.lotes.find((z) => z.id === x.o); if (!l) return; o[l.nave] = (o[l.nave] || 0) + Math.abs(kgAp(x, S)); }); return o; };
  const evCarg = (n: string) => maqEventos(D).filter((e) => e.m === `CARG|${n}`);

  if (E.modo === 'cargador') {
    const ns = E.nave ? [E.nave] : D.naves.map((n) => n.id); ent('cargador de bebederos', [nomN(C, E.nave)]);
    // varios «roto» seguidos son la misma avería: cuenta desde el primero hasta que se arregla
    const tramos = (n: string) => { const L: { n: string; f: string; u: string | null; ok: { f: string } | null }[] = []; let ab: (typeof L)[number] | null = null;
      evCarg(n).forEach((e) => { if (!e.on) { if (!ab) { ab = { n, f: e.f, u: e.u, ok: null }; L.push(ab); } } else if (ab) { ab.ok = e; ab = null; } }); return L; };
    const T = ns.flatMap(tramos);
    if (!T.length) { frase(`No hay ninguna avería del cargador apuntada${E.nave ? ` en ${nombreNave(D, E.nave)}` : ''}. Se apunta en Stock › Máquinas.`); return r; }
    ns.forEach((n) => { const L = tramos(n), u = L[L.length - 1]; if (!u) { frase(`${nombreNave(D, n)}: no hay ninguna avería del cargador apuntada.`); return; }
      frase(`${nombreNave(D, n)}: el cargador se estropeó por última vez el ${diaLargo(u.f)} (${nombreTurno(D, u.u).toLowerCase()})${u.ok ? ` y se arregló el ${diaLargo(u.ok.f)}.` : ' y sigue roto.'}${L.length > 1 ? ` En total, ${L.length} veces.` : ''}`); });
    lista(T.slice().sort((a, b) => b.f.localeCompare(a.f)).map((x) => it(`${nombreNave(D, x.n)} · ${Mayus(diaLargo(x.f))}`, `Relevo de ${nombreTurno(D, x.u).toLowerCase()}${x.ok ? ` · arreglado el ${dmyA(x.ok.f)}` : ' · sigue roto'}`,
      x.ok ? `${fmt(Math.max(1, Math.round((new Date(x.ok.f).getTime() - new Date(x.f).getTime()) / 864e5)))} días` : '⚠')), 'Averías del cargador');
    nota('Sale de lo apuntado en Stock › Máquinas. Con el cargador roto se funde solo lingote y sube el consumo.'); return r;
  }
  if (E.modo === 'pedirkg') {
    const P = E.per!, SM = simLineas(C, P.h);
    const X = lineas(D).filter(([n, m]) => (!E.nave || n === E.nave) && (!E.mat || m === E.mat)).map(([n, m]) => { const k = key(n, m), s = SM[k]; if (!s) return null; const kgFa = kgFaMat(C, m);
      const hay = s.b.faN + s.b.faE, cons = s.dias.reduce((a, x) => a + x.g, 0), en = s.pend.filter((x) => x.o !== 'B' && x.f <= P.h).reduce((a, x) => a + x.fa, 0), fa = Math.max(0, Math.ceil(cons + s.min - hay - en));
      return { k, hay, cons, en, min: s.min, fa, kg: Math.round(fa * kgFa) }; }).filter((x): x is NonNullable<typeof x> => !!x && (x.hay > 0 || x.cons > 0 || x.en > 0));
    const tx = /^en /.test(P.t) ? P.t.slice(3) : P.t, kg = X.reduce((a, x) => a + x.kg, 0), fa = X.reduce((a, x) => a + x.fa, 0), cam = Math.ceil(kg / KG_CAM);
    ent(`lo que hay que pedir para ${tx}`, [nomN(C, E.nave), nomA(C, E.mat)]);
    if (!X.length) { frase('No hay material ni consumo en esa línea para calcularlo.'); return r; }
    frase(kg ? `Para ${tx} hay que pedir unos ${fmt(kg)} kg (${fmt(fa)} fardos, unos ${cam}${cam === 1 ? ' camión).' : ' camiones).'}` : `Para ${tx} no hace falta pedir más: con lo que hay y lo planificado se llega al mínimo.`);
    lista(X.map((x) => it(lin(C, x.k), [`Hay ${fmt(x.hay)} fardos (nave y externo)${x.en ? ` · entran ${fmt(x.en)} planificados` : ''}`, `Se gastarán ≈ ${fmt(x.cons)} fardos hasta el ${dmyA(P.h)}${x.min ? ` · mínimo ${fmt(x.min)}` : ''}`], x.kg ? `${fmt(x.kg)} kg` : 'Nada', x.fa ? `${fmt(x.fa)} fardos` : null)));
    nota('Gasto previsto con las máquinas en marcha y los relevos del calendario, más el mínimo de cada línea, menos lo que hay (nave y externo) y las entradas del proveedor que ya están en el Plan.'); return r;
  }
  if (E.modo === 'extcarg') {
    const L = D.lotes.filter((l) => l.donde === 'externo' && S[l.id] && S[l.id].fa > 0 && (!E.nave || l.nave === E.nave) && (!E.mat || l.material === E.mat) && (!E.prov || l.proveedor_id === E.prov));
    ent('lo que hay en el almacén externo', [nomN(C, E.nave), nomA(C, E.mat), nomProv(C, E.prov)]);
    if (!L.length) { frase(`No hay nada en el almacén externo${E.nave ? ` de ${nombreNave(D, E.nave)}` : ''}.`); return r; }
    const fa = L.reduce((a, l) => a + S[l.id].fa, 0), kg = L.reduce((a, l) => a + S[l.id].kg, 0), cg = L.reduce((a, l) => { const M = mediaCamion(D, l.material); return a + S[l.id].fa / (M && M.fa ? M.fa : FA_CAM); }, 0);
    frase(`En el externo${E.nave ? ` de ${nombreNave(D, E.nave)}` : ''} hay unas ${f1(cg)} cargas: ${fmt(fa)} fardos (${fmt(kg)} kg) en ${L.length}${L.length === 1 ? ' colada.' : ' coladas.'}`);
    lista(L.slice().sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '')).map((l) => it(l.nombre, `${nombreLinea(D, l.nave, l.material)}${l.proveedor ? ` · ${l.proveedor}` : ''}`, `${fmt(S[l.id].fa)} f`, `${fmt(S[l.id].kg)} kg`, ficha(l.id))));
    nota('Una carga son los fardos de un camión de media de esa aleación.'); return r;
  }
  if (E.modo === 'albs') {
    const P = E.per, tok = E.tok as string | undefined, ents = D.movs.filter((x) => x.t === 'E' && x.a);
    const L = Object.values(albaranes(C)).filter((a) => (!tok || albKey(a.alb).includes(tok)) && (!E.prov || nq(a.prov) === nq(nomProv(C, E.prov))) && (!P || (a.f >= P.d && a.f <= P.h))
      && (!E.nave || a.lotes.some((l) => l.nave === E.nave)) && (!E.mat || a.lotes.some((l) => l.material === E.mat))).sort((a, b) => String(b.f).localeCompare(String(a.f)));
    ent('albaranes', [tok ? tok.toUpperCase() : null, nomProv(C, E.prov), P ? P.t : null, nomN(C, E.nave), nomA(C, E.mat)]);
    if (!L.length) { frase('No hay albaranes que cumplan eso.'); return r; }
    const dat = (a: (typeof L)[number]) => { const k = albKey(a.alb), X = ents.filter((x) => albKey(x.a!) === k); return { fa: X.reduce((s, x) => s + Math.abs(x.fa || 0), 0), kg: X.reduce((s, x) => s + Math.abs(x.kg || 0), 0) }; };
    const DT = L.map(dat), kg = DT.reduce((s, x) => s + x.kg, 0);
    frase(`${L.length}${L.length === 1 ? ' albarán' : ' albaranes'}${E.prov ? ` de ${nomProv(C, E.prov)}` : ''}${P ? ` ${perTxt(P)}` : ''}${kg ? `: ${fmt(kg)} kg.` : '.'} El último, ${L[0].alb}${L[0].f ? ` (${dmyA(L[0].f)})` : ''}.`);
    lista(L.slice(0, 100).map((a, i) => it(a.alb, [[a.f ? dmyA(a.f) : null, a.prov || null].filter(Boolean).join(' · '), a.lotes.length ? a.lotes.map((l) => l.nombre).join(', ') : null], DT[i].kg ? `${fmt(DT[i].kg)} kg` : null, DT[i].fa ? `${fmt(DT[i].fa)} f` : null, a.lotes.length ? { a: 'alb', alb: a.alb } : undefined)));
    if (L.length > 100) nota('Salen los 100 últimos. Acota con un mes o una nave.'); return r;
  }
  if (E.modo === 'camiones') {
    const P = E.per || { d: `${mesDe(h)}-01`, h, t: 'este mes' }, hh = P.h > h ? h : P.h, Sf = saldos(D, hh);
    const V: { t: 'P' | 'B'; id: string; f: string; nave: string; mat: string; fa: number; kg: number; prov?: string; ext?: boolean; col: string; alb?: string }[] = [];
    D.movs.forEach((x) => { if (x.h || !x.f || x.f < P.d || x.f > hh) return; const l = D.lotes.find((z) => z.id === (x.t === 'E' ? x.d : x.o)); if (!l) return; if (E.nave && l.nave !== E.nave) return; if (E.mat && l.material !== E.mat) return;
      if (x.t === 'E') { if (E.prov && (l.proveedor_id || x.p) !== E.prov) return; V.push({ t: 'P', id: l.id, f: x.f, nave: l.nave, mat: l.material, fa: Math.abs(x.fa || 0), kg: Math.abs(kgAp(x, Sf)), prov: l.proveedor || nomProv(C, x.p) || 'Sin proveedor', ext: dondeEn(D, l, x.f) === 'externo', col: l.nombre, alb: x.a || l.albaran || '' }); }
      else if (x.t === 'T' && !E.prov) { const n = Math.abs(x.fa || 0) || +((String(x.n || '').match(/(\d+) fardos/) || [])[1] || 0), rt = Sf[l.id]?.ratio || 0; V.push({ t: 'B', id: l.id, f: x.f, nave: l.nave, mat: l.material, fa: n, kg: Math.abs(x.kg || 0) || Math.round(n * rt), col: l.nombre }); } });
    const pv = V.filter((x) => x.t === 'P'), aN = pv.filter((x) => !x.ext), aE = pv.filter((x) => x.ext), bp = V.filter((x) => x.t === 'B');
    ent('camiones que han entrado', [P.t, nomN(C, E.nave), nomA(C, E.mat), nomProv(C, E.prov)]);
    if (!V.length) { frase(`No ha entrado ningún camión ${perTxt(P)}.`); return r; }
    const sumF = (L: typeof V) => L.reduce((a, x) => a + x.fa, 0), sumK = (L: typeof V) => L.reduce((a, x) => a + x.kg, 0), cam = (n: number) => `${n}${n === 1 ? ' camión' : ' camiones'}`;
    const porNave = (L: typeof V) => D.naves.map((n) => [n.nombre, L.filter((x) => x.nave === n.id)] as [string, typeof V]).filter((z) => z[1].length);
    if (E.prov) frase(`${Mayus(perTxt(P))} han llegado ${cam(pv.length)} de ${nomProv(C, E.prov)} (${porNave(pv).map(([n, L]) => `${n}: ${L.length}`).join(' · ')})${aE.length ? `, ${aE.length} de ellos directos al externo` : ''}.`);
    else frase(`${Mayus(perTxt(P))} han llegado ${E.nave ? `a ${nombreNave(D, E.nave)} ` : 'a las naves '}${cam(aN.length + bp.length)}: ${aN.length} del proveedor y ${bp.length} del almacén externo${aE.length ? `. Además, ${cam(aE.length)} del proveedor fueron directos al externo` : ''}.`);
    tabla(['', 'Del proveedor', 'Del externo (BP)', 'Total a nave'], [...porNave([...aN, ...bp]).map(([n, L]) => { const a = L.filter((x) => x.t === 'P'), b = L.filter((x) => x.t === 'B');
      return [n, `${cam(a.length)} · ${fmt(sumF(a))} f`, `${cam(b.length)} · ${fmt(sumF(b))} f`, `${cam(L.length)} · ${fmt(sumK(L))} kg`]; }),
      ['Total', `${cam(aN.length)} · ${fmt(sumF(aN))} f`, `${cam(bp.length)} · ${fmt(sumF(bp))} f`, `${cam(aN.length + bp.length)} · ${fmt(sumK([...aN, ...bp]))} kg`]], [1, 2, 3]);
    if (aE.length) lista(aE.map((x) => it(`${x.col} · ${dmyA(x.f)}`, `${nombreLinea(D, x.nave, x.mat)} · ${x.prov}`, `${fmt(x.fa)} f`, `${fmt(x.kg)} kg`, ficha(x.id))), 'Del proveedor directos al externo');
    const GP: Record<string, { n: number; fa: number; kg: number }> = {}; pv.forEach((x) => { const g = (GP[x.prov!] ??= { n: 0, fa: 0, kg: 0 }); g.n++; g.fa += x.fa; g.kg += x.kg; });
    if (pv.length) lista(Object.entries(GP).sort((a, b) => b[1].n - a[1].n).map(([p, g]) => it(p, `${fmt(g.fa)} fardos · ${fmt(g.kg)} kg`, cam(g.n))), 'Del proveedor, por proveedor');
    lista(V.slice().sort((a, b) => b.f.localeCompare(a.f)).map((x) => it(`${Mayus(diaLargo(x.f))} · ${x.t === 'B' ? 'del externo (BP)' : x.ext ? 'proveedor → externo' : 'proveedor'}`,
      [`${nombreLinea(D, x.nave, x.mat)} · ${x.col}`, x.t === 'P' ? `${x.prov}${x.alb ? ` · albarán ${x.alb}` : ''}` : null], `${fmt(x.fa)} f`, `${fmt(x.kg)} kg`, ficha(x.id))), 'Cada camión');
    copiar('Copiar', [`CAMIONES · ${Mayus(P.t)} (${dmyA(P.d)} a ${dmyA(hh)})`, ...porNave([...aN, ...bp]).map(([n, L]) => { const a = L.filter((x) => x.t === 'P'), b = L.filter((x) => x.t === 'B'); return `- ${n}: ${cam(L.length)} (${a.length} del proveedor, ${b.length} del externo)`; }),
      `TOTAL a nave: ${cam(aN.length + bp.length)} (${aN.length} del proveedor · ${bp.length} del externo)`, aE.length ? `Del proveedor al externo: ${cam(aE.length)}` : null].filter(Boolean).join('\n'));
    nota('Cada entrada con su albarán cuenta como un camión del proveedor; cada subida del almacén externo a la nave, como un camión del externo (BP).'); return r;
  }
  if (E.modo === 'balance') {
    const P = E.per || { d: `${mesDe(h)}-01`, h, t: 'este mes' }, hh = P.h > h ? h : P.h, d0 = diaAntes(P.d), Si = saldos(D, d0), Sf = saldos(D, hh);
    type T = { N: number; E: number; kgN: number; kgE: number }; const z = (): T => ({ N: 0, E: 0, kgN: 0, kgE: 0 }), zz = () => ({ fa: 0, kg: 0 });
    const X: Record<string, { n: string; m: string; ini: T; fin: T; ent: { fa: number; kg: number }; sub: { fa: number; kg: number }; con: { fa: number; kg: number }; aju: { fa: number; kg: number } }> = {};
    lineas(D).forEach(([n, m]) => { X[key(n, m)] = { n, m, ini: z(), fin: z(), ent: zz(), sub: zz(), con: zz(), aju: zz() }; });
    const suma = (o: 'ini' | 'fin', SS: typeof Si, f: string) => D.lotes.forEach((l) => { const x = SS[l.id], y = X[key(l.nave, l.material)]; if (!x || !y || (!x.fa && Math.abs(x.kg) < 1)) return; const t = y[o];
      if (dondeEn(D, l, f) === 'externo') { t.E += x.fa; t.kgE += x.kg; } else { t.N += x.fa; t.kgN += x.kg; } });
    suma('ini', Si, d0); suma('fin', Sf, hh);
    D.movs.forEach((x: Mov) => { if (x.h || !x.f || x.f < P.d || x.f > hh) return; const l = D.lotes.find((q) => q.id === (x.o || x.d)); if (!l) return; const y = X[key(l.nave, l.material)]; if (!y) return;
      const fa = Math.abs(typeof x.fa === 'number' ? x.fa : 0), kg = Math.abs(kgAp(x, Sf));
      if (x.t === 'E') { y.ent.fa += fa; y.ent.kg += kg; } else if (x.t === 'C') { y.con.fa += fa; y.con.kg += kg; } else if (x.t === 'A') { const sg = x.d ? 1 : -1; y.aju.fa += sg * fa; y.aju.kg += sg * kg; }
      else if (x.t === 'T') { const n = fa || +((String(x.n || '').match(/(\d+) fardos/) || [])[1] || 0), rt = Sf[l.id]?.ratio || Si[l.id]?.ratio || 0; y.sub.fa += n; y.sub.kg += kg || Math.round(n * rt); } });
    const L = Object.values(X).filter((x) => (!E.nave || x.n === E.nave) && (!E.mat || x.m === E.mat) && (x.ini.N || x.ini.E || x.fin.N || x.fin.E || x.ent.kg || x.con.kg || x.sub.fa));
    const ahora = hh === h, ftx = ahora ? 'ahora' : `el ${dmyA(hh)}`; ent('aluminio por nave', [P.t, nomN(C, E.nave), nomA(C, E.mat)]);
    if (!L.length) { frase(`No hay movimientos ni stock de aluminio ${perTxt(P)}.`); return r; }
    const porN: Record<string, { N: number; E: number; kgN: number; kgE: number; ent: number; entF: number; con: number; conF: number; sub: number }> = {};
    L.forEach((x) => { const g = (porN[x.n] ??= { N: 0, E: 0, kgN: 0, kgE: 0, ent: 0, entF: 0, con: 0, conF: 0, sub: 0 }); g.N += x.fin.N; g.E += x.fin.E; g.kgN += x.fin.kgN; g.kgE += x.fin.kgE; g.ent += x.ent.kg; g.entF += x.ent.fa; g.con += x.con.kg; g.conF += x.con.fa; g.sub += x.sub.fa; });
    Object.entries(porN).forEach(([n, g]) => frase(`${nombreNave(D, n)}: ${ahora ? 'tiene' : 'tenía'} ${fmt(g.kgN)} kg (${fmt(g.N)} fardos) en la nave${g.E ? ` y ${fmt(g.kgE)} kg (${fmt(g.E)} f) en el externo` : ''}; ${perTxt(P)} han entrado ${fmt(g.ent)} kg (${fmt(g.entF)} f)${g.sub ? `, se han subido ${fmt(g.sub)} f del externo` : ''} y ha consumido ${fmt(g.con)} kg (${fmt(g.conF)} f).`));
    const c = (kg: number, fa: number) => `${fmt(kg)} kg · ${fmt(fa)} f`;
    const filas = (x: (typeof L)[number]) => [[`Al empezar (${dmyA(P.d)})`, c(x.ini.kgN + x.ini.kgE, x.ini.N + x.ini.E)], ['Ha entrado', c(x.ent.kg, x.ent.fa)], x.sub.fa ? ['Subido del externo', c(x.sub.kg, x.sub.fa)] : null, ['Consumido', c(x.con.kg, x.con.fa)],
      x.aju.kg || x.aju.fa ? ['Ajustes de recuento', `${x.aju.kg > 0 ? '+' : ''}${c(x.aju.kg, x.aju.fa)}`] : null, [`En la nave ${ftx}`, c(x.fin.kgN, x.fin.N)], x.fin.E || x.ini.E ? [`En el externo ${ftx}`, c(x.fin.kgE, x.fin.E)] : null].filter(Boolean) as string[][];
    L.forEach((x) => tabla(['', 'Kilos · fardos'], filas(x), [1], nombreLinea(D, x.n, x.m)));
    copiar('Copiar el informe', [`ALUMINIO POR NAVE · ${Mayus(P.t)} (${dmyA(P.d)} a ${dmyA(hh)})`, '', ...L.flatMap((x) => [nombreLinea(D, x.n, x.m).toUpperCase(), ...filas(x).map(([a, b]) => `- ${a}: ${b}`), ''])].join('\n'));
    nota('«Ha entrado» son los camiones del proveedor; lo que se sube del almacén externo a la nave va aparte porque ya estaba en stock.'); return r;
  }
  if (E.modo === 'todocol') {
    const l = E.lote as Lote | null; if (!l) { ent('todo sobre una colada'); frase(`Dime el código de la colada, por ejemplo «todo sobre la colada ${D.lotes[D.lotes.length - 1]?.nombre ?? 'C25073'}».`); return r; }
    const s = S[l.id] || { kg: 0, fa: 0, ratio: 0 }, ms = D.movs.filter((x) => x.o === l.id || x.d === l.id).sort((a, b) => (a.f || '').localeCompare(b.f || '')), Cm = ms.filter((x) => x.t === 'C' && x.o === l.id), en = ms.find((x) => x.t === 'E' && x.d === l.id);
    const pr = precioDe(D, (l.entrada || h).slice(0, 7), l.proveedor_id, l.material), kgC = Cm.reduce((a, x) => a + Math.abs(kgAp(x, S)), 0), faC = Cm.reduce((a, x) => a + (x.fa || 0), 0), dias = new Set(Cm.map((x) => x.f)), ult = Cm.length ? Cm[Cm.length - 1].f : null;
    ent('todo sobre la colada', [l.nombre]);
    frase(`La colada ${l.nombre} (${nombreLinea(D, l.nave, l.material)}) ${s.fa > 0 ? `tiene ${fmt(s.fa)} fardos (${fmt(s.kg)} kg)${l.donde === 'externo' ? ' en el almacén externo' : ' en la nave'}` : 'está gastada'}. Se han consumido ${fmt(faC)} fardos (${fmt(kgC)} kg) en ${dias.size}${dias.size === 1 ? ' día.' : ' días.'}`);
    tabla(['Dato', 'Valor'], [['Entrada', l.entrada ? dmyA(l.entrada) : '—'], ['Proveedor', l.proveedor || '—'], ['Albarán', l.albaran || en?.a || '—'],
      ['Entró', en ? `${fmt(en.fa || 0)} fardos · ${fmt(en.kg || 0)} kg` : `${fmt(l.fardosInv || 0)} fardos · ${fmt(l.kgInv || 0)} kg (inventario)`], ['Peso por fardo', s.ratio ? `${fmt(s.ratio)} kg` : '—'],
      ['Precio', pr.v ? `${eurKg(pr.v)} €/kg${s.kg > 1 ? ` · vale ${eurE((s.kg * pr.v) / 1000)} lo que queda` : ''}` : 'sin precio'], ['Último consumo', ult ? dmyA(ult) : '—']], [], 'Datos');
    const RR: Record<string, number> = {}; Cm.forEach((x) => { const k = `${x.f}|${x.u || ''}`; RR[k] = (RR[k] || 0) + (x.fa || 0); });
    if (Cm.length) lista(Object.entries(RR).reverse().slice(0, 40).map(([k, fa]) => { const [f, u] = k.split('|'); return it(Mayus(diaLargo(f)), u ? `Relevo de ${nombreTurno(D, u).toLowerCase()}` : null, `${fmt(fa)}${fa === 1 ? ' fardo' : ' fardos'}`); }), 'Consumos');
    const otros = ms.filter((x) => x.t === 'T' || x.t === 'A'); if (otros.length) lista(otros.map((x) => it(`${x.t === 'T' ? 'Traslado' : 'Recuento'} · ${dmyA(x.f)}`, x.n || null, `${(x.fa ?? 0) > 0 ? '+' : ''}${fmt(x.fa || 0)} fardos`)), 'Traslados y recuentos');
    boton('Abrir la ficha de la colada', ficha(l.id)); return r;
  }
  if (E.modo === 'relraro' || E.modo === 'kgmaq') {
    if (!primerEvMaq(D)) { frase(E.modo === 'relraro' ? 'Hace falta el estado de las máquinas (Stock › Máquinas) para comparar relevos con las mismas máquinas.' : 'Hace falta el estado de las máquinas (Stock › Máquinas) para repartir el consumo entre las que estaban en marcha.'); return r; }
    const d30 = sumarDias(h, -30), RR: Record<string, { fa: number; kg: number }> = {};
    D.movs.filter((x) => x.t === 'C' && x.f && x.f >= d30 && x.f < h && x.u).forEach((x) => { const l = D.lotes.find((z) => z.id === x.o); if (!l) return; if (E.nave && l.nave !== E.nave) return;
      const k = `${x.f}|${x.u}|${l.nave}|${l.material}`; RR[k] ??= { fa: 0, kg: 0 }; RR[k].fa += x.fa || 0; RR[k].kg += Math.abs(kgAp(x, S)); });
    const X = Object.entries(RR).map(([k, v]) => { const [f, u, n, m] = k.split('|'), mq = cuentaMaq(D, estadoMaq(D, f, u), n).al[m] || 0; return { f, u, n, m, fa: v.fa, kg: v.kg, mq, por: mq > 0 ? v.fa / mq : null, porKg: mq > 0 ? v.kg / mq : null }; }).filter((x) => x.por != null);
    if (E.modo === 'kgmaq') {
      const G: Record<string, number[]> = {}; X.filter((x) => !E.mat || x.m === E.mat).forEach((x) => { (G[key(x.n, x.m)] ??= []).push(x.porKg!); });
      const L = Object.entries(G).map(([k, v]) => ({ k, m: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }));
      ent('aluminio por máquina en marcha', ['últimos 30 días', nomN(C, E.nave), nomA(C, E.mat)]);
      if (!L.length) { frase('No hay relevos con consumo y máquinas en marcha para calcularlo.'); return r; }
      frase(`${L.map((x) => `${lin(C, x.k)}: ${fmt(x.m)} kg por máquina y relevo`).join(' · ')}.`);
      lista(L.map((x) => it(lin(C, x.k), `${x.n} relevos medidos`, `${fmt(x.m)} kg`, 'por máquina y relevo')));
      nota('Kilos de cada relevo divididos entre las máquinas en marcha con esa aleación. Sirve para comparar naves y ver si una gasta más por máquina.'); return r;
    }
    const med: Record<string, number[]> = {}; X.forEach((x) => { (med[`${x.n}|${x.m}`] ??= []).push(x.por!); }); const mm = (k: string) => med[k].reduce((a, b) => a + b, 0) / med[k].length;
    const raros = X.filter((x) => med[`${x.n}|${x.m}`].length >= 6 && x.por! > mm(`${x.n}|${x.m}`) * 1.5 && x.fa - mm(`${x.n}|${x.m}`) * x.mq >= 2).sort((a, b) => b.por! / mm(`${b.n}|${b.m}`) - a.por! / mm(`${a.n}|${a.m}`));
    ent('relevos que gastan más de lo normal', ['últimos 30 días', nomN(C, E.nave)]);
    frase(raros.length ? `${raros.length}${raros.length === 1 ? ' relevo ha gastado' : ' relevos han gastado'} más de 1,5 veces lo normal por máquina en marcha. El que más: ${diaLargo(raros[0].f)}, ${nombreTurno(D, raros[0].u).toLowerCase()} en ${nombreNave(D, raros[0].n)} (${fmt(raros[0].fa)} fardos con ${raros[0].mq} máquinas).` : 'Ningún relevo de los últimos 30 días se sale de lo normal.');
    if (raros.length) lista(raros.slice(0, 20).map((x) => it(`${Mayus(diaLargo(x.f))} · ${nombreTurno(D, x.u)}`, `${nombreLinea(D, x.n, x.m)} · ${x.mq} máquinas · lo normal ${f1(mm(`${x.n}|${x.m}`) * x.mq)} fardos`, fmt(x.fa), 'fardos')));
    const porT: Record<string, number[]> = {}; X.forEach((x) => { (porT[`${nombreLinea(D, x.n, x.m)}|${nombreTurno(D, x.u)}`] ??= []).push(x.por!); });
    tabla(['Línea', 'Relevo', 'Fardos por máquina'], Object.entries(porT).sort().map(([k, v]) => { const [a, u] = k.split('|'); return [a, u, (Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 100) / 100).toLocaleString('es-ES')]; }), [2], 'Media por máquina en marcha y relevo');
    nota('Se compara cada relevo con la media de su línea, dividiendo por las máquinas que estaban en marcha. Un relevo con el cargador de bebederos roto gasta más.'); return r;
  }
  if (E.modo === 'descuadre') {
    const G: Record<string, { p: string; fa: number; kg: number; n: number; col: Set<string> }> = {};
    D.movs.filter((x) => x.t === 'A' && !x.h && x.f).forEach((x) => { const l = D.lotes.find((z) => z.id === (x.o || x.d)); if (!l) return; const p = l.proveedor || 'Sin proveedor', sg = x.o && !x.d ? -1 : 1, g = (G[p] ??= { p, fa: 0, kg: 0, n: 0, col: new Set() });
      g.fa += sg * (x.fa || 0); g.kg += sg * Math.abs(kgAp(x, S)); g.n++; g.col.add(l.nombre); });
    const L = Object.values(G).sort((a, b) => a.kg - b.kg); ent('diferencias en los recuentos, por proveedor');
    if (!L.length) { frase('No hay ajustes de recuento apuntados, así que no hay diferencias que comparar.'); return r; }
    const neg = L.filter((x) => x.kg < 0);
    frase(neg.length ? `Donde más falta al contar es en el material de ${neg[0].p}: ${fmt(-neg[0].kg)} kg (${fmt(-neg[0].fa)} fardos) de menos en ${neg[0].col.size}${neg[0].col.size === 1 ? ' colada.' : ' coladas.'}` : 'En los recuentos no ha faltado material de ningún proveedor.');
    lista(L.map((x) => it(x.p, `${x.n}${x.n === 1 ? ' ajuste' : ' ajustes'} · ${[...x.col].slice(0, 6).join(', ')}${x.col.size > 6 ? '…' : ''}`, `${x.kg > 0 ? '+' : ''}${fmt(x.kg)} kg`, `${x.fa > 0 ? '+' : ''}${fmt(x.fa)} fardos`)));
    nota('Los kilos de cada colada salen de su albarán, así que la única forma de ver si un proveedor manda de menos es al contar: aquí salen los ajustes de los recuentos (negativo = faltaba). Para el peso de los fardos pregunta «cuánto pesa de media un fardo».'); return r;
  }
  if (E.modo === 'costemes') {
    const mes = mesDe(h), fin = finDeMes(mes), d1 = `${mes}-01`; let ya = 0; const G: Record<string, { ya: number; fal: number }> = {};
    D.movs.forEach((x) => { if (x.t !== 'C' || !x.f || x.f < d1 || x.f > h) return; const l = D.lotes.find((z) => z.id === x.o); if (!l) return; const v = (Math.abs(kgAp(x, S)) * precioMedio(D, mes, l.material).v) / 1000; ya += v; const k = key(l.nave, l.material); (G[k] ??= { ya: 0, fal: 0 }).ya += v; });
    const SM = simLineas(C, fin); let falta = 0;
    Object.values(SM).forEach((s) => { const m = s.k.split('|')[1], g = s.dias.filter((x) => x.f > h).reduce((a, x) => a + x.g, 0) * kgFaMat(C, m), v = (g * precioMedio(D, mes, m).v) / 1000; falta += v; (G[s.k] ??= { ya: 0, fal: 0 }).fal += v; });
    ent(`coste del aluminio de ${nomMes(mes)}`); frase(`Este mes el aluminio costará unos ${eurE(ya + falta)}: ${eurE(ya)} ya consumidos y unos ${eurE(falta)} de aquí a fin de mes.`);
    tabla(['Línea', 'Ya', 'Falta', 'Total'], Object.entries(G).filter(([, g]) => g.ya + g.fal > 0).map(([k, g]) => [lin(C, k), eurE(g.ya), eurE(g.fal), eurE(g.ya + g.fal)]), [1, 2, 3], 'Por línea');
    nota('Lo que falta sale de la previsión de consumo (máquinas en marcha y relevos del calendario), al precio medio del mes.'); return r;
  }
  if (E.modo === 'resumen') {
    const P = E.per || { d: `${mesDe(h)}-01`, h, t: 'este mes' }, al = consNave(P.d, P.h), { B } = bloques(D);
    const ent_ = D.movs.filter((x) => x.t === 'E' && x.f && x.f >= P.d && x.f <= P.h).reduce((a, x) => a + Math.abs(kgAp(x, S)), 0); let coste = 0;
    D.movs.forEach((x) => { if (x.t !== 'C' || !x.f || x.f < P.d || x.f > P.h) return; const l = D.lotes.find((z) => z.id === x.o); if (l) coste += (Math.abs(kgAp(x, S)) * precioMedio(D, x.f.slice(0, 7), l.material).v) / 1000; });
    const gr = D.movs.filter((x) => x.t === 'G' && !x.aj && x.f && x.f >= P.d && x.f <= P.h && typeof x.kg === 'number' && x.kg < 0).reduce((a, x) => a - (x.kg ?? 0), 0), tT = Object.values(al).reduce((a, b) => a + b, 0) / 1000;
    const L = [`RESUMEN ${Mayus(P.t).toUpperCase()} (a ${dmyA(h)})`, '', 'ALUMINIO', `- Consumido: ${fmt(tT * 1000)} kg (${D.naves.map((n) => `${n.nombre} ${fmt(al[n.id] || 0)} kg`).join(' · ')})`, `- Entrado: ${fmt(ent_)} kg`, `- Coste del consumido: ${eurE(coste)}`,
      `- Stock ahora: ${Object.keys(B).filter((k) => B[k].fa > 0).map((k) => `${lin(C, k)} ${fmt(B[k].faN)} f nave${B[k].faE ? ` + ${fmt(B[k].faE)} f externo` : ''}`).join(' · ')}`, `- Granalla de cobre: ${fmt(gr)} kg consumidos · quedan ${fmt(granallaKg(D))} kg`];
    ent('resumen', [P.t]); frase(`${Mayus(P.t)}: ${f1(tT)} t de aluminio (${eurE(coste)}), ${fmt(ent_)} kg entrados.`);
    r.bloques.push({ k: 'pre', t: L.join('\n') }); copiar('Copiar el resumen', L.join('\n'));
    nota('Lo del Almacén (pistones, reparaciones de eje y consumibles) no sale aquí: cada parte de la app lee solo lo suyo.'); return r;
  }
  if (E.modo === 'almacen') {
    ent('cruce con el Almacén'); frase('Esto mezcla datos del Almacén (pistones, tolvas, reparaciones o consumibles) con el aluminio de Coladas. Aquí no se contesta: cada parte de la app lee solo lo suyo.');
    nota('Míralo en Almacén → Investigar → «Con el aluminio de Coladas» (pistones y gasto por tonelada, y tolvas y pistones por hornero), con los kilos y los relevos que deja Coladas.'); return r;
  }
  if (E.modo === 'horn') return horneros(C, E, H);
  return busqueda(C, { ...E, modo: 'col' }, { g: null, ef: [] }, E.q);
}

// ---------- horneros (03d de la vieja): consumo, FIFO y lo que cuadra la hoja, por persona ----------
interface StatH { id: string; rel: number; relC: number; mqC: number; fa: number; kg: number; mq: number; fuera: number; desc: number; descFa: number }
function statsHorneros(C: Ctx, d0: string, d1: string, nave: string | null, rol: Puesto): StatH[] {
  const D = C.D, S = C.S, ms = D.movs.filter((x) => !x.h && x.f && x.f >= d0 && x.f <= d1), R: Record<string, string[]> = {}, P: Record<string, StatH> = {};
  const naveDe = (id?: string | null) => D.lotes.find((x) => x.id === id)?.nave ?? null;
  const add = (id: string, k: keyof Omit<StatH, 'id'>, v: number) => { const p = (P[id] ??= { id, rel: 0, relC: 0, mqC: 0, fa: 0, kg: 0, mq: 0, fuera: 0, desc: 0, descFa: 0 }); p[k] += v; };
  const hayMaq = !!primerEvMaq(D);
  for (let f = d0; f <= d1; f = diaSig(f)) D.turnos.slice(0, relevosDia(D, f)).forEach((t) => D.naves.forEach((n) => {
    if (nave && n.id !== nave) return; const ids = quienEn(D, f, n.id, t.id, rol); if (!ids.length) return;
    const Cm = ms.filter((x) => x.t === 'C' && x.f === f && x.u === t.id && naveDe(x.o) === n.id), fa = Cm.reduce((a, x) => a + (x.fa || 0), 0), kg = Cm.reduce((a, x) => a + Math.abs(kgAp(x, S)), 0);
    const mq = hayMaq ? cuentaMaq(D, estadoMaq(D, f, t.id), n.id).on : 0, fuera = Cm.some((x) => /fuera de fifo/i.test(x.n || ''));
    ids.forEach((id) => { add(id, 'rel', 1); if (fa > 0) { add(id, 'relC', 1); add(id, 'mqC', mq); } add(id, 'fa', fa); add(id, 'kg', kg); add(id, 'mq', mq); if (fuera) add(id, 'fuera', 1); });
    R[`${f}|${t.id}|${n.id}`] = ids;
  }));
  ms.filter((x) => x.t === 'A' && Array.isArray(x.extra?.rel) && /^Recuento diario/.test(x.n || '')).forEach((x) => {
    const n = naveDe(x.o || x.d); if (!n || (nave && n !== nave)) return; const ids = new Set<string>();
    (x.extra.rel as string[]).forEach((y) => (R[`${y}|${n}`] || quienEn(D, y.split('|')[0], n, y.split('|')[1], rol)).forEach((i) => ids.add(i)));
    ids.forEach((id) => { add(id, 'desc', 1); add(id, 'descFa', x.fa || 0); });
  });
  return Object.values(P).filter((p) => p.rel > 0);
}
const r10 = (v: number, rel: number) => (rel ? Math.round((v / rel) * 100) / 10 : 0);
function horneros(C: Ctx, E: Entendido, H: Pick<Herr, 'r' | 'ent' | 'frase' | 'nota' | 'tabla'>): Respuesta {
  const { r, ent, frase, nota, tabla } = H, D = C.D, per = E.per!, rol = (E.rol as Puesto) || 'carga', nomRol = rol === 'cuchara' ? 'cuchara de reparto' : 'carga del horno', met = E.met as string;
  if (!D.horneros.length) { ent('horneros'); frase('Todavía no hay horneros apuntados. Ponlos en Consumo › Horneros (una semana basta: las siguientes salen por la rotación).'); return r; }
  if (met === 'almacen') { ent(`horneros · ${nomRol}`, [per.t]); frase('Las tolvas, los pistones y las averías son del Almacén: aquí no se cruzan con los horneros, porque cada parte de la app lee solo lo suyo.'); nota('Míralo en Almacén → Investigar → «Con el aluminio de Coladas» → Por hornero. Aquí puedes preguntar por el consumo, el FIFO o la hoja de cada uno.'); return r; }
  const L = statsHorneros(C, per.d, per.h, E.nave, rol);
  if (!L.length) { frase(`No hay relevos con ${rol === 'cuchara' ? 'la cuchara' : 'horneros'} apuntados en ${per.t}.`); return r; }
  const fpr = (p: StatH) => (p.relC ? p.fa / p.relC : 0), fpm = (p: StatH) => (p.mqC ? p.fa / p.mqC : 0), LC = L.filter((p) => p.relC), med = LC.length ? LC.reduce((a, p) => a + fpr(p), 0) / LC.length : 0;
  const medR = (k: 'fuera' | 'desc') => r10(L.reduce((a, p) => a + p[k], 0), L.reduce((a, p) => a + p.rel, 0)), nh = (id: string) => nomHorn(D, id), nn = nomN(C, E.nave);
  if (met === 'ficha') {
    const id = E.quien as string, yo = L.find((p) => p.id === id); ent(`${rol === 'cuchara' ? 'cuchara' : 'horno'}: ${nh(id)}`, [per.t, nn]);
    if (!yo) { frase(`${nh(id)} no tiene relevos apuntados ${rol === 'cuchara' ? 'con la cuchara ' : ''}en ${per.t}.`); return r; }
    frase(`${nh(id)} (${nomRol}) en ${per.t}: ${yo.rel} relevos · ${f1(fpr(yo))} f por relevo (media ${f1(med)}) · fuera de FIFO ${yo.fuera} · descuadres de hoja ${yo.desc}.`);
    tabla(['Dato', nh(id), 'Media'], [['Fardos por relevo', f1(fpr(yo)), f1(med)], ['Por máquina en marcha', yo.mqC ? f1(fpm(yo)) : '—', '—'],
      ['Fuera de FIFO (por 10 relevos)', f1(r10(yo.fuera, yo.rel)), f1(medR('fuera'))], ['Descuadres de la hoja (por 10 relevos)', f1(r10(yo.desc, yo.rel)), f1(medR('desc'))]], [1, 2], 'Frente a la media');
    nota('Comparado siempre por cada 10 relevos trabajados, para que no salga peor quien ha trabajado más.'); return r;
  }
  if (met === 'fifo') {
    const o = L.slice().sort((a, b) => b.fuera / b.rel - a.fuera / a.rel), t = o.filter((p) => p.fuera > 0); ent(`FIFO · ${nomRol}`, [per.t, nn]);
    frase(t.length ? `Quien menos sigue el FIFO en ${per.t}: ${t.slice(0, 3).map((p) => `${nh(p.id)} ${p.fuera} de ${p.rel} relevos`).join(' · ')}.` : `En ${per.t} ningún relevo con horneros apuntados se ha salido del FIFO.`);
    tabla(['Persona', 'Relevos', 'Fuera de FIFO', '%'], o.map((p) => [nh(p.id), String(p.rel), String(p.fuera), `${Math.round((p.fuera / p.rel) * 100)} %`]), [1, 2, 3], 'FIFO por persona');
    nota('Cuenta los relevos en los que se gastó de una colada que no era la más antigua (lo marca el recuento diario o el consumo por relevo).'); return r;
  }
  if (met === 'hoja') {
    const o = L.slice().sort((a, b) => b.descFa - a.descFa), t = o.filter((p) => p.desc > 0); ent(`la hoja frente al recuento · ${nomRol}`, [per.t, nn]);
    frase(t.length ? `Quien más descuadra la hoja en ${per.t}: ${t.slice(0, 3).map((p) => `${nh(p.id)} ${p.desc}${p.desc === 1 ? ' vez' : ' veces'} (${p.descFa} f)`).join(' · ')}.` : `En ${per.t} los recuentos han cuadrado con las hojas de todos.`);
    tabla(['Persona', 'Relevos', 'Recuentos con descuadre', 'Fardos de diferencia'], o.map((p) => [nh(p.id), String(p.rel), String(p.desc), String(p.descFa)]), [1, 2, 3], 'La hoja frente al recuento');
    nota('Cuando el recuento diario no cuadra con las hojas, la diferencia se reparte entre los de los relevos de ese recuento (no se sabe de cuál de ellos es).'); return r;
  }
  if (met === 'todo') {
    ent(`resumen por persona · ${nomRol}`, [per.t, nn]); frase(`Resumen por persona (${nomRol}, ${per.t}). Todo por cada 10 relevos salvo el consumo, que es por relevo.`);
    tabla(['Persona', 'Relevos', 'F por relevo', 'Fuera de FIFO', 'Descuadres'], [...L.slice().sort((a, b) => b.rel - a.rel).map((p) => [nh(p.id), String(p.rel), f1(fpr(p)), f1(r10(p.fuera, p.rel)), f1(r10(p.desc, p.rel))]),
      ['Media', '', f1(med), f1(medR('fuera')), f1(medR('desc'))]], [1, 2, 3, 4], 'Por persona');
    nota('Pregunta por una persona («cómo trabaja …») para verla frente a la media.'); return r;
  }
  const o = L.slice().sort((a, b) => (fpm(b) || fpr(b)) - (fpm(a) || fpr(a))); ent(`consumo · ${nomRol}`, [per.t, nn]);
  frase(`Quien más aluminio gasta en ${per.t}: ${o.slice(0, 3).map((p) => `${nh(p.id)} ${f1(fpr(p))} f por relevo${p.mqC ? ` (${(Math.round(fpm(p) * 100) / 100).toLocaleString('es-ES')} por máquina)` : ''}`).join(' · ')}. Media ${f1(med)} f por relevo.`);
  tabla(['Persona', 'Relevos (con consumo)', 'Fardos', 'Kilos', 'Fardos por relevo', 'Por máquina en marcha'], o.map((p) => [nh(p.id), `${p.rel} (${p.relC})`, fmt(p.fa), fmt(p.kg), f1(fpr(p)), p.mqC ? (Math.round(fpm(p) * 100) / 100).toLocaleString('es-ES') : '—']), [1, 2, 3, 4, 5], 'Consumo por persona');
  nota('Para comparar de verdad mira «por máquina en marcha»: quien tiene más máquinas funcionando gasta más sin que sea culpa suya. Por relevo cuenta solo los relevos con consumo apuntado. Si en un relevo hay dos personas, el consumo cuenta para las dos.');
  return r;
}

/** Ejemplos de preguntas, por temas, con los nombres de esta unidad de trabajo. */
export function ejemplos(C: Ctx): [string, string[]][] {
  const n1 = C.naves[0]?.nom ?? 'la nave', p1 = C.provs.find((p) => C.D.provAlu.includes(p.id))?.nom ?? 'un proveedor', col = C.D.lotes[C.D.lotes.length - 1]?.nombre ?? 'C25073', n2 = C.naves[1]?.nom ?? n1;
  return [
    ['Horneros y relevos', ['quién consume más aluminio este mes', 'quién no sigue el fifo', 'quién apunta peor la hoja', 'resumen por hornero este mes', 'resumen por cuchara este mes']],
    ['Stock y coladas', ['para cuántos días tengo aluminio', `qué colada toca gastar en ${n1.toLowerCase()}`, 'coladas más antiguas del externo', `todo sobre la colada ${col}`]],
    ['Consumo', ['qué relevo consume más este mes', 'consumo de este mes comparado con el pasado', 'qué día se consumió más este mes', 'cuánto aluminio se gasta por máquina en marcha']],
    ['Camiones', ['cuántos camiones han entrado este mes', 'cuántas cargas tenemos en el externo', 'cuántos kilos tengo que pedir para el mes que viene', `albaranes de ${p1}`, 'qué camiones tienen que entrar mañana', 'cuándo tengo que pedir camión', 'con cuánto stock acabo el mes', 'cuántos camiones quedan por traer este mes']],
    ['Dinero', ['cuánto ha costado el aluminio este mes', 'cuánto me va a costar el aluminio este mes', 'qué proveedor sale más barato', 'cuánto vale lo que tengo en stock']],
    ['Revisar', [`qué día se estropeó el cargador de ${n2.toLowerCase()}`, 'lo que tengo, lo que ha entrado y lo que ha consumido cada nave este mes', 'qué hay que revisar', 'qué relevos no se han apuntado esta semana', 'qué máquinas están paradas', 'resumen del mes']],
  ];
}
export { contexto, ymd };
