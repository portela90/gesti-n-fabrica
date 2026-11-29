// Almacén → Ajustes (decidido por Cristian el 28/11: cada lista o ajuste, con su pantalla, para cambiarlo sin programar).
// Gestores de relevo (una semana guardada y las siguientes por la rotación) y pistones (diámetros, motivos, destinos del usado,
// a qué Ø se rebaja cada uno al recuperarlo, taller, plazo y chatarra).
// Lo cambian el encargado y el administrador (almacen.dotacion.editar).
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { CONF_VACIA, type ConfPistones, type Destino } from './pistones';
import { confRecambios, type Seccion } from './recambios';
import { confContenedores, type Largo } from './contenedores';
import { useAceites } from './Aceites';
import { confAceites, type Contador } from './aceites';
import { pasosDe, TIPOS, type Paso, type TipoPaso } from './ronda';
import { confAverias, type Causa } from './averias';
import { confAprob } from './Aprobaciones';
import { confPlanos } from './Planos';
import { alm, fLarga, gestoresEn, hoy, lunes, nombreDe, RELEVOS, sumarDias, textoError, type Catalogo, type Relevos } from './datos';

export function Ajustes({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { puede } = useSesion();
  if (!puede('almacen.dotacion.editar')) return <div className="vacio"><p>Los ajustes del almacén los cambian el encargado y el administrador.</p></div>;
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>Aquí se cambian las listas y ajustes del almacén sin tener que programar. Todo queda en el historial.</p>
      <GestoresRelevos c={c} recargar={recargar} />
      <AjustesPistones c={c} recargar={recargar} />
      <AjustesRecambios c={c} recargar={recargar} />
      <AjustesContenedores c={c} recargar={recargar} />
      <AjustesAceites c={c} recargar={recargar} />
      <AjustesRonda c={c} recargar={recargar} />
      <AjustesAverias c={c} recargar={recargar} />
      <AjustesAprobaciones c={c} recargar={recargar} />
      <AjustesConsumos c={c} recargar={recargar} />
      <AjustesPlanos c={c} recargar={recargar} />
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

const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'destino';

/** Pistones: las listas que en la vieja estaban escritas en el programa. */
function AjustesPistones({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = { ...CONF_VACIA, ...((c.ajustesCrudos.get('pistones') ?? {}) as Partial<ConfPistones>) };
  const ch = (c.ajustesCrudos.get('chatarra') ?? {}) as { eur_kg_ref?: number; pesos?: Record<string, number> };
  const [diam, setDiam] = useState(ini.diametros.join('\n'));
  const [motivos, setMotivos] = useState(ini.motivos.join('\n'));
  const [destinos, setDestinos] = useState<Destino[]>(ini.destinos);
  const [rebaje, setRebaje] = useState<Record<string, string[]>>(ini.rebaje);
  const [taller, setTaller] = useState(ini.taller ?? '');
  const [plazo, setPlazo] = useState(String(ini.plazo_defecto ?? 28));
  const [familia, setFamilia] = useState(ini.familia);
  const [eurKg, setEurKg] = useState(ch.eur_kg_ref != null ? String(ch.eur_kg_ref) : '');
  const [pesos, setPesos] = useState<Record<string, string>>(Object.fromEntries(Object.entries(ch.pesos ?? {}).map(([k, v]) => [k, String(v)])));
  const lineas = (t: string) => [...new Set(t.split('\n').map((x) => x.trim()).filter(Boolean))];
  const D = lineas(diam);
  async function guardar() {
    if (!D.length) return aviso('Pon al menos un diámetro.');
    if (destinos.some((x) => !x.nombre.trim())) return aviso('Cada destino del usado necesita un nombre.');
    const conf: ConfPistones = { familia, diametros: D, motivos: lineas(motivos), destinos: destinos.map((x) => ({ ...x, nombre: x.nombre.trim() })),
      rebaje: Object.fromEntries(D.map((d) => [d, (rebaje[d] ?? []).filter((x) => D.includes(x))])), taller: taller || null, plazo_defecto: Number(plazo) || 28 };
    const r1 = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'pistones', p_valor: conf });
    const r2 = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'chatarra', p_valor: {
      eur_kg_ref: Number(eurKg.replace(',', '.')) || null, pesos: Object.fromEntries(Object.entries(pesos).filter(([, v]) => Number(v.replace(',', '.')) > 0).map(([k, v]) => [k, Number(v.replace(',', '.'))])) } });
    const e = r1.error ?? r2.error;
    if (e) return aviso(textoError(e.message));
    aviso('Ajustes de pistones guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Pistones">
      <h2 className="titulo-ir">Pistones</h2>
      <div className="fila-campos">
        <label className="campo"><span>Diámetros (uno por línea, en orden)</span><textarea rows={6} value={diam} onChange={(e) => setDiam(e.target.value)} /></label>
        <label className="campo"><span>Motivos del cambio (uno por línea)</span><textarea rows={6} value={motivos} onChange={(e) => setMotivos(e.target.value)} /></label>
      </div>
      <div className="campo"><span>Qué se puede hacer con el pistón usado</span>
        {destinos.map((x, i) => (
          <div key={i} className="fila-destino">
            <input aria-label={`Destino ${i + 1}`} value={x.nombre} onChange={(e) => setDestinos((l) => l.map((y, k) => (k === i ? { ...y, nombre: e.target.value, codigo: y.codigo || slug(e.target.value) } : y)))} />
            <label className="check peq"><input type="checkbox" checked={!!x.zona} onChange={(e) => setDestinos((l) => l.map((y, k) => (k === i ? { ...y, zona: e.target.checked || undefined } : y)))} />va a la zona de usados</label>
            <label className="check peq"><input type="checkbox" checked={!!x.en_eje} onChange={(e) => setDestinos((l) => l.map((y, k) => (k === i ? { ...y, en_eje: e.target.checked || undefined } : y)))} />queda en el eje</label>
            <button type="button" className="enlace" onClick={() => setDestinos((l) => l.filter((_, k) => k !== i))}>Quitar</button>
          </div>))}
        <button type="button" className="boton sec peq" onClick={() => setDestinos((l) => [...l, { codigo: '', nombre: '' }])}>+ Destino</button>
      </div>
      <div className="campo"><span>Al recuperarlo, a qué diámetros se puede rebajar cada uno (el primero marcado es el habitual)</span>
        <div className="tabla-scroll"><table className="tabla-inventario"><tbody>{D.map((d) => (
          <tr key={d}><td><b>{d}</b></td><td>{D.filter((x) => x !== d).map((x) => (
            <label key={x} className="check peq en-linea"><input type="checkbox" checked={(rebaje[d] ?? []).includes(x)}
              onChange={(e) => setRebaje((r) => ({ ...r, [d]: e.target.checked ? [...(r[d] ?? []), x] : (r[d] ?? []).filter((y) => y !== x) }))} />{x}</label>))}
            {!(rebaje[d] ?? []).length && <small className="suave"> no se recupera</small>}</td></tr>))}</tbody></table></div>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Taller que los recupera</span><select value={taller} onChange={(e) => setTaller(e.target.value)}><option value="">—</option>
          {c.proveedores.filter((p) => !p.baja || p.id === taller).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Plazo si el proveedor no lo dice (días)</span><input inputMode="numeric" value={plazo} onChange={(e) => setPlazo(e.target.value)} /></label>
        <label className="campo"><span>Familia de los pistones</span><select value={familia} onChange={(e) => setFamilia(e.target.value)}>
          {c.familias.map((f) => <option key={f.id} value={f.codigo}>{f.nombre}</option>)}</select></label>
      </div>
      <div className="campo"><span>Chatarra: precio de referencia (€/kg) y peso de un pistón de cada Ø (kg, si se sabe)</span>
        <div className="fila-campos">
          <label className="campo"><span>€/kg</span><input inputMode="decimal" value={eurKg} onChange={(e) => setEurKg(e.target.value)} /></label>
          {D.map((d) => <label key={d} className="campo"><span>{d}</span><input inputMode="decimal" value={pesos[d] ?? ''} placeholder="kg" onChange={(e) => setPesos((p) => ({ ...p, [d]: e.target.value }))} /></label>)}
        </div>
        <small className="nota">Si no pones el peso, sale de los viajes a la chatarrería (kilos ÷ pistones). El €/kg, de lo que pagan; si no, este de referencia.</small>
      </div>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de pistones</button>
    </section>
  );
}

function AjustesRecambios({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = confRecambios(c);
  const [secciones, setSecciones] = useState<(Seccion & { gruposTxt: string })[]>(ini.secciones.map((x) => ({ ...x, gruposTxt: (x.grupos ?? []).join('\n') })));
  const [motivos, setMotivos] = useState(ini.motivos.join('\n'));
  const [rotura, setRotura] = useState(ini.motivos_rotura.join('\n'));
  const [patron, setPatron] = useState(ini.tolvas.patron);
  const lineas = (t: string) => [...new Set(t.split('\n').map((x) => x.trim().toUpperCase()).filter(Boolean))];
  const cambia = (i: number, v: Partial<Seccion & { gruposTxt: string }>) => setSecciones((l) => l.map((x, k) => (k === i ? { ...x, ...v } : x)));
  async function guardar() {
    if (secciones.some((x) => !x.nombre.trim() || !x.familia)) return aviso('Cada sección necesita un nombre y una familia.');
    const S: Seccion[] = secciones.map(({ gruposTxt, ...x }) => ({ ...x, nombre: x.nombre.trim(), uno: x.uno.trim() || x.nombre.trim().toLowerCase(), codigo: x.codigo || slug(x.nombre),
      por_maquina: Math.max(1, Math.min(12, Number(x.por_maquina) || 1)), grupos: gruposTxt.split('\n').map((g) => g.trim()).filter(Boolean) }));
    const valor = { ...((c.ajustesCrudos.get('recambios') ?? {}) as object), secciones: S, motivos: lineas(motivos), motivos_rotura: lineas(rotura), tolvas: { ...ini.tolvas, patron: patron.trim() } };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'recambios', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Ajustes de barras y horno guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Barras y horno">
      <h2 className="titulo-ir">Barras y horno</h2>
      <div className="campo"><span>Secciones (cada una es una pestaña con las piezas de su familia)</span>
        {secciones.map((x, i) => (
          <div key={i} className="recuento-eje">
            <div className="fila-campos">
              <label className="campo"><span>Nombre</span><input value={x.nombre} onChange={(e) => cambia(i, { nombre: e.target.value })} /></label>
              <label className="campo"><span>Una pieza se llama</span><input value={x.uno} placeholder="barra expulsora" onChange={(e) => cambia(i, { uno: e.target.value })} /></label>
              <label className="campo"><span>Familia</span><select value={x.familia} onChange={(e) => cambia(i, { familia: e.target.value })}><option value="">Elige…</option>
                {c.familias.map((f) => <option key={f.id} value={f.codigo}>{f.nombre}</option>)}{x.familia && !c.familias.some((f) => f.codigo === x.familia) && <option value={x.familia}>{x.familia} (no existe todavía)</option>}</select></label>
              <label className="campo"><span>Cuántas lleva cada máquina</span><input inputMode="numeric" value={x.por_maquina} onChange={(e) => cambia(i, { por_maquina: Number(e.target.value.replace(/\D/g, '')) || 1 })} /></label>
            </div>
            <label className="check peq"><input type="checkbox" checked={!!x.recuperar} onChange={(e) => cambia(i, { recuperar: e.target.checked || undefined })} />las rotas se pueden guardar para recuperar</label>
            <label className="check peq"><input type="checkbox" checked={!!x.tolvas} onChange={(e) => cambia(i, { tolvas: e.target.checked || undefined })} />lleva las tolvas (quitadas, al taller y de vuelta)</label>
            <label className="campo"><span>Grupos para ordenar las piezas (uno por línea; vacío = sin grupos)</span><textarea rows={3} value={x.gruposTxt} onChange={(e) => cambia(i, { gruposTxt: e.target.value })} /></label>
            <button type="button" className="enlace" onClick={() => { if (confirm(`¿Quitar la sección ${x.nombre}? Las piezas no se borran.`)) setSecciones((l) => l.filter((_, k) => k !== i)); }}>Quitar sección</button>
          </div>))}
        <button type="button" className="boton sec peq" onClick={() => setSecciones((l) => [...l, { codigo: '', nombre: '', uno: '', familia: '', por_maquina: 1, gruposTxt: '' }])}>+ Sección</button>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Motivos del cambio (uno por línea; «OTRO» pide escribirlo)</span><textarea rows={6} value={motivos} onChange={(e) => setMotivos(e.target.value)} /></label>
        <label className="campo"><span>Motivos de rotura (preguntan si se guarda para recuperar)</span><textarea rows={3} value={rotura} onChange={(e) => setRotura(e.target.value)} /></label>
        <label className="campo"><span>Las tolvas son las piezas cuyo nombre o grupo lleva</span><input value={patron} onChange={(e) => setPatron(e.target.value)} /></label>
      </div>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de barras y horno</button>
    </section>
  );
}

function AjustesContenedores({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = confContenedores(c);
  const [largos, setLargos] = useState<Largo[]>(ini.largos);
  const [diams, setDiams] = useState(ini.diametros.map((d) => `${d.num}=${d.d}`).join('\n'));
  const [tipos, setTipos] = useState(ini.tipos.join(' '));
  const [pegs, setPegs] = useState(ini.pegatinas.join('\n'));
  const [retirar, setRetirar] = useState(ini.pegatina_retirar ?? '');
  const [abierto, setAbierto] = useState<number | null>(null);
  const maquinas = c.maquinas.filter((m) => !m.baja).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const cambia = (i: number, v: Partial<Largo>) => setLargos((l) => l.map((x, k) => (k === i ? { ...x, ...v } : x)));
  async function guardar() {
    const D = diams.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [num, d] = x.split('=').map((y) => y.trim()); return { num, d: Number(d) }; });
    if (D.some((d) => !d.num || !(d.d > 0))) return aviso('Cada Ø va en una línea así: 1=60 (número del panel = Ø en mm).');
    if (largos.some((l) => !l.letra.trim() || !(l.mm > 0))) return aviso('Cada largo necesita su letra y sus mm.');
    const valor = { ...((c.ajustesCrudos.get('contenedores') ?? {}) as object), largos: largos.map((l) => ({ ...l, letra: l.letra.trim().toUpperCase() })), diametros: D,
      tipos: [...new Set(tipos.toUpperCase().split(/[\s,]+/).filter(Boolean))], pegatinas: [...new Set(pegs.split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean))], pegatina_retirar: retirar.trim().toLowerCase() || null };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'contenedores', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Ajustes de contenedores guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Contenedores">
      <h2 className="titulo-ir">Contenedores</h2>
      <div className="campo"><span>Largos del panel (letra, mm, color y qué máquinas lo llevan)</span>
        {largos.map((l, i) => (
          <div key={i} className="recuento-eje">
            <div className="fila-campos">
              <label className="campo"><span>Letra</span><input value={l.letra} maxLength={2} onChange={(e) => cambia(i, { letra: e.target.value })} /></label>
              <label className="campo"><span>Largo (mm)</span><input inputMode="numeric" value={l.mm || ''} onChange={(e) => cambia(i, { mm: Number(e.target.value.replace(/\D/g, '')) })} /></label>
              <label className="campo"><span>Color</span><input type="color" value={l.color || '#cccccc'} onChange={(e) => cambia(i, { color: e.target.value })} /></label>
            </div>
            <button type="button" className="boton-texto" aria-expanded={abierto === i} onClick={() => setAbierto(abierto === i ? null : i)}>
              Máquinas: {l.maquinas.map((id) => c.maquinas.find((m) => m.id === id)?.codigo).filter(Boolean).join(' ') || 'ninguna'} (cambiar)</button>
            {abierto === i && <div className="botones-eleccion" role="group" aria-label={`Máquinas del largo ${l.letra}`}>{maquinas.map((m) => {
              const on = l.maquinas.includes(m.id);
              return <button key={m.id} type="button" className={'boton peq' + (on ? '' : ' sec')} aria-pressed={on}
                onClick={() => cambia(i, { maquinas: on ? l.maquinas.filter((x) => x !== m.id) : [...l.maquinas, m.id] })}>{m.codigo}</button>; })}</div>}
            <button type="button" className="enlace" onClick={() => setLargos((L) => L.filter((_, k) => k !== i))}>Quitar largo</button>
          </div>))}
        <button type="button" className="boton sec peq" onClick={() => setLargos((L) => [...L, { letra: '', mm: 0, color: '#cccccc', maquinas: [] }])}>+ Largo</button>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Ø del panel (uno por línea: número = Ø en mm)</span><textarea rows={5} value={diams} onChange={(e) => setDiams(e.target.value)} /></label>
        <label className="campo"><span>Tipos que existen (letra + número, separados por espacios)</span><textarea rows={5} value={tipos} onChange={(e) => setTipos(e.target.value)} /></label>
        <label className="campo"><span>Pegatinas (una por línea, de menos a más desgaste)</span><textarea rows={3} value={pegs} onChange={(e) => setPegs(e.target.value)} /></label>
        <label className="campo"><span>La pegatina de retirar (se amplía en el taller o se da de baja)</span><select value={retirar} onChange={(e) => setRetirar(e.target.value)}><option value="">Ninguna</option>
          {pegs.split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean).map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
      </div>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de contenedores</button>
    </section>
  );
}

function AjustesAceites({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = confAceites(c);
  const { D, cargar } = useAceites(c);
  const [grupos, setGrupos] = useState(ini.grupos.map((g) => `${g.codigo}=${g.nombre}`).join('\n'));
  const [centro, setCentro] = useState(ini.centro_grg ?? '');
  const [plazo, setPlazo] = useState(String(ini.plazo_defecto ?? 7));
  const [deposito, setDeposito] = useState(ini.deposito ?? '');
  const [edita, setEdita] = useState<Partial<Contador> | null>(null);
  async function guardar() {
    const G = grupos.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [codigo, ...n] = x.split('='); return { codigo: codigo.trim(), nombre: (n.join('=') || codigo).trim() }; });
    const valor = { ...((c.ajustesCrudos.get('aceites') ?? {}) as object), grupos: G, centro_grg: centro || null, plazo_defecto: Number(plazo) || 7, deposito: deposito.trim() || null };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'aceites', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Ajustes de aceites guardados'); recargar();
  }
  async function guardarContador() {
    const k = edita!;
    if (!k.nombre?.trim()) return aviso('Pon el nombre del contador');
    const fila = { nombre: k.nombre.trim(), centro_id: k.centro_id || null, grupo: k.grupo?.trim() || null, articulo_id: k.articulo_id || null, unidad: k.unidad?.trim() || 'l',
      densidad: k.densidad ? Number(String(k.densidad).replace(',', '.')) : null, capacidad: k.capacidad ? Number(k.capacidad) : null, dias: k.dias ?? 'laborables', orden: Number(k.orden) || 0,
      pista: k.pista?.trim() || null };
    const r = k.id ? await alm().from('contadores').update(fila).eq('id', k.id)
      : await alm().from('contadores').insert({ ...fila, empresa_id: empresa!.id, codigo: `${(fila.grupo ?? fila.nombre).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}` });
    if (r.error) return aviso(textoError(r.error.message));
    aviso('Contador guardado'); setEdita(null); cargar();
  }
  async function baja(k: Contador) {
    if (!confirm(`¿Dar de baja el contador ${k.nombre}? Sus lecturas se conservan.`)) return;
    const { error } = await alm().from('contadores').update({ baja: new Date().toISOString() }).eq('id', k.id);
    if (error) return aviso(textoError(error.message));
    cargar();
  }
  const nave = (id: string | null) => (id ? c.centros.find((x) => x.id === id)?.nombre ?? '' : 'sin nave');
  return (
    <section className="tarjeta-seccion" aria-label="Aceites y contadores">
      <h2 className="titulo-ir">Aceites y contadores</h2>
      <div className="campo"><span>Contadores (los que tienen el mismo grupo tiran de los mismos GRG o del mismo depósito)</span>
        <div className="lista">{(D?.contadores ?? []).filter((k) => !k.baja).map((k) => (
          <div key={k.id} className="fila"><span className="fila-txt"><b>{k.nombre} · {nave(k.centro_id)}</b>
            <small>{[k.grupo ? `grupo ${k.grupo}` : null, k.articulo_id ? nombreDe(c.articulos, k.articulo_id) : null, k.densidad ? `${k.densidad} kg/l` : null, k.capacidad ? `GRG ${k.capacidad} l` : null, k.unidad, k.dias === 'todos' ? 'todos los días' : 'laborables'].filter(Boolean).join(' · ')}</small></span>
            <button type="button" className="boton sec peq" onClick={() => setEdita({ ...k })}>Cambiar</button>
            <button type="button" className="enlace" onClick={() => baja(k)}>Baja</button></div>))}</div>
        <button type="button" className="boton sec peq" onClick={() => setEdita({ unidad: 'l', dias: 'laborables' })}>+ Contador</button>
      </div>
      {edita && <div className="recuento-eje">
        <div className="fila-campos">
          <label className="campo"><span>Nombre</span><input value={edita.nombre ?? ''} onChange={(e) => setEdita({ ...edita, nombre: e.target.value })} /></label>
          <label className="campo"><span>Nave</span><select value={edita.centro_id ?? ''} onChange={(e) => setEdita({ ...edita, centro_id: e.target.value || null })}><option value="">Sin nave (se lee aparte)</option>
            {c.centros.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
          <label className="campo"><span>Grupo</span><input value={edita.grupo ?? ''} placeholder="p. ej. e220" onChange={(e) => setEdita({ ...edita, grupo: e.target.value })} /></label>
          <label className="campo"><span>Artículo que se gasta</span><select value={edita.articulo_id ?? ''} onChange={(e) => setEdita({ ...edita, articulo_id: e.target.value || null })}><option value="">—</option>
            {c.articulos.filter((a) => !a.baja).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
          <label className="campo"><span>Unidad</span><input value={edita.unidad ?? 'l'} onChange={(e) => setEdita({ ...edita, unidad: e.target.value })} /></label>
          <label className="campo"><span>Densidad (kg/l)</span><input inputMode="decimal" value={edita.densidad ?? ''} onChange={(e) => setEdita({ ...edita, densidad: e.target.value as unknown as number })} /></label>
          <label className="campo"><span>Litros del GRG (vacío = sin GRG)</span><input inputMode="numeric" value={edita.capacidad ?? ''} onChange={(e) => setEdita({ ...edita, capacidad: e.target.value as unknown as number })} /></label>
          <label className="campo"><span>Se lee</span><select value={edita.dias ?? 'laborables'} onChange={(e) => setEdita({ ...edita, dias: e.target.value as Contador['dias'] })}>
            <option value="laborables">Los días laborables</option><option value="todos">Todos los días</option></select></label>
          <label className="campo"><span>Orden</span><input inputMode="numeric" value={edita.orden ?? 0} onChange={(e) => setEdita({ ...edita, orden: Number(e.target.value) || 0 })} /></label>
        </div>
        <label className="campo"><span>Para leerlo con una foto: cómo es y qué número leer (vacío = sin foto)</span><textarea rows={3} value={edita.pista ?? ''} placeholder="p. ej. Contador mecánico: lee solo la fila de abajo, la que pone TOTALE" onChange={(e) => setEdita({ ...edita, pista: e.target.value })} /></label>
        <div className="acciones-cal"><button type="button" className="boton peq" onClick={guardarContador}>Guardar contador</button><button type="button" className="boton sec peq" onClick={() => setEdita(null)}>Cancelar</button></div>
      </div>}
      <div className="fila-campos">
        <label className="campo"><span>Grupos de productos (uno por línea: código=nombre; el código va en la ficha del artículo)</span><textarea rows={4} value={grupos} onChange={(e) => setGrupos(e.target.value)} /></label>
        <label className="campo"><span>Nave donde están los GRG (allí se apuntan sus cambios)</span><select value={centro} onChange={(e) => setCentro(e.target.value)}><option value="">—</option>
          {c.centros.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
        <label className="campo"><span>Plazo de entrega si el artículo no tiene (días)</span><input inputMode="numeric" value={plazo} onChange={(e) => setPlazo(e.target.value)} /></label>
        <label className="campo"><span>Grupo del depósito (glicol)</span><input value={deposito} placeholder="p. ej. gli" onChange={(e) => setDeposito(e.target.value)} /></label>
      </div>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de aceites</button>
    </section>
  );
}

function AjustesRonda({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const { D } = useAceites(c);
  const [pasos, setPasos] = useState<Paso[]>(pasosDe(c));
  const [edita, setEdita] = useState<number | null>(null);
  const mover = (i: number, d: number) => setPasos((L) => { const n = [...L]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const cambia = (i: number, v: Partial<Paso>) => setPasos((L) => L.map((x, k) => (k === i ? { ...x, ...v } : x)));
  async function guardar() {
    if (pasos.some((x) => !x.titulo.trim())) return aviso('Cada paso necesita un título.');
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'ronda', p_valor: { ...((c.ajustesCrudos.get('ronda') ?? {}) as object), pasos } });
    if (error) return aviso(textoError(error.message));
    aviso('Ronda guardada'); setEdita(null); recargar();
  }
  const K = (D?.contadores ?? []).filter((k) => !k.baja);
  const nombreK = (k: Contador) => `${k.nombre}${k.centro_id ? ` · ${c.centros.find((x) => x.id === k.centro_id)?.nombre ?? ''}` : ''}`;
  return (
    <section className="tarjeta-seccion" aria-label="Ronda de consumos">
      <h2 className="titulo-ir">Ronda de consumos</h2>
      <p className="nota">Los pasos de la vuelta de cada mañana, en el orden en que se anda.</p>
      <div className="lista-recuento">{pasos.map((x, i) => (
        <div key={x.id} className="recuento-eje">
          <div className="recuento-cab"><span><b>{i + 1}. {x.titulo}</b> <small>· {TIPOS[x.tipo]}</small></span>
            <span className="botones-eleccion">
              <button type="button" className="boton sec peq" aria-label={`Subir ${x.titulo}`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
              <button type="button" className="boton sec peq" aria-label={`Bajar ${x.titulo}`} disabled={i === pasos.length - 1} onClick={() => mover(i, 1)}>↓</button>
              <button type="button" className="boton sec peq" onClick={() => setEdita(edita === i ? null : i)}>Cambiar</button>
              <button type="button" className="enlace" onClick={() => { if (confirm(`¿Quitar el paso ${x.titulo}?`)) setPasos((L) => L.filter((_, k) => k !== i)); }}>Quitar</button></span></div>
          {edita === i && <div className="fila-campos">
            <label className="campo"><span>Título</span><input value={x.titulo} onChange={(e) => cambia(i, { titulo: e.target.value })} /></label>
            <label className="campo"><span>Explicación</span><input value={x.sub ?? ''} onChange={(e) => cambia(i, { sub: e.target.value })} /></label>
            <label className="campo"><span>Qué se hace</span><select value={x.tipo} onChange={(e) => cambia(i, { tipo: e.target.value as TipoPaso })}>
              {(Object.keys(TIPOS) as TipoPaso[]).map((t) => <option key={t} value={t}>{TIPOS[t]}</option>)}</select></label>
            {x.tipo === 'contadores' && <div className="campo"><span>Contadores</span><div className="botones-eleccion" role="group" aria-label={`Contadores de ${x.titulo}`}>{K.map((k) => {
              const on = (x.contadores ?? []).includes(k.id);
              return <button key={k.id} type="button" className={'boton peq' + (on ? '' : ' sec')} aria-pressed={on}
                onClick={() => cambia(i, { contadores: on ? (x.contadores ?? []).filter((y) => y !== k.id) : [...(x.contadores ?? []), k.id] })}>{nombreK(k)}</button>; })}</div></div>}
            {x.tipo === 'pistones' && <label className="campo"><span>Nave</span><select value={x.centro ?? ''} onChange={(e) => cambia(i, { centro: e.target.value || null })}><option value="">—</option>
              {c.centros.filter((y) => !y.baja).map((y) => <option key={y.id} value={y.id}>{y.nombre}</option>)}</select></label>}
            {x.tipo === 'consumo' && <>
              <label className="campo"><span>Artículo</span><select value={x.articulo ?? ''} onChange={(e) => cambia(i, { articulo: e.target.value || null })}><option value="">—</option>
                {c.articulos.filter((a) => !a.baja).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
              <label className="campo"><span>Almacén</span><select value={x.almacen ?? ''} onChange={(e) => cambia(i, { almacen: e.target.value || null })}><option value="">—</option>
                {c.almacenes.filter((a) => !a.baja).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
              <label className="campo"><span>Cantidad de uno (p. ej. 25 kg un saco)</span><input inputMode="decimal" value={x.cantidad ?? ''} onChange={(e) => cambia(i, { cantidad: Number(e.target.value.replace(',', '.')) || undefined })} /></label>
              <label className="campo"><span>Se cuenta en (p. ej. saco)</span><input value={x.unidad ?? ''} onChange={(e) => cambia(i, { unidad: e.target.value || undefined })} /></label></>}
            {x.tipo === 'hecho' && <label className="campo"><span>Enlace para abrir (opcional)</span><input value={x.enlace ?? ''} placeholder="https://…" onChange={(e) => cambia(i, { enlace: e.target.value.trim() || null })} /></label>}
          </div>}
        </div>))}</div>
      <div className="acciones-cal">
        <button type="button" className="boton sec peq" onClick={() => { setPasos((L) => [...L, { id: `p${Date.now().toString(36)}`, tipo: 'hecho', titulo: 'Paso nuevo' }]); setEdita(pasos.length); }}>+ Paso</button>
        <button type="button" className="boton" onClick={guardar}>Guardar la ronda</button>
      </div>
    </section>
  );
}

function AjustesAverias({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = confAverias(c);
  const [causas, setCausas] = useState<Causa[]>(ini.causas);
  const [preguntar, setPreguntar] = useState(ini.preguntar.join('\n'));
  const [que, setQue] = useState(ini.que.join('\n'));
  const [origen, setOrigen] = useState(ini.limpieza.origen);
  const [desde, setDesde] = useState(ini.limpieza.desde);
  const [motivos, setMotivos] = useState(ini.limpieza.motivos.join('\n'));
  const lineas = (t: string, may = true) => [...new Set(t.split('\n').map((x) => (may ? x.trim().toUpperCase() : x.trim())).filter(Boolean))];
  async function guardar() {
    if (causas.some((x) => !x.nombre.trim())) return aviso('Cada causa necesita un nombre.');
    const valor = { ...((c.ajustesCrudos.get('averias') ?? {}) as object), causas: causas.map((x) => ({ ...x, nombre: x.nombre.trim() })), preguntar: lineas(preguntar), que: lineas(que, false),
      limpieza: { origen: origen.trim(), desde, motivos: lineas(motivos) } };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'averias', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Ajustes de averías guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Averías">
      <h2 className="titulo-ir">Averías</h2>
      <div className="campo"><span>Causas (y si suelen ser evitables)</span>
        {causas.map((x, i) => (
          <div key={i} className="fila-destino">
            <input aria-label={`Causa ${i + 1}`} value={x.nombre} onChange={(e) => setCausas((l) => l.map((y, k) => (k === i ? { ...y, nombre: e.target.value } : y)))} />
            <select aria-label={`Evitable ${i + 1}`} value={x.evitable == null ? '' : String(x.evitable)} onChange={(e) => setCausas((l) => l.map((y, k) => (k === i ? { ...y, evitable: e.target.value === '' ? null : e.target.value === 'true' } : y)))}>
              <option value="true">Evitable</option><option value="false">No evitable</option><option value="">Depende</option></select>
            <button type="button" className="enlace" onClick={() => setCausas((l) => l.filter((_, k) => k !== i))}>Quitar</button>
          </div>))}
        <button type="button" className="boton sec peq" onClick={() => setCausas((l) => [...l, { nombre: '', evitable: null }])}>+ Causa</button>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Motivos que preguntan «¿es por una avería?» al apuntar un cambio (uno por línea)</span><textarea rows={4} value={preguntar} onChange={(e) => setPreguntar(e.target.value)} /></label>
        <label className="campo"><span>Lo que más se rompe (botones al abrir una avería)</span><textarea rows={4} value={que} onChange={(e) => setQue(e.target.value)} /></label>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Cambios de Limpieza: su origen lleva</span><input value={origen} onChange={(e) => setOrigen(e.target.value)} /></label>
        <label className="campo"><span>Revisar los de desde</span><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="campo"><span>Con estos motivos (o sin motivo)</span><textarea rows={4} value={motivos} onChange={(e) => setMotivos(e.target.value)} /></label>
      </div>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de averías</button>
    </section>
  );
}

function AjustesAprobaciones({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = confAprob(c) ?? {};
  const [desde, setDesde] = useState(ini.desde ?? hoy());
  const [eur, setEur] = useState(ini.salida_eur != null ? String(ini.salida_eur) : '');
  const [baja, setBaja] = useState(ini.baja_eje !== false);
  async function guardar() {
    const n = eur.trim() === '' ? null : Number(eur.replace(',', '.'));
    if (n != null && (!Number.isFinite(n) || n < 0)) return aviso('El importe tiene que ser un número.');
    const valor = { ...((c.ajustesCrudos.get('aprobaciones') ?? {}) as object), desde, salida_eur: n, baja_eje: baja };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'aprobaciones', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Ajustes de aprobaciones guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Aprobaciones">
      <h2 className="titulo-ir">Aprobaciones</h2>
      <p className="nota">Qué pide el visto bueno de quien tiene el permiso «Dar el visto bueno».</p>
      <div className="fila-campos">
        <label className="campo"><span>Salidas de más de (€, vacío = ninguna)</span><input inputMode="decimal" value={eur} onChange={(e) => setEur(e.target.value)} /></label>
        <label className="campo"><span>Desde el</span><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
      </div>
      <label className="casilla"><input type="checkbox" checked={baja} onChange={(e) => setBaja(e.target.checked)} /> Las bajas de ejes</label>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de aprobaciones</button>
    </section>
  );
}

/** Lo que gasta Limpieza (u otra unidad) del almacén: desde cuándo descuenta, de qué almacén sale cada artículo y los puntos que se reponen. */
interface ConfConsumos { desde?: string | null; almacenes?: Record<string, string>; reponer?: Record<string, Record<string, string>> }
function AjustesConsumos({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = (c.ajustesCrudos.get('consumos') ?? {}) as ConfConsumos;
  const [desde, setDesde] = useState(ini.desde ?? '');
  const [alms, setAlms] = useState<{ art: string; alm: string }[]>(Object.entries(ini.almacenes ?? {}).map(([art, alm]) => ({ art, alm })));
  const [rep, setRep] = useState<{ art: string; nave: string; alm: string }[]>(Object.entries(ini.reponer ?? {}).flatMap(([art, o]) => Object.entries(o).map(([nave, alm]) => ({ art, nave, alm }))));
  const arts = c.articulos.filter((a) => !a.baja).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })), almacenes = c.almacenes.filter((a) => !a.baja);
  const selArt = (v: string, f: (x: string) => void, etq: string) => <select aria-label={etq} value={v} onChange={(e) => f(e.target.value)}><option value="">Artículo…</option>{arts.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>;
  const selAlm = (v: string, f: (x: string) => void, etq: string) => <select aria-label={etq} value={v} onChange={(e) => f(e.target.value)}><option value="">Almacén…</option>{almacenes.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>;
  async function guardar() {
    if (alms.some((x) => !x.art || !x.alm) || rep.some((x) => !x.art || !x.nave.trim() || !x.alm)) return aviso('Completa o quita las filas a medias.');
    const reponer: Record<string, Record<string, string>> = {};
    rep.forEach((x) => { reponer[x.art] = { ...(reponer[x.art] ?? {}), [x.nave.trim()]: x.alm }; });
    const valor = { ...((c.ajustesCrudos.get('consumos') ?? {}) as object), desde: desde || null, almacenes: Object.fromEntries(alms.map((x) => [x.art, x.alm])), reponer };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'consumos', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Guardado'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Lo que gasta Limpieza">
      <h2 className="titulo-ir">Lo que gasta Limpieza</h2>
      <p className="nota">Las tareas de Limpieza que gastan material (cambiar un bidón, un GRG, una saca…) lo descuentan solas de aquí al terminarse. Sale del almacén que pongas abajo; si no, del principal del artículo o del general.</p>
      <label className="campo"><span>Descontar desde el (vacío = todavía no; se pone el día del cambio)</span><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
      <div className="campo"><span>De qué almacén sale</span>
        {alms.map((x, i) => <div key={i} className="fila-destino">
          {selArt(x.art, (v) => setAlms((l) => l.map((y, k) => (k === i ? { ...y, art: v } : y))), `Artículo ${i + 1}`)}
          {selAlm(x.alm, (v) => setAlms((l) => l.map((y, k) => (k === i ? { ...y, alm: v } : y))), `Almacén ${i + 1}`)}
          <button type="button" className="enlace" onClick={() => setAlms((l) => l.filter((_, k) => k !== i))}>Quitar</button></div>)}
        <button type="button" className="boton sec peq" onClick={() => setAlms((l) => [...l, { art: '', alm: '' }])}>+ Artículo</button></div>
      <div className="campo"><span>Puntos que se reponen (lo que había en el punto de esa nave se da por gastado y lo repuesto pasa a él)</span>
        <datalist id="naves-consumo">{c.centros.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.nombre} />)}</datalist>
        {rep.map((x, i) => <div key={i} className="fila-destino">
          {selArt(x.art, (v) => setRep((l) => l.map((y, k) => (k === i ? { ...y, art: v } : y))), `Artículo del punto ${i + 1}`)}
          <input aria-label={`Nave ${i + 1}`} list="naves-consumo" placeholder="Nave" value={x.nave} onChange={(e) => setRep((l) => l.map((y, k) => (k === i ? { ...y, nave: e.target.value } : y)))} />
          {selAlm(x.alm, (v) => setRep((l) => l.map((y, k) => (k === i ? { ...y, alm: v } : y))), `Punto ${i + 1}`)}
          <button type="button" className="enlace" onClick={() => setRep((l) => l.filter((_, k) => k !== i))}>Quitar</button></div>)}
        <button type="button" className="boton sec peq" onClick={() => setRep((l) => [...l, { art: '', nave: '', alm: '' }])}>+ Punto</button></div>
      <button type="button" className="boton" onClick={guardar}>Guardar lo que gasta Limpieza</button>
    </section>
  );
}

/** Planos: lo que va en el cajetín y qué familias llevan plano (barras, tornillos…). */
function AjustesPlanos({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const ini = confPlanos(c);
  const [emp, setEmp] = useState(ini.empresa);
  const [mat, setMat] = useState(ini.material);
  const [fam, setFam] = useState<Set<string>>(new Set(ini.familias));
  async function guardar() {
    const valor = { ...((c.ajustesCrudos.get('planos') ?? {}) as object), empresa: emp.trim(), material: mat.trim(), familias: [...fam] };
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'planos', p_valor: valor });
    if (error) return aviso(textoError(error.message));
    aviso('Ajustes de los planos guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Planos">
      <h2 className="titulo-ir">Planos</h2>
      <p className="nota">Lo que sale en el cajetín de los planos dibujados con las medidas, y qué familias tienen plano en su ficha.</p>
      <div className="fila-campos">
        <label className="campo"><span>Nombre en el cajetín</span><input value={emp} onChange={(e) => setEmp(e.target.value)} /></label>
        <label className="campo"><span>Material de las barras</span><input value={mat} onChange={(e) => setMat(e.target.value)} /></label>
      </div>
      <fieldset className="maquinas-varias"><legend>Familias con plano</legend>
        {c.familias.map((f) => <label key={f.id} className="check"><input type="checkbox" checked={fam.has(f.codigo)}
          onChange={(e) => setFam((s) => { const n = new Set(s); if (e.target.checked) n.add(f.codigo); else n.delete(f.codigo); return n; })} />{f.nombre}</label>)}
      </fieldset>
      <button type="button" className="boton" onClick={guardar}>Guardar los ajustes de los planos</button>
    </section>
  );
}
