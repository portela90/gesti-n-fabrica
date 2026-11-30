// Coladas → Entrada, como la vieja (04-entradas-sin-albaran-se-meten-con.js: vEntrada, cardSinAlb, completarAlb, cardBascula,
// ponerBascula, granCard «E»): registrar un camión (una colada nueva y su entrada), con o sin albarán (con kilos estimados por los kg por
// fardo medios), con o sin peso de báscula, con foto del albarán; completar las que entraron sin albarán y poner el peso de báscula
// después; y la granalla de cobre que llega.
// Con el Plan: los camiones previstos (al registrar, el camión queda recibido). Lo que llega más adelante: el aviso de la nave en la que
// descarga cada proveedor (trozo 6) y leer el albarán de la foto con la IA gratis (como en el Almacén).
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { aFila, candado, col, dmy, fmt, granallaKg, hoy, key, mesDe, nombreAl, nombreNave, nomMes, numES, sumarDias, type DatosColadas, type Lote, type Mov, type PlanEnt } from './datos';
import { mediaCamion } from './dia';
import { naveProv, pendientesPlan, permiteNave } from './plan';
import { YaMetido } from './Plan';
import { nomLinea } from './informe';
import { eur, eurKg, precioDe, provsAlu } from './precio';
import { subirFoto, urlFoto } from './fotos';
import { AjustarGranalla } from './Stock';

const GRANALLA = '#D08A57';
/** Lo que se manda desde el recuento diario («Ha llegado un camión»): la entrada ya rellena y, al guardar, se vuelve allí. */
export const IR_ENTRADA = 'coladas.entrada.ir';
interface Borr { prov: string; alb: string; colada: string; nave: string; mat: string; donde: 'nave' | 'externo'; kg: string; kb: string; fardos: string; fecha: string;
  noPesa: boolean; sinAlb: boolean; obs: string; volver?: string; plan?: string }
const errTxt = (m: string) => (/MES_CERRADO/.test(m) ? m.replace(/^.*MES_CERRADO: /, '') : 'No se pudo guardar');
export function difBasTxt(kb: number, kg: number) {
  if (!(kb > 0) || !(kg > 0)) return { t: '', mal: false };
  const d = Math.round(kb - kg), pc = (d / kg) * 100;
  return { t: `Báscula − albarán: ${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt(Math.abs(d))} kg (${pc > 0 ? '+' : pc < 0 ? '−' : ''}${String(Math.abs(Math.round(pc * 10) / 10)).replace('.', ',')} %)`, mal: Math.abs(d) > Math.max(50, kg * 0.005) };
}
const entradaDe = (D: DatosColadas, r: Mov) => D.lotes.find((x) => x.id === r.d);

export function Entrada({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const apunta = puede('coladas.apunte.apuntar');
  const [d, setD] = useState<Borr>(() => {
    const base: Borr = { prov: '', alb: '', colada: '', nave: '', mat: '', donde: 'nave', kg: '', kb: '', fardos: '', fecha: hoy(), noPesa: false, sinAlb: false, obs: '' };
    try { const v = sessionStorage.getItem(IR_ENTRADA); sessionStorage.removeItem(IR_ENTRADA); if (v) return { ...base, ...JSON.parse(v) }; } catch { /* sin almacenamiento */ }
    return base;
  });
  const [foto, setFoto] = useState<File | null>(null);
  const [yendo, setYendo] = useState('');
  const [completar, setCompletar] = useState<{ r: Mov; l: Lote } | null>(null);
  const [bascula, setBascula] = useState<{ r: Mov; l: Lote } | null>(null);
  const pon = (x: Partial<Borr>) => setD({ ...d, ...x });
  const provs = provsAlu(D).length ? provsAlu(D) : D.proveedores.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  // el precio que se aplicará a esta entrada: el del proveedor en el mes del albarán
  const txtPrecio = () => {
    if (!D.precios.length) return '';
    if (!d.prov || !d.mat) return 'Elige proveedor y aleación para ver el precio.';
    const pr = precioDe(D, mesDe(d.fecha), d.prov, d.mat), k = numES(d.kg), al = D.aleaciones.find((a) => a.id === d.mat)?.nombre ?? '';
    if (!pr.v) return `Sin precio para ${provNom} ${al} en ${nomMes(mesDe(d.fecha))}. Mételo en la pestaña Precios.`;
    return `Precio ${provNom} ${al}: ${eurKg(pr.v)} €/kg${pr.m !== mesDe(d.fecha) ? ` (de ${nomMes(pr.m!)})` : ''}${k > 0 ? ` · importe ${eur((k / 1000) * pr.v)}` : ''}`;
  };
  const provNom = provs.find((p) => p.id === d.prov)?.nombre ?? null;
  // sin albarán: si no se saben los kilos se calculan con los kg por fardo medios de esa aleación (y proveedor)
  const kgFa = () => { if (!d.mat) return null; const mc = mediaCamion(D, d.mat, provNom); return mc && mc.fa > 0 && mc.kg > 0 ? mc.kg / mc.fa : null; };
  const kgEst = () => { const nf = numES(d.fardos), r = kgFa(); return d.sinAlb && !(numES(d.kg) > 0) && nf > 0 && r ? Math.round(nf * r) : null; };
  const nk = numES(d.kg), nf = numES(d.fardos);
  const valida = !!d.nave && !!d.mat && !!d.fecha && ((nk > 0) || (kgEst() ?? 0) > 0) && nf > 0 && !!d.colada.trim();
  const dk = difBasTxt(numES(d.kb), nk);
  async function registrar(e: React.FormEvent) {
    e.preventDefault(); if (!valida || !apunta) return;
    const c = candado(D, [d.fecha]); if (c) return aviso(c);
    // el proveedor que solo descarga en una nave (regla del plan)
    if (d.prov && d.nave && !permiteNave(D, d.prov, `${d.nave}|`)
      && !confirm(`Atención: ${provNom ?? 'este proveedor'} solo descarga en ${nombreNave(D, naveProv(D, d.prov))}.\n\n¿Seguro que esta colada ha entrado en ${nombreNave(D, d.nave)}?`)) return;
    const est = kgEst(), kg = est || nk;
    let ft: string | null = null;
    try {
      if (foto) { setYendo('Subiendo la foto…'); try { ft = await subirFoto(D.emp, foto); } catch { aviso('La foto no se pudo subir; guardo la entrada sin ella'); } }
      setYendo('Guardando…');
      const { data: colId, error } = await col().rpc('registrar_entrada', { p_empresa: D.emp, p: {
        nombre: d.colada.trim(), aleacion_id: d.mat, centro_id: d.nave, externo: d.donde === 'externo', proveedor_id: d.prov || null, albaran: d.alb.trim(), fecha: d.fecha,
        kg, fardos: nf, kg_bascula: numES(d.kb) > 0 ? numES(d.kb) : null, no_pesa: d.noPesa, sin_albaran: d.sinAlb, kg_estimado: !!est, obs: d.obs.trim(), foto: ft } });
      if (error) { aviso(errTxt(error.message)); setYendo(''); return; }
      let msg = `Entrada registrada${d.sinAlb ? ' sin albarán' : ''}${ft ? ' con foto' : ''}: ${fmt(kg)} kg${est ? ' estimados' : ''}`;
      // el camión del plan queda recibido: el elegido o, si no, el previsto de esa nave y aleación más cercano (±4 días)
      const k = key(d.nave, d.mat), dist = (f: string) => Math.abs((new Date(f).getTime() - new Date(d.fecha).getTime()) / 864e5);
      const cam = d.plan ? D.planEnt.find((x) => x.id === d.plan) : pendientesPlan(D).filter((x) => (x.k === k || !x.k) && dist(x.f) <= 4).sort((a, b) => (a.k === k ? 0 : 1) - (b.k === k ? 0 : 1) || dist(a.f) - dist(b.f))[0];
      if (cam && colId) {
        const { error: e2 } = await col().rpc('marcar_plan', { p_empresa: D.emp, p_entrada: cam.id, p_rec: { colada: colId, fecha: d.fecha, centro: d.nave, aleacion: d.mat } });
        msg = e2 ? 'Entrada registrada, pero no se pudo marcar el camión del plan' : d.plan ? 'Entrada registrada y camión del plan marcado como recibido' : `${msg} · camión previsto del ${dmy(cam.f)} marcado como recibido`;
      }
      aviso(msg);
      if (d.volver === 'rdiario') { volverRD(); recargar(); return; }
      setD({ ...d, alb: '', colada: '', kg: '', kb: '', fardos: '', obs: '', noPesa: false, sinAlb: false, plan: undefined }); setFoto(null); recargar();
    } catch { aviso('No se pudo guardar'); }
    setYendo('');
  }
  const nomK = (k: string) => { const [n, m] = k.split('|'); return nomLinea(D, { nave: n, mat: m }); };
  const planSel = d.plan ? D.planEnt.find((x) => x.id === d.plan && !x.rec) : undefined;
  const previstos = pendientesPlan(D).filter((x) => x.f <= sumarDias(hoy(), 2));
  const [ya, setYa] = useState<PlanEnt | null>(null);
  const elegirPlan = (x: PlanEnt) => { const [n, mt] = (x.k || '|').split('|'); const ps = [...new Set(D.planCam.filter((c) => c.mes === x.f.slice(0, 7) && (!mt || c.m === mt)).map((c) => c.p))];
    setD({ ...d, fecha: hoy(), nave: n || d.nave, mat: mt || d.mat, donde: 'nave', fardos: String(x.fa), prov: x.p || (ps.length === 1 ? ps[0] : d.prov), plan: x.id }); };
  const volverRD = () => { try { sessionStorage.setItem('coladas.consumo.ir', 'rdiario'); } catch { /* sin almacenamiento */ } location.hash = '#/m/coladas/consumo'; };
  const sinAlb = D.movs.filter((r) => r.t === 'E' && r.sa && !r.h && entradaDe(D, r)).sort((a, b) => a.f.localeCompare(b.f));
  const pendB = D.movs.filter((r) => r.t === 'E' && r.extra?.pb && !r.h && !((r.kb ?? 0) > 0) && entradaDe(D, r)).sort((a, b) => a.f.localeCompare(b.f));
  const seg = (lab: string, ops: [string, string][], v: string, f: (x: string) => void) => <div className="campo"><span>{lab}</span>
    <div className="botones-eleccion" role="group" aria-label={lab}>{ops.map(([k, t]) => <button key={k} type="button" className={'boton peq' + (v === k ? '' : ' sec')} aria-pressed={v === k} onClick={() => f(k)}>{t}</button>)}</div></div>;
  const est = kgEst(), kf = kgFa();
  return (
    <>
      {d.volver === 'rdiario' && <p className="aviso-linea col-volver">Vienes del recuento diario: al registrar la entrada vuelves allí con la colada nueva para contarla.
        <button type="button" className="boton sec peq" onClick={volverRD}>Volver al recuento</button></p>}
      {planSel ? <p className="aviso-linea col-volver"><span>Camión previsto del {dmy(planSel.f)}{planSel.k ? ` para ${nomK(planSel.k)}` : ''} ({fmt(planSel.fa)} f). {d.nave && d.mat && planSel.k && key(d.nave, d.mat) !== planSel.k ? `Lo estás metiendo en ${nomK(key(d.nave, d.mat))}: quedará como desviado. ` : 'Si hay que meterlo en otra nave, cámbiala abajo. '}Al registrar quedará marcado como recibido en el Plan.</span>
        <span className="botones-eleccion"><button type="button" className="boton sec peq" onClick={() => setYa(planSel)}>Ya está metido</button><button type="button" className="boton sec peq" onClick={() => pon({ plan: undefined })}>No es ese</button></span></p>
        : previstos.length > 0 && <section className="tarjeta-seccion" aria-label="Camiones previstos">
          <div className="col-hd"><h3>Camiones previstos</h3><span className="nota" style={{ margin: 0 }}>toca el que ha llegado</span></div>
          <div className="botones-eleccion">{previstos.map((x) => <button key={x.id} type="button" className={'boton sec peq' + (x.f < hoy() ? ' col-warn' : '')} onClick={() => elegirPlan(x)}>
            {dmy(x.f)} · {x.k ? nomK(x.k) : 'por decidir'} · {fmt(x.fa)} f{x.f < hoy() ? ' · retrasado' : ''}</button>)}</div></section>}
      {ya && <YaMetido D={D} x={ya} alCerrar={() => { setYa(null); pon({ plan: undefined }); }} recargar={recargar} />}
      {sinAlb.length > 0 && <section className="tarjeta-seccion" aria-label="Sin albarán">
        <div className="col-hd"><h3>Sin albarán ({sinAlb.length})</h3><span className="nota" style={{ margin: 0 }}>complétalas cuando llegue</span></div>
        {sinAlb.map((r) => { const l = entradaDe(D, r)!; return <div key={r.i} className="col-fila">
          <div><b>{l.nombre || 'Coladas por saber'}</b><div className="nota" style={{ margin: 0 }}>{dmy(r.f)} · {nombreNave(D, l.nave)} · {nombreAl(D, l.material)} · {fmt(r.fa)} f · {fmt(r.kg)} kg{r.extra?.ke ? ' (estimados)' : ''}{l.proveedor ? ` · ${l.proveedor}` : ''}</div></div>
          {apunta && <button type="button" className="boton peq" onClick={() => setCompletar({ r, l })}>Completar</button>}</div>; })}
      </section>}
      {pendB.length > 0 && <section className="tarjeta-seccion" aria-label="Pendientes de pesar">
        <div className="col-hd"><h3>Pendientes de pesar ({pendB.length})</h3><span className="nota" style={{ margin: 0 }}>pon el peso de la báscula cuando lo tengas</span></div>
        {pendB.map((r) => { const l = entradaDe(D, r)!; return <div key={r.i} className="col-fila">
          <div><b>{l.nombre || '?'}</b><div className="nota" style={{ margin: 0 }}>{dmy(r.f)} · {nombreNave(D, l.nave)} · {nombreAl(D, l.material)}{l.proveedor ? ` · ${l.proveedor}` : ''} · albarán {fmt(r.kg)} kg</div></div>
          {apunta && <button type="button" className="boton peq" onClick={() => setBascula({ r, l })}>Poner peso</button>}</div>; })}
      </section>}
      <section className="tarjeta-seccion" aria-label="Registrar entrada">
        <h3>Registrar entrada</h3>
        <form onSubmit={registrar} className="col-ent">
          <label className="col-chk"><input type="checkbox" checked={d.sinAlb} onChange={(e) => pon({ sinAlb: e.target.checked })} />
            <span><b>No tengo el albarán todavía</b><small>Mete lo que sepas (fardos y las coladas que veas). Queda pendiente y lo completas cuando llegue el albarán.</small></span></label>
          <div className="fila-campos">
            <label className="campo"><span>Proveedor</span><select value={d.prov} onChange={(e) => pon({ prov: e.target.value })}><option value="">— proveedor —</option>{provs.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
            <label className="campo"><span>Nº albarán{d.sinAlb ? ' (si lo sabes)' : ''}</span><input value={d.alb} onChange={(e) => pon({ alb: e.target.value })} /></label>
          </div>
          <label className="campo"><span>{d.sinAlb ? 'Coladas que sepas' : 'Nº de colada'}</span><input value={d.colada} autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false}
            placeholder={d.sinAlb ? 'C25070, C25071… (las que veas)' : 'C25058-C25066'} onChange={(e) => pon({ colada: e.target.value })} /></label>
          {seg('Nave a la que pertenece', D.naves.map((n) => [n.id, n.nombre]), d.nave, (nave) => pon({ nave }))}
          {seg('Aleación', D.aleaciones.filter((a) => !a.baja).map((a) => [a.id, a.nombre]), d.mat, (mat) => pon({ mat }))}
          {seg('Dónde se descarga', [['nave', 'En la nave'], ['externo', 'Almacén externo']], d.donde, (donde) => pon({ donde: donde as Borr['donde'] }))}
          <div className="fila-campos">
            <label className="campo"><span>{d.sinAlb ? 'Kilos (si los sabes)' : 'Kilos'}</span><input className="num" inputMode="decimal" value={d.kg} onChange={(e) => pon({ kg: e.target.value })} /></label>
            <label className="campo"><span>Kilos de báscula (fábrica)</span><input className="num" inputMode="decimal" value={d.kb} disabled={d.noPesa} placeholder={d.noPesa ? 'no se pesa' : 'si aún no lo tienes, luego'} onChange={(e) => pon({ kb: e.target.value })} /></label>
            <label className="campo"><span>Fardos</span><input className="num" inputMode="numeric" value={d.fardos} onChange={(e) => pon({ fardos: e.target.value })} /></label>
            <label className="campo"><span>{d.sinAlb ? 'Día que llegó' : 'Fecha albarán'}</span><input type="date" value={d.fecha} onChange={(e) => pon({ fecha: e.target.value || hoy() })} /></label>
          </div>
          <p className={'nota' + (dk.mal ? ' col-neg' : '')}>{d.noPesa ? '' : dk.t || (d.kb.trim() ? '' : 'Sin peso de báscula: quedará pendiente de pesar.')}</p>
          <label className="col-chk"><input type="checkbox" checked={d.noPesa} onChange={(e) => pon({ noPesa: e.target.checked, kb: e.target.checked ? '' : d.kb })} />
            <span><b>No se va a pesar</b><small>Si lo dejas sin marcar y sin peso, la entrada queda en «Pendientes de pesar» para ponerlo cuando tengas el pesaje de la fábrica.</small></span></label>
          <label className="campo"><span>Observaciones</span><input value={d.obs} placeholder="desglose de coladas, matrícula, pedido…" onChange={(e) => pon({ obs: e.target.value })} /></label>
          <label className="campo"><span>Foto del albarán</span><input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
          <p className="nota">{foto ? `Elegida: ${foto.name} (${Math.round(foto.size / 1024)} KB). Se sube al guardar.` : 'Opcional. En el móvil puedes hacerla con la cámara en el momento.'}</p>
          {nk > 0 && nf > 0 && <p className="col-calc"><b className="num">{(Math.round((nk / nf) * 100) / 100).toLocaleString('es-ES')}</b> kg por fardo</p>}
          {txtPrecio() && <p className="nota">{txtPrecio()}</p>}
          {d.sinAlb && <p className="nota">{est ? `Sin kilos: se apuntan ${fmt(est)} kg estimados (${(Math.round((kf ?? 0) * 10) / 10).toLocaleString('es-ES')} kg/fardo de media). Los cambias por los reales al completar con el albarán.` : 'Si no sabes los kilos déjalos en blanco: se calculan con los fardos.'}</p>}
          {apunta && <button type="submit" className="boton" disabled={!valida || !!yendo}>{yendo || 'Registrar entrada'}</button>}
        </form>
      </section>
      <details className="plegable"><summary>¿Varias coladas en un albarán? ¿Qué es BP?</summary>
        <p className="nota">Si el albarán trae varias coladas se crea un solo lote con todas (C25058-C25066) y el desglose va en observaciones. BP o BASQUEPACK significa almacén externo. La fecha es la que escribes a boli.</p></details>
      <GranallaEntra D={D} recargar={recargar} />
      {completar && <Completar D={D} {...completar} alCerrar={() => setCompletar(null)} recargar={recargar} />}
      {bascula && <PonerBascula D={D} {...bascula} alCerrar={() => setBascula(null)} recargar={recargar} />}
    </>
  );
}

function Completar({ D, r, l, alCerrar, recargar }: { D: DatosColadas; r: Mov; l: Lote; alCerrar: () => void; recargar: () => void }) {
  const [v, setV] = useState({ a: r.a || l.albaran || '', col: l.nombre || '', kg: r.extra?.ke ? '' : String(r.kg ?? '').replace('.', ','), fa: String(r.fa ?? ''), obs: l.obs || '' });
  const [foto, setFoto] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [yendo, setYendo] = useState(false);
  async function guardar() {
    const kg = numES(v.kg), fa = numES(v.fa), mal: string[] = [];
    if (!v.a.trim()) mal.push('Pon el nº de albarán.'); if (!v.col.trim()) mal.push('Pon las coladas.');
    if (!(kg > 0)) mal.push('Pon los kilos del albarán.'); if (!(fa > 0)) mal.push('Los fardos tienen que ser mayor que 0.');
    if (mal.length) return setErr(mal.join(' '));
    setYendo(true);
    let ft: string | null = null;
    if (foto) { try { ft = await subirFoto(D.emp, foto); } catch { aviso('La foto no se pudo subir'); } }
    const { error } = await col().rpc('completar_entrada', { p_empresa: D.emp, p_apunte: r.i, p: { albaran: v.a.trim(), nombre: v.col.trim(), kg, fardos: fa, obs: v.obs.trim(), foto: ft } });
    if (error) { setYendo(false); return setErr(/MES_CERRADO/.test(error.message) ? errTxt(error.message) : 'No se pudo guardar. Inténtalo otra vez.'); }
    aviso(`Entrada completada con el albarán ${v.a.trim()}`); alCerrar(); recargar();
  }
  const inp = (lab: string, k: keyof typeof v, o: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    <label className="campo"><span>{lab}</span><input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} {...o} /></label>;
  return (
    <Ventana titulo="Completar con el albarán" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" disabled={yendo} onClick={guardar}>Guardar</button></>}>
      <p className="nota">Llegó el {dmy(r.f)} · {nombreNave(D, l.nave)} · {nombreAl(D, l.material)}{r.extra?.ke ? ` · se apuntaron ${fmt(r.kg)} kg estimados` : ''}</p>
      {inp('Nº albarán', 'a')}
      {inp('Coladas (todas)', 'col', { placeholder: 'C25058-C25066', autoCapitalize: 'characters', autoComplete: 'off', spellCheck: false })}
      <div className="fila-campos">{inp('Kilos del albarán', 'kg', { className: 'num', inputMode: 'decimal' })}{inp('Fardos', 'fa', { className: 'num', inputMode: 'numeric' })}</div>
      {inp('Observaciones', 'obs', { placeholder: 'desglose de coladas…' })}
      <label className="campo"><span>Foto del albarán (opcional)</span><input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
      <p className="nota">Los consumos que ya se hayan apuntado de esta entrada se quedan como están; los kilos por fardo se recalculan con los reales.</p>
      {err && <p className="aviso-linea mal">{err}</p>}
    </Ventana>
  );
}

function PonerBascula({ D, r, l, alCerrar, recargar }: { D: DatosColadas; r: Mov; l: Lote; alCerrar: () => void; recargar: () => void }) {
  const [v, setV] = useState('');
  const [yendo, setYendo] = useState(false);
  const x = difBasTxt(numES(v), r.kg ?? 0);
  async function guarda(kg: number | null) {
    if (kg !== null && !(kg > 0)) return aviso('Pon los kilos de la báscula');
    setYendo(true);
    const { error } = await col().rpc('poner_bascula', { p_empresa: D.emp, p_apunte: r.i, p_kg: kg });
    if (error) { setYendo(false); return aviso('No se pudo guardar'); }
    aviso('Guardado'); alCerrar(); recargar();
  }
  return (
    <Ventana titulo="Peso de báscula" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton sec" disabled={yendo} onClick={() => guarda(null)}>No se va a pesar</button>
      <button type="button" className="boton" disabled={yendo} onClick={() => guarda(numES(v))}>Guardar</button></>}>
      <p className="nota">{l.nombre || '?'} · {dmy(r.f)} · {l.proveedor || ''} · albarán {r.a || l.albaran || '—'} · {fmt(r.kg)} kg</p>
      <label className="campo"><span>Kilos que da la báscula de la fábrica</span><input className="num" inputMode="decimal" placeholder="kilos de la báscula" value={v} onChange={(e) => setV(e.target.value)} autoFocus /></label>
      <p className={'nota' + (x.mal ? ' col-neg' : '')}>{x.t}</p>
    </Ventana>
  );
}

/** La granalla de cobre que llega (siempre en positivo) y su ajuste por recuento. */
function GranallaEntra({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const [g, setG] = useState({ kg: '', fecha: hoy(), nota: '' });
  const v = numES(g.kg), gk = granallaKg(D);
  async function registrar(e: React.FormEvent) {
    e.preventDefault(); if (!(v > 0)) return;
    const c = candado(D, [g.fecha]); if (c) return aviso(c);
    const { error } = await col().from('apuntes').insert(aFila({ i: '', t: 'G', f: g.fecha || hoy(), kg: v, n: g.nota, ts: Date.now(), extra: {} }, D.emp));
    if (error) return aviso(errTxt(error.message));
    aviso(`Granalla de cobre recibida: ${fmt(v)} kg`); setG({ kg: '', fecha: hoy(), nota: '' }); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Granalla de cobre">
      <div className="col-hd"><span className="col-dot" style={{ background: GRANALLA }} /><h3>Granalla de cobre</h3><span className="nota num" style={{ margin: 0 }}>quedan {fmt(gk)} kg</span></div>
      {puede('coladas.apunte.apuntar') && <form onSubmit={registrar}>
        <div className="fila-campos">
          <label className="campo"><span>Kilos recibidos</span><input className="num" inputMode="decimal" value={g.kg} onChange={(e) => setG({ ...g, kg: e.target.value })} /></label>
          <label className="campo"><span>Fecha</span><input type="date" value={g.fecha} onChange={(e) => setG({ ...g, fecha: e.target.value })} /></label>
          <label className="campo"><span>Albarán o nota</span><input value={g.nota} onChange={(e) => setG({ ...g, nota: e.target.value })} /></label>
        </div>
        <button type="submit" className="boton sec" disabled={!(v > 0)}>Registrar entrada de granalla de cobre</button>
      </form>}
      <AjustarGranalla D={D} gk={gk} recargar={recargar} />
    </section>
  );
}

/** La foto de un albarán: una miniatura que se abre en grande. */
export function FotoAlbaran({ ft, nombre }: { ft: string; nombre: string }) {
  const [u, setU] = useState<string | null>(null);
  const [grande, setGrande] = useState(false);
  useEffect(() => { let vivo = true; void urlFoto(ft).then((x) => { if (vivo) setU(x); }); return () => { vivo = false; }; }, [ft]);
  if (!u) return null;
  return (
    <>
      <button type="button" className="col-thumb" onClick={() => setGrande(true)} aria-label={`Ver el albarán de ${nombre}`}><img src={u} alt="Albarán" /></button>
      {grande && <Ventana titulo={`Albarán · ${nombre}`} alCerrar={() => setGrande(false)}><img src={u} alt={`Albarán de ${nombre}`} style={{ width: '100%' }} /></Ventana>}
    </>
  );
}
