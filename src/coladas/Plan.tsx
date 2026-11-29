// Coladas → Plan, como la vieja (07 vPlan, 07b calendario de camiones, 08 pedido propuesto y planificador, 03 llegaCamion, yaMetido,
// bpEnParte): el mes y, en mosaicos, el Calendario de camiones (cada día lo que habrá en fábrica de cada línea y los camiones que llegan,
// del color de su proveedor; tocar uno para moverlo o arrastrarlo en el ordenador; «pincel» de proveedor), los Días de trabajo, el Valor
// del stock, los Camiones contratados (con la nave en la que descarga cada proveedor), el Calendario de entradas (completar o rehacer el
// plan solo, «Ha llegado», «Traído», «Traído en parte»), el Consumo previsto por día, el Pedido para el mes siguiente y la proyección
// de cada línea (cuándo se acaba).
import { useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { bloques, col, colorAl, dmy, dmyA, fmt, hoy, key, lineas, mesDe, minimoDe, nombreAl, nombreNave, nomMes, saldos, type DatosColadas, type Lote, type PlanEnt } from './datos';
import { diaSem, FA_CAM, KG_CAM, laborables, mediaCamion, mesSig, relevosDia } from './dia';
import { Panel, type Tile } from './Consumo';
import { Mayus } from './informe';
import { eur, precioDe, precioMedio, provsAlu } from './precio';
import { IR_ENTRADA } from './Entrada';
import { subirExterno } from './Lotes';
import {
  camionesDelMes, colProv, consumoPrevisto, diasMes, entradasDelMes, naveProv, pedidoSiguiente, permiteNave, planificar, proyeccion, stockCadaDia, stockInicio, urgencia,
} from './plan';

const nomL = (D: DatosColadas, k: string) => { if (!k) return 'Por decidir'; const [n, m] = k.split('|'); return `${nombreNave(D, n)} · ${nombreAl(D, m)}`; };
const nomP = (D: DatosColadas, p?: string | null) => D.proveedores.find((x) => x.id === p)?.nombre ?? '';
const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('es-ES');
const errTxt = (m: string) => (/CAMION_RECIBIDO/.test(m) ? 'Ese camión ya ha llegado: no se puede cambiar' : 'No se pudo guardar');
const entAFila = (D: DatosColadas, x: { f: string; k: string; fa: number; o: 'C' | 'B'; p?: string | null; extra?: boolean; auto?: boolean }) => {
  const [n, m] = x.k ? x.k.split('|') : [null, null];
  return { empresa_id: D.emp, fecha: x.f, centro_id: n, aleacion_id: m, fardos: x.fa, tipo: x.o, proveedor_id: x.p || null, extra: !!x.extra, auto: !!x.auto };
};
/** «Ha llegado»: la entrada ya rellena con lo del camión; al registrarla queda recibido. */
export function llegaCamion(D: DatosColadas, x: PlanEnt) {
  const [n, mt] = (x.k || '|').split('|');
  const provs = [...new Set(camionesDelMes(D, x.f.slice(0, 7)).filter((c) => !mt || c.m === mt).map((c) => c.p))];
  try { sessionStorage.setItem(IR_ENTRADA, JSON.stringify({ fecha: hoy(), nave: n || '', mat: mt || '', donde: 'nave', fardos: String(x.fa || ''), prov: x.p || (provs.length === 1 ? provs[0] : ''), plan: x.id })); } catch { /* sin almacenamiento */ }
  location.hash = '#/m/coladas/entrada';
}

export function Plan({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.plan.editar'), vePrecio = puede('coladas.precio.ver');
  const act = mesDe(hoy());
  const [m, setM] = useState(act);
  const [vista, setVista] = useState('');
  const { B } = useMemo(() => bloques(D), [D]);
  const { cons, bases, conPrev } = useMemo(() => consumoPrevisto(D, m, B), [D, m, B]);
  const P = useMemo(() => proyeccion(D, m, cons, B), [D, m, cons, B]);
  const ents = entradasDelMes(D, m), cams = camionesDelMes(D, m), totCam = cams.reduce((a, c) => a + (c.n || 0), 0), colocados = ents.filter((x) => x.o !== 'B').length;
  const dias = diasMes(m), nd = dias.filter((f) => relevosDia(D, f) > 0).length, eq = laborables(D, dias[0], dias[dias.length - 1]);
  const S = saldos(D); let vTot = 0; D.lotes.forEach((l) => { const s = S[l.id]; if (s) vTot += (s.kg / 1000) * precioDe(D, m, l.proveedor_id, l.material).v; });
  const sig = mesSig(m);
  const tiles: Tile[] = [
    { v: 'cal', id: 'cal', st: 'na', t: 'Calendario de camiones', big: '', u: '', sub: `${colocados} de ${totCam} camiones colocados`, fn: () => setVista('cal') },
    { v: 'dias', id: 'dias', st: 'na', t: 'Días de trabajo', big: String(nd), u: 'días', sub: `equivale a ${eq.toLocaleString('es-ES')} días completos`, fn: () => setVista('dias') },
    ...(vePrecio ? [{ v: 'valor', id: 'valor', st: 'na' as const, t: 'Valor del stock', big: eur(vTot), u: '', sub: 'al precio de cada colada', fn: () => setVista('valor') }] : []),
    { v: 'cam', id: 'cam', st: 'na', t: 'Camiones contratados', big: String(totCam), u: totCam === 1 ? 'camión' : 'camiones', sub: `${fmt((totCam * KG_CAM) / 1000)} Ton`, fn: () => setVista('cam') },
    { v: 'ent', id: 'ent', st: 'na', t: 'Calendario de entradas', big: '', u: '', sub: `${colocados} de ${totCam} colocados${ents.some((x) => !x.k) ? ` · ${ents.filter((x) => !x.k).length} por decidir` : ''}`, fn: () => setVista('ent') },
    { v: 'cons', id: 'cons', st: 'na', t: 'Consumo previsto por día', big: '', u: '', sub: conPrev ? 'según las máquinas en marcha' : 'según el consumo real', fn: () => setVista('cons') },
    { v: 'ped', id: 'ped', st: 'na', t: `Pedido para ${nomMes(sig)}`, big: '', u: '', sub: 'lo que habría que pedir', fn: () => setVista('ped') },
    ...P.map((p) => ({ v: `l-${p.k}`, id: `l-${p.k}`, st: (p.corte ? 'bad' : 'ok') as 'bad' | 'ok', dot: colorAl(D, p.mat), t: nomL(D, p.k), big: '', u: '', sub: `empieza con ${fmt(p.ini)} f en fábrica`,
      pill: p.corte ? `Se acaba el ${dmy(p.corte)}` : 'Llega a fin de mes', fn: () => setVista(`l-${p.k}`) })),
  ];
  const T = tiles.find((x) => x.v === vista)?.t ?? '';
  const opsMes = [0, 1, 2, -1, -2].map((k) => { const d = new Date(+act.slice(0, 4), +act.slice(5, 7) - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  return (
    <>
      <section className="tarjeta-seccion col-fila" aria-label="Plan del mes">
        <h3 style={{ margin: 0 }}>Plan del mes</h3>
        <select value={m} aria-label="Mes del plan" onChange={(e) => setM(e.target.value)} style={{ width: 'auto' }}>{opsMes.map((v) => <option key={v} value={v}>{Mayus(nomMes(v))}</option>)}</select>
      </section>
      <Panel tiles={tiles} vista={vista} setVista={setVista} titulo={T}>
        {vista === 'cal' && <CalCamiones D={D} m={m} cons={cons} B={B} edita={edita} recargar={recargar} />}
        {vista === 'dias' && <DiasTrabajo D={D} m={m} recargar={recargar} />}
        {vista === 'valor' && <ValorStock D={D} m={m} />}
        {vista === 'cam' && <Contratados D={D} m={m} edita={edita} vePrecio={vePrecio} recargar={recargar} />}
        {vista === 'ent' && <Entradas D={D} m={m} cons={cons} B={B} edita={edita} recargar={recargar} />}
        {vista === 'cons' && <ConsumoPrevisto D={D} m={m} B={B} bases={bases} conPrev={conPrev} edita={edita} recargar={recargar} />}
        {vista === 'ped' && <Pedido D={D} m={m} cons={cons} B={B} edita={edita} vePrecio={vePrecio} recargar={recargar} />}
        {vista.startsWith('l-') && (() => { const p = P.find((x) => `l-${x.k}` === vista); return p ? <Proyeccion D={D} p={p} /> : null; })()}
      </Panel>
    </>
  );
}

// ---------- calendario de camiones ----------
function CalCamiones({ D, m, cons, B, edita, recargar }: { D: DatosColadas; m: string; cons: Record<string, number>; B: ReturnType<typeof bloques>['B']; edita: boolean; recargar: () => void }) {
  const h = hoy(), ents = entradasDelMes(D, m), cams = camionesDelMes(D, m);
  const [pincel, setPincel] = useState<string | null>(null);
  const [dlg, setDlg] = useState<{ x: PlanEnt | null; nuevo?: { f: string; k: string } } | null>(null);
  const provs = [...new Set([...cams.map((c) => c.p), ...ents.map((x) => x.p).filter(Boolean) as string[]])].sort((a, b) => nomP(D, a).localeCompare(nomP(D, b), 'es'));
  const SIp = stockInicio(D, m, cons, B), dias = diasMes(m), w0 = (new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).getDay() + 6) % 7;
  const lin = lineas(D).map(([n, mm]) => key(n, mm)).filter((k) => (SIp.ini[k] || 0) > 0 || ents.some((x) => x.k === k));
  const ini = stockCadaDia(D, m, cons, SIp, lin);
  const corto = (k: string) => { const [n, mm] = k.split('|'), nv = D.naves.find((x) => x.id === n)?.nombre ?? '', varias = lin.filter((z) => z.startsWith(`${n}|`)).length > 1;
    const dig = nv.replace(/\D/g, ''), c = dig ? `N${dig}` : nv.split(/\s+/).map((w) => w[0]).join('').toUpperCase();
    const an = nombreAl(D, mm), ad = an.replace(/\D/g, ''); return varias ? `${c}·${ad || an.slice(0, 3)}` : c; };
  async function mover(x: PlanEnt, cambio: Partial<{ f: string; k: string; p: string | null }>) {
    const nx = { ...x, ...cambio };
    if (nx.o !== 'B' && nx.p && !permiteNave(D, nx.p, nx.k)) return aviso(`Descarga no permitida. Los camiones de ${nomP(D, nx.p)} solo pueden descargar en ${nombreNave(D, naveProv(D, nx.p))}.`);
    if (nx.o === 'B' && cambio.k && x.k && cambio.k.split('|')[0] !== x.k.split('|')[0]) return aviso('Lo del externo ya está facturado a su nave: no se puede pasar a la otra');
    const { error } = await col().from('plan_entradas').update(entAFila(D, nx)).eq('id', x.id);
    if (error) return aviso(errTxt(error.message));
    aviso(cambio.p !== undefined && Object.keys(cambio).length === 1 ? `${dmy(x.f)}: camión de ${nomP(D, cambio.p)}` : `Camión movido: ${diaSem(nx.f)} ${dmy(nx.f)} · ${nomL(D, nx.k)}`); recargar();
  }
  const malos = ents.filter((x) => x.o !== 'B' && !x.rec && x.p && !permiteNave(D, x.p, x.k));
  return (
    <section className="tarjeta-seccion" aria-label="Calendario de camiones">
      <div className="col-hd"><h3>Calendario de camiones</h3><span className="nota" style={{ margin: 0 }}>{ents.filter((x) => x.o !== 'B').length} de {cams.reduce((a, c) => a + (c.n || 0), 0)} camiones colocados</span></div>
      {malos.length > 0 && <p className="aviso-linea mal">{malos.length}{malos.length === 1 ? ' camión' : ' camiones'} asignado{malos.length === 1 ? '' : 's'} a una nave en la que no puede descargar: {malos.map((x) => `${diaSem(x.f)} ${dmy(x.f)} · ${nomP(D, x.p)} solo descarga en ${nombreNave(D, naveProv(D, x.p))}`).join(', ')}.</p>}
      {pincel ? <p className="aviso-linea col-volver"><span>Poniendo «{nomP(D, pincel)}»: toca cada camión que sea de {nomP(D, pincel)}.</span><button type="button" className="boton peq" onClick={() => setPincel(null)}>Terminar</button></p>
        : provs.length > 0 && edita && <p className="nota">Para poner el proveedor rápido: toca un proveedor de aquí abajo y luego toca sus camiones en el calendario.</p>}
      <div className="col-cc-provs">
        {provs.map((p) => { const n = cams.filter((c) => c.p === p).reduce((a, c) => a + (c.n || 0), 0), co = ents.filter((x) => x.o !== 'B' && x.p === p).length, ll = ents.filter((x) => x.o !== 'B' && x.p === p && x.rec).length;
          return <button key={p} type="button" className={'col-cc-prov' + (pincel === p ? ' on' : '')} aria-pressed={pincel === p} disabled={!edita} style={{ ['--cc' as string]: colProv(D, p, provs) }} onClick={() => setPincel(pincel === p ? null : p)}>
            <span className="col-dot" style={{ background: colProv(D, p, provs) }} /><b>{nomP(D, p)}</b><span className="num">{n ? `${co} de ${n}` : co}{(n || co) === 1 ? ' camión' : ' camiones'}{n ? ` · ${fmt(n * KG_CAM)} kg` : ''}{ll ? ` · ${ll} llegados` : ''}</span></button>; })}
        {ents.some((x) => x.o !== 'B' && !x.p) && <span className="col-cc-prov"><span className="col-dot" style={{ background: '#94a3b8' }} /><b>Sin proveedor</b><span className="num">{ents.filter((x) => x.o !== 'B' && !x.p).length} camiones</span></span>}
        {ents.some((x) => x.o === 'B') && <span className="col-cc-prov"><span className="col-dot" style={{ background: '#d97706' }} /><b>B · del externo</b><span className="num">{ents.filter((x) => x.o === 'B').length} traídas</span></span>}
      </div>
      <div className="col-cc">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((t, i) => <div key={t} className={'col-cc-h' + (i >= 5 ? ' finde' : '')}>{t}</div>)}
        {Array.from({ length: w0 }, (_, i) => <div key={`v${i}`} className="col-cc-d vacio" />)}
        {dias.map((d, di) => { const rel = relevosDia(D, d), pas = d < h, fin = (w0 + di) % 7 >= 5, T = D.turnos.length || 3;
          return <div key={d} className={'col-cc-d' + (fin ? ' finde' : '') + (rel === 0 ? ' libre' : '') + (d === h ? ' hoy' : '') + (pas ? ' pasado' : '')} aria-label={`${diaSem(d)} ${dmy(d)}`}>
            <div className="col-cc-dn">{diaSem(d)} {+d.slice(8)}{rel > 0 && rel < T ? ` · ${rel} rel.` : ''}</div>
            {(rel > 0 || ents.some((x) => x.f === d)) && lin.map((k) => { const v = ini[k]?.[d], [n, mm] = k.split('|'), mn = minimoDe(D, n, mm);
              const est = v == null ? '' : v < 0 ? ' neg' : mn && v < mn ? ' bajo' : '';
              return <div key={k} className="col-cc-l" style={{ ['--lc' as string]: colorAl(D, mm) }} title={`${nomL(D, k)}${v != null ? `: ${fmt(v)} f al empezar el día` : ''}`}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const x = ents.find((y) => y.id === e.dataTransfer.getData('text/plain')); if (x && !x.rec && (x.f !== d || x.k !== k)) void mover(x, { f: d, k }); }}
                onClick={() => { if (!edita) return; if (pas) return aviso('Ese día ya ha pasado'); setDlg({ x: null, nuevo: { f: d, k } }); }}>
                <span className="col-cc-n">{corto(k)}</span><b className={'num col-cc-v' + est}>{v == null ? '' : fmt(v)}</b>
                {ents.filter((x) => x.f === d && x.k === k).map((x) => { const esB = x.o === 'B', c = esB ? '#d97706' : colProv(D, x.p, provs), mal = !esB && !x.rec && x.p && !permiteNave(D, x.p, x.k);
                  return <button key={x.id} type="button" className={'col-cc-chip' + (x.rec ? ' rec' : '') + (esB ? ' b' : '')} style={{ ['--cc' as string]: c }} draggable={edita && !x.rec}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', x.id)} aria-label={`${esB ? 'Traída del externo' : `Camión${x.p ? ` de ${nomP(D, x.p)}` : ''}`} · ${fmt(x.fa)} f${x.rec ? ' · ya ha llegado' : ''}`}
                    onClick={(e) => { e.stopPropagation(); if (x.rec) return aviso('Este camión ya ha llegado'); if (!edita) return;
                      if (pincel && !esB) { if (x.p !== pincel) void mover(x, { p: pincel }); return; } setDlg({ x }); }}>{mal ? '⚠ ' : x.rec ? '✓ ' : '+'}{fmt(x.fa)}{esB && <small> B</small>}</button>; })}
              </div>; })}
          </div>; })}
        {/* los camiones por decidir */}
      </div>
      {ents.some((x) => !x.k) && <p className="nota">Por decidir: {ents.filter((x) => !x.k).map((x) => <button key={x.id} type="button" className="boton-texto" onClick={() => edita && setDlg({ x })}>{diaSem(x.f)} {dmy(x.f)} · {fmt(x.fa)} f{x.p ? ` · ${nomP(D, x.p)}` : ''}</button>)}</p>}
      <p className="nota">Cada día: los fardos que habrá en fábrica de cada nave al empezar (en rojo si se acaba, en amarillo bajo el mínimo) y los camiones que llegan, del color de su proveedor. Toca un camión para cambiarlo de día, de nave o de proveedor, o arrástralo en el ordenador. Toca un hueco para añadir uno.</p>
      {dlg && <DlgCamion D={D} m={m} x={dlg.x} nuevo={dlg.nuevo} provs={provs} alCerrar={() => setDlg(null)} recargar={recargar} />}
    </section>
  );
}

function DlgCamion({ D, m, x, nuevo, provs, alCerrar, recargar }: { D: DatosColadas; m: string; x: PlanEnt | null; nuevo?: { f: string; k: string }; provs: string[]; alCerrar: () => void; recargar: () => void }) {
  const esB = x?.o === 'B';
  const k0 = x ? x.k : nuevo!.k;
  const [f, setF] = useState({ f: x ? x.f : nuevo!.f, k: k0, p: x?.p ?? '', fa: String(x ? x.fa : Math.round(mediaCamion(D, (k0 || `|${D.aleaciones[0]?.id}`).split('|')[1]).fa)) });
  const [err, setErr] = useState('');
  const [ya, setYa] = useState(false);
  const todosP = [...new Set([...provs, ...D.provAlu])];
  async function guardar() {
    const fa = parseInt(f.fa, 10); if (!f.f || !(fa > 0)) return setErr('Pon el día y los fardos.');
    if (!esB && f.p && !permiteNave(D, f.p, f.k)) return setErr(`Descarga no permitida. Los camiones de ${nomP(D, f.p)} solo pueden descargar en ${nombreNave(D, naveProv(D, f.p))}. Asígnalo a ${nombreNave(D, naveProv(D, f.p))} o elige otro proveedor.`);
    if (esB && x && f.k.split('|')[0] !== x.k.split('|')[0]) return setErr('Lo del externo ya está facturado a su nave: no se puede pasar a la otra');
    const fila = entAFila(D, { f: f.f, k: f.k, fa, o: esB ? 'B' : 'C', p: esB ? null : f.p || null, extra: x?.extra, auto: x?.auto });
    const { error } = x ? await col().from('plan_entradas').update(fila).eq('id', x.id) : await col().from('plan_entradas').insert(fila);
    if (error) return setErr(errTxt(error.message));
    aviso(x ? `Camión movido: ${diaSem(f.f)} ${dmy(f.f)} · ${nomL(D, f.k)}` : `Camión añadido el ${dmy(f.f)}`); alCerrar(); recargar();
  }
  async function quitar() {
    if (!x || !confirm('¿Quitar este camión del calendario?')) return;
    const { error } = await col().from('plan_entradas').delete().eq('id', x.id);
    if (error) return aviso('No se pudo'); aviso('Quitado'); alCerrar(); recargar();
  }
  void m;
  return (
    <Ventana titulo={nuevo ? 'Añadir camión' : esB ? 'Traída del externo (B)' : `Camión${x?.p ? ` de ${nomP(D, x.p)}` : ''}`} alCerrar={alCerrar} pie={<>
      {x && <button type="button" className="boton sec" onClick={quitar}>Quitar</button>}
      {x && !esB && <button type="button" className="boton sec" onClick={() => { alCerrar(); llegaCamion(D, x); }}>Ha llegado</button>}
      {x && !esB && !x.rec && <button type="button" className="boton sec" onClick={() => setYa(true)}>Ya está metido</button>}
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" onClick={guardar}>{nuevo ? 'Añadir' : 'Guardar'}</button></>}>
      <label className="campo"><span>Día</span><input type="date" value={f.f} onChange={(e) => setF({ ...f, f: e.target.value })} /></label>
      <label className="campo"><span>Entra en</span><select value={f.k} onChange={(e) => setF({ ...f, k: e.target.value })}>
        {!esB && <option value="">Por decidir</option>}
        {lineas(D).filter(([n]) => !esB || !x?.k || n === x.k.split('|')[0]).map(([n, mm]) => <option key={key(n, mm)} value={key(n, mm)}>{nomL(D, key(n, mm))}</option>)}</select></label>
      {esB ? <p className="nota">Lo del externo ya está facturado a su nave: solo se puede cambiar de día.</p>
        : <label className="campo"><span>Proveedor</span><select value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })}><option value="">—</option>
          {todosP.filter((p) => !nuevo || permiteNave(D, p, f.k) || f.p === p).map((p) => <option key={p} value={p}>{nomP(D, p)}{naveProv(D, p) ? ` (solo ${nombreNave(D, naveProv(D, p))})` : ''}</option>)}</select></label>}
      <label className="campo"><span>Fardos</span><input className="num" inputMode="numeric" value={f.fa} onChange={(e) => setF({ ...f, fa: e.target.value })} /></label>
      {err && <p className="aviso-linea mal">{err}</p>}
      {ya && x && <YaMetido D={D} x={x} alCerrar={() => { setYa(false); alCerrar(); }} recargar={recargar} />}
    </Ventana>
  );
}

/** «Ya está metido»: el camión del plan que ya se metió como entrada: se elige la entrada y queda recibido con ella (si estaba unida a otro
 *  camión, ese vuelve a pendiente). */
export function YaMetido({ D, x, alCerrar, recargar }: { D: DatosColadas; x: PlanEnt; alCerrar: () => void; recargar: () => void }) {
  const dist = (f: string) => Math.abs((new Date(f).getTime() - new Date(x.f).getTime()) / 864e5);
  const E = D.movs.filter((r) => r.t === 'E' && !r.h && r.f).map((r) => ({ r, l: D.lotes.find((y) => y.id === r.d) })).filter((y) => y.l && dist(y.r.f) <= 10).sort((a, b) => dist(a.r.f) - dist(b.r.f));
  const unido = (id: string) => D.planEnt.find((y) => y.rec?.l === id);
  async function elegir(y: (typeof E)[number]) {
    const { error } = await col().rpc('marcar_plan', { p_empresa: D.emp, p_entrada: x.id, p_rec: { colada: y.l!.id, fecha: y.r.f, centro: y.l!.nave, aleacion: y.l!.material } });
    if (error) return aviso('No se pudo guardar');
    aviso(`Camión marcado como recibido con la entrada de ${y.l!.nombre || '?'}`); alCerrar(); recargar();
  }
  return (
    <Ventana titulo="¿Con qué entrada llegó?" alCerrar={alCerrar} pie={<button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>}>
      <p className="nota">Camión previsto del {dmy(x.f)}{x.k ? ` para ${nomL(D, x.k)}` : ''} ({fmt(x.fa)} f). Elige la entrada que ya metiste: el camión queda recibido y no hay que meterla otra vez.</p>
      {E.length ? E.map((y) => { const u = unido(y.l!.id); return <button key={y.r.i} type="button" className="col-ym" onClick={() => elegir(y)}>
        <b>{dmy(y.r.f)} · {y.l!.nombre || 'coladas por saber'} · {fmt(y.r.fa)} f</b>
        <span className="nota" style={{ margin: 0 }}>{nombreNave(D, y.l!.nave)} · {nombreAl(D, y.l!.material)}{y.l!.proveedor ? ` · ${y.l!.proveedor}` : ''}{y.r.sa ? ' · sin albarán' : ''}{u ? ` · ahora unida al camión del ${dmy(u.f)}${u.k ? ` (${nomL(D, u.k)})` : ''}` : ''}</span></button>; })
        : <p className="nota">No hay entradas 10 días alrededor de ese día.</p>}
    </Ventana>
  );
}

function BpEnParte({ D, x, alCerrar, recargar }: { D: DatosColadas; x: PlanEnt; alCerrar: () => void; recargar: () => void }) {
  const [nv, mt] = (x.k || '|').split('|'), S = saldos(D);
  const L = D.lotes.filter((l) => l.nave === nv && l.material === mt && l.donde === 'externo' && S[l.id] && S[l.id].fa > 0).sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '') || a.nombre.localeCompare(b.nombre, 'es'));
  const [v, setV] = useState<Record<string, number>>({});
  const [err, setErr] = useState('');
  const [yendo, setYendo] = useState(false);
  const tot = Object.values(v).reduce((a, n) => a + (n > 0 ? n : 0), 0);
  async function guardar() {
    const mal = L.filter((l) => v[l.id] > S[l.id].fa);
    if (!tot) return setErr('Pon los fardos que han llegado.');
    if (mal.length) return setErr(mal.map((l) => `${l.nombre}: solo hay ${fmt(S[l.id].fa)}`).join(' · '));
    setYendo(true);
    try {
      for (const l of L) if (v[l.id] > 0) await subirExterno(D, l as Lote, S[l.id], v[l.id]);
      const { error } = await col().rpc('marcar_plan', { p_empresa: D.emp, p_entrada: x.id, p_rec: { fecha: hoy(), fardos: tot, parte: true } });
      if (error) throw error;
      aviso(`${fmt(tot)} fardos subidos a ${nombreNave(D, nv)}${tot < x.fa ? ` · quedan ${fmt(x.fa - tot)} pendientes` : ''}`); alCerrar(); recargar();
    } catch { setYendo(false); setErr('No se pudo guardar. Revisa en Lotes qué se ha subido antes de repetir.'); }
  }
  if (!L.length) return <Ventana titulo="BP traído en parte" alCerrar={alCerrar}><p className="nota">No hay coladas de {nombreNave(D, nv) || 'esa nave'} en el almacén externo.</p></Ventana>;
  return (
    <Ventana titulo={`BP traído en parte · ${nomL(D, x.k)}`} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" disabled={yendo} onClick={guardar}>Subir a nave</button></>}>
      <p className="nota">Previsto el {dmy(x.f)}: {fmt(x.fa)} fardos. Pon lo que ha llegado de cada colada; se sube a {nombreNave(D, nv)} y el resto sigue en el calendario.</p>
      {L.map((l, i) => <div key={l.id} className="col-rd-vf"><span><b>{l.nombre}</b><div className="nota" style={{ margin: 0 }}>hay {fmt(S[l.id].fa)} f en el externo{i === 0 ? ' · la más antigua' : ''}</div></span>
        <input className="num" inputMode="numeric" placeholder="0" aria-label={`Fardos de ${l.nombre}`} onChange={(e) => { const n = parseInt(e.target.value, 10); setV({ ...v, [l.id]: n > 0 ? n : 0 }); }} /></div>)}
      <p className="nota">{tot ? `Llegan ${fmt(tot)} de ${fmt(x.fa)} fardos previstos${tot < x.fa ? `. Quedan pendientes ${fmt(x.fa - tot)}.` : tot > x.fa ? ' (más de lo previsto).' : '.'}` : 'Escribe cuántos fardos han llegado de cada colada.'}</p>
      {err && <p className="aviso-linea mal">{err}</p>}
    </Ventana>
  );
}

// ---------- días de trabajo ----------
function DiasTrabajo({ D, m, recargar }: { D: DatosColadas; m: string; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.ajuste.editar');
  const dias = diasMes(m), w0 = (new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).getDay() + 6) % 7, T = D.turnos.length || 3, ult = D.turnos[T - 1]?.nombre?.toLowerCase() ?? 'noche';
  const base = (f: string) => D.relevosSemana[new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)).getDay()] ?? 0;
  const txt = (n: number) => (n >= T ? `${T} relevos` : n === T - 1 && T > 1 ? `sin ${ult}` : n === 0 ? 'no trabaja' : `${n} relevo${n === 1 ? '' : 's'}`);
  async function cambia(f: string) {
    const n = relevosDia(D, f), sg = n > 0 ? n - 1 : T, c = { ...D.calendario };
    if (sg === base(f)) delete c[f]; else c[f] = sg;
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'calendario', p_valor: c });
    if (error) return aviso('No se pudo guardar'); aviso(`${dmyA(f)}: ${txt(sg)}`); recargar();
  }
  const nd = dias.filter((f) => relevosDia(D, f) > 0).length, eq = laborables(D, dias[0], dias[dias.length - 1]), fies = dias.filter((f) => base(f) > 0 && relevosDia(D, f) === 0).length;
  return (
    <section className="tarjeta-seccion" aria-label="Días de trabajo">
      <div className="col-hd"><h3>Días de trabajo</h3><span className="nota" style={{ margin: 0 }}>{nd} días · equivale a {eq.toLocaleString('es-ES')} días completos</span></div>
      <div className="col-cal">{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((t) => <div key={t} className="col-cal-h">{t}</div>)}
        {Array.from({ length: w0 }, (_, i) => <div key={`v${i}`} />)}
        {dias.map((f) => { const n = relevosDia(D, f), cambiado = typeof D.calendario[f] === 'number';
          return <button key={f} type="button" disabled={!edita} className={`col-cal-d r${Math.min(n, 3)}${cambiado ? ' cambio' : ''}${f === hoy() ? ' hoy' : ''}`} aria-label={`${dmyA(f)}: ${txt(n)}`} title={`${dmyA(f)}: ${txt(n)} (toca para cambiar)`} onClick={() => cambia(f)}>
            <b>{+f.slice(8)}</b><span>{n >= T ? '' : n === T - 1 && T > 1 ? `sin ${ult.charAt(0).toUpperCase()}` : n === 0 ? '—' : `${n} rel.`}</span></button>; })}
      </div>
      <p className="nota">Toca un día para cambiarlo: {T} relevos → sin {ult} → … → no trabaja. Por defecto, lo de los relevos de cada día de la semana (Ajustes).{fies ? ` Este mes hay ${fies} día(s) laborable(s) marcados sin trabajo.` : ''} La previsión gasta en cada día según los relevos que se trabajan.</p>
    </section>
  );
}

function ValorStock({ D, m }: { D: DatosColadas; m: string }) {
  const S = saldos(D); let tot = 0, nave = 0, ext = 0; const porNave: Record<string, number> = {};
  D.lotes.forEach((l) => { const s = S[l.id]; if (!s) return; const v = (s.kg / 1000) * precioDe(D, m, l.proveedor_id, l.material).v; tot += v; porNave[l.nave] = (porNave[l.nave] || 0) + v; if (l.donde === 'externo') ext += v; else nave += v; });
  const sin = D.lotes.filter((l) => { const s = S[l.id]; return s && s.kg > 0 && !precioDe(D, m, l.proveedor_id, l.material).v; });
  return (
    <section className="tarjeta-seccion" aria-label="Valor del stock">
      <div className="col-hd"><h3>Valor del stock</h3><b className="num">{eur(tot)}</b></div>
      <div className="tabla-scroll"><table className="tabla-inventario"><tbody>
        {D.naves.map((n) => <tr key={n.id}><td>{n.nombre}</td><td className="num">{eur(porNave[n.id] || 0)}</td></tr>)}
        <tr><td className="nota">En las naves</td><td className="num nota">{eur(nave)}</td></tr><tr><td className="nota">En el almacén externo</td><td className="num nota">{eur(ext)}</td></tr>
      </tbody></table></div>
      {sin.length > 0 && <p className="aviso-linea">{sin.length} colada(s) sin precio este mes: {sin.slice(0, 4).map((l) => `${l.nombre}${l.proveedor ? ` (${l.proveedor})` : ' (sin proveedor)'}`).join(', ')}{sin.length > 4 ? '…' : ''}. No suman al valor.</p>}
    </section>
  );
}

// ---------- camiones contratados ----------
function Contratados({ D, m, edita, vePrecio, recargar }: { D: DatosColadas; m: string; edita: boolean; vePrecio: boolean; recargar: () => void }) {
  const cams = camionesDelMes(D, m), tot = cams.reduce((a, c) => a + (c.n || 0), 0);
  const [nc, setNc] = useState({ p: '', m: '', n: '' });
  const imp = (c: { p: string; m: string; n: number }) => (c.n || 0) * (KG_CAM / 1000) * precioDe(D, m, c.p, c.m).v;
  async function cambia(id: string, n: number) { const { error } = await col().from('plan_camiones').update({ camiones: n }).eq('id', id); if (error) return aviso('No se pudo guardar'); recargar(); }
  async function quita(id: string) { const { error } = await col().from('plan_camiones').delete().eq('id', id); if (error) return aviso('No se pudo'); aviso('Quitado'); recargar(); }
  async function nave(p: string, v: string) {
    const c = { ...D.naveProv }; if (v) c[p] = v; else delete c[p];
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'nave_proveedor', p_valor: c });
    if (error) return aviso('No se pudo guardar'); aviso(v ? `${nomP(D, p)}: solo descarga en ${nombreNave(D, v)}` : `${nomP(D, p)}: descarga en cualquier nave`); recargar();
  }
  async function anade(e: React.FormEvent) {
    e.preventDefault(); const n = parseInt(nc.n, 10); if (!nc.p || !nc.m || !(n > 0)) return;
    const { error } = await col().from('plan_camiones').insert({ empresa_id: D.emp, mes: m, proveedor_id: nc.p, aleacion_id: nc.m, camiones: n, orden: cams.length + 1 });
    if (error) return aviso('No se pudo guardar'); aviso('Añadido'); setNc({ ...nc, n: '' }); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Camiones contratados">
      <div className="col-hd"><h3>Camiones contratados</h3><span className="num nota" style={{ margin: 0 }}>{tot} camiones · {fmt((tot * KG_CAM) / 1000)} Ton{vePrecio ? ` · ${eur(cams.reduce((a, c) => a + imp(c), 0))}` : ''}</span></div>
      {cams.length ? <div className="tabla-scroll"><table className="tabla-inventario col-cont">
        <thead><tr><th>Proveedor</th><th>Camiones</th><th>Descarga en</th><th className="num">Toneladas</th>{vePrecio && <th className="num">Importe</th>}<th /></tr></thead>
        <tbody>{cams.map((c) => <tr key={c.id}>
          <td><span className="col-dot" style={{ background: colorAl(D, c.m) }} /> {nomP(D, c.p) || '—'}<div className="nota" style={{ margin: 0 }}>{nombreAl(D, c.m)}</div></td>
          <td><input key={`${c.id}-${c.n}`} className="num" inputMode="numeric" disabled={!edita} defaultValue={c.n} aria-label={`Camiones de ${nomP(D, c.p)}`} onBlur={(e) => { const v = parseInt(e.target.value, 10); if ((isNaN(v) ? 0 : v) !== c.n) void cambia(c.id, isNaN(v) ? 0 : v); }} /></td>
          <td><select value={naveProv(D, c.p)} disabled={!edita} aria-label={`Dónde descarga ${nomP(D, c.p)}`} onChange={(e) => nave(c.p, e.target.value)}><option value="">Cualquier nave</option>{D.naves.map((n) => <option key={n.id} value={n.id}>Solo {n.nombre}</option>)}</select></td>
          <td className="num">{fmt(((c.n || 0) * KG_CAM) / 1000)} Ton</td>{vePrecio && <td className="num">{eur(imp(c))}</td>}
          <td>{edita && <button type="button" className="boton sec peq" onClick={() => quita(c.id)}>Quitar</button>}</td></tr>)}</tbody>
      </table></div> : <p className="vacio">Todavía no has metido el plan de este mes.</p>}
      {edita && <form onSubmit={anade}><div className="fila-campos">
        <label className="campo"><span>Proveedor</span><select value={nc.p} onChange={(e) => setNc({ ...nc, p: e.target.value })}><option value="">—</option>{provsAlu(D).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Aleación</span><select value={nc.m} onChange={(e) => setNc({ ...nc, m: e.target.value })}><option value="">—</option>{D.aleaciones.filter((a) => !a.baja).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
        <label className="campo"><span>Camiones</span><input className="num" inputMode="numeric" value={nc.n} onChange={(e) => setNc({ ...nc, n: e.target.value })} /></label>
      </div><button type="submit" className="boton sec" disabled={!(nc.p && nc.m && parseInt(nc.n, 10) > 0)}>Añadir al plan</button></form>}
    </section>
  );
}

// ---------- calendario de entradas ----------
function Entradas({ D, m, cons, B, edita, recargar }: { D: DatosColadas; m: string; cons: Record<string, number>; B: ReturnType<typeof bloques>['B']; edita: boolean; recargar: () => void }) {
  const h = hoy(), ents = entradasDelMes(D, m), totCam = camionesDelMes(D, m).reduce((a, c) => a + (c.n || 0), 0), colocados = ents.filter((x) => x.o !== 'B').length;
  const MC = mediaCamion(D, D.aleaciones[0]?.id), faDef = String(Math.round(MC.fa));
  const [ne, setNe] = useState({ f: '', k: '', fa: faDef, o: 'C' as 'C' | 'B' });
  const [prop, setProp] = useState<boolean | null>(null);
  const [ya, setYa] = useState<PlanEnt | null>(null);
  const [parte, setParte] = useState<PlanEnt | null>(null);
  const lineasBP = lineas(D).map(([n, mm]) => key(n, mm)).filter((k) => B[k].faE > 0);
  const bpPlan: Record<string, number> = {}; ents.forEach((x) => { if (x.o === 'B' && x.k) bpPlan[x.k] = (bpPlan[x.k] || 0) + x.fa; });
  const opc = (o: 'C' | 'B', actual: string, p?: string | null) => o === 'B'
    ? [...new Set([...lineasBP, ...(actual ? [actual] : [])])].map((k) => <option key={k} value={k}>{nomL(D, k)}</option>)
    : [<option key="" value="">Por decidir</option>, ...lineas(D).map(([n, mm]) => { const k = key(n, mm), no = !!p && !permiteNave(D, p, k);
      return <option key={k} value={k} disabled={no && actual !== k}>{nomL(D, k)}{no ? ` (no permitido para ${nomP(D, p)})` : ''}</option>; })];
  async function upd(x: PlanEnt, c: Partial<PlanEnt>) {
    const nx = { ...x, ...c };
    if (c.k !== undefined && x.o !== 'B' && x.p && !permiteNave(D, x.p, c.k)) return aviso(`Descarga no permitida. Los camiones de ${nomP(D, x.p)} solo pueden descargar en ${nombreNave(D, naveProv(D, x.p))}.`);
    const { error } = await col().from('plan_entradas').update(entAFila(D, nx)).eq('id', x.id);
    if (error) return aviso(errTxt(error.message)); aviso(c.k !== undefined ? (c.k ? `Movida a ${nomL(D, c.k)}` : 'Queda sin asignar') : 'Fardos cambiados'); recargar();
  }
  async function quitar(x: PlanEnt) { const { error } = await col().from('plan_entradas').delete().eq('id', x.id); if (error) return aviso('No se pudo'); aviso('Quitada'); recargar(); }
  async function traido(x: PlanEnt) {
    if (!confirm(`¿Marcar como traído el BP del ${dmy(x.f)}?\n\nEl traslado de fardos se hace en Lotes → «Traer a nave». Esto sólo lo quita de la previsión.`)) return;
    const { error } = await col().rpc('marcar_plan', { p_empresa: D.emp, p_entrada: x.id, p_rec: { fecha: hoy() } });
    if (error) return aviso('No se pudo'); aviso('Marcado como traído'); recargar();
  }
  async function anade(e: React.FormEvent) {
    e.preventDefault(); const fa = parseInt(ne.fa, 10); if (!ne.f || !(fa > 0) || (ne.o === 'B' && !ne.k)) return;
    const { error } = await col().from('plan_entradas').insert(entAFila(D, { f: ne.f, k: ne.k, fa, o: ne.o }));
    if (error) return aviso('No se pudo guardar'); aviso('Añadida'); setNe({ ...ne, fa: faDef }); recargar();
  }
  const U = urgencia(D, cons, B), sinA = ents.filter((x) => !x.k).length;
  const faExt = (k: string) => B[k]?.faE ?? 0, pasa = ne.o === 'B' && ne.k && parseInt(ne.fa, 10) > 0 && (bpPlan[ne.k] || 0) + parseInt(ne.fa, 10) > faExt(ne.k);
  return (
    <section className="tarjeta-seccion" aria-label="Calendario de entradas">
      <div className="col-hd"><h3>Calendario de entradas</h3><span className="nota" style={{ margin: 0 }}>{colocados} de {totCam} camiones colocados{sinA ? ` · ${sinA} por decidir` : ''}</span></div>
      {edita && <div className="botones-eleccion"><button type="button" className="boton" onClick={() => setProp(false)}>Completar plan automáticamente</button><button type="button" className="boton sec" onClick={() => setProp(true)}>Rehacer desde mañana</button></div>}
      {ents.length ? <div className="tabla-scroll"><table className="tabla-inventario col-plan-ent">
        <thead><tr><th>Día</th><th>Destino</th><th>Origen</th><th className="num">Fardos</th><th /></tr></thead>
        <tbody>{ents.map((x) => { const mc = mediaCamion(D, x.k ? x.k.split('|')[1] : D.aleaciones[0]?.id);
          return <tr key={x.id}>
            <td className="num">{dmy(x.f)}</td>
            <td><select value={x.k} disabled={!edita || !!x.rec} aria-label={`Destino del ${dmy(x.f)}`} onChange={(e) => upd(x, { k: e.target.value })}>{opc(x.o, x.k, x.o !== 'B' ? x.p : null)}</select>
              {x.o === 'B' && <div className="nota" style={{ margin: 0 }}>fijo: ya facturado a esa nave</div>}</td>
            <td>{x.o === 'B' ? <span className="chapa pendiente">BP externo</span> : <span className={x.extra ? 'chapa sin-cuadrar' : 'chapa firmado'}>{x.extra ? 'Camión extra' : 'Camión'}</span>}{x.p && <div className="nota" style={{ margin: 0 }}>{nomP(D, x.p)}</div>}</td>
            <td className="num">{x.rec ? `+${fmt(x.fa)}` : <><input key={`${x.id}-${x.fa}`} className="num col-plan-fa" inputMode="numeric" disabled={!edita} defaultValue={x.fa} aria-label={`Fardos previstos del ${dmy(x.f)}`}
              onBlur={(e) => { const v = parseInt(e.target.value, 10); if (v > 0 && v !== x.fa) void upd(x, { fa: v }); }} />
              {x.o !== 'B' && mc.n > 0 && Math.abs(x.fa - mc.fa) >= 2 && <div className="nota" style={{ margin: 0 }}>media real {Math.round(mc.fa)} f</div>}</>}</td>
            <td className="col-acc">{x.rec ? <span><span className="chapa firmado">{x.o === 'B' ? (x.rec.parte ? `Traído ${dmy(x.rec.f)}` : 'Traído') : `Recibido ${dmy(x.rec.f)}`}</span>
                {x.rec.k && x.k && x.rec.k !== x.k && <div className="nota" style={{ margin: 0 }}>desviado a {nomL(D, x.rec.k)}</div>}</span>
              : <>{x.f < h && <span className="chapa sin-cuadrar">Retrasado</span>}
                {x.o === 'B' ? <>{edita && <button type="button" className="boton sec peq" onClick={() => traido(x)}>Traído</button>}<button type="button" className="boton peq" onClick={() => setParte(x)}>Traído en parte</button></>
                  : <button type="button" className="boton peq" onClick={() => llegaCamion(D, x)}>Ha llegado</button>}</>}
              {edita && <button type="button" className="boton sec peq" onClick={() => quitar(x)}>Quitar</button>}</td>
          </tr>; })}</tbody>
      </table></div> : <p className="vacio">Sin entradas colocadas. La proyección sólo restará consumo.</p>}
      {U.length > 0 && <p className={'aviso-linea' + (U[0].dias <= 5 ? ' mal' : '')}>{sinA ? `Tienes ${sinA} llegada(s) por decidir. ` : ''}La que antes se queda corta es {nomL(D, U[0].k)}: {U[0].dias} día{U[0].dias === 1 ? '' : 's'} de material en fábrica{U[1] ? `, seguida de ${nomL(D, U[1].k)} con ${U[1].dias}` : ''}.</p>}
      {edita && <form onSubmit={anade}>
        <div className="fila-campos">
          <label className="campo"><span>Día</span><input type="date" value={ne.f} onChange={(e) => setNe({ ...ne, f: e.target.value })} /></label>
          <label className="campo"><span>Destino</span><select value={ne.k} onChange={(e) => setNe({ ...ne, k: e.target.value })}>{opc(ne.o, ne.k)}</select></label>
          <label className="campo"><span>Fardos</span><input className="num" inputMode="numeric" value={ne.fa} onChange={(e) => setNe({ ...ne, fa: e.target.value })} /></label>
        </div>
        <div className="campo"><span>De dónde viene</span><div className="botones-eleccion" role="group" aria-label="De dónde viene">{([['C', 'Camión del proveedor'], ['B', 'Del almacén externo (BP)']] as const).map(([v, t]) =>
          <button key={v} type="button" className={'boton peq' + (ne.o === v ? '' : ' sec')} aria-pressed={ne.o === v} onClick={() => setNe({ ...ne, o: v, k: v === 'B' && (!ne.k || !lineasBP.includes(ne.k)) ? lineasBP[0] || '' : ne.k })}>{t}</button>)}</div></div>
        {ne.o === 'B' && (lineasBP.length ? <p className="nota">El material del externo ya está facturado a su nave, así que sólo puede entrar ahí. Disponibles ahora: {lineasBP.map((k) => `${nomL(D, k)} ${fmt(faExt(k))} f`).join(' · ')}.</p>
          : <p className="aviso-linea">No hay nada en el almacén externo que traer.</p>)}
        {pasa && <p className="aviso-linea mal">Te pasas: en el externo hay {fmt(faExt(ne.k))} fardos de {nomL(D, ne.k)} y con esta llevarías {fmt((bpPlan[ne.k] || 0) + parseInt(ne.fa, 10))} planificados.</p>}
        <button type="submit" className="boton sec" disabled={!(ne.f && parseInt(ne.fa, 10) > 0 && (ne.o !== 'B' || ne.k))}>Añadir al calendario</button>
      </form>}
      <p className="nota">{MC.n ? `Un camión trae de media ${(Math.round(MC.fa * 10) / 10).toLocaleString('es-ES')} fardos (${fmt(MC.kg)} kg), según los ${MC.n} camiones registrados; se afina con cada entrada.` : `Un camión son ${FA_CAM} fardos de media (${fmt(KG_CAM)} kg).`} Puedes dejar el destino en «Por decidir» y asignarlo el día que llegue: hasta entonces no cuenta en ninguna proyección. Marca «Del almacén externo» los días que en el planning ponga BP.</p>
      {prop !== null && <VerPropuesta D={D} m={m} cons={cons} B={B} desdeCero={prop} alCerrar={() => setProp(null)} recargar={recargar} />}
      {ya && <YaMetido D={D} x={ya} alCerrar={() => setYa(null)} recargar={recargar} />}
      {parte && <BpEnParte D={D} x={parte} alCerrar={() => setParte(null)} recargar={recargar} />}
    </section>
  );
}

function VerPropuesta({ D, m, cons, B, desdeCero, alCerrar, recargar }: { D: DatosColadas; m: string; cons: Record<string, number>; B: ReturnType<typeof bloques>['B']; desdeCero: boolean; alCerrar: () => void; recargar: () => void }) {
  const R = useMemo(() => planificar(D, m, cons, B, desdeCero), [D, m, cons, B, desdeCero]);
  const [yendo, setYendo] = useState(false);
  const sinD = new Set(D.descargas.sin ?? []), DS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  async function guardar() {
    setYendo(true);
    if (R.quitar.length) { const { error } = await col().from('plan_entradas').delete().in('id', R.quitar.map((x) => x.id)); if (error) { setYendo(false); return aviso('No se pudo guardar'); } }
    if (R.nuevas.length) { const { error } = await col().from('plan_entradas').insert(R.nuevas.map((x) => entAFila(D, { ...x, auto: true }))); if (error) { setYendo(false); return aviso('No se pudo guardar'); } }
    aviso(`Plan guardado: ${R.nuevas.length} carga(s) añadidas`); alCerrar(); recargar();
  }
  return (
    <Ventana titulo={`${desdeCero ? 'Plan nuevo' : 'Completar el plan'} · ${nomMes(m)}`} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      {(R.nuevas.length > 0 || desdeCero) && <button type="button" className="boton" disabled={yendo} onClick={guardar}>Guardar en el plan</button>}</>}>
      <p className="nota">Descargas los días laborables{sinD.size ? ` (los ${[...sinD].map((d) => DS[d]).join(' y ')} no)` : ''}, como mucho {D.aleaciones.map((a) => `${D.descargas.max?.[a.id] ?? 1} de ${a.nombre}`).join(' y ')} al día. Primero camiones contratados; si se acaban, BP del externo (la colada más antigua). Cada carga se pone el último día posible antes de bajar del mínimo.{desdeCero ? ' Se quitan las cargas pendientes desde mañana y se colocan de nuevo.' : ' Se respeta todo lo que ya tienes colocado.'}</p>
      {R.nuevas.length > 0 && <div className="tabla-scroll"><table className="tabla-inventario"><thead><tr><th>Día</th><th>Destino</th><th>Origen</th><th className="num">Fardos</th></tr></thead>
        <tbody>{R.nuevas.map((x, i) => <tr key={i}><td className="num">{diaSem(x.f)} {dmy(x.f)}</td><td>{nomL(D, x.k)}</td>
          <td>{x.o === 'B' ? <span className="chapa pendiente">BP {x.col || ''}</span> : x.extra ? <span className="chapa sin-cuadrar">Camión extra</span> : <span className="chapa firmado">{nomP(D, x.p)}</span>}</td>
          <td className="num">{fmt(x.fa)}</td></tr>)}</tbody></table></div>}
      {!R.nuevas.length && <p>Con lo que ya tienes colocado llegas a fin de mes sin bajar de los mínimos. No hace falta añadir nada.</p>}
      {R.extra > 0 && <p className="aviso-linea mal">Faltan {R.extra} camión(es) que no están contratados ni hay en el externo: habría que pedirlos.</p>}
      {R.sobran.length > 0 && <p className="aviso-linea">Contratados que no hacen falta este mes: {R.sobran.map((s) => `${s.n} de ${nomP(D, s.p)} ${nombreAl(D, s.mt)}`).join(', ')}. Se pueden aplazar o dejar como reserva.</p>}
      <p className="nota">A fin de mes quedarían en fábrica: {R.ks.map((k) => { const [n, mt] = k.split('|'); return `${nomL(D, k)} ${fmt(Math.round(R.fin[k]))} f (mínimo ${minimoDe(D, n, mt)})`; }).join(' · ')}.</p>
    </Ventana>
  );
}

// ---------- consumo previsto ----------
function ConsumoPrevisto({ D, m, B, bases, conPrev, edita, recargar }: { D: DatosColadas; m: string; B: ReturnType<typeof bloques>['B']; bases: Record<string, number>; conPrev: boolean; edita: boolean; recargar: () => void }) {
  const F = D.planConsumo[m] || {};
  async function guarda(k: string, t: string) {
    const v = parseFloat(t.replace(',', '.')), c = { ...F }; if (isNaN(v)) delete c[k]; else c[k] = v;
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'plan_consumo', p_valor: { ...D.planConsumo, [m]: c } });
    if (error) return aviso('No se pudo guardar'); aviso('Guardado'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Consumo previsto por día">
      <h3>Consumo previsto por día</h3>
      <div className="tabla-scroll"><table className="tabla-inventario"><thead><tr><th>Línea</th><th>Fardos/día</th><th className="num">Real medido</th></tr></thead>
        <tbody>{lineas(D).map(([n, mm]) => { const k = key(n, mm); return <tr key={k}><td><span className="col-dot" style={{ background: colorAl(D, mm) }} /> {nomL(D, k)}</td>
          <td><input key={`${m}-${k}-${F[k]}`} className="num" inputMode="decimal" disabled={!edita} defaultValue={F[k] != null ? String(F[k]).replace('.', ',') : ''} placeholder={String(bases[k]).replace('.', ',')} aria-label={`Fardos al día ${nomL(D, k)}`}
            onBlur={(e) => { const t = e.target.value.trim(), ant = F[k] != null ? String(F[k]).replace('.', ',') : ''; if (t !== ant) void guarda(k, t); }} /></td>
          <td className="num nota">{B[k].medio.toLocaleString('es-ES')}</td></tr>; })}</tbody></table></div>
      <p className="nota">{conPrev ? 'En blanco usa la previsión según las máquinas en marcha (pestaña Stock). ' : 'En blanco usa el consumo real medido. '}Escribe un número para forzar el de la previsión.</p>
    </section>
  );
}

// ---------- pedido para el mes siguiente ----------
function Pedido({ D, m, cons, B, edita, vePrecio, recargar }: { D: DatosColadas; m: string; cons: Record<string, number>; B: ReturnType<typeof bloques>['B']; edita: boolean; vePrecio: boolean; recargar: () => void }) {
  const [bp, setBp] = useState<Record<string, number>>({});
  const P = pedidoSiguiente(D, m, cons, B, bp), sig = P.sig;
  const pr = (mt: string) => precioMedio(D, sig, mt).v || precioMedio(D, m, mt).v;
  const tot: Record<string, { cam: number; kg: number }> = {}; P.filas.forEach((x) => { tot[x.mt] ??= { cam: 0, kg: 0 }; tot[x.mt].cam += x.cam; tot[x.mt].kg += x.cam * x.kgCam; });
  const yaHay = camionesDelMes(D, sig), cortos = P.filas.filter((x) => x.corto), mesC = (v: string) => nomMes(v).split(' ')[0];
  async function pasar() {
    const nuevos = Object.keys(P.reparto).flatMap((mt) => P.reparto[mt].filter((o) => o.p).map((o, i) => ({ empresa_id: D.emp, mes: sig, proveedor_id: o.p, aleacion_id: mt, camiones: o.n, orden: i + 1 })));
    if (yaHay.length && !confirm(`En ${nomMes(sig)} ya hay ${yaHay.reduce((a, c) => a + (c.n || 0), 0)} camiones contratados. ¿Los sustituyo por este pedido?`)) return;
    if (yaHay.length) { const { error } = await col().from('plan_camiones').delete().in('id', yaHay.map((c) => c.id)); if (error) return aviso('No se pudo guardar'); }
    if (nuevos.length) { const { error } = await col().from('plan_camiones').insert(nuevos); if (error) return aviso('No se pudo guardar'); }
    aviso(`Pedido pasado a ${nomMes(sig)}`); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label={`Pedido para ${nomMes(sig)}`}>
      <div className="col-hd"><h3>Pedido para {nomMes(sig)}</h3><span className="nota" style={{ margin: 0 }}>{P.dSig.toLocaleString('es-ES')} días de trabajo</span></div>
      <div className="tabla-scroll"><table className="tabla-inventario col-pedido">
        <thead><tr><th>Línea</th><th className="num">Acaba {mesC(m)}</th><th className="num">Gasto {mesC(sig)}</th><th className="num">Colchón</th><th className="num">Del externo</th><th className="num">Camiones</th></tr></thead>
        <tbody>{P.filas.map((x) => <tr key={x.k}>
          <td><span className="col-dot" style={{ background: colorAl(D, x.mt) }} /> {nombreNave(D, x.n)}<div className="nota" style={{ margin: 0 }}>{nombreAl(D, x.mt)} · {f1(x.c)} f/día</div></td>
          <td className="num"><div>{fmt(x.fin)}</div>{x.corto && <div className="col-neg" style={{ fontSize: 12 }}>bajo mínimo</div>}</td>
          <td className="num">{fmt(x.consSig)}</td><td className="num">{fmt(x.colchon)}</td>
          <td className="num">{x.extLibre > 0 ? <><input className="num col-plan-fa" inputMode="numeric" placeholder="0" aria-label={`Fardos del externo a traer ${nomL(D, x.k)}`} value={bp[x.k] ? String(bp[x.k]) : ''}
            onChange={(e) => { const v = parseInt(e.target.value, 10); setBp({ ...bp, [x.k]: v > 0 ? v : 0 }); }} /><div className="nota" style={{ margin: 0 }}>hay {fmt(x.extLibre)} f</div></> : <span className="nota">—</span>}</td>
          <td className="num"><div style={{ fontWeight: 700 }}>{x.cam}</div><div className="nota" style={{ margin: 0 }}>≈ {fmt(x.cam * x.faCam)} f</div></td></tr>)}</tbody>
      </table></div>
      {cortos.length > 0 && <p className="aviso-linea">Con el plan de {mesC(m)}, {cortos.map((x) => `${nomL(D, x.k)} acaba con ${fmt(x.finPlan)} f`).join(' y ')} (por debajo del mínimo). El pedido de {mesC(sig)} ya cubre ese hueco desde el día 1.</p>}
      {Object.keys(tot).filter((mt) => tot[mt].cam).map((mt) => <div key={mt} className="col-ped-res"><b>{tot[mt].cam} camiones</b> <span>{nombreAl(D, mt)} · ≈ {fmt(tot[mt].kg / 1000)} t{vePrecio && pr(mt) ? ` · ≈ ${eur((tot[mt].kg / 1000) * pr(mt))}` : ''}</span>
        <div className="nota" style={{ margin: 0 }}>{(P.reparto[mt] || []).map((o) => `${o.p ? nomP(D, o.p) : 'Por decidir'}: ${o.n}`).join(' · ')}</div></div>)}
      <p className="nota">Acaba = fardos en fábrica a fin de mes con el plan actual. Gasto = consumo previsto con las máquinas de ahora y los días de trabajo de {nomMes(sig)} (marca sus fiestas cambiando el mes de arriba). Colchón = mínimo + 2 días de gasto, para aguantar hasta el primer camión del mes siguiente. Si piensas traer BP del externo, pon los fardos y se descuentan. El reparto por proveedor sigue la proporción de los contratados de este mes.</p>
      {edita && <button type="button" className="boton sec" onClick={pasar}>Pasar a camiones contratados de {nomMes(sig)}</button>}
    </section>
  );
}

function Proyeccion({ D, p }: { D: DatosColadas; p: ReturnType<typeof proyeccion>[number] }) {
  const T = D.turnos.length || 3;
  return (
    <section className="tarjeta-seccion" aria-label={nomL(D, p.k)}>
      <div className="col-hd"><span className="col-dot" style={{ background: colorAl(D, p.mat) }} /><h3>{nomL(D, p.k)}</h3><span className={p.corte ? 'chapa sin-cuadrar' : 'chapa firmado'}>{p.corte ? `Se acaba el ${dmy(p.corte)}` : 'Llega a fin de mes'}</span></div>
      <p className="nota">Empieza con {fmt(p.ini)} fardos en fábrica · {p.ext ? `${fmt(p.ext)} fardos esperando en el externo` : 'nada en el externo'}</p>
      {p.filas.length ? <div className="tabla-scroll"><table className="tabla-inventario"><thead><tr><th>Día</th><th className="num">Empieza</th><th className="num">Entra</th><th className="num">Gasta</th><th className="num">Queda</th></tr></thead>
        <tbody>{p.filas.map((f) => <tr key={f.d}><td className="num">{diaSem(f.d)} {dmy(f.d)}{f.rel < T && <div className="nota" style={{ margin: 0 }}>{f.rel} relevo{f.rel === 1 ? '' : 's'}</div>}</td>
          <td className="num">{fmt(f.ini)}</td><td className="num">{f.ent ? `+${fmt(f.ent)}` : '—'}{f.bp && <span className="chapa pendiente"> BP</span>}</td>
          <td className="num">−{f.con.toLocaleString('es-ES')}</td><td className="num" style={f.fin < 0 ? { color: '#b91c1c', fontWeight: 600 } : undefined}>{f.fin.toLocaleString('es-ES')}</td></tr>)}</tbody></table></div>
        : <p className="vacio">No quedan días hábiles este mes.</p>}
    </section>
  );
}

/** Ajustes → Reglas del plan (en la vieja, escritas en el programa): el color de cada proveedor en el calendario, la nave en la que
 *  descarga, cuántas cargas de cada aleación al día y qué días de la semana no se descarga. */
export function ReglasPlan({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.plan.editar');
  const provs = provsAlu(D);
  const [col_, setCol] = useState<Record<string, string>>({ ...D.colorProv });
  const [nave, setNave] = useState<Record<string, string>>({ ...D.naveProv });
  const [max, setMax] = useState<Record<string, string>>(Object.fromEntries(D.aleaciones.map((a) => [a.id, String(D.descargas.max?.[a.id] ?? 1)])));
  const [sin, setSin] = useState(new Set(D.descargas.sin ?? []));
  const DS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  async function guardar() {
    const nv = Object.fromEntries(Object.entries(nave).filter(([, v]) => v));
    const mx = Object.fromEntries(Object.entries(max).map(([k, v]) => [k, Math.max(0, parseInt(v, 10) || 0)]));
    for (const [clave, valor] of [['color_proveedor', col_], ['nave_proveedor', nv], ['descargas', { max: mx, sin: [...sin].sort() }]] as const) {
      const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: clave, p_valor: valor });
      if (error) return aviso('No se pudo guardar');
    }
    aviso('Reglas del plan guardadas'); recargar();
  }
  const provsT = provs.map((p) => p.id);
  return (
    <section className="tarjeta-seccion" aria-label="Reglas del plan">
      <h2 className="titulo-ir">Reglas del plan</h2>
      <p className="nota">El color de cada proveedor en el calendario de camiones, la nave en la que puede descargar y lo que usa el plan automático.</p>
      {provs.map((p) => <div key={p.id} className="fila-campos col-aleacion">
        <span className="campo"><span>Proveedor</span><b>{p.nombre}</b></span>
        <label className="campo"><span>Color</span><input type="color" disabled={!edita} value={col_[p.id] || colProv(D, p.id, provsT)} onChange={(e) => setCol({ ...col_, [p.id]: e.target.value })} /></label>
        <label className="campo"><span>Descarga en</span><select disabled={!edita} value={nave[p.id] || ''} onChange={(e) => setNave({ ...nave, [p.id]: e.target.value })}>
          <option value="">Cualquier nave</option>{D.naves.map((n) => <option key={n.id} value={n.id}>Solo {n.nombre}</option>)}</select></label>
      </div>)}
      <div className="fila-campos col-aleacion">{D.aleaciones.filter((a) => !a.baja).map((a) => <label key={a.id} className="campo"><span>Cargas de {a.nombre} al día</span>
        <input className="num" inputMode="numeric" disabled={!edita} value={max[a.id] ?? '1'} onChange={(e) => setMax({ ...max, [a.id]: e.target.value })} /></label>)}</div>
      <div className="campo"><span>Días que no se descarga</span><div className="botones-eleccion">{[1, 2, 3, 4, 5, 6, 0].map((d) =>
        <button key={d} type="button" disabled={!edita} className={'boton peq' + (sin.has(d) ? '' : ' sec')} aria-pressed={sin.has(d)} onClick={() => { const n = new Set(sin); if (n.has(d)) n.delete(d); else n.add(d); setSin(n); }}>{DS[d]}</button>)}</div></div>
      {edita && <button type="button" className="boton sec peq" onClick={guardar}>Guardar las reglas</button>}
    </section>
  );
}
