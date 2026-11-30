// Coladas → ficha de una colada (toda su historia), ficha de un albarán y editar o borrar un apunte, como la vieja
// (09-ficha-de-colada-toda-su-historia.js y 01-editar-un-apunte.js). Las fotos de los albaranes (las de la vieja también) se ven con
// su miniatura.
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { FotoAlbaran } from './Entrada';
import { subirFoto } from './fotos';
import { AjustarLote } from './Lotes';
import {
  aFila, candado, col, colorAl, dmy, fmt, hoy, kgAp, kgVis, nombreAl, nombreNave, nombreTurno, numES, saldos, type DatosColadas, type Saldo, type Mov,
} from './datos';
import { CertColada, IncidColada, NoCuadra } from './Incidencias';

const T: Record<string, string> = { C: 'Consumo', E: 'Entrada', A: 'Ajuste', G: 'Granalla de cobre', T: 'Traslado' };

export function FichaColada({ D, id, alCerrar, recargar, abrir }: { D: DatosColadas; id: string; alCerrar: () => void; recargar: () => void; abrir: (id: string) => void }) {
  const { puede } = useSesion();
  const [editar, setEditar] = useState<Mov | null>(null);
  const [alb, setAlb] = useState<string | null>(null);
  const [ajustar, setAjustar] = useState(false);
  const l = D.lotes.find((x) => x.id === id);
  if (!l) return <Ventana titulo="Colada" alCerrar={alCerrar}><p className="nota">Esta colada ya no existe (se borró su entrada).</p></Ventana>;
  const S = saldos(D), b = S[l.id] ?? { fa: 0, kg: 0, ratio: 0 }, ext = l.donde === 'externo';
  const ms = D.movs.filter((r) => r.o === l.id || r.d === l.id).sort((a, c) => (a.f || '').localeCompare(c.f || '') || a.ts - c.ts);
  let fa = l.fardosInv || 0, kg = l.kgInv || 0;
  let entFa = l.fardosInv || 0, entKg = l.kgInv || 0, conFa = 0, conKg = 0, ajFa = 0, trFa = 0; let ultCon: string | null = null;
  const filas = ms.map((r) => {
    const f = typeof r.fa === 'number' ? r.fa : 0, k = kgAp(r, S), entra = r.d === l.id && r.o !== l.id, sale = r.o === l.id && r.d !== l.id;
    let sg = 0;
    if (!r.h) { if (entra) { fa += f; kg += k; sg = 1; } else if (sale) { fa -= f; kg -= k; sg = -1; } }
    if (!r.h) {
      if (r.t === 'E' && entra) { entFa += f; entKg += k; }
      if (r.t === 'C' && sale) { conFa += f; conKg += k; ultCon = r.f; }
      if (r.t === 'A') ajFa += sg * f;
      if (r.t === 'T') trFa += sg * f;
    }
    return { r, sg, f, k, fa, kg };
  });
  const foto = ms.find((r) => r.ft)?.ft;
  const agot = b.fa <= 0;
  const corrige = puede('coladas.apunte.corregir');
  return (
    <Ventana titulo={l.nombre} alCerrar={alCerrar}>
      <p style={{ marginTop: 0 }}><span className="col-dot" style={{ background: colorAl(D, l.material) }} /> <b>{nombreNave(D, l.nave)} · {nombreAl(D, l.material)}</b>{' '}
        <span className={'chapa ' + (agot ? 'sin' : ext ? 'firmado' : 'sin')}>{agot ? `Agotada${ultCon ? ` el ${dmy(ultCon)}` : ''}` : ext ? 'Almacén externo' : 'En la nave'}</span></p>
      <dl className="cifras-ficha">
        <div><dt>Quedan</dt><dd>{fmt(b.fa)} f <small>{fmt(kgVis(b))} kg</small></dd></div>
        <div><dt>Entró</dt><dd>{fmt(entFa)} f <small>{fmt(entKg)} kg</small></dd></div>
        <div><dt>Consumido</dt><dd>{fmt(conFa)} f <small>{fmt(conKg)} kg</small></dd></div>
        <div><dt>Kg por fardo</dt><dd>{b.ratio > 0 ? b.ratio.toLocaleString('es-ES') : '—'} <small>{ajFa ? `ajustes ${ajFa > 0 ? '+' : '−'}${fmt(Math.abs(ajFa))} f` : trFa ? `traslados ${trFa > 0 ? '+' : '−'}${fmt(Math.abs(trFa))} f` : ''}</small></dd></div>
      </dl>
      <dl className="datos-trabajo">
        <dt>Proveedor</dt><dd>{l.proveedor || '—'}</dd>
        <dt>Albarán</dt><dd>{l.albaran ? <button type="button" className="enlace" onClick={() => setAlb(l.albaran)}>{l.albaran}</button> : '—'}</dd>
        <dt>Entrada</dt><dd>{l.entrada ? l.entrada.split('-').reverse().join('/') : '—'}</dd>
        {l.obs && <><dt>Notas</dt><dd>{l.obs}</dd></>}
        {foto && <><dt>Foto del albarán</dt><dd><FotoAlbaran ft={foto} nombre={l.nombre} /></dd></>}
      </dl>
      <h3 className="titulo-ir">Historial <small className="nota">{fmt(filas.length)} apuntes</small></h3>
      <div className="tabla-scroll"><table className="tabla-inventario col-hist" aria-label="Historial de la colada">
        <thead><tr><th>Fecha</th><th>Qué</th><th className="num">Fardos</th><th className="num">Kg</th><th className="num">Quedan</th></tr></thead>
        <tbody>
          <tr><td className="nota">—</td><td className="nota">{l.fardosInv || l.kgInv ? 'Inventario de arranque' : 'Alta de la colada'}</td>
            <td className="num">{l.fardosInv ? `+${fmt(l.fardosInv)}` : '—'}</td><td className="num">{l.kgInv ? `+${fmt(l.kgInv)}` : '—'}</td><td className="num">{fmt(l.fardosInv || 0)}</td></tr>
          {filas.map((x) => { const r = x.r, s = x.sg > 0 ? '+' : x.sg < 0 ? '−' : '';
            return <tr key={r.i}>
              <td>{dmy(r.f)}</td>
              <td>{r.t === 'G' && r.aj ? 'Ajuste granalla de cobre' : T[r.t] || r.t}
                <small className="nota" style={{ display: 'block', margin: 0 }}>{[nombreTurno(D, r.u), r.h ? 'histórico, ya descontado' : '', r.t !== 'E' && r.n ? r.n : '', r.t === 'E' && r.a ? r.a : '', r.ed ? 'editado' : ''].filter(Boolean).join(' · ')}</small>
                {!r.h && r.t !== 'T' && corrige && <button type="button" className="boton sec peq" onClick={() => setEditar(r)}>Editar</button>}</td>
              <td className="num">{x.f ? `${r.h ? '' : s}${fmt(x.f)}` : '—'}</td>
              <td className="num">{x.k ? `${r.h ? '' : s}${fmt(Math.abs(x.k))}` : '—'}</td>
              <td className={'num' + (x.fa < 0 ? ' error' : '')}>{r.h ? '' : fmt(x.fa)}</td></tr>; })}
        </tbody></table></div>
      {puede('coladas.apunte.apuntar') && !agot && <p><button type="button" className="boton sec peq" onClick={() => setAjustar(true)}>Ajustar fardos (recuento)</button></p>}
      {ajustar && <AjustarLote D={D} l={l} b={b as Saldo} alCerrar={() => setAjustar(false)} recargar={() => { setAjustar(false); recargar(); }} />}
      <CertColada D={D} l={l} recargar={recargar} />
      <IncidColada D={D} l={l} recargar={recargar} />
      <div className="col-nc-pie"><NoCuadra titulo={`Colada ${l.nombre}`} datos={{ lote: l.id, nave: nombreNave(D, l.nave), material: nombreAl(D, l.material) }}
        dentro={() => document.querySelector(`[role="dialog"][aria-label="${CSS.escape(l.nombre)}"]`)} /></div>
      {editar && <EditarApunte D={D} r={editar} alCerrar={() => setEditar(null)} alGuardar={() => { setEditar(null); recargar(); }} />}
      {alb && <FichaAlbaran D={D} alb={alb} alCerrar={() => setAlb(null)} abrir={(x) => { setAlb(null); abrir(x); }} />}
    </Ventana>
  );
}

const albKey = (a: string) => a.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '');
/** Ficha de un albarán: qué coladas trajo y cuánto queda. */
export function FichaAlbaran({ D, alb, alCerrar, abrir }: { D: DatosColadas; alb: string; alCerrar: () => void; abrir: (id: string) => void }) {
  const k = albKey(alb);
  const lotes = D.lotes.filter((l) => l.albaran && albKey(l.albaran) === k);
  D.movs.forEach((r) => { if (r.t === 'E' && r.a && albKey(r.a) === k) { const l = D.lotes.find((x) => x.id === r.d); if (l && !lotes.includes(l)) lotes.push(l); } });
  const S = saldos(D), ids = lotes.map((l) => l.id);
  const ents = D.movs.filter((r) => r.t === 'E' && ids.includes(r.d!));
  const fecha = ents[0]?.f ?? lotes[0]?.entrada ?? null;
  const prov = lotes.find((l) => l.proveedor)?.proveedor ?? D.proveedores.find((p) => p.id === ents.find((r) => r.p)?.p)?.nombre ?? '';
  let tFa = 0, tKg = 0, qFa = 0, qKg = 0;
  const filas = lotes.slice().sort((a, b) => nombreNave(D, a.nave).localeCompare(nombreNave(D, b.nave)) || a.nombre.localeCompare(b.nombre, 'es')).map((l) => {
    const b = S[l.id] ?? { fa: 0, kg: 0, ratio: 0 }, e = ents.filter((r) => r.d === l.id);
    const eFa = (l.fardosInv || 0) + e.reduce((a, r) => a + (r.fa || 0), 0), eKg = (l.kgInv || 0) + e.reduce((a, r) => a + (r.kg || 0), 0);
    tFa += eFa; tKg += eKg; qFa += b.fa; qKg += kgVis(b);
    return { l, b, eFa, eKg };
  });
  return (
    <Ventana titulo={`Albarán ${alb}`} alCerrar={alCerrar}>
      {!lotes.length ? <p className="nota">No hay coladas con este albarán.</p> : <>
        <p style={{ marginTop: 0 }}><b>{prov || 'Sin proveedor'}</b>{fecha ? ` · Entrada ${fecha.split('-').reverse().join('/')}` : ''}</p>
        <dl className="cifras-ficha">
          <div><dt>Coladas</dt><dd>{lotes.length}</dd></div>
          <div><dt>Entró</dt><dd>{fmt(tFa)} f <small>{fmt(tKg)} kg</small></dd></div>
          <div><dt>Quedan</dt><dd>{fmt(qFa)} f <small>{fmt(qKg)} kg</small></dd></div>
          <div><dt>Consumido</dt><dd>{fmt(Math.max(0, tFa - qFa))} f <small>{tKg ? `${Math.round((Math.max(0, tKg - qKg) / tKg) * 100)} % del albarán` : ''}</small></dd></div>
        </dl>
        {/* la foto del albarán (como la vieja) */}
        {(() => { const ft = D.movs.find((r) => r.t === 'E' && r.ft && lotes.some((l) => l.id === r.d))?.ft;
          return ft ? <FotoAlbaran ft={ft} nombre={`el albarán ${alb}`} /> : <p className="nota">Este albarán no tiene foto.</p>; })()}
        <div className="tabla-scroll"><table className="tabla-inventario col-hist" aria-label="Coladas del albarán">
          <thead><tr><th>Colada</th><th className="num">Entró</th><th className="num">Quedan</th></tr></thead>
          <tbody>{filas.map(({ l, b, eFa, eKg }) => <tr key={l.id}>
            <td><span className="col-dot" style={{ background: colorAl(D, l.material) }} /> <button type="button" className="enlace" onClick={() => abrir(l.id)}>{l.nombre}</button>
              <small className="nota" style={{ display: 'block', margin: 0 }}>{nombreNave(D, l.nave)} · {nombreAl(D, l.material)} · {b.fa <= 0 ? 'agotada' : l.donde === 'externo' ? 'externo' : 'en nave'}</small></td>
            <td className="num">{eFa ? `${fmt(eFa)} f` : '—'}<small className="nota" style={{ display: 'block', margin: 0 }}>{eKg ? `${fmt(eKg)} kg` : ''}</small></td>
            <td className="num"><b>{fmt(b.fa)} f</b><small className="nota" style={{ display: 'block', margin: 0 }}>{fmt(kgVis(b))} kg</small></td></tr>)}</tbody></table></div>
      </>}
    </Ventana>
  );
}

/** Editar un apunte en su sitio (mismo apunte): fecha, relevo, colada, fardos, kilos, albarán…; o borrarlo. */
export function EditarApunte({ D, r, alCerrar, alGuardar }: { D: DatosColadas; r: Mov; alCerrar: () => void; alGuardar: () => void }) {
  const S = saldos(D), l = D.lotes.find((x) => x.id === (r.o || r.d));
  const [foto, setFoto] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [v, setV] = useState({ f: r.f || hoy(), u: r.u || D.turnos[0]?.id || '', lote: r.o || r.d || '', fa: typeof r.fa === 'number' ? String(Math.abs(r.fa)) : '',
    kg: typeof r.kg === 'number' ? String(Math.abs(r.kg)).replace('.', ',') : '', a: r.a || (l && r.t === 'E' ? l.albaran : '') || '', nv: r.nv || D.naves[0]?.id || '',
    kb: typeof r.kb === 'number' ? String(r.kb).replace('.', ',') : '' });
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pon = (k: keyof typeof v, x: string) => setV((y) => ({ ...y, [k]: x }));
  const cand = r.t === 'C' && l ? D.lotes.filter((x) => x.nave === l.nave && x.material === l.material && x.donde === 'nave' && ((S[x.id]?.fa ?? 0) > 0 || x.id === l.id))
    .sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '') || a.nombre.localeCompare(b.nombre, 'es')) : [];
  async function guardar() {
    const fa = numES(v.fa), kg = numES(v.kg), mal: string[] = [];
    if (!v.f) mal.push('Pon la fecha.');
    if (r.t !== 'G' && !(fa > 0)) mal.push('Los fardos tienen que ser un número mayor que 0.');
    if ((r.t === 'E' || r.t === 'G') && !(kg > 0)) mal.push('Los kilos tienen que ser un número mayor que 0.');
    if (r.t === 'C' && v.kg.trim() !== '' && !(kg > 0)) mal.push('Los kilos no son un número válido.');
    const kb = numES(v.kb);
    if (r.t === 'E' && v.kb.trim() && !(kb > 0)) mal.push('Los kilos de báscula no son un número válido.');
    if (mal.length) return setError(mal.join(' '));
    const c = candado(D, [r.f, v.f]); if (c) return setError(c);
    const n: Mov = { ...r, f: v.f };
    if (r.t === 'C') {
      n.u = v.u; n.o = v.lote; n.fa = fa;
      const kgOrig = typeof r.kg === 'number' ? String(Math.abs(r.kg)).replace('.', ',') : '';
      if (v.kg.trim() === '' || (v.lote !== r.o && v.kg === kgOrig)) n.kg = null; else n.kg = kg;
      if (r.extra?.pk && (n.fa !== r.fa || n.kg !== r.kg || n.o !== r.o)) { const { pk: _pk, ...resto } = r.extra; void _pk; n.extra = resto; }
    }
    if (r.t === 'G') { n.kg = (r.kg ?? 0) < 0 ? -kg : kg; if (!r.aj) { n.u = v.u; if ((r.kg ?? 0) < 0) n.nv = v.nv; } }
    if (r.t === 'E') {
      n.fa = fa; n.kg = kg; if (foto) n.ft = foto;
      if (kb > 0) { n.kb = kb; const { pb: _a, np: _b, ...resto } = n.extra ?? {}; void _a; void _b; n.extra = resto; } else n.kb = null;
      if (v.a.trim()) { n.a = v.a.trim(); n.sa = false; } else n.a = null;
      const { ke: _k, ...resto } = n.extra ?? {}; void _k; n.extra = resto;
    }
    if (r.t === 'A') { n.fa = fa; const b = S[r.o || r.d || '']; n.kg = Math.round(fa * (b?.ratio || 0)); }
    n.ed = hoy();
    setOcupado(true);
    const { error: e } = await col().from('apuntes').update(aFila(n, D.emp)).eq('id', r.i);
    if (!e && r.t === 'E' && l) {
      const up: Record<string, unknown> = {};
      if (l.entrada !== v.f) up.entrada = v.f;
      if ((l.albaran || '') !== (n.a || '')) up.albaran = n.a || null;
      if (l.sinAlb && n.a) up.sin_albaran = false;
      if (Object.keys(up).length) await col().from('coladas').update(up).eq('id', l.id);
    }
    setOcupado(false);
    if (e) return setError(/MES_CERRADO/.test(e.message) ? e.message.replace(/^.*MES_CERRADO: /, '') : 'No se pudo guardar. Inténtalo otra vez.');
    aviso('Apunte corregido'); alGuardar();
  }
  async function borrar() {
    const c = candado(D, [r.f]); if (c) return setError(c);
    const otros = r.t === 'E' ? D.movs.filter((x) => x.i !== r.i && (x.o === (r.d || r.o) || x.d === (r.d || r.o))) : [];
    const kgB = Math.abs(kgAp(r, S)), faB = Math.abs(r.fa ?? 0);
    let txt = `¿Borrar este ${(T[r.t] || 'apunte').toLowerCase()}?\n\n${dmy(r.f)}${r.u ? ` · ${nombreTurno(D, r.u)}` : ''}\n${l ? `${l.nombre} · ${nombreNave(D, l.nave)}` : ''}\n${faB ? `${fmt(faB)} fardos · ` : ''}${fmt(kgB)} kg`;
    if (otros.length) txt += `\n\nOjo: esta colada ya tiene ${otros.length} apunte(s) más (consumos, traslados…). Si borras la entrada, su stock puede quedar en negativo.`;
    if (!confirm(txt + '\n\nEl stock se recalcula.')) return;
    setOcupado(true);
    const { error: e } = await col().from('apuntes').delete().eq('id', r.i);
    if (!e && r.t === 'E' && l && !otros.length && !(l.kgInv > 0) && !(l.fardosInv > 0)) await col().from('coladas').delete().eq('id', l.id);
    setOcupado(false);
    if (e) return setError('No se pudo borrar.');
    aviso('Apunte borrado'); alGuardar();
  }
  const segTurno = <div className="botones-eleccion" role="group" aria-label="Relevo">{D.turnos.map((t) => <button key={t.id} type="button" className={'boton peq' + (v.u === t.id ? '' : ' sec')} aria-pressed={v.u === t.id} onClick={() => pon('u', t.id)}>{t.nombre}</button>)}</div>;
  return (
    <Ventana titulo={`Editar ${(T[r.t] || 'apunte').toLowerCase()}`} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec peligro" disabled={ocupado} onClick={borrar}>Borrar</button>
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>{l ? `${l.nombre} · ${nombreNave(D, l.nave)}` : r.t === 'G' ? 'Granalla de cobre' : ''}</p>
      <label className="campo"><span>Fecha</span><input type="date" max={hoy()} value={v.f} onChange={(e) => pon('f', e.target.value)} /></label>
      {(r.t === 'C' || (r.t === 'G' && !r.aj)) && <div className="campo"><span>Relevo</span>{segTurno}</div>}
      {r.t === 'G' && !r.aj && (r.kg ?? 0) < 0 && <div className="campo"><span>Nave</span><div className="botones-eleccion" role="group" aria-label="Nave">{D.naves.map((n) =>
        <button key={n.id} type="button" className={'boton peq' + (v.nv === n.id ? '' : ' sec')} aria-pressed={v.nv === n.id} onClick={() => pon('nv', n.id)}>{n.nombre}</button>)}</div></div>}
      {r.t === 'C' && l && <label className="campo"><span>Colada ({nombreNave(D, l.nave)} · {nombreAl(D, l.material)})</span>
        <select value={v.lote} onChange={(e) => pon('lote', e.target.value)}>{cand.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {fmt(S[x.id]?.fa ?? 0)} f{x.id === l.id ? ' (la actual)' : ''}</option>)}</select></label>}
      {r.t !== 'G' && <label className="campo"><span>Fardos</span><input className="num" inputMode="numeric" value={v.fa} onChange={(e) => pon('fa', e.target.value)} /></label>}
      {r.t === 'C' && <label className="campo"><span>Kilos (opcional, en blanco se calculan)</span><input className="num" inputMode="decimal" value={v.kg} onChange={(e) => pon('kg', e.target.value)} /></label>}
      {(r.t === 'E' || r.t === 'G') && <label className="campo"><span>Kilos</span><input className="num" inputMode="decimal" value={v.kg} onChange={(e) => pon('kg', e.target.value)} /></label>}
      {r.t === 'E' && <label className="campo"><span>Kilos de báscula (si se ha pesado)</span><input className="num" inputMode="decimal" placeholder="opcional" value={v.kb} onChange={(e) => pon('kb', e.target.value)} /></label>}
      {r.t === 'E' && <label className="campo"><span>Nº albarán</span><input value={v.a} onChange={(e) => pon('a', e.target.value)} /></label>}
      {r.t === 'E' && (foto ?? r.ft) && <FotoAlbaran ft={(foto ?? r.ft)!} nombre="esta entrada" />}
      {r.t === 'E' && <label className="campo"><span>{(foto ?? r.ft) ? 'Cambiar la foto del albarán' : 'Hacer la foto del albarán'}</span>
        <input type="file" accept="image/*" capture="environment" disabled={subiendo} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return;
          setSubiendo(true); try { setFoto(await subirFoto(D.emp, f)); } catch (x) { setError((x as Error).message); } setSubiendo(false); }} />
        {subiendo && <small className="nota">Subiendo…</small>}</label>}
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}
