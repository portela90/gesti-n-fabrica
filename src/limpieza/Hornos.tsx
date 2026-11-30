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
import { CorregirHecho, type RegistroHecho } from './CorregirHecho';
import { textoError, type Permite } from './MiDia';

const limp = () => supabase.schema('limpieza');
export interface Horno { id: string; activo_id: string; maquina: string | null; codigo: string; vaciar_dias?: number | null; vaciado_ref?: string | null;
  vaciado_excepcion?: string | null; modelo?: string | null; capacidad_kg?: number | null }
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
      limp().from('hornos').select('id, activo_id, maquina, vaciar_dias, vaciado_ref, vaciado_excepcion, modelo, capacidad_kg').eq('empresa_id', empresa.id),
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
/** Los cambios que se pueden apuntar en cualquier horno: los grupos de piezas de todos (como la vieja: un horno sin piezas puestas
 *  también puede tener un cambio de cono o de tolva; solo que no descuenta nada). Primero los de ese horno. */
const cambiosDe = (D: Datos, horno: string) => {
  const orden = new Map<string, number>(); D.piezas.forEach((p) => orden.set(p.grupo, Math.min(orden.get(p.grupo) ?? 999, p.orden)));
  const suyos = gruposDe(D, horno);
  return [...suyos, ...[...orden.keys()].filter((g) => !suyos.includes(g)).sort((a, b) => (orden.get(a)! - orden.get(b)!) || a.localeCompare(b, 'es'))];
};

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
  const G = horno ? cambiosDe(D, horno) : [];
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
    const sinPieza = grupos.filter((g) => piezas.some((p) => p.grupo === g) && !pz.some((p) => p.grupo === g));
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
            {!piezas.some((p) => p.grupo === g) && <p className="nota">Este horno no tiene piezas puestas para esto: no se descuenta nada del almacén.</p>}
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

const fecha = (t: string | null) => (t ? new Date(t.length === 10 ? `${t}T12:00` : t).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' }) : '');
const hoyISO = () => new Date().toLocaleDateString('sv-SE');
const diasDesde = (t: string) => Math.floor((Date.parse(`${hoyISO()}T12:00`) - Date.parse(`${new Date(t.length === 10 ? `${t}T12:00` : t).toLocaleDateString('sv-SE')}T12:00`)) / 864e5);
const sumar = (f: string, n: number) => { const d = new Date(`${f}T12:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
export interface EstadoMaquina { activo_id: string; codigo: string; nombre: string | null; tipo: string | null; nave: string | null; horno_id: string | null;
  vaciar_dias: number | null; vaciado_excepcion: string | null; ult_limpieza: string | null; ult_limpieza_quien: string | null; ult_vaciado: string | null;
  ult_otra: string | null; ult_otra_que: string | null; ult_otra_quien: string | null; abiertos: number }
type Nivel = 'ok' | 'warn' | 'bad' | 'sin';
/** «Limpiado hace N días» / «Nunca limpiado» (como la vieja). */
export function estadoLimpieza(e: { ult_limpieza: string | null; ult_otra: string | null }, cada?: number | null): { k: Nivel; t: string; d: number | null } {
  if (!e.ult_limpieza) return { k: cada ? 'bad' : 'sin', t: e.ult_otra ? 'Sin limpieza apuntada' : 'Nunca limpiado', d: null };
  const d = diasDesde(e.ult_limpieza);
  // con frecuencia (como la vieja): «Toca hoy», «Atrasado N días» o «Al día · toca en N d»
  if (cada) {
    if (d > cada) return { k: 'bad', t: `Atrasado ${d - cada} día${d - cada > 1 ? 's' : ''}`, d };
    if (d === cada) return { k: 'warn', t: 'Toca hoy', d };
    return { k: 'ok', t: d === 0 ? 'Limpiado hoy' : `Al día · toca en ${cada - d} d`, d };
  }
  return { k: 'sin', t: d === 0 ? 'Limpiado hoy' : `Limpiado hace ${d} día${d > 1 ? 's' : ''}`, d };
}
/** Cada cuántos días toca limpiar cada máquina (limpieza.frecuencias). */
export function useFrecuencias() {
  const { empresa } = useSesion();
  const [F, setF] = useState<Record<string, number>>({});
  const cargar = useCallback(() => { if (!empresa) return; void limp().from('frecuencias').select('activo_id, dias').eq('empresa_id', empresa.id)
    .then(({ data }) => setF(Object.fromEntries(((data ?? []) as { activo_id: string; dias: number }[]).map((x) => [x.activo_id, x.dias])))); }, [empresa]);
  useEffect(() => { cargar(); }, [cargar]);
  return { F, cargar };
}
const FRECUENCIAS: [number | null, string][] = [[null, 'Sin fijar'], [1, 'Cada día'], [7, 'Semanal'], [14, 'Cada 2 semanas'], [30, 'Mensual']];
/** El vaciado de un horno (como la vieja): sin fecha, atrasado, «vaciar antes del…» (30 días antes) o al día. */
export function estadoVaciado(e: { horno_id: string | null; vaciar_dias: number | null; vaciado_excepcion: string | null; ult_vaciado: string | null }): { k: Nivel; t: string } | null {
  if (!e.horno_id || !e.vaciar_dias) return null;
  if (e.vaciado_excepcion) return { k: 'sin', t: `Excepción: ${e.vaciado_excepcion}` };
  if (!e.ult_vaciado) return { k: 'warn', t: 'Vaciado: sin fecha' };
  const rest = e.vaciar_dias - diasDesde(e.ult_vaciado), lim = sumar(e.ult_vaciado, e.vaciar_dias);
  if (rest < 0) return { k: 'bad', t: `Vaciado atrasado ${-rest} d` };
  if (rest <= 30) return { k: 'warn', t: `Vaciar antes del ${new Date(`${lim}T12:00`).toLocaleDateString('es-ES')}` };
  return { k: 'ok', t: `Vaciado hace ${diasDesde(e.ult_vaciado)} d` };
}
const COLOR: Record<Nivel, string> = { ok: 'suave', sin: 'suave', warn: 'aviso-texto', bad: 'error' };

/** «Inyectoras y hornos» (Mi día → «Máquinas»): buscar, por tipo y «Toca vaciar»; al tocar una, su ficha. */
export function Maquinas({ alCerrar, alGuardar }: { alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [L, setL] = useState<EstadoMaquina[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buscar, setBuscar] = useState('');
  const [tipo, setTipo] = useState<string>('');
  const [vaciar, setVaciar] = useState(false);
  const [ficha, setFicha] = useState<string | null>(null);
  const { F: frec, cargar: cargarFrec } = useFrecuencias();
  const cargar = useCallback(() => {
    if (!empresa) return;
    limp().rpc('maquinas_estado', { p_empresa: empresa.id }).then(({ data, error: e }) => {
      if (e) setError('No se ha podido cargar (¿sin conexión?).');
      else setL(((data ?? []) as EstadoMaquina[]).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })));
    });
  }, [empresa]);
  useEffect(() => { cargar(); }, [cargar]);
  if (ficha) return <FichaMaquina activo={ficha} alVolver={() => { setFicha(null); cargar(); cargarFrec(); }} alGuardar={alGuardar} />;
  const tipos = [...new Set((L ?? []).map((m) => m.tipo).filter((x): x is string => !!x))];
  const tocaVaciar = (L ?? []).filter((m) => { const v = estadoVaciado(m); return v && (v.k === 'bad' || v.k === 'warn'); });
  const q = buscar.trim().toLowerCase();
  // lo más urgente primero (atrasado, toca hoy), como la vieja; el resto por código
  const urg = (m: EstadoMaquina) => { const l = estadoLimpieza(m, frec[m.activo_id]); return l.k === 'bad' ? 0 : l.k === 'warn' ? 1 : 2; };
  const V = (vaciar ? tocaVaciar : (L ?? []).filter((m) => !tipo || m.tipo === tipo)).filter((m) => !q || `${m.codigo} ${m.nombre ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => urg(a) - urg(b));
  return (
    <Ventana titulo="Inyectoras y hornos" alCerrar={alCerrar}>
      {error ? <p className="error" role="alert">{error}</p> : !L ? <p className="cargando" aria-busy="true">Cargando…</p> : <>
        <label className="campo"><span>Buscar</span><input value={buscar} inputMode="search" placeholder="Por código o nombre" onChange={(e) => setBuscar(e.target.value)} /></label>
        <div className="chips" role="group" aria-label="Qué máquinas">
          <button type="button" className="chip" aria-pressed={!tipo && !vaciar} onClick={() => { setTipo(''); setVaciar(false); }}>Todos</button>
          {tipos.map((t) => <button key={t} type="button" className="chip" aria-pressed={tipo === t && !vaciar} onClick={() => { setTipo(t); setVaciar(false); }}>{t}</button>)}
          {L.some((m) => m.horno_id) && <button type="button" className="chip" aria-pressed={vaciar} onClick={() => setVaciar((x) => !x)}>Toca vaciar ({tocaVaciar.length})</button>}
        </div>
        <div className="lista">{V.map((m) => { const l = estadoLimpieza(m, frec[m.activo_id]), v = estadoVaciado(m);
          return <button key={m.activo_id} type="button" className="fila" onClick={() => setFicha(m.activo_id)}>
            <span className="fila-txt"><b>{m.nombre || m.codigo}</b>
              <small>{[m.nombre ? m.codigo : null, m.nave, m.ult_limpieza_quien ? `último: ${m.ult_limpieza_quien.split(' ')[0]}` : null, m.abiertos ? `${m.abiertos} abierta${m.abiertos > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}</small></span>
            <span className="fila-cifra" style={{ textAlign: 'right' }}><small className={COLOR[l.k]}>{l.t}</small>{v && <><br /><small className={COLOR[v.k]}>{v.t}</small></>}</span>
          </button>; })}</div>
        {!V.length && <p className="nota">Nada con esa búsqueda.</p>}</>}
    </Ventana>
  );
}

interface Registro { id: string; fin: string | null; fecha: string; estado: string; titulo: string; accion: string | null; motivo: string | null; nota: string | null;
  problema?: string | null; checklist?: { texto: string; valor: unknown }[] | null; fotos?: string[] | null;
  minutos: number | null; quien: string | null; piezas: { articulo_id: string; nombre: string; cantidad: number; grupo: string | null }[] | null; eur: number | null;
  permite?: Permite; hecho_por?: string | null; material_cantidad?: number | null; material_centro?: string | null; material?: RegistroHecho['material'] }
interface Ficha { activo: string; codigo: string; nombre: string | null; tipo: string | null; nave: string | null; ve_precios: boolean;
  horno: { id: string; maquina: string | null; vaciar_dias: number | null; vaciado_ref: string | null; vaciado_excepcion: string | null; modelo: string | null; capacidad_kg: number | null } | null;
  piezas: { articulo_id: string; grupo: string; nombre: string; cantidad: number; marcada: boolean; precio: number | null }[]; historial: Registro[] }
const eur = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: n >= 100 ? 0 : 2 })} €`;

/** La ficha de una máquina: datos, lo último, qué se descuenta en cada cambio, el gasto, el historial y «+ Abrir OT» / «Registrar en el horno». */
export function FichaMaquina({ activo, alVolver, alGuardar }: { activo: string; alVolver: () => void; alGuardar: () => void }) {
  const [F, setF] = useState<Ficha | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modo, setModo] = useState<'ver' | 'registrar' | 'abrir'>('ver');
  const [todo, setTodo] = useState(false);
  const [per, setPer] = useState<'mes' | 'ano' | 'todo'>('ano');
  const [detalle, setDetalle] = useState<Registro | null>(null);
  const [corrigiendo, setCorrigiendo] = useState<Registro | null>(null);
  const { empresa } = useSesion();
  const empresaF = empresa!.id;
  const recargarF = useCallback(() => limp().rpc('maquina_ficha', { p_activo: activo }).then(({ data, error: e }) => { if (e) setError('No se ha podido abrir la ficha (¿sin conexión?).'); else setF(data as Ficha); }), [activo]);
  useEffect(() => { void recargarF(); }, [recargarF]);
  /** Quitar una foto o anular un registro: van directos y se vuelve a cargar la ficha. */
  async function accion(fn: string, args: Record<string, unknown>, hecho: string) {
    const { error: e } = await limp().rpc(fn, args);
    if (e) return aviso(textoError(e.message));
    aviso(hecho); setDetalle(null); void recargarF(); alGuardar();
  }
  if (modo === 'registrar' && F?.horno) return <RegistrarHorno hornoInicial={F.horno.id} alCerrar={() => setModo('ver')} alGuardar={alGuardar} />;
  if (modo === 'abrir' && F) return <AbrirOT F={F} alCerrar={() => setModo('ver')} alGuardar={alGuardar} />;
  const hechos = (F?.historial ?? []).filter((r) => r.estado === 'hecho'), abiertos = (F?.historial ?? []).filter((r) => r.estado !== 'hecho');
  const grupos = F ? [...new Set(F.piezas.map((p) => p.grupo))] : [];
  const hechoEn0 = (r: Registro) => (r.accion ? r.accion.split(' + ') : ['Limpieza']);
  const cosas = F?.horno ? [...new Set(['Limpieza', 'Vaciado', ...grupos.map(hechoDe), ...hechos.flatMap(hechoEn0).filter((x) => x.startsWith('Cambio de'))])] : ['Limpieza'];
  const hechoEn = (r: Registro) => (r.accion ? r.accion.split(' + ') : ['Limpieza']);
  const ultimo = (c: string) => hechos.find((r) => hechoEn(r).includes(c));
  const desde = per === 'mes' ? `${hoyISO().slice(0, 7)}-01` : per === 'ano' ? `${hoyISO().slice(0, 4)}-01-01` : '';
  const enPer = hechos.filter((r) => r.fecha >= desde && r.accion && r.accion !== 'Limpieza' && r.accion !== 'Vaciado');
  const cambiosPer = [...new Set(enPer.flatMap(hechoEn).filter((x) => x.startsWith('Cambio de')))];
  const cuenta = (c: string) => enPer.filter((r) => hechoEn(r).includes(c)).length;
  const corto = (c: string) => { const x = c.replace(/^Cambio de /, ''); return x.charAt(0).toUpperCase() + x.slice(1); };
  const gasto = enPer.reduce((s, r) => s + (r.eur ?? 0), 0);
  const v = F?.horno ? estadoVaciado({ horno_id: F.horno.id, vaciar_dias: F.horno.vaciar_dias, vaciado_excepcion: F.horno.vaciado_excepcion,
    ult_vaciado: [ultimo('Vaciado')?.fin?.slice(0, 10) ?? null, F.horno.vaciado_ref].filter((x): x is string => !!x).sort().pop() ?? null }) : null;
  const lista = todo ? hechos : hechos.slice(0, 15);
  const linea = (r: Registro) => [r.quien, r.motivo, r.piezas?.length ? r.piezas.map((p) => `${p.cantidad > 1 ? `${p.cantidad} × ` : ''}${p.nombre}`).join(', ') : null,
    F?.ve_precios && r.eur ? eur(r.eur) : null, r.nota].filter(Boolean).join(' · ');
  return (
    <Ventana titulo={F ? (F.nombre || F.codigo) : 'Máquina'} alCerrar={alVolver} pie={<>
      <button type="button" className="boton sec" onClick={alVolver}>‹ Volver</button>
      {F && <button type="button" className="boton sec" onClick={() => setModo('abrir')}>+ Abrir OT</button>}
      {F?.horno && <button type="button" className="boton" onClick={() => setModo('registrar')}>Registrar en el horno</button>}</>}>
      {error ? <p className="error" role="alert">{error}</p> : !F ? <p className="cargando" aria-busy="true">Cargando…</p> : <>
        <p className="nota" style={{ marginTop: 0 }}>{[F.nombre ? F.codigo : null, F.tipo, F.nave, F.horno?.modelo ? `Modelo ${F.horno.modelo}` : null,
          F.horno?.capacidad_kg ? `${F.horno.capacidad_kg} kg` : null, F.horno?.maquina ? `horno de la ${F.horno.maquina}` : null].filter(Boolean).join(' · ')}</p>
        {v && <p className={`cuadre ${v.k === 'bad' ? 'cuadre-mal' : v.k === 'warn' ? 'cuadre-ojo' : 'cuadre-ok'}`}>{v.t}{F.horno?.vaciar_dias ? ` (se vacía cada ${F.horno.vaciar_dias} días)` : ''}</p>}
        <Frecuencia activo={F.activo} ultima={ultimo('Limpieza')?.fin?.slice(0, 10) ?? null} />
        {abiertos.length > 0 && <section aria-label="Abiertas"><h3 className="subtitulo">Abiertas ({abiertos.length})</h3>
          <div className="lista">{abiertos.map((r) => <div key={r.id} className="fila cuadre-ojo"><span className="fila-txt"><b>{r.accion ?? r.titulo}</b><small>{[r.quien ? `para ${r.quien}` : null, linea(r)].filter(Boolean).join(' · ')}</small></span></div>)}</div></section>}
        <section aria-label="Lo último"><h3 className="subtitulo">Lo último</h3>
          <div className="lista">{cosas.map((c) => { const r = ultimo(c);
            return <div key={c} className="fila"><span className="fila-txt"><b>{c}</b>
              <small>{r ? [fecha(r.fin), r.quien, r.motivo ? `motivo: ${r.motivo}` : null].filter(Boolean).join(' · ') : c === 'Vaciado' && F.horno?.vaciado_ref ? `${fecha(F.horno.vaciado_ref)} (antes de la app)` : 'Nunca (desde que hay datos)'}</small></span></div>; })}</div></section>
        {F.horno && <section aria-label="Qué se descuenta en cada cambio"><h3 className="subtitulo">Qué se descuenta del almacén en cada cambio</h3>
          {!grupos.length && <p className="nota">Este horno no tiene piezas puestas: sus cambios no descuentan nada del almacén (las pone quien prepara Limpieza en «Hornos»).</p>}
          <ul className="lista-simple">{grupos.map((g) => { const P = F.piezas.filter((p) => p.grupo === g);
            return <li key={g}><b>{hechoDe(g)}:</b> {P.map((p) => `${p.cantidad > 1 ? `${p.cantidad} × ` : ''}${p.nombre}${F.ve_precios && p.precio != null ? ` (${eur(p.precio)})` : ''}${p.marcada ? '' : ' (se elige)'}`).join(' · ')}</li>; })}</ul></section>}
        {F.horno && <section aria-label="Gasto de este horno"><h3 className="subtitulo">Gasto de este horno</h3>
          <div className="chips" role="group" aria-label="Periodo">{([['mes', 'Este mes'], ['ano', 'Este año'], ['todo', 'Todo']] as const).map(([k, t]) =>
            <button key={k} type="button" className="chip" aria-pressed={per === k} onClick={() => setPer(k)}>{t}</button>)}</div>
          <dl className="cifras-ficha">
            {cambiosPer.map((c) => <div key={c}><dt>{corto(c)}</dt><dd>{cuenta(c)}</dd></div>)}
            <div><dt>Cambios</dt><dd>{enPer.length}</dd></div>
            {F.ve_precios && <div><dt>Gasto</dt><dd>{gasto ? eur(gasto) : '—'}</dd></div>}
          </dl>
          {!enPer.length && <p className="nota">Ningún cambio apuntado en este periodo.</p>}</section>}
        <section aria-label="Historial"><h3 className="subtitulo">Historial</h3>
          {!hechos.length ? <p className="nota">Todavía no hay nada apuntado en esta máquina.</p> :
            <div className="lista">{lista.map((r) => <button key={r.id} type="button" className="fila" onClick={() => setDetalle(r)}><span className="fila-txt">
              <b>{fecha(r.fin)} · {r.accion ?? r.titulo.replace(/ · [^·]*$/, '')}</b><small>{[linea(r), r.fotos?.length ? `${r.fotos.length} foto${r.fotos.length > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}</small></span>
              <span className="fila-flecha" aria-hidden="true">›</span></button>)}</div>}
          {hechos.length > 15 && !todo && <button type="button" className="boton sec peq" onClick={() => setTodo(true)}>Ver todo ({hechos.length})</button>}
        </section>
        {detalle && <Ventana titulo={`${detalle.accion ?? detalle.titulo.replace(/ · [^·]*$/, '')} · ${F.codigo}`} alCerrar={() => setDetalle(null)}>
          <dl className="datos-trabajo">
            <dt>Cuándo</dt><dd>{detalle.fin ? new Date(detalle.fin).toLocaleString('es-ES', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : fecha(detalle.fecha)}</dd>
            {detalle.quien && <><dt>Quién</dt><dd>{detalle.quien}</dd></>}
            {detalle.minutos && <><dt>Tiempo</dt><dd>{detalle.minutos} min</dd></>}
            {detalle.accion && <><dt>Lo hecho</dt><dd>{detalle.accion}</dd></>}
            {detalle.motivo && <><dt>Motivo</dt><dd>{detalle.motivo}</dd></>}
            {!!detalle.piezas?.length && <><dt>Piezas cambiadas</dt><dd>{detalle.piezas.map((p) => `${p.cantidad > 1 ? `${p.cantidad} × ` : ''}${p.nombre}`).join(', ')}{F.ve_precios && detalle.eur ? ` · ${eur(detalle.eur)}` : ''}</dd></>}
            {detalle.nota && <><dt>Nota</dt><dd>{detalle.nota}</dd></>}
          </dl>
          {detalle.problema && <p className="aviso-linea">Aviso: {detalle.problema}</p>}
          {!!detalle.checklist?.length && <div className="campo"><span>Checklist</span><p className="nota" style={{ margin: 0 }}>{detalle.checklist.map((x) =>
            `${x.texto}: ${x.valor === 'bien' ? 'bien' : x.valor === 'mal' ? 'MAL' : x.valor === 'na' ? 'no aplica' : x.valor == null ? '—' : String(x.valor)}`).join(' · ')}</p></div>}
          <FotosTrabajo rutas={detalle.fotos ?? []} quitar={detalle.permite?.fotos ? (ruta) => { if (confirm('¿Quitar esta foto? Se queda en el historial.')) void accion('quitar_foto', { p_trabajo: detalle.id, p_ruta: ruta }, 'Foto quitada'); } : undefined} />
          {detalle.estado === 'hecho' && (detalle.permite?.hecho || detalle.permite?.quitar) && <div className="acciones-cal">
            {detalle.permite?.hecho && <button type="button" className="boton sec peq" onClick={() => setCorrigiendo(detalle)}>{detalle.permite?.cuando ? 'Editar registro' : 'Corregir'}</button>}
            {detalle.permite?.quitar && <button type="button" className="boton sec peq peligro" onClick={() => {
              if (confirm(`¿Anular este registro? Deja de contar${detalle.piezas?.length ? ' y lo que descontó del almacén se devuelve' : ''}. Queda en el historial.`)) void accion('quitar_trabajo', { p_trabajo: detalle.id }, 'Registro anulado'); }}>Anular registro</button>}
          </div>}
        </Ventana>}
        {corrigiendo && <CorregirHecho r={{ id: corrigiendo.id, empresa_id: empresaF, titulo: corrigiendo.accion ?? corrigiendo.titulo, material: corrigiendo.material ?? null,
          material_cantidad: corrigiendo.material_cantidad ?? null, material_centro: corrigiendo.material_centro ?? null, piezas: corrigiendo.piezas, motivo: corrigiendo.motivo,
          nota: corrigiendo.nota, fin: corrigiendo.fin, hecho_por: corrigiendo.hecho_por ?? null, permite: corrigiendo.permite }}
          otrasPiezas={F.piezas.map((p) => ({ articulo_id: p.articulo_id, nombre: p.nombre, grupo: p.grupo, cantidad: p.cantidad }))}
          alVolver={() => setCorrigiendo(null)} alGuardar={() => { setCorrigiendo(null); setDetalle(null); aviso('Corregido'); void recargarF(); }} />}</>}
    </Ventana>
  );
}

/** «+ Abrir OT»: un trabajo pendiente en esa máquina (para uno mismo o, quien reparte, para otro). En un horno, lo que hay que hacer y las piezas. */
function AbrirOT({ F, alCerrar, alGuardar }: { F: Ficha; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, puede, estado } = useSesion();
  const { D } = useHornos();
  const reparte = puede('limpieza.trabajo.repartir');
  const [personas, setPersonas] = useState<{ id: string; nombre: string }[]>([]);
  const [para, setPara] = useState('');
  const [que, setQue] = useState<string[]>([]);
  const [texto, setTexto] = useState('Limpieza');
  const [cant, setCant] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!reparte || !empresa) return;
    nucleo().from('personas').select('id, nombre').eq('empresa_id', empresa.id).is('baja', null).order('nombre').then(({ data }) => setPersonas((data ?? []) as { id: string; nombre: string }[]));
  }, [reparte, empresa]);
  void estado;
  const horno = F.horno ? D?.hornos.find((h) => h.id === F.horno!.id) : null;
  const G = horno && D ? cambiosDe(D, horno.id) : [];
  const grupos = que.filter((x) => G.includes(x));
  const piezas = horno && D ? D.piezas.filter((p) => p.horno_id === horno.id && grupos.includes(p.grupo)) : [];
  function toca(x: string) {
    const on = !que.includes(x);
    setQue((l) => (on ? [...l, x] : l.filter((y) => y !== x)));
    if (G.includes(x) && D) setCant((c) => { const n = { ...c }; D.piezas.filter((p) => p.horno_id === horno!.id && p.grupo === x).forEach((p) => { n[p.id] = on && p.marcada ? String(p.cantidad) : ''; }); return n; });
  }
  async function abrir() {
    setError(null);
    const hecho = F.horno ? que.map((x) => (G.includes(x) ? hechoDe(x) : x)).join(' + ') : texto.trim();
    if (!hecho) return setError(F.horno ? 'Marca qué hay que hacer.' : 'Escribe qué hay que hacer.');
    const pz = piezas.filter((p) => (cant[p.id] ?? '').trim() !== '').map((p) => ({ articulo_id: p.articulo_id, cantidad: Number(cant[p.id].replace(',', '.')), grupo: p.grupo }));
    if (pz.some((p) => !(p.cantidad > 0 && p.cantidad <= 50))) return setError('Las cantidades tienen que ser entre 1 y 50.');
    if (grupos.some((g) => piezas.some((p) => p.grupo === g) && !pz.some((p) => p.grupo === g))) return setError('Marca qué piezas se cambian.');
    if (grupos.length && !motivo) return setError('Elige por qué se cambia.');
    setOcupado(true);
    const { error: e } = await limp().rpc('abrir_en_maquina', { p_empresa: empresa!.id, p_activo: F.activo, p_hecho: hecho, p_motivo: grupos.length ? motivo : null,
      p_piezas: pz, p_para: para || null, p_nota: nota.trim() || null });
    setOcupado(false);
    if (e) return setError(e.message.includes('NO_PERMISO') ? 'No puedes abrir trabajos para otra persona.' : `No se ha podido abrir: ${e.message}`);
    aviso('Trabajo abierto: dale a Empezar cuando empieces'); alGuardar();
  }
  return (
    <Ventana titulo={`Abrir OT en ${F.nombre || F.codigo}`} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={ocupado} onClick={abrir}>Abrir</button></>}>
      {F.horno ? <div className="campo"><span>Qué hay que hacer (marca todo)</span><div className="chips" role="group" aria-label="Qué hay que hacer">
        {['Limpieza', 'Vaciado', ...G].map((x) => <button key={x} type="button" className="chip" aria-pressed={que.includes(x)} onClick={() => toca(x)}>{G.includes(x) ? hechoDe(x) : x}</button>)}</div></div>
        : <label className="campo"><span>Qué hay que hacer</span><input value={texto} maxLength={100} onChange={(e) => setTexto(e.target.value)} /></label>}
      {grupos.length > 0 && D && <>
        <div className="campo"><span>¿Por qué se cambia?</span><div className="chips" role="group" aria-label="Por qué">
          {D.motivos.filter((m) => !m.baja).map((m) => <button key={m.id} type="button" className="chip" aria-pressed={motivo === m.texto} onClick={() => setMotivo(m.texto)}>{m.texto}</button>)}</div></div>
        {grupos.map((g) => <section key={g} aria-label={`Piezas: ${g}`}><h3 className="subtitulo">{g}</h3>
          {!piezas.some((p) => p.grupo === g) && <p className="nota">Este horno no tiene piezas puestas para esto: no se descuenta nada del almacén.</p>}
          {piezas.filter((p) => p.grupo === g).map((p) => <div key={p.id} className="fila check">
            <input type="checkbox" className="casilla" aria-label={p.nombre} checked={(cant[p.id] ?? '') !== ''} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.checked ? String(p.cantidad) : '' }))} />
            <span className="fila-txt">{p.nombre}</span>
            {(cant[p.id] ?? '') !== '' && <input aria-label={`Cuántos ${p.nombre}`} inputMode="numeric" style={{ width: 64 }} value={cant[p.id]} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.value }))} />}
          </div>)}</section>)}</>}
      {reparte && <label className="campo"><span>Para quién</span><select aria-label="Para quién" value={para} onChange={(e) => setPara(e.target.value)}>
        <option value="">Para mí</option>{personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
      <label className="campo"><span>Nota (opcional)</span><input maxLength={1000} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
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
            <button type="button" className="boton sec peq" onClick={() => setFicha(h.activo_id)}>Ver su ficha</button>
            {edita && <div className="fila-campos">
              {([['maquina', 'Su gasto va a la máquina de la Fábrica', 'text'], ['vaciar_dias', 'Se vacía cada (días)', 'num'], ['vaciado_ref', 'Último vaciado (de antes de la app)', 'date'],
                 ['vaciado_excepcion', 'No vigilar el vaciado porque… (vacío = sí)', 'text'], ['modelo', 'Modelo', 'text'], ['capacidad_kg', 'Capacidad (kg)', 'num']] as const).map(([k, t, tipo]) =>
                <label key={k} className="campo"><span>{t}</span><input type={tipo === 'date' ? 'date' : 'text'} inputMode={tipo === 'num' ? 'numeric' : undefined} defaultValue={String(h[k] ?? '')} maxLength={200}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v === String(h[k] ?? '')) return;
                    const val = !v ? null : tipo === 'num' ? Number(v.replace(',', '.')) : v;
                    if (tipo === 'num' && val !== null && !(Number(val) > 0)) { aviso('Tiene que ser un número mayor que 0'); return; }
                    void hecho(limp().from('hornos').update({ [k]: val }).eq('id', h.id), 'Guardado'); }} /></label>)}
            </div>}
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
      {ficha && <FichaMaquina activo={ficha} alVolver={() => setFicha(null)} alGuardar={() => setFicha(null)} />}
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

/** Las fotos de un trabajo (enlaces que valen 10 minutos; solo las ve quien puede ver ese trabajo). */
export function FotosTrabajo({ rutas, quitar }: { rutas: string[]; quitar?: (ruta: string) => void }) {
  const [urls, setUrls] = useState<(string | null)[] | null>(null);
  useEffect(() => {
    let vivo = true;
    Promise.all(rutas.map(async (r) => (await supabase.storage.from('limpieza').createSignedUrl(r, 600)).data?.signedUrl ?? null)).then((u) => { if (vivo) setUrls(u); });
    return () => { vivo = false; };
  }, [rutas.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rutas.length) return null;
  if (!urls) return <p className="nota">Cargando {rutas.length === 1 ? 'la foto' : `las ${rutas.length} fotos`}…</p>;
  const ok = rutas.map((r, i) => ({ r, u: urls[i] })).filter((x): x is { r: string; u: string } => !!x.u);
  if (!ok.length) return <p className="nota">{rutas.length === 1 ? '1 foto' : `${rutas.length} fotos`} (no se pueden ver ahora).</p>;
  return <div className="fotos-trabajo" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8 }}>
    {ok.map((x, i) => <span key={x.r} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <a href={x.u} target="_blank" rel="noreferrer"><img src={x.u} alt={`Foto ${i + 1}`} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8 }} /></a>
      {quitar && <button type="button" className="boton sec peq" aria-label={`Quitar la foto ${i + 1}`} onClick={() => quitar(x.r)}>Quitar</button>}</span>)}</div>;
}

/** «¿Se ha cambiado algo en el horno?» al terminar un trabajo en él: los cambios, el motivo y las piezas (salen marcadas las de siempre). */
export interface CambiosHorno { cambios: string[]; motivo: string; piezas: { articulo_id: string; cantidad: number; grupo: string }[]; error: string | null }
export function ElegirCambios({ horno, alCambiar }: { horno: string; alCambiar: (c: CambiosHorno) => void }) {
  const { D } = useHornos();
  const [si, setSi] = useState(false);
  const [grupos, setGrupos] = useState<string[]>([]);
  const [cant, setCant] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState('');
  const piezas = D ? D.piezas.filter((p) => p.horno_id === horno && grupos.includes(p.grupo)) : [];
  useEffect(() => {
    const pz = piezas.filter((p) => (cant[p.id] ?? '').trim() !== '').map((p) => ({ articulo_id: p.articulo_id, cantidad: Number(cant[p.id].replace(',', '.')), grupo: p.grupo }));
    const error = !si || !grupos.length ? null : !motivo ? 'Elige por qué se ha cambiado.' : pz.some((p) => !(p.cantidad > 0 && p.cantidad <= 50)) ? 'Las cantidades tienen que ser entre 1 y 50.'
      : grupos.some((g) => piezas.some((p) => p.grupo === g) && !pz.some((p) => p.grupo === g)) ? 'Marca qué piezas se han cambiado.' : null;
    alCambiar({ cambios: si ? grupos.map(hechoDe) : [], motivo: si ? motivo : '', piezas: si ? pz : [], error });
  }, [si, grupos, cant, motivo, D]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!D) return null;
  const G = cambiosDe(D, horno);
  function toca(g: string) {
    const on = !grupos.includes(g);
    setGrupos((l) => (on ? [...l, g] : l.filter((x) => x !== g)));
    setCant((c) => { const n = { ...c }; D!.piezas.filter((p) => p.horno_id === horno && p.grupo === g).forEach((p) => { n[p.id] = on && p.marcada ? String(p.cantidad) : ''; }); return n; });
  }
  return (
    <section aria-label="Cambios en el horno"><h3 className="subtitulo">¿Se ha cambiado algo en el horno?</h3>
      <div className="si-no" role="group" aria-label="¿Se ha cambiado algo?">
        <button type="button" aria-pressed={!si} onClick={() => setSi(false)}>No</button>
        <button type="button" aria-pressed={si} onClick={() => setSi(true)}>Sí</button></div>
      {si && <>
        <div className="chips" role="group" aria-label="Qué se ha cambiado">{G.map((g) => <button key={g} type="button" className="chip" aria-pressed={grupos.includes(g)} onClick={() => toca(g)}>{hechoDe(g)}</button>)}</div>
        {grupos.length > 0 && <>
          <div className="campo"><span>¿Por qué se ha cambiado?</span><div className="chips" role="group" aria-label="Por qué">
            {D.motivos.filter((m) => !m.baja).map((m) => <button key={m.id} type="button" className="chip" aria-pressed={motivo === m.texto} onClick={() => setMotivo(m.texto)}>{m.texto}</button>)}</div></div>
          {grupos.map((g) => <div key={g} role="group" aria-label={`Piezas: ${g}`}><b>{g}</b>
            {!piezas.some((p) => p.grupo === g) && <p className="nota">Este horno no tiene piezas puestas para esto: no se descuenta nada del almacén.</p>}
            {piezas.filter((p) => p.grupo === g).map((p) => <div key={p.id} className="fila check">
              <input type="checkbox" className="casilla" aria-label={p.nombre} checked={(cant[p.id] ?? '') !== ''} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.checked ? String(p.cantidad) : '' }))} />
              <span className="fila-txt">{p.nombre}</span>
              {(cant[p.id] ?? '') !== '' && <input aria-label={`Cuántos ${p.nombre}`} inputMode="numeric" style={{ width: 64 }} value={cant[p.id]} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.value }))} />}
            </div>)}</div>)}</>}</>}
    </section>
  );
}

/** La frecuencia de limpieza de una máquina («cada día / semanal / cada 2 semanas / mensual»), con «Toca hoy» o «Atrasado»; la cambia quien
 *  prepara Limpieza (como la vieja). */
function Frecuencia({ activo, ultima }: { activo: string; ultima: string | null }) {
  const { empresa, puede } = useSesion();
  const { F, cargar } = useFrecuencias();
  const cada = F[activo] ?? null, l = estadoLimpieza({ ult_limpieza: ultima, ult_otra: null }, cada);
  const edita = puede('limpieza.plan.editar');
  async function poner(d: number | null) {
    const { error } = d === null ? await limp().from('frecuencias').delete().eq('activo_id', activo)
      : await limp().from('frecuencias').upsert({ activo_id: activo, empresa_id: empresa!.id, dias: d, actualizado: new Date().toISOString() }, { onConflict: 'activo_id' });
    if (error) return aviso(textoError(error.message));
    aviso(d === null ? 'Frecuencia quitada' : 'Frecuencia puesta'); cargar();
  }
  if (!cada && !edita) return null;
  return <section aria-label="Frecuencia de limpieza">
    {cada && <p className={`cuadre ${l.k === 'bad' ? 'cuadre-mal' : l.k === 'warn' ? 'cuadre-ojo' : 'cuadre-ok'}`}>{l.t} (se limpia {FRECUENCIAS.find((x) => x[0] === cada)?.[1].toLowerCase() ?? `cada ${cada} días`})</p>}
    {edita && <div className="campo"><span>Cada cuánto se limpia</span><div className="chips" role="group" aria-label="Cada cuánto se limpia">
      {FRECUENCIAS.map(([d, t]) => <button key={t} type="button" className="chip" aria-pressed={cada === d} onClick={() => void poner(d)}>{t}</button>)}</div></div>}
  </section>;
}
