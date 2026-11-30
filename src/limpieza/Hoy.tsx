// «Hoy del equipo» (administrador y encargado): todos los trabajos del día, por persona, y repartirlos.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alVaciarse } from './cola';
import { durTxt, FilaTrabajo, hoy, limp, NuevoTrabajo, textoError, TrabajoAbierto, type Trabajo } from './MiDia';
import { useListas, type Opcion } from './listas';
import { WhatsAppDia, WhatsAppTrabajo } from './WhatsApp';
import { Actividad } from './Actividad';
import { AceitesDia } from './AceitesDia';
import { QuienTrabaja, Sustitutos } from './Reparto';
import { Tabla, useOrdenador } from '../componentes/Tabla';
import { PidenQuedarse } from './Quedarse';

export function Hoy() {
  const ordenador = useOrdenador();
  const { empresa, puede } = useSesion();
  const reparte = puede('limpieza.trabajo.repartir');
  const listas = useListas();
  // si soy responsable de un equipo (Encargado hornos), solo reparto a mi gente
  const [miEquipo, setMiEquipo] = useState<string[] | null | undefined>(undefined);
  useEffect(() => { limp().rpc('mi_equipo', { p_empresa: empresa!.id }).then(({ data }) => setMiEquipo((data as string[] | null) ?? null)); }, [empresa]);
  const conEquipo = !!miEquipo;
  const gente = conEquipo ? listas.personas.filter((p) => miEquipo!.includes(p.id)) : listas.personas;
  // «Ver el día» desde la Semana: el día y la persona
  const [ir] = useState<{ fecha?: string; persona?: string }>(() => { try { const v = JSON.parse(sessionStorage.getItem('limpieza.hoy.ir') ?? '{}'); sessionStorage.removeItem('limpieza.hoy.ir'); return v; } catch { return {}; } });
  const [fecha, setFecha] = useState(ir.fecha ?? hoy());
  const [fPersona, setFPersona] = useState(ir.persona ?? '');
  const [fEstado, setFEstado] = useState('');
  const [fTipo, setFTipo] = useState('');
  const [lista, setLista] = useState<Trabajo[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [repartiendo, setRepartiendo] = useState<Trabajo | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [terminarYa, setTerminarYa] = useState(false);
  const [sustitutos, setSustitutos] = useState(false);
  const [wa, setWa] = useState(false);
  const [waT, setWaT] = useState<Trabajo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    const { data, error } = await limp().rpc('mi_dia', { p_empresa: empresa!.id, p_fecha: fecha });
    if (error) { aviso(textoError(error.message)); setLista((l) => l ?? []); return; }
    setLista(data as Trabajo[]);
  }, [empresa, fecha]);
  useEffect(() => { setLista(null); cargar(); alVaciarse(cargar); return () => alVaciarse(null); }, [cargar]);
  const cambiar = (id: string, c: Partial<Trabajo>) => setLista((l) => (l ?? []).map((t) => (t.id === id ? { ...t, ...c } : t)));
  const nombre = (l: Opcion[], id: string | null) => l.find((x) => x.id === id)?.nombre ?? '';

  // filtros (como la vieja): persona, estado y tipo
  const cumple = (t: Trabajo) => (!fPersona || (fPersona === '*sin' ? !t.todo_equipo && !t.asignados.length : t.asignados.includes(fPersona)))
    && (!fEstado || (fEstado === 'pend' ? t.estado === 'pendiente' : fEstado === 'curso' ? t.estado === 'en_curso' || t.estado === 'pausado' : t.estado === 'hecho'))
    && (!fTipo || (fTipo === 'fija' ? t.clase === 'fija' : fTipo === 'habitual' ? t.clase === 'habitual' : fTipo === 'urg' ? !!t.urgente
      : fTipo === 'trab' ? t.clase !== 'fija' && !!t.abierto_por && t.nombres.includes(t.abierto_por) : t.clase !== 'fija' && !!t.abierto_por && !t.nombres.includes(t.abierto_por)));
  const vista = (lista ?? []).filter(cumple);
  const filtrando = !!(fPersona || fEstado || fTipo);
  // grupos: sin asignar, todo un equipo, y cada persona (un trabajo de varios sale con cada uno)
  const grupos = useMemo(() => {
    const g = new Map<string, Trabajo[]>();
    const pon = (k: string, t: Trabajo) => g.set(k, [...(g.get(k) ?? []), t]);
    vista.forEach((t) => {
      if (t.todo_equipo) pon(`Todo el equipo ${nombre(listas.equipos, t.equipo_id)}`.trim(), t);
      else if (!t.asignados.length) pon('Sin asignar', t);
      else t.asignados.forEach((p) => pon(nombre(listas.personas, p) || 'Alguien', t));
    });
    return [...g.entries()].sort(([a], [b]) => (a === 'Sin asignar' ? -1 : b === 'Sin asignar' ? 1 : a.localeCompare(b, 'es')));
  }, [lista, listas, fPersona, fEstado, fTipo]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = (lista ?? []).find((x) => x.id === abierto) ?? null;
  const total = lista?.length ?? 0, hechos = (lista ?? []).filter((x) => x.estado === 'hecho').length;
  const sinAsignar = (lista ?? []).filter((x) => x.estado !== 'hecho' && !x.todo_equipo && !x.asignados.length).length;
  const manana = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE');
  async function repartirQueda() {
    setOcupado(true);
    const { data, error } = await limp().rpc('repartir_lo_que_queda', { p_empresa: empresa!.id, p_fecha: fecha });
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    aviso(data ? `Repartidos ${data}` : 'No había nadie libre para repartir: mira quién entra en el reparto en «Personas».');
    cargar();
  }

  return (
    <>
      <div className="filtros">
        <label className="campo"><span>Día</span><input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} /></label>
      </div>
      <PidenQuedarse fecha={fecha} />
      <ProblemasRepetidos />
      {lista && total > 0 && <dl className="cifras-ficha">
        <div><dt>Total</dt><dd>{total}</dd></div>
        <div><dt>Por hacer</dt><dd>{(lista ?? []).filter((x) => x.estado === 'pendiente').length}</dd></div>
        <div><dt>En curso</dt><dd>{(lista ?? []).filter((x) => x.estado === 'en_curso' || x.estado === 'pausado').length}</dd></div>
        <div><dt>Hechas</dt><dd>{hechos}</dd></div>
      </dl>}
      <QuienTrabaja fecha={fecha} />
      {lista && total > 0 && <div className="filtros filtros-hoy">
        <label className="campo"><span>Persona</span><select value={fPersona} onChange={(e) => setFPersona(e.target.value)}><option value="">Todas</option><option value="*sin">Sin asignar</option>
          {gente.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Estado</span><select value={fEstado} onChange={(e) => setFEstado(e.target.value)}><option value="">Todos</option>
          <option value="pend">Por hacer</option><option value="curso">En curso</option><option value="hecho">Hechas</option></select></label>
        <label className="campo"><span>Tipo</span><select value={fTipo} onChange={(e) => setFTipo(e.target.value)}><option value="">Todos</option>
          <option value="fija">Fijas</option><option value="habitual">Habituales</option><option value="trab">Abiertas por trabajadores</option>
          <option value="jefe">Puestas por el jefe</option><option value="urg">Urgentes</option></select></label>
      </div>}
      {filtrando && <p className="nota" style={{ marginTop: 0 }}>Mostrando {vista.length} de {total} · <button type="button" className="enlace" onClick={() => { setFPersona(''); setFEstado(''); setFTipo(''); }}>Quitar filtros</button></p>}
      {reparte && !conEquipo && miEquipo !== undefined && (
        <div className="acciones-cal" style={{ marginTop: 0, marginBottom: 12 }}>
          {sinAsignar > 0 && (fecha === hoy() || fecha === manana) &&
            <button type="button" className="boton" disabled={ocupado} onClick={repartirQueda}>Repartir lo que queda ({sinAsignar})</button>}
          <button type="button" className="boton sec" onClick={() => setSustitutos(true)}>Faltas y sustitutos</button>
          {lista && lista.some((x) => x.estado !== 'hecho') && <button type="button" className="boton sec" onClick={() => setWa(true)}>WhatsApp</button>}
        </div>)}
      {lista === null ? <p className="nota">Cargando…</p> : !total ? <div className="vacio"><p>No hay trabajos este día.</p></div>
        : !vista.length ? <p className="nota">Ningún trabajo con esos filtros.</p>
        : ordenador ? (
          <Tabla filas={vista} clave={(x) => x.id} alAbrir={(x) => setAbierto(x.id)} etiquetaBuscar="Buscar trabajo" pistaBuscar="Buscar trabajo, sitio o persona…"
            claseFila={(x) => (x.estado === 'hecho' ? 'de-baja' : '')}
            filtros={[{ clave: 'pend', texto: 'Pendientes', cumple: (x) => x.estado !== 'hecho' },
              { clave: 'sin', texto: 'Sin asignar', cumple: (x) => x.estado !== 'hecho' && !x.todo_equipo && !x.asignados.length },
              { clave: 'urg', texto: 'Urgentes', cumple: (x) => !!x.urgente && x.estado !== 'hecho' },
              { clave: 'prob', texto: 'Con problema', cumple: (x) => !!x.problema }, { clave: 'hecho', texto: 'Hechos', cumple: (x) => x.estado === 'hecho' }]}
            columnas={[
              { clave: 'titulo', titulo: 'Trabajo', valor: (x) => (x.urgente && x.estado !== 'hecho' ? <><span className="chapa urgente">Urgente</span> {x.titulo}</> : x.titulo), orden: (x) => x.titulo },
              { clave: 'donde', titulo: 'Dónde', valor: (x) => [x.maquina, x.zona, x.lugar].filter(Boolean).join(' · ') },
              { clave: 'quien', titulo: 'Quién', valor: (x) => (x.todo_equipo ? `Todo el equipo ${nombre(listas.equipos, x.equipo_id)}`.trim()
                : x.asignados.length ? x.asignados.map((p) => nombre(listas.personas, p) || 'Alguien').join(', ') : <span className="naranja">Sin asignar</span>),
                orden: (x) => (x.todo_equipo ? 'Todo' : x.asignados.map((p) => nombre(listas.personas, p)).join(', ') || '') },
              { clave: 'turno', titulo: 'Turno', valor: (x) => x.turno ?? '' },
              { clave: 'estado', titulo: 'Estado', orden: (x) => ['pendiente', 'en_curso', 'pausado', 'hecho'].indexOf(x.estado), valor: (x) => {
                const c = x.estado === 'hecho' ? ['Hecho', 'firmado'] : x.estado === 'en_curso' ? ['En curso', 'pendiente'] : x.estado === 'pausado' ? ['En pausa', 'pendiente']
                  : x.problema ? ['Con problema', 'sin-cuadrar'] : x.atrasado ? ['Atrasado', 'sin-cuadrar'] : ['Pendiente', 'sin'];
                return <span className={'chapa ' + c[1]}>{c[0]}</span>; } },
              { clave: 'prev', titulo: 'Previsto', numero: true, valor: (x) => (x.minutos_est ? durTxt(x.minutos_est) : ''), orden: (x) => x.minutos_est },
              { clave: 'real', titulo: 'Real', numero: true, valor: (x) => (x.estado === 'hecho' ? durTxt(x.minutos) : ''), orden: (x) => x.minutos },
            ]} />
        ) : grupos.map(([g, ts]) => (
          <section key={g} className="grupo-tareas">
            <h2 className="subtitulo">{g} <span className="nota">· {ts.filter((x) => x.estado === 'hecho').length}/{ts.length}</span></h2>
            <div className="lista">{ts.map((x) => <FilaTrabajo key={g + x.id} t={x} abrir={() => setAbierto(x.id)} />)}</div>
          </section>))}
      {reparte && fecha >= hoy() && <div className="acciones-cal" style={{ marginTop: 14 }}><button type="button" className="boton" onClick={() => setNuevo(true)}>+ Trabajo</button></div>}
      {t && !repartiendo && <TrabajoAbierto key={t.id + (terminarYa ? '-t' : '')} t={t} inicial={terminarYa ? 'terminar' : undefined} cambiar={(c) => cambiar(t.id, c)}
        alCerrar={() => { setAbierto(null); setTerminarYa(false); }} alRecargar={() => { setAbierto(null); setTerminarYa(false); void cargar(); }}
        alRepartir={reparte ? () => setRepartiendo(t) : undefined} alWhatsApp={reparte && t.estado !== 'hecho' ? () => setWaT(t) : undefined} />}
      {wa && lista && <WhatsAppDia fecha={fecha} lista={lista} personas={listas.personas} alCerrar={() => setWa(false)} />}
      {waT && <WhatsAppTrabajo t={waT} personas={listas.personas} alCerrar={() => setWaT(null)} />}
      {repartiendo && <Repartir t={repartiendo} personas={gente} equipos={listas.equipos} sinEquipo={conEquipo}
        alCerrar={() => setRepartiendo(null)} alGuardar={() => { setRepartiendo(null); cargar(); }} />}
      {sustitutos && <Sustitutos personas={listas.personas} alCerrar={() => { setSustitutos(false); cargar(); }} />}
      {nuevo && <NuevoTrabajo personas={gente} fechaInicial={fecha >= hoy() ? fecha : hoy()} alCerrar={() => setNuevo(false)}
        alCrear={(id, hecho) => { setNuevo(false); cargar().then(() => { setTerminarYa(!!hecho); setAbierto(id); }); }} />}
      <AceitesDia fecha={fecha} version={lista} />
      <Actividad />
    </>
  );
}

/** Arriba del día, para el jefe y el encargado: «Problemas que se repiten (N)» (como la vieja), que lleva a Incidencias. */
function ProblemasRepetidos() {
  const { empresa } = useSesion();
  const [n, setN] = useState<{ t: number; urg: string[] } | null>(null);
  useEffect(() => { let vivo = true;
    void limp().rpc('problemas_lista', { p_empresa: empresa!.id, p_cerrados: false }).then(({ data, error }) => {
      if (!vivo || error) return;
      const L = ((data ?? []) as { tema: string; lugar: string | null; lugar_clave: string; estado: string }[]).filter((p) => p.estado === 'pendiente' || p.estado === 'en_marcha');
      setN({ t: L.length, urg: L.slice(0, 3).map((p) => `${p.tema} en ${p.lugar ?? p.lugar_clave}`) });
    });
    return () => { vivo = false; }; }, [empresa]);
  if (!n?.t) return null;
  return (
    <a className="aviso-linea mal problemas-repetidos" href="#/m/limpieza/incidencias">
      <b>Problemas que se repiten ({n.t})</b> · {n.urg.join(' · ')}{n.t > 3 ? '…' : ''} <span aria-hidden="true">›</span>
    </a>
  );
}

export function Repartir({ t, personas, equipos, sinEquipo, alCerrar, alGuardar }: { t: Pick<Trabajo, 'id' | 'titulo' | 'asignados' | 'todo_equipo' | 'equipo_id'>; personas: Opcion[]; equipos: Opcion[]; sinEquipo?: boolean; alCerrar: () => void; alGuardar: () => void }) {
  const [quien, setQuien] = useState<string[]>(t.todo_equipo ? [] : t.asignados);
  const [todo, setTodo] = useState(t.todo_equipo);
  const [equipo, setEquipo] = useState(t.equipo_id ?? equipos.find((e) => !e.baja)?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function guardar(soltar = false) {
    setError(null);
    if (!soltar && !todo && !quien.length) return setError('Elige al menos a una persona, o «todo el equipo».');
    setOcupado(true);
    const { error: e } = await limp().rpc('repartir', soltar ? { p_trabajo: t.id, p_personas: [], p_todo_equipo: false, p_equipo: null }
      : { p_trabajo: t.id, p_personas: todo ? [] : quien, p_todo_equipo: todo, p_equipo: todo ? equipo || null : null });
    setOcupado(false);
    if (e) return setError(textoError(e.message));
    aviso(soltar ? 'Queda sin asignar' : 'Repartido'); alGuardar();
  }
  const vivas = personas.filter((p) => !p.baja || quien.includes(p.id));
  return (
    <Ventana titulo={`¿A quién le toca? · ${t.titulo}`} alCerrar={alCerrar} pie={<>
      {(t.asignados.length > 0 || t.todo_equipo) && <button type="button" className="boton sec" disabled={ocupado} onClick={() => guardar(true)}>Dejar sin asignar</button>}
      <button type="button" className="boton" disabled={ocupado} onClick={() => guardar()}>Guardar</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>Solo cambia este trabajo de este día; la tarea fija se queda como estaba.</p>
      {!sinEquipo && <label className="check"><input type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} />Todo el equipo</label>}
      {todo ? (
        <label className="campo"><span>Equipo</span>
          <select value={equipo} onChange={(e) => setEquipo(e.target.value)}>{equipos.filter((e) => !e.baja || e.id === equipo).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
      ) : (
        <div className="lista compacta">
          {vivas.map((p) => (
            <label key={p.id} className="fila check">
              <input type="checkbox" checked={quien.includes(p.id)} onChange={(e) => setQuien((q) => (e.target.checked ? [...q, p.id] : q.filter((x) => x !== p.id)))} />
              <span className="fila-txt">{p.nombre}</span>
            </label>))}
        </div>)}
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}
