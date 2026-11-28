// Almacén → Ajustes (decidido por Cristian el 28/11: cada lista o ajuste, con su pantalla, para cambiarlo sin programar).
// De momento: los gestores de relevo y quién está en cada relevo (una semana guardada y las siguientes por la rotación).
// Lo cambian el encargado y el administrador (almacen.dotacion.editar).
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, fLarga, gestoresEn, hoy, lunes, nombreDe, RELEVOS, sumarDias, textoError, type Catalogo, type Relevos } from './datos';

export function Ajustes({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { puede } = useSesion();
  if (!puede('almacen.dotacion.editar')) return <div className="vacio"><p>Los ajustes del almacén los cambian el encargado y el administrador.</p></div>;
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>Aquí se cambian las listas y ajustes del almacén sin tener que programar. Todo queda en el historial.</p>
      <GestoresRelevos c={c} recargar={recargar} />
    </>
  );
}

async function guardarRelevos(emp: string, R: Relevos) {
  const { error } = await alm().rpc('guardar_ajuste', { p_empresa: emp, p_clave: 'gestores_relevo', p_valor: R });
  if (error) { aviso(textoError(error.message)); return false; }
  return true;
}

function GestoresRelevos({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const [lun, setLun] = useState(lunes(hoy()));
  const [editar, setEditar] = useState<{ relevo: string; dia: string | null } | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [rotacion, setRotacion] = useState(false);
  const R = c.ajustes.gestores;
  const gestores = c.personas.filter((p) => c.gestores.has(p.id));
  const guardada = !!R.semanas[lun];
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lun, i));
  const cambiosSemana = Object.keys(R.dias).filter((k) => dias.includes(k.split('|')[0])).sort();
  const nombres = (ids: string[]) => ids.map((id) => nombreDe(c.personas, id)).join(' y ') || '—';

  async function quitarGestor(id: string) {
    if (!confirm(`¿Quitar a ${nombreDe(c.personas, id)} de los gestores? (Sus consumos apuntados no cambian.)`)) return;
    const { error } = await alm().from('gestores').delete().eq('persona_id', id);
    if (error) return aviso(textoError(error.message));
    aviso('Quitado de los gestores'); recargar();
  }
  async function quitarCambio(k: string) {
    const dias2 = { ...R.dias }; delete dias2[k];
    if (await guardarRelevos(empresa!.id, { ...R, dias: dias2 })) { aviso('Cambio quitado'); recargar(); }
  }

  return (
    <section className="tarjeta-seccion" aria-label="Gestores y relevos">
      <h2 className="titulo-ir">Gestores y relevos</h2>
      <p className="nota">Se pone una semana quién está en cada relevo y las siguientes salen solas por la rotación ({Object.entries(R.rotacion).map(([a, b]) => `${a} → ${b}`).join(', ') || 'sin rotación'}). Las bajas y sustituciones, como cambio de un día. Al apuntar un consumo, el gestor pone su relevo solo.</p>
      <div className="buscar-mas">
        <button type="button" className="boton sec peq" aria-label="Semana anterior" onClick={() => setLun(sumarDias(lun, -7))}>‹</button>
        <b className="semana-txt">Semana del {fLarga(lun)}{guardada ? '' : ' (por rotación)'}</b>
        <button type="button" className="boton sec peq" aria-label="Semana siguiente" onClick={() => setLun(sumarDias(lun, 7))}>›</button>
      </div>
      <div className="lista">
        {RELEVOS.map((r) => (
          <button key={r} type="button" className="fila" onClick={() => setEditar({ relevo: r, dia: null })}>
            <span className="fila-txt"><b>{r}</b><small>{nombres(gestoresEn(c, lun, r))}</small></span>
            <span className="fila-flecha" aria-hidden="true">›</span>
          </button>))}
      </div>
      {cambiosSemana.length > 0 && <>
        <h3 className="grupo-lista">Cambios de un día esta semana</h3>
        <ul className="lista-simple">{cambiosSemana.map((k) => { const [f, r] = k.split('|');
          return <li key={k}>{fLarga(f)} · {r}: <b>{nombres(R.dias[k])}</b> <button type="button" className="enlace" onClick={() => quitarCambio(k)}>Quitar</button></li>; })}</ul></>}
      <div className="acciones-cal">
        <button type="button" className="boton sec peq" onClick={() => setEditar({ relevo: RELEVOS[0], dia: hoy() })}>Cambio de un día</button>
        <button type="button" className="boton sec peq" onClick={() => setRotacion(true)}>Rotación</button>
      </div>
      <h3 className="grupo-lista">Gestores ({gestores.length})</h3>
      <ul className="lista-simple">{gestores.map((p) => <li key={p.id}>{p.nombre}{p.baja ? ' (de baja)' : ''} <button type="button" className="enlace" onClick={() => quitarGestor(p.id)}>Quitar</button></li>)}</ul>
      <button type="button" className="boton sec peq" onClick={() => setNuevo(true)}>+ Gestor</button>
      {editar && <EditarRelevo c={c} lun={lun} relevo={editar.relevo} dia={editar.dia} alCerrar={() => setEditar(null)} alGuardar={() => { setEditar(null); recargar(); }} />}
      {nuevo && <NuevoGestor c={c} alCerrar={() => setNuevo(false)} alGuardar={() => { setNuevo(false); recargar(); }} />}
      {rotacion && <Rotacion c={c} alCerrar={() => setRotacion(false)} alGuardar={() => { setRotacion(false); recargar(); }} />}
    </section>
  );
}

/** Quién está en un relevo: toda la semana (desde ese lunes) o solo un día. */
function EditarRelevo({ c, lun, relevo, dia, alCerrar, alGuardar }: { c: Catalogo; lun: string; relevo: string; dia: string | null; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const R = c.ajustes.gestores;
  const [r, setR] = useState(relevo);
  const [f, setF] = useState(dia ?? '');
  const [sel, setSel] = useState<Set<string>>(new Set(gestoresEn(c, dia ?? lun, relevo)));
  const gestores = c.personas.filter((p) => c.gestores.has(p.id) && !p.baja);
  async function guardar() {
    let nuevo: Relevos;
    if (dia !== null) {
      if (!f) return aviso('Pon el día.');
      nuevo = { ...R, dias: { ...R.dias, [`${f}|${r}`]: [...sel] } };
    } else {
      // la semana entera: se guarda la semana con los tres relevos (los otros, como estaban)
      const semana = Object.fromEntries(RELEVOS.map((u) => [u, u === r ? [...sel] : gestoresEn(c, lun, u)]));
      nuevo = { ...R, semanas: { ...R.semanas, [lun]: semana } };
    }
    if (await guardarRelevos(empresa!.id, nuevo)) { aviso('Guardado'); alGuardar(); }
  }
  return (
    <Ventana titulo={dia !== null ? 'Cambio de un día' : `${relevo} · semana del ${fLarga(lun)}`} alCerrar={alCerrar}
      pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      {dia !== null && <div className="fila-campos">
        <label className="campo"><span>Día</span><input type="date" value={f} onChange={(e) => { setF(e.target.value); if (e.target.value) setSel(new Set(gestoresEn(c, e.target.value, r))); }} /></label>
        <label className="campo"><span>Relevo</span><select value={r} onChange={(e) => { setR(e.target.value); if (f) setSel(new Set(gestoresEn(c, f, e.target.value))); }}>
          {RELEVOS.map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>}
      <fieldset className="maquinas-varias"><legend>Quién está</legend>
        {gestores.map((p) => <label key={p.id} className="check"><input type="checkbox" checked={sel.has(p.id)}
          onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n; })} />{p.nombre}</label>)}
      </fieldset>
      <p className="nota">{dia !== null ? 'Solo para ese día y relevo (bajas, sustituciones).' : 'Desde esta semana; las siguientes salen solas por la rotación.'}</p>
    </Ventana>
  );
}

/** Añadir un gestor: una ficha de trabajador de la unidad que aún no lo es. */
function NuevoGestor({ c, alCerrar, alGuardar }: { c: Catalogo; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [p, setP] = useState('');
  const libres = c.personas.filter((x) => !x.baja && !c.gestores.has(x.id));
  async function guardar() {
    if (!p) return aviso('Elige quién.');
    const { error } = await alm().from('gestores').insert({ persona_id: p, empresa_id: empresa!.id });
    if (error) return aviso(textoError(error.message));
    aviso('Añadido a los gestores'); alGuardar();
  }
  return (
    <Ventana titulo="Nuevo gestor" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Añadir</button>}>
      <label className="campo"><span>Quién</span><select value={p} onChange={(e) => setP(e.target.value)}><option value="">Elige</option>
        {libres.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
      <p className="nota">Si no está en la lista, primero dale de alta en Configuración → Trabajadores.</p>
    </Ventana>
  );
}

/** La rotación: a qué relevo pasa cada uno la semana siguiente. */
function Rotacion({ c, alCerrar, alGuardar }: { c: Catalogo; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const R = c.ajustes.gestores;
  const [rot, setRot] = useState<Record<string, string>>(Object.fromEntries(RELEVOS.map((u) => [u, R.rotacion[u] ?? u])));
  async function guardar() {
    if (new Set(Object.values(rot)).size !== RELEVOS.length) return aviso('Cada relevo tiene que pasar a uno distinto.');
    if (await guardarRelevos(empresa!.id, { ...R, rotacion: rot })) { aviso('Rotación guardada'); alGuardar(); }
  }
  return (
    <Ventana titulo="Rotación de los relevos" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <p className="nota" style={{ marginTop: 0 }}>Quien está en un relevo, a cuál pasa la semana siguiente. «Igual» = no rotan.</p>
      {RELEVOS.map((u) => (
        <label key={u} className="campo"><span>{u} pasa a</span>
          <select value={rot[u]} onChange={(e) => setRot((x) => ({ ...x, [u]: e.target.value }))}>
            {RELEVOS.map((v) => <option key={v} value={v}>{v === u ? `${v} (igual)` : v}</option>)}</select></label>))}
    </Ventana>
  );
}
