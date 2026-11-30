// Coladas, tanda 6c: la caja del buscador («Pregunta lo que necesites») y lo que aprende (como la vieja, comun/buscador-aprende.js):
// guarda cada pregunta y si sirvió, cambia las palabras que se le han enseñado y saca arriba las preguntas habituales.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { col, type DatosColadas } from './datos';
import { contexto, ideas, nq, type Accion, type BloqueB, type ItemB } from './buscador';
import { ejemplos, responder } from './buscador2';
import { FichaAlbaran, FichaColada } from './Ficha';
import { irA } from './avisos';

/** Palabras de todos los días: no se cambian aunque estén enseñadas ni se ofrece enseñarlas. */
const COMUNES = new Set(('a al an ante con de del desde el en entre es esta estan este esto estoy estamos fue ha han hay he hemos la las le lo los me mi mis nada ni no nos o para pero por porque que '
  + 'quien quienes se si sin son su sus te tengo tenemos tiene tienen todo todos tu un una unas uno unos y ya dia dias mes meses semana hoy ayer manana').split(' '));
/** Cambia las palabras enseñadas por lo que significan (frases enteras, de más larga a más corta, de una pasada). */
export function aplicar(sin: Record<string, string>, q: string) {
  const t = nq(q), P = Object.keys(sin).filter((p) => !COMUNES.has(p) && (t === p || p.includes(' ') || sin[p].split(' ').length < 4)).sort((a, b) => b.length - a.length);
  if (!P.length) return t;
  return t.replace(new RegExp(`(^|\\s)(${P.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=\\s|$)`, 'g'), (_m, a, p) => a + sin[p]).trim();
}

export function Buscador({ D, recargar, activo }: { D: DatosColadas; recargar: () => void; activo: (si: boolean) => void }) {
  const { puede } = useSesion();
  const [q, setQ] = useState('');
  const [g, setG] = useState<string | null>(null);
  const [ef, setEf] = useState<{ g: string; v: string }[]>([]);
  const [sin, setSin] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string[]>([]);
  const [ficha, setFicha] = useState<string | null>(null);
  const [alb, setAlb] = useState<string | null>(null);
  const [voto, setVoto] = useState<string>('');
  const [ens, setEns] = useState('');
  const ultimo = useRef<{ id: string | null; tim?: ReturnType<typeof setTimeout> }>({ id: null });
  const C = useMemo(() => contexto(D), [D]);
  // lo aprendido: las palabras enseñadas y las preguntas habituales
  useEffect(() => {
    let vivo = true;
    void col().from('sinonimos').select('palabra, significa').eq('empresa_id', D.emp).then(({ data }) => {
      if (vivo && data) setSin(Object.fromEntries((data as { palabra: string; significa: string }[]).map((x) => [nq(x.palabra), nq(x.significa)])));
    });
    void col().from('preguntas').select('q, util, entendida').eq('empresa_id', D.emp).order('creado', { ascending: false }).limit(400).then(({ data }) => {
      if (!vivo || !data) return; const n: Record<string, number> = {}, orig: Record<string, string> = {};
      (data as { q: string; util: number | null; entendida: boolean }[]).forEach((x) => { if (x.util === -1 || !x.entendida) return; const k = nq(x.q); if (k.length < 6) return; n[k] = (n[k] || 0) + 1; orig[k] ??= x.q; });
      setTop(Object.entries(n).filter((x) => x[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => orig[x[0]]));
    });
    return () => { vivo = false; };
  }, [D.emp]);
  const hay = !!nq(q);
  useEffect(() => { activo(hay); }, [hay, activo]);
  const R = useMemo(() => (hay ? responder(C, q, { g, ef }, aplicar(sin, q)) : null), [C, q, g, ef, sin, hay]);
  // se guarda la pregunta cuando se deja de escribir (no cada letra, ni al tocar el reparto)
  const Rr = useRef(R); Rr.current = R;
  useEffect(() => {
    clearTimeout(ultimo.current.tim); ultimo.current.id = null; setVoto(''); setEns('');
    const qq = q.trim().slice(0, 300); if (nq(qq).length < 4) return;
    ultimo.current.tim = setTimeout(async () => {
      const R = Rr.current; if (!R) return;
      const { data } = await col().from('preguntas').insert({ empresa_id: D.emp, q: qq, modo: (R.ent.t || R.modo).slice(0, 80), entendida: !R.ignoradas.length && !R.vacio, ignoradas: R.ignoradas.slice(0, 10) }).select('id').single();
      if (data) ultimo.current.id = (data as { id: string }).id;
    }, 2500);
    const u = ultimo.current;
    return () => clearTimeout(u.tim);
  }, [q, D.emp]);
  const pon = (t: string) => { setQ(t); setG(null); setEf([]); };
  function hacer(a: Accion) {
    if (a.a === 'pon') pon(a.q);
    else if (a.a === 'ficha') setFicha(a.id);
    else if (a.a === 'alb') setAlb(a.alb);
    else if (a.a === 'ir') irA(a.tab, a.v);
    else if (a.a === 'grupo') setG(a.g);
    else if (a.a === 'ef') { setEf([...ef, { g: a.g, v: a.v }]); setG(a.g === 'colada' ? 'tipo' : a.g === 'nave' || a.g === 'aleacion' ? 'relevo' : 'colada'); }
    else if (a.a === 'quitaEf') setEf(ef.filter((_, i) => i !== a.i));
    else if (a.a === 'copiar') void navigator.clipboard.writeText(a.txt).then(() => aviso('Copiado: pégalo donde quieras'), () => aviso('No se pudo copiar'));
  }
  async function votar(v: 1 | -1) {
    for (let i = 0; i < 10 && !ultimo.current.id; i++) await new Promise((r) => setTimeout(r, 400));
    if (!ultimo.current.id) { setVoto(v > 0 ? 'Gracias.' : 'Apuntado.'); return; }
    await col().from('preguntas').update({ util: v }).eq('id', ultimo.current.id);
    setVoto(v > 0 ? 'Gracias. Lo tendré en cuenta.' : 'Apuntado: lo revisaré para que la próxima vez conteste mejor.');
  }
  const porEnsenar = (R?.ignoradas ?? []).filter((w) => w.length > 1 && !/\s/.test(w) && !COMUNES.has(nq(w)));
  async function ensenar(p0: string, v: string) {
    v = v.trim(); if (!v) return;
    const { error } = await col().from('sinonimos').upsert({ empresa_id: D.emp, palabra: nq(p0), significa: v }, { onConflict: 'empresa_id,palabra' });
    if (error) { aviso('No se ha podido guardar'); return; }
    setSin({ ...sin, [nq(p0)]: nq(v) }); aviso(`Aprendido: «${p0}» = «${v}»`);
  }
  return (
    <section className="tarjeta-seccion col-bq" aria-label="Pregunta lo que necesites">
      <h2 className="titulo-ir" style={{ marginTop: 0 }}>Pregunta lo que necesites</h2>
      <input type="search" className="col-bq-q" placeholder="¿Qué quieres saber?" aria-label="Pregunta" autoComplete="off" enterKeyHint="search" value={q} onChange={(e) => pon(e.target.value)} />
      {!hay && <>
        {top.length > 0 && <div className="col-bq-top" role="group" aria-label="Tus preguntas habituales"><span className="nota" style={{ margin: 0 }}>Habituales</span>
          {top.map((t) => <button key={t} type="button" className="boton sec peq" onClick={() => pon(t)}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>)}</div>}
        <details className="col-bq-ej"><summary>Ver ejemplos de preguntas</summary>
          {ejemplos(C).map(([t, L]) => <div key={t}><div className="nota" style={{ margin: '8px 0 4px', fontWeight: 600 }}>{t}</div>
            <div className="botones-eleccion">{L.map((x) => <button key={x} type="button" className="boton sec peq" onClick={() => pon(x)}>{x}</button>)}</div></div>)}
        </details>
      </>}
      {R && <div className="col-bq-res" aria-live="polite">
        <p className="col-bq-ent"><span className="nota" style={{ margin: 0 }}>Buscando en </span><b>{R.ent.t}</b>{R.ent.chips.map((c) => <span key={c} className="chapa sin">{c}</span>)}{R.ent.post && <span className="nota" style={{ margin: 0 }}>{R.ent.post}</span>}</p>
        {R.bloques.map((b, i) => <Bloque key={i} b={b} hacer={hacer} />)}
        {porEnsenar.length > 0 && puede('coladas.apunte.apuntar') && <Ensenar p0={porEnsenar[0]} ideas={ideas(C)} hecho={ens} guardar={async (v) => { await ensenar(porEnsenar[0], v); setEns(`Aprendido: «${porEnsenar[0]}» = «${v}».`); }} />}
        <div className="col-bq-voto">{voto ? <span className="nota" style={{ margin: 0 }}>{voto}</span> : <>
          <span className="nota" style={{ margin: 0 }}>¿Te ha servido?</span>
          <button type="button" className="boton sec peq" onClick={() => void votar(1)}>👍 Sí</button>
          <button type="button" className="boton sec peq" onClick={() => void votar(-1)}>👎 No es lo que quería</button></>}</div>
      </div>}
      {ficha && <FichaColada D={D} id={ficha} alCerrar={() => setFicha(null)} recargar={recargar} abrir={setFicha} />}
      {alb && <FichaAlbaran D={D} alb={alb} alCerrar={() => setAlb(null)} abrir={(x) => { setAlb(null); setFicha(x); }} />}
    </section>
  );
}

function Ensenar({ p0, ideas: I, hecho, guardar }: { p0: string; ideas: string[]; hecho: string; guardar: (v: string) => Promise<void> }) {
  const [v, setV] = useState('');
  if (hecho) return <p className="nota">{hecho}</p>;
  return (
    <div className="col-bq-ens" role="group" aria-label={`Enseñar «${p0}»`}>
      <b>Enséñame: ¿qué quiere decir «{p0}»?</b>
      <div className="botones-eleccion">{I.slice(0, 10).map((t) => <button key={t} type="button" className="boton sec peq" onClick={() => void guardar(t)}>{t}</button>)}</div>
      <div className="fila-campos"><label className="campo"><span>Qué quiere decir</span><input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void guardar(v); }} /></label>
        <button type="button" className="boton peq" style={{ alignSelf: 'end' }} onClick={() => void guardar(v)}>Guardar</button></div>
    </div>
  );
}

function Item({ x, hacer }: { x: ItemB; hacer: (a: Accion) => void }) {
  const cuerpo = <>
    <span className="col-bq-p"><b>{x.t1}</b>{(x.t2 ?? []).filter(Boolean).map((t, i) => <small key={i}>{t}</small>)}
      {x.bar != null && <i className="col-bq-bar" aria-hidden="true"><i style={{ width: `${x.bar}%` }} /></i>}</span>
    {x.der != null && <span className="col-bq-c"><b>{x.der}</b>{x.der2 && <small>{x.der2}</small>}</span>}
  </>;
  return x.acc ? <button type="button" className="col-bq-it" onClick={() => hacer(x.acc!)}>{cuerpo}</button> : <div className="col-bq-it">{cuerpo}</div>;
}
function Bloque({ b, hacer }: { b: BloqueB; hacer: (a: Accion) => void }) {
  if (b.k === 'frase') return <p className="col-bq-resp">{b.t}</p>;
  if (b.k === 'nota') return <p className="nota">{b.t}</p>;
  if (b.k === 'aviso') return <p className="aviso-linea">{b.t}</p>;
  if (b.k === 'pre') return <pre className="col-bq-pre">{b.t}</pre>;
  if (b.k === 'botones') return <div className="botones-eleccion">{b.b.map((x) => <button key={x.t} type="button" className={'boton peq' + (x.sec ? ' sec' : '')} onClick={() => hacer(x.acc)}>{x.t}</button>)}</div>;
  if (b.k === 'chips') return <div className="botones-eleccion col-bq-chips"><span className="nota" style={{ margin: 0 }}>{b.t}</span>{b.chips.map((c, i) => <button key={i} type="button" className={'boton peq' + (c.on ? '' : ' sec')} onClick={() => hacer(c.acc)}>{c.t}</button>)}</div>;
  if (b.k === 'ult') return <div className="col-bq-ult"><span className="nota" style={{ margin: 0 }}>{b.sub}</span>{b.big && <b className="col-bq-big">{b.big}</b>}{b.det && <span>{b.det}</span>}
    {(b.extra ?? []).map((t, i) => <span key={i} className="nota" style={{ margin: 0 }}>{t}</span>)}
    {b.b && b.b.length > 0 && <span className="botones-eleccion">{b.b.map((x) => <button key={x.t} type="button" className="boton sec peq" onClick={() => hacer(x.acc)}>{x.t}</button>)}</span>}</div>;
  if (b.k === 'lista') return <div className="col-bq-card" role="group" aria-label={b.tit || undefined}>
    {(b.tit || b.sub) && <div className="col-hd"><h3>{b.tit}</h3>{b.sub && <span className="nota" style={{ margin: 0 }}>{b.sub}</span>}</div>}
    {b.chips && b.chips.length > 0 && <div className="botones-eleccion col-bq-chips">{b.chips.map((c) => <button key={c.t} type="button" className="boton sec peq" onClick={() => hacer(c.acc)}>{c.t}</button>)}</div>}
    {b.items.map((x, i) => <Item key={i} x={x} hacer={hacer} />)}</div>;
  // tabla
  return <div className="col-bq-card">
    {b.tit && <div className="col-hd"><h3>{b.tit}</h3></div>}
    <div className="tabla-scroll"><table className="tabla-inventario col-bq-tabla" aria-label={b.tit || 'Tabla'}>
      <thead><tr>{b.cab.map((c, i) => <th key={i} className={(b.der ?? []).includes(i) ? 'num' : ''}>{c}</th>)}</tr></thead>
      <tbody>{b.filas.map((f, i) => { const a = b.acc?.[i];
        return <tr key={i} className={a ? 'fila-link' : ''} onClick={a ? () => hacer(a) : undefined}>{f.map((c, j) => <td key={j} data-t={b.cab[j] || undefined} className={(b.der ?? []).includes(j) ? 'num' : ''}>{c}</td>)}</tr>; })}</tbody>
    </table></div></div>;
}
