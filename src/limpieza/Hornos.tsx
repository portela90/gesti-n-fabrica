// Limpieza → hornos (decidido por Cristian el 29/11, «lo justo para el cambio»; como los hornos de la Limpieza vieja):
//  · «Horno» en Mi día: qué horno, qué se ha hecho (vaciado o el cambio de un grupo de piezas: cono, tolva, dosificador…), por qué,
//    qué piezas y cuántas (salen marcadas las de siempre), cuándo y cuánto ha llevado. Va por la cola sin red. Las piezas se descuentan
//    del almacén (por el núcleo).
//  · Apartado «Hornos» (quien prepara Limpieza): qué máquinas son hornos, a qué máquina de la Fábrica va su gasto, sus piezas por grupos y
//    los motivos. Todo son filas: nada de la planta en el código.
//  · La ficha del horno con QR, «toca vaciar» y el gasto en €: después del cambio.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { nucleo, supabase } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { encolar } from './cola';

const limp = () => supabase.schema('limpieza');
export interface Horno { id: string; activo_id: string; maquina: string | null; codigo: string }
export interface Pieza { id: string; horno_id: string; grupo: string; articulo_id: string; cantidad: number; marcada: boolean; orden: number; nombre: string; unidad: string }
export interface Motivo { id: string; texto: string; codigo: string; orden: number; baja: string | null }
interface Datos { hornos: Horno[]; piezas: Pieza[]; motivos: Motivo[] }
const leer = (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const guardar = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const OPCIONES_MIN = [5, 10, 15, 20, 30, 45, 60, 90];
export const hechoDe = (g: string) => `Cambio de ${g.charAt(0).toLowerCase()}${g.slice(1)}`;

/** Hornos, piezas y motivos (se guardan en el móvil para cuando no hay red). */
export function useHornos() {
  const { empresa } = useSesion();
  const clave = `limpieza.hornos.${empresa?.id}`;
  const [D, setD] = useState<Datos | null>(() => leer(clave));
  const cargar = useCallback(async () => {
    if (!empresa) return;
    const [h, p, m, a, ar] = await Promise.all([
      limp().from('hornos').select('id, activo_id, maquina').eq('empresa_id', empresa.id),
      limp().from('horno_piezas').select('id, horno_id, grupo, articulo_id, cantidad, marcada, orden').eq('empresa_id', empresa.id).order('orden'),
      limp().from('horno_motivos').select('id, texto, codigo, orden, baja').eq('empresa_id', empresa.id).order('orden'),
      nucleo().from('activos').select('id, codigo').eq('empresa_id', empresa.id),
      nucleo().rpc('articulos_para_consumo', { p_empresa: empresa.id }),
    ]);
    if (h.error || p.error || m.error) return;
    const cod = new Map(((a.data ?? []) as { id: string; codigo: string }[]).map((x) => [x.id, x.codigo]));
    const art = new Map(((ar.data ?? []) as { id: string; nombre: string; unidad: string }[]).map((x) => [x.id, x]));
    const d: Datos = {
      hornos: ((h.data ?? []) as Omit<Horno, 'codigo'>[]).map((x) => ({ ...x, codigo: cod.get(x.activo_id) ?? '?' })).sort((x, y) => x.codigo.localeCompare(y.codigo, 'es', { numeric: true })),
      piezas: ((p.data ?? []) as Omit<Pieza, 'nombre' | 'unidad'>[]).map((x) => ({ ...x, cantidad: Number(x.cantidad), nombre: art.get(x.articulo_id)?.nombre ?? '?', unidad: art.get(x.articulo_id)?.unidad ?? '' })),
      motivos: (m.data ?? []) as Motivo[],
    };
    setD(d); guardar(clave, d);
  }, [empresa, clave]);
  useEffect(() => { cargar(); }, [cargar]);
  return { D, cargar };
}
const gruposDe = (D: Datos, horno: string) => [...new Set(D.piezas.filter((p) => p.horno_id === horno).sort((a, b) => a.orden - b.orden).map((p) => p.grupo))];

/** Registrar en un horno: vaciado y cambios de piezas. */
export function RegistrarHorno({ alCerrar, alGuardar, hornoInicial = '' }: { alCerrar: () => void; alGuardar: () => void; hornoInicial?: string }) {
  const { empresa } = useSesion();
  const { D } = useHornos();
  const hoy = new Date().toLocaleDateString('sv-SE');
  const [horno, setHorno] = useState(hornoInicial);
  const [vaciado, setVaciado] = useState(false);
  const [grupos, setGrupos] = useState<string[]>([]);
  const [cant, setCant] = useState<Record<string, string>>({});   // pieza → cantidad ('' = no se cambia)
  const [motivo, setMotivo] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [minutos, setMinutos] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const piezas = useMemo(() => (D ? D.piezas.filter((p) => p.horno_id === horno && grupos.includes(p.grupo)) : []), [D, horno, grupos]);
  if (!D) return <Ventana titulo="Horno" alCerrar={alCerrar}><p className="cargando" aria-busy="true">Cargando…</p></Ventana>;
  const G = horno ? gruposDe(D, horno) : [];
  function tocaGrupo(g: string) {
    const on = !grupos.includes(g);
    setGrupos((l) => (on ? [...l, g] : l.filter((x) => x !== g)));
    setCant((c) => { const n = { ...c }; D!.piezas.filter((p) => p.horno_id === horno && p.grupo === g).forEach((p) => { n[p.id] = on && p.marcada ? String(p.cantidad) : ''; }); return n; });
  }
  function registrar() {
    setError(null);
    const h = D!.hornos.find((x) => x.id === horno);
    if (!h) return setError('Elige el horno.');
    if (!vaciado && !grupos.length) return setError('Marca qué se ha hecho.');
    const pz = piezas.filter((p) => (cant[p.id] ?? '').trim() !== '').map((p) => ({ articulo_id: p.articulo_id, cantidad: Number(cant[p.id].replace(',', '.')), grupo: p.grupo }));
    if (pz.some((p) => !(p.cantidad > 0 && p.cantidad <= 50))) return setError('Las cantidades tienen que ser entre 1 y 50.');
    const sinPieza = grupos.filter((g) => !pz.some((p) => p.grupo === g));
    if (sinPieza.length) return setError(`Marca qué se ha cambiado en ${sinPieza.join(', ')}.`);
    if (grupos.length && !motivo) return setError('Elige por qué se ha cambiado.');
    const min = parseInt(minutos, 10);
    if (!(min >= 1 && min <= 720)) return setError('Di cuánto ha llevado.');
    const hecho = [vaciado ? 'Vaciado' : null, ...grupos.map(hechoDe)].filter(Boolean).join(' + ');
    void encolar({ tipo: 'rpc', fn: 'registrar_horno', trabajo: '', texto: `${hecho} · ${h.codigo}`, args: {
      p_id: crypto.randomUUID(), p_empresa: empresa!.id, p_horno: h.id, p_hecho: hecho, p_fecha: fecha === hoy ? null : fecha, p_motivo: grupos.length ? motivo : null,
      p_nota: nota.trim() || null, p_minutos: min, p_piezas: pz, p_cuando: new Date().toISOString() } });
    aviso(`${hecho} apuntado en ${h.codigo}`); alGuardar();
  }
  return (
    <Ventana titulo={`Apuntar en ${D.hornos.find((x) => x.id === horno)?.codigo ?? 'un horno'}`} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" onClick={registrar}>Guardar</button></>}>
      {!D.hornos.length ? <p className="nota">Todavía no hay hornos puestos (los pone quien prepara Limpieza en «Hornos»).</p> : <>
        <label className="campo"><span>Qué horno</span><select aria-label="Qué horno" value={horno} onChange={(e) => { setHorno(e.target.value); setGrupos([]); setCant({}); }}>
          <option value="">Elige…</option>{D.hornos.map((h) => <option key={h.id} value={h.id}>{h.codigo}</option>)}</select></label>
        {horno && <div className="campo"><span>Qué se ha hecho (marca todo)</span><div className="chips" role="group" aria-label="Qué se ha hecho">
          <button type="button" className="chip" aria-pressed={vaciado} onClick={() => setVaciado((x) => !x)}>Vaciado</button>
          {G.map((g) => <button key={g} type="button" className="chip" aria-pressed={grupos.includes(g)} onClick={() => tocaGrupo(g)}>{hechoDe(g)}</button>)}</div></div>}
        {grupos.length > 0 && <>
          <div className="campo"><span>¿Por qué se ha cambiado?</span><div className="chips" role="group" aria-label="Por qué">
            {D.motivos.filter((m) => !m.baja).map((m) => <button key={m.id} type="button" className="chip" aria-pressed={motivo === m.texto} onClick={() => setMotivo(m.texto)}>{m.texto}</button>)}</div></div>
          {grupos.map((g) => <section key={g} aria-label={`Piezas: ${g}`}><h3 className="subtitulo">{g}</h3>
            {piezas.filter((p) => p.grupo === g).map((p) => <div key={p.id} className="fila check">
              <input type="checkbox" className="casilla" aria-label={p.nombre} checked={(cant[p.id] ?? '') !== ''} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.checked ? String(p.cantidad) : '' }))} />
              <span className="fila-txt">{p.nombre}</span>
              {(cant[p.id] ?? '') !== '' && <input aria-label={`Cuántos ${p.nombre}`} inputMode="numeric" style={{ width: 64 }} value={cant[p.id]} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.value }))} />}
            </div>)}</section>)}
        </>}
        <div className="filtros">
          <label className="campo"><span>Qué día</span><input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} /></label>
        </div>
        <div className="campo"><span>Cuánto ha llevado</span><div className="opciones-min" role="group" aria-label="Minutos">
          {OPCIONES_MIN.map((m) => <button key={m} type="button" aria-pressed={minutos === String(m)} onClick={() => setMinutos(String(m))}>{m} min</button>)}</div></div>
        <label className="campo"><span>Nota (opcional)</span><input maxLength={1000} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

const fecha = (t: string | null) => (t ? new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' }) : '');
interface Registro { id: string; fin: string; titulo: string; accion: string | null; motivo: string | null; nota: string | null; minutos: number | null; quien: string | null;
  piezas: { nombre: string; cantidad: number }[] | null }

/** La lista de hornos (Mi día → «Horno»): lo último hecho en cada uno; al tocarlo, su ficha. */
export function ElegirHorno({ alCerrar, alGuardar }: { alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const { D } = useHornos();
  const [ult, setUlt] = useState<Map<string, { fin: string; que: string; quien: string | null }>>(new Map());
  const [buscar, setBuscar] = useState('');
  const [ficha, setFicha] = useState<string | null>(null);
  useEffect(() => {
    if (!empresa) return;
    limp().rpc('hornos_ultimo', { p_empresa: empresa.id }).then(({ data }) =>
      setUlt(new Map(((data ?? []) as { horno_id: string; fin: string; que: string; quien: string | null }[]).map((x) => [x.horno_id, x]))));
  }, [empresa]);
  if (ficha) return <FichaHorno horno={ficha} alVolver={() => setFicha(null)} alGuardar={alGuardar} />;
  const L = (D?.hornos ?? []).filter((h) => h.codigo.toLowerCase().includes(buscar.trim().toLowerCase()));
  return (
    <Ventana titulo="Hornos" alCerrar={alCerrar}>
      {!D ? <p className="cargando" aria-busy="true">Cargando…</p> : !D.hornos.length ? <p className="nota">Todavía no hay hornos puestos (los pone quien prepara Limpieza en «Hornos»).</p> : <>
        <label className="campo"><span>Buscar</span><input value={buscar} inputMode="search" placeholder="Por ejemplo F29" onChange={(e) => setBuscar(e.target.value)} /></label>
        <div className="lista">{L.map((h) => { const u = ult.get(h.id);
          return <button key={h.id} type="button" className="fila" onClick={() => setFicha(h.id)}>
            <span className="fila-txt"><b>{h.codigo}</b><small>{u ? `Último: ${u.que.replace(/ · .*$/, '')} el ${fecha(u.fin)}${u.quien ? ` (${u.quien.split(' ')[0]})` : ''}` : 'Sin nada apuntado'}</small></span>
            <span className="fila-flecha" aria-hidden="true">›</span></button>; })}</div>
        {!L.length && <p className="nota">Ningún horno con «{buscar}».</p>}</>}
    </Ventana>
  );
}

/** La ficha de un horno: lo último de cada cosa, su historial y «Apuntar en este horno». */
export function FichaHorno({ horno, alVolver, alGuardar }: { horno: string; alVolver: () => void; alGuardar: () => void }) {
  const { D } = useHornos();
  const [H, setH] = useState<{ codigo: string; maquina: string | null; historial: Registro[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apuntar, setApuntar] = useState(false);
  const [todo, setTodo] = useState(false);
  useEffect(() => {
    limp().rpc('horno_ficha', { p_horno: horno }).then(({ data, error: e }) => { if (e) setError('No se ha podido abrir la ficha (¿sin conexión?).'); else setH(data as typeof H); });
  }, [horno]);
  if (apuntar) return <RegistrarHorno hornoInicial={horno} alCerrar={() => setApuntar(false)} alGuardar={alGuardar} />;
  const cosas = ['Limpieza', 'Vaciado', ...(D ? gruposDe(D, horno).map(hechoDe) : [])];
  const hechoEn = (r: Registro) => (r.accion ? r.accion.split(' + ') : ['Limpieza']);
  const ultimo = (c: string) => H?.historial.find((r) => hechoEn(r).includes(c));
  const lista = H ? (todo ? H.historial : H.historial.slice(0, 15)) : [];
  return (
    <Ventana titulo={`Horno ${H?.codigo ?? D?.hornos.find((x) => x.id === horno)?.codigo ?? ''}`} alCerrar={alVolver} pie={<>
      <button type="button" className="boton sec" onClick={alVolver}>‹ Hornos</button>
      <button type="button" className="boton" onClick={() => setApuntar(true)}>Apuntar en este horno</button></>}>
      {error ? <p className="error" role="alert">{error}</p> : !H ? <p className="cargando" aria-busy="true">Cargando…</p> : <>
        {H.maquina && <p className="nota" style={{ marginTop: 0 }}>Es el horno de la {H.maquina}.</p>}
        <section aria-label="Lo último"><h3 className="subtitulo" style={{ marginTop: 0 }}>Lo último</h3>
          <div className="lista">{cosas.map((c) => { const r = ultimo(c);
            return <div key={c} className="fila"><span className="fila-txt"><b>{c}</b>
              <small>{r ? [fecha(r.fin), r.quien, r.motivo ? `motivo: ${r.motivo}` : null].filter(Boolean).join(' · ') : 'Nunca (desde que hay datos)'}</small></span></div>; })}</div></section>
        <section aria-label="Historial"><h3 className="subtitulo">Historial</h3>
          {!H.historial.length ? <p className="nota">Todavía no hay nada apuntado en este horno.</p> :
            <div className="lista">{lista.map((r) => <div key={r.id} className="fila"><span className="fila-txt">
              <b>{fecha(r.fin)} · {r.accion ?? r.titulo}</b>
              <small>{[r.quien, r.motivo, r.piezas?.length ? r.piezas.map((p) => `${p.cantidad > 1 ? `${p.cantidad} × ` : ''}${p.nombre}`).join(', ') : null, r.nota].filter(Boolean).join(' · ')}</small></span></div>)}</div>}
          {H.historial.length > 15 && !todo && <button type="button" className="boton sec peq" onClick={() => setTodo(true)}>Ver todo ({H.historial.length})</button>}
        </section></>}
    </Ventana>
  );
}

/** Apartado «Hornos»: los hornos, sus piezas por grupos y los motivos. */
export function Hornos() {
  const { empresa, puede } = useSesion();
  const edita = puede('limpieza.plan.editar');
  const { D, cargar } = useHornos();
  const [activos, setActivos] = useState<{ id: string; codigo: string }[]>([]);
  const [articulos, setArticulos] = useState<{ id: string; nombre: string }[]>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState('');
  const [pz, setPz] = useState({ grupo: '', articulo: '', cantidad: '1', marcada: true });
  const [mot, setMot] = useState({ texto: '', codigo: '' });
  useEffect(() => {
    if (!empresa) return;
    nucleo().from('activos').select('id, codigo').eq('empresa_id', empresa.id).is('baja', null).order('codigo').then(({ data }) => setActivos((data ?? []) as { id: string; codigo: string }[]));
    nucleo().rpc('articulos_para_consumo', { p_empresa: empresa.id }).then(({ data }) => setArticulos((data ?? []) as { id: string; nombre: string }[]));
  }, [empresa]);
  if (!D) return <p className="cargando" aria-busy="true">Cargando…</p>;
  const hecho = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => { const { error } = await p; if (error) { aviso(`No se ha podido guardar: ${error.message}`); return false; } aviso(ok); await cargar(); return true; };
  const todosGrupos = [...new Set(D.piezas.map((p) => p.grupo))];
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>Los hornos en los que se apuntan vaciados y cambios (desde Mi día → «Horno»). Lo que lleva cada uno, por grupos: al apuntar el cambio de un grupo salen marcadas sus piezas «de siempre» y se descuentan del almacén.</p>
      {edita && <div className="fila-campos">
        <label className="campo"><span>Añadir un horno</span><select aria-label="Añadir un horno" value={nuevo} onChange={(e) => setNuevo(e.target.value)}><option value="">Elige la máquina…</option>
          {activos.filter((a) => !D.hornos.some((h) => h.activo_id === a.id)).map((a) => <option key={a.id} value={a.id}>{a.codigo}</option>)}</select></label>
        <button type="button" className="boton peq" disabled={!nuevo} onClick={async () => {
          const cod = activos.find((a) => a.id === nuevo)?.codigo ?? '';
          if (await hecho(limp().from('hornos').insert({ empresa_id: empresa!.id, activo_id: nuevo, maquina: cod.replace(/^H-/, '') || null }), 'Horno añadido')) setNuevo('');
        }}>Añadir</button></div>}
      <div className="lista">{D.hornos.map((h) => {
        const P = D.piezas.filter((p) => p.horno_id === h.id), gs = gruposDe(D, h.id);
        return <div key={h.id}>
          <button type="button" className="fila" onClick={() => setAbierto(abierto === h.id ? null : h.id)}>
            <span className="fila-txt"><b>{h.codigo}</b><small>{gs.length ? gs.join(' · ') : 'Sin piezas (solo vaciados)'}{h.maquina ? ` · gasto a la ${h.maquina}` : ''}</small></span>
            <span className="fila-flecha" aria-hidden="true">{abierto === h.id ? '▾' : '›'}</span></button>
          {abierto === h.id && <section className="tarjeta-seccion" aria-label={`Piezas de ${h.codigo}`}>
            <button type="button" className="boton sec peq" onClick={() => setFicha(h.id)}>Ver su ficha</button>
            {edita && <label className="campo"><span>Su gasto va a la máquina de la Fábrica</span><input defaultValue={h.maquina ?? ''} maxLength={60}
              onBlur={(e) => { if (e.target.value.trim() !== (h.maquina ?? '')) void hecho(limp().from('hornos').update({ maquina: e.target.value.trim() || null }).eq('id', h.id), 'Guardado'); }} /></label>}
            {gs.map((g) => <div key={g}><b>{g}</b>
              {P.filter((p) => p.grupo === g).map((p) => <div key={p.id} className="fila"><span className="fila-txt">{p.nombre}<small>{p.cantidad} {p.unidad}{p.marcada ? ' · sale marcada' : ' · se elige'}</small></span>
                {edita && <button type="button" className="enlace" onClick={() => hecho(limp().from('horno_piezas').delete().eq('id', p.id), 'Pieza quitada')}>Quitar</button>}</div>)}</div>)}
            {edita && <div className="fila-campos">
              <label className="campo"><span>Grupo</span><input list="grupos-horno" value={pz.grupo} placeholder="Cono, Tolva…" onChange={(e) => setPz({ ...pz, grupo: e.target.value })} />
                <datalist id="grupos-horno">{todosGrupos.map((g) => <option key={g} value={g} />)}</datalist></label>
              <label className="campo"><span>Pieza</span><select aria-label="Pieza" value={pz.articulo} onChange={(e) => setPz({ ...pz, articulo: e.target.value })}><option value="">Elige…</option>
                {articulos.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
              <label className="campo"><span>Cuántas</span><input inputMode="numeric" value={pz.cantidad} onChange={(e) => setPz({ ...pz, cantidad: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={pz.marcada} onChange={(e) => setPz({ ...pz, marcada: e.target.checked })} />Sale marcada</label>
              <button type="button" className="boton peq" disabled={!pz.grupo.trim() || !pz.articulo} onClick={async () => {
                if (await hecho(limp().from('horno_piezas').insert({ empresa_id: empresa!.id, horno_id: h.id, grupo: pz.grupo.trim(), articulo_id: pz.articulo, cantidad: Number(pz.cantidad) || 1,
                  marcada: pz.marcada, orden: P.length + 1 }), 'Pieza añadida')) setPz({ grupo: pz.grupo, articulo: '', cantidad: '1', marcada: true });
              }}>Añadir pieza</button></div>}
          </section>}
        </div>;
      })}</div>
      {ficha && <FichaHorno horno={ficha} alVolver={() => setFicha(null)} alGuardar={() => setFicha(null)} />}
      <section className="tarjeta-seccion" aria-label="Motivos de un cambio">
        <h2 className="titulo-ir">Motivos de un cambio</h2>
        <p className="nota">El código es lo que ve el almacén (para las averías): ATASCO, ROTURA, FALLO, FUGA, DESGASTE, PREVENTIVO u OTRO.</p>
        {D.motivos.map((m) => <div key={m.id} className="fila"><span className="fila-txt">{m.texto}<small>{m.codigo}{m.baja ? ' · de baja' : ''}</small></span>
          {edita && <button type="button" className="enlace" onClick={() => hecho(limp().from('horno_motivos').update({ baja: m.baja ? null : new Date().toISOString() }).eq('id', m.id), m.baja ? 'Recuperado' : 'Dado de baja')}>{m.baja ? 'Recuperar' : 'Dar de baja'}</button>}</div>)}
        {edita && <div className="fila-campos">
          <label className="campo"><span>Motivo</span><input value={mot.texto} maxLength={80} onChange={(e) => setMot({ ...mot, texto: e.target.value })} /></label>
          <label className="campo"><span>Código</span><input value={mot.codigo} maxLength={30} onChange={(e) => setMot({ ...mot, codigo: e.target.value.toUpperCase() })} /></label>
          <button type="button" className="boton peq" disabled={!mot.texto.trim() || !mot.codigo.trim()} onClick={async () => {
            if (await hecho(limp().from('horno_motivos').insert({ empresa_id: empresa!.id, texto: mot.texto.trim(), codigo: mot.codigo.trim(), orden: D.motivos.length + 1 }), 'Motivo añadido')) setMot({ texto: '', codigo: '' });
          }}>Añadir motivo</button></div>}
      </section>
    </>
  );
}
