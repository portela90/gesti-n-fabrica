// Coladas, tanda 6a. Como la vieja (06g-incidencias-proveedores.js y 11e-no-cuadra.js):
//  · incidencias del material (sucio, mojado, faltan fardos…) con foto, para reclamar al proveedor: se apuntan desde la ficha de la colada
//    y se ven todas en Informes; los tipos que se ofrecen son un ajuste (en la vieja estaban escritos en el programa);
//  · certificado de calidad de cada colada (fotos);
//  · la nota de cada proveedor en un año (camiones, kilos, €/kg, puntualidad frente al calendario, báscula e incidencias);
//  · trazabilidad: qué coladas se gastaron un día en cada relevo de una nave y quién estaba en el horno;
//  · «¿No cuadra?»: se apunta en las incidencias del núcleo con lo que enseñaba la pantalla.
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { Problema } from '../componentes/Problema';
import {
  col, colorAl, dmy, dmyA, fmt, hoy, kgAp, lineas, nombreAl, nombreNave, nombreTurno, numES, saldos, fifoLista, type DatosColadas, type Incid, type Lote,
} from './datos';
import { informeMes, mesesConApuntes } from './informe';
import { precioDe } from './precio';
import { colProv } from './plan';
import { quienTxt } from './Horneros';
import { subirFoto, urlFoto } from './fotos';

const EST: Record<Incid['estado'], [string, string]> = { abierta: ['Abierta', 'chapa sin-cuadrar'], reclamada: ['Reclamada al proveedor', 'chapa pendiente'], cerrada: ['Cerrada', 'chapa firmado'] };
const nomProv = (D: DatosColadas, id?: string | null) => (id ? D.proveedores.find((p) => p.id === id)?.nombre ?? '?' : '');
/** El proveedor de una colada: el suyo o, si no lo tiene, el de su entrada. */
export const provDeLote = (D: DatosColadas, l?: Lote | null) => (!l ? null : l.proveedor_id || D.movs.find((r) => r.t === 'E' && r.d === l.id && r.p)?.p || null);
export const incidAbiertas = (D: DatosColadas) => D.incid.filter((r) => r.estado !== 'cerrada').length;

/** Una foto guardada (miniatura que se abre en grande). */
function Miniatura({ ft, alt }: { ft: string; alt: string }) {
  const [u, setU] = useState<string | null>(null);
  const [grande, setGrande] = useState(false);
  useEffect(() => { let vivo = true; void urlFoto(ft).then((x) => { if (vivo) setU(x); }); return () => { vivo = false; }; }, [ft]);
  if (!u) return null;
  return <>
    <button type="button" className="col-thumb" onClick={() => setGrande(true)} aria-label={`Ver ${alt}`}><img src={u} alt={alt} /></button>
    {grande && <Ventana titulo={alt} alCerrar={() => setGrande(false)}><img src={u} alt={alt} style={{ width: '100%' }} /></Ventana>}
  </>;
}

// ---------- incidencias ----------
export function NuevaIncid({ D, l, alCerrar, alGuardar }: { D: DatosColadas; l: Lote; alCerrar: () => void; alGuardar: () => void }) {
  const { estado } = useSesion();
  const [v, setV] = useState({ f: hoy(), tipo: '', fa: '', kg: '', nota: '' });
  const [foto, setFoto] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [yendo, setYendo] = useState('');
  const prov = provDeLote(D, l);
  async function guardar() {
    if (!v.tipo) return setErr('Elige qué ha pasado.');
    const fa = numES(v.fa), kg = numES(v.kg);
    let ft: string | null = null;
    if (foto) { setYendo('Subiendo la foto…'); try { ft = await subirFoto(D.emp, foto); } catch { aviso('La foto no se pudo subir; guardo lo demás'); } }
    setYendo('Guardando…');
    const { error } = await col().from('incidencias').insert({
      empresa_id: D.emp, fecha: v.f, colada_id: l.id, colada: l.nombre, centro_id: l.nave, aleacion_id: l.material, proveedor_id: prov, tipo: v.tipo,
      fardos: fa > 0 ? fa : null, kg: kg > 0 ? kg : null, nota: v.nota.trim() || null, foto: ft, por: estado.fase === 'dentro' ? estado.sesion.usuario?.nombre ?? null : null,
    });
    if (error) { setYendo(''); return setErr('No se pudo guardar. Inténtalo otra vez.'); }
    aviso('Incidencia apuntada'); alGuardar();
  }
  const inp = (lab: string, k: 'fa' | 'kg', modo: 'numeric' | 'decimal') =>
    <label className="campo"><span>{lab}</span><input className="num" inputMode={modo} placeholder="opcional" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <Ventana titulo="Incidencia con el material" alCerrar={alCerrar}
      pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" disabled={!!yendo} onClick={guardar}>{yendo || 'Guardar'}</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>{l.nombre} · {nombreNave(D, l.nave)} · {nomProv(D, prov) || 'sin proveedor'}</p>
      <label className="campo"><span>¿Qué ha pasado?</span>
        <select value={v.tipo} onChange={(e) => setV({ ...v, tipo: e.target.value })}><option value="">Elige…</option>{D.tiposIncid.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
      <div className="fila-campos">
        <label className="campo"><span>Día</span><input type="date" max={hoy()} value={v.f} onChange={(e) => setV({ ...v, f: e.target.value || hoy() })} /></label>
        {inp('Fardos afectados', 'fa', 'numeric')}{inp('Kilos', 'kg', 'decimal')}
      </div>
      <label className="campo"><span>Nota</span><input value={v.nota} maxLength={500} placeholder="qué se ha visto, a quién se ha avisado…" onChange={(e) => setV({ ...v, nota: e.target.value })} /></label>
      <label className="campo"><span>Foto (opcional)</span><input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
      {err && <p className="aviso-linea mal">{err}</p>}
    </Ventana>
  );
}

function FilaIncid({ D, r, conCol, recargar }: { D: DatosColadas; r: Incid; conCol: boolean; recargar: () => void }) {
  const { puede } = useSesion();
  const [et, ec] = EST[r.estado] ?? EST.abierta;
  async function pon(est: Incid['estado']) {
    const { error } = await col().from('incidencias').update({ estado: est, ...(est === 'reclamada' ? { f_reclamada: hoy() } : est === 'cerrada' ? { f_cerrada: hoy() } : {}) }).eq('id', r.id);
    if (error) return aviso('No se pudo guardar');
    aviso(EST[est][0]); recargar();
  }
  const cambia = puede('coladas.apunte.apuntar');
  return (
    <div className="col-fila col-incid">
      <div><b>{r.tipo}{conCol ? ` · ${r.colada || '?'}` : ''}</b> <span className={ec}>{et}</span>
        <div className="nota" style={{ margin: 0 }}>{[dmy(r.f), nomProv(D, r.prov) || 'sin proveedor', nombreNave(D, r.nave), r.fa ? `${fmt(r.fa)} f` : '', r.kg ? `${fmt(r.kg)} kg` : '', r.nota, r.por ? `apuntó ${r.por}` : ''].filter(Boolean).join(' · ')}</div>
        {(r.fr || r.fc) && <div className="nota" style={{ margin: 0 }}>{[r.fr ? `reclamada el ${dmyA(r.fr)}` : '', r.fc && r.estado === 'cerrada' ? `cerrada el ${dmyA(r.fc)}` : ''].filter(Boolean).join(' · ')}</div>}
      </div>
      <span className="botones-eleccion">
        {r.ft && <Miniatura ft={r.ft} alt={`Foto de la incidencia ${r.tipo}`} />}
        {cambia && r.estado === 'abierta' && <button type="button" className="boton sec peq" onClick={() => pon('reclamada')}>Reclamada</button>}
        {cambia && (r.estado !== 'cerrada' ? <button type="button" className="boton sec peq" onClick={() => pon('cerrada')}>Cerrar</button>
          : <button type="button" className="boton sec peq" onClick={() => pon('abierta')}>Reabrir</button>)}
      </span>
    </div>
  );
}

/** En la ficha de una colada: sus incidencias y el botón para apuntar otra. */
export function IncidColada({ D, l, recargar }: { D: DatosColadas; l: Lote; recargar: () => void }) {
  const { puede } = useSesion();
  const [nueva, setNueva] = useState(false);
  const L = D.incid.filter((r) => r.lote === l.id);
  return (
    <section className="tarjeta-seccion" aria-label="Incidencias">
      <div className="col-hd"><h3>Incidencias</h3><span className="nota" style={{ margin: 0 }}>{L.length ? fmt(L.length) : 'ninguna'}</span></div>
      {L.map((r) => <FilaIncid key={r.id} D={D} r={r} conCol={false} recargar={recargar} />)}
      {puede('coladas.apunte.apuntar') && <button type="button" className="boton sec" onClick={() => setNueva(true)}>＋ Apuntar una incidencia con esta colada</button>}
      {nueva && <NuevaIncid D={D} l={l} alCerrar={() => setNueva(false)} alGuardar={() => { setNueva(false); recargar(); }} />}
    </section>
  );
}

/** Las incidencias de un mes (en la ficha del mes). */
export function IncidMes({ D, m, recargar }: { D: DatosColadas; m: string; recargar: () => void }) {
  const L = D.incid.filter((r) => r.f.startsWith(m));
  return (
    <section className="tarjeta-seccion" aria-label="Incidencias con el material">
      <div className="col-hd"><h3>Incidencias con el material</h3><span className="nota" style={{ margin: 0 }}>{L.length ? fmt(L.length) : 'ninguna'}</span></div>
      {L.length ? L.map((r) => <FilaIncid key={r.id} D={D} r={r} conCol recargar={recargar} />) : <p className="nota">Este mes no se apuntó ninguna incidencia con el material.</p>}
    </section>
  );
}

/** En Informes: todas, para reclamarlas al proveedor. */
export function Incidencias({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const [fil, setFil] = useState<'vivas' | 'cerradas' | 'todas'>('vivas');
  const L = D.incid.filter((r) => fil === 'todas' || (fil === 'vivas' ? r.estado !== 'cerrada' : r.estado === 'cerrada'));
  const ab = incidAbiertas(D);
  return (
    <section className="tarjeta-seccion" aria-label="Incidencias del material">
      <div className="col-hd"><h3>Incidencias del material</h3><span className={ab ? 'chapa pendiente' : 'chapa firmado'}>{ab ? `${fmt(ab)} sin cerrar` : '✓ ninguna abierta'}</span></div>
      <p className="nota">Se apuntan desde la ficha de cada colada (botón «Apuntar una incidencia»), con foto si hace falta. Aquí se ven todas para reclamarlas al proveedor.</p>
      <div className="botones-eleccion" role="group" aria-label="Qué incidencias">
        {([['vivas', 'Sin cerrar'], ['cerradas', 'Cerradas'], ['todas', 'Todas']] as const).map(([k, t]) =>
          <button key={k} type="button" className={'boton peq' + (fil === k ? '' : ' sec')} aria-pressed={fil === k} onClick={() => setFil(k)}>{t}</button>)}
      </div>
      {L.length ? L.slice(0, 200).map((r) => <FilaIncid key={r.id} D={D} r={r} conCol recargar={recargar} />) : <p className="nota">No hay incidencias con este filtro.</p>}
    </section>
  );
}

// ---------- certificado de calidad ----------
export function CertColada({ D, l, recargar }: { D: DatosColadas; l: Lote; recargar: () => void }) {
  const { puede } = useSesion();
  const [yendo, setYendo] = useState(false);
  const C = l.cert ?? [];
  const guarda = async (fotos: string[]) => {
    const { error } = await col().rpc('poner_certificado', { p_empresa: D.emp, p_colada: l.id, p_fotos: fotos });
    if (error) throw new Error(error.message);
  };
  async function sube(e: React.ChangeEvent<HTMLInputElement>) {
    const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (!fs.length) return;
    setYendo(true);
    try { const ids: string[] = []; for (const f of fs) ids.push(await subirFoto(D.emp, f)); await guarda(C.concat(ids)); aviso(ids.length === 1 ? 'Certificado guardado' : `${ids.length} fotos guardadas`); recargar(); }
    catch { aviso('No se pudo subir el certificado'); } finally { setYendo(false); }
  }
  async function quita(id: string) {
    if (!confirm(`¿Quitar esta foto del certificado de ${l.nombre}?`)) return;
    try { await guarda(C.filter((x) => x !== id)); recargar(); } catch { aviso('No se pudo guardar'); }
  }
  const pone = puede('coladas.apunte.apuntar');
  return (
    <section className="tarjeta-seccion" aria-label="Certificado de calidad">
      <div className="col-hd"><h3>Certificado de calidad</h3><span className="nota" style={{ margin: 0 }}>{C.length ? `${C.length} ${C.length === 1 ? 'foto' : 'fotos'}` : 'sin certificado'}</span></div>
      <p className="nota">El análisis de la colada que manda el proveedor. Hazle una foto (o varias si tiene más de una hoja): así lo tienes a mano si hay una reclamación o lo pide el auditor.</p>
      {C.length > 0 && <div className="botones-eleccion">{C.map((id, i) => <span key={id} className="col-cert">
        <Miniatura ft={id} alt={`Certificado de ${l.nombre}${C.length > 1 ? ` (${i + 1})` : ''}`} />
        {pone && <button type="button" className="boton sec peq" onClick={() => quita(id)}>Quitar</button>}</span>)}</div>}
      {pone && <label className="boton sec" style={{ textAlign: 'center', cursor: 'pointer' }}>{yendo ? 'Subiendo…' : C.length ? '＋ Añadir otra foto' : '＋ Añadir foto del certificado'}
        <input type="file" accept="image/*" multiple disabled={yendo} style={{ display: 'none' }} aria-label="Foto del certificado" onChange={sube} /></label>}
    </section>
  );
}

// ---------- proveedores del año ----------
interface NotaProv { p: string; n: number; fa: number; kg: number; eur: number; kgP: number; prev: number; tiempo: number; tarde: number; diasT: number; nollega: number; bas: number; basKg: number; inc: number; incAb: number }
const fecha0 = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)).getTime();
export function notaProveedores(D: DatosColadas, y: string): NotaProv[] {
  const P: Record<string, NotaProv> = {}, h = hoy();
  const get = (p: string) => (P[p] ??= { p, n: 0, fa: 0, kg: 0, eur: 0, kgP: 0, prev: 0, tiempo: 0, tarde: 0, diasT: 0, nollega: 0, bas: 0, basKg: 0, inc: 0, incAb: 0 });
  mesesConApuntes(D).filter((m) => m.startsWith(y)).forEach((m) => {
    informeMes(D, m).entradas.filter((e) => !e.h).forEach((e) => {
      const pid = e.r.p || e.l.proveedor_id || '', o = get(pid); o.n++; o.fa += e.fa; o.kg += e.kg;
      const pr = precioDe(D, m, pid || null, e.l.material).v; if (pr > 0) { o.eur += (e.kg * pr) / 1000; o.kgP += e.kg; }
      if (typeof e.r.kb === 'number' && Math.abs(e.r.kb - e.kg) > Math.max(50, e.kg * 0.005)) { o.bas++; o.basKg += e.r.kb - e.kg; }
    });
    D.planEnt.filter((x) => x.f.startsWith(m) && x.o !== 'B').forEach((x) => {
      const l = x.rec?.l ? D.lotes.find((z) => z.id === x.rec!.l) : null, p = x.p || provDeLote(D, l); if (!p) return;
      const o = get(p);
      if (x.rec?.f) { o.prev++; const d = Math.round((fecha0(x.rec.f) - fecha0(x.f)) / 864e5); if (d <= 0) o.tiempo++; else { o.tarde++; o.diasT += d; } }
      else if (x.f < h) { o.prev++; o.nollega++; }
    });
  });
  D.incid.filter((r) => r.f.startsWith(y)).forEach((r) => { const o = get(r.prov || ''); o.inc++; if (r.estado !== 'cerrada') o.incAb++; });
  return Object.values(P).filter((o) => o.n || o.inc || o.prev).sort((a, b) => b.kg - a.kg);
}
export function ProveedoresAno({ D }: { D: DatosColadas }) {
  const anos = [...new Set(mesesConApuntes(D).map((m) => m.slice(0, 4)))].sort().reverse();
  const [y, setY] = useState(anos[0] ?? hoy().slice(0, 4));
  const N = notaProveedores(D, y), provs = N.map((o) => o.p);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '—');
  return (
    <section className="tarjeta-seccion" aria-label="Proveedores del año">
      <div className="col-hd"><h3>Proveedores del año</h3><span className="nota" style={{ margin: 0 }}>{N.length} proveedores</span></div>
      <label className="campo" style={{ maxWidth: 160 }}><span>Año</span><select value={y} onChange={(e) => setY(e.target.value)}>{(anos.length ? anos : [y]).map((a) => <option key={a}>{a}</option>)}</select></label>
      {N.length ? <div className="tabla-scroll"><table className="tabla-inventario col-prov-ano" aria-label="Nota de cada proveedor">
        <thead><tr><th>Proveedor</th><th className="num">Camiones</th><th className="num">Kg</th><th className="num">€/kg medio</th><th className="num">A tiempo</th><th className="num">Retrasos</th><th className="num">Sin llegar</th><th className="num">Báscula distinta</th><th className="num">Incidencias</th></tr></thead>
        <tbody>{N.map((o) => <tr key={o.p}>
          <td><span className="col-dot" style={{ background: colProv(D, o.p, provs) }} /> {nomProv(D, o.p) || 'Sin proveedor'}</td>
          <td className="num" data-t="Camiones">{fmt(o.n)}</td>
          <td className="num" data-t="Kg">{fmt(o.kg)}</td>
          <td className="num" data-t="€/kg medio">{o.kgP ? (o.eur / o.kgP).toLocaleString('es-ES', { minimumFractionDigits: 3, maximumFractionDigits: 4 }) : '—'}</td>
          <td className="num" data-t="A tiempo">{o.prev ? pct(o.tiempo, o.prev) : '—'}</td>
          <td className="num" data-t="Retrasos">{o.tarde ? `${o.tarde} (media ${Math.round(o.diasT / o.tarde)} d)` : '0'}</td>
          <td className="num" data-t="Sin llegar">{o.nollega}</td>
          <td className="num" data-t="Báscula distinta">{o.bas ? `${o.bas} (${o.basKg > 0 ? '+' : '−'}${fmt(Math.abs(o.basKg))} kg)` : '0'}</td>
          <td className="num" data-t="Incidencias">{o.inc ? <span className={o.incAb ? 'chapa pendiente' : 'chapa firmado'}>{o.inc}{o.incAb ? ` · ${o.incAb} abiertas` : ''}</span> : '0'}</td>
        </tr>)}</tbody></table></div> : <p className="nota">Sin datos de proveedores este año.</p>}
      <p className="nota">«A tiempo» y «Retrasos» comparan el día que tenía cada camión en el calendario con el día que llegó. «Sin llegar»: camiones del calendario con el día ya pasado que no han llegado. Báscula distinta: más de 50 kg y del 0,5 % con el albarán.</p>
    </section>
  );
}

// ---------- trazabilidad ----------
export function Trazabilidad({ D }: { D: DatosColadas }) {
  const [f, setF] = useState(hoy());
  const [nave, setNave] = useState(D.naves[0]?.id ?? '');
  const S = saldos(D, f);
  const ms = D.movs.filter((r) => r.t === 'C' && !r.h && r.f === f && D.lotes.find((l) => l.id === r.o)?.nave === nave);
  const enNave = lineas(D).filter(([n]) => n === nave).flatMap(([n, m]) => fifoLista(D, n, m, S).slice(0, 3).map((l) => `${l.nombre} (${nombreAl(D, m)}, ${fmt(S[l.id].fa)} f)`));
  return (
    <section className="tarjeta-seccion" aria-label="¿Qué colada se usaba ese día?">
      <div className="col-hd"><h3>¿Qué colada se usaba ese día?</h3><span className="nota" style={{ margin: 0 }}>trazabilidad</span></div>
      <p className="nota">Si hay una reclamación de una pieza, elige el día en que se fabricó y la nave: sale qué coladas se gastaron en cada relevo, de qué proveedor y quién estaba en el horno.</p>
      <div className="fila-campos">
        <label className="campo"><span>Día</span><input type="date" max={hoy()} value={f} onChange={(e) => setF(e.target.value || hoy())} /></label>
        <div className="campo"><span>Nave</span><div className="botones-eleccion" role="group" aria-label="Nave">{D.naves.map((n) =>
          <button key={n.id} type="button" className={'boton peq' + (nave === n.id ? '' : ' sec')} aria-pressed={nave === n.id} onClick={() => setNave(n.id)}>{n.nombre}</button>)}</div></div>
      </div>
      {D.turnos.map((t) => {
        const R = ms.filter((r) => r.u === t.id), porL: Record<string, { fa: number; kg: number; fifo: boolean }> = {};
        R.forEach((r) => { const o = (porL[r.o!] ??= { fa: 0, kg: 0, fifo: false }); o.fa += Math.abs(r.fa || 0); o.kg += Math.abs(kgAp(r, S) || 0); if (/Fuera de FIFO/i.test(r.n || '')) o.fifo = true; });
        const q = quienTxt(D, f, nave, t.id);
        return <div key={t.id} className="col-fila" aria-label={`Relevo ${t.nombre}`}><div>
          <b>{nombreTurno(D, t.id)}</b>
          <div className={R.length ? '' : 'nota'} style={{ margin: 0 }}>{R.length ? Object.entries(porL).map(([id, o]) => {
            const l = D.lotes.find((x) => x.id === id);
            return <span key={id} style={{ display: 'block' }}><span className="col-dot" style={{ background: colorAl(D, l?.material) }} /> {l?.nombre ?? '?'} ({nombreAl(D, l?.material)}, {nomProv(D, provDeLote(D, l)) || 'sin proveedor'}): {fmt(o.fa)} f · {fmt(o.kg)} kg{o.fifo ? ' · fuera de FIFO' : ''}</span>;
          }) : 'Sin consumo apuntado en este relevo'}</div>
          {q && <div className="nota" style={{ margin: 0 }}>{q}</div>}
        </div></div>;
      })}
      {enNave.length > 0 && <p className="nota">Al acabar ese día quedaban en la nave, por orden de entrada: {enNave.join(' · ')}.</p>}
    </section>
  );
}

// ---------- ¿No cuadra? ----------
const txtVista = (n: Element | null) => String((n as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 900);
/** El botón «¿No cuadra?»: al pie de cada pantalla (dentro = lo que se ve) o en la ficha de una colada. */
export function NoCuadra({ titulo, datos, dentro, pie }: { titulo: string; datos?: Record<string, unknown>; dentro?: () => Element | null; pie?: boolean }) {
  const [abre, setAbre] = useState<Record<string, unknown> | null>(null);
  const boton = <button type="button" className="boton sec peq" onClick={() => {
    const v = dentro?.() ?? null;
    setAbre({ tipo: datos?.lote ? 'Colada' : 'Pantalla', titulo, ...datos, tarjetas: v ? [...v.querySelectorAll('h2, h3')].map((h) => h.textContent?.trim()).filter(Boolean).slice(0, 12) : [], ve: txtVista(v) });
  }}>{pie ? '¿Algo no cuadra en esta pantalla?' : '¿No cuadra?'}</button>;
  return <>
    {pie ? <div className="col-nc-pie">{boton}</div> : boton}
    {abre && <Problema titulo="¿Qué no cuadra?" alCerrar={() => setAbre(null)} extra={{ no_cuadra: abre }}
      sub={`${titulo}: cuéntalo con tus palabras (qué ves y qué debería salir). Se guarda con los datos de esta pantalla para revisarlo. No cambia nada en los datos.`}
      ejemplo="p. ej. dice que quedan 12 fardos y hay 10" />}
  </>;
}
