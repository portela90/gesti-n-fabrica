// Almacén → Averías (trozo 4a, decidido por Cristian el 29/11; como la «orden de avería» de la app vieja): una máquina, qué se ha roto,
// la causa y si se podía evitar; todo lo que se cambió por ella suma a su coste. Se abren a mano o al apuntar una rotura («¿es por una
// avería?»); los cambios de horno que manda Limpieza se revisan aquí. Cifras por causa, por máquina y por lo que se rompe.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, codMaq, fCorta, fLarga, fmt, hoy, nombreDe, sumarDias, textoError, type Catalogo } from './datos';
import { candidatos, cargarAverias, confAverias, coste, datos, limpiezaPorRevisar, lineas, pistas, type Averia, type DatosAverias } from './averias';
import { useEjes } from './Ejes';
import { usePistones } from './Pistones';
import { BotonAccion, BotonInvestigar } from './Investigar';

const eur = (n: number) => `${fmt(Math.round(n * 100) / 100)} €`;
const dias = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00`) - Date.parse(`${a}T12:00`)) / 864e5);
const plano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function useAverias(c: Catalogo | null) {
  const { empresa } = useSesion();
  const [A, setA] = useState<DatosAverias | null>(null);
  const cargar = useCallback(async () => { if (!c) return; try { setA(await cargarAverias(empresa!.id)); } catch (e) { aviso(textoError((e as Error).message)); } }, [empresa, c]);
  useEffect(() => { cargar(); }, [cargar]);
  return { A, cargar };
}

/** «¿Es por una avería?» después de apuntar una rotura: añadirla a una abierta de esa máquina, abrir una nueva o no. */
export function PreguntaAveria({ c, maquina, enlace, que, alCerrar }: { c: Catalogo; maquina: string; enlace: { piston_id?: string; movimiento_id?: string }; que: string; alCerrar: () => void }) {
  const { empresa } = useSesion();
  const { A } = useAverias(c);
  const [ocupado, setOcupado] = useState(false);
  const ab = (A?.averias ?? []).filter((a) => a.estado === 'abierta' && a.maquina_id === maquina);
  async function anadir(av: Averia) {
    setOcupado(true);
    const { error } = await alm().from('averia_enlaces').insert({ empresa_id: empresa!.id, averia_id: av.id, ...enlace });
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    aviso(`Añadido a la avería Nº ${av.numero}`); alCerrar();
  }
  async function nueva() {
    setOcupado(true);
    const { data, error } = await alm().from('averias').insert({ empresa_id: empresa!.id, maquina_id: maquina, fecha: hoy(), que }).select('id, numero').single();
    if (error) { setOcupado(false); return aviso(textoError(error.message)); }
    const r = await alm().from('averia_enlaces').insert({ empresa_id: empresa!.id, averia_id: (data as { id: string }).id, ...enlace });
    setOcupado(false);
    if (r.error) return aviso(textoError(r.error.message));
    aviso(`Avería Nº ${(data as { numero: number }).numero} abierta: ${codMaq(c, maquina)} · ${que}. La causa se pone en Averías.`); alCerrar();
  }
  return (
    <Ventana titulo="¿Es por una avería?" alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" disabled={ocupado} onClick={alCerrar}>No, es desgaste normal</button>
      <button type="button" className="boton" disabled={ocupado} onClick={nueva}>Abrir avería nueva</button></>}>
      <p className="nota">{codMaq(c, maquina)}: {que}. Si es una avería, todo lo que se cambie por ella suma a su coste y luego se puede poner la causa (por ejemplo, sin refrigeración o sin pistonwax).</p>
      {ab.length > 0 && <div className="lista">{ab.map((a) => (
        <button key={a.id} type="button" className="fila" disabled={ocupado} onClick={() => anadir(a)}>
          <span className="fila-txt"><b>Añadir a: Nº {a.numero} · {a.que}</b><small>abierta el {fCorta(a.fecha)}{a.causa ? ` · ${a.causa}` : ''}</small></span>
          <span className="fila-flecha" aria-hidden="true">›</span></button>))}</div>}
    </Ventana>
  );
}
/** ¿Hay que preguntar por este motivo? */
export const preguntaPor = (c: Catalogo, motivo: string | null | undefined) => !!motivo && confAverias(c).preguntar.includes(motivo.toUpperCase());

type Periodo = 'mes' | 'ano' | '12m';
export function Averias({ c }: { c: Catalogo; recargar: () => void }) {
  const { empresa, puede } = useSesion();
  const { A, cargar } = useAverias(c);
  const { D: E } = useEjes(c);
  const { P } = usePistones(c);
  const [k, setK] = useState<Periodo>('ano');
  const [ficha, setFicha] = useState<Averia | null>(null);
  const [nueva, setNueva] = useState(false);
  const [limpieza, setLimpieza] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const h = hoy(), y = h.slice(0, 4);
  const per = useMemo(() => ({ mes: [`${h.slice(0, 7)}-01`, h, 'este mes'], ano: [`${y}-01-01`, h, 'este año'], '12m': [(() => { const d = new Date(`${h}T12:00`); d.setDate(d.getDate() - 364); return d.toLocaleDateString('sv-SE'); })(), h, '12 meses'] }[k]), [k, h, y]);
  if (!A) return <p className="cargando" aria-busy="true">Cargando…</p>;
  const apunta = puede('almacen.movimiento.apuntar');
  const D = datos(c, A, per[0], per[1], E, P), ab = A.averias.filter((a) => a.estado === 'abierta').sort((p, q) => p.fecha.localeCompare(q.fecha));
  const LR = limpiezaPorRevisar(c, A), verPrecios = c.precios.size > 0;
  const listo = () => cargar();
  const plegable = (kk: string, titulo: string, hijo: () => React.ReactNode) => (
    <details className="plegable" open={abierto === kk} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; if (o !== (abierto === kk)) setAbierto(o ? kk : null); }}>
      <summary>{titulo}</summary>{abierto === kk && <div className="dentro-plegable">{hijo()}</div>}</details>);
  const fila = (a: Averia) => { const v = coste(lineas(c, A, a, E, P)); return (
    <button key={a.id} type="button" className="fila" onClick={() => setFicha(a)}>
      <span className="fila-txt"><b>Nº {a.numero} · {codMaq(c, a.maquina_id)} · {a.que}</b>
        <small>{[`${fCorta(a.fecha)}${a.estado === 'abierta' ? ` · abierta ${dias(a.fecha, h) === 0 ? 'desde hoy' : dias(a.fecha, h) === 1 ? 'desde ayer' : `hace ${dias(a.fecha, h)} días`}` : ' · cerrada'}`, a.causa || 'sin causa', a.evitable === true ? 'evitable' : null].filter(Boolean).join(' · ')}</small></span>
      {verPrecios && <span className="fila-cifra">{eur(v)}</span>}
      <span className={a.estado === 'abierta' ? 'chapa pendiente' : a.evitable ? 'chapa mal' : 'chapa firmado'}>{a.estado === 'abierta' ? 'Abierta' : 'Cerrada'}</span></button>); };
  const tabla = (titulo: string, G: { k: string; n: number; eur: number }[]) => (
    <div className="tabla-scroll"><table className="tabla-inventario" aria-label={titulo}><thead><tr><th>{titulo}</th><th className="num">Averías</th>{verPrecios && <th className="num">Coste</th>}</tr></thead>
      <tbody>{G.map((g) => <tr key={g.k}><td>{g.k}</td><td className="num">{g.n}</td>{verPrecios && <td className="num">{eur(g.eur)}</td>}</tr>)}</tbody></table></div>);
  return (
    <>
      <dl className="cifras-ficha">
        <div><dt>Abiertas</dt><dd>{ab.length}</dd></div>
        <div><dt>Averías {per[2]}</dt><dd>{D.L.length}</dd></div>
        {verPrecios && <div><dt>Coste {per[2]}</dt><dd>{eur(D.tot)}</dd></div>}
        {verPrecios && <div><dt>Evitables</dt><dd>{eur(D.evit)}{D.nEvit ? ` (${D.nEvit})` : ''}</dd></div>}
      </dl>
      <div className="acciones-cal">
        {apunta && <button type="button" className="boton" onClick={() => setNueva(true)}>Abrir avería</button>}
        <div className="botones-eleccion" role="group" aria-label="Periodo">{([['mes', 'Este mes'], ['ano', 'Este año'], ['12m', '12 meses']] as [Periodo, string][]).map(([kk, t]) => (
          <button key={kk} type="button" className={'boton peq' + (k === kk ? '' : ' sec')} aria-pressed={k === kk} onClick={() => setK(kk)}>{t}</button>))}</div>
      </div>
      {LR.length > 0 && apunta && <button type="button" className="linea-aviso-ir aviso-suelto aviso-warn" onClick={() => setLimpieza(true)}>
        <span>{LR.length} cambio{LR.length > 1 ? 's' : ''} de horno de Limpieza por revisar (¿es avería?)</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {D.sinCausa > 0 && <p className="cuadre cuadre-ojo">{D.sinCausa} {D.sinCausa === 1 ? 'avería no tiene' : 'averías no tienen'} causa. Ábrelas y pon por qué se rompió: es lo que permite saber cuánto cuestan las evitables.</p>}
      <h3 className="titulo-ir">Abiertas</h3>
      {ab.length ? <div className="lista">{ab.map(fila)}</div> : <p className="nota">No hay ninguna avería abierta.</p>}
      {D.L.length > 0 ? <>
        {plegable('causa', `Por causa (${per[2]})`, () => tabla('Causa', D.causa))}
        {plegable('maquina', `Por máquina (${per[2]})`, () => tabla('Máquina', D.maquina))}
        {plegable('que', `Qué se rompe (${per[2]})`, () => tabla('Qué', D.que))}
        {plegable('todas', `Todas (${per[2]}: ${D.L.length})`, () => <div className="lista">{D.L.map((x) => x.a).sort((p, q) => q.fecha.localeCompare(p.fecha)).map(fila)}</div>)}
      </> : <p className="nota">Sin averías {per[2]}. Se abren al apuntar una rotura (pistón, barra o pieza) si dices que es por una avería, o con «Abrir avería».</p>}
      {!verPrecios && <p className="nota">Los costes solo los ve quien puede ver los precios.</p>}

      {ficha && <FichaAveria c={c} A={A} a={A.averias.find((x) => x.id === ficha.id) ?? ficha} E={E} P={P} apunta={apunta} borra={puede('almacen.movimiento.corregir')} verPrecios={verPrecios}
        alCerrar={() => setFicha(null)} alCambiar={listo} alBorrar={() => { setFicha(null); listo(); }} />}
      {nueva && <NuevaAveria c={c} alCerrar={() => setNueva(false)} alGuardar={(a) => { setNueva(false); listo(); setFicha(a); }} />}
      {limpieza && <RevisarLimpieza c={c} A={A} empresa={empresa!.id} alCerrar={() => { setLimpieza(false); listo(); }} />}
    </>
  );
}

function NuevaAveria({ c, alCerrar, alGuardar }: { c: Catalogo; alCerrar: () => void; alGuardar: (a: Averia) => void }) {
  const { empresa } = useSesion();
  const conf = confAverias(c);
  const [maq, setMaq] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [que, setQue] = useState('');
  async function guardar() {
    if (!maq) return aviso('Elige la inyectora');
    if (!que.trim()) return aviso('Escribe qué se ha roto');
    const { data, error } = await alm().from('averias').insert({ empresa_id: empresa!.id, maquina_id: maq, fecha, que: que.trim() }).select('*').single();
    if (error) return aviso(textoError(error.message));
    aviso(`Avería Nº ${(data as Averia).numero} abierta`); alGuardar(data as Averia);
  }
  return (
    <Ventana titulo="Abrir avería" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Abrir</button>}>
      <div className="fila-campos">
        <label className="campo"><span>Inyectora</span><select value={maq} onChange={(e) => setMaq(e.target.value)}><option value="">Elige…</option>
          {c.maquinas.filter((m) => !m.baja).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })).map((m) => <option key={m.id} value={m.id}>{m.codigo}</option>)}</select></label>
        <label className="campo"><span>Fecha de la avería</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      </div>
      <label className="campo"><span>Qué se ha roto</span><input value={que} maxLength={200} placeholder="Eje roto, barras rotas, fuga…" onChange={(e) => setQue(e.target.value)} /></label>
      {conf.que.length > 0 && <div className="botones-eleccion">{conf.que.map((x) => <button key={x} type="button" className="boton sec peq" onClick={() => setQue(x)}>{x}</button>)}</div>}
    </Ventana>
  );
}

function FichaAveria({ c, A, a, E, P, apunta, borra, verPrecios, alCerrar, alCambiar, alBorrar }: { c: Catalogo; A: DatosAverias; a: Averia; E: ReturnType<typeof useEjes>['D']; P: ReturnType<typeof usePistones>['P'];
  apunta: boolean; borra: boolean; verPrecios: boolean; alCerrar: () => void; alCambiar: () => void; alBorrar: () => void }) {
  const { empresa } = useSesion();
  const conf = confAverias(c);
  const [que, setQue] = useState(a.que);
  const [causa, setCausa] = useState(a.causa ?? '');
  const [otra, setOtra] = useState(!!a.causa && !conf.causas.some((x) => x.nombre === a.causa));
  const [evit, setEvit] = useState<boolean | null>(a.evitable);
  const [resp, setResp] = useState(a.responsable ?? '');
  const [nota, setNota] = useState(a.nota ?? '');
  const [anadir, setAnadir] = useState(false);
  const [sinCausaOk, setSinCausaOk] = useState(false);
  const h = hoy(), L = lineas(c, A, a, E, P), tot = coste(L);
  const rep = A.averias.filter((x) => x.id !== a.id && x.maquina_id === a.maquina_id && Math.abs(dias(x.fecha, a.fecha)) <= 60 && plano(x.que) === plano(a.que));
  async function guardar(extra: Record<string, unknown> = {}) {
    const { error } = await alm().from('averias').update({ que: que.trim() || a.que, causa: causa.trim() || null, evitable: causa.trim() ? evit : null, responsable: resp.trim() || null, nota: nota.trim() || null, ...extra }).eq('id', a.id);
    if (error) return aviso(textoError(error.message));
    aviso(extra.estado === 'cerrada' ? 'Avería cerrada' : extra.estado === 'abierta' ? 'Avería abierta de nuevo' : 'Guardado'); alCambiar();
  }
  async function quitar(id: string, texto: string) {
    if (!confirm(`¿Quitar «${texto}» de la avería? No se borra el apunte: sigue en el almacén y se puede volver a añadir.`)) return;
    const { error } = await alm().from('averia_enlaces').delete().eq('id', id);
    if (error) return aviso(textoError(error.message));
    aviso('Quitado de la avería'); alCambiar();
  }
  async function borrar() {
    if (!confirm(`¿Borrar la avería Nº ${a.numero}? Solo la avería: lo apuntado (pistones, barras, ejes, piezas) sigue en el almacén.`)) return;
    const { error } = await alm().from('averias').delete().eq('id', a.id);
    if (error) return aviso(textoError(error.message));
    aviso('Avería borrada'); alBorrar();
  }
  function cerrar() {
    if (!causa.trim() && !sinCausaOk) { setSinCausaOk(true); return aviso('No tiene causa. Si quieres cerrarla igual, pulsa otra vez «Cerrar avería» (la causa se puede poner después).'); }
    guardar({ estado: 'cerrada', cerrada: h });
  }
  const C = candidatos(c, A, a, E, P, h);
  return (
    <Ventana titulo={`Avería Nº ${a.numero} · ${codMaq(c, a.maquina_id)} · ${a.que}`} alCerrar={alCerrar}
      pie={apunta ? <>{a.estado === 'abierta' ? <button type="button" className="boton sec" onClick={cerrar}>Cerrar avería</button>
        : <button type="button" className="boton sec" onClick={() => guardar({ estado: 'abierta', cerrada: null })}>Abrir de nuevo</button>}
        <button type="button" className="boton" onClick={() => guardar()}>Guardar</button></> : undefined}>
      <dl className="cifras-ficha">
        <div><dt>Máquina</dt><dd>{codMaq(c, a.maquina_id)}</dd></div>
        <div><dt>Abierta</dt><dd>{fCorta(a.fecha)}</dd></div>
        {a.cerrada && <div><dt>Cerrada</dt><dd>{fCorta(a.cerrada)} · {dias(a.fecha, a.cerrada) + 1} d</dd></div>}
        {verPrecios && <div><dt>Coste</dt><dd>{eur(tot)}</dd></div>}
      </dl>
      {rep.length > 0 && <p className="cuadre cuadre-ojo">Se repite: la {codMaq(c, a.maquina_id)} tuvo «{a.que}» también el {rep.map((x) => fLarga(x.fecha)).join(', ')}.</p>}
      {(() => { const PI = pistas(c, A, a, P); return PI.length > 0 && <div className="campo" role="group" aria-label="Pistas"><span>Pistas para la causa (salen solas de lo apuntado)</span>
        {PI.map((x, i) => <p key={i} className={`cuadre ${x.w ? 'cuadre-ojo' : 'cuadre-ok'}`} style={{ margin: 0 }}>{x.texto}</p>)}</div>; })()}
      <label className="campo"><span>Qué se ha roto</span><input value={que} maxLength={200} disabled={!apunta} onChange={(e) => setQue(e.target.value)} /></label>
      <div className="campo"><span>Causa: ¿por qué se ha roto?</span>
        <div className="botones-eleccion" role="group" aria-label="Causa">
          {[{ nombre: '', evitable: null as boolean | null }, ...conf.causas].map((x) => {
            const on = !otra && causa === x.nombre;
            return <button key={x.nombre || '-'} type="button" disabled={!apunta} className={'boton peq' + (on ? '' : ' sec')} aria-pressed={on}
              onClick={() => { setOtra(false); setCausa(x.nombre); if (x.nombre) setEvit(x.evitable); }}>{x.nombre || 'Sin saber todavía'}</button>;
          })}
          <button type="button" disabled={!apunta} className={'boton peq' + (otra ? '' : ' sec')} aria-pressed={otra} onClick={() => { setOtra(true); if (conf.causas.some((x) => x.nombre === causa)) setCausa(''); }}>Otra</button>
        </div></div>
      {otra && <label className="campo"><span>Escribe la causa</span><input value={causa} maxLength={200} onChange={(e) => setCausa(e.target.value)} /></label>}
      {causa.trim() && <div className="campo"><span>¿Se podía haber evitado?</span><div className="botones-eleccion" role="group" aria-label="Evitable">
        {([[true, 'Sí'], [false, 'No'], [null, 'No sé']] as [boolean | null, string][]).map(([v, t]) => (
          <button key={t} type="button" disabled={!apunta} className={'boton peq' + (evit === v ? '' : ' sec')} aria-pressed={evit === v} onClick={() => setEvit(v)}>{t}</button>))}</div></div>}
      <div className="fila-campos">
        <label className="campo"><span>Turno o responsable (opcional)</span><input value={resp} maxLength={120} disabled={!apunta} onChange={(e) => setResp(e.target.value)} /></label>
        <label className="campo"><span>Nota</span><input value={nota} maxLength={1000} disabled={!apunta} onChange={(e) => setNota(e.target.value)} /></label>
      </div>
      <h3 className="titulo-ir">Lo que se ha cambiado por esta avería</h3>
      {L.length ? <div className="lista">{L.map((x) => (
        <div key={x.clave} className="fila"><span className="fila-txt"><b>{x.texto}</b><small>{[fCorta(x.fecha), x.detalle].filter(Boolean).join(' · ')}</small></span>
          {verPrecios && <span className="fila-cifra">{x.sinPrecio ? '—' : `${eur(x.eur)}${x.aprox ? ' *' : ''}`}</span>}
          {apunta && x.enlace && <button type="button" className="boton sec peq" onClick={() => quitar(x.enlace!.id, x.texto)}>Quitar</button>}</div>))}</div>
        : <p className="nota">Nada todavía.</p>}
      {verPrecios && L.some((x) => x.aprox) && <p className="nota">* Los ejes, al precio de reparación de su modelo hasta que llegue el albarán.</p>}
      {verPrecios && L.some((x) => x.sinPrecio) && <p className="nota">Falta el precio de algo: ponlo en la ficha del artículo o del modelo de eje.</p>}
      {apunta && <button type="button" className="boton sec peq" onClick={() => setAnadir((x) => !x)}>Añadir un cambio de la {codMaq(c, a.maquina_id)}</button>}
      {anadir && <div className="panel-mas">{C.length ? <div className="lista">{C.map((x) => (
        <button key={x.id} type="button" className="fila" onClick={async () => {
          const { error } = await alm().from('averia_enlaces').insert({ empresa_id: empresa!.id, averia_id: a.id, [x.campo]: x.id });
          if (error) return aviso(textoError(error.message));
          aviso('Añadido'); setAnadir(false); alCambiar();
        }}><span className="fila-txt"><b>{fCorta(x.fecha)} · {x.texto}</b></span><span className="fila-flecha" aria-hidden="true">＋</span></button>))}</div>
        : <p className="nota">No hay cambios sueltos de esa máquina desde 15 días antes de la avería.</p>}</div>}
      <div className="acciones-cal">
        <BotonInvestigar c={c} texto="🔎 Investigar" F={{ t: `${codMaq(c, a.maquina_id)} · avería`, maq: a.maquina_id, d0: sumarDias(a.fecha, -60), d1: a.cerrada ?? h, per: 'desde 2 meses antes de la avería' }}
          averia={a.id} sugerida={`${causa.trim() || 'Avería'} · ${a.que}`} />
        {apunta && <BotonAccion c={c} F={{ t: `${codMaq(c, a.maquina_id)} · avería`, maq: a.maquina_id, d0: sumarDias(a.fecha, -60), d1: a.cerrada ?? h, per: 'desde 2 meses antes de la avería' }}
          averia={a.id} sugerida={`${causa.trim() || 'Avería'} · ${a.que}`} />}</div>
      {borra && <button type="button" className="boton-texto" onClick={borrar}>Borrar la avería</button>}
      <p className="nota">{a.fecha !== a.creado.slice(0, 10) ? `Apuntada el ${fLarga(a.creado.slice(0, 10))}.` : ''}</p>
    </Ventana>
  );
}

function RevisarLimpieza({ c, A, empresa, alCerrar }: { c: Catalogo; A: DatosAverias; empresa: string; alCerrar: () => void }) {
  const [hechos, setHechos] = useState<Set<string>>(new Set());
  const [pregunta, setPregunta] = useState<{ maquina: string; movs: string[]; que: string } | null>(null);
  const G = limpiezaPorRevisar(c, A).filter((g) => !hechos.has(g.clave));
  async function noEs(movs: string[]) {
    const { error } = await alm().from('averia_revisados').insert(movs.map((id) => ({ empresa_id: empresa, movimiento_id: id })));
    if (error) { aviso(textoError(error.message)); return false; }
    return true;
  }
  if (pregunta) return <PreguntaLimpieza c={c} {...pregunta} alCerrar={() => setPregunta(null)} />;
  return (
    <Ventana titulo="Cambios de horno de Limpieza" alCerrar={alCerrar}>
      <p className="nota">Los ha cambiado el equipo de Limpieza. Decide si cada uno es por una avería (suma su coste y luego se pone la causa) o no.</p>
      {!G.length && <p className="nota">Ya no queda ninguno por revisar.</p>}
      <div className="lista">{G.map((g) => (
        <div key={g.clave} className="fila"><span className="fila-txt"><b>{codMaq(c, g.maquina)} · {g.movs.map((m) => `${nombreDe(c.articulos, m.articulo_id)} × ${fmt(m.cantidad)}`).join(', ')}</b>
          <small>{[fCorta(g.fecha), g.motivo ? g.motivo.toLowerCase() : 'sin motivo'].join(' · ')}</small></span>
          <span className="botones-eleccion">
            <button type="button" className="boton sec peq" onClick={async () => { if (await noEs(g.movs.map((m) => m.id))) { aviso('Revisado'); setHechos((s) => new Set(s).add(g.clave)); } }}>No es avería</button>
            <button type="button" className="boton peq" onClick={() => { setHechos((s) => new Set(s).add(g.clave));
              setPregunta({ maquina: g.maquina, movs: g.movs.map((m) => m.id), que: `${nombreDe(c.articulos, g.movs[0].articulo_id)}${g.motivo ? ` (${g.motivo.toLowerCase()})` : ''}` }); }}>Es avería</button></span></div>))}</div>
    </Ventana>
  );
}
/** «Es avería» de Limpieza: como la pregunta, pero con todas las salidas de esa orden. */
function PreguntaLimpieza({ c, maquina, movs, que, alCerrar }: { c: Catalogo; maquina: string; movs: string[]; que: string; alCerrar: () => void }) {
  const { empresa } = useSesion();
  const { A } = useAverias(c);
  const ab = (A?.averias ?? []).filter((a) => a.estado === 'abierta' && a.maquina_id === maquina);
  async function enlazar(id: string) {
    const { error } = await alm().from('averia_enlaces').insert(movs.map((m) => ({ empresa_id: empresa!.id, averia_id: id, movimiento_id: m })));
    if (error) return aviso(textoError(error.message));
    aviso('Añadido a la avería'); alCerrar();
  }
  async function nueva() {
    const { data, error } = await alm().from('averias').insert({ empresa_id: empresa!.id, maquina_id: maquina, fecha: hoy(), que }).select('id').single();
    if (error) return aviso(textoError(error.message));
    enlazar((data as { id: string }).id);
  }
  return (
    <Ventana titulo="Es avería" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={nueva}>Abrir avería nueva</button>}>
      <p className="nota">{codMaq(c, maquina)}: {que}.</p>
      {ab.map((a) => <button key={a.id} type="button" className="fila" onClick={() => enlazar(a.id)}><span className="fila-txt"><b>Añadir a: Nº {a.numero} · {a.que}</b></span></button>)}
    </Ventana>
  );
}
