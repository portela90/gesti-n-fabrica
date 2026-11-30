// Coladas → Consumo → «Hoja del cobre» (como la vieja, del 30/11) y el recuadro «Cobre · nave» del recuento diario.
// Pensada para ir rápido: cada línea nueva copia el operario, la fecha y la máquina de la anterior; todo con el teclado de números;
// «Siguiente» (o Intro) pasa a la casilla siguiente y al acabar la línea abre otra; se ve el estado de cada línea y lo que se va a guardar
// por relevo, y se guarda todo de una vez. Lo que se está pasando se guarda en el móvil (por si se cierra la app a medias).
import { useEffect, useRef, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { col, dmy, fmt, hoy, nombreNave, nombreTurno, sumarDias, type DatosColadas, type Mov } from './datos';
import { cargaDeLinea, cargasCobre, cg, estCobre, kg3, leerFechaCu, leerPend, lineaNuevaCu, lineaVacia, ponerPend, type LineaCu } from './cobre';
import { guardarMovs, nuevo } from './Consumo';
import { relevoAhora, type Rel } from './Recuento';

const CAMPOS: [keyof LineaCu, string, 'numeric' | 'decimal' | 'text', string][] = [
  ['op', 'Operario', 'numeric', '174'], ['f', 'Fecha', 'numeric', '27'], ['h', 'Hora', 'numeric', '11 o 7.10'], ['mq', 'Máquina', 'text', '22'],
  ['al', 'Kg aluminio', 'decimal', '480'], ['cu', 'Kg cobre', 'decimal', '3,370']];
const leer = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null; } catch { return null; } };
const poner = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

export function HojaCobre({ D, alGuardar, soloHoja }: { D: DatosColadas; alGuardar: () => void; soloHoja?: boolean }) {
  const { puede } = useSesion();
  const kH = `coladas.cobre.hoja.${D.emp}`, kU = `coladas.cobre.ult.${D.emp}`;
  const [L, setL] = useState<LineaCu[]>(() => { const g = leer<LineaCu[]>(kH); if (g?.length) return g; const u = leer<{ op: string; mq: string }>(kU);
    return [{ ...lineaNuevaCu(), op: u?.op ?? '', mq: u?.mq ?? '' }]; });
  const [ver, setVer] = useState(hoy());
  const [ocupado, setOcupado] = useState(false);
  const foco = useRef<string | null>(null);
  useEffect(() => { poner(kH, L); if (foco.current) { const n = document.getElementById(foco.current) as HTMLInputElement | null; n?.focus(); n?.select(); foco.current = null; } }, [L, kH]);
  const base = (i: number) => { for (let j = i - 1; j >= 0; j--) { const f = leerFechaCu(L[j].f); if (f) return f; } return hoy(); };
  const O = L.map((x, i) => (lineaVacia(x) ? null : cargaDeLinea(D, x, base(i))));
  const buenas = O.filter((o) => o && o.ok && !o.ya), mal = O.filter((o) => o && !o.ok).length, ya = O.filter((o) => o?.ok && o.ya).length;
  const T = new Map<string, number>();
  buenas.forEach((o) => { const k = `${o!.R!.f}|${o!.R!.u}|${o!.nave}`; T.set(k, (T.get(k) ?? 0) + o!.cu); });
  const orden = (k: string) => { const [f, u] = k.split('|'); return f + String(D.turnos.findIndex((t) => t.id === u)).padStart(2, '0'); };
  const cambia = (i: number, k: keyof LineaCu, v: string) => setL((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  function sigue(i: number, k: keyof LineaCu) {
    const ks = CAMPOS.map((c) => c[0]), j = ks.indexOf(k);
    if (j < ks.length - 1) { document.getElementById(`cb-${ks[j + 1]}-${i}`)?.focus(); return; }
    if (i === L.length - 1) { foco.current = `cb-h-${i + 1}`; setL((l) => [...l, lineaNuevaCu(l[i])]); } else document.getElementById(`cb-op-${i + 1}`)?.focus();
  }
  async function guardar() {
    if (!buenas.length || mal) return;
    const recs: Mov[] = buenas.map((o) => nuevo({ t: 'G', f: o!.R!.f, u: o!.R!.u, kg: -Math.round(o!.cu * 1000) / 1000, nv: o!.nave,
      n: `Hoja del cobre: ${o!.h} · ${o!.mq}${o!.op ? ` · operario ${o!.op}` : ''}${o!.al ? ` · ${fmt(o!.al)} kg de aluminio` : ''}`,
      extra: { cg: { f: o!.f, h: o!.h, mq: o!.mq, ...(o!.op ? { op: o!.op } : {}), ...(o!.al ? { al: o!.al } : {}) } } }));
    const txt = [...T].sort((a, b) => orden(a[0]).localeCompare(orden(b[0]))).map(([k, v]) => { const [f, u, n] = k.split('|'); return `${dmy(f)} · ${nombreTurno(D, u).toLowerCase()} · ${nombreNave(D, n)}: ${kg3(v)} kg`; });
    if (!confirm(`Se guardan ${recs.length} carga${recs.length === 1 ? '' : 's'} de cobre:\n\n${txt.join('\n')}${ya ? `\n\n${ya} ya estaba${ya === 1 ? '' : 'n'} apuntada${ya === 1 ? '' : 's'} y no se vuelve${ya === 1 ? '' : 'n'} a guardar.` : ''}`)) return;
    setOcupado(true);
    const bien = await guardarMovs(D, recs);
    setOcupado(false); if (!bien) return;
    const ult = [...L].reverse().find((x) => !lineaVacia(x)) ?? L[L.length - 1];
    poner(kU, { op: ult.op, mq: ult.mq });
    setVer(buenas[buenas.length - 1]!.f!); setL([lineaNuevaCu(ult)]);
    aviso(`${recs.length} carga${recs.length === 1 ? '' : 's'} de cobre guardada${recs.length === 1 ? '' : 's'}`); alGuardar();
  }
  return (
    <>
      {puede('coladas.apunte.apuntar') && <section className="tarjeta-seccion" aria-label="Pasar la hoja del cobre">
        <h2 className="subtitulo" style={{ margin: 0 }}>Pasar la hoja del cobre</h2>
        <p className="nota">Copia las líneas como están en la hoja. Cada línea nueva ya trae el operario, la fecha y la máquina de la anterior: cambia solo lo que cambie. Con «Siguiente» del teclado pasas de casilla y al final de la línea se abre otra.</p>
        <p className="nota suave">Fecha: 27 o 27/11 · Hora: 11, 1100 o 7.10 · Máquina: 22 (= F22) · Cobre: 3,370 o 3.370</p>
        <div className="cb-filas">{L.map((x, i) => { const o = O[i];
          return <div key={i} className="cb-fila">
            <b className="cb-n">{i + 1}</b>
            {CAMPOS.map(([k, t, im, ph]) => <label key={k} className="cb-c"><span>{t}</span>
              <input id={`cb-${k}-${i}`} inputMode={im} enterKeyHint="next" autoComplete="off" placeholder={ph} value={x[k]} aria-label={`${t} (línea ${i + 1})`}
                onFocus={(e) => e.target.select()} onChange={(e) => cambia(i, k, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sigue(i, k); } }} /></label>)}
            <button type="button" className="boton sec peq cb-x" aria-label={`Quitar la línea ${i + 1}`} onClick={() => setL((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [lineaNuevaCu()]))}>×</button>
            <p className={`cb-est ${!o ? '' : !o.ok ? 'mal' : o.ya ? 'ya' : 'ok'}`} role="status">
              {!o ? (i === L.length - 1 ? 'Línea nueva' : 'Línea vacía (no se guarda)') : !o.ok ? `Falta o no se entiende: ${o.mal.join(', ')}`
                : o.ya ? 'Ya está apuntada: no se vuelve a guardar'
                : `${nombreTurno(D, o.R!.u)} del ${dmy(o.R!.f)} · ${nombreNave(D, o.nave)}${o.al ? ` · ${(Math.round((o.cu / o.al) * 10000) / 100).toLocaleString('es-ES')} % de cobre` : ''}`}</p>
          </div>; })}</div>
        <div className="acciones-cal">
          <button type="button" className="boton sec" onClick={() => { foco.current = `cb-h-${L.length}`; setL((l) => [...l, lineaNuevaCu(l[l.length - 1])]); }}>＋ Otra línea</button>
          <button type="button" className="boton sec" onClick={() => { if (L.some((x) => !lineaVacia(x)) && !confirm('¿Borrar lo que llevas escrito sin guardar?')) return; setL([{ ...lineaNuevaCu(L[L.length - 1]), f: '' }]); }}>Empezar otra hoja</button>
        </div>
        {T.size > 0 && <div className="cb-res" aria-label="Lo que se va a guardar"><b>Lo que se va a guardar</b>
          {[...T].sort((a, b) => orden(a[0]).localeCompare(orden(b[0]))).map(([k, v]) => { const [f, u, n] = k.split('|');
            return <div key={k} className="cb-res-l"><span>{nombreTurno(D, u)} del {dmy(f)} · {nombreNave(D, n)}</span><b className="num">{kg3(v)} kg</b></div>; })}</div>}
        <button type="button" className="boton" disabled={!buenas.length || mal > 0 || ocupado} title={mal ? 'Corrige las líneas en rojo' : ''} onClick={guardar}>
          {buenas.length ? `Guardar ${buenas.length} carga${buenas.length === 1 ? '' : 's'}` : 'Guardar'}</button>
      </section>}
      {!soloHoja && <CargasDia D={D} f={ver} setF={setVer} alBorrar={alGuardar} />}
    </>
  );
}

/** Las cargas apuntadas de un día de la hoja, por relevo, con el total de cada relevo y nave (◀ ▶ por día). */
function CargasDia({ D, f, setF, alBorrar }: { D: DatosColadas; f: string; setF: (f: string) => void; alBorrar: () => void }) {
  const { puede } = useSesion();
  const L = cargasCobre(D).filter((r) => cg(r).f === f).sort((a, b) => (cg(a).h ?? '').localeCompare(cg(b).h ?? ''));
  const G: { f: string; u: string; L: Mov[] }[] = [];
  L.forEach((r) => { let g = G.find((x) => x.f === r.f && x.u === r.u); if (!g) { g = { f: r.f, u: r.u ?? '', L: [] }; G.push(g); } g.L.push(r); });
  async function borrar(r: Mov) {
    if (!confirm(`¿Borrar la carga de las ${cg(r).h ?? ''} en la ${cg(r).mq ?? ''} (${kg3(-(r.kg ?? 0))} kg de cobre)?`)) return;
    const { error } = await col().from('apuntes').delete().eq('id', r.i);
    if (error) return aviso('No se pudo borrar');
    aviso('Carga borrada'); alBorrar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Cargas apuntadas">
      <div className="col-hd"><h2 className="subtitulo" style={{ margin: 0 }}>Apuntadas el {dmy(f)}</h2>
        <span className="botones-eleccion"><span className="chapa">{L.length} carga{L.length === 1 ? '' : 's'}</span>
          <button type="button" className="boton sec peq" aria-label="Día anterior" onClick={() => setF(sumarDias(f, -1))}>◀</button>
          <button type="button" className="boton sec peq" aria-label="Día siguiente" disabled={f >= hoy()} onClick={() => setF(sumarDias(f, 1))}>▶</button></span></div>
      {!L.length ? <p className="nota">Este día no hay cargas apuntadas.</p> : G.map((g) => {
        const porNave = new Map<string, number>(); g.L.forEach((r) => porNave.set(r.nv ?? '', (porNave.get(r.nv ?? '') ?? 0) - (r.kg ?? 0)));
        // lo que ya había apuntado en ese relevo por el total (sin la hoja), para no contarlo dos veces sin querer
        const otros = D.movs.filter((r) => r.t === 'G' && !r.aj && !r.h && !r.extra?.cg && r.f === g.f && r.u === g.u && (r.kg ?? 0) < 0);
        return <div key={g.f + g.u} className="cb-grupo">
          <div className="col-hd"><b>{nombreTurno(D, g.u)}{g.f !== f ? ` del ${dmy(g.f)}` : ''}</b><span>{[...porNave].map(([n, v]) => `${nombreNave(D, n)}: ${kg3(v)} kg`).join(' · ')}</span></div>
          {otros.length > 0 && <p className="aviso-linea">Este relevo ya tenía {otros.map((r) => `${kg3(-(r.kg ?? 0))} kg de ${nombreNave(D, r.nv ?? '') || '?'}`).join(' y ')} apuntados por el total. Si eran estas mismas cargas, borra uno de los dos para no contarlo dos veces.</p>}
          <div className="lista compacta">{g.L.map((r) => { const c = cg(r);
            return <div key={r.i} className="fila">
              <span className="fila-txt"><b>{c.h} · {c.mq}</b><small>{[c.op ? `Operario ${c.op}` : null, c.al ? `${fmt(c.al)} kg de aluminio` : null].filter(Boolean).join(' · ')}</small></span>
              <span className="fila-cifra"><b>{kg3(-(r.kg ?? 0))} kg</b></span>
              {puede('coladas.apunte.apuntar') && <button type="button" className="boton sec peq" aria-label={`Borrar la carga de las ${c.h}`} onClick={() => void borrar(r)}>Borrar</button>}
            </div>; })}</div>
        </div>; })}
    </section>
  );
}

/** Recuento diario: el cobre de esta nave en cada relevo desde el último recuento, y aviso de los relevos terminados sin cobre
 *  (casi siempre se echa cobre en cada relevo: suele ser que falta pasar esa parte de la hoja). El relevo en marcha no se avisa. */
export function CobreRD({ D, nave, R, alHoja }: { D: DatosColadas; nave: string; R: Rel[]; alHoja?: () => void }) {
  if (!R.length) return null;
  const RA = relevoAhora(D);
  const G = D.movs.filter((r) => r.t === 'G' && !r.aj && !r.h && r.nv === nave && typeof r.kg === 'number' && r.kg < 0);
  const F = R.map((r) => { const L = G.filter((x) => x.f === r.f && x.u === r.u), kg = L.reduce((s, x) => s - (x.kg ?? 0), 0), enCurso = r.f === RA.f && r.u === RA.u;
    return { r, kg, n: L.filter((x) => x.extra?.cg).length, enCurso, falta: !kg && !enCurso }; });
  const faltan = F.filter((x) => x.falta).length, tot = F.reduce((s, x) => s + x.kg, 0);
  return (
    <section className="tarjeta-seccion" aria-label={`Cobre · ${nombreNave(D, nave)}`}>
      <div className="col-hd"><h2 className="subtitulo" style={{ margin: 0 }}>Cobre · {nombreNave(D, nave)}</h2>
        <span className={`chapa ${faltan ? 'pendiente' : 'firmado'}`}>{faltan ? `${faltan} relevo${faltan === 1 ? '' : 's'} sin cobre` : `${kg3(tot)} kg`}</span></div>
      <div className="lista compacta">{F.map((x) => <div key={x.r.f + x.r.u} className={`cb-res-l${x.falta ? ' falta' : ''}`}>
        <span>{dmy(x.r.f)} {nombreTurno(D, x.r.u).toLowerCase()}{x.enCurso ? ' (en marcha)' : ''}</span>
        <b className="num">{x.kg ? `${kg3(x.kg)} kg${x.n ? ` · ${x.n} carga${x.n === 1 ? '' : 's'}` : ''}` : x.enCurso ? '—' : 'sin apuntar'}</b></div>)}</div>
      {faltan > 0 && <p className="nota">Normalmente se echa cobre en cada relevo: si en la hoja hay cargas de {faltan === 1 ? 'ese relevo' : 'esos relevos'}, pásalas ahora.</p>}
      {alHoja && <button type="button" className="boton sec peq" onClick={alHoja}>Pasar la hoja del cobre</button>}
    </section>
  );
}

/** Al guardar el recuento de una nave: el cobre de los relevos terminados desde el recuento anterior. Se pasan las cargas de la hoja ahí
 *  mismo o se marca «No hubo consumo» (la misma marca de «Falta por apuntar»). «Seguir» va a la otra nave o al parte; «Ahora no» lo deja
 *  para luego y lo recuerda (aviso arriba del recuento y, a las 2 horas, una pregunta). */
export function CobrePaso({ D, nave, R, sig, aviso: deAviso, alSeguir, recargar }: { D: DatosColadas; nave: string; R: Rel[]; sig: string | null; aviso?: boolean;
  alSeguir: () => void; recargar: () => void }) {
  const { puede } = useSesion();
  const E = R.map((r) => ({ r, e: estCobre(D, nave, r) })), pend = E.filter((x) => !x.e.hecho), tot = E.reduce((s, x) => s + x.e.kg, 0);
  const rel = (r: Rel) => `${dmy(r.f)} ${nombreTurno(D, r.u).toLowerCase()}`;
  async function sinCobre(rs: Rel[], si: boolean) {
    if (si) { const { error } = await col().from('paros').insert(rs.map((r) => ({ empresa_id: D.emp, fecha: r.f, centro_id: nave, turno_id: r.u, granalla: true })));
      if (error) return aviso('No se pudo guardar'); }
    else for (const r of rs) { const p = D.paros.find((x) => x.f === r.f && x.nave === nave && x.u === r.u && x.g); if (p) await col().from('paros').delete().eq('id', p.id); }
    aviso(si ? (rs.length === 1 ? 'Marcado: no hubo consumo de cobre' : `${rs.length} relevos marcados sin cobre`) : 'Marca quitada'); recargar();
  }
  function ahoraNo() {
    const P = leerPend(D.emp); P[nave] = { av: Date.now() + 2 * 3600e3, R: pend.map((x) => x.r) }; ponerPend(D.emp, P);
    aviso('Te lo recuerdo dentro de 2 horas'); alSeguir();
  }
  return (
    <>
      <section className="tarjeta-seccion" aria-label={`Cobre · ${nombreNave(D, nave)}`}>
        <div className="col-hd"><h2 className="subtitulo" style={{ margin: 0 }}>Cobre · {nombreNave(D, nave)}</h2>
          <span className={`chapa ${pend.length ? 'pendiente' : 'firmado'}`}>{pend.length ? `${pend.length} sin apuntar` : 'Todo apuntado'}</span></div>
        <p className="nota">{pend.length ? `Recuento de ${nombreNave(D, nave)} guardado. Ahora el cobre de estos relevos: pasa las cargas de la hoja aquí debajo o marca «No hubo consumo».`
          : `Recuento de ${nombreNave(D, nave)} guardado. El cobre de estos relevos ya está apuntado (${kg3(tot)} kg).`}</p>
        <div className="lista compacta">{E.map(({ r, e }) => <div key={r.f + r.u} className="fila">
          <span className="fila-txt"><b>{rel(r)}</b><small className={e.hecho ? '' : 'texto-ojo'}>{e.kg > 0 ? `${kg3(e.kg)} kg${e.n ? ` · ${e.n} carga${e.n === 1 ? '' : 's'} de la hoja` : ''}` : e.paro ? 'No hubo consumo' : 'Sin apuntar'}</small></span>
          {e.kg > 0 ? <b>✓</b> : puede('coladas.apunte.apuntar') && (e.paro ? <button type="button" className="boton sec peq" onClick={() => void sinCobre([r], false)}>Deshacer</button>
            : <button type="button" className="boton sec peq" onClick={() => void sinCobre([r], true)}>No hubo consumo</button>)}
        </div>)}</div>
        {pend.length > 1 && puede('coladas.apunte.apuntar') && <button type="button" className="boton sec peq" onClick={() => void sinCobre(pend.map((x) => x.r), true)}>Ninguno tuvo cobre</button>}
        <div className="acciones-cal">
          <button type="button" className="boton" disabled={pend.length > 0} title={pend.length ? 'Falta apuntar el cobre o marcar «No hubo consumo»' : ''} onClick={alSeguir}>
            {sig ? `Seguir con la ${nombreNave(D, sig)}` : deAviso ? 'Hecho' : 'Seguir: parte para compras'}</button>
          {pend.length > 0 && <button type="button" className="boton sec" onClick={ahoraNo}>Ahora no (te lo recuerdo)</button>}
        </div>
      </section>
      {pend.length > 0 && <HojaCobre D={D} alGuardar={recargar} soloHoja />}
    </>
  );
}
