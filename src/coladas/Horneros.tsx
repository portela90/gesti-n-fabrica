// Coladas → Consumo → Horneros, como la vieja (03d-horneros.js): quién estaba en cada relevo de cada nave, en sus dos puestos (el que
// carga el horno y el de la cuchara de reparto). Se pone una semana y las siguientes salen solas girando los relevos (ajuste «rotacion»;
// en la vieja, escrito en el programa: mañana → noche → tarde → mañana). Las bajas y sustituciones son cambios de un día.
// Diferencia con la vieja (decidido por Cristian el 29/11): cada hornero es su ficha de trabajador de la Fábrica, no una lista aparte.
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { col, dmy, hoy, nombreNave, nombreTurno, sumarDias, type CasillaHorn, type DatosColadas } from './datos';
import { diaSem } from './dia';

export type Puesto = 'carga' | 'cuchara';
export const PUESTOS: [Puesto, string][] = [['carga', 'Horno'], ['cuchara', 'Cuchara']];
const rk = (n: string, u: string, rol: Puesto) => `${n}|${u}|${rol}`;
export const lunesH = (f: string) => { const d = new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toLocaleDateString('sv-SE'); };
export const semMas = (l: string, n: number) => sumarDias(l, 7 * n);
export const nomHorn = (D: DatosColadas, id: string) => D.horneros.find((x) => x.id === id)?.n ?? '?';

interface Semana { g: Record<string, string[]>; de: string | null; rot: number }
const cache = new WeakMap<DatosColadas, Map<string, Semana>>();
/** Quién está una semana: la guardada o, si no, la última guardada antes, girada tantas semanas como haga falta. */
export function semanaHorn(D: DatosColadas, lun: string): Semana {
  let m = cache.get(D); if (!m) { m = new Map(); cache.set(D, m); }
  const ya = m.get(lun); if (ya) return ya;
  const g = (L: { nave: string; u: string; puesto: Puesto; personas: string[] }[]) => Object.fromEntries(L.map((c) => [rk(c.nave, c.u, c.puesto), c.personas]));
  let r: Semana;
  const propia = D.hornSem.filter((c) => c.lunes === lun);
  if (propia.length) r = { g: g(propia), de: lun, rot: 0 };
  else {
    const prev = [...new Set(D.hornSem.map((c) => c.lunes!))].filter((x) => x < lun).sort().pop();
    if (!prev) r = { g: {}, de: null, rot: 0 };
    else {
      let L = D.hornSem.filter((c) => c.lunes === prev).map((c) => ({ nave: c.nave, u: c.u, puesto: c.puesto, personas: c.personas })), k = 0;
      for (let w = prev; w < lun; w = semMas(w, 1)) { L = L.map((c) => ({ ...c, u: D.rotacion[c.u] ?? c.u })); k++; }
      r = { g: g(L), de: prev, rot: k };
    }
  }
  m.set(lun, r); return r;
}
export function quienEn(D: DatosColadas, f: string, nave: string, u: string, rol: Puesto = 'carga') {
  const d = D.hornDia.find((c) => c.fecha === f && c.nave === nave && c.u === u && c.puesto === rol);
  if (d) return d.personas;
  return semanaHorn(D, lunesH(f)).g[rk(nave, u, rol)] ?? [];
}
export const quienTxt = (D: DatosColadas, f: string, n: string, u: string) =>
  PUESTOS.map(([r, t]) => { const x = quienEn(D, f, n, u, r); return x.length ? `${t.toLowerCase()} ${x.map((id) => nomHorn(D, id)).join(', ')}` : ''; }).filter(Boolean).join(' · ');
/** Para el mosaico: cuántos puestos hay puestos hoy. */
export const puestosHoy = (D: DatosColadas) => D.turnos.flatMap((t) => D.naves.map((n) => quienEn(D, hoy(), n.id, t.id).length)).filter(Boolean).length;

export function Horneros({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.hornero.editar');
  const h = hoy();
  const [lun, setLun] = useState(lunesH(h));
  const [elegir, setElegir] = useState<{ titulo: string; sel: string[]; guardar: (ids: string[]) => Promise<boolean> } | null>(null);
  const [cambio, setCambio] = useState(false);
  const [renombrar, setRenombrar] = useState<{ id: string; n: string } | null>(null);
  const [nuevoH, setNuevoH] = useState(false);
  const S = semanaHorn(D, lun), fin = sumarDias(lun, 6);
  const guardado = D.hornSem.some((c) => c.lunes === lun);
  async function guardaCelda(c: { nave: string; u: string; puesto: Puesto }, ids: string[]) {
    // se guarda la semana entera (la que salía por la rotación, con el cambio)
    const g = { ...S.g, [rk(c.nave, c.u, c.puesto)]: ids };
    const filas = Object.entries(g).map(([k, personas]) => { const [nave, u, puesto] = k.split('|'); return { empresa_id: D.emp, lunes: lun, centro_id: nave, turno_id: u, puesto, personas, origen: null }; });
    const { error } = await col().from('horneros_semana').upsert(filas, { onConflict: 'empresa_id,lunes,centro_id,turno_id,puesto' });
    if (error) { aviso('No se pudo guardar'); return false; }
    recargar(); return true;
  }
  async function guardaDia(f: string, nave: string, u: string, puesto: Puesto, ids: string[]) {
    const { error } = await col().from('horneros_dia').upsert({ empresa_id: D.emp, fecha: f, centro_id: nave, turno_id: u, puesto, personas: ids, origen: null },
      { onConflict: 'empresa_id,fecha,centro_id,turno_id,puesto' });
    if (error) { aviso('No se pudo guardar'); return false; }
    recargar(); return true;
  }
  async function quitarDia(c: CasillaHorn) {
    const { error } = await col().from('horneros_dia').delete().eq('id', c.id);
    if (error) return aviso('No se pudo');
    recargar();
  }
  async function baja(id: string, b: boolean) {
    const { error } = await col().from('horneros').update({ baja: b ? new Date().toISOString() : null }).eq('empresa_id', D.emp).eq('persona_id', id);
    if (error) return aviso('No se pudo');
    recargar();
  }
  const cambios = D.hornDia.filter((c) => c.fecha! >= lun && c.fecha! <= fin).sort((a, b) => `${a.fecha}|${a.nave}|${a.u}`.localeCompare(`${b.fecha}|${b.nave}|${b.u}`));
  const nombres = (ids: string[]) => ids.map((id) => nomHorn(D, id)).join(', ');
  return (
    <>
      <section className="tarjeta-seccion" aria-label="Horneros de la semana">
        <div className="col-sem">
          <button type="button" className="boton sec peq" aria-label="Semana anterior" onClick={() => setLun(semMas(lun, -1))}>‹</button>
          <b>Semana del {dmy(lun)} al {dmy(fin)}</b>
          <button type="button" className="boton sec peq" aria-label="Semana siguiente" onClick={() => setLun(semMas(lun, 1))}>›</button>
          {lun !== lunesH(h) && <button type="button" className="boton sec peq" onClick={() => setLun(lunesH(h))}>Esta semana</button>}
        </div>
        {guardado ? <p className="nota">Semana guardada.{edita && ' Toca una casilla para cambiarla.'}</p>
          : S.de ? <p className="aviso-linea">Sale sola por la rotación desde la semana del {dmy(S.de)} ({rotacionTxt(D)}).{edita && ' Si esta semana es distinta, toca una casilla y se guarda.'}</p>
          : <p className="aviso-linea">Pon quién está en cada relevo esta semana. Las semanas siguientes saldrán solas por la rotación.</p>}
        <div className="tabla-scroll"><table className="tabla-inventario col-hn">
          <thead><tr><th>Relevo</th>{D.naves.map((n) => <th key={n.id}>{n.nombre}</th>)}</tr></thead>
          <tbody>{D.turnos.map((t) => <tr key={t.id}><td><b>{t.nombre}</b></td>{D.naves.map((n) => <td key={n.id}><div className="col-hn-pues">
            {PUESTOS.map(([rol, tx]) => { const ids = S.g[rk(n.id, t.id, rol)] ?? [];
              return <button key={rol} type="button" className="col-hn-cel" disabled={!edita} aria-label={`${rol === 'cuchara' ? 'Cuchara' : 'Quién está'} ${n.nombre} ${t.nombre}`}
                onClick={() => setElegir({ titulo: `${rol === 'cuchara' ? 'Cuchara de reparto' : 'Carga el horno'} · ${n.nombre} · ${t.nombre} · semana del ${dmy(lun)}`, sel: ids,
                  guardar: (v) => guardaCelda({ nave: n.id, u: t.id, puesto: rol }, v) })}>
                <small>{tx}</small>{ids.length ? ids.map((id) => <span key={id} className="col-hn-n">{nomHorn(D, id)}</span>) : <span className="nota" style={{ margin: 0 }}>{edita ? 'Elegir…' : '—'}</span>}
              </button>; })}</div></td>)}</tr>)}</tbody>
        </table></div>
      </section>
      <section className="tarjeta-seccion" aria-label="Cambios de un día">
        <div className="col-hd"><h3>Cambios de un día</h3>{edita && <button type="button" className="boton sec peq" onClick={() => setCambio(true)}>+ Baja o sustitución</button>}</div>
        {cambios.length ? cambios.map((c) => <div key={c.id} className="col-fila">
          <div><b>{diaSem(c.fecha!)} {dmy(c.fecha)} · {nombreNave(D, c.nave)} · {nombreTurno(D, c.u)} · {c.puesto === 'cuchara' ? 'cuchara' : 'horno'}</b>
            <div className="nota" style={{ margin: 0 }}>{nombres(c.personas) || 'nadie'} (en vez de {nombres(semanaHorn(D, lunesH(c.fecha!)).g[rk(c.nave, c.u, c.puesto)] ?? []) || 'nadie'})</div></div>
          {edita && <button type="button" className="boton sec peq" onClick={() => quitarDia(c)}>Quitar</button>}
        </div>) : <p className="nota">Sin cambios esta semana.</p>}
      </section>
      <section className="tarjeta-seccion" aria-label="Horneros">
        <h3>Horneros</h3>
        <div className="col-hn-todos">
          {D.horneros.map((x) => <span key={x.id} className={'col-hn-n' + (x.baja ? ' baja' : '')}>
            <button type="button" className="col-hn-ed" disabled={!edita} aria-label={`Cambiar el nombre de ${x.n}`} onClick={() => setRenombrar(x)}>{x.n}{edita && ' ✎'}</button>
            {edita && <button type="button" className="col-hn-x" aria-label={(x.baja ? 'Volver a poner a ' : 'Quitar a ') + x.n} onClick={() => baja(x.id, !x.baja)}>{x.baja ? '↺' : '×'}</button>}
          </span>)}
          {edita && <button type="button" className="boton sec peq" onClick={() => setNuevoH(true)}>+ Hornero</button>}
        </div>
        <p className="nota">En cada relevo hay dos puestos: «Horno» (el que lo carga) y «Cuchara» (el de la cuchara de reparto); los dos giran igual. Cada hornero es su ficha de
          trabajador de la Fábrica: toca un nombre para cambiarlo (se cambia en su ficha). Con × quitas a alguien de las listas sin borrar lo que ya hizo.</p>
      </section>
      {elegir && <ElegirHorn D={D} recargar={recargar} {...elegir} alCerrar={() => setElegir(null)} />}
      {cambio && <CambioDia D={D} lun={lun} alCerrar={() => setCambio(false)} seguir={(f, n, u, r) => { setCambio(false);
        setElegir({ titulo: `${diaSem(f)} ${dmy(f)} · ${nombreNave(D, n)} · ${nombreTurno(D, u)} · ${r === 'cuchara' ? 'cuchara' : 'horno'}`, sel: quienEn(D, f, n, u, r), guardar: (v) => guardaDia(f, n, u, r, v) }); }} />}
      {renombrar && <Renombrar D={D} x={renombrar} alCerrar={() => setRenombrar(null)} recargar={recargar} />}
      {nuevoH && <NuevoHornero D={D} alCerrar={() => setNuevoH(false)} alCrear={() => { setNuevoH(false); recargar(); }} />}
    </>
  );
}

const rotacionTxt = (D: DatosColadas) => {
  const t0 = D.turnos[0]; if (!t0 || !Object.keys(D.rotacion).length) return 'cada semana igual';
  const o = [t0.nombre.toLowerCase()]; let u = D.rotacion[t0.id];
  for (let k = 0; u && k < D.turnos.length; k++) { o.push(nombreTurno(D, u).toLowerCase()); if (u === t0.id) break; u = D.rotacion[u]; }
  return o.join(' → ');
};

function ElegirHorn({ D, titulo, sel, guardar, alCerrar, recargar }: { D: DatosColadas; titulo: string; sel: string[]; guardar: (ids: string[]) => Promise<boolean>; alCerrar: () => void; recargar: () => void }) {
  const [s, setS] = useState(new Set(sel));
  const [nuevo, setNuevo] = useState(false);
  const [yendo, setYendo] = useState(false);
  const lista = D.horneros.filter((x) => !x.baja || s.has(x.id));
  return (
    <Ventana titulo={titulo} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={yendo} onClick={async () => { setYendo(true); if (await guardar([...s])) alCerrar(); else setYendo(false); }}>Guardar</button></>}>
      <div className="col-hn-lst">
        {lista.map((x) => <label key={x.id} className="col-hn-chk"><input type="checkbox" checked={s.has(x.id)} onChange={(e) => { const n = new Set(s); if (e.target.checked) n.add(x.id); else n.delete(x.id); setS(n); }} /> {x.n}</label>)}
        {!D.horneros.length && <p className="nota">Todavía no hay horneros: añade el primero.</p>}
      </div>
      <button type="button" className="boton sec peq" onClick={() => setNuevo(true)}>+ Hornero nuevo</button>
      {nuevo && <NuevoHornero D={D} alCerrar={() => setNuevo(false)} alCrear={(id) => { setNuevo(false); setS(new Set([...s, id])); recargar(); }} />}
    </Ventana>
  );
}

/** Hornero nuevo: una ficha de trabajador de la Fábrica que ya está, o una nueva con solo el nombre. */
function NuevoHornero({ D, alCerrar, alCrear }: { D: DatosColadas; alCerrar: () => void; alCrear: (id: string) => void }) {
  const [fichas, setFichas] = useState<{ persona_id: string; nombre: string }[] | null>(null);
  const [elegida, setElegida] = useState('');
  const [nombre, setNombre] = useState('');
  useEffect(() => { void col().rpc('fichas_sin_hornero', { p_empresa: D.emp }).then(({ data }) => setFichas((data ?? []) as { persona_id: string; nombre: string }[])); }, [D.emp]);
  async function crear() {
    if (!elegida && !nombre.trim()) return aviso('Elige una ficha o escribe el nombre.');
    const { data, error } = await col().rpc('nuevo_hornero', { p_empresa: D.emp, p_nombre: elegida ? null : nombre.trim(), p_persona: elegida || null });
    if (error) return aviso('No se pudo guardar');
    aviso('Hornero añadido'); alCrear(String(data));
  }
  return (
    <Ventana titulo="Nuevo hornero" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" onClick={crear}>Añadir</button></>}>
      {!!fichas?.length && <label className="campo"><span>De una ficha de trabajador de la Fábrica</span>
        <select value={elegida} onChange={(e) => setElegida(e.target.value)}><option value="">— Ninguna: es nuevo —</option>{fichas.map((f) => <option key={f.persona_id} value={f.persona_id}>{f.nombre}</option>)}</select></label>}
      {!elegida && <label className="campo"><span>Nombre como lo quieres ver (por ejemplo «Juan P.»)</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>}
      {!elegida && <p className="nota">Se le hace su ficha de trabajador de la Fábrica (si ya hay una con ese nombre, se usa esa).</p>}
    </Ventana>
  );
}

function Renombrar({ D, x, alCerrar, recargar }: { D: DatosColadas; x: { id: string; n: string }; alCerrar: () => void; recargar: () => void }) {
  const [n, setN] = useState(x.n);
  async function guardar() {
    if (!n.trim() || n.trim() === x.n) return alCerrar();
    const { error } = await col().rpc('renombrar_hornero', { p_empresa: D.emp, p_persona: x.id, p_nombre: n.trim() });
    if (error) return aviso('No se pudo guardar');
    aviso('Nombre cambiado'); alCerrar(); recargar();
  }
  return (
    <Ventana titulo="Cambiar el nombre" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" onClick={guardar}>Guardar</button></>}>
      <p className="nota">Es el nombre de su ficha de trabajador: se cambia en todas partes (lo que hizo sigue siendo suyo).</p>
      <label className="campo"><span>Nombre</span><input value={n} onChange={(e) => setN(e.target.value)} /></label>
    </Ventana>
  );
}

function CambioDia({ D, lun, alCerrar, seguir }: { D: DatosColadas; lun: string; alCerrar: () => void; seguir: (f: string, n: string, u: string, r: Puesto) => void }) {
  const h = hoy(), fin = sumarDias(lun, 6);
  const [st, setSt] = useState({ f: h >= lun && h <= fin ? h : lun, n: D.naves[0]?.id ?? '', u: D.turnos[0]?.id ?? '', r: 'carga' as Puesto });
  const seg = (lab: string, ops: [string, string][], v: string, pon: (x: string) => void) => <div className="campo"><span>{lab}</span>
    <div className="botones-eleccion" role="group" aria-label={lab}>{ops.map(([k, t]) => <button key={k} type="button" className={'boton peq' + (v === k ? '' : ' sec')} aria-pressed={v === k} onClick={() => pon(k)}>{t}</button>)}</div></div>;
  return (
    <Ventana titulo="Cambio de un día (baja o sustitución)" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" onClick={() => seguir(st.f, st.n, st.u, st.r)}>Elegir quién estuvo</button></>}>
      <label className="campo"><span>Día</span><input type="date" value={st.f} onChange={(e) => setSt({ ...st, f: e.target.value || st.f })} /></label>
      {seg('Nave', D.naves.map((n) => [n.id, n.nombre]), st.n, (n) => setSt({ ...st, n }))}
      {seg('Relevo', D.turnos.map((t) => [t.id, t.nombre]), st.u, (u) => setSt({ ...st, u }))}
      {seg('Puesto', [['carga', 'Carga el horno'], ['cuchara', 'Cuchara de reparto']], st.r, (r) => setSt({ ...st, r: r as Puesto }))}
    </Ventana>
  );
}

/** Ajustes → Rotación de los relevos de los horneros (en la vieja, escrita en el programa). */
export function RotacionHorneros({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.hornero.editar');
  const [v, setV] = useState<Record<string, string>>({ ...D.rotacion });
  async function guardar() {
    const val = Object.fromEntries(Object.entries(v).filter(([, b]) => b));
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'rotacion', p_valor: val });
    if (error) return aviso(error.message);
    aviso('Rotación guardada'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Rotación de los horneros">
      <h2 className="titulo-ir">Rotación de los horneros</h2>
      <p className="nota">A qué relevo pasa cada uno la semana siguiente. Así las semanas de los horneros salen solas. Sin poner nada, cada semana es igual que la anterior.</p>
      <div className="fila-campos col-aleacion">{D.turnos.map((t) => <label key={t.id} className="campo"><span>El de {t.nombre.toLowerCase()} pasa a</span>
        <select value={v[t.id] ?? ''} disabled={!edita} onChange={(e) => setV({ ...v, [t.id]: e.target.value })}>
          <option value="">— el mismo —</option>{D.turnos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>)}</div>
      {edita && <button type="button" className="boton sec peq" onClick={guardar}>Guardar la rotación</button>}
    </section>
  );
}
