// Coladas → Consumo, como la vieja (03-consumo-por-relevo.js, 03b-consumo-por-kilos.js, 03e-consumo-del-mes.js, 02 vHuecos):
// mosaicos de Consumo del mes, Recuento diario (Recuento.tsx), Por relevo, Por kilos, Apunte suelto, Falta por apuntar, Horneros
// (Horneros.tsx) y Diferencias de peso.
import { useMemo, useState, type ReactNode } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import {
  aFila, bloques, candado, col, colorAl, dmy, fifoLista, fmt, hoy, key, lineas, nombreAl, nombreLinea, nombreNave, nombreTurno, numES, saldos,
  type DatosColadas, type Est, type Mov,
} from './datos';
import {
  cmpTxt, coladasConResto, consumoCmp, diaSem, fifoReparto, huecos, kgRaro, leerKilos, mediaCol, MESC3, pctCmp, sigTurno, textoYa, yaEnRelevo, type Hueco,
} from './dia';
import { RecuentoDiario } from './Recuento';
import { HojaCobre } from './Cobre';
import { cargasCobre, cg } from './cobre';
import { Horneros, puestosHoy } from './Horneros';
import { recuentoHoy } from './Parte';

const GRANALLA = '#D08A57';
type Vista = '' | 'mes' | 'rdiario' | 'relevo' | 'kilos' | 'suelto' | 'huecos' | 'horn' | 'restos' | 'cobre';
export interface Tile { v: string; id: string; st: Est; dot?: string; t: string; big: string; u: string; sub: string; pill?: string; extra?: ReactNode; fn: () => void }
const PILL: Record<Est, string> = { bad: 'chapa sin-cuadrar', warn: 'chapa pendiente', ok: 'chapa firmado', na: 'chapa sin' };

/** Panel de mosaicos (igual que Stock): al tocar uno se abre su ventana; en el ordenador, los mosaicos quedan a la izquierda. */
export function Panel({ tiles, vista, setVista, titulo, children }: { tiles: Tile[]; vista: string; setVista: (v: string) => void; titulo: string; children: ReactNode }) {
  const tile = (x: Tile, mini: boolean) => (
    <button key={x.id} type="button" className={`col-tile s-${x.st}${mini ? ' mini' : ''}${mini && vista === x.v ? ' on' : ''}`} onClick={x.fn} aria-label={x.t}>
      <span className="col-tile-hd">{x.dot && <span className="col-dot" style={{ background: x.dot }} />}<span className="col-tile-t">{x.t}</span>{x.pill && !mini && <span className={PILL[x.st]}>{x.pill}</span>}</span>
      {x.big !== '' && <span className="col-tile-big"><b>{x.big}</b>{x.u && <span> {x.u}</span>}</span>}
      <span className="col-tile-sub">{x.sub}</span>{!mini && x.extra}
    </button>);
  if (!vista) return <div className="col-grid">{tiles.map((x) => tile(x, false))}</div>;
  return (
    <div className="col-pan">
      <aside className="col-side" aria-label="Ventanas"><button type="button" className="boton sec peq" onClick={() => setVista('')}>← Panel</button>{tiles.map((x) => tile(x, true))}</aside>
      <div className="col-det">
        <div className="col-det-hd"><button type="button" className="boton sec peq col-volver-m" onClick={() => setVista('')}>← Panel</button><h2 className="titulo-ir">{titulo}</h2></div>
        {children}
      </div>
    </div>
  );
}

export function Consumo({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  // «Apuntar ahora» desde Stock → Falta por apuntar: abre «Por relevo» con ese día y relevo
  const [ir] = useState<{ f: string; u: string } | null>(() => { try { const v = sessionStorage.getItem('coladas.relevo.ir'); sessionStorage.removeItem('coladas.relevo.ir'); return v ? JSON.parse(v) : null; } catch { return null; } });
  // «Volver al recuento» desde Entrada: abre el recuento diario
  const [vista, setVista] = useState<Vista>(() => { if (ir) return 'relevo'; try { const v = sessionStorage.getItem('coladas.consumo.ir'); sessionStorage.removeItem('coladas.consumo.ir'); if (['mes', 'rdiario', 'relevo', 'kilos', 'suelto', 'huecos', 'horn', 'restos', 'cobre'].includes(v ?? '')) return v as Vista; } catch { /* sin almacenamiento */ } return ''; });
  const [relevoIni, setRelevoIni] = useState<{ f: string; u: string } | null>(ir);
  const H = useMemo(() => huecos(D), [D]);
  const nH = H.reduce((s, d) => s + d.falta.length, 0);
  const C = useMemo(() => consumoCmp(D), [D]);
  const RS = useMemo(() => coladasConResto(D), [D]);
  const ult = D.movs.filter((r) => r.t === 'C' && !r.h && r.f && r.u).sort((a, b) => (a.f + D.turnos.findIndex((t) => t.id === a.u)).localeCompare(b.f + D.turnos.findIndex((t) => t.id === b.u))).pop();
  const t = C.tot, dd = +hoy().slice(8, 10);
  // recuento diario: hecho hoy en todas las naves con coladas en nave, o en alguna
  const SS = useMemo(() => saldos(D), [D]);
  const navesRD = D.naves.filter((n) => lineas(D).some(([a, m]) => a === n.id && fifoLista(D, a, m, SS).length));
  const nT = navesRD.length || 1, nH2 = D.naves.filter((n) => recuentoHoy(D, n.id)).length, rdHoy = nH2 > 0;
  const rd = D.recuentos.length ? D.recuentos[D.recuentos.length - 1] : null;
  const nPues = puestosHoy(D);
  const tiles: Tile[] = [
    { v: 'mes', id: 'mes', st: 'na', t: 'Consumo del mes', big: fmt(t.a), u: 'kg', sub: `del 1 al ${dd} de ${MESC3[+hoy().slice(5, 7) - 1]}`,
      extra: <span className="col-tile-sub">{t.b ? `${cmpTxt(t.a, t.b)} vs. mes pasado` : t.a ? 'sin consumo el mes pasado a esta fecha' : 'igual que el mes pasado'}</span>, fn: () => setVista('mes') },
    { v: 'rdiario', id: 'rdiario', st: rdHoy ? (nH2 >= nT ? 'ok' : 'warn') : 'na', t: 'Recuento diario', big: rdHoy ? (nH2 >= nT ? 'Hecho' : `${nH2} de ${nT}`) : '', u: '',
      pill: rdHoy ? (nH2 >= nT ? 'Hoy' : 'Falta una nave') : '', sub: rd ? `último: ${dmy(rd.f)} ${rd.hora || ''}` : 'aún sin hacer', fn: () => setVista('rdiario') },
    { v: 'relevo', id: 'relevo', st: 'na', t: 'Por relevo', big: '', u: '', sub: ult ? `último: ${dmy(ult.f)} ${nombreTurno(D, ult.u).toLowerCase()}` : 'fardos de cada línea', fn: () => { setRelevoIni(null); setVista('relevo'); } },
    { v: 'kilos', id: 'kilos', st: 'na', t: 'Por kilos', big: '', u: '', sub: 'kilos de cada fardo', fn: () => setVista('kilos') },
    { v: 'suelto', id: 'suelto', st: 'na', t: 'Apunte suelto', big: '', u: '', sub: 'una colada, un relevo', fn: () => setVista('suelto') },
    { v: 'cobre', id: 'cobre', st: 'na', t: 'Hoja del cobre', big: '', u: '', sub: (() => { const n = cargasCobre(D).filter((r) => cg(r).f === hoy()).length; return n ? `hoy, ${n} carga${n === 1 ? '' : 's'}` : 'pasar la hoja de la granalla'; })(), fn: () => setVista('cobre') },
    { v: 'huecos', id: 'huecos', st: nH ? 'bad' : 'ok', t: 'Falta por apuntar', big: String(nH), u: nH === 1 ? 'relevo' : 'relevos', sub: nH ? 'sin consumo apuntado' : 'todo apuntado', pill: nH ? 'Revisar' : 'OK', fn: () => setVista('huecos') },
  ];
  tiles.push({ v: 'horn', id: 'horn', st: D.horneros.length && !nPues ? 'warn' : 'na', t: 'Horneros', big: D.horneros.length ? String(D.horneros.filter((x) => !x.baja).length) : '',
    u: D.horneros.length ? 'horneros' : '', sub: D.horneros.length ? (nPues ? 'esta semana, puestos' : 'falta poner los de esta semana') : 'quién está en cada relevo', fn: () => setVista('horn') });
  if (RS.length) tiles.push({ v: 'restos', id: 'restos', st: 'warn', t: 'Diferencias de peso', big: String(RS.length), u: RS.length === 1 ? 'colada' : 'coladas', sub: 'acabadas con kilos de más o de menos', fn: () => setVista('restos') });
  const TIT: Record<Exclude<Vista, ''>, string> = { mes: 'Consumo del mes', rdiario: 'Recuento diario', horn: 'Horneros', relevo: 'Por relevo', kilos: 'Por kilos', suelto: 'Apunte suelto', huecos: 'Falta por apuntar', restos: 'Diferencias de peso', cobre: 'Hoja del cobre' };
  const listo = () => recargar();
  return (
    <Panel tiles={tiles} vista={vista} setVista={(v) => setVista(v as Vista)} titulo={vista ? TIT[vista] : ''}>
      {vista === 'mes' && <ConsumoMes D={D} C={C} />}
      {vista === 'rdiario' && <RecuentoDiario D={D} recargar={recargar} alCobre={() => setVista('cobre')} />}
      {vista === 'cobre' && <HojaCobre D={D} alGuardar={listo} />}
      {vista === 'horn' && <Horneros D={D} recargar={recargar} />}
      {vista === 'relevo' && <PorRelevo key={relevoIni ? relevoIni.f + relevoIni.u : 'r'} D={D} ini={relevoIni} alGuardar={listo} />}
      {vista === 'kilos' && <PorKilos D={D} alGuardar={listo} />}
      {vista === 'suelto' && <ApunteSuelto D={D} alGuardar={listo} />}
      {vista === 'huecos' && <FaltaPorApuntar D={D} H={H} apuntar={(x) => { setRelevoIni({ f: x.f, u: x.t }); setVista('relevo'); }} recargar={recargar} />}
      {vista === 'restos' && <Restos D={D} RS={RS} recargar={recargar} />}
    </Panel>
  );
}

// ---------- fecha y relevo ----------
function FechaRelevo({ D, f, u, pon }: { D: DatosColadas; f: string; u: string; pon: (f: string, u: string) => void }) {
  return (
    <div className="fila-campos">
      <label className="campo"><span>Fecha</span><input type="date" max={hoy()} value={f} onChange={(e) => pon(e.target.value || hoy(), u)} /></label>
      <div className="campo"><span>Relevo</span><div className="botones-eleccion" role="group" aria-label="Relevo">{D.turnos.map((t) =>
        <button key={t.id} type="button" className={'boton peq' + (u === t.id ? '' : ' sec')} aria-pressed={u === t.id} onClick={() => pon(f, t.id)}>{t.nombre}</button>)}</div></div>
    </div>
  );
}
export const nuevo = (r: Omit<Mov, 'i' | 'ts' | 'extra'> & { extra?: Record<string, unknown> }): Mov => ({ ...r, i: '', ts: Date.now(), extra: r.extra ?? {} });
export async function guardarMovs(D: DatosColadas, recs: Mov[], quitar: Mov[] = []) {
  const c = candado(D, [...recs.map((r) => r.f), ...quitar.map((r) => r.f)]); if (c) { aviso(c); return false; }
  for (const r of quitar) { const { error } = await col().from('apuntes').delete().eq('id', r.i); if (error) { aviso('No se pudo guardar'); return false; } }
  const { error } = await col().from('apuntes').insert(recs.map((r, i) => aFila({ ...r, ts: r.ts + i }, D.emp)));
  if (error) { aviso(/MES_CERRADO/.test(error.message) ? error.message.replace(/^.*MES_CERRADO: /, '') : 'No se pudo guardar'); return false; }
  return true;
}

// ---------- por relevo ----------
interface FilaRel { lote: string; fa: string }
function PorRelevo({ D, ini, alGuardar }: { D: DatosColadas; ini: { f: string; u: string } | null; alGuardar: () => void }) {
  const { puede } = useSesion();
  const [f, setF] = useState(ini?.f ?? hoy());
  const [u, setU] = useState(ini?.u ?? D.turnos[0]?.id ?? '');
  const [L, setL] = useState<Record<string, { tot: string; rows: FilaRel[]; manual: boolean }>>({});
  const [g, setG] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const { S } = bloques(D);
  const lins = lineas(D).filter(([n, m]) => fifoLista(D, n, m, S).length || L[key(n, m)]?.tot);
  const ya = yaEnRelevo(D, f, u);
  const plan: { k: string; lote: string; fa: number; fuera: boolean; tocaban: string[] }[] = [];
  let errores = 0, hayAlgo = false;
  const setX = (k: string, x: { tot: string; rows: FilaRel[]; manual: boolean }) => setL((y) => ({ ...y, [k]: x }));
  const cards = lins.map(([n, m]) => {
    const k = key(n, m), x0 = L[k] ?? { tot: '', rows: [], manual: false }, tot = numES(x0.tot), lista = fifoLista(D, n, m, S);
    const x = { ...x0, rows: x0.manual ? x0.rows : tot > 0 ? fifoReparto(lista, tot, S) : [] };
    const esperado = tot > 0 ? fifoReparto(lista, tot, S) : [];
    const suma = x.rows.reduce((a, r) => a + (numES(r.fa) > 0 ? numES(r.fa) : 0), 0);
    const errs: string[] = [];
    if (x.tot !== '' && !(tot >= 0)) errs.push('El total no es un número.');
    if (tot > 0 && suma !== tot) errs.push(`El reparto suma ${fmt(suma)} y el total es ${fmt(tot)}.`);
    x.rows.forEach((r) => { if (numES(r.fa) > 0 && !r.lote) errs.push(`Falta elegir la colada de ${r.fa} fardos.`); });
    if (tot > 0) hayAlgo = true; errores += errs.length;
    const exp: Record<string, number> = {}, uso: Record<string, number> = {};
    esperado.forEach((r) => { if (r.lote) exp[r.lote] = (exp[r.lote] || 0) + numES(r.fa); });
    x.rows.forEach((r) => { const fa = numES(r.fa); if (r.lote && fa > 0) uso[r.lote] = (uso[r.lote] || 0) + fa; });
    const tocaban = Object.keys(exp).filter((id) => (uso[id] || 0) < exp[id]).map((id) => D.lotes.find((l) => l.id === id)?.nombre).filter((s): s is string => !!s);
    const filas = x.rows.map((r, i) => {
      const b = S[r.lote], fa = numES(r.fa), queda = b ? b.fa - (uso[r.lote] || 0) : null, fuera = !!(r.lote && fa > 0 && tocaban.length && (uso[r.lote] || 0) > (exp[r.lote] || 0));
      if (r.lote && fa > 0) plan.push({ k, lote: r.lote, fa, fuera, tocaban });
      const cambia = (c: Partial<FilaRel>) => setX(k, { ...x, manual: true, rows: x.rows.map((y, j) => (j === i ? { ...y, ...c } : y)) });
      const extra = r.lote && !lista.some((l) => l.id === r.lote) ? D.lotes.find((y) => y.id === r.lote) : null;
      return (
        <div key={i} className="col-rel-row">
          <select aria-label="Colada" value={r.lote} onChange={(e) => cambia({ lote: e.target.value })}>
            <option value="">— elige la colada —</option>
            {lista.map((l, j) => <option key={l.id} value={l.id}>{j === 0 ? '⬅ ' : ''}{l.nombre} · {fmt(S[l.id].fa)} f</option>)}
            {extra && <option value={extra.id}>{extra.nombre} · 0 f</option>}
          </select>
          <input className="num" inputMode="numeric" aria-label="Fardos de esta colada" value={r.fa} onChange={(e) => cambia({ fa: e.target.value })} />
          {x.rows.length > 1 ? <button type="button" className="boton sec peq" aria-label="Quitar esta colada" onClick={() => setX(k, { ...x, manual: true, rows: x.rows.filter((_, j) => j !== i) })}>✕</button> : <span />}
          <span className="col-rel-info">{fuera && <span className="chapa pendiente">Fuera de FIFO</span>}
            {queda != null && fa > 0 && <small className={queda < 0 ? 'error' : 'nota'} style={{ margin: 0 }}>{queda < 0 ? `No hay tantos: faltan ${fmt(-queda)}` : queda === 0 ? 'se acaba' : `quedarán ${fmt(queda)}`}</small>}</span>
        </div>);
    });
    return (
      <section key={k} className="tarjeta-seccion" aria-label={nombreLinea(D, n, m)}>
        <div className="col-rel-hd"><span className="col-dot" style={{ background: colorAl(D, m) }} /><h3 className="titulo-ir" style={{ margin: 0 }}>{nombreLinea(D, n, m)}</h3>
          <label className="col-rel-tot">Total <input className="num" inputMode="numeric" placeholder="0" aria-label={`Total ${nombreLinea(D, n, m)}`} value={x.tot}
            onChange={(e) => setX(k, { tot: e.target.value, rows: [], manual: false })} /></label></div>
        {tot > 0 && <>
          <div className="col-rel-rows">{filas}</div>
          <div className="acciones-cal">
            <button type="button" className="boton sec peq" onClick={() => setX(k, { ...x, manual: true, rows: [...x.rows, { lote: '', fa: '' }] })}>+ Añadir otra colada</button>
            {x0.manual && <button type="button" className="boton sec peq" onClick={() => setX(k, { ...x, manual: false })}>Volver a repartir por FIFO</button>}
          </div>
          {tocaban.length > 0 && <p className="nota">Por FIFO tocaba: {tocaban.join(', ')}.</p>}
          {errs.length > 0 && <p className="error">{errs.join(' ')}</p>}
        </>}
      </section>);
  });
  D.naves.forEach((n) => { const v = numES(g[n.id] || ''); if (v > 0) hayAlgo = true; if ((g[n.id] || '') !== '' && !(v >= 0)) errores++; });
  const ok = hayAlgo && !errores && puede('coladas.apunte.apuntar');
  async function registrar() {
    const recs: Mov[] = [], resumen: string[] = [];
    lins.forEach(([n, m]) => {
      const k = key(n, m), ps: typeof plan = [];
      plan.filter((p) => p.k === k).forEach((p) => { const q = ps.find((y) => y.lote === p.lote); if (q) q.fa += p.fa; else ps.push({ ...p }); });
      if (!ps.length) return;
      resumen.push(`${nombreNave(D, n)} ${nombreAl(D, m)}: ${ps.map((p) => `${fmt(p.fa)} de ${D.lotes.find((l) => l.id === p.lote)?.nombre}${p.fuera ? ' (fuera de FIFO)' : ''}`).join(' + ')}`);
      ps.forEach((p) => recs.push(nuevo({ t: 'C', f, u, o: p.lote, fa: p.fa, n: p.fuera ? `Fuera de FIFO${p.tocaban.length ? ` (tocaba ${p.tocaban.join(', ')})` : ''}` : null })));
    });
    D.naves.forEach((n) => { const v = numES(g[n.id] || ''); if (v > 0) { recs.push(nuevo({ t: 'G', f, kg: -v, u, nv: n.id })); resumen.push(`Granalla de cobre ${n.nombre}: ${v.toLocaleString('es-ES')} kg`); } });
    if (!recs.length) return;
    if (!confirm(`${dmy(f)} · ${nombreTurno(D, u)}\n\n${resumen.join('\n')}${ya.length ? `\n\nOjo: este relevo ya tenía ${ya.length} apunte(s); estos se suman.` : ''}`)) return;
    setOcupado(true);
    const bien = await guardarMovs(D, recs);
    setOcupado(false);
    if (!bien) return;
    aviso(`Relevo registrado: ${recs.length} apunte${recs.length === 1 ? '' : 's'}`);
    const [f2, t2] = sigTurno(D, f, u);
    if (f2 <= hoy()) { setF(f2); setU(t2); }
    setL({}); setG({}); alGuardar();
  }
  return (
    <>
      <section className="tarjeta-seccion">
        <h3 className="titulo-ir">Consumo del relevo</h3>
        <FechaRelevo D={D} f={f} u={u} pon={(a, b) => { setF(a); setU(b); }} />
        {ya.length > 0 && <p className="aviso-linea">Este relevo ya tiene {ya.length} apunte(s): {textoYa(D, ya)}. Lo que registres ahora se suma.</p>}
        <p className="nota">Escribe el total de fardos de cada línea: se reparte solo por FIFO. Si el operario cogió otra colada, cámbiala en el desplegable antes de registrar.</p>
      </section>
      {cards}
      <Granalla D={D} g={g} setG={setG} />
      <button type="button" className="boton" disabled={!ok || ocupado} onClick={registrar}>Registrar relevo</button>
    </>
  );
}

function Granalla({ D, g, setG }: { D: DatosColadas; g: Record<string, string>; setG: (g: Record<string, string>) => void }) {
  return (
    <section className="tarjeta-seccion" aria-label="Granalla de cobre">
      <h3 className="titulo-ir"><span className="col-dot" style={{ background: GRANALLA }} /> Granalla de cobre</h3>
      <div className="fila-campos">{D.naves.map((n) => <label key={n.id} className="campo"><span>Granalla de cobre {n.nombre} (kg)</span>
        <input className="num" inputMode="decimal" value={g[n.id] || ''} onChange={(e) => setG({ ...g, [n.id]: e.target.value })} /></label>)}</div>
    </section>
  );
}

// ---------- por kilos ----------
function PorKilos({ D, alGuardar }: { D: DatosColadas; alGuardar: () => void }) {
  const { puede } = useSesion();
  const [f, setF] = useState(hoy());
  const [u, setU] = useState(D.turnos[0]?.id ?? '');
  const [L, setL] = useState<Record<string, { lote: string; t: string }[]>>({});
  const [g, setG] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const { S } = bloques(D);
  const lins = lineas(D).filter(([n, m]) => fifoLista(D, n, m, S).length || (L[key(n, m)] || []).some((x) => x.t));
  const ya = yaEnRelevo(D, f, u);
  const filasDe = (k: string, lista: ReturnType<typeof fifoLista>) => L[k]?.length ? L[k] : [{ lote: lista[0]?.id ?? '', t: '' }];
  // cuentas
  let err = 0, algo = false;
  const out = lins.map(([n, m]) => {
    const k = key(n, m), lista = fifoLista(D, n, m, S), rows = filasDe(k, lista);
    const P = rows.map((x) => ({ x, b: S[x.lote], ...leerKilos(x.t, S[x.lote]) }));
    const tot = P.reduce((a, p) => a + p.fa, 0), esperado = tot > 0 ? fifoReparto(lista, tot, S) : [];
    const exp: Record<string, number> = {}, uso: Record<string, number> = {};
    esperado.forEach((r) => { if (r.lote) exp[r.lote] = (exp[r.lote] || 0) + numES(r.fa); });
    P.forEach((p) => { if (p.x.lote && p.fa) uso[p.x.lote] = (uso[p.x.lote] || 0) + p.fa; });
    const tocaban = Object.keys(exp).filter((id) => (uso[id] || 0) < exp[id]).map((id) => D.lotes.find((l) => l.id === id)?.nombre).filter((s): s is string => !!s);
    const PP = P.map((p) => { const fuera = !!(p.x.lote && p.fa && tocaban.length && (uso[p.x.lote] || 0) > (exp[p.x.lote] || 0)); const pasa = p.b && p.fa > p.b.fa ? p.fa - p.b.fa : 0;
      if (p.error) err++; if (p.fa && !p.x.lote) err++; if (p.fa) algo = true; return { ...p, fuera, tocaban, pasa }; });
    return { n, m, k, lista, rows, P: PP, tot, kg: PP.reduce((a, p) => a + p.kg, 0) };
  });
  D.naves.forEach((n) => { const v = numES(g[n.id] || ''); if (v > 0) algo = true; if ((g[n.id] || '') !== '' && !(v >= 0)) err++; });
  const ponFila = (k: string, rows: { lote: string; t: string }[]) => setL((y) => ({ ...y, [k]: rows }));
  let tf = 0, tk = 0, tm = 0, raros = 0;
  const resumen = out.flatMap((o) => o.P.filter((p) => p.fa && p.b).map((p) => { const km = p.fa * mediaCol(p.b), df = p.kg - km; tf += p.fa; tk += p.kg; tm += km; raros += p.k.filter((v) => kgRaro(v, p.b)).length;
    return <tr key={o.k + p.x.lote}><td>{D.lotes.find((l) => l.id === p.x.lote)?.nombre ?? '?'}<small className="nota" style={{ display: 'block', margin: 0 }}>{nombreLinea(D, o.n, o.m)}</small></td>
      <td className="num">{p.fa}</td><td className="num">{fmt(p.kg)}</td><td className="num">{fmt(km)}</td><td className="num">{df > 0 ? '+' : ''}{fmt(df)}</td></tr>; }));
  async function registrar() {
    if (err || !algo) return;
    const recs: Mov[] = [], res: string[] = [];
    out.forEach((o) => {
      const pp = o.P.filter((p) => p.fa && p.x.lote); if (!pp.length) return;
      res.push(`${nombreNave(D, o.n)} ${nombreAl(D, o.m)}: ${pp.map((p) => `${fmt(p.fa)} f de ${D.lotes.find((l) => l.id === p.x.lote)?.nombre ?? '?'} (${fmt(p.kg)} kg)${p.fuera ? ' fuera de FIFO' : ''}`).join(' + ')}`);
      pp.forEach((p) => {
        let n: string | null = p.k.length ? null : 'Kilos totales del relevo';
        if (p.fuera) n = `${n ? `${n} · ` : ''}Fuera de FIFO${p.tocaban.length ? ` (tocaba ${p.tocaban.join(', ')})` : ''}`;
        recs.push(nuevo({ t: 'C', f, u, o: p.x.lote, fa: p.fa, kg: Math.round(p.kg * 100) / 100, n, extra: p.k.length ? { pk: p.k.slice() } : {} }));
      });
    });
    D.naves.forEach((n) => { const v = numES(g[n.id] || ''); if (v > 0) { recs.push(nuevo({ t: 'G', f, kg: -v, u, nv: n.id })); res.push(`Granalla de cobre ${n.nombre}: ${v.toLocaleString('es-ES')} kg`); } });
    if (!recs.length) return;
    let quitar: Mov[] = [];
    if (ya.length) {
      // como la vieja: sustituir, sumar o cancelar (Cancelar no guarda nada)
      const cab = `${dmy(f)} · ${nombreTurno(D, u)} ya tiene ${ya.length} apunte(s):\n${textoYa(D, ya).split(' · ').join('\n')}`;
      if (confirm(`${cab}\n\n¿Lo nuevo SUSTITUYE a eso? (se borran esos apuntes y quedan solo los nuevos)\n\nAceptar = sustituir`)) quitar = ya;
      else if (!confirm(`${cab}\n\n¿Lo SUMO a lo que ya hay?\n\nAceptar = sumar · Cancelar = no guardar nada`)) return;
    } else if (!confirm(`${dmy(f)} · ${nombreTurno(D, u)}\n\n${res.join('\n')}`)) return;
    setOcupado(true);
    const bien = await guardarMovs(D, recs, quitar);
    setOcupado(false);
    if (!bien) return;
    aviso(`Relevo registrado: ${recs.length} apunte${recs.length === 1 ? '' : 's'}${quitar.length ? ' (sustituyendo lo que había)' : ''}`);
    const [f2, t2] = sigTurno(D, f, u);
    if (f2 <= hoy()) { setF(f2); setU(t2); }
    setL({}); setG({}); alGuardar();
  }
  return (
    <>
      <section className="tarjeta-seccion">
        <h3 className="titulo-ir">Consumo del relevo por kilos</h3>
        <FechaRelevo D={D} f={f} u={u} pon={(a, b) => { setF(a); setU(b); }} />
        {ya.length > 0 && <p className="aviso-linea">Este relevo ya tiene {ya.length} apunte(s): {textoYa(D, ya)}. Al registrar te pregunto si sumar o sustituir.</p>}
        <p className="nota">Copia de la hoja del hornero los kilos de cada fardo, separados por comas: «700,769,682» (o con espacios). La app cuenta los fardos y suma los kilos.</p>
      </section>
      {out.map((o) => (
        <section key={o.k} className="tarjeta-seccion" aria-label={nombreLinea(D, o.n, o.m)}>
          <h3 className="titulo-ir"><span className="col-dot" style={{ background: colorAl(D, o.m) }} /> {nombreLinea(D, o.n, o.m)} <small className="nota">{o.tot ? `${fmt(o.tot)} f · ${fmt(o.kg)} kg` : ''}</small></h3>
          {o.P.map((p, i) => {
            const malos = p.k.filter((v) => kgRaro(v, p.b)), msg: string[] = [];
            if (p.error) msg.push(p.error); if (p.fa && !p.x.lote) msg.push('Elige la colada.');
            if (p.pasa && p.b) msg.push(`No hay tantos: a la colada le quedan ${fmt(p.b.fa)} fardos.`);
            if (malos.length) msg.push(`${malos.map(fmt).join(', ')} kg se sale de lo normal en esta colada (unos ${fmt(mediaCol(p.b))} kg). Compruébalo con la etiqueta.`);
            if (p.total) msg.push(`Un solo número grande: se toma como el total, unos ${p.fa} fardos a la media de la colada.`);
            if (p.fuera) msg.push(`Fuera de FIFO: tocaba ${p.tocaban.join(', ')}.`);
            const cambia = (c: Partial<{ lote: string; t: string }>) => ponFila(o.k, o.rows.map((y, j) => (j === i ? { ...y, ...c } : y)));
            return (
              <div key={i} className="col-kil">
                <div className="col-rel-row" style={{ gridTemplateColumns: '1fr auto' }}>
                  <select aria-label="Colada" value={p.x.lote} onChange={(e) => cambia({ lote: e.target.value })}><option value="">— elige la colada —</option>
                    {o.lista.map((l, j) => <option key={l.id} value={l.id}>{j === 0 ? '⬅ ' : ''}{l.nombre} · {fmt(S[l.id].fa)} f</option>)}</select>
                  <button type="button" className="boton sec peq" aria-label="Quitar esta colada" onClick={() => ponFila(o.k, o.rows.filter((_, j) => j !== i))}>✕</button>
                </div>
                <input className="num col-kil-in" inputMode="decimal" autoComplete="off" placeholder="Kilos de los fardos: 700,769,682" aria-label="Kilos de los fardos" value={p.x.t} onChange={(e) => cambia({ t: e.target.value })} />
                {p.k.length > 0 && <div className="col-kil-chips">{p.k.map((v, j) => <span key={j} className={'col-kil-f' + (kgRaro(v, p.b) ? ' raro' : '')}><small>F{j + 1}</small> {fmt(v)}</span>)}</div>}
                <p className="nota" style={{ margin: 0 }}>{[p.fa ? `${fmt(p.fa)} fardo${p.fa === 1 ? '' : 's'} · ${fmt(p.kg)} kg${p.total ? ' (total)' : ''}` : '', p.b ? `media de la colada ${(Math.round(mediaCol(p.b) * 10) / 10).toLocaleString('es-ES')} kg` : ''].filter(Boolean).join(' · ')}</p>
                {msg.length > 0 && <p className={p.error || (p.fa && !p.x.lote) ? 'error' : p.total ? 'nota' : 'aviso-linea'}>{msg.join(' ')}</p>}
              </div>);
          })}
          <button type="button" className="boton sec peq" onClick={() => { const usados = new Set(o.rows.map((r) => r.lote)); const sig = o.lista.find((l) => !usados.has(l.id)); ponFila(o.k, [...o.rows, { lote: sig?.id ?? '', t: '' }]); }}>+ Otra colada</button>
        </section>))}
      <Granalla D={D} g={g} setG={setG} />
      <section className="tarjeta-seccion" aria-label="Resumen del relevo">
        <h3 className="titulo-ir">Resumen del relevo {raros ? <span className="chapa pendiente">{raros} peso{raros === 1 ? '' : 's'} raro{raros === 1 ? '' : 's'}</span> : tf ? <span className="chapa firmado">Todo normal</span> : null}</h3>
        <div className="tabla-scroll"><table className="tabla-inventario col-hist" aria-label="Resumen por kilos"><thead><tr><th>Colada</th><th className="num">Fardos</th><th className="num">Kilos reales</th><th className="num">Con la media</th><th className="num">Diferencia</th></tr></thead>
          <tbody>{resumen}
            {D.naves.filter((n) => numES(g[n.id] || '') > 0).map((n) => <tr key={n.id}><td>Granalla de cobre<small className="nota" style={{ display: 'block', margin: 0 }}>{n.nombre}</small></td><td className="num">—</td><td className="num">{numES(g[n.id]).toLocaleString('es-ES')}</td><td className="num">—</td><td className="num">—</td></tr>)}
            {tf > 0 && <tr style={{ fontWeight: 700 }}><td>Total</td><td className="num">{tf}</td><td className="num">{fmt(tk)}</td><td className="num">{fmt(tm)}</td><td className="num">{tk - tm > 0 ? '+' : ''}{fmt(tk - tm)}</td></tr>}
            {!algo && <tr><td colSpan={5} className="nota">Escribe los kilos de los fardos de alguna colada.</td></tr>}</tbody></table></div>
        <p className="nota">«Con la media» es lo que se apuntaría con «Por relevo» (fardos × media de la colada).</p>
      </section>
      <button type="button" className="boton" disabled={!algo || err > 0 || ocupado || !puede('coladas.apunte.apuntar')} onClick={registrar}>Registrar relevo</button>
    </>
  );
}

// ---------- apunte suelto ----------
function ApunteSuelto({ D, alGuardar }: { D: DatosColadas; alGuardar: () => void }) {
  const { puede } = useSesion();
  const [d, setD] = useState({ nave: '', mat: '', lote: '', fardos: '', kg: '', f: hoy(), u: D.turnos[0]?.id ?? '' });
  const [ocupado, setOcupado] = useState(false);
  const pon = (c: Partial<typeof d>) => setD((x) => ({ ...x, ...c }));
  const S = saldos(D);
  const cand = D.lotes.filter((l) => (!d.nave || l.nave === d.nave) && (!d.mat || l.material === d.mat) && l.donde === 'nave' && S[l.id] && S[l.id].fa > 0)
    .sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '') || a.nombre.localeCompare(b.nombre, 'es'));
  const lote = cand.some((l) => l.id === d.lote) ? d.lote : '';
  const primero = cand[0]?.id ?? null, lot = D.lotes.find((l) => l.id === lote), ratio = lot && S[lot.id] ? S[lot.id].ratio : 0;
  const nf = numES(d.fardos), nk = d.kg !== '' ? numES(d.kg) : NaN, kgFin = !isNaN(nk) ? nk : !isNaN(nf) && ratio > 0 ? Math.round(nf * ratio) : NaN;
  const ok = !!lot && !isNaN(nf) && nf > 0 && !!d.f && !isNaN(kgFin);
  const avisos: [string, string][] = [];
  if (lot && primero && lot.id !== primero) { const p = D.lotes.find((l) => l.id === primero)!; avisos.push(['aviso-linea', `FIFO: hay una colada más antigua en la nave — ${p.nombre}, entró el ${dmy(p.entrada)}. Consume esa primero salvo que tengas motivo.`]); }
  if (lot && !isNaN(nf) && S[lot.id].fa - nf < 0) avisos.push(['error', 'No hay tantos fardos: la colada se quedaría en negativo.']);
  if (lot && ratio <= 0) avisos.push(['aviso-linea', 'Esta colada no tiene kilos por fardo: escribe los kilos a mano.']);
  async function registrar() {
    if (!ok || !lot) return;
    setOcupado(true);
    const bien = await guardarMovs(D, [nuevo({ t: 'C', f: d.f, u: d.u, o: lot.id, fa: nf, kg: !isNaN(nk) ? nk : null })]);
    setOcupado(false);
    if (!bien) return;
    aviso(`Consumo registrado: ${fmt(kgFin)} kg`); pon({ fardos: '', kg: '' }); alGuardar();
  }
  const seg = (lab: string, val: string, ops: [string, string][], c: (v: string) => void) => (
    <div className="campo"><span>{lab}</span><div className="botones-eleccion" role="group" aria-label={lab}>{ops.map(([v, t]) => <button key={v} type="button" className={'boton peq' + (val === v ? '' : ' sec')} aria-pressed={val === v} onClick={() => c(val === v ? '' : v)}>{t}</button>)}</div></div>);
  return (
    <section className="tarjeta-seccion">
      {seg('Nave', d.nave, D.naves.map((n) => [n.id, n.nombre]), (v) => pon({ nave: v }))}
      {seg('Aleación', d.mat, D.aleaciones.filter((a) => !a.baja).map((a) => [a.id, a.nombre]), (v) => pon({ mat: v }))}
      <label className="campo"><span>Colada — la de arriba es la más antigua</span>
        <select value={lote} onChange={(e) => pon({ lote: e.target.value })}><option value="">{cand.length ? '— elige la colada —' : '— no hay coladas en la nave —'}</option>
          {cand.map((l, i) => <option key={l.id} value={l.id}>{i === 0 ? '⬅ ' : ''}{l.nombre}  ·  {fmt(S[l.id].fa)} f  ·  {dmy(l.entrada)}</option>)}</select></label>
      <div className="fila-campos">
        <label className="campo"><span>Fardos consumidos</span><input className="num" inputMode="numeric" value={d.fardos} onChange={(e) => pon({ fardos: e.target.value })} /></label>
        <label className="campo"><span>Kilos (opcional)</span><input className="num" inputMode="decimal" placeholder={ratio > 0 ? 'se calculan' : ''} value={d.kg} onChange={(e) => pon({ kg: e.target.value })} /></label>
      </div>
      <FechaRelevo D={D} f={d.f} u={d.u} pon={(a, b) => pon({ f: a, u: b })} />
      {avisos.map(([c, t]) => <p key={t} className={c}>{t}</p>)}
      {ok && <p className="nota">Se apuntan {fmt(nf)} fardos · {fmt(kgFin)} kg{isNaN(nk) ? ` (${ratio.toLocaleString('es-ES')} kg por fardo)` : ''}.</p>}
      <button type="button" className="boton" disabled={!ok || ocupado || !puede('coladas.apunte.apuntar')} onClick={registrar}>Registrar consumo</button>
    </section>
  );
}

// ---------- falta por apuntar ----------
export function FaltaPorApuntar({ D, H, apuntar, recargar }: { D: DatosColadas; H: { f: string; falta: Hueco[] }[]; apuntar: (x: Hueco) => void; recargar: () => void }) {
  const { puede } = useSesion();
  const [x, setX] = useState<Hueco | null>(null);
  const tot = H.reduce((a, d) => a + d.falta.length, 0);
  const lim = new Date(Date.now() - 30 * 864e5).toLocaleDateString('sv-SE');
  const P = D.paros.filter((p) => p.f >= lim).sort((a, b) => b.f.localeCompare(a.f));
  const txtParo = (p: { f: string; nave: string; u: string; g: boolean }) => `${diaSem(p.f)} ${dmy(p.f)} · ${p.g ? `Granalla de cobre ${nombreNave(D, p.nave)}` : nombreNave(D, p.nave)} · ${nombreTurno(D, p.u).toLowerCase()}`;
  async function paro(h: Hueco) {
    const { error } = await col().from('paros').insert({ empresa_id: D.emp, fecha: h.f, centro_id: h.n, turno_id: h.t, granalla: h.g });
    if (error) return aviso('No se pudo guardar');
    aviso('Marcado: no hubo consumo'); setX(null); recargar();
  }
  async function deshacer(id: string, txt: string) {
    if (!confirm(`¿Quitar la marca «no hubo consumo» de ${txt}?\n\nVolverá a salir como pendiente si no tiene consumo apuntado.`)) return;
    const { error } = await col().from('paros').delete().eq('id', id);
    if (error) return aviso('No se pudo guardar');
    aviso('Marca quitada'); recargar();
  }
  return (
    <section className="tarjeta-seccion">
      <h3 className="titulo-ir">Falta por apuntar {tot ? <span className="chapa pendiente">{tot} relevo{tot === 1 ? '' : 's'}</span> : <span className="chapa firmado">Todo apuntado</span>}</h3>
      {!tot && <p className="nota">Todos los relevos de las dos últimas semanas tienen consumo apuntado.</p>}
      {H.map((d) => <div key={d.f} className="col-hueco"><b>{diaSem(d.f)} {dmy(d.f)}</b>
        <div className="botones-eleccion">{d.falta.map((h) => <button key={`${h.n}${h.t}${h.g}`} type="button" className={'boton sec peq' + (h.g ? ' col-cobre' : '')} onClick={() => setX(h)}>
          {h.g ? `Granalla de cobre ${nombreNave(D, h.n)}` : nombreNave(D, h.n)} · {nombreTurno(D, h.t).toLowerCase()}</button>)}</div></div>)}
      {tot > 0 && <p className="nota">Toca un relevo para apuntarlo o para marcar que no hubo consumo. Se revisan las dos últimas semanas hasta ayer, los días de trabajo.</p>}
      {P.length > 0 && <details className="plegable"><summary>Marcados como «no hubo consumo» ({P.length})</summary><div className="dentro-plegable">
        {P.map((p) => <div key={p.id} className="col-paro"><span>{txtParo(p)}</span>{puede('coladas.apunte.apuntar') && <button type="button" className="boton sec peq" onClick={() => deshacer(p.id, txtParo(p))}>Deshacer</button>}</div>)}</div></details>}
      {x && <Ventana titulo={`${x.g ? `Granalla de cobre · ${nombreNave(D, x.n)}` : nombreNave(D, x.n)} · ${diaSem(x.f)} ${dmy(x.f)} · ${nombreTurno(D, x.t)}`} alCerrar={() => setX(null)} pie={<>
        {puede('coladas.apunte.apuntar') && <button type="button" className="boton sec" onClick={() => paro(x)}>No hubo consumo</button>}
        <button type="button" className="boton" onClick={() => { const h = x; setX(null); apuntar(h); }}>Apuntar ahora</button></>}>
        <p style={{ marginTop: 0 }}>No hay {x.g ? 'consumo de granalla de cobre' : 'ningún consumo'} apuntado en este relevo.</p>
        <p>Si hubo producción, apúntalo ahora. Si la línea estuvo parada, márcalo y dejará de avisar.</p>
      </Ventana>}
    </section>
  );
}

// ---------- consumo del mes ----------
function ConsumoMes({ D, C }: { D: DatosColadas; C: ReturnType<typeof consumoCmp> }) {
  const PC = C.PC, ma = MESC3[+PC.a1.slice(5, 7) - 1], me = MESC3[+PC.d1.slice(5, 7) - 1], dA = +PC.h.slice(8, 10), dB = +PC.ah.slice(8, 10);
  const pc = (a: number, b: number) => { const p = pctCmp(a, b); return p == null ? '—' : `${p > 0 ? '+' : ''}${p} %`; };
  const nom = (x: { nave: string; mat: string }) => nombreLinea(D, x.nave, x.mat);
  return (
    <section className="tarjeta-seccion" aria-label="Consumo del mes">
      <p className="nota" style={{ marginTop: 0 }}>Este mes hasta hoy frente al mes pasado hasta el mismo día, para comparar lo mismo con lo mismo. Sale de los consumos apuntados en la app. En kilos.</p>
      <div className="tabla-scroll"><table className="tabla-inventario col-hist" aria-label="Este mes frente al pasado">
        <thead><tr><th>Línea</th><th className="num">1–{dA} {me}</th><th className="num">1–{dB} {ma}</th><th className="num">Diferencia</th>{C.hayY && <><th className="num">1–{dA} {me} {PC.ym.slice(0, 4)}</th><th className="num">Vs. año pasado</th></>}</tr></thead>
        <tbody>{[...C.lineas.map((x) => ({ n: nom(x), ...x })), { n: 'Total', ...C.tot }].map((x) => <tr key={x.n} style={x.n === 'Total' ? { fontWeight: 700 } : undefined}>
          <td>{x.n}</td><td className="num">{fmt(x.a)}</td><td className="num">{fmt(x.b)}</td><td className="num"><b>{pc(x.a, x.b)}</b></td>{C.hayY && <><td className="num">{fmt(x.y)}</td><td className="num"><b>{pc(x.a, x.y)}</b></td></>}</tr>)}</tbody></table></div>
      <h3 className="titulo-ir">Últimos 6 meses</h3>
      <div className="tabla-scroll"><table className="tabla-inventario col-hist" aria-label="Últimos 6 meses">
        <thead><tr><th>Línea</th>{PC.meses.map((m, i) => <th key={m} className="num">{MESC3[+m.slice(5, 7) - 1]}{i === PC.meses.length - 1 ? ' (en curso)' : ''}</th>)}</tr></thead>
        <tbody>{C.lineas.map((x) => <tr key={nom(x)}><td>{nom(x)}</td>{x.serie.map((v, i) => <td key={i} className="num">{fmt(v)}</td>)}</tr>)}</tbody></table></div>
    </section>
  );
}

// ---------- diferencias de peso ----------
function Restos({ D, RS, recargar }: { D: DatosColadas; RS: ReturnType<typeof coladasConResto>; recargar: () => void }) {
  const { puede } = useSesion();
  async function ajustar(x: (typeof RS)[number]) {
    const sobra = x.kg > 0;
    if (!confirm(`${x.l.nombre} ya no tiene fardos, pero en la app le ${sobra ? 'sobran' : 'faltan'} ${fmt(Math.abs(x.kg))} kg: los fardos pesados ${sobra ? 'suman menos' : 'suman más'} que el albarán.\n\nSe apunta un ajuste de ${sobra ? '−' : '+'}${fmt(Math.abs(x.kg))} kg para dejarla a cero. Así la diferencia queda registrada.`)) return;
    const r = nuevo({ t: 'A', f: hoy(), fa: 0, kg: Math.abs(x.kg), n: `Diferencia de peso al acabar la colada (los fardos pesaron ${fmt(Math.abs(x.kg))} kg ${sobra ? 'menos' : 'más'} que el albarán)`, ...(sobra ? { o: x.l.id } : { d: x.l.id }) });
    if (await guardarMovs(D, [r])) { aviso('Ajuste apuntado'); recargar(); }
  }
  return (
    <section className="tarjeta-seccion">
      <h3 className="titulo-ir">Coladas acabadas con diferencia de peso</h3>
      {RS.map((x) => <div key={x.l.id} className="col-paro"><span><b>{x.l.nombre}</b><small className="nota" style={{ display: 'block', margin: 0 }}>{nombreLinea(D, x.l.nave, x.l.material)} · {x.kg > 0 ? 'sobran' : 'faltan'} {fmt(Math.abs(x.kg))} kg frente al albarán</small></span>
        {puede('coladas.apunte.apuntar') && <button type="button" className="boton sec peq" onClick={() => ajustar(x)}>Apuntar ajuste</button>}</div>)}
      <p className="nota">Los fardos se han pesado uno a uno y no suman lo mismo que el albarán. Con el ajuste la colada queda a cero.</p>
    </section>
  );
}
