// Almacén → Investigar (decidido por Cristian el 29/11; como «investigar» y las conclusiones de la app vieja):
//  · El panel: lo apuntado de una máquina, un artículo, una nave o una familia en un periodo, repartido por motivo, máquina, artículo y
//    quién, comparado con lo normal, con lo que llama la atención; cada reparto se pulsa para bajar más («‹ Atrás» para volver).
//    Tocando un apunte se completa lo que le falta (motivo, quién), si se puede corregir.
//  · «Apuntar acción»: la causa y, si hay, qué se va a hacer, quién y en cuántas semanas comprobar. Ese día sale en Hoy y la app compara el
//    gasto de después con el de entonces: «Ha funcionado», «No ha funcionado» o «4 semanas más».
//  · Se abre desde este apartado, desde la ficha de cada avería y desde la del artículo.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, fCorta, fLarga, fmt, hoy, nombreDe, sumarDias, textoError, type Catalogo } from './datos';
import {
  apuntes, cargarAcciones, datos, evaluar, perTxt, periodos, porComprobar, resultadoTxt, sinFechas, sugerencia,
  type Accion, type Apunte, type Comparar, type Datos, type Filtro, type Grupo,
} from './investigar';
import { usePistones } from './Pistones';
import { useEjes } from './Ejes';
import { useAverias } from './Averias';
import { Cruces } from './Cruces';

export function useAcciones(c: Catalogo | null) {
  const { empresa } = useSesion();
  const [L, setL] = useState<Accion[] | null>(null);
  const cargar = useCallback(async () => { if (!c) return; try { setL(await cargarAcciones(empresa!.id)); } catch { setL([]); } }, [empresa, c]);
  useEffect(() => { cargar(); }, [cargar]);
  return { L, cargar };
}
/** Los apuntes que se investigan (pistones, salidas, ejes) y las averías. */
function useApuntes(c: Catalogo) {
  const { P, cargar: cp } = usePistones(c);
  const { D: E } = useEjes(c);
  const { A: AV } = useAverias(c);
  const A = useMemo(() => (P && E ? apuntes(c, P, E) : null), [c, P, E]);
  return { A, AV, P, recargar: cp };
}

type Abierto = { F: Filtro; intro?: string };
/** Botón «🔎 Investigar» con su panel (y «Apuntar acción»). */
export function BotonInvestigar({ c, F, intro, texto = '🔎 Investigar', averia, sugerida }: { c: Catalogo; F: Filtro; intro?: string; texto?: string; averia?: string; sugerida?: string }) {
  const [abierto, setAbierto] = useState(false);
  return <>
    <button type="button" className="boton sec peq" onClick={() => setAbierto(true)}>{texto}</button>
    {abierto && <Panel c={c} inicio={{ F, intro }} averia={averia} sugerida={sugerida} alCerrar={() => setAbierto(false)} />}
  </>;
}
/** Botón «Apuntar acción» directo (desde una avería), con lo investigado de fondo. */
export function BotonAccion({ c, F, averia, sugerida }: { c: Catalogo; F: Filtro; averia?: string; sugerida?: string }) {
  const { A, AV } = useApuntes(c);
  const [abierto, setAbierto] = useState(false);
  return <>
    <button type="button" className="boton sec peq" disabled={!A} onClick={() => setAbierto(true)}>Apuntar acción</button>
    {abierto && A && <FormAccion c={c} F={F} D={datos(c, A, F, AV)} sugerida={sugerida} averia={averia} alCerrar={() => setAbierto(false)} alGuardar={() => setAbierto(false)} />}
  </>;
}

function Panel({ c, inicio, averia, sugerida, alCerrar }: { c: Catalogo; inicio: Abierto; averia?: string; sugerida?: string; alCerrar: () => void }) {
  const { puede } = useSesion();
  const { A, AV, recargar } = useApuntes(c);
  const [pila, setPila] = useState<Abierto[]>([inicio]);
  const [libre, setLibre] = useState(false);
  const [d0, setD0] = useState(inicio.F.d0), [d1, setD1] = useState(inicio.F.d1);
  const [completar, setCompletar] = useState<Apunte | null>(null);
  const [accion, setAccion] = useState(false);
  const { F, intro } = pila[pila.length - 1];
  const D = useMemo(() => (A ? datos(c, A, F, AV) : null), [c, A, F, AV]);
  const cambia = (x: Partial<Filtro>) => setPila((p) => [...p.slice(0, -1), { ...p[p.length - 1], F: { ...F, ...x } }]);
  const baja = (x: Partial<Filtro>) => setPila((p) => [...p, { F: { ...F, ...x } }]);
  const corrige = puede('almacen.movimiento.corregir'), apunta = puede('almacen.movimiento.apuntar'), verEur = c.precios.size > 0;
  if (!D) return <Ventana titulo={`Investigar: ${F.t}`} alCerrar={alCerrar}><p className="cargando" aria-busy="true">Cargando…</p></Ventana>;
  const normalTxt = (g: Grupo) => (g.normal >= 0.05 ? `${D.cmp === 'normal' ? 'Lo normal' : D.cmp === 'ant' ? 'Periodo anterior' : 'Año pasado'}: ${D.fmt(g.normal)}` : D.totB > 0 ? 'Antes no había' : '');
  const nivel = (g: Grupo) => (g.k === 'Sin motivo' || g.k === 'Sin responsable' ? 'cuadre-ojo' : g.v > Math.max(1, 2 * g.normal) && g.n >= 2 ? 'cuadre-mal' : '');
  const fila = (g: Grupo, ir: (() => void) | null, sub?: string) => {
    const cont = <><span className="fila-txt"><b>{g.k}</b><small>{sub ?? normalTxt(g)}</small></span><span className="fila-cifra">{D.fmt(g.v)}</span></>;
    return ir ? <button key={g.k} type="button" className={`fila ${nivel(g)}`} onClick={ir}>{cont}</button> : <div key={g.k} className={`fila ${nivel(g)}`}>{cont}</div>;
  };
  const bloque = (t: string, G: Grupo[], ir: (g: Grupo) => (() => void) | null, sub?: (g: Grupo) => string) => (G.length ? <section aria-label={t}><h3 className="titulo-ir">{t}</h3>
    <div className="lista">{G.map((g) => fila(g, ir(g), sub?.(g)))}</div></section> : null);
  const mx = Math.max(...D.serie.map((s) => s.v), 1e-9);
  const P = periodos(), cur = P.find((p) => p.d0 === F.d0 && p.d1 === F.d1);
  const codM = (e: Apunte) => (e.maq ? c.maquinas.find((m) => m.id === e.maq)?.codigo : null) ?? (e.centro ? nombreDe(c.centros, e.centro) : '—');
  return (
    <Ventana titulo={`Investigar: ${F.t}`} alCerrar={alCerrar} pie={<>
      {pila.length > 1 && <button type="button" className="boton sec" onClick={() => setPila((p) => p.slice(0, -1))}>‹ Atrás</button>}
      <button type="button" className="boton sec" onClick={alCerrar}>Cerrar</button>
      {apunta && <button type="button" className="boton" onClick={() => setAccion(true)}>Apuntar acción</button>}</>}>
      {intro && <p className="nota" style={{ marginTop: 0 }}>{intro}</p>}
      <div className="chips" role="group" aria-label="Periodo">
        {P.map((p) => <button key={p.t} type="button" className="chip" aria-pressed={cur?.t === p.t} onClick={() => { setLibre(false); cambia({ d0: p.d0, d1: p.d1, per: p.t.toLowerCase() }); }}>{p.t}</button>)}
        <button type="button" className="chip" aria-pressed={libre || (!cur && !F.per)} onClick={() => setLibre((x) => !x)}>Desde / hasta…</button></div>
      {libre && <div className="fila-campos">
        <label className="campo"><span>Desde</span><input type="date" value={d0} max={hoy()} onChange={(e) => setD0(e.target.value)} /></label>
        <label className="campo"><span>Hasta</span><input type="date" value={d1} max={hoy()} onChange={(e) => setD1(e.target.value)} /></label>
        <button type="button" className="boton peq" onClick={() => { if (!d0 || !d1 || d0 > d1) return aviso('La fecha «desde» tiene que ser antes que «hasta»'); cambia({ d0, d1, per: undefined }); }}>Aplicar</button></div>}
      <div className="chips" role="group" aria-label="Comparar con">
        {([['normal', 'Lo normal'], ['ant', 'Periodo anterior'], ['ano', 'Año pasado']] as [Comparar, string][]).map(([k, t]) =>
          <button key={k} type="button" className="chip" aria-pressed={D.cmp === k} onClick={() => cambia({ cmp: k })}>{t}</button>)}</div>
      <p><b>{D.en.length ? `${D.fmt(D.tot)} en ${perTxt(F)}${D.modo !== 'n' ? ` (${D.en.length} ${D.en.length === 1 ? 'apunte' : 'apuntes'})` : ''}${D.modo === 'u' && D.eurT > 0 && verEur ? ` · ${fmt(Math.round(D.eurT))} €` : ''}.`
        : `No hay nada apuntado en ${perTxt(F)}.`}</b></p>
      {D.hint.length > 0 && <section aria-label="Lo que llama la atención"><h3 className="titulo-ir">Lo que llama la atención</h3>
        {D.hint.map((x, i) => <p key={i} className={`cuadre ${x.niv === 'bad' ? 'cuadre-mal' : x.niv === 'warn' ? 'cuadre-ojo' : 'cuadre-ok'}`}>{x.t}</p>)}</section>}
      {D.falta.length > 0 && <p className="cuadre cuadre-ojo">Falta información: {D.falta.join(', ')}.{corrige ? ' Toca cada apunte para completarlo.' : ''}</p>}
      <section aria-label="Cuándo"><h3 className="titulo-ir">Cuándo ({D.largo ? 'por meses' : 'por semanas'}; en color, el periodo que miras)</h3>
        <div className="serie-inv" aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: `repeat(${D.serie.length}, 1fr)`, gap: 2, alignItems: 'end', height: 46 }}>
          {D.serie.map((s) => <div key={s.k} title={`${D.largo ? s.k : `Semana del ${fCorta(s.k)}`}: ${D.fmt(s.v)}`}
            style={{ height: Math.max(2, Math.round((s.v / mx) * 44)), borderRadius: 2, background: s.dentro ? 'var(--area, var(--acento))' : 'var(--linea)' }} />)}</div></section>
      {bloque(F.mot != null ? 'Por motivo' : 'Por motivo (toca para ver solo ese)', D.mot, (g) => (F.mot != null || !g.n ? null : () => baja({ mot: g.k, t: `${F.t} · ${g.k.toLowerCase()}` })))}
      {bloque('Por máquina (toca para ver solo esa)', D.maq, (g) => (g.id ? () => baja({ maq: g.id, t: `${F.t} · ${g.k}` }) : null))}
      {bloque('Por artículo (toca para ver solo ese)', D.artG, (g) => (g.id ? () => baja({ arts: [g.id!], t: `${g.k}${F.maq ? ` · ${c.maquinas.find((m) => m.id === F.maq)?.codigo ?? ''}` : ''}` }) : null))}
      {bloque(F.quien != null ? 'Quién' : 'Quién (toca para ver solo lo suyo)', D.qui.filter((g) => g.v > 0), (g) => (F.quien != null ? null : () => baja({ quien: g.k, t: `${F.t} · ${g.k}` })),
        (g) => `${g.n} ${g.n === 1 ? 'apunte' : 'apuntes'}`)}
      {D.en.length > 0 && <section aria-label="Cada apunte"><h3 className="titulo-ir">Cada apunte{corrige ? ' (toca para completar)' : ''}</h3>
        <div className="lista">{D.en.slice(0, 80).map((e) => {
          const pide = e.k !== 'r' && (!e.quien || (e.pideMotivo && !e.mot)), puedeTocar = corrige && e.k !== 'r';
          const cont = <><span className="fila-txt"><b>{fCorta(e.fecha)} · {codM(e)} · {e.ref}</b>
            <small>{[e.mot ? e.mot.charAt(0) + e.mot.slice(1).toLowerCase() : e.pideMotivo ? 'sin motivo' : null, e.quien || (e.k !== 'r' ? 'sin responsable' : null), e.nota || null].filter(Boolean).join(' · ')}</small></span>
            <span className="fila-cifra">{fmt(e.cant)}{e.ud && e.ud !== 'ud' ? ` ${e.ud}` : ''}</span></>;
          return puedeTocar ? <button key={e.k + e.id} type="button" className={`fila ${pide ? 'cuadre-ojo' : ''}`} onClick={() => setCompletar(e)}>{cont}</button>
            : <div key={e.k + e.id} className={`fila ${pide ? 'cuadre-ojo' : ''}`}>{cont}</div>;
        })}</div></section>}
      {completar && <Completar c={c} e={completar} alCerrar={() => setCompletar(null)} alGuardar={() => { setCompletar(null); recargar(); }} />}
      {accion && <FormAccion c={c} F={F} D={D} sugerida={sugerida} averia={averia} alCerrar={() => setAccion(false)} alGuardar={() => { setAccion(false); alCerrar(); }} />}
    </Ventana>
  );
}

/** Completar un apunte: el motivo y quién (cambios de pistón: quién lo hizo; salidas: la persona). */
function Completar({ c, e, alCerrar, alGuardar }: { c: Catalogo; e: Apunte; alCerrar: () => void; alGuardar: () => void }) {
  const [mot, setMot] = useState(e.mot);
  const [quien, setQuien] = useState(e.quien);
  const [persona, setPersona] = useState(() => (e.k === 'm' ? c.movs.find((m) => m.id === e.id)?.persona_id ?? '' : ''));
  async function guardar() {
    const { error } = e.k === 'p'
      ? await alm().from('pistones').update({ motivo: mot.trim().toUpperCase() || null, quien_texto: quien.trim() || null }).eq('id', e.id)
      : await alm().from('movimientos').update({ motivo: mot.trim() || null, persona_id: persona || null }).eq('id', e.id);
    if (error) return aviso(textoError(error.message));
    aviso('Guardado'); alGuardar();
  }
  return (
    <Ventana titulo={`Completar: ${e.ref}`} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" onClick={guardar}>Guardar</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>{fLarga(e.fecha)} · {e.maq ? c.maquinas.find((m) => m.id === e.maq)?.codigo : ''} · {fmt(e.cant)} {e.ud}</p>
      <label className="campo"><span>Motivo</span><input value={mot} maxLength={200} onChange={(x) => setMot(x.target.value)} /></label>
      {e.k === 'p'
        ? <label className="campo"><span>Quién lo cambió</span><input value={quien} maxLength={120} onChange={(x) => setQuien(x.target.value)} /></label>
        : <label className="campo"><span>Quién se lo llevó</span><select value={persona} onChange={(x) => setPersona(x.target.value)}><option value="">—</option>
          {c.personas.filter((p) => !p.baja || p.id === persona).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
    </Ventana>
  );
}

const CAUSAS = ['Molde nuevo', 'Avería', 'Prueba', 'Error al apuntar', 'Más producción', 'Cambio de proveedor'];
const ACCIONES = ['Revisar la máquina', 'Revisar refrigeración', 'Hablar con el turno', 'Cambiar de proveedor', 'Apuntar mejor'];
function FormAccion({ c, F, D, sugerida, averia, alCerrar, alGuardar }: { c: Catalogo; F: Filtro; D: Datos; sugerida?: string; averia?: string; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id ?? null : null;
  const [causa, setCausa] = useState(sugerida ?? sugerencia(D));
  const [accion, setAccion] = useState('');
  const [resp, setResp] = useState('');
  const [sem, setSem] = useState(4);
  async function guardar() {
    if (!causa.trim()) return aviso('Escribe la causa');
    const h = hoy(), acc = accion.trim();
    const { error } = await alm().from('acciones').insert({ empresa_id: empresa!.id, fecha: h, titulo: F.t.slice(0, 200), filtro: sinFechas(F), causa: causa.trim().slice(0, 500), accion: acc || null,
      responsable: acc ? resp.trim() || null : null, revisar: acc ? sumarDias(h, 7 * sem) : null, estado: acc ? 'abierta' : 'cerrada', averia_id: averia ?? null, creado_por: yo,
      antes: { pd: D.tot / Math.max(1, D.len), modo: D.modo, ud: D.ud, per: perTxt(F), tot: D.tot, normal: D.totB } });
    if (error) return aviso(textoError(error.message));
    aviso(acc ? `Guardado. Se comprobará el ${fLarga(sumarDias(h, 7 * sem))}` : 'Conclusión guardada'); alGuardar();
  }
  void c;
  return (
    <Ventana titulo="Apuntar acción" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" onClick={guardar}>Guardar</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>{F.t} · {perTxt(F)}{D.tot ? `: ${D.fmt(D.tot)}${D.totB > 0 ? ` (${D.cN}, ${D.fmt(D.totB)})` : ''}` : ''}</p>
      <label className="campo"><span>Causa: ¿qué ha pasado?</span><input value={causa} maxLength={500} placeholder="Molde nuevo, avería, fallo de apunte…" onChange={(e) => setCausa(e.target.value)} /></label>
      <div className="chips" role="group" aria-label="Causas habituales">{CAUSAS.map((x) => <button key={x} type="button" className="chip" onClick={() => setCausa(x)}>{x}</button>)}</div>
      <label className="campo"><span>Acción (opcional): ¿qué se va a hacer?</span><input value={accion} maxLength={500} placeholder="Revisar la refrigeración, hablar con el turno…" onChange={(e) => setAccion(e.target.value)} /></label>
      <div className="chips" role="group" aria-label="Acciones habituales">{ACCIONES.map((x) => <button key={x} type="button" className="chip" onClick={() => setAccion(x)}>{x}</button>)}</div>
      {accion.trim() && <>
        <label className="campo"><span>Quién se encarga (opcional)</span><input value={resp} maxLength={120} onChange={(e) => setResp(e.target.value)} /></label>
        <div className="campo"><span>Comprobar si ha funcionado dentro de</span><div className="chips" role="group" aria-label="Comprobar en">
          {[2, 4, 8].map((n) => <button key={n} type="button" className="chip" aria-pressed={sem === n} onClick={() => setSem(n)}>{n} semanas</button>)}</div></div>
        <p className="nota">Ese día sale en Hoy y la app compara el gasto de después con el de ahora.</p></>}
    </Ventana>
  );
}

function FichaAccion({ c, x, A, alCerrar, alCambiar }: { c: Catalogo; x: Accion; A: Apunte[]; alCerrar: () => void; alCambiar: () => void }) {
  const { puede } = useSesion();
  const [investigar, setInvestigar] = useState(false);
  const R = evaluar(c, A, x), h = hoy(), apunta = puede('almacen.movimiento.apuntar');
  async function cierra(estado: 'funciono' | 'no' | 'mas') {
    const { error } = await alm().from('acciones').update(estado === 'mas' ? { revisar: sumarDias(h, 28) } : { estado, resultado: { f: h, pd: R.pd, pct: R.pct } }).eq('id', x.id);
    if (error) return aviso(textoError(error.message));
    aviso(estado === 'mas' ? 'Se vuelve a comprobar en 4 semanas' : 'Guardado'); alCambiar();
  }
  async function borrar() {
    if (!confirm(`¿Borrar «${x.titulo}: ${x.causa}»?`)) return;
    const { error } = await alm().from('acciones').delete().eq('id', x.id);
    if (error) return aviso(textoError(error.message));
    aviso('Borrado'); alCambiar();
  }
  const F: Filtro = { t: x.titulo, ...x.filtro, d0: sumarDias(h, -27), d1: h, per: 'los últimos 28 días' } as Filtro;
  return (
    <Ventana titulo={x.titulo} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={() => setInvestigar(true)}>Investigar ahora</button>
      {apunta && x.estado === 'abierta' && <>
        <button type="button" className="boton sec" onClick={() => cierra('no')}>No ha funcionado</button>
        <button type="button" className="boton sec" onClick={() => cierra('mas')}>4 semanas más</button>
        <button type="button" className="boton" onClick={() => cierra('funciono')}>Ha funcionado</button></>}</>}>
      <dl className="cifras-ficha">
        <div><dt>Investigado</dt><dd>{fCorta(x.fecha)}{x.antes?.per ? ` · ${x.antes.per}` : ''}</dd></div>
        <div><dt>Causa</dt><dd>{x.causa}</dd></div>
        <div><dt>Acción</dt><dd>{x.accion ?? '—'}</dd></div>
        <div><dt>Se encarga</dt><dd>{x.responsable ?? '—'}</dd></div>
        {x.revisar && <div><dt>Comprobar</dt><dd>{fCorta(x.revisar)}</dd></div>}
        {x.resultado && <div><dt>Resultado</dt><dd>{x.estado === 'funciono' ? 'Ha funcionado' : x.estado === 'no' ? 'No ha funcionado' : '—'}{x.resultado.pct != null ? ` (${x.resultado.pct > 0 ? '+' : ''}${x.resultado.pct} %)` : ''}{x.resultado.f ? ` · ${fCorta(x.resultado.f)}` : ''}</dd></div>}
      </dl>
      {x.estado === 'abierta' && R.dias > 0 && <p className={`cuadre ${R.pct != null && R.pct >= 20 ? 'cuadre-mal' : R.pct != null && R.pct <= -20 ? 'cuadre-ok' : 'cuadre-ojo'}`}>
        Desde que se apuntó ({R.dias} días): {resultadoTxt(R.pct)}.{R.pend ? ' Aún no ha llegado la fecha de comprobar.' : ''}</p>}
      {puede('almacen.movimiento.corregir') && <button type="button" className="boton-texto" onClick={borrar}>Borrar</button>}
      {investigar && <Panel c={c} inicio={{ F }} alCerrar={() => setInvestigar(false)} />}
    </Ventana>
  );
}

/** El apartado: elegir qué investigar y las acciones en marcha. */
export function Investigar({ c }: { c: Catalogo; recargar: () => void }) {
  const { A } = useApuntes(c);
  const { L, cargar } = useAcciones(c);
  const [que, setQue] = useState<'maq' | 'art' | 'centro' | 'fam'>('maq');
  const [cual, setCual] = useState('');
  const [panel, setPanel] = useState<Filtro | null>(null);
  const [ficha, setFicha] = useState<Accion | null>(null);
  const h = hoy();
  const opciones = que === 'maq' ? c.maquinas.filter((m) => !m.baja).map((m) => ({ id: m.id, t: m.codigo }))
    : que === 'art' ? c.articulos.filter((a) => !a.baja).map((a) => ({ id: a.id, t: a.nombre }))
    : que === 'centro' ? c.centros.filter((x) => !x.baja).map((x) => ({ id: x.id, t: x.nombre }))
    : [...new Set((A ?? []).map((e) => e.fam))].map((f) => ({ id: f, t: f }));
  opciones.sort((a, b) => a.t.localeCompare(b.t, 'es', { numeric: true }));
  function abrir() {
    const o = opciones.find((x) => x.id === cual); if (!o) return aviso('Elige qué quieres investigar');
    const base = { t: o.t, d0: sumarDias(h, -89), d1: h, per: 'los últimos 90 días' };
    setPanel(que === 'maq' ? { ...base, maq: o.id } : que === 'art' ? { ...base, arts: [o.id] } : que === 'centro' ? { ...base, centro: o.id } : { ...base, fam: o.id });
  }
  const ab = (L ?? []).filter((x) => x.estado === 'abierta').sort((a, b) => (a.revisar ?? '').localeCompare(b.revisar ?? ''));
  const ce = (L ?? []).filter((x) => x.estado !== 'abierta').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const fila = (x: Accion) => (
    <button key={x.id} type="button" className={`fila ${x.estado === 'abierta' ? (x.revisar! <= h ? 'cuadre-mal' : 'cuadre-ojo') : x.estado === 'no' ? 'cuadre-mal' : ''}`} onClick={() => setFicha(x)}>
      <span className="fila-txt"><b>{x.titulo}</b><small>{[x.causa, x.accion ? `Acción: ${x.accion}` : null, x.estado === 'abierta' ? (x.revisar! <= h ? 'toca comprobar' : `comprobar el ${fCorta(x.revisar)}`)
        : x.estado === 'funciono' ? 'funcionó' : x.estado === 'no' ? 'no funcionó' : null].filter(Boolean).join(' · ')}</small></span>
      <span className="fila-cifra"><small>{fCorta(x.fecha)}</small></span></button>);
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>Mira lo apuntado (pistones, material y ejes al taller) de una máquina, un artículo, una nave o una familia, compáralo con lo normal y apunta la causa y qué se va a hacer. A las semanas, la app comprueba si ha funcionado.</p>
      <section className="tarjeta-seccion" aria-label="Qué investigar">
        <div className="chips" role="group" aria-label="Investigar por">
          {([['maq', 'Máquina'], ['art', 'Artículo'], ['centro', 'Nave'], ['fam', 'Familia']] as const).map(([k, t]) =>
            <button key={k} type="button" className="chip" aria-pressed={que === k} onClick={() => { setQue(k); setCual(''); }}>{t}</button>)}</div>
        <div className="fila-campos">
          <label className="campo"><span>Cuál</span><select value={cual} onChange={(e) => setCual(e.target.value)}><option value="">Elige…</option>
            {opciones.map((o) => <option key={o.id} value={o.id}>{o.t}</option>)}</select></label>
          <button type="button" className="boton" onClick={abrir}>Investigar</button></div>
      </section>
      <h3 className="titulo-ir">Acciones en marcha ({ab.length})</h3>
      {!L ? <p className="cargando" aria-busy="true">Cargando…</p> : ab.length ? <div className="lista">{ab.map(fila)}</div> : <p className="nota">No hay ninguna acción en marcha.</p>}
      {ce.length > 0 && <details className="plegable"><summary>Cerradas ({ce.length})</summary><div className="lista">{ce.slice(0, 30).map(fila)}</div></details>}
      <Cruces c={c} />
      {panel && <Panel c={c} inicio={{ F: panel }} alCerrar={() => { setPanel(null); cargar(); }} />}
      {ficha && A && <FichaAccion c={c} x={ficha} A={A} alCerrar={() => setFicha(null)} alCambiar={() => { setFicha(null); cargar(); }} />}
    </>
  );
}
export { porComprobar };
