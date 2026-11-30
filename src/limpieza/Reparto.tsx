// Limpieza · lo del reparto: faltas y sustitutos, quién entra en el reparto (y qué sabe hacer) y el plan de la semana.
import { useCallback, useEffect, useState } from 'react';
import { nucleo } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { durTxt, hoy, limp, NuevoTrabajo, textoError } from './MiDia';
import { Repartir } from './Hoy';
import { useListas, type Opcion } from './listas';

const fechaCorta = (f: string) => new Date(f + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'numeric' });
const sumar = (f: string, dias: number) => { const d = new Date(f + 'T12:00'); d.setDate(d.getDate() + dias); return d.toLocaleDateString('sv-SE'); };
const lunesDe = (f: string) => { const d = new Date(f + 'T12:00'); return sumar(f, -((d.getDay() + 6) % 7)); };
const diaCorto = (f: string) => new Date(f + 'T12:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' });
const MOTIVO: Record<string, string> = { vacaciones: 'Vacaciones', baja: 'Baja', permiso: 'Permiso', otro: 'Falta', festivo: 'Festivo' };

// =====================================================================================
// Faltas y sustitutos
// =====================================================================================
interface Sustitucion { id: string; ausente: string; sustituto: string; desde: string; hasta: string; nota: string | null }
interface Ausencia { persona_id: string; desde: string; hasta: string; motivo: string }

export function Sustitutos({ personas, alCerrar }: { personas: Opcion[]; alCerrar: () => void }) {
  const { empresa } = useSesion();
  const [lista, setLista] = useState<Sustitucion[] | null>(null);
  const [faltan, setFaltan] = useState<Ausencia[]>([]);
  const vacio = () => ({ ausente: '', sustituto: '', desde: hoy(), hasta: hoy(), nota: '' });
  const [f, setF] = useState(vacio);
  const [editando, setEditando] = useState<string | null>(null);   // como la vieja: se puede cambiar una ya apuntada
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const nombre = (id: string) => personas.find((p) => p.id === id)?.nombre ?? '—';
  const cargar = useCallback(async () => {
    const [s, a] = await Promise.all([
      limp().from('sustituciones').select('id, ausente, sustituto, desde, hasta, nota').eq('empresa_id', empresa!.id).gte('hasta', hoy()).order('desde'),
      nucleo().from('ausencias').select('persona_id, desde, hasta, motivo').eq('empresa_id', empresa!.id).neq('motivo', 'festivo').gte('hasta', hoy()).lte('desde', sumar(hoy(), 14)).order('desde'),
    ]);
    setLista((s.data ?? []) as Sustitucion[]);
    setFaltan((a.data ?? []) as Ausencia[]);
  }, [empresa]);
  useEffect(() => { cargar(); }, [cargar]);
  async function apuntar() {
    setError(null);
    if (!f.ausente || !f.sustituto) return setError('Elige quién falta y quién le cubre.');
    if (f.ausente === f.sustituto) return setError('No puede cubrirse a sí mismo.');
    if (f.hasta < f.desde) return setError('«Hasta» no puede ser antes de «desde».');
    setOcupado(true);
    const fila = { ausente: f.ausente, sustituto: f.sustituto, desde: f.desde, hasta: f.hasta, nota: f.nota.trim() || null };
    const { error: e } = editando ? await limp().from('sustituciones').update(fila).eq('id', editando)
      : await limp().from('sustituciones').insert({ empresa_id: empresa!.id, ...fila });
    setOcupado(false);
    if (e) return setError(textoError(e.message));
    aviso(editando ? 'Cambiado' : 'Apuntado'); setF(vacio()); setEditando(null); cargar();
  }
  async function quitar(id: string) {
    const { error: e } = await limp().from('sustituciones').delete().eq('id', id);
    if (e) return aviso(textoError(e.message));
    cargar();
  }
  const vivas = personas.filter((p) => !p.baja);
  return (
    <Ventana titulo="Faltas y sustitutos" alCerrar={alCerrar}>
      <h3 className="subtitulo" style={{ marginTop: 0 }}>Quién falta (próximas 2 semanas)</h3>
      {!faltan.length ? <p className="nota">Nadie. Las faltas y vacaciones se apuntan en Personal.</p> : (
        <div className="lista compacta">{faltan.map((a, i) => (
          <div key={i} className="fila"><span className="fila-txt"><b>{nombre(a.persona_id)}</b>
            <small>{MOTIVO[a.motivo] ?? a.motivo} · {a.desde === a.hasta ? fechaCorta(a.desde) : `${fechaCorta(a.desde)} a ${fechaCorta(a.hasta)}`}</small></span></div>))}
        </div>)}
      <h3 className="subtitulo">Quién cubre a quién</h3>
      {lista === null ? <p className="nota">Cargando…</p> : !lista.length ? <p className="nota">No hay ningún sustituto apuntado.</p> : (
        <div className="lista compacta">{lista.map((s) => (
          <div key={s.id} className="fila"><span className="fila-txt"><b>{nombre(s.sustituto)} cubre a {nombre(s.ausente)}</b>
            <small>{s.desde === s.hasta ? fechaCorta(s.desde) : `${fechaCorta(s.desde)} a ${fechaCorta(s.hasta)}`}{s.nota ? ` · ${s.nota}` : ''}</small></span>
            <button type="button" className="boton sec peq" onClick={() => { setEditando(s.id); setF({ ausente: s.ausente, sustituto: s.sustituto, desde: s.desde, hasta: s.hasta, nota: s.nota ?? '' }); }}>Editar</button>
            <button type="button" className="boton sec peq" onClick={() => quitar(s.id)}>Quitar</button></div>))}
        </div>)}
      <p className="nota">El sustituto se lleva los trabajos del que falta solo los días que falta de verdad (según Personal).</p>
      <div className="dos-col">
        <label className="campo"><span>Falta</span>
          <select value={f.ausente} onChange={(e) => setF({ ...f, ausente: e.target.value })}><option value="">Elige…</option>
            {vivas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Le cubre</span>
          <select value={f.sustituto} onChange={(e) => setF({ ...f, sustituto: e.target.value })}><option value="">Elige…</option>
            {vivas.filter((p) => p.id !== f.ausente).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Desde</span><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value, hasta: e.target.value > f.hasta ? e.target.value : f.hasta })} /></label>
        <label className="campo"><span>Hasta</span><input type="date" value={f.hasta} min={f.desde} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
      </div>
      <label className="campo"><span>Nota (opcional)</span><input value={f.nota} maxLength={300} placeholder="Por la baja de…" onChange={(e) => setF({ ...f, nota: e.target.value })} /></label>
      <div className="acciones-cal">
        {editando && <button type="button" className="boton sec" onClick={() => { setEditando(null); setF(vacio()); }}>Cancelar</button>}
        <button type="button" className="boton" disabled={ocupado} onClick={apuntar}>{editando ? 'Guardar cambios' : 'Apuntar sustituto'}</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

// =====================================================================================
// Personas: quién entra en el reparto automático y qué grupos sabe hacer
// =====================================================================================
interface EnReparto { persona_id: string; en_reparto: boolean; grupos: string[] }

export function PersonasReparto() {
  const { empresa, puede } = useSesion();
  const edita = puede('limpieza.plan.editar');
  const { personas } = useListas();
  const [filas, setFilas] = useState<Record<string, EnReparto> | null>(null);
  const [gruposTareas, setGruposTareas] = useState<string[]>([]);
  const [resp, setResp] = useState<Record<string, string[]>>({});
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  useEffect(() => {
    limp().from('responsables').select('persona_id, operarios').eq('empresa_id', empresa!.id).then(({ data }) =>
      setResp(Object.fromEntries(((data ?? []) as { persona_id: string; operarios: string[] }[]).map((r) => [r.persona_id, r.operarios]))));
    limp().from('personas').select('persona_id, en_reparto, grupos').eq('empresa_id', empresa!.id).then(({ data }) =>
      setFilas(Object.fromEntries(((data ?? []) as EnReparto[]).map((r) => [r.persona_id, r]))));
    limp().from('tareas').select('grupo').eq('empresa_id', empresa!.id).is('baja', null).not('grupo', 'is', null).then(({ data }) =>
      setGruposTareas([...new Set(((data ?? []) as { grupo: string }[]).map((x) => x.grupo))].sort((a, b) => a.localeCompare(b, 'es'))));
  }, [empresa]);
  async function guardar(id: string, c: Partial<EnReparto>) {
    const antes = filas?.[id];
    const r = { persona_id: id, en_reparto: antes?.en_reparto ?? false, grupos: antes?.grupos ?? [], ...c };
    setFilas((f) => ({ ...f, [id]: r }));
    const { error } = await limp().from('personas').upsert({ ...r, empresa_id: empresa!.id }, { onConflict: 'persona_id' });
    if (error) { aviso(textoError(error.message)); setFilas((f) => ({ ...f, [id]: antes ?? { persona_id: id, en_reparto: false, grupos: [] } })); }
  }
  const vivas = personas.filter((p) => !p.baja);
  const nombre = (id: string) => personas.find((p) => p.id === id)?.nombre ?? '—';
  async function guardarResp(id: string, ops: string[]) {
    const { error } = ops.length
      ? await limp().from('responsables').upsert({ persona_id: id, empresa_id: empresa!.id, operarios: ops }, { onConflict: 'persona_id' })
      : await limp().from('responsables').delete().eq('persona_id', id);
    if (error) return aviso(textoError(error.message));
    setResp((r) => { const n = { ...r }; if (ops.length) n[id] = ops; else delete n[id]; return n; });
    setEligiendo(null); aviso('Guardado');
  }
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>
        Cada mañana, lo que sale sin asignar se reparte solo entre los que <b>entran en el reparto</b>, tienen horario ese día y no faltan,
        a partes iguales por minutos. Si a alguien le pones un grupo (por ejemplo «hornos»), los trabajos de ese grupo solo van a quien lo tenga.
      </p>
      {filas === null ? <p className="nota">Cargando…</p> : !vivas.length ? <div className="vacio"><p>No hay trabajadores de alta.</p></div> : (
        <div className="lista">{vivas.map((p) => {
          const r = filas[p.id];
          return (
            <div key={p.id} className="fila fila-reparto">
              <span className="fila-txt"><b>{p.nombre}</b>
                <label className="check"><input type="checkbox" disabled={!edita} checked={!!r?.en_reparto} onChange={(e) => guardar(p.id, { en_reparto: e.target.checked })} />Entra en el reparto</label>
                <label className="campo"><span>Sabe hacer (grupos)</span>
                  <input aria-label={`Grupos de ${p.nombre}`} disabled={!edita} list="grupos-limpieza" defaultValue={(r?.grupos ?? []).join(', ')} placeholder="hornos"
                    onBlur={(e) => {
                      const g = [...new Set(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))];
                      if (g.join(',') !== (r?.grupos ?? []).join(',')) guardar(p.id, { grupos: g });
                    }} /></label>
                <small>{resp[p.id] ? `Reparte solo a: ${resp[p.id].map(nombre).join(', ')}` : ''}</small>
                {edita && <button type="button" className="boton sec peq" onClick={() => setEligiendo(p.id)}>{resp[p.id] ? 'Cambiar a quién reparte' : 'Es responsable de un equipo'}</button>}
              </span>
            </div>);
        })}</div>)}
      {eligiendo && <ElegirEquipo nombre={nombre(eligiendo)} personas={vivas.filter((p) => p.id !== eligiendo)} elegidos={resp[eligiendo] ?? []}
        alCerrar={() => setEligiendo(null)} alGuardar={(ops) => guardarResp(eligiendo, ops)} />}
      <datalist id="grupos-limpieza">{gruposTareas.map((g) => <option key={g} value={g} />)}</datalist>
    </>
  );
}

function ElegirEquipo({ nombre, personas, elegidos, alCerrar, alGuardar }: { nombre: string; personas: Opcion[]; elegidos: string[]; alCerrar: () => void; alGuardar: (ops: string[]) => void }) {
  const [sel, setSel] = useState(elegidos);
  return (
    <Ventana titulo={`Equipo de ${nombre}`} alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={() => alGuardar(sel)}>Guardar</button>}>
      <p className="nota" style={{ marginTop: 0 }}>Solo verá y repartirá los trabajos de estas personas (y los sin asignar de los grupos que saben hacer). Sin nadie marcado, deja de ser responsable de un equipo.</p>
      <div className="lista compacta">{personas.map((p) => (
        <label key={p.id} className="fila check">
          <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
          <span className="fila-txt">{p.nombre}</span></label>))}</div>
    </Ventana>
  );
}

// =====================================================================================
// Plan de la semana
// =====================================================================================
interface TrabajoSemana { id: string | null; titulo: string; minutos_est: number | null; estado: string; previsto: boolean; todo_equipo: boolean; equipo: string | null;
  equipo_id?: string | null; aviso: string | null; nombres: string[]; asignados?: string[]; urgente?: boolean }
interface PersonaDia { persona_id: string; nombre: string; horario_min: number; ausencia: string | null; trabajo_min: number; horario?: string | null; sin_horario?: boolean;
  cubre?: string | null; cubierto_por?: string | null; extra_h?: number | null; extra_nota?: string | null }
interface DiaSemana { fecha: string; trabajos: TrabajoSemana[]; personas: PersonaDia[] }

function useSemana(lunes: string) {
  const { empresa } = useSesion();
  const [dias, setDias] = useState<DiaSemana[] | null>(null);
  const cargar = useCallback(async () => {
    const { data, error } = await limp().rpc('semana', { p_empresa: empresa!.id, p_lunes: lunes });
    if (error) { aviso(textoError(error.message)); setDias([]); return; }
    setDias((data ?? []) as DiaSemana[]);
  }, [empresa, lunes]);
  useEffect(() => { setDias(null); void cargar(); }, [cargar]);
  return { dias, recargar: cargar };
}
/** Cómo va de carga una persona un día: le sobra, casi lleno (80 %), se pasa, libra o sin horario. */
function nivelDia(p: PersonaDia) {
  if (p.ausencia) return { k: 'falta', t: (MOTIVO[p.ausencia] ?? p.ausencia) + (p.cubierto_por ? ` · le cubre ${p.cubierto_por}` : '') };
  if (p.sin_horario && !p.horario_min) return { k: 'sin', t: p.trabajo_min ? `${durTxt(p.trabajo_min)} · sin horario` : 'Sin horario' };
  if (!p.horario_min) return { k: p.trabajo_min ? 'pasa' : 'libra', t: p.trabajo_min ? `${durTxt(p.trabajo_min)} · libra` : 'Libra' };
  const r = p.trabajo_min / p.horario_min;
  return { k: r > 1 ? 'pasa' : r >= 0.8 ? 'casi' : 'bien', t: `${horasTxt(p.trabajo_min)}/${horasTxt(p.horario_min)}`, r };
}
const horasTxt = (m: number) => { const h = Math.round(m / 6) / 10; return `${String(h).replace('.', ',')}h`; };

/** «Quién trabaja» en Hoy del equipo: horario, falta, a quién cubre, horas extra y trabajo frente a jornada; quién libra y sin horario. */
export function QuienTrabaja({ fecha }: { fecha: string }) {
  const { dias } = useSemana(lunesDe(fecha));
  const d = dias?.find((x) => x.fecha === fecha);
  if (!d || !d.personas.length) return null;
  const trabajan = d.personas.filter((p) => p.ausencia || p.horario_min > 0 || p.trabajo_min > 0);
  const libran = d.personas.filter((p) => !p.ausencia && !p.horario_min && !p.trabajo_min && !p.sin_horario);
  const sin = d.personas.filter((p) => !p.ausencia && !p.horario_min && !p.trabajo_min && p.sin_horario);
  return (
    <details className="plegable quien-trabaja"><summary>Quién trabaja ({trabajan.filter((p) => !p.ausencia).length})</summary>
      <div className="dentro-plegable">
        <ul className="lista-simple">{trabajan.map((p) => {
          const n = nivelDia(p);
          return <li key={p.persona_id}><b>{p.nombre}</b>{p.horario ? ` · ${p.horario}` : ''}
            {p.ausencia ? <> · <span className="chapa sin">{n.t}</span></>
              : <> · <span className={p.trabajo_min > p.horario_min ? 'error' : ''}>{durTxt(p.trabajo_min) || '0 min'} de trabajo / {durTxt(p.horario_min) || '0 min'} de jornada</span></>}
            {p.cubre && <> · cubre a {p.cubre}</>}
            {p.extra_h ? <> · <span className="chapa pendiente">+{String(p.extra_h).replace('.', ',')} h extra</span>{p.extra_nota ? ` (${p.extra_nota})` : ''}</> : null}</li>;
        })}</ul>
        {libran.length > 0 && <p className="nota">Libran: {libran.map((p) => p.nombre).join(', ')}</p>}
        {sin.length > 0 && <p className="nota">Sin horario puesto: {sin.map((p) => p.nombre).join(', ')}</p>}
      </div>
    </details>
  );
}

export function Semana() {
  const { puede } = useSesion();
  const reparte = puede('limpieza.trabajo.repartir');
  const listas = useListas();
  const [lunes, setLunes] = useState(lunesDe(hoy()));
  const { dias, recargar } = useSemana(lunes);
  const [casilla, setCasilla] = useState<{ p: PersonaDia | null; fila: string; d: DiaSemana } | null>(null);
  const gente = dias ? [...new Map(dias.flatMap((d) => d.personas).map((p) => [p.persona_id, p.nombre])).entries()] : [];
  const celda = (d: DiaSemana, id: string) => d.personas.find((p) => p.persona_id === id) ?? null;
  // cifras de la semana
  const todas = (dias ?? []).flatMap((d) => d.personas);
  const asignado = todas.reduce((t, p) => t + p.trabajo_min, 0), jornadas = todas.reduce((t, p) => t + (p.ausencia ? 0 : p.horario_min), 0);
  const pasados = todas.filter((p) => !p.ausencia && p.horario_min > 0 && p.trabajo_min > p.horario_min).length;
  const sinTiempo = (dias ?? []).flatMap((d) => d.trabajos).filter((t) => !t.minutos_est && t.estado !== 'hecho').length;
  const sinAsignar = (d: DiaSemana) => d.trabajos.filter((t) => !t.todo_equipo && !t.nombres.length && t.estado !== 'hecho');
  const todoEq = (d: DiaSemana) => d.trabajos.filter((t) => t.todo_equipo && t.estado !== 'hecho');
  const sumaMin = (l: TrabajoSemana[]) => l.reduce((t, x) => t + (x.minutos_est ?? 30), 0);
  return (
    <>
      <div className="filtros semana-nav">
        <button type="button" className="boton sec boton-flecha" aria-label="Semana anterior" onClick={() => setLunes(sumar(lunes, -7))}>‹</button>
        <label className="campo"><span>Semana del</span><input type="date" value={lunes} onChange={(e) => e.target.value && setLunes(lunesDe(e.target.value))} /></label>
        <button type="button" className="boton sec boton-flecha" aria-label="Semana siguiente" onClick={() => setLunes(sumar(lunes, 7))}>›</button>
        {lunes !== lunesDe(hoy()) && <button type="button" className="boton sec boton-volver" onClick={() => setLunes(lunesDe(hoy()))}>Esta semana</button>}
      </div>
      {dias === null ? <p className="nota">Cargando…</p> : <>
        <dl className="cifras-ficha">
          <div><dt>Trabajo asignado</dt><dd>{durTxt(asignado) || '0 min'}</dd></div>
          <div><dt>Jornadas</dt><dd>{durTxt(jornadas) || '0 min'}</dd></div>
          <div><dt>Ocupación</dt><dd>{jornadas ? `${Math.round((asignado / jornadas) * 100)} %` : '—'}</dd></div>
          <div><dt>Días pasados de horas</dt><dd className={pasados ? 'error' : ''}>{pasados}</dd></div>
        </dl>
        {sinTiempo > 0 && <p className="aviso-linea">{sinTiempo === 1 ? 'Hay 1 trabajo' : `Hay ${sinTiempo} trabajos`} sin tiempo previsto: cuentan 30 min cada uno. Pónselo en la tarea para que la carga salga bien.</p>}
        {gente.length > 0 && <div className="tabla-scroll caja-semana"><table className="tabla-semana" aria-label="Personas por días">
          <thead><tr><th>Persona</th>{dias.map((d) => <th key={d.fecha} className={d.fecha === hoy() ? 'es-hoy' : ''}>{diaCorto(d.fecha)}</th>)}</tr></thead>
          <tbody>
            {gente.map(([id, nom]) => <tr key={id}><th scope="row">{nom}</th>{dias.map((d) => {
              const p = celda(d, id); if (!p) return <td key={d.fecha} />;
              const n = nivelDia(p);
              return <td key={d.fecha}><button type="button" className={'casilla ' + n.k} aria-label={`${nom}, ${fechaCorta(d.fecha)}: ${n.t}`} onClick={() => setCasilla({ p, fila: nom, d })}>
                <span>{n.t}</span>{n.r != null && <i style={{ width: `${Math.min(100, Math.round(n.r * 100))}%` }} />}</button></td>;
            })}</tr>)}
            <tr className="fila-extra"><th scope="row">Sin asignar</th>{dias.map((d) => { const l = sinAsignar(d); return <td key={d.fecha}>{l.length ? <button type="button" className="casilla sin" onClick={() => setCasilla({ p: null, fila: 'Sin asignar', d })}><span>{l.length} · {horasTxt(sumaMin(l))}</span></button> : null}</td>; })}</tr>
            <tr className="fila-extra"><th scope="row">Todo el equipo</th>{dias.map((d) => { const l = todoEq(d); return <td key={d.fecha}>{l.length ? <button type="button" className="casilla sin" onClick={() => setCasilla({ p: null, fila: 'Todo el equipo', d })}><span>{l.length} · {horasTxt(sumaMin(l))}</span></button> : null}</td>; })}</tr>
          </tbody></table></div>}
        <p className="nota">Los días que aún no han llegado salen con lo previsto por las tareas fijas. Toca una casilla para ver sus trabajos, pasarlos a otro o darle trabajo.</p>
        {dias.map((d) => {
          const gd = d.personas.filter((p) => p.horario_min > 0 || p.trabajo_min > 0 || p.ausencia);
          return (
            <section key={d.fecha} className={'dia-semana' + (d.fecha === hoy() ? ' es-hoy' : '')}>
              <h2 className="subtitulo">{fechaCorta(d.fecha)}</h2>
              {gd.length > 0 && <div className="gente-dia">{gd.map((p) => (
                <button type="button" key={p.persona_id} className={'chapa ' + (p.ausencia ? 'sin' : p.trabajo_min > p.horario_min ? 'sin-cuadrar' : 'firmado')}
                  onClick={() => setCasilla({ p, fila: p.nombre, d })}>
                  {p.nombre}: {p.ausencia ? MOTIVO[p.ausencia] ?? p.ausencia : `${durTxt(p.trabajo_min) || '0 min'} de ${durTxt(p.horario_min) || '0 min'}`}
                </button>))}</div>}
              {!d.trabajos.length ? <p className="nota">Sin trabajos.</p> : (
                <div className="lista compacta">{d.trabajos.map((t, i) => (
                  <div key={(t.id ?? 'p') + i} className={'fila' + (t.estado === 'hecho' ? ' de-baja' : '')}>
                    <span className="fila-txt"><b>{t.titulo}</b>
                      <small>{[t.todo_equipo ? `Todo el equipo ${t.equipo ?? ''}`.trim() : t.nombres.length ? t.nombres.join(', ') : 'Sin asignar',
                        t.minutos_est ? durTxt(t.minutos_est) : '', t.previsto ? 'previsto' : ''].filter(Boolean).join(' · ')}</small>
                      {t.aviso && t.estado !== 'hecho' && <small className="aviso-reparto">{t.aviso}</small>}</span>
                    {t.urgente && t.estado !== 'hecho' && <span className="chapa urgente">Urgente</span>}
                    {t.estado === 'hecho' && <span className="chapa firmado">Hecho</span>}
                  </div>))}</div>)}
            </section>);
        })}
      </>}
      {casilla && <Casilla c={casilla} reparte={reparte} personas={listas.personas} equipos={listas.equipos} alCerrar={() => setCasilla(null)} alCambiar={() => { void recargar(); }} />}
    </>
  );
}

/** Una casilla de la semana: los trabajos de esa persona ese día; pasarlos a otro, darle trabajo o ver el día. */
function Casilla({ c, reparte, personas, equipos, alCerrar, alCambiar }: { c: { p: PersonaDia | null; fila: string; d: DiaSemana }; reparte: boolean; personas: Opcion[]; equipos: Opcion[];
  alCerrar: () => void; alCambiar: () => void }) {
  const [pasar, setPasar] = useState<TrabajoSemana | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const { p, d } = c;
  const L = p ? d.trabajos.filter((t) => (t.asignados ?? []).includes(p.persona_id)) : c.fila === 'Sin asignar' ? d.trabajos.filter((t) => !t.todo_equipo && !t.nombres.length) : d.trabajos.filter((t) => t.todo_equipo);
  const n = p ? nivelDia(p) : null;
  const verDia = () => { try { sessionStorage.setItem('limpieza.hoy.ir', JSON.stringify({ fecha: d.fecha, persona: p ? p.persona_id : c.fila === 'Sin asignar' ? '*sin' : '' })); } catch { /* sin almacenamiento */ } location.hash = '#/m/limpieza/hoy'; };
  if (pasar && pasar.id) return <Repartir t={{ id: pasar.id, titulo: pasar.titulo, asignados: pasar.asignados ?? [], todo_equipo: pasar.todo_equipo, equipo_id: pasar.equipo_id ?? null }}
    personas={personas} equipos={equipos} alCerrar={() => setPasar(null)} alGuardar={() => { setPasar(null); alCambiar(); alCerrar(); }} />;
  if (nuevo) return <NuevoTrabajo personas={personas} fechaInicial={d.fecha} paraInicial={p?.persona_id} alCerrar={() => setNuevo(false)} alCrear={() => { setNuevo(false); alCambiar(); alCerrar(); }} />;
  return (
    <Ventana titulo={`${c.fila} · ${fechaCorta(d.fecha)}`} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={verDia}>Ver el día</button>
      {reparte && p && d.fecha >= hoy() && <button type="button" className="boton" onClick={() => setNuevo(true)}>＋ Darle trabajo</button>}</>}>
      {p && <p className="nota" style={{ marginTop: 0 }}>{p.ausencia ? `${n!.t}${L.length ? ': pasa sus trabajos a otra persona o pon quién le cubre en «Faltas y sustitutos».' : '.'}`
        : p.cubre ? `Cubre a ${p.cubre}: hace sus trabajos y su jornada (${durTxt(p.horario_min)}).`
        : !p.horario_min ? (p.sin_horario ? 'Sin horario puesto.' : 'Libra este día.')
        : `Jornada: ${p.horario ?? durTxt(p.horario_min)} · trabajo asignado: ${durTxt(p.trabajo_min) || '0 min'} de ${durTxt(p.horario_min)}${p.trabajo_min > p.horario_min ? ` (se pasa ${durTxt(p.trabajo_min - p.horario_min)})` : ` (le quedan ${durTxt(p.horario_min - p.trabajo_min)})`}`}</p>}
      {L.length ? <div className="lista compacta">{L.map((t, i) => (
        <div key={(t.id ?? 'p') + i} className={'fila' + (t.estado === 'hecho' ? ' de-baja' : '')}>
          <span className="fila-txt"><b>{t.titulo}</b><small>{[t.estado === 'hecho' ? 'Hecho' : t.estado === 'pendiente' ? 'Por hacer' : 'En curso', t.minutos_est ? durTxt(t.minutos_est) : 'sin tiempo previsto', t.previsto ? 'tarea fija (prevista)' : ''].filter(Boolean).join(' · ')}</small></span>
          {reparte && t.id && t.estado !== 'hecho' && <button type="button" className="boton sec peq" onClick={() => setPasar(t)}>Pasar a otro</button>}
        </div>))}</div> : <p className="nota">No tiene trabajos asignados.</p>}
    </Ventana>
  );
}
