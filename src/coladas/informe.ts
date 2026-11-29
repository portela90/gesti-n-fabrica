// Coladas: las cuentas del cierre de un mes, las de la vieja tal cual (06-cierre-de-mes.js: informeMes, textoCierre, filtrados,
// csvDe; 06b: recuentoCierre, checksCierre, cuadreFab, difBascula). Stock inicial = el del cierre del día anterior al mes; entradas,
// consumo y ajustes = los apuntes del mes; stock final = el del cierre del último día. Inicial + entradas − consumo ± ajustes = final.
// La valoración en euros, en precio.ts.
import { dmy, dmyA, dondeEn, fmt, granallaKg, hoy, key, kgAp, kgVis, lineas, nombreAl, nombreNave, nomMes, saldos, sumarDias, type DatosColadas, type Lote, type Mov, type Saldo } from './datos';
import { coladasConResto, finDeMes, huecos } from './dia';
import { eur, eurKg, type valoracion } from './precio';

const v0 = () => ({ fa: 0, kg: 0, faN: 0, kgN: 0, faE: 0, kgE: 0 });
type FK = { fa: number; kg: number };
export interface FilaMes {
  nave: string; mat: string; ini: ReturnType<typeof v0>; fin: ReturnType<typeof v0>; ent: FK; con: FK; aju: FK; ajuM: Record<string, number>; conPrev: FK; entPrev: FK;
  inv?: FK; conTot: FK; cua: { kg: number; fa: number; ok: boolean };
}
export interface EntradaMes { r: Mov; l: Lote | { nave: string; material: string; nombre: string; donde: string; proveedor: string; proveedor_id: string | null; albaran: string; id?: string }; kg: number; fa: number; h?: boolean }
export interface InformeMes {
  m: string; d1: string; dn: string; d0: string; filas: FilaMes[]; entradas: EntradaMes[]; coladas: { l: Lote; s: Saldo; donde: string }[]; arranque: string | null; completo: boolean; todoOk: boolean;
  gran: { ini: number; ent: number; con: number; aj: number; fin: number; nave: Record<string, number>; ajustes: Mov[]; movs: Mov[]; cua: number; ok: boolean }; Sf: Record<string, Saldo>;
}
export const Mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const f2 = (n: number) => (Math.round((n || 0) * 10) / 10).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
export const mesPrevDe = (m: string) => { const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1; return mo ? `${y}-${String(mo).padStart(2, '0')}` : `${y - 1}-12`; };

export function informeMes(D: DatosColadas, m: string): InformeMes {
  const d1 = `${m}-01`, dn = finDeMes(m), d0 = sumarDias(d1, -1);
  const Si = saldos(D, d0), Sf = saldos(D, dn);
  const R: Record<string, FilaMes> = {};
  lineas(D).forEach(([n, mt]) => { R[key(n, mt)] = { nave: n, mat: mt, ini: v0(), fin: v0(), ent: { fa: 0, kg: 0 }, con: { fa: 0, kg: 0 }, aju: { fa: 0, kg: 0 }, ajuM: {}, conPrev: { fa: 0, kg: 0 }, entPrev: { fa: 0, kg: 0 }, conTot: { fa: 0, kg: 0 }, cua: { kg: 0, fa: 0, ok: true } }; });
  const suma = (o: 'ini' | 'fin', S: Record<string, Saldo>, f: string) => D.lotes.forEach((l) => {
    const s = S[l.id], x = R[key(l.nave, l.material)]; if (!s || !x) return; if (!s.fa && !kgVis(s)) return; // colada gastada: solo restos de redondeo
    const t = x[o]; t.fa += s.fa; t.kg += s.kg; if (dondeEn(D, l, f) === 'externo') { t.faE += s.fa; t.kgE += s.kg; } else { t.faN += s.fa; t.kgN += s.kg; }
  });
  suma('ini', Si, d0); suma('fin', Sf, dn);
  const lote = (id?: string | null) => D.lotes.find((x) => x.id === id);
  const ms = D.movs.filter((r) => r.f && r.f >= d1 && r.f <= dn);
  const entradas: EntradaMes[] = [];
  ms.forEach((r) => {
    const l = lote(r.o || r.d), x = l ? R[key(l.nave, l.material)] : (r.h && r.nv && r.ml ? R[key(r.nv, r.ml)] : null); if (!x) return;
    const kg = Math.abs(kgAp(r, Sf)), fa = Math.abs(typeof r.fa === 'number' ? r.fa : 0);
    if (r.t === 'E' && !r.h) { x.ent.fa += fa; x.ent.kg += kg; entradas.push({ r, l: l!, kg, fa }); }
    else if (r.t === 'E' && r.h) { x.entPrev.fa += fa; x.entPrev.kg += kg; entradas.push({ r, l: { nave: r.nv!, material: r.ml!, nombre: r.n || '', donde: 'nave', proveedor: D.proveedores.find((p) => p.id === r.p)?.nombre ?? '', proveedor_id: r.p ?? null, albaran: r.a || '' }, kg, fa, h: true }); }
    else if (r.t === 'C' && !r.h) { x.con.fa += fa; x.con.kg += kg; }
    else if (r.t === 'C' && r.h) { x.conPrev.fa += fa; x.conPrev.kg += kg; }
    else if (r.t === 'A' && !r.h) { const sg = r.d ? 1 : -1; x.aju.fa += sg * fa; x.aju.kg += sg * kg; const mk = String(r.extra?.mot || 'sin'); x.ajuM[mk] = (x.ajuM[mk] || 0) + sg * kg; }
  });
  // arranque de la app dentro del mes: el inicial es el inventario físico de ese día
  const prim = D.movs.filter((r) => !r.h && r.f).map((r) => r.f).sort()[0] || null;
  const arranque = prim && prim > d1 && prim <= dn ? prim : null;
  // si además están apuntadas las entradas de antes del arranque, el mes sale completo: stock a día 1 = inventario − entradas previas + consumo previo
  const completo = !!arranque && Object.values(R).some((x) => x.entPrev.fa || x.entPrev.kg);
  if (completo) Object.values(R).forEach((x) => {
    x.inv = { fa: x.ini.fa, kg: x.ini.kg }; const entApp = x.ent, conApp = x.con;
    x.ini = { fa: x.inv.fa - x.entPrev.fa + x.conPrev.fa, kg: x.inv.kg - x.entPrev.kg + x.conPrev.kg, faN: NaN, kgN: NaN, faE: NaN, kgE: NaN };
    x.ent = { fa: entApp.fa + x.entPrev.fa, kg: entApp.kg + x.entPrev.kg }; x.con = { fa: conApp.fa + x.conPrev.fa, kg: conApp.kg + x.conPrev.kg };
  });
  Object.values(R).forEach((x) => {
    const eK = x.ini.kg + x.ent.kg - x.con.kg + x.aju.kg, eF = x.ini.fa + x.ent.fa - x.con.fa + x.aju.fa;
    x.cua = { kg: x.fin.kg - eK, fa: x.fin.fa - eF, ok: Math.abs(x.fin.kg - eK) < 5 && Math.abs(x.fin.fa - eF) < 0.5 };
    x.conTot = completo ? x.con : { fa: x.con.fa + x.conPrev.fa, kg: x.con.kg + x.conPrev.kg };
    if (completo && (x.ini.fa < -0.5 || x.ini.kg < -5)) x.cua.ok = false;
  });
  const gI = granallaKg(D, d0), gF = granallaKg(D, dn); let gE = 0, gC = 0, gA = 0; const gN: Record<string, number> = {}, gAj: Mov[] = [], gMov: Mov[] = [];
  ms.forEach((r) => { if (r.t === 'G' && typeof r.kg === 'number') { gMov.push(r); if (r.aj) { gA += r.kg; gAj.push(r); } else if (r.kg > 0) gE += r.kg; else { gC -= r.kg; const n = r.nv || ''; gN[n] = (gN[n] || 0) - r.kg; } } });
  const TI = (u?: string | null) => D.turnos.findIndex((t) => t.id === u);
  gMov.sort((a, b) => (a.f || '').localeCompare(b.f || '') || TI(a.u) - TI(b.u));
  const gCua = gF - (gI + gE - gC + gA);
  const coladas = D.lotes.map((l) => ({ l, s: Sf[l.id], donde: dondeEn(D, l, dn) })).filter((x) => x.s && (Math.abs(x.s.fa) > 0 || kgVis(x.s)))
    .sort((a, b) => nombreNave(D, a.l.nave).localeCompare(nombreNave(D, b.l.nave)) || a.l.material.localeCompare(b.l.material) || a.donde.localeCompare(b.donde) || (a.l.entrada || '').localeCompare(b.l.entrada || ''));
  const filas = lineas(D).map(([n, mt]) => R[key(n, mt)]).filter((x) => x.ini.kg || x.ent.kg || x.con.kg || x.aju.kg || x.fin.kg || x.conPrev.kg || x.ini.fa || x.fin.fa);
  return { m, d1, dn, d0, filas, entradas, coladas, arranque, completo, Sf, todoOk: filas.every((x) => x.cua.ok) && Math.abs(gCua) < 0.01,
    gran: { ini: gI, ent: gE, con: gC, aj: gA, fin: gF, nave: gN, ajustes: gAj, movs: gMov, cua: gCua, ok: Math.abs(gCua) < 0.01 } };
}
export const labIni = (I: InformeMes) => (I.completo ? `Stock ${dmy(I.d1)}` : I.arranque ? `Inventario ${dmy(I.arranque)}` : 'Stock inicial');
export const periodo = (I: InformeMes) => (I.completo
  ? `Del ${dmyA(I.d1)} al ${dmyA(I.dn)}. El stock a ${dmy(I.d1)} sale del inventario del ${dmyA(I.arranque)} quitando las entradas y sumando el consumo del ${dmy(I.d1)} al ${dmy(sumarDias(I.arranque!, -1))}.`
  : I.arranque ? `Del ${dmyA(I.arranque)} (inventario físico de arranque de la app) al ${dmyA(I.dn)}` : `Del ${dmyA(I.d1)} al ${dmyA(I.dn)}`);
export const nomLinea = (D: DatosColadas, x: { nave: string; mat: string }) => `${nombreNave(D, x.nave)} · ${nombreAl(D, x.mat)}`;
const codAl = (D: DatosColadas, id: string) => D.aleaciones.find((a) => a.id === id)?.codigo ?? '';

/** El resumen para pegar en un correo al responsable de compras. */
export function textoCierre(D: DatosColadas, I: InformeMes, V?: ReturnType<typeof valoracion>) {
  const L: string[] = [], sg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`;
  L.push(`CIERRE DE COLADA · ${Mayus(nomMes(I.m)).toUpperCase()}`); L.push(periodo(I));
  L.push(''); L.push('ALUMINIO');
  I.filas.forEach((x) => {
    L.push(`${nombreNave(D, x.nave)} · ${nombreAl(D, x.mat)} (${codAl(D, x.mat)})`);
    L.push(`  ${labIni(I)}: ${fmt(x.ini.fa)} f · ${fmt(x.ini.kg)} kg`);
    L.push(`  Entradas: ${fmt(x.ent.fa)} f · ${fmt(x.ent.kg)} kg`);
    L.push(`  Consumo: ${fmt(x.con.fa)} f · ${fmt(x.con.kg)} kg`);
    if (Math.round(x.aju.fa) || Math.round(x.aju.kg)) L.push(`  Ajustes por recuento: ${sg(x.aju.fa)} f · ${sg(x.aju.kg)} kg`);
    L.push(`  Stock final: ${fmt(x.fin.fa)} f · ${fmt(x.fin.kg)} kg (nave ${fmt(x.fin.faN)} f · externo ${fmt(x.fin.faE)} f)`);
    if (x.conPrev.kg > 0 && !I.completo) L.push(`  Consumo total del mes (con el anterior al arranque): ${fmt(x.conTot.fa)} f · ${fmt(x.conTot.kg)} kg`);
    if (!x.cua.ok) L.push(`  ¡No cuadra! Diferencia ${sg(x.cua.fa)} f · ${sg(x.cua.kg)} kg`);
  });
  if (V) {
    L.push(''); L.push('VALORACIÓN (al precio del mes)');
    D.aleaciones.forEach((a) => { const fs = V.filas.filter((f) => f.x.mat === a.id); if (!fs.length) return; const pv = V.precio[a.id]?.v ?? 0;
      L.push(`${a.nombre}${pv ? ` a ${eurKg(pv)} €/kg` : ' (sin precio)'}`);
      fs.forEach((f) => L.push(`  ${nombreNave(D, f.x.nave)}: consumo ${eur(f.con)} · stock final ${eur(f.fin)}`));
      if (fs.length > 1) L.push(`  Total ${a.nombre}: consumo ${eur(fs.reduce((t, f) => t + f.con, 0))} · stock final ${eur(fs.reduce((t, f) => t + f.fin, 0))}`); });
  }
  const g = I.gran; L.push(''); L.push('GRANALLA DE COBRE');
  L.push(`  ${I.arranque ? 'Inicial (arranque)' : 'Inicial'}: ${f2(g.ini)} kg`);
  L.push(`  Entradas: ${f2(g.ent)} kg`);
  const nv = Object.keys(g.nave).filter(Boolean);
  L.push(`  Consumo: ${f2(g.con)} kg${nv.length ? ` (${nv.map((n) => `${nombreNave(D, n)} ${f2(g.nave[n])}`).sort().join(' · ')})` : ''}`);
  if (Math.abs(g.aj) >= 0.05) L.push(`  Ajustes por recuento: ${g.aj > 0 ? '+' : '−'}${f2(Math.abs(g.aj))} kg`);
  L.push(`  Final: ${f2(g.fin)} kg`);
  if (!g.ok) L.push(`  ¡No cuadra! Diferencia ${f2(g.cua)} kg`);
  L.push(''); L.push(I.todoOk ? 'Todo cuadra: inicial + entradas − consumo ± ajustes = final.' : 'Hay líneas que no cuadran: revisar antes de enviar.');
  return L.join('\n');
}

// ---------- movimientos ----------
export interface Filtro { desde: string; hasta: string; tipo: string; nave: string; mat: string; turno: string; texto: string }
export const filtroVacio = (): Filtro => ({ desde: '', hasta: '', tipo: '', nave: '', mat: '', turno: '', texto: '' });
export interface FilaMov { r: Mov; i: { nave: string; mat: string; colada: string }; kg: number; fa: number }
export function filtrados(D: DatosColadas, f: Filtro): FilaMov[] {
  const S = saldos(D);
  const info = (r: Mov) => { const l = D.lotes.find((x) => x.id === (r.o || r.d)); return { nave: l ? l.nave : r.nv || '', mat: l ? l.material : r.ml || '', colada: l ? l.nombre : r.t === 'G' ? 'Granalla de cobre' : r.n || '' }; };
  return D.movs.filter((r) => {
    const i = info(r);
    if (f.desde && (!r.f || r.f < f.desde)) return false; if (f.hasta && (!r.f || r.f > f.hasta)) return false;
    if (f.tipo && r.t !== f.tipo) return false; if (f.nave && i.nave !== f.nave) return false; if (f.mat && i.mat !== f.mat) return false; if (f.turno && r.u !== f.turno) return false;
    if (f.texto) { const q = f.texto.toLowerCase(); if (!((i.colada || '').toLowerCase().includes(q) || (r.a || '').toLowerCase().includes(q) || (r.n || '').toLowerCase().includes(q))) return false; }
    return true;
  }).map((r) => { const i = info(r), sg = r.t === 'A' && r.o && !r.d ? -1 : 1; return { r, i, kg: sg * kgAp(r, S), fa: sg * (typeof r.fa === 'number' ? r.fa : 0) }; })
    .sort((a, b) => (b.r.f || '').localeCompare(a.r.f || '') || (b.r.ts || 0) - (a.r.ts || 0));
}
export const TIPOS: Record<string, string> = { C: 'Consumo', E: 'Entrada', A: 'Ajuste', G: 'Granalla de cobre', T: 'Traslado' };
export const tipoTxt = (r: Mov) => (r.t === 'G' && r.aj ? 'Ajuste granalla de cobre' : TIPOS[r.t] || r.t);
export function csvDe(D: DatosColadas, rows: FilaMov[]) {
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const out = [['Fecha', 'Tipo', 'Nave', 'Aleacion', 'Relevo', 'Colada', 'Kg', 'Fardos', 'Albaran', 'Nota'].map(esc).join(';')];
  rows.forEach(({ r, i, kg, fa }) => out.push([r.f || '', tipoTxt(r), nombreNave(D, i.nave), codAl(D, i.mat), D.turnos.find((t) => t.id === r.u)?.nombre ?? '', i.colada,
    String(Math.round(kg * 100) / 100).replace('.', ','), fa, r.a || '', r.n || ''].map(esc).join(';')));
  return '﻿' + out.join('\r\n');
}

// ---------- antes de cerrar ----------
export const AJ_GRANDE = 1400; // kg: unos 2 fardos
export const AJ_MOT: Record<string, string> = { con: 'Las hojas apuntaron mal el consumo', colada: 'Se apuntó en otra colada', ent: 'Error en una entrada', nose: 'No se sabe', sin: 'Sin motivo' };
/** El recuento de cierre vale del antepenúltimo día del mes al 3 del mes siguiente. */
export const ventanaCierre = (I: InformeMes): [string, string] => [sumarDias(I.dn, -2), sumarDias(I.dn, 3)];
export function recuentoCierre(D: DatosColadas, I: InformeMes) {
  const [a, b] = ventanaCierre(I), out: { nave: string; donde: 'nave' | 'externo'; n: number; hecho: string | null; parcial: string | null }[] = [];
  D.naves.forEach((nv) => (['nave', 'externo'] as const).forEach((dn) => {
    const ls = D.lotes.filter((l) => l.nave === nv.id && dondeEn(D, l, I.dn) === dn && I.Sf[l.id] && I.Sf[l.id].fa > 0); if (!ls.length) return;
    const ids = new Set(ls.map((l) => l.id));
    const marca = D.recFis.filter((r) => r.nave === nv.id && r.donde === dn && r.f >= a && r.f <= b).sort((x, y) => y.f.localeCompare(x.f))[0];
    const aj = D.movs.filter((r) => r.t === 'A' && !r.h && r.f >= a && r.f <= b && (ids.has(r.o!) || ids.has(r.d!)));
    out.push({ nave: nv.id, donde: dn, n: ls.length, hecho: marca ? marca.f : aj.length ? aj.map((r) => r.f).sort().pop()! : null, parcial: marca && marca.n < marca.de ? `${marca.n} de ${marca.de}` : null });
  }));
  return out.sort((x, y) => (x.donde === y.donde ? 0 : x.donde === 'nave' ? -1 : 1));
}
export const difBascula = (D: DatosColadas, d1: string, dn: string) => D.movs.filter((r) => r.t === 'E' && !r.h && typeof r.kb === 'number' && typeof r.kg === 'number' && r.f >= d1 && r.f <= dn)
  .map((r) => ({ r, l: D.lotes.find((x) => x.id === r.d), d: r.kb! - r.kg! })).filter((x) => Math.abs(x.d) > Math.max(50, x.r.kg! * 0.005)).sort((a, b) => a.r.f.localeCompare(b.r.f));
export interface Check { id: string; ok: boolean; aviso?: boolean; pend?: boolean; t: string; det: string | null; chips: { t: string; ok?: boolean; ir: Ir }[] }
/** A dónde lleva cada chip de «Antes de cerrar». */
export type Ir = { a: 'hueco'; f: string; u: string } | { a: 'entrada' } | { a: 'ficha'; id: string } | { a: 'restos' } | { a: 'recuento'; nave: string; donde: 'nave' | 'externo' } | { a: 'guiado' } | { a: 'apunte'; r: Mov };
export function checksCierre(D: DatosColadas, I: InformeMes): Check[] {
  const out: Check[] = [], h = hoy(), acabado = I.dn < h;
  const H = huecos(D, I.d1, I.dn), nH = H.reduce((a, d) => a + d.falta.length, 0);
  out.push({ id: 'huecos', ok: !nH, t: nH ? `${nH}${nH === 1 ? ' relevo sin consumo apuntado' : ' relevos sin consumo apuntado'}` : 'Todos los relevos tienen consumo apuntado',
    det: nH ? 'Si se trabajó, falta consumo y el stock sale de más. Si estuvo parado, márcalo como «no hubo consumo».' : null,
    chips: H.flatMap((d) => d.falta.map((x) => ({ t: `${x.g ? `Granalla ${nombreNave(D, x.n)}` : nombreNave(D, x.n)} · ${dmy(x.f)} · ${(D.turnos.find((t) => t.id === x.t)?.nombre ?? '').toLowerCase()}`, ir: { a: 'hueco' as const, f: x.f, u: x.t } }))) });
  const SA = D.movs.filter((r) => r.t === 'E' && r.sa && !r.h && r.f >= I.d1 && r.f <= I.dn), SF = I.entradas.filter((x) => !x.h && !x.r.sa && !x.r.ft);
  out.push({ id: 'alb', ok: !SA.length, aviso: !SA.length && SF.length > 0, t: SA.length ? `${SA.length}${SA.length === 1 ? ' entrada sin albarán' : ' entradas sin albarán'} (kilos estimados)` : `Todas las entradas tienen albarán${SF.length ? ` (${SF.length} sin foto)` : ''}`,
    det: SA.length ? 'Los kilos son estimados hasta que se completan con el albarán: la fábrica tendrá los del albarán.' : SF.length ? 'Sin foto no se puede comprobar el albarán si hay dudas con la fábrica.' : null,
    chips: (SA.map((r): Check['chips'][number] => ({ t: `${D.lotes.find((l) => l.id === r.d)?.nombre || 'Coladas por saber'} · ${dmy(r.f)} · ${fmt(r.kg)} kg`, ir: { a: 'entrada' } }))).concat(SF.slice(0, 8).map((x) => ({ t: `${x.l.nombre || '?'} · ${dmy(x.r.f)} · sin foto`, ir: { a: 'ficha', id: (x.l as Lote).id } }))) });
  const AJ = D.movs.filter((r) => r.t === 'A' && !r.h && r.f >= I.d1 && r.f <= I.dn && Math.abs(r.kg ?? 0) >= AJ_GRANDE).sort((a, b) => a.f.localeCompare(b.f));
  out.push({ id: 'aj', ok: true, aviso: AJ.length > 0, t: AJ.length ? `${AJ.length}${AJ.length === 1 ? ' ajuste de recuento grande' : ' ajustes de recuento grandes'} (2 fardos o más)` : 'Ningún recuento ha movido mucho el stock',
    det: AJ.length ? 'La fábrica no siempre los tiene: si su final no coincide, compara la diferencia con estos ajustes.' : null,
    chips: AJ.map((r) => { const l = D.lotes.find((x) => x.id === (r.o || r.d)); return { t: `${l?.nombre || '?'} · ${nombreNave(D, l?.nave)} · ${dmy(r.f)} · ${r.d ? '+' : '−'}${fmt(r.kg)} kg`, ir: { a: 'ficha' as const, id: l?.id ?? '' } }; }) });
  const RS = coladasConResto(D);
  out.push({ id: 'resto', ok: !RS.length, t: RS.length ? `${RS.length}${RS.length === 1 ? ' colada acabada con diferencia de peso' : ' coladas acabadas con diferencia de peso'}` : 'Ninguna colada acabada con kilos sueltos',
    det: RS.length ? 'Sus fardos pesados no suman lo mismo que el albarán. Apunta el ajuste para dejarlas a cero; si no, el cierre no cuadra.' : null,
    chips: RS.map((x) => ({ t: `${x.l.nombre} · ${x.kg > 0 ? 'sobran ' : 'faltan '}${fmt(Math.abs(x.kg))} kg`, ir: { a: 'restos' as const } })) });
  const BD = difBascula(D, I.d1, I.dn);
  out.push({ id: 'bas', ok: !BD.length, t: BD.length ? `${BD.length}${BD.length === 1 ? ' entrada con la báscula distinta del albarán' : ' entradas con la báscula distinta del albarán'}` : `Báscula y albaranes coinciden${I.entradas.some((x) => !x.h && typeof x.r.kb === 'number') ? '' : ' (no hay pesadas apuntadas)'}`,
    det: BD.length ? 'La fábrica cuenta los kilos del albarán. Si la báscula da menos, puede faltar material: reclámalo o apúntalo.' : null,
    chips: BD.map((x) => ({ t: `${x.l?.nombre || '?'} · ${dmy(x.r.f)} · albarán ${fmt(x.r.kg)} / báscula ${fmt(x.r.kb)} (${x.d > 0 ? '+' : '−'}${fmt(Math.abs(x.d))})`, ir: { a: 'apunte' as const, r: x.r } })) });
  const RC = recuentoCierre(D, I), falta = RC.filter((x) => !x.hecho), [va, vb] = ventanaCierre(I);
  out.push({ id: 'rc', ok: !falta.length, pend: !acabado && h < va,
    t: falta.length ? (!acabado && h < va ? `Recuento de cierre: hazlo el ${dmy(I.dn)} (o hasta el ${dmy(vb)})` : `Falta el recuento de cierre en ${falta.map((x) => `${nombreNave(D, x.nave)}${x.donde === 'externo' ? ' externo' : ' nave'}`).join(', ')}`) : 'Recuento de cierre hecho en todo',
    det: 'Contar todas las coladas el último día del mes (nave y almacén externo). Ese número es el final de este mes y el inicio del siguiente, para la app y para la fábrica.',
    chips: (falta.length && h >= va ? [{ t: '▶ Empezar el recuento de cierre guiado', ir: { a: 'guiado' } }] as Check['chips'] : [])
      .concat(RC.map((x) => ({ t: `${nombreNave(D, x.nave)} · ${x.donde === 'externo' ? 'externo' : 'nave'}${x.hecho ? ` ✓ ${dmy(x.hecho)}${x.parcial ? ` (${x.parcial})` : ''}` : ' · contar'}`, ok: !!x.hecho, ir: { a: 'recuento', nave: x.nave, donde: x.donde } } as Check['chips'][number]))) });
  return out;
}

/** El consumo como lo calcula la fábrica: desde su final del mes anterior (si está guardado). */
export function cuadreFab(D: DatosColadas, I: InformeMes) {
  const P = D.fab[mesPrevDe(I.m)] || {};
  return I.filas.map((x) => { const f = P[key(x.nave, x.mat)]; if (!f || f.fin == null) return null;
    const ini = f.fin, arr = x.ini.kg - ini, con = x.conTot.kg, fab = ini + x.ent.kg - x.fin.kg;
    return { x, ini, arr, con, aju: x.aju.kg, fab, ajuM: x.ajuM }; }).filter(Boolean) as { x: FilaMes; ini: number; arr: number; con: number; aju: number; fab: number; ajuM: Record<string, number> }[];
}
/** Los meses con apuntes de la app (los que solo tienen histórico no tienen cierre), el más reciente primero. */
export const mesesConApuntes = (D: DatosColadas) => [...new Set(D.movs.filter((r) => !r.h && r.f).map((r) => r.f.slice(0, 7)))].sort().reverse();
export const mesesConAlgo = (D: DatosColadas) => [...new Set(D.movs.filter((r) => r.f).map((r) => r.f.slice(0, 7)))].sort().reverse();
