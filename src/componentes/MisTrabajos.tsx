// «Mis trabajos» (como la vieja, comun/mis-trabajos.js; elegido por Cristian el 30/11): un tablero privado para apuntar tus cosas
// (tareas, ideas, mejoras de la app) en columnas Pendiente · En marcha · Esperando · Hecho. Es privado de verdad: la base de datos solo deja
// verlo y cambiarlo a su dueño (nucleo.mis_tareas). En Inicio, una tarjeta con las cifras y los 3 primeros; al tocarla, el tablero.
import { useCallback, useEffect, useState } from 'react';
import { nucleo } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from './basicos';

export interface Tarea { id: string; titulo: string; nota: string | null; app: string | null; col: Col; prio: number; limite: string | null; orden: number; hecho_en: string | null }
type Col = 'pend' | 'marcha' | 'espera' | 'hecho';
const COLS: [Col, string][] = [['pend', 'Pendiente'], ['marcha', 'En marcha'], ['espera', 'Esperando'], ['hecho', 'Hecho']];
const PRIO = ['Normal', 'Alta', 'Urgente'];
const hoyI = () => new Date().toLocaleDateString('sv-SE');
const fF = (f: string) => `${f.slice(8)}/${f.slice(5, 7)}`;
const vence = (t: Tarea) => t.col !== 'hecho' && !!t.limite && t.limite <= hoyI();
export const deCol = (L: Tarea[], c: Col) => L.filter((t) => t.col === c)
  .sort((a, b) => (c === 'hecho' ? String(b.hecho_en ?? '').localeCompare(String(a.hecho_en ?? '')) : b.prio - a.prio || a.orden - b.orden));

function useMisTareas() {
  const [L, setL] = useState<Tarea[] | null>(null);
  const cargar = useCallback(async () => {
    const { data, error } = await nucleo().from('mis_tareas').select('id, titulo, nota, app, col, prio, limite, orden, hecho_en').order('orden');
    setL(error ? [] : (data ?? []) as Tarea[]);
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  return { L, cargar };
}

/** La tarjeta de Inicio: cuántas hay en cada columna, las vencidas y las 3 primeras pendientes. */
export function TarjetaMisTrabajos() {
  const { puede } = useSesion();
  const { L, cargar } = useMisTareas();
  const [abierto, setAbierto] = useState(false);
  if (!L || (!L.length && !puede('nucleo.persona.ver'))) return null;
  const abiertas = L.filter((t) => t.col !== 'hecho'), venc = abiertas.filter(vence).length;
  const top = [...deCol(L, 'marcha'), ...deCol(L, 'pend')].slice(0, 3);
  return (
    <section className="tarjeta-seccion mis-trabajos" aria-label="Mis trabajos">
      <div className="col-hd"><h2 className="subtitulo" style={{ margin: 0 }}>Mis trabajos</h2>
        <button type="button" className="boton sec peq" onClick={() => setAbierto(true)}>{L.length ? 'Abrir' : '+ Apuntar'}</button></div>
      {L.length > 0 && <p className="nota" style={{ margin: '4px 0' }}>{COLS.filter(([c]) => c !== 'hecho').map(([c, t]) => `${t}: ${deCol(L, c).length}`).join(' · ')}{venc ? ` · ${venc} vencido${venc === 1 ? '' : 's'}` : ''}</p>}
      {top.length > 0 && <ul className="lista-simple">{top.map((t) => <li key={t.id}>{t.titulo}{t.limite ? <small className={vence(t) ? 'error' : 'suave'}> · {vence(t) ? (t.limite < hoyI() ? 'Vencido' : 'Hoy') : fF(t.limite)}</small> : null}</li>)}</ul>}
      {!L.length && <p className="nota" style={{ margin: 0 }}>Tu tablero privado para apuntar tus cosas: solo lo ves tú.</p>}
      {abierto && <Tablero L={L} recargar={cargar} alCerrar={() => setAbierto(false)} />}
    </section>
  );
}

/** El tablero: las 4 columnas, con ‹ › para mover, tocar para cambiar y «+ Añadir». */
function Tablero({ L, recargar, alCerrar }: { L: Tarea[]; recargar: () => void; alCerrar: () => void }) {
  const { empresa } = useSesion();
  const [editar, setEditar] = useState<Tarea | 'nueva' | null>(null);
  async function mover(t: Tarea, c: Col) {
    const D = deCol(L, c);
    const { error } = await nucleo().from('mis_tareas').update({ col: c, orden: (D.length ? Math.max(...D.map((x) => x.orden)) : Date.now() / 1000) + 1,
      hecho_en: c === 'hecho' ? new Date().toISOString() : null, actualizado: new Date().toISOString() }).eq('id', t.id);
    if (error) return aviso('No se pudo guardar');
    recargar();
  }
  return (
    <Ventana titulo="Mis trabajos" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cerrar</button>
      <button type="button" className="boton" onClick={() => setEditar('nueva')}>+ Añadir</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>Solo lo ves tú (ni el administrador).</p>
      <div className="mis-cols">{COLS.map(([c, nom], i) => { const D = deCol(L, c);
        return <section key={c} className="mis-col" aria-label={nom}><h3 className="subtitulo">{nom} ({D.length})</h3>
          {!D.length ? <p className="nota">Nada.</p> : <div className="lista compacta">{D.map((t) => <div key={t.id} className="fila">
            <button type="button" className="enlace fila-txt" style={{ textAlign: 'left' }} onClick={() => setEditar(t)}><b>{t.titulo}</b>
              <small>{[t.app, t.prio ? PRIO[t.prio] : null, t.limite ? (vence(t) ? (t.limite < hoyI() ? 'Vencido' : 'Hoy') : fF(t.limite)) : null].filter(Boolean).join(' · ')}</small></button>
            <span className="botones-eleccion">
              {i > 0 && <button type="button" className="boton sec peq" aria-label={`«${t.titulo}» a ${COLS[i - 1][1]}`} onClick={() => void mover(t, COLS[i - 1][0])}>‹</button>}
              {i < COLS.length - 1 && <button type="button" className="boton sec peq" aria-label={`«${t.titulo}» a ${COLS[i + 1][1]}`} onClick={() => void mover(t, COLS[i + 1][0])}>›</button>}</span>
          </div>)}</div>}</section>; })}</div>
      {editar && <EditarTarea t={editar === 'nueva' ? null : editar} empresa={empresa?.id ?? null} alCerrar={() => setEditar(null)} alGuardar={() => { setEditar(null); recargar(); }} />}
    </Ventana>
  );
}

function EditarTarea({ t, empresa, alCerrar, alGuardar }: { t: Tarea | null; empresa: string | null; alCerrar: () => void; alGuardar: () => void }) {
  const [v, setV] = useState({ titulo: t?.titulo ?? '', nota: t?.nota ?? '', app: t?.app ?? '', prio: t?.prio ?? 0, limite: t?.limite ?? '' });
  const [error, setError] = useState<string | null>(null);
  async function guardar() {
    if (!v.titulo.trim()) return setError('Escribe qué es.');
    const fila = { titulo: v.titulo.trim().slice(0, 200), nota: v.nota.trim() || null, app: v.app.trim() || null, prio: v.prio, limite: v.limite || null, actualizado: new Date().toISOString() };
    const { error: e } = t ? await nucleo().from('mis_tareas').update(fila).eq('id', t.id) : await nucleo().from('mis_tareas').insert({ ...fila, empresa_id: empresa, col: 'pend', orden: Date.now() / 1000 });
    if (e) return setError('No se pudo guardar.');
    aviso(t ? 'Cambiado' : 'Apuntado'); alGuardar();
  }
  async function borrar() {
    if (!t || !confirm(`¿Borrar «${t.titulo}»?`)) return;
    const { error: e } = await nucleo().from('mis_tareas').delete().eq('id', t.id);
    if (e) return setError('No se pudo borrar.');
    aviso('Borrado'); alGuardar();
  }
  return (
    <Ventana titulo={t ? 'Cambiar' : 'Nuevo'} alCerrar={alCerrar} pie={<>{t && <button type="button" className="boton sec" onClick={() => void borrar()}>Borrar</button>}
      <button type="button" className="boton" onClick={() => void guardar()}>Guardar</button></>}>
      <label className="campo"><span>Qué</span><input value={v.titulo} maxLength={200} onChange={(e) => setV({ ...v, titulo: e.target.value })} /></label>
      <label className="campo"><span>Notas</span><textarea rows={3} maxLength={2000} value={v.nota} onChange={(e) => setV({ ...v, nota: e.target.value })} /></label>
      <div className="fila-campos">
        <label className="campo"><span>De qué parte</span><input value={v.app} maxLength={40} placeholder="Coladas, Almacén…" onChange={(e) => setV({ ...v, app: e.target.value })} /></label>
        <label className="campo"><span>Prioridad</span><select value={v.prio} onChange={(e) => setV({ ...v, prio: Number(e.target.value) })}>{PRIO.map((p, i) => <option key={p} value={i}>{p}</option>)}</select></label>
        <label className="campo"><span>Para cuándo</span><input type="date" value={v.limite} onChange={(e) => setV({ ...v, limite: e.target.value })} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}
