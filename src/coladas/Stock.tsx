// Coladas → Stock, como la vieja (02b-stock-panel.js, 02-…vStock/coladasStock/filtroStock, 02d-stock-de-un-dia.js, 06 vMin):
// al entrar, un mosaico por cosa (cada nave y aleación, granalla, stock de un día, mínimos) con su dato clave y su color; al tocar uno,
// su ventana (en el ordenador los mosaicos quedan en una columna a la izquierda). También máquinas, falta por apuntar, parte del día
// (Parte.tsx) y previsión.
import { AvisoCierre } from './Informes';
import { irA } from './avisos';
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import {
  bloques, candado, col, colorAl, dmy, dmyA, dondeEn, estado, fmt, granallaKg, hoy, key, kgAp, kgVis, lineas, minimoDe, nombreAl, nombreLinea, nombreNave,
  nomLote, numES, saldos, sumarDias, aFila, type Bloque, type DatosColadas, type Est, type Lote,
} from './datos';
import { FichaColada } from './Ficha';
import { Maquinas, Prevision } from './Maquinas';
import { FaltaPorApuntar } from './Consumo';
import { ParteDia } from './Parte';
import { cuentaMaq, estadoMaq, huecos, turnoAhora } from './dia';

type Vista = '' | 'stock' | 'parte' | 'dia' | 'min' | 'maq' | 'huecos' | 'prev';
interface Filtro { nave: string; mat: string; ubi: '' | 'nave' | 'externo' }
const leerF = (): Filtro => { try { const x = JSON.parse(localStorage.getItem('coladas.fstk') || '{}'); return { nave: x.nave || '', mat: x.mat || '', ubi: x.ubi || '' }; } catch { return { nave: '', mat: '', ubi: '' }; } };
const PILL: Record<Est, string> = { bad: 'chapa sin-cuadrar', warn: 'chapa pendiente', ok: 'chapa firmado', na: 'chapa sin' };
const GRANALLA = '#D08A57';

export function Stock({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const [vista, setVista] = useState<Vista>('');
  const [fStk, setFStk] = useState<Filtro>(leerF);
  const [ficha, setFicha] = useState<string | null>(null);
  const [dia, setDia] = useState('');
  const pon = (f: Filtro) => { setFStk(f); try { localStorage.setItem('coladas.fstk', JSON.stringify(f)); } catch { /* sin almacenamiento */ } };
  const pasaF = (n: string, m: string) => (!fStk.nave || fStk.nave === n) && (!fStk.mat || fStk.mat === m);
  const { B, dias } = bloques(D);
  const ultimo = (() => { const h = hoy(), f = D.movs.filter((r) => r.t === 'C' && !r.h && r.f).map((r) => r.f).sort(); const a = f.filter((x) => x < h); return a.length ? a[a.length - 1] : f.length ? f[f.length - 1] : null; })();
  const P = ultimo ? bloques(D, ultimo, ultimo).B : B;
  const gk = granallaKg(D), gm = D.granalla.min || 0, gst: Est = gk < gm ? 'bad' : gk < gm * 1.35 ? 'warn' : 'ok';
  const L = lineas(D);
  const alerta = Object.values(B).filter((b) => b.dias != null && b.dias <= 5 && pasaF(b.nave, b.mat));

  const tiles: { v: Vista; id: string; st: Est; dot?: string; t: string; big: string; u: string; sub: string; pill?: string; fn: () => void }[] = [];
  L.forEach(([n, m]) => {
    const b = B[key(n, m)]; if (!b || (!b.fa && !b.faE && !b.faN && b.dias == null)) return;
    const [st, tx] = estado(b, minimoDe(D, n, m));
    tiles.push({ v: 'stock', id: `l-${key(n, m)}`, st, dot: colorAl(D, m), t: nombreLinea(D, n, m), big: b.dias == null ? '—' : String(b.dias), u: b.dias === 1 ? 'día' : 'días',
      sub: `${fmt(b.faN)} f en nave · ${fmt(b.faE)} f externo`, pill: tx, fn: () => { pon({ nave: n, mat: m, ubi: '' }); setVista('stock'); } });
  });
  tiles.push({ v: 'stock', id: 'gran', st: gm > 0 ? gst : 'na', dot: GRANALLA, t: 'Granalla de cobre', big: fmt(gk), u: 'kg', sub: gm > 0 ? `mínimo ${fmt(gm)} kg` : 'sin mínimo',
    pill: gm > 0 ? (gk < gm ? 'Bajo mínimo' : 'OK') : '', fn: () => { pon({ nave: '', mat: '', ubi: '' }); setVista('stock'); } });
  { const st = estadoMaq(D, hoy(), turnoAhora(D)); let on = 0, cu = 0; D.naves.forEach((n) => { const c = cuentaMaq(D, st, n.id); on += c.on; cu += c.c; });
    tiles.push({ v: 'maq', id: 'maq', st: 'na', t: 'Máquinas', big: String(on), u: 'en marcha', sub: `${cu} con granalla de cobre`, fn: () => setVista('maq') }); }
  { const H = huecos(D), n = H.reduce((s, d) => s + d.falta.length, 0);
    tiles.push({ v: 'huecos', id: 'huecos', st: n ? 'bad' : 'ok', t: 'Falta por apuntar', big: String(n), u: n === 1 ? 'relevo' : 'relevos', sub: n ? 'sin consumo apuntado' : 'todo apuntado', pill: n ? 'Revisar' : 'OK', fn: () => setVista('huecos') }); }
  { const f = lineas(D).reduce((a, [n, m]) => a + (P[key(n, m)]?.cUdFa || 0), 0);
    tiles.push({ v: 'parte', id: 'parte', st: 'na', t: 'Parte del día', big: ultimo ? dmy(ultimo) : '—', u: '', sub: f ? `${fmt(f)} fardos consumidos` : 'para copiar y enviar', fn: () => setVista('parte') }); }
  tiles.push({ v: 'dia', id: 'dia', st: 'na', t: 'Stock de un día', big: '', u: '', sub: 'qué coladas y cuántos fardos había cualquier día', fn: () => { setDia(''); setVista('dia'); } });
  const bajo = L.filter(([n, m]) => { const b = B[key(n, m)]; return b && estado(b, minimoDe(D, n, m))[0] === 'bad'; }).length;
  tiles.push({ v: 'prev', id: 'prev', st: 'na', t: 'Previsión de gasto', big: '', u: '', sub: 'consumo y camiones del mes', fn: () => setVista('prev') });
  tiles.push({ v: 'min', id: 'min', st: bajo ? 'bad' : 'na', t: 'Mínimos', big: bajo ? String(bajo) : '', u: bajo ? 'por debajo' : '', sub: bajo ? 'líneas bajo el mínimo' : 'fardos mínimos en nave', fn: () => setVista('min') });
  const tile = (x: (typeof tiles)[number], mini: boolean) => (
    <button key={x.id} type="button" className={`col-tile s-${x.st}${mini ? ' mini' : ''}${mini && vista === x.v ? ' on' : ''}`} onClick={x.fn} aria-label={x.t}>
      <span className="col-tile-hd">{x.dot && <span className="col-dot" style={{ background: x.dot }} />}<span className="col-tile-t">{x.t}</span>{x.pill && !mini && <span className={PILL[x.st]}>{x.pill}</span>}</span>
      {x.big !== '' && <span className="col-tile-big"><b>{x.big}</b>{x.u && <span> {x.u}</span>}</span>}
      <span className="col-tile-sub">{x.sub}</span>
    </button>);
  const bannerAlerta = alerta.length > 0 && <p className="aviso-linea">Queda material para {alerta.map((b) => `${nombreLinea(D, b.nave, b.mat)}: ${b.dias} día${b.dias === 1 ? '' : 's'}`).join(' · ')}. Conviene traer del almacén externo o pedir.</p>;
  const TIT: Record<Exclude<Vista, ''>, string> = { stock: 'Stock', parte: 'Parte del día', dia: 'Stock de un día', min: 'Mínimos', maq: 'Máquinas', huecos: 'Falta por apuntar', prev: 'Previsión de gasto' };
  const abrirFicha = (id: string) => setFicha(id);
  return (
    <>
      {/* el aviso del cierre del mes, también aquí (la primera pantalla), como la vieja */}
      {!vista && <AvisoCierre D={D} recargar={recargar} revisar={() => irA('informes', 'cierre')} />}
      {!vista ? <>{bannerAlerta}<div className="col-grid">{tiles.map((x) => tile(x, false))}</div></> : (
        <div className="col-pan">
          <aside className="col-side" aria-label="Ventanas"><button type="button" className="boton sec peq" onClick={() => setVista('')}>← Panel</button>{tiles.map((x) => tile(x, true))}</aside>
          <div className="col-det">
            <div className="col-det-hd"><button type="button" className="boton sec peq col-volver-m" onClick={() => setVista('')}>← Panel</button><h2 className="titulo-ir">{TIT[vista]}</h2></div>
            {vista === 'stock' && <>
              <FiltroLineas D={D} f={fStk} pon={pon} B={B} />
              <div className="col-cards">
                {L.filter(([n, m]) => pasaF(n, m)).map(([n, m]) => <CardLinea key={key(n, m)} D={D} b={B[key(n, m)]} ultimoKg={P[key(n, m)]?.cUd ?? 0} />)}
                {!fStk.mat && <div className={`col-card s-${gm > 0 ? gst : 'na'}`}>
                  <div className="col-card-top"><span className="col-dot" style={{ background: GRANALLA }} /><b>Granalla de cobre</b><span className={PILL[gm > 0 ? gst : 'na']}>{gm > 0 ? (gk < gm ? 'Bajo mínimo' : 'OK') : 'Sin mínimo'}</span></div>
                  <div className="col-dias"><b>{fmt(gk)}</b><i>kg en total</i></div>
                  <dl className="col-split"><div><dt>Mínimo</dt><dd>{fmt(gm)} kg</dd></div><div><dt>Margen</dt><dd>{fmt(gk - gm)} kg</dd></div></dl>
                  <AjustarGranalla D={D} gk={gk} recargar={recargar} />
                </div>}
              </div>
              {bannerAlerta}
              <ColadasStock D={D} f={fStk} abrir={abrirFicha} />
              <p className="nota">El gasto medio sale de {dias} días distintos con consumo registrado. Los días de material cuentan sólo los fardos que están en la nave: lo del almacén externo no se puede fundir hasta traerlo.</p>
            </>}
            {vista === 'parte' && <><FiltroLineas D={D} f={fStk} pon={pon} /><ParteDia D={D} pasaF={pasaF} ubi={fStk.ubi} recargar={recargar} /></>}
            {vista === 'dia' && <StockDia D={D} f={dia || hoy()} irDia={setDia} filtro={fStk} pon={pon} abrir={abrirFicha} />}
            {vista === 'min' && <Minimos D={D} pasaF={pasaF} recargar={recargar} />}
            {vista === 'maq' && <Maquinas D={D} recargar={recargar} naveF={fStk.nave} />}
            {vista === 'huecos' && <FaltaPorApuntar D={D} H={huecos(D)} recargar={recargar} apuntar={(x) => { try { sessionStorage.setItem('coladas.relevo.ir', JSON.stringify({ f: x.f, u: x.t })); } catch { /* sin almacenamiento */ } location.hash = '#/m/coladas/consumo'; }} />}
            {vista === 'prev' && <><FiltroLineas D={D} f={fStk} pon={pon} /><Prevision D={D} naveF={fStk.nave} matF={fStk.mat} /></>}
          </div>
        </div>)}
      {ficha && <FichaColada D={D} id={ficha} alCerrar={() => setFicha(null)} recargar={recargar} abrir={setFicha} />}
    </>
  );
}

function CardLinea({ D, b, ultimoKg }: { D: DatosColadas; b: Bloque; ultimoKg: number }) {
  const mn = minimoDe(D, b.nave, b.mat), [st, tx] = estado(b, mn);
  return (
    <div className={`col-card s-${st}`}>
      <div className="col-card-top"><span className="col-dot" style={{ background: colorAl(D, b.mat) }} /><b>{nombreNave(D, b.nave)}</b><span className="nota" style={{ margin: 0 }}>{nombreAl(D, b.mat)}</span><span className={PILL[st]}>{tx}</span></div>
      <div className="col-dias"><b>{b.dias == null ? '—' : String(b.dias)}</b><i>{b.dias == null ? 'sin consumo registrado' : b.dias === 1 ? 'día de material en la nave' : 'días de material en la nave'}</i></div>
      <dl className="col-split">
        <div><dt>En la nave</dt><dd>{fmt(b.faN)} <small>fardos · {fmt(b.kgN)} kg</small></dd></div>
        <div><dt>En el externo</dt><dd>{fmt(b.faE)} <small>fardos · {fmt(b.kgE)} kg</small></dd></div>
      </dl>
      <div className="col-foot"><span>Mínimo <b>{mn} f</b></span><span>Gasto <b>{b.medio.toLocaleString('es-ES')} f/día</b></span><span>Último día <b>{fmt(ultimoKg)} kg</b></span></div>
    </div>
  );
}

function FiltroLineas({ D, f, pon, B }: { D: DatosColadas; f: Filtro; pon: (f: Filtro) => void; B?: Record<string, Bloque> }) {
  const [abierto, setAbierto] = useState(false);
  const seg = (k: keyof Filtro, lab: string, ops: [string, string][]) => (
    <div className="col-fg"><span className="nota" style={{ margin: 0 }}>{lab}</span>
      <div className="botones-eleccion" role="group" aria-label={lab}>{ops.map(([v, t]) => <button key={v} type="button" className={'boton peq' + ((f[k] || '') === v ? '' : ' sec')} aria-pressed={(f[k] || '') === v}
        onClick={() => pon({ ...f, [k]: v })}>{t}</button>)}</div></div>);
  const resumen = [f.nave ? nombreNave(D, f.nave) : 'Todas las naves', f.mat ? nombreAl(D, f.mat) : 'todas las aleaciones', f.ubi === 'nave' ? 'en nave' : f.ubi === 'externo' ? 'en externo' : 'nave y externo'].join(' · ');
  let extra = '';
  if (B && (f.nave || f.mat || f.ubi)) {
    const ls = lineas(D).filter(([n, m]) => (!f.nave || f.nave === n) && (!f.mat || f.mat === m)).map(([n, m]) => B[key(n, m)]);
    const t = ls.reduce((a, b) => ({ faN: a.faN + b.faN, kgN: a.kgN + b.kgN, faE: a.faE + b.faE, kgE: a.kgE + b.kgE }), { faN: 0, kgN: 0, faE: 0, kgE: 0 });
    const mezcla = !f.mat && new Set(ls.filter((b) => b.fa > 0).map((b) => b.mat)).size > 1;
    if (!mezcla) extra = f.ubi === 'nave' ? `en nave ${fmt(t.faN)} f (${fmt(t.kgN)} kg)` : f.ubi === 'externo' ? `en externo ${fmt(t.faE)} f (${fmt(t.kgE)} kg)`
      : `en nave ${fmt(t.faN)} f (${fmt(t.kgN)} kg) · externo ${fmt(t.faE)} f (${fmt(t.kgE)} kg) · total ${fmt(t.faN + t.faE)} f (${fmt(t.kgN + t.kgE)} kg)`;
  }
  return (
    <details className="plegable col-filtro" open={abierto} onToggle={(e) => setAbierto((e.target as HTMLDetailsElement).open)}>
      <summary><b>{resumen}</b>{extra && <small> · {extra}</small>} <span className="nota" style={{ margin: 0 }}>{abierto ? 'Cerrar' : 'Cambiar'}</span></summary>
      <div className="dentro-plegable">
        {seg('nave', 'Nave', [['', 'Todas'], ...D.naves.map((n) => [n.id, n.nombre] as [string, string])])}
        {seg('mat', 'Aleación', [['', 'Todas'], ...D.aleaciones.filter((a) => !a.baja).map((a) => [a.id, a.nombre] as [string, string])])}
        {seg('ubi', 'Dónde', [['', 'Todo'], ['nave', 'En nave'], ['externo', 'Externo']])}
      </div>
    </details>
  );
}

/** Coladas con existencias, filtradas; la más antigua primero (FIFO). */
function ColadasStock({ D, f, abrir }: { D: DatosColadas; f: Filtro; abrir: (id: string) => void }) {
  const S = saldos(D);
  const filas = D.lotes.map((l) => ({ l, b: S[l.id] })).filter((x) => x.b && x.b.fa > 0 && (!f.nave || f.nave === x.l.nave) && (!f.mat || f.mat === x.l.material) && (!f.ubi || x.l.donde === f.ubi));
  const grupos = lineas(D).map(([n, m]) => ({ n, m, its: filas.filter((x) => x.l.nave === n && x.l.material === m)
    .sort((a, c) => (a.l.donde === c.l.donde ? 0 : a.l.donde === 'nave' ? -1 : 1) || (a.l.entrada || '').localeCompare(c.l.entrada || '')) })).filter((g) => g.its.length);
  if (!grupos.length) return <section className="tarjeta-seccion"><h3 className="titulo-ir">Coladas</h3><p className="nota">No hay coladas con existencias con este filtro.</p></section>;
  const tot: Record<string, { f: number; k: number }> = {};
  filas.forEach(({ l, b }) => { const t = (tot[l.material] = tot[l.material] || { f: 0, k: 0 }); t.f += b.fa; t.k += kgVis(b); });
  return (
    <section className="tarjeta-seccion">
      <h3 className="titulo-ir">Coladas <small className="nota">{filas.length} con existencias · la más antigua primero</small></h3>
      <div className="tabla-scroll"><table className="tabla-inventario col-stk" aria-label="Coladas con existencias">
        <thead><tr><th>Colada</th><th>Dónde</th><th>Entrada</th><th className="num">Fardos</th><th className="num">Kg</th></tr></thead>
        <tbody>{grupos.flatMap((g) => {
          let fa = 0, kg = 0;
          return [<tr key={`g-${g.n}${g.m}`} className="col-grp"><td colSpan={5}><span className="col-dot" style={{ background: colorAl(D, g.m) }} /> <b>{nombreLinea(D, g.n, g.m)}</b></td></tr>,
            ...g.its.map(({ l, b }) => { const k = kgVis(b); fa += b.fa; kg += k; const ext = l.donde === 'externo';
              return <tr key={l.id} className={ext ? 'col-ext' : ''}>
                <td><button type="button" className="enlace" onClick={() => abrir(l.id)}>{l.nombre}</button><small className="nota" style={{ display: 'block', margin: 0 }}>{[l.proveedor, l.albaran].filter(Boolean).join(' · ')}</small>
                  <small className="nota col-solo-movil">{ext ? 'Externo' : 'Nave'} · entrada {l.entrada ? dmyA(l.entrada) : '—'}</small></td>
                <td>{ext ? 'Externo' : 'Nave'}</td><td>{l.entrada ? dmyA(l.entrada) : '—'}</td><td className="num"><b>{fmt(b.fa)}</b></td><td className="num">{fmt(k)}</td></tr>; }),
            <tr key={`t-${g.n}${g.m}`} className="col-subtot"><td>Total {nombreLinea(D, g.n, g.m)}</td><td /><td /><td className="num">{fmt(fa)}</td><td className="num">{fmt(kg)}</td></tr>];
        })}</tbody></table></div>
      {(Object.keys(tot).length > 1 || grupos.length > 1) && <p className="nota">Total por aleación: {D.aleaciones.filter((a) => tot[a.id]).map((a) => `${a.nombre} ${fmt(tot[a.id].f)} f · ${fmt(tot[a.id].k)} kg`).join('  ·  ')}</p>}
    </section>
  );
}

/** «Ajustar por recuento» de la granalla de cobre. */
export function AjustarGranalla({ D, gk, recargar }: { D: DatosColadas; gk: number; recargar: () => void }) {
  const { puede } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [v, setV] = useState('');
  if (!puede('coladas.apunte.apuntar')) return null;
  const tiene = Math.round(gk * 100) / 100;
  async function apuntar() {
    const n = numES(v); if (!(n >= 0)) return aviso('Pon un número de kilos');
    const dif = Math.round((n - gk) * 1000) / 1000; if (!dif) { setAbierto(false); return aviso('Cuadra, no hace falta ajuste'); }
    const c = candado(D, [hoy()]); if (c) return aviso(c);
    if (!confirm(`Ajuste de ${dif > 0 ? '+' : '−'}${Math.abs(dif).toLocaleString('es-ES')} kg de granalla de cobre.\n\nQuedará en ${n.toLocaleString('es-ES')} kg. ¿Lo apunto?`)) return;
    const { error } = await col().from('apuntes').insert(aFila({ i: '', t: 'G', aj: true, f: hoy(), kg: dif, ts: Date.now(), extra: {},
      n: `Ajuste por recuento: ${n.toLocaleString('es-ES')} kg (la app tenía ${tiene.toLocaleString('es-ES')})` }, D.emp));
    if (error) return aviso('No se pudo apuntar el ajuste');
    aviso('Ajuste apuntado'); setAbierto(false); recargar();
  }
  return (
    <>
      <div className="col-foot"><button type="button" className="boton sec peq" onClick={() => { setV(String(tiene).replace('.', ',')); setAbierto(true); }}>Ajustar por recuento</button></div>
      {abierto && <Ventana titulo="Ajustar granalla de cobre" alCerrar={() => setAbierto(false)} pie={<><button type="button" className="boton sec" onClick={() => setAbierto(false)}>Cancelar</button><button type="button" className="boton" onClick={apuntar}>Siguiente</button></>}>
        <p style={{ marginTop: 0 }}>La app tiene {tiene.toLocaleString('es-ES')} kg de granalla de cobre.</p>
        <label className="campo"><span>¿Cuántos kg hay de verdad?</span><input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></label>
      </Ventana>}
    </>
  );
}

/** Mínimos de fardos en nave de cada línea y de la granalla. */
function Minimos({ D, pasaF, recargar }: { D: DatosColadas; pasaF: (n: string, m: string) => boolean; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.ajuste.editar');
  async function guardar(clave: 'minimos' | 'granalla' | 'cargador', valor: Record<string, unknown>) {
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: clave, p_valor: valor });
    if (error) return aviso('No se pudo guardar');
    aviso('Mínimo guardado'); recargar();
  }
  return (
    <section className="tarjeta-seccion">
      <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Mínimos">
        <thead><tr><th>Nave y aleación</th><th>Mínimo de fardos en la nave</th></tr></thead>
        <tbody>
          {lineas(D).filter(([n, m]) => pasaF(n, m)).map(([n, m]) => <tr key={key(n, m)}>
            <td><span className="col-dot" style={{ background: colorAl(D, m) }} /> {nombreLinea(D, n, m)}</td>
            <td><input className="num" inputMode="numeric" aria-label={`Mínimo de ${nombreLinea(D, n, m)}`} disabled={!edita} defaultValue={D.minimos[key(n, m)] ?? ''}
              onBlur={(e) => { const v = numES(e.target.value); if ((D.minimos[key(n, m)] ?? 0) !== (isNaN(v) ? 0 : v)) void guardar('minimos', { ...D.minimos, [key(n, m)]: isNaN(v) ? 0 : v }); }} /></td></tr>)}
          <tr><td><span className="col-dot" style={{ background: GRANALLA }} /> Granalla de cobre (kg)</td>
            <td><input className="num" inputMode="decimal" aria-label="Mínimo de granalla" disabled={!edita} defaultValue={D.granalla.min || ''}
              onBlur={(e) => { const v = numES(e.target.value); if (D.granalla.min !== (isNaN(v) ? 0 : v)) void guardar('granalla', { ...D.granalla, min: isNaN(v) ? 0 : v }); }} /></td></tr>
        </tbody></table></div>
      <h3 className="titulo-ir">Cargador de bebederos (para la previsión)</h3>
      <div className="fila-campos">
        {([['roto', 'Cargador roto: % más de lingote'], ['recup', 'Cargador recién arreglado: % menos de lingote']] as const).map(([k, t]) => <label key={k} className="campo"><span>{t}</span>
          <input className="num" inputMode="numeric" placeholder="%" aria-label={t} disabled={!edita} defaultValue={D.cargador[k] ? String(D.cargador[k]) : ''}
            onBlur={(e) => { const v = numES(e.target.value); const n = v > 0 ? v : 0; if ((D.cargador[k] ?? 0) !== n) void guardar('cargador', { ...D.cargador, [k]: n }); }} /></label>)}
      </div>
      <p className="nota">El mínimo se mide sobre los fardos que están físicamente en la nave, no sobre el total. Un cero desactiva el aviso. Los % del cargador son una estimación para la previsión mientras no haya datos: cuando haya 2 o más relevos apuntados con el cargador roto (o recuperando), la app usa lo que pasó de verdad.</p>
    </section>
  );
}

// =====================================================================================
// Stock de un día
// =====================================================================================
const NDIAL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fdt = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
function StockDia({ D, f, irDia, filtro, pon, abrir }: { D: DatosColadas; f: string; irDia: (f: string) => void; filtro: Filtro; pon: (f: Filtro) => void; abrir: (id: string) => void }) {
  const h = hoy(), S = saldos(D, f);
  const conApuntes = new Set(D.movs.map((r) => r.f));
  // día anterior / siguiente con algo apuntado (o hoy)
  const diaLab = (x: string, paso: number) => { let y = x; for (let k = 0; k < 12; k++) { y = sumarDias(y, paso); if (conApuntes.has(y) || y >= h) break; } return y > h ? h : y; };
  const ir = (x: string) => irDia(x > h ? h : x);
  const lineaDe = (id?: string | null) => { const l = D.lotes.find((x) => x.id === id); return l ? key(l.nave, l.material) : null; };
  const dias: string[] = []; for (let x = f, k = 0; k < 30; k++, x = sumarDias(x, -1)) dias.unshift(x);
  const Sd: Record<string, ReturnType<typeof saldos>> = {}; dias.forEach((d) => { Sd[d] = saldos(D, d); });
  const pasa = (n: string, m: string) => (!filtro.nave || filtro.nave === n) && (!filtro.mat || filtro.mat === m);
  const lin = lineas(D).filter(([n, m]) => pasa(n, m)).map(([n, m]) => key(n, m))
    .filter((k) => D.lotes.some((l) => key(l.nave, l.material) === k && ((S[l.id]?.fa ?? 0) > 0 || dias.some((d) => (Sd[d][l.id]?.fa ?? 0) > 0))));
  const faNave = (SS: ReturnType<typeof saldos>, k: string, d: string) => D.lotes.filter((l) => key(l.nave, l.material) === k && dondeEn(D, l, d) !== 'externo').reduce((a, l) => a + Math.max(0, SS[l.id]?.fa ?? 0), 0);
  const fMes = sumarDias(h.slice(0, 8) + '01', -1);
  const gran = granallaKg(D, f);
  return (
    <>
      <section className="tarjeta-seccion">
        <div className="col-sel">
          <button type="button" className="boton sec peq" aria-label="Día anterior" onClick={() => ir(diaLab(f, -1))}>‹</button>
          <input type="date" aria-label="Día" max={h} value={f} onChange={(e) => e.target.value && ir(e.target.value)} />
          <button type="button" className="boton sec peq" aria-label="Día siguiente" disabled={f >= h} onClick={() => ir(diaLab(f, 1))}>›</button>
        </div>
        <div className="botones-eleccion">{([['Hoy', h], ['Ayer', diaLab(h, -1)], ['Hace una semana', sumarDias(h, -7)], ['Fin del mes pasado', fMes]] as [string, string][]).map(([t, v]) =>
          <button key={t} type="button" className={'boton peq' + (f === v ? '' : ' sec')} aria-pressed={f === v} onClick={() => ir(v)}>{t}</button>)}</div>
        <p style={{ margin: '8px 0 0' }}><b>{NDIAL[fdt(f).getDay()]} {f.split('-').reverse().join('/')}</b>{f === h ? ' · ahora' : ' · al acabar el día'}</p>
        <FiltroLineas D={D} f={filtro} pon={pon} />
      </section>
      {!lin.length && <p className="nota">No hay datos de ese día.</p>}
      {lin.map((k) => {
        const [n, m] = k.split('|'), c = colorAl(D, m);
        const Lo = D.lotes.filter((l) => key(l.nave, l.material) === k && (S[l.id]?.fa ?? 0) > 0).sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '') || a.nombre.localeCompare(b.nombre, 'es'));
        const nave = filtro.ubi === 'externo' ? [] : Lo.filter((l) => dondeEn(D, l, f) !== 'externo'), ext = filtro.ubi === 'nave' ? [] : Lo.filter((l) => dondeEn(D, l, f) === 'externo');
        const orden: Lote[] = nave.concat(ext);
        const sF = (a: Lote[]) => a.reduce((s, l) => s + S[l.id].fa, 0), sK = (a: Lote[]) => a.reduce((s, l) => s + S[l.id].kg, 0);
        const cons = D.movs.filter((r) => r.t === 'C' && !r.h && r.f === f && lineaDe(r.o) === k), cF = cons.reduce((a, r) => a + (r.fa || 0), 0), cK = cons.reduce((a, r) => a + Math.abs(kgAp(r, S)), 0);
        const porT = D.turnos.map((u) => [u.nombre, cons.filter((r) => r.u === u.id).reduce((a, r) => a + (r.fa || 0), 0)] as [string, number]).filter((x) => x[1]);
        const ents = D.movs.filter((r) => r.t === 'E' && !r.h && r.f === f && lineaDe(r.d) === k);
        const consL: Record<string, number> = {}; cons.forEach((r) => { consL[r.o!] = (consL[r.o!] || 0) + (r.fa || 0); });
        // lo contado en el recuento de ese día en esa nave (el último si hubo varios)
        const rc = D.recuentos.filter((x) => x.nave === k.split('|')[0] && x.f === f).sort((a, b) => b.ts - a.ts)[0] ?? null;
        const cnt = (id: string) => (rc && rc.c[id] != null ? fmt(rc.c[id]) : '—');
        const tot = sF(orden) || 1;
        const vals = dias.map((d) => faNave(Sd[d], k, d)), mx = Math.max(1, ...vals);
        const gastadas = Object.keys(consL).filter((id) => !orden.some((l) => l.id === id));
        return (
          <section key={k} className="tarjeta-seccion" aria-label={nombreLinea(D, n, m)}>
            <h3 className="titulo-ir"><span className="col-dot" style={{ background: c }} /> {nombreLinea(D, n, m)} <small className="nota">{fmt(sF(orden))} f · {fmt(sK(orden))} kg</small></h3>
            <dl className="cifras-ficha">
              {filtro.ubi !== 'externo' && <div><dt>En nave</dt><dd>{fmt(sF(nave))} f <small>{fmt(sK(nave))} kg</small></dd></div>}
              {filtro.ubi !== 'nave' && <div><dt>En el externo</dt><dd>{fmt(sF(ext))} f <small>{fmt(sK(ext))} kg</small></dd></div>}
              <div><dt>Consumido ese día</dt><dd>{cF ? `−${fmt(cF)} f` : '—'} <small>{cF ? `${fmt(cK)} kg${porT.length ? ` · ${porT.map(([u, v]) => `${u.toLowerCase()} ${v}`).join(', ')}` : ''}` : ''}</small></dd></div>
              <div><dt>Entró ese día</dt><dd>{ents.length ? `+${fmt(ents.reduce((a, r) => a + (r.fa || 0), 0))} f` : '—'} <small>{ents.map((r) => nomLote(D, r.d)).join(', ')}</small></dd></div>
            </dl>
            {orden.length ? <>
              <div className="col-bar" role="group" aria-label="Reparto por coladas">{orden.map((l, i) => <span key={l.id} className={'col-seg' + (dondeEn(D, l, f) === 'externo' ? ' ext' : '')}
                style={{ width: `${(S[l.id].fa / tot) * 100}%`, background: `color-mix(in srgb, ${c} ${[100, 60, 80, 45, 90, 70][i % 6]}%, #fff)` }} title={`${l.nombre}: ${fmt(S[l.id].fa)} f`} />)}</div>
              <div className="tabla-scroll"><table className="tabla-inventario col-dia" aria-label={`Coladas de ${nombreLinea(D, n, m)}`}>
                <thead><tr><th>Colada</th><th>Dónde</th><th className="num">Fardos</th><th className="num">Kilos</th><th className="num">Gastado ese día</th>{rc && <th className="num">Contado</th>}</tr></thead>
                <tbody>{orden.map((l) => <tr key={l.id}><td><button type="button" className="enlace" onClick={() => abrir(l.id)}>{l.nombre}</button></td>
                  <td>{dondeEn(D, l, f) === 'externo' ? 'Externo' : 'Nave'}</td><td className="num">{fmt(S[l.id].fa)}</td><td className="num">{fmt(S[l.id].kg)}</td><td className="num">{consL[l.id] ? `−${consL[l.id]}` : ''}</td>{rc && <td className="num nota">{cnt(l.id)}</td>}</tr>)}
                  {gastadas.map((id) => <tr key={id} className="de-baja"><td>{nomLote(D, id)}</td><td>se acabó</td><td className="num">0</td><td className="num">0</td><td className="num">−{consL[id]}</td>{rc && <td className="num nota">{cnt(id)}</td>}</tr>)}</tbody></table></div>
            </> : <p className="nota">No quedaba nada.</p>}
            <p className="nota" style={{ marginBottom: 4 }}>Fardos en nave, últimos 30 días (toca un día para verlo)</p>
            <div className="col-graf" aria-label="Fardos en nave los últimos 30 días">{dias.map((d, i) => <button key={d} type="button" className={'col-gb' + (d === f ? ' on' : '')}
              style={{ height: `${Math.max(3, (vals[i] / mx) * 100)}%`, background: c }} title={`${dmy(d)}: ${fmt(vals[i])} f en nave`} aria-label={`${dmy(d)}: ${fmt(vals[i])} f en nave`} onClick={() => ir(d)} />)}</div>
          </section>);
      })}
      <section className="tarjeta-seccion"><h3 className="titulo-ir"><span className="col-dot" style={{ background: GRANALLA }} /> Granalla de cobre <small className="nota">{fmt(gran)} kg</small></h3></section>
    </>
  );
}
