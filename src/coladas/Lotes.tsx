// Coladas → Lotes, como la vieja (05-recuento-fisico-guiado.js: vLotes y abrirRecuento; 04 ajustarLote; 03 subirExterno): las coladas
// con existencias de cada nave, en la nave y en el almacén externo (la más antigua de cada aleación, «Consumir ésta» o «Traer ésta
// primero»), con su albarán y su foto; Ajustar una colada por recuento físico; Traer a nave lo del externo (entera o una parte); el
// Recuento físico de toda una nave de una vez (con la granalla de cobre); y las coladas agotadas.
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { aFila, bloques, candado, col, colorAl, dmy, fmt, granallaKg, hoy, nombreAl, nombreNave, numES, saldos, type DatosColadas, type Lote, type Mov, type Saldo } from './datos';
import { FichaColada } from './Ficha';
import { FotoAlbaran } from './Entrada';

/** Sube del externo a la nave: entera (la colada pasa a la nave) o una parte (a su colada en la nave, con un traslado). */
export async function subirExterno(D: DatosColadas, l: Lote, b: Saldo, n: number) {
  const entera = n === b.fa;
  const kg = entera ? Math.round(b.kg) : Math.round(n * (b.ratio || 0));
  const { error } = await col().rpc('subir_externo', { p_empresa: D.emp, p_colada: l.id, p_fardos: n, p_kg: kg, p_entera: entera });
  if (error) throw new Error(error.message);
}

export function Lotes({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const apunta = puede('coladas.apunte.apuntar');
  const { S } = bloques(D);
  const [ficha, setFicha] = useState<string | null>(null);
  const [ajustar, setAjustar] = useState<{ l: Lote; b: Saldo } | null>(null);
  const [traer, setTraer] = useState<{ l: Lote; b: Saldo; pri: Lote | null } | null>(null);
  const [recuento, setRecuento] = useState(false);
  const foto = (l: Lote) => D.movs.find((x) => x.d === l.id && x.ft)?.ft ?? null;
  const grupos = D.naves.flatMap((n) => ([['nave', 'En la nave'], ['externo', 'En el almacén externo']] as const).map(([dn, tit]) => {
    const ls = D.lotes.filter((l) => l.nave === n.id && l.donde === dn).map((l) => ({ l, b: S[l.id] })).filter((x) => x.b && x.b.fa > 0)
      .sort((a, b) => (a.l.entrada || '').localeCompare(b.l.entrada || ''));
    return { n, dn, tit, ls };
  })).filter((g) => g.ls.length);
  // coladas agotadas: la más reciente primero
  const ultimo = (id: string) => { let f = ''; D.movs.forEach((r) => { if (r.o === id && ['C', 'A', 'T'].includes(r.t) && !r.h && (r.f || '') > f) f = r.f; }); return f; };
  const ago = D.lotes.filter((l) => { const b = S[l.id]; return b && b.fa <= 0 && ((l.fardosInv || 0) > 0 || b.ent.length); })
    .map((l) => ({ l, b: S[l.id], f: ultimo(l.id) })).sort((a, b) => (b.f || '').localeCompare(a.f || '') || a.l.nombre.localeCompare(b.l.nombre, 'es'));
  return (
    <>
      <section className="tarjeta-seccion col-fila">
        <p className="nota" style={{ margin: 0 }}>¿Has contado los fardos? Mete el recuento de toda una nave de una vez y se apuntan solos los ajustes.</p>
        {apunta && <button type="button" className="boton sec" onClick={() => setRecuento(true)}>Hacer recuento</button>}
      </section>
      {grupos.map((g) => <section key={g.n.id + g.dn} className="tarjeta-seccion" aria-label={`${g.n.nombre} — ${g.tit}`}>
        <div className="col-hd"><h3>{g.n.nombre} — {g.tit}</h3><span className="num nota" style={{ margin: 0 }}>{fmt(g.ls.reduce((a, x) => a + x.b.fa, 0))} f · {fmt(g.ls.reduce((a, x) => a + x.b.kg, 0))} kg</span></div>
        <div className="tabla-scroll"><table className="tabla-inventario col-lotes">
          <thead><tr><th>Colada</th><th>Entró</th><th className="num">Fardos</th><th className="num">Kg</th><th className="num">Kg/f</th><th /></tr></thead>
          <tbody>{g.ls.map(({ l, b }, i) => { const pri = g.ls.find((y) => y.l.material === l.material)!.l, ft = foto(l);
            return <tr key={l.id}>
              <td><span className="col-dot" style={{ background: colorAl(D, l.material) }} /> <button type="button" className="enlace" onClick={() => setFicha(l.id)}>{l.nombre}</button>
                {g.ls.findIndex((y) => y.l.material === l.material) === i && <span className={'chapa ' + (g.dn === 'externo' ? 'pendiente' : 'firmado')}>{g.dn === 'nave' ? 'Consumir ésta' : 'Traer ésta primero'}</span>}
                {l.albaran && <div className="nota" style={{ margin: 0 }}>{l.albaran}{l.proveedor ? ` · ${l.proveedor}` : ''}</div>}
                {ft && <FotoAlbaran ft={ft} nombre={l.nombre} />}</td>
              <td className="nota">{dmy(l.entrada)}</td><td className="num">{fmt(b.fa)}</td><td className="num">{fmt(b.kg)}</td>
              <td className="num nota">{b.ratio > 0 ? b.ratio.toLocaleString('es-ES') : '—'}</td>
              <td className="col-acc">{apunta && <>
                <button type="button" className="boton sec peq" onClick={() => setAjustar({ l, b })}>Ajustar</button>
                {g.dn === 'externo' && <button type="button" className="boton sec peq" onClick={() => setTraer({ l, b, pri: pri.id !== l.id ? pri : null })}>Traer a nave</button>}</>}</td>
            </tr>; })}</tbody>
        </table></div>
      </section>)}
      {!grupos.length && <p className="vacio">No hay coladas con existencias.</p>}
      {ago.length > 0 && <details className="plegable tarjeta-seccion"><summary><b>Coladas agotadas</b> <span className="num">{ago.length}</span></summary>
        <div className="tabla-scroll"><table className="tabla-inventario col-lotes">
          <thead><tr><th>Colada</th><th>Entró</th><th>Se acabó</th><th className="num">Fardos</th></tr></thead>
          <tbody>{ago.map(({ l, b, f }) => <tr key={l.id}>
            <td><span className="col-dot" style={{ background: colorAl(D, l.material) }} /> <button type="button" className="enlace" onClick={() => setFicha(l.id)}>{l.nombre}</button>
              <div className="nota" style={{ margin: 0 }}>{nombreNave(D, l.nave)} · {nombreAl(D, l.material)}{l.proveedor ? ` · ${l.proveedor}` : ''}</div></td>
            <td className="nota">{dmy(l.entrada)}</td><td className="nota">{f ? dmy(f) : '—'}</td>
            <td className="num" style={b.fa < 0 ? { color: '#b91c1c', fontWeight: 600 } : undefined}>{fmt(b.fa)}</td></tr>)}</tbody>
        </table></div></details>}
      {ficha && <FichaColada D={D} id={ficha} alCerrar={() => setFicha(null)} recargar={recargar} abrir={setFicha} />}
      {ajustar && <AjustarLote D={D} {...ajustar} alCerrar={() => setAjustar(null)} recargar={recargar} />}
      {traer && <TraerANave D={D} {...traer} alCerrar={() => setTraer(null)} recargar={recargar} />}
      {recuento && <RecuentoFisico D={D} alCerrar={() => setRecuento(false)} recargar={recargar} />}
    </>
  );
}

/** Ajuste por recuento físico de una colada: se pone lo que hay de verdad y la diferencia es un ajuste (no cuenta como consumo). */
export function AjustarLote({ D, l, b, alCerrar, recargar }: { D: DatosColadas; l: Lote; b: Saldo; alCerrar: () => void; recargar: () => void }) {
  const [v, setV] = useState(String(b.fa));
  async function siguiente() {
    const n = parseInt(v.trim(), 10);
    if (!(n >= 0) || String(n) !== v.trim()) return aviso('Pon un número entero de fardos');
    const dif = n - b.fa;
    if (dif === 0) { alCerrar(); return aviso('Cuadra, no hace falta ajuste'); }
    const kg = Math.round(Math.abs(dif) * (b.ratio || 0)), sg = dif > 0 ? '+' : '−';
    if (!confirm(`Ajuste de ${sg}${fmt(Math.abs(dif))} fardos (${sg}${fmt(kg)} kg) en ${l.nombre}.\n\nQuedará en ${fmt(n)} fardos. ¿Lo apunto?`)) return;
    const c = candado(D, [hoy()]); if (c) return aviso(c);
    const r: Mov = { i: '', t: 'A', f: hoy(), kg, fa: Math.abs(dif), n: `Ajuste por recuento físico: ${n} fardos (la app tenía ${b.fa})`, ts: Date.now(), extra: {}, ...(dif > 0 ? { d: l.id } : { o: l.id }) };
    const { error } = await col().from('apuntes').insert(aFila(r, D.emp));
    if (error) return aviso('No se pudo apuntar el ajuste');
    aviso('Ajuste apuntado'); alCerrar(); recargar();
  }
  return (
    <Ventana titulo="Ajustar colada" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" onClick={siguiente}>Siguiente</button></>}>
      <p style={{ marginTop: 0 }}>Recuento de {l.nombre} ({nombreNave(D, l.nave)}, {nombreAl(D, l.material)}). La app tiene {fmt(b.fa)} fardos.</p>
      <label className="campo"><span>¿Cuántos hay de verdad?</span><input className="num" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} /></label>
    </Ventana>
  );
}

function TraerANave({ D, l, b, pri, alCerrar, recargar }: { D: DatosColadas; l: Lote; b: Saldo; pri: Lote | null; alCerrar: () => void; recargar: () => void }) {
  const [v, setV] = useState(String(b.fa));
  const [yendo, setYendo] = useState(false);
  async function subir() {
    const n = parseInt(v, 10);
    if (!(n > 0)) return aviso('Pon un número de fardos');
    if (n > b.fa) return aviso(`Sólo hay ${fmt(b.fa)} fardos`);
    setYendo(true);
    try { await subirExterno(D, l, b, n); aviso(n === b.fa ? `Lote entero subido a ${nombreNave(D, l.nave)}` : `${fmt(n)} fardos subidos a ${nombreNave(D, l.nave)}`); alCerrar(); recargar(); }
    catch { aviso('No se pudo'); setYendo(false); }
  }
  return (
    <Ventana titulo="Traer a nave" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" disabled={yendo} onClick={subir}>Subir</button></>}>
      <p style={{ marginTop: 0 }}>¿Cuántos fardos de {l.nombre} subes a {nombreNave(D, l.nave)}? En el almacén externo hay {fmt(b.fa)}.</p>
      {pri && <p className="aviso-linea">Ojo: la más antigua de {nombreAl(D, l.material)} en el externo es {pri.nombre} (entró el {dmy(pri.entrada)}). Por FIFO tocaría traer esa primero.</p>}
      <label className="campo"><span>Fardos que suben</span><input className="num" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} /></label>
    </Ventana>
  );
}

/** Recuento físico de toda una nave (en la nave o en el externo): lo contado de cada colada; las casillas en blanco no se tocan. */
export function RecuentoFisico({ D, alCerrar, recargar, nave0, donde0, titulo, alGuardar }: {
  D: DatosColadas; alCerrar: () => void; recargar: () => void; nave0?: string; donde0?: 'nave' | 'externo'; titulo?: string; alGuardar?: () => void;
}) {
  const [nave, setNave] = useState(nave0 || D.naves[0]?.id || '');
  const [donde, setDonde] = useState<'nave' | 'externo'>(donde0 || 'nave');
  const [cont, setCont] = useState<Record<string, string>>({});
  const [gCont, setGCont] = useState('');
  const [yendo, setYendo] = useState(false);
  const S = saldos(D), gk = granallaKg(D);
  const ls = D.lotes.filter((l) => l.nave === nave && l.donde === donde && S[l.id] && S[l.id].fa > 0)
    .sort((a, b) => a.material.localeCompare(b.material) || (a.entrada || '').localeCompare(b.entrada || '') || a.nombre.localeCompare(b.nombre, 'es'));
  const dif = (l: Lote) => { const v = cont[l.id]; if (v == null || v === '') return null; const x = parseInt(v, 10); if (!(x >= 0) || String(x) !== v.trim()) return NaN; return x - S[l.id].fa; };
  const gd = gCont !== '' ? (numES(gCont) >= 0 ? Math.round((numES(gCont) - gk) * 1000) / 1000 : NaN) : 0;
  const cont2 = ls.filter((l) => cont[l.id] != null && cont[l.id] !== '').length, n = ls.filter((l) => { const d = dif(l); return d != null && !isNaN(d) && d !== 0; }).length;
  const tot = n + (gd && !isNaN(gd) ? 1 : 0);
  const cambiaSitio = (f: () => void) => { setCont({}); f(); };
  async function guardar() {
    const recs: Mov[] = [], txt: string[] = [];
    ls.forEach((l) => { const d = dif(l); if (d == null || isNaN(d) || !d) return; const b = S[l.id], x = b.fa + d, rx = b.rx || b.ratio || 0;
      recs.push({ i: '', t: 'A', f: hoy(), kg: Math.abs(Math.round(b.fa * rx) - Math.round(x * rx)), fa: Math.abs(d), n: `Recuento físico: ${x} fardos (la app tenía ${b.fa})`, ts: Date.now() + recs.length, extra: {}, ...(d > 0 ? { d: l.id } : { o: l.id }) });
      txt.push(`${l.nombre}: ${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} f (quedará en ${x})`); });
    if (gCont !== '' && !isNaN(gd) && gd) {
      recs.push({ i: '', t: 'G', aj: true, f: hoy(), kg: gd, n: `Recuento físico: ${numES(gCont).toLocaleString('es-ES')} kg (la app tenía ${(Math.round(gk * 100) / 100).toLocaleString('es-ES')})`, ts: Date.now() + recs.length, extra: {} });
      txt.push(`Granalla de cobre: ${gd > 0 ? '+' : '−'}${Math.abs(gd).toLocaleString('es-ES')} kg`);
    }
    const nCont = ls.filter((l) => { const d = dif(l); return d != null && !isNaN(d); }).length;
    if (!recs.length && !nCont) return;
    if (recs.length && !confirm(`${nombreNave(D, nave)} · ${donde === 'nave' ? 'en nave' : 'almacén externo'} · ${dmy(hoy())}\n\n${txt.join('\n')}`)) return;
    const c = candado(D, [hoy()]); if (c) return aviso(c);
    setYendo(true);
    if (recs.length) { const { error } = await col().from('apuntes').insert(recs.map((r) => aFila(r, D.emp))); if (error) { setYendo(false); return aviso('No se pudo guardar'); } }
    await col().from('recuentos_fisicos').insert({ empresa_id: D.emp, centro_id: nave, externo: donde === 'externo', contadas: nCont, de: ls.length, ajustes: recs.length });
    aviso(recs.length ? `${recs.length} ajuste${recs.length === 1 ? '' : 's'} apuntado${recs.length === 1 ? '' : 's'}` : 'Recuento guardado: todo cuadra');
    setCont({}); setGCont(''); setYendo(false); recargar();
    // recuento de cierre guiado: cuando están todas contadas, al siguiente sitio
    if (alGuardar && nCont >= ls.length) alGuardar();
  }
  const seg = (ops: [string, string][], v: string, f: (x: string) => void, lab: string) => <div className="botones-eleccion" role="group" aria-label={lab}>{ops.map(([k, t]) =>
    <button key={k} type="button" className={'boton peq' + (v === k ? '' : ' sec')} aria-pressed={v === k} onClick={() => f(k)}>{t}</button>)}</div>;
  const difTxt = (d: number | null) => (d == null ? '' : isNaN(d) ? 'número entero' : d ? `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}` : 'cuadra');
  const res = cont2 || gCont !== '' ? (tot ? `${tot} diferencia${tot === 1 ? '' : 's'} para ajustar · ${cont2} de ${ls.length} coladas contadas` : `Todo lo contado cuadra (${cont2} de ${ls.length} coladas)`)
    : 'Escribe los fardos que cuentas. Las casillas en blanco no se tocan.';
  return (
    <Ventana titulo={titulo || 'Recuento físico'} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>← Volver</button>
      <button type="button" className="boton" disabled={yendo || (!tot && !cont2)} onClick={guardar}>{tot ? 'Apuntar ajustes' : 'Guardar recuento (todo cuadra)'}</button></>}>
      {seg(D.naves.map((x) => [x.id, x.nombre]), nave, (x) => cambiaSitio(() => setNave(x)), 'Nave')}
      {seg([['nave', 'En la nave'], ['externo', 'Almacén externo']], donde, (x) => cambiaSitio(() => setDonde(x as 'nave' | 'externo')), 'Dónde')}
      {ls.length ? <div className="tabla-scroll"><table className="tabla-inventario col-rf">
        <thead><tr><th>Colada</th><th className="num">App</th><th className="num">Contado</th><th className="num">Diferencia</th></tr></thead>
        <tbody>{ls.map((l) => { const d = dif(l); return <tr key={l.id}>
          <td><span className="col-dot" style={{ background: colorAl(D, l.material) }} /> {l.nombre}<div className="nota" style={{ margin: 0 }}>{nombreAl(D, l.material)} · entró {dmy(l.entrada)}</div></td>
          <td className="num">{fmt(S[l.id].fa)}</td>
          <td className="num"><input className="num col-rf-in" inputMode="numeric" aria-label={`Fardos contados de ${l.nombre}`} value={cont[l.id] ?? ''} onChange={(e) => setCont({ ...cont, [l.id]: e.target.value.trim() })} /></td>
          <td className={'num' + (d == null ? '' : isNaN(d) ? ' col-neg' : d ? '' : ' col-ok')}>{difTxt(d)}</td></tr>; })}</tbody>
      </table></div> : <p className="nota">No hay coladas con fardos aquí.</p>}
      <div className="col-fila"><span>Granalla de cobre (opcional) · App: {(Math.round(gk * 100) / 100).toLocaleString('es-ES')} kg</span>
        <input className="num col-rf-in" inputMode="decimal" aria-label="Kg de granalla de cobre contados" placeholder="kg contados" value={gCont} onChange={(e) => setGCont(e.target.value.trim())} />
        <span className="num">{gCont === '' ? '' : isNaN(gd) ? 'número' : gd ? `${gd > 0 ? '+' : '−'}${Math.abs(gd).toLocaleString('es-ES')} kg` : 'cuadra'}</span></div>
      <p className={tot ? 'aviso-linea' : 'nota'}>{res}</p>
    </Ventana>
  );
}
