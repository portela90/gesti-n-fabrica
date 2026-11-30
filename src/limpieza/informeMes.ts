// Limpieza · informe mensual para el jefe (como la vieja, 04b-informe-mensual-jefe.js, del 30/11): por cada persona, días trabajados; horas
// de su jornada, por sustitución, extra y fuera de presupuesto; sus ausencias con su nota; a quién cubrió y quién le cubrió; la bolsa al
// cierre; y su mes día a día. Las mismas cuentas que las horas del Resumen (sustDelDia) y que el Excel mensual de Personal (la bolsa).
// PDF para leer y Excel con el detalle. No toca la base de datos.
import { dec, fCorta, fDM, fDMA, quienDe, sumaD, sustDelDia, type DiaH, type Sust, type TrabInf } from './informe';
import { resumenMes, type DiaHoras } from '../personal/horas';
import { cab, libro, nuevoPDF, type Celda } from '../componentes/informes';

const FALTA: Record<string, string> = { baja: 'Baja', vacaciones: 'Vacaciones', permiso: 'Permiso', formacion: 'Formación', compensa: 'Compensa horas de la bolsa', otro: 'Otra falta' };
const n = (x: unknown) => Number(x ?? 0) || 0;
const r2 = (x: number) => Math.round(x * 100) / 100;
const hT = (x: number) => `${dec(r2(x))} h`;
const o = (x: number) => (x ? hT(x) : '—');
const plural = (k: number, a: string, b: string) => `${k} ${k === 1 ? a : b}`;
export const mesNom = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 15).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
const finMes = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).toLocaleDateString('sv-SE');

export interface DiaInf { f: string; tipo: 'trabaja' | 'cubre' | 'falta' | 'libra'; txt: string; h: number; jor: number; sj: number; em: number; mas: number; fu: number;
  tr: number; falta: string | null; nota: string; lecubre: string; cubre: string; dow: number; festivo: boolean }
export interface Tot { dias: number; h: number; jor: number; sj: number; em: number; mas: number; fu: number; ew: number; sa: number; fes: number; tr: number; prev: number;
  cubD: number; cubH: number; cubA: Record<string, number>; fal: Record<string, number> }
export interface PersonaMes { id: string; nombre: string; jornada: string | null; horas_semana: number | null; L: DiaInf[]; T: Tot; B: { ini: number; dl: number; fin: number } | null }
export interface Ausencia { nombre: string; mot: string; de: string; ha: string; nat: number; lab: number; nota: string; cub: string; dc: number; hc: number; sjc: number }
export interface InformeMes { ym: string; ini: string; fin: string; lim: string; P: PersonaMes[]; A: Ausencia[]; sinAct: string[] }

/** Los datos del informe de un mes («2026-11»). dias: los de Personal de ese mes; diasBolsa: desde que cuenta la bolsa (para la bolsa). */
export function datosInformeMes(ym: string, dias: DiaH[], S: Sust[], trabajos: TrabInf[], hoyF: string, bolsaInicio: string | null, diasBolsa: DiaHoras[]): InformeMes {
  const ini = `${ym}-01`, fin = finMes(ym), lim = fin < hoyF ? fin : sumaD(hoyF, -1);
  const nom = new Map<string, string>(); dias.forEach((d) => nom.set(d.persona_id, d.nombre));
  // trabajos hechos por persona y día (para que se vea que trabajó)
  const TR = new Map<string, number>();
  trabajos.filter((t) => t.estado === 'hecho').forEach((t) => quienDe(t).forEach((q) => { const k = `${t.fecha}|${q}`; TR.set(k, (TR.get(k) ?? 0) + 1); }));
  const bolsa = new Map<string, { ini: number; dl: number; fin: number }>();
  if (bolsaInicio && diasBolsa.length) resumenMes(diasBolsa, ym, bolsaInicio, hoyF).forEach((f) => {
    if (f.bolsaFin != null) bolsa.set(f.persona_id, { ini: f.bolsaInicio ?? 0, dl: f.bolsaVariacion ?? 0, fin: f.bolsaFin });
  });
  const porP = new Map<string, DiaH[]>();
  dias.filter((d) => d.fecha >= ini && d.fecha <= lim).forEach((d) => porP.set(d.persona_id, [...(porP.get(d.persona_id) ?? []), d]));
  const P: PersonaMes[] = [], sinAct: string[] = [];
  [...porP.values()].map((ds) => ds.sort((a, b) => a.fecha.localeCompare(b.fecha))).sort((a, b) => a[0].nombre.localeCompare(b[0].nombre, 'es')).forEach((ds) => {
    const p = ds[0];
    const L: DiaInf[] = ds.map((d) => {
      const h = n(d.horas), festivo = d.tipo_dia === 'festivo', esp = festivo ? 0 : n(d.prevista);
      const su = sustDelDia(d, S, dias);
      // a quién cubre ese día (si quien falta tenía que trabajar) y quién le cubre a él
      const cubreS = S.find((x) => x.sustituto === d.persona_id && d.fecha >= x.desde && d.fecha <= x.hasta && n(dias.find((y) => y.persona_id === x.ausente && y.fecha === d.fecha)?.horario) > 0);
      const leS = S.find((x) => x.ausente === d.persona_id && d.fecha >= x.desde && d.fecha <= x.hasta);
      const em = Math.min(n(d.extra_mano), h), sj = Math.min(su.h, Math.max(0, h - em)), jor = Math.min(esp, Math.max(0, h - em - sj)), mas = Math.max(0, h - em - sj - jor);
      const tr = TR.get(`${d.fecha}|${d.nombre}`) ?? 0, nota = (d.nota ?? '').trim();
      const lecubre = leS ? nom.get(leS.sustituto) ?? '' : '', cubre = cubreS && h > 0 ? nom.get(cubreS.ausente) ?? '' : '';
      let tipo: DiaInf['tipo'], txt: string;
      if (d.falta) {
        tipo = 'falta';
        txt = `${d.falta === 'compensa' ? 'No viene: compensa horas de la bolsa' : FALTA[d.falta] ?? d.falta}${nota ? `: ${nota}` : ''}${leS ? (lecubre ? ` · le cubre ${lecubre}` : ' · nadie le cubre') : ''}`;
      } else if (h > 0) {
        tipo = cubre ? 'cubre' : 'trabaja';
        const q: string[] = [cubre ? `Cubre a ${cubre}${cubreS?.nota ? ` (${cubreS.nota})` : ''}` : festivo ? 'Trabaja en festivo' : n(d.horario) > 0 ? 'Su jornada' : 'Trabaja (no tenía horario ese día)'];
        if (sj > 0) q.push(`${hT(sj)} de más por la sustitución`);
        if (mas > 0) q.push(`${hT(mas)} de más sobre su horario`);
        if (em > 0) q.push(`${hT(em)} extra pagada`);
        if (n(d.fuera) > 0) q.push(`${hT(n(d.fuera))} fuera de presupuesto`);
        if (nota) q.push(`motivo: ${nota}`);
        txt = q.join(' · ');
      } else {
        tipo = 'libra';
        txt = festivo ? 'Festivo' : n(d.horario) > 0 ? 'No trabajó' : 'Libra';
        if (nota) txt += ` · ${nota}`;
      }
      return { f: d.fecha, tipo, txt, h, jor, sj, em, mas, fu: Math.min(n(d.fuera), h), tr, falta: d.falta, nota, lecubre, cubre, dow: d.dow, festivo };
    });
    const T: Tot = { dias: 0, h: 0, jor: 0, sj: 0, em: 0, mas: 0, fu: 0, ew: 0, sa: 0, fes: 0, tr: 0, prev: 0, cubD: 0, cubH: 0, cubA: {}, fal: {} };
    L.forEach((r, i) => {
      T.prev += ds[i].tipo_dia === 'festivo' ? 0 : n(ds[i].prevista); T.tr += r.tr;
      if (r.h > 0) {
        T.dias++; T.h += r.h; T.jor += r.jor; T.sj += r.sj; T.em += r.em; T.mas += r.mas; T.fu += r.fu;
        if (r.em > 0) { if (r.festivo || r.dow === 0) T.fes += r.em; else if (r.dow === 6) T.sa += r.em; else T.ew += r.em; }
      }
      if (r.cubre) { T.cubD++; T.cubH += r.h; T.cubA[r.cubre] = (T.cubA[r.cubre] ?? 0) + 1; }
      if (r.falta) T.fal[r.falta] = (T.fal[r.falta] ?? 0) + 1;
    });
    if (!T.prev && !T.h && !Object.keys(T.fal).length) { sinAct.push(p.nombre); return; }
    P.push({ id: p.persona_id, nombre: p.nombre, jornada: p.jornada, horas_semana: p.horas_semana, L, T, B: bolsa.get(p.persona_id) ?? null });
  });
  // ausencias: días seguidos con la misma falta = una; con su nota y quién le cubrió (y lo que trabajó quien cubrió esos días)
  const A: Ausencia[] = [];
  P.forEach((p) => {
    let g: (Ausencia & { k: string; notas: string[] }) | null = null;
    const cierra = () => { if (g) { g.nota = g.notas.join(' · '); A.push(g); g = null; } };
    p.L.forEach((r, i) => {
      if (r.falta) {
        const lab = n(porP.get(p.id)?.[i]?.horario) > 0 ? 1 : 0;
        if (g && g.k === r.falta && sumaD(g.ha, 1) === r.f) { g.ha = r.f; g.nat++; g.lab += lab; if (r.nota && !g.notas.includes(r.nota)) g.notas.push(r.nota); if (!g.cub && r.lecubre) g.cub = r.lecubre; }
        else { cierra(); g = { k: r.falta, nombre: p.nombre, mot: FALTA[r.falta] ?? r.falta, de: r.f, ha: r.f, nat: 1, lab, nota: '', notas: r.nota ? [r.nota] : [], cub: r.lecubre, dc: 0, hc: 0, sjc: 0 }; }
      } else cierra();
    });
    cierra();
  });
  A.forEach((a) => {   // lo que trabajó quien cubrió, esos días
    const q = P.find((p) => p.nombre === a.cub); if (!q) return;
    q.L.filter((r) => r.f >= a.de && r.f <= a.ha && r.cubre === a.nombre && r.h > 0).forEach((r) => { a.dc++; a.hc += r.h; a.sjc += r.sj; });
  });
  A.sort((a, b) => a.de.localeCompare(b.de) || a.nombre.localeCompare(b.nombre, 'es'));
  return { ym, ini, fin, lim, P, A, sinAct };
}

const jornadaTxt = (p: PersonaMes) => `${p.jornada === 'completa' ? 'Jornada completa' : p.jornada === 'parcial' ? 'Jornada parcial' : 'Jornada sin poner'}${p.horas_semana ? ` (${p.horas_semana} h a la semana)` : ''}`;
const ausTxt = (p: PersonaMes) => Object.entries(p.T.fal).map(([k, v]) => `${v} ${(FALTA[k] ?? k).toLowerCase()}`).join(', ') || '—';
const cuando = (a: Ausencia) => (a.de === a.ha ? `el ${fCorta(a.de)}` : `del ${fCorta(a.de)} al ${fCorta(a.ha)}`);

/** Frases para que se entienda sin mirar las tablas. */
export function frasesPersona(p: PersonaMes, I: InformeMes) {
  const T = p.T, F: string[] = [];
  F.push(`Trabajó ${plural(T.dias, 'día', 'días')} y ${hT(T.h)}: ${hT(T.jor)} de su jornada${T.sj ? `, ${hT(T.sj)} de más por sustituir a otra persona` : ''}${T.em ? `, ${hT(T.em)} extra pagadas` : ''}${T.mas ? `, ${hT(T.mas)} de más sobre su horario` : ''}.${T.fu ? ` De esas horas, ${hT(T.fu)} fuera de presupuesto.` : ''}`);
  const ca = Object.keys(T.cubA);
  if (ca.length) F.push(`Cubrió a otra persona ${plural(T.cubD, 'día', 'días')} (${hT(T.cubH)} trabajadas esos días): ${ca.map((k) => `${k}, ${plural(T.cubA[k], 'día', 'días')}`).join('; ')}.`);
  const mis = I.A.filter((a) => a.nombre === p.nombre);
  F.push(mis.length ? `Ausencias: ${mis.map((a) => `${a.mot.toLowerCase()} ${cuando(a)}${a.nota ? ` (${a.nota})` : ''}${a.cub ? `, le cubrió ${a.cub}` : ''}`).join('; ')}.` : 'No tuvo ninguna ausencia.');
  if (p.B) F.push(`Bolsa de horas: empezó el mes con ${hT(p.B.ini)}, ${p.B.dl >= 0 ? 'suma' : 'resta'} ${hT(Math.abs(p.B.dl))} y queda en ${hT(p.B.fin)} (se cierra cada domingo).`);
  return F;
}

const COMO: [string, string][] = [
  ['Días trabajados', 'días en que la persona tiene horas trabajadas (más de 0 h).'],
  ['Horas trabajadas', 'lo que trabajó cada día: lo apuntado en Personal o, si no, las de su horario.'],
  ['De su jornada', 'las horas de su horario normal.'],
  ['Por sustitución', 'cuando cubre a alguien que falta y la jornada de esa persona es más larga que la suya: las horas de más que hace por cubrirle.'],
  ['Extra pagadas', 'horas que se pagan como extra (apuntadas a mano), separadas en el Excel en entre semana, sábado y domingo o festivo.'],
  ['Otras de más', 'horas por encima de su horario que no son ni sustitución ni extra pagada. En jornada completa van a la bolsa de horas.'],
  ['Fuera de presupuesto', 'de las horas trabajadas, las que no paga el servicio. Ya están dentro de las trabajadas. Cada día lleva su motivo.'],
  ['Ausencias', 'baja, vacaciones, permiso, formación, compensa u otra falta. «Días» son días naturales del mes; entre paréntesis, los que tenía que trabajar.'],
  ['Le cubrió', 'quién hizo su trabajo esos días y las horas que trabajó mientras cubría (y de ellas, las de más por la sustitución).'],
  ['Bolsa de horas', 'solo jornada completa. Cada semana (lunes a domingo) lo trabajado se compara con sus horas de contrato: lo que sobra se guarda y lo que falta se resta. La baja, las vacaciones, el permiso, la formación y los festivos no restan; «otra falta» y «compensa» sí.'],
  ['Día a día', 'una página por persona con cada día del mes: en azul los días que cubre a otra persona, en naranja sus ausencias y en gris los días que libra.'],
];

/** El PDF: resumen, lo más importante, por persona, ausencias, cómo leerlo y una página por persona. */
export async function pdfMes(I: InformeMes, quien: string, unidad: string, pr?: (t: string, p: number) => void) {
  const { doc, W, M, s, tabla, titulo, cabecera, cajas, pie } = await nuevoPDF();
  const sub = `${unidad} · ${mesNom(I.ym)} · del ${fDMA(I.ini)} al ${fDMA(I.lim)}${I.lim < I.fin ? ' (mes en curso: datos hasta ayer)' : ''}`;
  const parrafo = (t: string, ind = 0) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); const L = doc.splitTextToSize(t, W - 2 * M - ind);
    L.forEach((l: string) => { if (s.y > 282) { doc.addPage(); s.y = 16; } doc.text(l, M + ind, s.y); s.y += 4.3; }); s.y += 1.5; };
  const punto = (t: string) => { if (s.y > 278) { doc.addPage(); s.y = 16; } doc.setFillColor(31, 78, 121); doc.circle(M + 1.3, s.y - 1.1, 0.8, 'F'); parrafo(t, 4); };
  const S0 = { dias: 0, h: 0, jor: 0, sj: 0, em: 0, mas: 0, fu: 0 };
  I.P.forEach((p) => (Object.keys(S0) as (keyof typeof S0)[]).forEach((k) => { S0[k] += p.T[k]; }));
  const dAus = I.A.reduce((t, a) => t + a.nat, 0);
  cabecera('Informe mensual de limpieza: horas y ausencias', sub);
  cajas([['Personas', String(I.P.length)], ['Días trabajados', String(S0.dias)], ['Horas trabajadas', hT(S0.h)], ['De su jornada', hT(S0.jor)],
    ['Por sustitución', hT(S0.sj)], ['Extra pagadas', hT(S0.em)], ['Fuera de presupuesto', hT(S0.fu)], ['Días de ausencia', String(dAus)]]);
  titulo('Lo más importante del mes');
  I.A.filter((a) => a.cub).forEach((a) => punto(`${a.cub} cubrió a ${a.nombre} ${cuando(a)} por ${a.mot.toLowerCase()}${a.nota ? ` (${a.nota})` : ''}: ${plural(a.dc, 'día trabajado', 'días trabajados')}, ${hT(a.hc)}${a.sjc ? `, de ellas ${hT(a.sjc)} de más por la sustitución` : ''}.`));
  I.A.filter((a) => !a.cub).forEach((a) => punto(`${a.nombre}: ${a.mot.toLowerCase()} ${cuando(a)}${a.nota ? ` (${a.nota})` : ''}.`));
  if (!I.A.length) punto('Nadie ha faltado este mes.');
  I.P.filter((p) => p.T.fu > 0).forEach((p) => punto(`${p.nombre} hizo ${hT(p.T.fu)} fuera de presupuesto (el motivo de cada día está en su página).`));
  I.P.filter((p) => p.T.em > 0).forEach((p) => { const q = [p.T.ew ? `${hT(p.T.ew)} entre semana` : '', p.T.sa ? `${hT(p.T.sa)} en sábado` : '', p.T.fes ? `${hT(p.T.fes)} en domingo o festivo` : ''].filter(Boolean);
    punto(`${p.nombre} hizo ${hT(p.T.em)} extra pagadas${q.length ? ` (${q.join(', ')})` : ''}.`); });
  s.y += 2; titulo('Resumen por persona');
  tabla(['Persona', 'Jornada', 'Días trab.', 'Horas trab.', 'De su jornada', 'Por sustitución', 'Extra pagadas', 'Otras de más', 'Fuera de presup.', 'Ausencias', 'Bolsa al cierre'],
    [...I.P.map((p) => [p.nombre, p.jornada === 'completa' ? 'Completa' : p.jornada === 'parcial' ? 'Parcial' : '—', p.T.dias, hT(p.T.h), o(p.T.jor), o(p.T.sj), o(p.T.em), o(p.T.mas), o(p.T.fu), ausTxt(p), p.B ? hT(p.B.fin) : '—']),
      ['Total', '', S0.dias, hT(S0.h), hT(S0.jor), hT(S0.sj), hT(S0.em), hT(S0.mas), hT(S0.fu), `${dAus} días`, '']],
    { styles: { fontSize: 7.4, cellPadding: 1.2, overflow: 'linebreak' }, columnStyles: { 0: { cellWidth: 28, fontStyle: 'bold' } } });
  if (I.sinAct.length) parrafo(`Sin horario ni horas este mes (no salen): ${I.sinAct.join(', ')}.`);
  doc.addPage(); s.y = 16; titulo('Ausencias y quién cubrió');
  if (I.A.length) tabla(['Quién faltó', 'Motivo', 'Días', 'Cuántos', 'Nota', 'Le cubrió', 'Horas de quien cubrió'],
    I.A.map((a) => [a.nombre, a.mot, a.de === a.ha ? fCorta(a.de) : `${fCorta(a.de)} al ${fCorta(a.ha)}`, `${a.nat}${a.nat !== a.lab ? ` (${a.lab} laborables)` : ''}`, a.nota || '—', a.cub || 'Nadie',
      a.cub ? `${hT(a.hc)} en ${plural(a.dc, 'día', 'días')}${a.sjc ? ` (${hT(a.sjc)} de más)` : ''}` : '—']), { styles: { fontSize: 8, cellPadding: 1.4, overflow: 'linebreak' } });
  else parrafo('Nadie ha faltado este mes.');
  titulo('Cómo leer este informe');
  COMO.forEach(([a, b]) => { if (s.y > 276) { doc.addPage(); s.y = 16; } doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(a, M, s.y);
    doc.setFont('helvetica', 'normal'); const L = doc.splitTextToSize(b, W - 2 * M - 40); doc.text(L, M + 40, s.y); s.y += Math.max(1, L.length) * 4.1 + 1.6; });
  let k = 0;
  for (const p of I.P) {
    k++; pr?.(`Página de ${p.nombre}…`, 20 + (65 * k) / Math.max(1, I.P.length));
    doc.addPage(); cabecera(p.nombre, `${jornadaTxt(p)} · ${mesNom(I.ym)}`);
    const aus = Object.values(p.T.fal).reduce((t, v) => t + v, 0);
    cajas([['Días trabajados', String(p.T.dias)], ['Horas trabajadas', hT(p.T.h)], ['Por sustitución', hT(p.T.sj)], ['Días cubriendo a otros', String(p.T.cubD)],
      ['Días de ausencia', String(aus)], ['Bolsa al cierre', p.B ? hT(p.B.fin) : '—']]);
    frasesPersona(p, I).forEach(punto); s.y += 1;
    tabla(['Día', 'Lo que pasó', 'Horas trab.', 'Su jornada', 'Sustitución', 'Extra', 'Otras de más', 'Fuera presup.', 'Trabajos'],
      [...p.L.map((r) => [fCorta(r.f), r.txt, o(r.h), o(r.jor), o(r.sj), o(r.em), o(r.mas), o(r.fu), r.tr || '—']),
        ['Total', '', hT(p.T.h), hT(p.T.jor), hT(p.T.sj), hT(p.T.em), hT(p.T.mas), hT(p.T.fu), String(p.T.tr)]],
      { styles: { fontSize: 7.2, cellPadding: 1, overflow: 'linebreak' }, alternateRowStyles: {},
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        didParseCell: (c: any) => { if (c.section !== 'body') return; const r = p.L[c.row.index];
          if (!r) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fillColor = [226, 234, 242]; return; }
          if (r.tipo === 'falta') c.cell.styles.fillColor = [253, 236, 214]; else if (r.tipo === 'cubre') c.cell.styles.fillColor = [221, 236, 250]; else if (r.tipo === 'libra') c.cell.styles.textColor = [150, 160, 170]; } });
  }
  pie(quien, unidad);
  return doc.output('blob') as Blob;
}

/** El Excel: resumen por persona, ausencias y quién cubrió, y el día a día de todos. */
export async function excelMes(I: InformeMes) {
  const FK = ['baja', 'vacaciones', 'permiso', 'formacion', 'compensa', 'otro'];
  const res: Celda[][] = [[`Informe mensual de limpieza: horas y ausencias · ${mesNom(I.ym)}, del ${fDMA(I.ini)} al ${fDMA(I.lim)}`], [],
    cab(['Persona', 'Jornada', 'Horas a la semana', 'Días trabajados', 'Horas trabajadas', 'De su jornada', 'Por sustitución', 'Otras de más', 'Extra entre semana', 'Extra sábado',
      'Extra domingo y festivo', 'Fuera de presupuesto (ya dentro)', 'Horas previstas', 'Días cubriendo', 'A quién cubrió', ...FK.map((k) => FALTA[k]), 'Bolsa al empezar', 'Bolsa: variación', 'Bolsa al cierre', 'Trabajos hechos']),
    ...I.P.map((p) => { const T = p.T; return [p.nombre, p.jornada === 'completa' ? 'Completa' : p.jornada === 'parcial' ? 'Parcial' : '', p.horas_semana ?? '', T.dias, r2(T.h), r2(T.jor), r2(T.sj), r2(T.mas),
      r2(T.ew), r2(T.sa), r2(T.fes), r2(T.fu), r2(T.prev), T.cubD, Object.entries(T.cubA).map(([k, v]) => `${k}: ${v} días`).join('; '), ...FK.map((k) => T.fal[k] ?? 0),
      p.B ? r2(p.B.ini) : '', p.B ? r2(p.B.dl) : '', p.B ? r2(p.B.fin) : '', T.tr] as Celda[]; })];
  const aus: Celda[][] = [cab(['Quién faltó', 'Motivo', 'Desde', 'Hasta', 'Días naturales', 'Días laborables', 'Nota', 'Le cubrió', 'Días que trabajó quien cubrió', 'Horas de quien cubrió', 'De ellas, de más por sustitución']),
    ...I.A.map((a) => [a.nombre, a.mot, fDMA(a.de), fDMA(a.ha), a.nat, a.lab, a.nota, a.cub || 'Nadie', a.cub ? a.dc : '', a.cub ? r2(a.hc) : '', a.cub ? r2(a.sjc) : ''] as Celda[])];
  // «Quién cubre»: una sola columna con la frase entera (como la vieja desde el 30/11)
  const cobertura = (r: DiaInf) => (r.tipo === 'falta' ? (r.lecubre ? `Le cubre ${r.lecubre}` : 'Nadie le cubre') : r.cubre ? `Cubre a ${r.cubre}` : '');
  const dd: Celda[][] = [cab(['Persona', 'Fecha', 'Día', 'Lo que pasó', 'Horas trabajadas', 'De su jornada', 'Por sustitución', 'Extra pagadas', 'Otras de más', 'Fuera de presupuesto', 'Ausencia', 'Nota de la ausencia', 'Quién cubre', 'Trabajos hechos']),
    ...I.P.flatMap((p) => p.L.map((r) => [p.nombre, fDMA(r.f), fCorta(r.f).split(' ')[0], r.txt, r2(r.h), r2(r.jor), r2(r.sj), r2(r.em), r2(r.mas), r2(r.fu),
      r.falta ? FALTA[r.falta] ?? r.falta : '', r.falta ? r.nota : '', cobertura(r), r.tr] as Celda[]))];
  return libro([
    { nombre: 'Resumen', filas: res, anchos: [28, 11, 10, 9, 10, 10, 10, 10, 10, 10, 10, 14, 11, 10, 40, 8, 8, 8, 8, 8, 8, 10, 10, 10, 9] },
    { nombre: 'Ausencias y quién cubrió', filas: aus, anchos: [28, 14, 11, 11, 8, 10, 40, 24, 10, 10, 12] },
    { nombre: 'Día a día', filas: dd, anchos: [26, 11, 6, 60, 9, 9, 9, 9, 9, 9, 14, 30, 30, 9] },
  ]);
}
export { fDM };
