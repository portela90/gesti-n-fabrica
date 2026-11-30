// Coladas, tanda 6b: los campos del generador de informes y los informes de serie (como la vieja, INF_COL y INF_COL_BASE de
// 10-generador-de-informes-comun-a-colada.js). Naves, aleaciones y relevos salen de los datos.
import type { BloqueInf, ConfInf, DefInf, Per } from '../componentes/Generador';
import { PERIODOS, perComun } from '../componentes/Generador';
import { bloques, dmyA, fmt, granallaKg, hoy, kgAp, nombreAl, nombreNave, nombreTurno, saldos, type DatosColadas, type Mov } from './datos';
import { f2, informeMes, textoCierre } from './informe';
import { valoracion } from './precio';
import { diaParte } from './Parte';

const en = (f: string | null | undefined, P: Per) => !!f && f >= P.d && f <= P.h;
function info(D: DatosColadas, r: Mov) {
  const l = D.lotes.find((x) => x.id === (r.o || r.d));
  return { nave: l ? l.nave : r.nv || '', mat: l ? l.material : r.ml || '', colada: l ? l.nombre : r.n || '', prov: l?.proveedor || D.proveedores.find((p) => p.id === r.p)?.nombre || '' };
}
const nl = (D: DatosColadas, n: string, m: string) => `${nombreNave(D, n) || '—'} · ${nombreAl(D, m) || '—'}`;
function grupo(D: DatosColadas, P: Per, t: Mov['t']) {
  const S = saldos(D), o: Record<string, { nave: string; mat: string; kg: number; fa: number; n: number }> = {};
  D.movs.forEach((r) => {
    if (r.t !== t || r.h || !en(r.f, P)) return; const i = info(D, r), k = `${i.nave}|${i.mat}`;
    const x = (o[k] ??= { nave: i.nave, mat: i.mat, kg: 0, fa: 0, n: 0 }); x.kg += Math.abs(kgAp(r, S)); x.fa += typeof r.fa === 'number' ? Math.abs(r.fa) : 0; x.n++;
  });
  return Object.values(o).sort((a, b) => nl(D, a.nave, a.mat).localeCompare(nl(D, b.nave, b.mat), 'es'));
}
type G = ReturnType<typeof grupo>[number];
const lin = (D: DatosColadas, x: G, o: Record<string, boolean>) => `- ${nl(D, x.nave, x.mat)}: ${[o.fa !== false ? `${fmt(x.fa)} fardos` : null, o.kg !== false ? `${fmt(x.kg)} kg` : null].filter(Boolean).join(' · ')}`;
const tot = (L: G[], o: Record<string, boolean>) => (L.length > 1 ? [`  Total: ${[o.fa !== false ? `${fmt(L.reduce((s, x) => s + x.fa, 0))} fardos` : null, o.kg !== false ? `${fmt(L.reduce((s, x) => s + x.kg, 0))} kg` : null].filter(Boolean).join(' · ')}`] : []);
const movsEn = (D: DatosColadas, t: Mov['t'], P: Per) => D.movs.filter((r) => r.t === t && !r.h && en(r.f, P)).sort((a, b) => a.f.localeCompare(b.f) || a.ts - b.ts);

export function bloquesColadas(D: DatosColadas): BloqueInf[] {
  return [
    { id: 'c_cons', grupo: 'Aluminio', nom: 'Consumo por nave y aleación', per: true, opts: [['fa', 'Fardos'], ['kg', 'Kilos']],
      texto: (P, o) => { const L = grupo(D, P, 'C'); return L.length ? [...L.map((x) => lin(D, x, o)), ...tot(L, o)] : ['Sin consumo en el periodo.']; },
      hoja: (P) => ({ nombre: 'Consumo', filas: grupo(D, P, 'C').map((x) => ({ Nave: nombreNave(D, x.nave), Aleación: nombreAl(D, x.mat), Fardos: x.fa, Kg: Math.round(x.kg) })) }) },
    { id: 'c_dia', grupo: 'Aluminio', nom: 'Consumo día a día', per: true,
      texto: (P) => {
        const o: Record<string, Record<string, number>> = {};
        movsEn(D, 'C', P).forEach((r) => { const i = info(D, r), k = nl(D, i.nave, i.mat).replace(' · ', ' '); const x = (o[r.f] ??= {}); x[k] = (x[k] || 0) + (typeof r.fa === 'number' ? Math.abs(r.fa) : 0); });
        const ds = Object.keys(o).sort(); return ds.length ? ds.map((d) => `- ${dmyA(d)}: ${Object.entries(o[d]).map(([k, v]) => `${k} ${fmt(v)} f`).join(' · ')}`) : ['Sin consumo en el periodo.'];
      },
      hoja: (P) => { const S = saldos(D); return { nombre: 'Consumo por día', filas: movsEn(D, 'C', P).map((r) => { const i = info(D, r);
        return { Fecha: dmyA(r.f), Relevo: nombreTurno(D, r.u), Nave: nombreNave(D, i.nave), Aleación: nombreAl(D, i.mat), Colada: i.colada, Fardos: typeof r.fa === 'number' ? Math.abs(r.fa) : '', Kg: Math.round(Math.abs(kgAp(r, S))) }; }) }; } },
    { id: 'c_rel', grupo: 'Aluminio', nom: 'Consumo por relevo', per: true,
      texto: (P) => {
        const S = saldos(D), o = new Map<string, { fa: number; kg: number }>();
        D.turnos.forEach((t) => o.set(t.id, { fa: 0, kg: 0 }));
        movsEn(D, 'C', P).forEach((r) => { const k = r.u || ''; if (!o.has(k)) o.set(k, { fa: 0, kg: 0 }); const x = o.get(k)!; x.fa += typeof r.fa === 'number' ? Math.abs(r.fa) : 0; x.kg += Math.abs(kgAp(r, S)); });
        const L = [...o.entries()].filter(([, x]) => x.fa || x.kg);
        return L.length ? L.map(([k, x]) => `- ${nombreTurno(D, k) || 'Sin relevo'}: ${fmt(x.fa)} fardos · ${fmt(x.kg)} kg`) : ['Sin consumo en el periodo.'];
      } },
    { id: 'c_ent', grupo: 'Aluminio', nom: 'Entradas de aluminio', per: true, opts: [['det', 'Detalle de cada entrada', false]],
      texto: (P, o) => {
        const L = grupo(D, P, 'E'); if (!L.length) return ['Sin entradas en el periodo.'];
        const out = [...L.map((x) => `${lin(D, x, {})} (${x.n} ${x.n === 1 ? 'entrada' : 'entradas'})`), ...tot(L, {})];
        if (o.det) { const S = saldos(D); movsEn(D, 'E', P).forEach((r) => { const i = info(D, r);
          out.push(`  · ${dmyA(r.f)} ${nl(D, i.nave, i.mat)} · ${i.colada}${i.prov ? ` · ${i.prov}` : ''}${r.a ? ` · alb. ${r.a}` : ''} · ${fmt(kgAp(r, S))} kg`); }); }
        return out;
      },
      hoja: (P) => { const S = saldos(D); return { nombre: 'Entradas', filas: movsEn(D, 'E', P).map((r) => { const i = info(D, r);
        return { Fecha: dmyA(r.f), Nave: nombreNave(D, i.nave), Aleación: nombreAl(D, i.mat), Colada: i.colada, Proveedor: i.prov, Albarán: r.a || '', Fardos: typeof r.fa === 'number' ? r.fa : '', Kg: Math.round(kgAp(r, S)) }; }) }; } },
    { id: 'c_aj', grupo: 'Aluminio', nom: 'Ajustes por recuento', per: true,
      texto: (P) => { const S = saldos(D), A = movsEn(D, 'A', P);
        return A.length ? A.map((r) => { const i = info(D, r), sg = r.o && !r.d ? -1 : 1;
          return `- ${dmyA(r.f)} ${nl(D, i.nave, i.mat)} · ${i.colada}: ${sg < 0 ? '−' : '+'}${fmt(Math.abs(kgAp(r, S)))} kg${r.n ? ` · ${r.n}` : ''}`; }) : ['Sin ajustes en el periodo.']; } },
    { id: 'c_stk', grupo: 'Aluminio', nom: 'Stock al final del periodo', per: true, opts: [['ne', 'Nave / externo'], ['dias', 'Días de material']],
      texto: (P, o) => { const B = Object.values(bloques(D, null, P.h).B).filter((b) => b.fa > 0 || b.kg > 0);
        return B.length ? B.map((b) => `- ${nl(D, b.nave, b.mat)}: ${fmt(b.fa)} f · ${fmt(b.kg)} kg${o.ne ? ` (nave ${fmt(b.faN)} f · externo ${fmt(b.faE)} f)` : ''}${o.dias && b.dias != null ? ` · para ${b.dias} días` : ''}`) : ['Sin stock.']; },
      hoja: (P) => ({ nombre: 'Stock', filas: Object.values(bloques(D, null, P.h).B).map((b) => ({ Nave: nombreNave(D, b.nave), Aleación: nombreAl(D, b.mat), Fardos: b.fa, Kg: Math.round(b.kg),
        'Fardos en nave': b.faN, 'Fardos externo': b.faE, 'Días de material': b.dias == null ? '' : b.dias })) }) },
    { id: 'c_gran', grupo: 'Granalla de cobre', nom: 'Granalla de cobre', per: true, opts: [['nave', 'Por nave'], ['queda', 'Lo que queda']],
      texto: (P, o) => {
        let con = 0, ent = 0; const nv: Record<string, number> = {};
        D.movs.forEach((r) => { if (r.t !== 'G' || r.aj || r.h || !en(r.f, P) || typeof r.kg !== 'number') return; if (r.kg < 0) { con -= r.kg; const n = nombreNave(D, r.nv) || 'Sin nave'; nv[n] = (nv[n] || 0) - r.kg; } else ent += r.kg; });
        const L = [`Consumida: ${f2(con)} kg${o.nave && Object.keys(nv).length ? ` (${Object.keys(nv).sort().map((n) => `${n} ${f2(nv[n])}`).join(' · ')})` : ''}`, `Entradas: ${f2(ent)} kg`];
        if (o.queda) L.push(`Quedan: ${f2(granallaKg(D, P.h))} kg`); return L;
      } },
    { id: 'c_cie', grupo: 'Cierre', nom: 'Cierre del mes (el mes de la fecha «hasta»)', per: true,
      texto: (P) => { const I = informeMes(D, P.h.slice(0, 7)); return textoCierre(D, I, D.precios.length ? valoracion(D, I) : undefined).split('\n').slice(1); } },
  ];
}
export const BASE_COLADAS: DefInf[] = [
  { id: 'b_parte', nom: 'Parte diario', desc: 'Para el jefe cada mañana', bloques: ['c_cons', 'c_stk', 'c_gran'], opts: {}, per: 'ud' },
  { id: 'b_sem', nom: 'Resumen semanal', bloques: ['c_cons', 'c_ent', 'c_gran', 'c_stk'], opts: {}, per: 'sem' },
  { id: 'b_mes', nom: 'Resumen del mes', desc: 'Consumo, entradas y ajustes', bloques: ['c_cons', 'c_ent', 'c_aj', 'c_gran', 'c_stk'], opts: {}, per: 'mesant' },
  { id: 'b_cie', nom: 'Cierre de mes', bloques: ['c_cie'], opts: {}, per: 'mesant' },
  { id: 'b_ent', nom: 'Entradas de aluminio', bloques: ['c_ent'], opts: { c_ent: { det: true } }, per: 'mes' },
];
export function confColadas(D: DatosColadas, app: string): ConfInf {
  return {
    app, bloques: bloquesColadas(D), base: BASE_COLADAS, perDef: 'ud',
    periodos: [['ud', 'Último parte'], ...PERIODOS],
    perDe: (k) => { if (k === 'ud') { const d = diaParte(D) || hoy(); return { d, h: d }; } return perComun(k); },
  };
}
