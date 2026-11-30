// «Mi día» y «Trabajo abierto» del operario. Lo que hace se guarda en el móvil y se manda solo (ver cola.ts),
// así que la pantalla cambia al momento aunque no haya red.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { nucleo, supabase } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alVaciarse, borrarErrores, encolar, useCola } from './cola';
import { ElegirCambios, FotosTrabajo, Maquinas, type CambiosHorno } from './Hornos';
import { aRegistro, CorregirHecho } from './CorregirHecho';
import { FinJornada, hayQueAvisar, PedirQuedarse, RespuestaQuedarse, textoPet, useQuedarse } from './Quedarse';

export interface Trabajo {
  id: string; empresa_id: string; fecha: string; clase: 'fija' | 'habitual' | 'suelto'; titulo: string; descripcion: string | null; lugar: string | null;
  minutos_est: number | null; estado: 'pendiente' | 'en_curso' | 'pausado' | 'hecho'; inicio: string | null; pausa_desde: string | null; pausado_min: number;
  fin: string | null; minutos: number | null; nota: string | null; problema: string | null; fotos: { ruta: string; momento: string }[];
  atrasado: boolean; nombres: string[]; maquina: string | null; zona: string | null; turno: string | null; mio: boolean; puedo: boolean; hecho_por_nombre: string | null;
  checklist: { texto: string; valor: unknown }[] | null; asignados: string[]; todo_equipo: boolean; equipo_id: string | null; aviso_reparto?: string | null;
  /** Lo que gasta del almacén (cantidad null = la pone quien la hace, con la nave). */
  material?: { articulo: string; unidad: string; cantidad: number | null } | null;
  /** Piezas de horno de una OT de cambio (se revisan al terminar). */
  piezas_info?: { articulo_id: string; cantidad: number; grupo: string | null; nombre: string }[] | null;
  /** Si la máquina es un horno (al terminar: «¿Se ha cambiado algo?»), lo hecho y el motivo. */
  horno_id?: string | null; accion?: string | null; motivo?: string | null;
  urgente?: boolean; abierto_por?: string | null; tarea_id?: string | null; ubicacion_id?: string | null; activo_id?: string | null; turno_id?: string | null;
  /** Qué puedo hacer con él (lo dice la base de datos, con las reglas de la app vieja). */
  permite?: Permite;
  /** Lo que se puede corregir de un trabajo hecho. */
  material_cantidad?: number | null; material_centro?: string | null; hecho_por?: string | null;
}
export interface Permite { corregir: boolean; dia: boolean; todo: boolean; quitar: boolean; reabrir: boolean; tiempo: boolean; hecho?: boolean; fotos?: boolean; cuando?: boolean }
interface Punto { texto: string; tipo: 'ok' | 'num' | 'texto'; minimo?: number | null; ayuda?: string | null; foto_si_mal?: boolean; plantilla: string }
interface Habitual { id: string; titulo: string; descripcion: string | null; grupo: string | null; lugar: string | null; minutos_est: number | null; maquina: string | null }

export const limp = () => supabase.schema('limpieza');
export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const mdd = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
/** Vuelve a pintar cada «ms» (para lo que va contando). */
export function useAhora(ms: number) { const [, setN] = useState(0); useEffect(() => { const h = setInterval(() => setN((n) => n + 1), ms); return () => clearInterval(h); }, [ms]); }
export const hoy = () => new Date().toLocaleDateString('sv-SE');
const leer = (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const guardar = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* lleno o sin almacenamiento */ } };
export const durTxt = (m: number | null) => (m == null ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const ERRORES: Record<string, string> = {
  NO_PERMISO: 'No tienes permiso para esto.', YA_HECHO: 'Este trabajo ya está terminado.', FOTO_FALTA: 'Falta la foto de un punto que está mal.',
  CHECKLIST_MAL: 'Falta contestar algún punto.', TIEMPO_MAL: 'Pon cuánto has tardado.', SIN_FICHA: 'Tu usuario no está enlazado con tu ficha de trabajador.',
  TITULO_MAL: 'Escribe qué has hecho.', FALTA_QUIEN: 'Elige para quién es.', FALTA_EQUIPO: 'Elige el equipo.', PERSONA_DE_OTRA_UNIDAD: 'Hay una persona que no es de esta unidad de trabajo.', FALTA_NOTA: 'Escribe una nota.', ESTADO_MAL: 'Ese estado no vale.', NO_ESTA: 'Eso ya no está en el problema.', TEXTO_MAL: 'Escribe el texto (hasta 1000 letras).', FALTA_PUNTO: 'Falta por marcar un punto.', FALTA_EXPLICAR: 'Explica qué pasa o pon una foto en los puntos que están mal.', YA_CERRADA: 'Ya está enviada: no se puede cambiar.', ES_FIJA: 'Una tarea fija no se cambia de día.', REPARTO_MAL: 'Elige qué hacer con los que no traen persona.', FOTO_MAL: 'La foto no es de esta revisión.', DEMASIADAS: 'Son demasiadas a la vez.', FUERA_DE_TU_EQUIPO: 'Solo puedes repartir a la gente de tu equipo.', FECHA_MAL: 'Esa fecha no vale.', YA_PEDIDO: 'Ya lo has pedido: espera la respuesta.', YA_RESPONDIDA: 'Ya está contestada.', FALTA_MOTIVO: 'Escribe por qué.', FALTA_DONDE: 'Es un problema (aceite, derrame, fuga…): pon dónde es, por ejemplo F30 o Nave 1.', NO_HECHO: 'Ese trabajo no está terminado.', DATOS_MAL: 'Algún dato no vale.', 'Failed to fetch': 'Sin conexión: inténtalo cuando tengas red.',
};
export const textoError = (m: string) => { const k = Object.keys(ERRORES).find((x) => m.includes(x)); return k ? ERRORES[k] : m; };

/** Minutos trabajados hasta ahora (sin las pausas). */
export function minutosHastaAhora(t: Pick<Trabajo, 'inicio' | 'pausado_min' | 'pausa_desde' | 'estado'>, ahora = Date.now()) {
  if (!t.inicio) return null;
  const hasta = t.estado === 'pausado' && t.pausa_desde ? Date.parse(t.pausa_desde) : ahora;
  return Math.max(0, Math.round((hasta - Date.parse(t.inicio)) / 60000) - (t.pausado_min ?? 0));
}

/** Foto del móvil → JPEG de hasta 1600 px (para que suba rápido). */
export function fotoAJpeg(f: File): Promise<Blob> {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido leer la foto'))), 'image/jpeg', 0.75);
    };
    img.onerror = () => mal(new Error('No se ha podido leer la foto'));
    img.src = URL.createObjectURL(f);
  });
}
const rutaFoto = (t: Trabajo, nombre: string) => `${t.empresa_id}/trabajos/${t.id}/${Date.now()}-${nombre}.jpg`;

export function MiDia() {
  const { empresa } = useSesion();
  const clave = `limpieza.midia.${empresa!.id}`;
  const [lista, setLista] = useState<Trabajo[] | null>(() => { const c = leer(clave); return c?.fecha === hoy() ? c.lista : null; });
  const [sinRed, setSinRed] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [terminarYa, setTerminarYa] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [horno, setHorno] = useState(false);
  const cola = useCola();
  const q = useQuedarse();
  const [jornada, setJornada] = useState<{ t: Trabajo; quedan: number; falta: number | null } | null>(null);
  const [pidiendo, setPidiendo] = useState<{ t: Trabajo; sug?: number } | null>(null);

  const cargar = useCallback(async () => {
    const { data, error } = await limp().rpc('mi_dia', { p_empresa: empresa!.id, p_fecha: hoy() });
    if (error) { setSinRed(true); if (!/Failed to fetch|NetworkError|Load failed/i.test(error.message)) aviso(textoError(error.message)); setLista((l) => l ?? []); return; }
    setSinRed(false);
    setLista(data as Trabajo[]);
    guardar(clave, { fecha: hoy(), lista: data });
  }, [empresa, clave]);
  useEffect(() => { cargar(); alVaciarse(cargar); return () => alVaciarse(null); }, [cargar]);
  // al volver a la app (otra pestaña, desbloquear el móvil) se recarga; si ya es otro día, se pasa a hoy
  const [dia, setDia] = useState(hoy());
  useEffect(() => {
    const vuelve = () => { if (document.hidden) return; if (hoy() !== dia) { setDia(hoy()); setLista(null); setAbierto(null); } void cargar(); void q.recargar(); };
    document.addEventListener('visibilitychange', vuelve);
    return () => document.removeEventListener('visibilitychange', vuelve);
  }, [cargar, dia]); // eslint-disable-line react-hooks/exhaustive-deps
  useAhora(30000);   // lo que lleva un trabajo en marcha se ve contando

  /** Cambia un trabajo en la pantalla (y en lo guardado) sin esperar a la red. */
  const cambiar = (id: string, c: Partial<Trabajo>) => setLista((l) => {
    const n = (l ?? []).map((t) => (t.id === id ? { ...t, ...c } : t));
    guardar(clave, { fecha: hoy(), lista: n });
    return n;
  });

  const mios = (lista ?? []).filter((t) => t.mio);
  const enCurso = mios.filter((t) => t.estado === 'en_curso' || t.estado === 'pausado');
  const pendientes = mios.filter((t) => t.estado === 'pendiente');
  // como la vieja: lo empezado; si no, primero lo atrasado y luego lo de hoy, y en cada uno lo urgente primero
  const urgPrimero = (a: Trabajo, b: Trabajo) => Number(!!b.urgente) - Number(!!a.urgente);
  const atrasados = pendientes.filter((t) => t.atrasado).sort(urgPrimero);
  const deHoy = pendientes.filter((t) => !t.atrasado).sort(urgPrimero);
  const hechos = mios.filter((t) => t.estado === 'hecho');
  const siguiente = enCurso[0] ?? atrasados[0] ?? deHoy[0] ?? null;
  const atrasadosResto = atrasados.filter((t) => t !== siguiente);
  const despues = deHoy.filter((t) => t !== siguiente);
  // la carga del día frente a la jornada (lo que cubre a otro, aparte)
  const jornadaMin = q.tramos.reduce((a, [d, h]) => a + Math.max(0, mdd(h) - mdd(d)), 0);
  const deHoyTodo = mios.filter((t) => t.fecha === hoy());
  const minT = (t: Trabajo) => (t.estado === 'hecho' ? t.minutos ?? 0 : t.minutos_est ?? 0);
  const cargaMin = deHoyTodo.reduce((a, t) => a + minT(t), 0), cubreMin = deHoyTodo.filter((t) => /^Cubre/i.test(t.aviso_reparto ?? '')).reduce((a, t) => a + minT(t), 0);
  const t = (lista ?? []).find((x) => x.id === abierto) ?? null;

  // aviso de fin de jornada: al cargar y cada minuto, primero lo empezado y luego lo pendiente
  const ocupada = !!(abierto || nuevo || horno || jornada || pidiendo);
  useEffect(() => {
    const mira = () => {
      if (ocupada || document.hidden) return;
      for (const x of [...enCurso.filter((y) => y.estado === 'en_curso'), ...pendientes]) {
        const a = hayQueAvisar(x, q.fin, q.pets);
        if (a) { try { localStorage.setItem(a.clave, '1'); } catch { /* sin almacenamiento */ } setJornada({ t: x, quedan: a.quedan, falta: a.falta }); return; }
      }
    };
    mira();
    const h = setInterval(mira, 60000);
    return () => clearInterval(h);
  }, [ocupada, lista, q.fin, q.pets]); // eslint-disable-line react-hooks/exhaustive-deps
  const fila = (x: Trabajo, grande?: boolean) => <FilaTrabajo key={x.id} t={x} grande={grande} abrir={() => setAbierto(x.id)} extra={textoPet(q.pets.find((p) => p.trabajo_id === x.id))} />;

  return (
    <>
      {(sinRed || cola.pendientes.length > 0) && (
        <p className="aviso-linea sin-red" role="status">
          {sinRed ? 'Sin conexión. ' : ''}{cola.pendientes.length ? `${cola.pendientes.length === 1 ? '1 cosa' : `${cola.pendientes.length} cosas`} por enviar: se mandan solas cuando haya red.` : 'Lo que hagas se guarda en el móvil.'}
        </p>)}
      {cola.errores.length > 0 && (
        <div className="error" role="alert">{cola.errores.map((e, i) => <p key={i} style={{ margin: 0 }}>{e}</p>)}
          <button type="button" className="boton sec peq" onClick={borrarErrores}>Entendido</button></div>)}
      {lista !== null && (q.tramos.length > 0 || deHoyTodo.length > 0) && <div className="mi-dia-cab">
        {deHoyTodo.length > 0 && <div className="mi-dia-prog" aria-label="Lo hecho hoy"><b>{deHoyTodo.filter((t) => t.estado === 'hecho').length} de {deHoyTodo.length} hechos</b>
          <span className="barra-prog"><i style={{ width: `${Math.round((deHoyTodo.filter((t) => t.estado === 'hecho').length / deHoyTodo.length) * 100)}%` }} /></span></div>}
        {q.tramos.length > 0 && <p className="nota" style={{ margin: 0 }}>Tu turno: {q.tramos.map(([d, h]) => `${d}–${h}`).join(' y ')}</p>}
      </div>}
      {q.cubre.length > 0 && <p className="aviso-linea" role="status">Hoy cubres a {q.cubre.join(' y ')}: haces sus trabajos en lugar de los tuyos.</p>}
      {jornadaMin > 0 && cargaMin > jornadaMin && <p className="aviso-linea mal" role="status">Hoy tienes {durTxt(cargaMin)} de trabajo{cubreMin ? ` (${durTxt(cargaMin - cubreMin)} tuyos y ${durTxt(cubreMin)} de los que cubres)` : ''} y tu jornada es de {durTxt(jornadaMin)}: avisa a tu encargado.</p>}
      {lista === null ? <p className="nota">Cargando…</p> : !mios.length ? (
        <div className="vacio"><p><b>Hoy no tienes trabajos.</b></p><p>Si haces algo, apúntalo con «+ Trabajo».</p></div>
      ) : (
        <>
          {siguiente && <>
            <h2 className="subtitulo">{enCurso.includes(siguiente) ? 'Ahora' : 'Siguiente'}</h2>
            <div className="lista">{fila(siguiente, true)}</div>
          </>}
          {enCurso.length > 1 && <div className="lista">{enCurso.slice(1).map((x) => fila(x))}</div>}
          {atrasadosResto.length > 0 && <>
            <h2 className="subtitulo">Atrasados</h2>
            <div className="lista">{atrasadosResto.map((x) => fila(x))}</div>
          </>}
          {despues.length > 0 && <>
            <h2 className="subtitulo">Después</h2>
            <div className="lista">{despues.map((x) => fila(x))}</div>
          </>}
          {hechos.length > 0 && <>
            <h2 className="subtitulo">Hechos hoy</h2>
            <div className="lista">{hechos.map((x) => fila(x))}</div>
          </>}
        </>
      )}
      <div className="acciones-cal" style={{ marginTop: 14 }}>
        <button type="button" className="boton" onClick={() => setNuevo(true)}>+ Trabajo</button>
        <button type="button" className="boton sec" onClick={() => setHorno(true)}>Máquinas</button>
      </div>
      {horno && <Maquinas alCerrar={() => setHorno(false)} alGuardar={() => { setHorno(false); setTimeout(() => { void cargar(); }, 800); }} />}
      {t && <TrabajoAbierto key={t.id + (terminarYa ? '-t' : '')} t={t} inicial={terminarYa ? 'terminar' : undefined} cambiar={(c) => cambiar(t.id, c)}
        alCerrar={() => { setAbierto(null); setTerminarYa(false); }} alRecargar={() => { setAbierto(null); setTerminarYa(false); void cargar(); }}
        alQuedarse={!q.pets.some((p) => p.trabajo_id === t.id) ? () => { setAbierto(null); setPidiendo({ t }); } : undefined} />}
      {jornada && q.fin && <FinJornada t={jornada.t} fin={q.fin} quedan={jornada.quedan} falta={jornada.falta} alCerrar={() => setJornada(null)}
        alPedir={(sug) => { setPidiendo({ t: jornada.t, sug }); setJornada(null); }} />}
      {pidiendo && <PedirQuedarse t={pidiendo.t} sugerido={pidiendo.sug} alCerrar={() => setPidiendo(null)} alPedido={() => { setPidiendo(null); void q.recargar(); void cargar(); }} />}
      <RespuestaQuedarse pets={q.pets} />
      {nuevo && <NuevoTrabajo alCerrar={() => setNuevo(false)} alCrear={(id, hecho, prov) => {
        setNuevo(false);
        if (prov) { setLista((l) => { const n = [...(l ?? []), prov]; guardar(clave, { fecha: hoy(), lista: n }); return n; }); setTerminarYa(!!hecho); setAbierto(id); return; }
        cargar().then(() => { setTerminarYa(!!hecho); setAbierto(id); }); }} />}
    </>
  );
}

export function FilaTrabajo({ t, abrir, grande, extra }: { t: Trabajo; abrir: () => void; grande?: boolean; extra?: string | null }) {
  const donde = [t.maquina, t.zona, t.lugar].filter(Boolean).join(' · ');
  const otros = t.nombres.length > 1 ? `Con ${t.nombres.join(', ')}` : '';
  const chapa = t.estado === 'hecho' ? ['Hecho', 'firmado'] : t.estado === 'en_curso' ? ['En curso', 'pendiente'] : t.estado === 'pausado' ? ['En pausa', 'pendiente'] : t.atrasado ? ['Atrasado', 'sin-cuadrar'] : null;
  const urg = t.urgente && t.estado !== 'hecho';
  const lleva = t.estado === 'en_curso' || t.estado === 'pausado' ? minutosHastaAhora(t) : null, pasa = lleva != null && !!t.minutos_est && lleva > t.minutos_est;
  return (
    <button type="button" className={'fila' + (grande ? ' fila-grande' : '') + (t.estado === 'hecho' ? ' de-baja' : '')} onClick={abrir}>
      <span className="fila-txt"><b>{t.titulo}</b>
        <small>{[donde, t.turno, t.estado === 'hecho' ? durTxt(t.minutos) : t.minutos_est ? `suele llevar ${durTxt(t.minutos_est)}` : ''].filter(Boolean).join(' · ')}</small>
        {otros && <small>{otros}</small>}
        {lleva != null && t.inicio && <small className={pasa ? 'se-pasa' : ''}>{t.estado === 'pausado' && t.pausa_desde ? `En pausa desde las ${horaDe(t.pausa_desde)}` : `Empezó a las ${horaDe(t.inicio)}`} · lleva {durTxt(lleva) || '0 min'}{t.minutos_est ? ` de ~${durTxt(t.minutos_est)}` : ''}</small>}
        {t.estado === 'hecho' && t.fin && <small>{t.hecho_por_nombre ? `${t.hecho_por_nombre} · ` : ''}terminó a las {horaDe(t.fin)}</small>}
        {t.aviso_reparto && t.estado !== 'hecho' && <small className="aviso-reparto">{t.aviso_reparto}</small>}
        {extra && <small className="aviso-reparto">{extra}</small>}</span>
      {(urg || chapa) && <span className="chapas-fila">{urg && <span className="chapa urgente">Urgente</span>}{chapa && <span className={'chapa ' + chapa[1]}>{chapa[0]}</span>}</span>}
    </button>
  );
}

// =====================================================================================
// Trabajo abierto
// =====================================================================================
export function TrabajoAbierto({ t, cambiar, alCerrar, alRepartir, alRecargar, alQuedarse, alWhatsApp, inicial }: { t: Trabajo; cambiar: (c: Partial<Trabajo>) => void; alCerrar: () => void;
  alRepartir?: () => void; alRecargar?: () => void; alQuedarse?: () => void; alWhatsApp?: () => void; inicial?: 'terminar' }) {
  const [paso, setPaso] = useState<'ver' | 'terminar' | 'problema' | 'corregir' | 'tiempo' | 'hecho'>(inicial ?? 'ver');
  useAhora(30000);
  const [ocupado, setOcupado] = useState(false);
  const pm = t.permite;
  /** Corregir, quitar y reabrir van directos (necesitan red): luego se recarga el día. */
  async function directo(fn: string, args: Record<string, unknown>, hecho: string) {
    setOcupado(true);
    const { error } = await limp().rpc(fn, args);
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    aviso(hecho); (alRecargar ?? alCerrar)();
  }
  const quitar = () => { if (confirm(`¿Quitar «${t.titulo}»? Deja de salir en la lista.`)) void directo('quitar_trabajo', { p_trabajo: t.id }, 'Trabajo quitado'); };
  const reabrir = () => { if (confirm(`¿Reabrir «${t.titulo}»? Vuelve a estar por hacer y se borran la hora de inicio y de fin${t.material || t.piezas_info?.length ? '; lo que descontó del almacén se devuelve' : ''}.`)) void directo('reabrir', { p_trabajo: t.id }, 'Reabierto'); };
  const [problema, setProblema] = useState('');
  const ahora = () => new Date().toISOString();
  const accion = (fn: string, texto: string, c: Partial<Trabajo>) => {
    void encolar({ tipo: 'rpc', fn, args: { p_trabajo: t.id, p_cuando: ahora() }, trabajo: t.id, texto: `${texto} «${t.titulo}»` });
    cambiar(c);
  };
  const empezar = () => accion('empezar', 'Empezar', { estado: 'en_curso', inicio: ahora() });
  const pausar = () => accion('pausar', 'Pausar', { estado: 'pausado', pausa_desde: ahora() });
  const seguir = () => accion('seguir', 'Seguir', {
    estado: 'en_curso', pausa_desde: null,
    pausado_min: t.pausado_min + (t.pausa_desde ? Math.round((Date.now() - Date.parse(t.pausa_desde)) / 60000) : 0) });

  async function ponerFoto(f: File | undefined) {
    if (!f) return;
    try {
      const blob = await fotoAJpeg(f); const ruta = rutaFoto(t, 'foto');
      await encolar({ tipo: 'foto', ruta, blob, trabajo: t.id, momento: 'trabajo', texto: `Foto de «${t.titulo}»` });
      cambiar({ fotos: [...t.fotos, { ruta, momento: 'trabajo' }] });
      aviso('Foto guardada');
    } catch (e) { aviso((e as Error).message); }
  }
  function mandarProblema() {
    if (!problema.trim()) return;
    void encolar({ tipo: 'rpc', fn: 'avisar_problema', args: { p_trabajo: t.id, p_texto: problema.trim() }, trabajo: t.id, texto: `Aviso de «${t.titulo}»` });
    cambiar({ problema: problema.trim() }); setPaso('ver'); aviso('Aviso guardado');
  }

  if (paso === 'terminar') return <Terminar t={t} alVolver={() => (inicial ? alCerrar() : setPaso('ver'))} alTerminar={(c) => { cambiar(c); alCerrar(); aviso('Trabajo terminado'); }} />;
  if (paso === 'corregir') return <CorregirTrabajo t={t} alVolver={() => setPaso('ver')} alGuardar={() => { aviso('Corregido'); (alRecargar ?? alCerrar)(); }} />;
  if (paso === 'hecho') return <CorregirHecho r={aRegistro(t)} alVolver={() => setPaso('ver')} alGuardar={() => { aviso('Corregido'); (alRecargar ?? alCerrar)(); }} />;
  if (paso === 'tiempo') return <CorregirTiempo t={t} alVolver={() => setPaso('ver')} alGuardar={(m) => directo('corregir_tiempo', { p_trabajo: t.id, p_minutos: m }, `Tiempo corregido: ${durTxt(m)}`)} />;
  const hecho = t.estado === 'hecho';
  return (
    <Ventana titulo={t.titulo} alCerrar={alCerrar} pie={t.puedo && !hecho && (
      t.estado === 'pendiente' ? <><button type="button" className="boton sec" onClick={() => setPaso('terminar')}>Ya lo he hecho</button><button type="button" className="boton grande" onClick={empezar}>Empezar</button></>
        : <>
          {t.estado === 'en_curso' ? <button type="button" className="boton sec" onClick={pausar}>Pausar</button> : <button type="button" className="boton sec" onClick={seguir}>Seguir</button>}
          <button type="button" className="boton" onClick={() => setPaso('terminar')}>Terminar</button>
        </>)}>
      {t.urgente && !hecho && <p className="aviso-linea" style={{ marginTop: 0 }}>Urgente</p>}
      {t.descripcion && <p style={{ marginTop: 0 }}>{t.descripcion}</p>}
      <dl className="datos-trabajo">
        {(t.maquina || t.zona || t.lugar) && <><dt>Dónde</dt><dd>{[t.maquina, t.zona, t.lugar].filter(Boolean).join(' · ')}</dd></>}
        {t.minutos_est && <><dt>Suele llevar</dt><dd>{durTxt(t.minutos_est)}</dd></>}
        {t.nombres.length > 1 && <><dt>Con</dt><dd>{t.nombres.join(', ')}</dd></>}
        {t.inicio && <><dt>Empezó</dt><dd>{horaDe(t.inicio)}</dd></>}
        {t.estado !== 'pendiente' && !hecho && <><dt>Llevas</dt><dd className={t.minutos_est && (minutosHastaAhora(t) ?? 0) > t.minutos_est ? 'se-pasa' : ''}>{durTxt(minutosHastaAhora(t)) || '0 min'}{t.minutos_est ? ` de ~${durTxt(t.minutos_est)}` : ''}{t.estado === 'pausado' ? ' (en pausa)' : ''}</dd></>}
        {hecho && t.fin && <><dt>Terminó</dt><dd>{horaDe(t.fin)}</dd></>}
        {hecho && <><dt>Hecho</dt><dd>{durTxt(t.minutos)}{t.hecho_por_nombre ? ` · ${t.hecho_por_nombre}` : ''}</dd></>}
        {t.accion && <><dt>Lo hecho</dt><dd>{t.accion}</dd></>}
        {t.motivo && <><dt>Motivo</dt><dd>{t.motivo}</dd></>}
        {!!t.piezas_info?.length && <><dt>{hecho ? 'Piezas cambiadas' : 'Piezas a cambiar'}</dt><dd>{t.piezas_info.map((p) => `${p.cantidad > 1 ? `${p.cantidad} × ` : ''}${p.nombre}`).join(', ')}</dd></>}
        {t.nota && <><dt>Nota</dt><dd>{t.nota}</dd></>}
        {t.abierto_por && <><dt>Abierto por</dt><dd>{t.abierto_por}</dd></>}
      </dl>
      {t.problema && <p className="aviso-linea">Aviso: {t.problema}</p>}
      <Historial id={t.id} />
      {hecho && !!t.checklist?.length && <Checklist c={t.checklist} />}
      {t.fotos.length > 0 && <FotosTrabajo rutas={t.fotos.map((f) => f.ruta)} quitar={pm?.fotos ? (ruta) => {
        if (confirm('¿Quitar esta foto? Se queda en el historial.')) void directo('quitar_foto', { p_trabajo: t.id, p_ruta: ruta }, 'Foto quitada'); } : undefined} />}
      {t.puedo && <div className="acciones-cal">
        <label className="boton sec peq">Añadir foto<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void ponerFoto(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {paso === 'ver' && <button type="button" className="boton sec peq" onClick={() => setPaso('problema')}>Hay un problema</button>}
        {paso === 'ver' && alQuedarse && t.mio && !hecho && t.fecha <= hoy() && <button type="button" className="boton sec peq" onClick={alQuedarse}>Necesito quedarme</button>}
      </div>}
      {(alRepartir || alWhatsApp) && !hecho && <div className="acciones-cal">
        {alRepartir && <button type="button" className="boton sec peq" onClick={alRepartir}>Cambiar a quién le toca</button>}
        {alWhatsApp && <button type="button" className="boton sec peq" onClick={alWhatsApp}>WhatsApp</button>}</div>}
      {pm && (pm.corregir || pm.quitar || pm.reabrir || pm.tiempo || (hecho && pm.hecho)) && paso === 'ver' && <div className="acciones-cal">
        {hecho && pm.hecho && <button type="button" className="boton sec peq" disabled={ocupado} onClick={() => setPaso('hecho')}>Corregir lo hecho</button>}
        {pm.corregir && <button type="button" className="boton sec peq" disabled={ocupado} onClick={() => setPaso('corregir')}>{pm.todo ? 'Editar' : 'Corregir'}</button>}
        {pm.tiempo && <button type="button" className="boton sec peq" disabled={ocupado} onClick={() => setPaso('tiempo')}>Corregir el tiempo</button>}
        {pm.reabrir && <button type="button" className="boton sec peq" disabled={ocupado} onClick={reabrir}>Reabrir</button>}
        {pm.quitar && <button type="button" className="boton sec peq peligro" disabled={ocupado} onClick={quitar}>Quitar</button>}
      </div>}
      {paso === 'problema' && (
        <div className="caja-aviso">
          <label className="campo"><span>¿Qué pasa?</span><textarea rows={3} maxLength={1000} value={problema} onChange={(e) => setProblema(e.target.value)} placeholder="No queda taladrina, la máquina gotea…" /></label>
          <div className="acciones-cal"><button type="button" className="boton sec peq" onClick={() => setPaso('ver')}>Cancelar</button><button type="button" className="boton peq" onClick={mandarProblema}>Avisar</button></div>
        </div>)}
    </Ventana>
  );
}

/** Lo que le ha pasado al trabajo, con la hora y quién (del historial; se carga al abrirlo). */
function Historial({ id }: { id: string }) {
  const [h, setH] = useState<{ en: string; que: string; quien: string | null }[] | null>(null);
  const [ver, setVer] = useState(false);
  useEffect(() => { if (!ver) return; let vivo = true;
    void limp().rpc('historial_trabajo', { p_trabajo: id }).then(({ data, error }) => { if (vivo) setH(error ? [] : ((data ?? []) as { en: string; que: string; quien: string | null }[])); });
    return () => { vivo = false; }; }, [id, ver]);
  if (!ver) return <button type="button" className="boton sec peq" onClick={() => setVer(true)}>Ver el historial</button>;
  return (
    <section className="historial-trabajo" aria-label="Historial del trabajo">
      <h3 className="subtitulo" style={{ marginTop: 8 }}>Historial</h3>
      {h === null ? <p className="nota">Cargando…</p> : !h.length ? <p className="nota">Sin cambios apuntados (o sin conexión).</p>
        : <ul>{h.map((x, i) => <li key={i}><b>{x.que}</b> <small>{new Date(x.en).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}{x.quien ? ` · ${x.quien}` : ''}</small></li>)}</ul>}
    </section>
  );
}

// ---------- terminar: checklist, tiempo y nota ----------
const OPCIONES_MIN = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];

function Terminar({ t, alVolver, alTerminar }: { t: Trabajo; alVolver: () => void; alTerminar: (c: Partial<Trabajo>) => void }) {
  const clave = `limpieza.puntos.${t.id}`;
  const [puntos, setPuntos] = useState<Punto[] | null>(() => leer(clave));
  // «¿Quién lo ha hecho?» (como la vieja, 30/11): el jefe o el encargado que terminan el trabajo de otro eligen a nombre de quién queda
  const { puede: puedeT } = useSesion();
  const deOtro = !t.mio && t.asignados.length > 0 && (puedeT('limpieza.trabajo.corregir') || puedeT('limpieza.trabajo.repartir'));
  const [por, setPor] = useState<string>(deOtro ? t.asignados[0] : '');
  const [resp, setResp] = useState<{ valor?: string; foto?: string }[]>([]);
  const [nota, setNota] = useState('');
  const medido = minutosHastaAhora(t);
  // se pregunta si no pulsó Empezar, si pulsó Empezar y Terminar casi a la vez, si lleva más de 12 h (se quedó sin terminar)
  // o si dice que el tiempo medido no es el bueno
  const demasiado = medido != null && medido > 720;
  const [corregir, setCorregir] = useState(false);
  const preguntar = medido == null || medido < 2 || demasiado || corregir;
  const [siPrevisto, setSiPrevisto] = useState<boolean | null>(null);
  const [minutos, setMinutos] = useState('');
  const [error, setError] = useState<string | null>(null);
  // material del almacén de cantidad variable: cuánto y en qué nave (las naves se guardan para cuando no hay red)
  const variable = !!t.material && t.material.cantidad == null;
  // piezas de horno de la OT: salen marcadas; se desmarca lo que al final no se ha cambiado
  const [pz, setPz] = useState<Record<string, string>>(() => Object.fromEntries((t.piezas_info ?? []).map((p) => [p.articulo_id, String(p.cantidad)])));
  const [cambios, setCambios] = useState<CambiosHorno | null>(null);   // limpieza de un horno: lo cambiado durante el trabajo
  const [cant, setCant] = useState('');
  const [nave, setNave] = useState('');
  const [naves, setNaves] = useState<{ id: string; nombre: string }[]>(() => leer(`limpieza.naves.${t.empresa_id}`) ?? []);
  useEffect(() => {
    if (!variable) return;
    nucleo().from('centros').select('id, nombre').eq('empresa_id', t.empresa_id).is('baja', null).order('nombre').then(({ data }) => {
      if (data) { setNaves(data as { id: string; nombre: string }[]); guardar(`limpieza.naves.${t.empresa_id}`, data); } });
  }, [variable, t.empresa_id]);

  useEffect(() => {
    limp().rpc('puntos', { p_trabajo: t.id }).then(({ data, error: e }) => {
      if (e) { setPuntos((p) => p ?? null); if (!puntos) setError('Sin conexión y sin la checklist guardada: abre el trabajo con red una vez.'); return; }
      setPuntos(data as Punto[]); guardar(clave, data);
    });
  }, [t.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (puntos) setResp((r) => puntos.map((_, i) => r[i] ?? {})); }, [puntos]);
  const pon = (i: number, c: { valor?: string; foto?: string }) => setResp((r) => r.map((x, j) => (j === i ? { ...x, ...c } : x)));

  async function fotoPunto(i: number, f: File | undefined) {
    if (!f) return;
    try {
      const blob = await fotoAJpeg(f); const ruta = rutaFoto(t, `punto-${i + 1}`);
      await encolar({ tipo: 'foto', ruta, blob, trabajo: t.id, momento: 'punto', texto: `Foto de «${puntos![i].texto}»` });
      pon(i, { foto: ruta });
    } catch (e) { setError((e as Error).message); }
  }

  const minutosFinal = useMemo(() => {
    if (!preguntar) return medido!;
    if (t.minutos_est && siPrevisto) return t.minutos_est;
    const n = parseInt(minutos, 10); return Number.isFinite(n) ? n : null;
  }, [preguntar, medido, t.minutos_est, siPrevisto, minutos]);

  function terminar() {
    setError(null);
    if (!puntos) return setError('Falta la checklist: abre el trabajo con red una vez.');
    for (let i = 0; i < puntos.length; i++) {
      const p = puntos[i], r = resp[i] ?? {};
      if (p.tipo === 'ok' && !r.valor) return setError(`Contesta «${p.texto}».`);
      if (p.tipo === 'num' && r.valor !== 'na' && (r.valor == null || r.valor.trim() === '' || Number.isNaN(Number(r.valor.replace(',', '.'))))) return setError(`Pon el número de «${p.texto}» o «No aplica».`);
      if (p.tipo === 'ok' && r.valor === 'mal' && p.foto_si_mal && !r.foto) return setError(`«${p.texto}» está mal: haz una foto.`);
    }
    if (!minutosFinal || minutosFinal < 1 || minutosFinal > 720) return setError(minutosFinal && minutosFinal > 720 ? 'Como mucho 12 horas: di cuánto has tardado de verdad.' : 'Di cuánto has tardado.');
    const kg = Number(cant.replace(',', '.'));
    if (variable && !(kg > 0 && kg <= 5000)) return setError(`Pon cuánto ${t.material!.unidad} de ${t.material!.articulo} has gastado.`);
    if (variable && !nave) return setError('Elige la nave.');
    const piezas = (t.piezas_info ?? []).filter((p) => (pz[p.articulo_id] ?? '').trim() !== '').map((p) => ({ articulo_id: p.articulo_id, cantidad: Number(pz[p.articulo_id].replace(',', '.')), grupo: p.grupo }));
    if (piezas.some((p) => !(p.cantidad > 0 && p.cantidad <= 50))) return setError('Las cantidades de las piezas tienen que ser entre 1 y 50.');
    if (cambios?.error) return setError(cambios.error);
    const conCambios = !!cambios?.cambios.length;
    const checklist = puntos.map((p, i) => ({ valor: p.tipo === 'num' && resp[i]?.valor !== 'na' ? Number((resp[i].valor ?? '').replace(',', '.')) : p.tipo === 'texto' ? (resp[i]?.valor ?? '').trim() || null : resp[i].valor,
      ...(resp[i]?.foto ? { foto: resp[i].foto } : {}) }));
    const cuando = new Date().toISOString();
    void encolar({ tipo: 'rpc', fn: 'terminar', args: { p_trabajo: t.id, p_minutos: minutosFinal, p_checklist: checklist, p_nota: nota.trim() || null, p_cuando: cuando,
      ...(variable ? { p_cantidad: kg, p_centro: nave } : {}), ...(t.piezas_info?.length ? { p_piezas: piezas } : conCambios ? { p_piezas: cambios!.piezas } : {}),
      ...(conCambios ? { p_cambios: cambios!.cambios, p_motivo: cambios!.motivo } : {}), ...(deOtro && por ? { p_por: por } : {}) },
      trabajo: t.id, texto: `Terminar «${t.titulo}»` });
    alTerminar({ estado: 'hecho', fin: cuando, minutos: t.minutos_est ? Math.max(minutosFinal, t.minutos_est) : minutosFinal, nota: nota.trim() || t.nota });
  }

  return (
    <Ventana titulo={`Terminar: ${t.titulo}`} alCerrar={alVolver} pie={<>
      <button type="button" className="boton sec" onClick={alVolver}>Volver</button>
      <button type="button" className="boton" onClick={terminar}>Terminar</button></>}>
      {deOtro && <label className="campo"><span>¿Quién lo ha hecho?</span>
        <select value={por} onChange={(e) => setPor(e.target.value)}>
          {t.asignados.map((id, i) => <option key={id} value={id}>{t.nombres[i] ?? 'Quien lo tenía'}</option>)}
          <option value="">Yo</option></select></label>}
      {puntos === null && !error && <p className="nota">Cargando la checklist…</p>}
      {puntos && puntos.length > 0 && <>
        <h3 className="subtitulo" style={{ marginTop: 0 }}>Checklist</h3>
        <ol className="puntos">
          {puntos.map((p, i) => {
            const r = resp[i] ?? {};
            return (
              <li key={i} className="punto">
                <b>{p.texto}</b>{p.ayuda && <small className="nota">{p.ayuda}</small>}
                {p.tipo === 'ok' ? (
                  <div className="si-no tres" role="group" aria-label={p.texto}>
                    <button type="button" aria-pressed={r.valor === 'bien'} onClick={() => pon(i, { valor: 'bien' })}>Bien</button>
                    <button type="button" aria-pressed={r.valor === 'mal'} onClick={() => pon(i, { valor: 'mal' })}>Mal</button>
                    <button type="button" aria-pressed={r.valor === 'na'} onClick={() => pon(i, { valor: 'na' })}>No aplica</button>
                  </div>
                ) : p.tipo === 'texto' ? (
                  <label className="campo"><span>Escribe (opcional)</span>
                    <input aria-label={p.texto} maxLength={500} value={r.valor ?? ''} onChange={(e) => pon(i, { valor: e.target.value })} /></label>
                ) : (
                  <div className="fila-campos">
                    <label className="campo"><span>{p.minimo != null ? `Cuántos (mínimo ${p.minimo})` : 'Cuántos'}</span>
                      <input inputMode="decimal" aria-label={p.texto} disabled={r.valor === 'na'} value={r.valor === 'na' ? '' : r.valor ?? ''} onChange={(e) => pon(i, { valor: e.target.value })} /></label>
                    <label className="check"><input type="checkbox" checked={r.valor === 'na'} onChange={(e) => pon(i, { valor: e.target.checked ? 'na' : '' })} /> No aplica</label>
                  </div>
                )}
                {p.tipo === 'num' && p.minimo != null && r.valor && r.valor !== 'na' && Number(r.valor.replace(',', '.')) < p.minimo && <small className="error">Por debajo del mínimo: avisa a tu encargado.</small>}
                {p.tipo === 'ok' && r.valor === 'mal' && (
                  <label className={'boton peq ' + (r.foto ? 'sec' : '')}>{r.foto ? 'Foto hecha ✓ (cambiar)' : p.foto_si_mal ? 'Hacer foto (obligatoria)' : 'Hacer foto'}
                    <input type="file" accept="image/*" capture="environment" hidden aria-label={`Foto de ${p.texto}`} onChange={(e) => { void fotoPunto(i, e.target.files?.[0]); e.target.value = ''; }} /></label>)}
              </li>
            );
          })}
        </ol>
      </>}
      <h3 className="subtitulo">Tiempo</h3>
      {!preguntar ? <>
        <p style={{ marginTop: 0 }}>Has tardado <b>{durTxt(medido)}</b>{t.minutos_est && medido! < t.minutos_est ? ` (se apunta lo previsto: ${durTxt(t.minutos_est)})` : ''}.</p>
        <button type="button" className="boton sec peq" onClick={() => setCorregir(true)}>No, he tardado otra cosa</button></> : (
        <>
          <p className="nota" style={{ marginTop: 0 }}>{medido == null ? 'No pulsaste «Empezar».' : demasiado ? `Lleva ${durTxt(medido)} en marcha: seguramente se quedó sin terminar.`
            : corregir ? '' : 'Has pulsado «Empezar» y «Terminar» casi a la vez.'} ¿Cuánto has tardado?</p>
          {t.minutos_est ? (
            <div className="si-no" role="group" aria-label={`¿Has tardado ${durTxt(t.minutos_est)}?`}>
              <button type="button" aria-pressed={siPrevisto === true} onClick={() => setSiPrevisto(true)}>Sí, {durTxt(t.minutos_est)}</button>
              <button type="button" aria-pressed={siPrevisto === false} onClick={() => setSiPrevisto(false)}>No, otro</button>
            </div>) : null}
          {(!t.minutos_est || siPrevisto === false) && (
            <div className="opciones-min" role="group" aria-label="Minutos">
              {OPCIONES_MIN.map((m) => <button key={m} type="button" aria-pressed={minutos === String(m)} onClick={() => setMinutos(String(m))}>{durTxt(m)}</button>)}
            </div>)}
          {(!t.minutos_est || siPrevisto === false) && (
            <label className="campo"><span>U otro (minutos)</span>
              <input type="number" inputMode="numeric" min={1} max={720} value={OPCIONES_MIN.includes(Number(minutos)) ? '' : minutos}
                onChange={(e) => setMinutos(e.target.value)} placeholder="por ejemplo, 25" /></label>)}
        </>
      )}
      {!!t.piezas_info?.length && <section aria-label="Piezas cambiadas"><h3 className="subtitulo">Piezas que se han cambiado</h3>
        <p className="nota" style={{ marginTop: 0 }}>Desmarca lo que al final no se ha cambiado: solo se descuenta del almacén lo marcado.</p>
        {t.piezas_info.map((p) => <div key={p.articulo_id} className="fila check">
          <input type="checkbox" className="casilla" aria-label={p.nombre} checked={(pz[p.articulo_id] ?? '') !== ''} onChange={(e) => setPz((c) => ({ ...c, [p.articulo_id]: e.target.checked ? String(p.cantidad) : '' }))} />
          <span className="fila-txt">{p.nombre}</span>
          {(pz[p.articulo_id] ?? '') !== '' && <input aria-label={`Cuántos ${p.nombre}`} inputMode="numeric" style={{ width: 64 }} value={pz[p.articulo_id]} onChange={(e) => setPz((c) => ({ ...c, [p.articulo_id]: e.target.value }))} />}
        </div>)}</section>}
      {t.horno_id && !t.piezas_info?.length && <ElegirCambios horno={t.horno_id} alCambiar={setCambios} />}
      {t.material && <section aria-label="Material del almacén"><h3 className="subtitulo">Material del almacén</h3>
        {variable ? <>
          <div className="filtros">
            <label className="campo"><span>{`Cuánto ${t.material.articulo} (${t.material.unidad})`}</span>
              <input inputMode="decimal" value={cant} onChange={(e) => setCant(e.target.value)} /></label>
            <label className="campo"><span>Nave</span><select aria-label="Nave" value={nave} onChange={(e) => setNave(e.target.value)}>
              <option value="">Elige…</option>{naves.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>
          </div></>
          : <p className="nota" style={{ marginTop: 0 }}>Al terminar se descuenta del almacén: {t.material.cantidad} {t.material.unidad} de {t.material.articulo}.</p>}
      </section>}
      <label className="campo"><span>Nota (opcional)</span><input maxLength={1000} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

// ---------- corregir un trabajo (lo que permite cada uno, como en la vieja) ----------
interface Opcion { id: string; nombre: string }
function CorregirTrabajo({ t, alVolver, alGuardar }: { t: Trabajo; alVolver: () => void; alGuardar: () => void }) {
  const pm = t.permite!;
  const [x, setX] = useState({ titulo: t.titulo, lugar: t.lugar ?? '', descripcion: t.descripcion ?? '', urgente: !!t.urgente, fecha: t.fecha,
    ubicacion_id: t.ubicacion_id ?? '', activo_id: t.activo_id ?? '', minutos_est: t.minutos_est ? String(t.minutos_est) : '', turno_id: t.turno_id ?? '' });
  const [listas, setListas] = useState<{ zonas: Opcion[]; maquinas: Opcion[]; turnos: Opcion[] }>({ zonas: [], maquinas: [], turnos: [] });
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!pm.todo) return;
    const leer = (tabla: string, campo: string) => nucleo().from(tabla).select(`id, ${campo}`).eq('empresa_id', t.empresa_id).is('baja', null)
      .then(({ data }) => ((data ?? []) as unknown as Record<string, string>[]).map((r) => ({ id: r.id, nombre: r[campo] })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })));
    void Promise.all([leer('ubicaciones', 'nombre'), leer('activos', 'codigo'), leer('turnos', 'nombre')]).then(([zonas, maquinas, turnos]) => setListas({ zonas, maquinas, turnos }));
  }, [pm.todo, t.empresa_id]);
  const pon = (k: keyof typeof x, v: string | boolean) => setX((y) => ({ ...y, [k]: v }));
  async function guardar() {
    if (!x.titulo.trim()) return aviso('Escribe qué hay que hacer.');
    const m = x.minutos_est.trim() ? Number(x.minutos_est) : null;
    if (m !== null && !(Number.isInteger(m) && m >= 1 && m <= 1440)) return aviso('El tiempo previsto va en minutos (de 1 a 1440).');
    setOcupado(true);
    const { error } = await limp().rpc('corregir_trabajo', { p_trabajo: t.id, p: { ...x, minutos_est: m } });
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    alGuardar();
  }
  const sel = (k: 'ubicacion_id' | 'activo_id' | 'turno_id', texto: string, l: Opcion[]) => (
    <label className="campo"><span>{texto}</span><select value={x[k]} onChange={(e) => pon(k, e.target.value)}><option value="">Ninguna</option>
      {l.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select></label>);
  return (
    <Ventana titulo={`${pm.todo ? 'Editar' : 'Corregir'} · ${t.titulo}`} alCerrar={alVolver} pie={<>
      <button type="button" className="boton sec" onClick={alVolver}>Volver</button>
      <button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar</button></>}>
      <label className="campo"><span>¿Qué hay que hacer?</span><input maxLength={120} value={x.titulo} onChange={(e) => pon('titulo', e.target.value)} /></label>
      {pm.dia && <label className="campo"><span>Día en que se hace</span><input type="date" value={x.fecha} onChange={(e) => e.target.value && pon('fecha', e.target.value)} /></label>}
      <label className="campo"><span>¿Dónde?</span><input maxLength={120} value={x.lugar} onChange={(e) => pon('lugar', e.target.value)} placeholder="F30, Nave 1…" /></label>
      {pm.todo && <div className="fila-campos">{sel('ubicacion_id', 'Zona', listas.zonas)}{sel('activo_id', 'Máquina', listas.maquinas)}</div>}
      {pm.todo && <div className="fila-campos">
        <label className="campo"><span>Tiempo previsto (min)</span><input inputMode="numeric" value={x.minutos_est} onChange={(e) => pon('minutos_est', e.target.value)} /></label>
        {sel('turno_id', 'Turno', listas.turnos)}</div>}
      <label className="campo"><span>Detalles</span><textarea rows={3} maxLength={2000} value={x.descripcion} onChange={(e) => pon('descripcion', e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={x.urgente} onChange={(e) => pon('urgente', e.target.checked)} /> Urgente</label>
    </Ventana>
  );
}

// ---------- corregir el tiempo de un trabajo hecho ----------
function CorregirTiempo({ t, alVolver, alGuardar }: { t: Trabajo; alVolver: () => void; alGuardar: (m: number) => void }) {
  const [m, setM] = useState<number | null>(null);
  const [otro, setOtro] = useState('');
  const valor = otro.trim() ? Number(otro) : m;
  return (
    <Ventana titulo={`Corregir el tiempo · ${t.titulo}`} alCerrar={alVolver} pie={<>
      <button type="button" className="boton sec" onClick={alVolver}>Volver</button>
      <button type="button" className="boton" onClick={() => (valor && Number.isInteger(valor) && valor >= 1 && valor <= 720 ? alGuardar(valor) : aviso('Elige el tiempo (de 1 min a 12 h).'))}>Guardar</button></>}>
      <p style={{ marginTop: 0 }}><b>¿Cuánto se tardó de verdad?</b></p>
      <p className="nota">Ahora pone {t.minutos != null ? durTxt(t.minutos) : 'sin tiempo'}.</p>
      <div className="botones-eleccion">{OPCIONES_MIN.map((x) => <button key={x} type="button" className={'boton peq' + (m === x && !otro ? '' : ' sec')} aria-pressed={m === x && !otro}
        onClick={() => { setM(x); setOtro(''); }}>{durTxt(x)}</button>)}</div>
      <label className="campo"><span>Otro (minutos)</span><input inputMode="numeric" value={otro} onChange={(e) => setOtro(e.target.value)} /></label>
    </Ventana>
  );
}

// ---------- crear un trabajo: de la lista o a mano ----------
interface Parecido { id: string; que: string; titulo: string; fecha: string; quien: string | null; fotos: string[] }
export function NuevoTrabajo({ alCerrar, alCrear, personas, fechaInicial, paraInicial }: { alCerrar: () => void; alCrear: (id: string, hecho?: boolean, sinRed?: Trabajo) => void;
  personas?: { id: string; nombre: string; baja?: string | null }[]; fechaInicial?: string; paraInicial?: string }) {
  const { empresa } = useSesion();
  const [lista, setLista] = useState<Habitual[] | null>(null);
  const [buscar, setBuscar] = useState('');
  const [titulo, setTitulo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [para, setPara] = useState(paraInicial ?? '');
  const [varios, setVarios] = useState<string[]>([]);
  const [maquina, setMaquina] = useState('');
  const [maquinas, setMaquinas] = useState<{ id: string; codigo: string; nombre: string | null }[]>([]);
  const [zonas, setZonas] = useState<Opcion[]>([]);
  const [lugar, setLugar] = useState('');
  const [zona, setZona] = useState('');
  const [desc, setDesc] = useState('');
  const [urgente, setUrgente] = useState(false);
  const [fecha, setFecha] = useState(fechaInicial ?? hoy());
  const [hecho, setHecho] = useState(false);
  const [fotos, setFotos] = useState<File[]>([]);
  // las listas se guardan en el móvil: sin red se abre el trabajo igual (como la vieja)
  const k = (x: string) => `limpieza.nuevo.${x}.${empresa!.id}`;
  useEffect(() => {
    nucleo().from('activos').select('id, codigo, nombre').eq('empresa_id', empresa!.id).is('baja', null).then(({ data, error: e }) => {
      const L = e ? leer(k('maquinas')) ?? [] : ((data ?? []) as { id: string; codigo: string; nombre: string | null }[]).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
      setMaquinas(L); if (!e) guardar(k('maquinas'), L); });
    nucleo().from('ubicaciones').select('id, nombre').eq('empresa_id', empresa!.id).is('baja', null).then(({ data, error: e }) => {
      const L = e ? leer(k('zonas')) ?? [] : ((data ?? []) as Opcion[]).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
      setZonas(L); if (!e) guardar(k('zonas'), L); });
  }, [empresa]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    limp().rpc('habituales_para_mi', { p_empresa: empresa!.id }).then(({ data, error: e }) => {
      if (e) { const c = leer(k('habituales')); if (c) { setLista(c); return; } setError(textoError(e.message)); setLista([]); return; }
      setLista(data as Habitual[]); guardar(k('habituales'), data);
    });
  }, [empresa]); // eslint-disable-line react-hooks/exhaustive-deps
  const quien = para === '*varios' ? varios : para ? [para] : null;
  const puedeHecho = !quien && fecha === hoy();
  const [parecido, setParecido] = useState<Parecido | null>(null);
  async function crear(tarea: string | null, nota: string | null = null) {
    setError(null);
    if (!tarea && !titulo.trim()) return setError('Escribe qué has hecho o elige uno de la lista.');
    if (para === '*varios' && !varios.length) return setError('Elige para quién es.');
    // «¿Es la misma o es otra cosa?» (como la vieja): si es un problema y hubo algo parecido en el mismo sitio en 6 días, se pregunta antes
    if (!tarea && nota === null && navigator.onLine) {
      const { data } = await limp().rpc('parecido', { p_empresa: empresa!.id, p_texto: `${titulo.trim()} ${desc.trim()}`.trim(), p_activo: maquina || null,
        p_ubicacion: zona || null, p_lugar: lugar.trim() || null });
      if (data) { setParecido(data as Parecido); return; }
    }
    setOcupado(true);
    // el id lo pone el móvil: sin red se guarda en la cola y se manda solo al volver la red (si llega dos veces, no se repite)
    let id: string = crypto.randomUUID();
    const args = { p_empresa: empresa!.id, p_fecha: fecha, p_tarea: tarea, p_titulo: tarea ? null : titulo.trim(),
      ...(maquina ? { p_activo: maquina } : {}), ...(quien ? { p_para: quien } : {}),
      ...(lugar.trim() ? { p_lugar: lugar.trim() } : {}), ...(nota ? { p_nota: nota } : {}), ...(zona ? { p_ubicacion: zona } : {}), ...(desc.trim() ? { p_descripcion: desc.trim() } : {}), ...(urgente ? { p_urgente: true } : {}), p_id: id };
    let sinRed = !navigator.onLine;
    if (!sinRed) {
      const { data, error: e } = await limp().rpc('crear_trabajo', args);
      if (e) { if (/Failed to fetch|NetworkError|Load failed/i.test(e.message)) sinRed = true; else { setOcupado(false); return setError(textoError(e.message)); } }
      else if (data) id = data as string;   // el que dice la base de datos
    }
    const h = tarea ? (lista ?? []).find((x) => x.id === tarea) : null;
    if (sinRed) await encolar({ tipo: 'rpc', fn: 'crear_trabajo', args, trabajo: id, texto: `Trabajo nuevo «${h?.titulo ?? titulo.trim()}»` });
    for (const [i, f] of fotos.entries()) {
      try {
        const blob = await fotoAJpeg(f); const ruta = `${empresa!.id}/trabajos/${id}/${Date.now()}-foto-${i + 1}.jpg`;
        await encolar({ tipo: 'foto', ruta, blob, trabajo: id, momento: 'trabajo', texto: 'Foto del trabajo nuevo' });
      } catch (er) { aviso((er as Error).message); }
    }
    setOcupado(false);
    if (sinRed) {
      aviso('Sin conexión: el trabajo se guarda en el móvil y se manda solo cuando haya red.');
      const m = maquinas.find((x) => x.id === maquina);
      alCrear(id, puedeHecho && hecho, { id, empresa_id: empresa!.id, fecha, clase: tarea ? 'habitual' : 'suelto', titulo: h?.titulo ?? titulo.trim(), descripcion: desc.trim() || h?.descripcion || null,
        lugar: lugar.trim() || h?.lugar || null, minutos_est: h?.minutos_est ?? null, estado: 'pendiente', inicio: null, pausa_desde: null, pausado_min: 0, fin: null, minutos: null,
        nota: null, problema: null, fotos: [], atrasado: false, nombres: [], maquina: m?.codigo ?? h?.maquina ?? null, zona: zonas.find((z) => z.id === zona)?.nombre ?? null, turno: null,
        mio: !quien, puedo: true, hecho_por_nombre: null, checklist: null, asignados: quien ?? [], todo_equipo: false, equipo_id: null, urgente, tarea_id: tarea });
      return;
    }
    alCrear(id, puedeHecho && hecho);
  }
  const vistas = (lista ?? []).filter((h) => !buscar.trim() || h.titulo.toLowerCase().includes(buscar.trim().toLowerCase()));
  const sitios = [...new Set((lista ?? []).map((h) => h.lugar).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'es'));
  if (parecido) {
    const f = new Date(`${parecido.fecha}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' });
    return (
      <Ventana titulo="¿Es la misma o es otra cosa?" alCerrar={() => setParecido(null)} pie={<button type="button" className="boton sec" onClick={() => setParecido(null)}>Volver</button>}>
        <p style={{ marginTop: 0 }}>El {f} ya hubo <b>«{parecido.titulo}»</b> en el mismo sitio{parecido.quien ? ` (${parecido.quien})` : ''}. ¿Es lo mismo, que vuelve a pasar, o es otra cosa?</p>
        {parecido.fotos.length > 0 && <FotosTrabajo rutas={parecido.fotos} />}
        <div className="acciones-cal">
          <button type="button" className="boton" onClick={() => { const n = `Vuelve a pasar (lo del ${f})`; setParecido(null); void crear(null, n); }}>Sí, vuelve a pasar</button>
          <button type="button" className="boton sec" onClick={() => { const n = `No es lo mismo que «${parecido.titulo}» del ${f}`; setParecido(null); void crear(null, n); }}>No, es otra cosa</button>
        </div>
      </Ventana>
    );
  }
  return (
    <Ventana titulo="Nuevo trabajo" alCerrar={alCerrar}>
      {personas && <>
        <label className="campo"><span>Para quién</span>
          <select value={para} onChange={(e) => setPara(e.target.value)}>
            <option value="">Para mí</option>
            {personas.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            <option value="*varios">Varias personas…</option>
          </select></label>
        {para === '*varios' && <fieldset className="maquinas-varias"><legend>Quiénes</legend>
          {personas.filter((p) => !p.baja).map((p) => <label key={p.id} className="check"><input type="checkbox" checked={varios.includes(p.id)}
            onChange={(e) => setVarios((v) => (e.target.checked ? [...v, p.id] : v.filter((x) => x !== p.id)))} />{p.nombre}</label>)}</fieldset>}
        <label className="campo"><span>Día</span><input type="date" value={fecha} min={hoy()} onChange={(e) => e.target.value && setFecha(e.target.value)} /></label>
      </>}
      {maquinas.length > 0 && (
        <label className="campo"><span>Máquina (si es en una)</span>
          <select value={maquina} onChange={(e) => setMaquina(e.target.value)}>
            <option value="">Ninguna</option>
            {maquinas.map((m) => <option key={m.id} value={m.id}>{m.codigo}{m.nombre ? ` · ${m.nombre}` : ''}</option>)}
          </select></label>)}
      <div className="fila-campos">
        <label className="campo"><span>¿Dónde?</span><input maxLength={120} list="sitios-trabajo" value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="F30, Nave 1…" />
          <datalist id="sitios-trabajo">{sitios.map((x) => <option key={x} value={x} />)}</datalist></label>
        {zonas.length > 0 && <label className="campo"><span>Zona</span><select value={zona} onChange={(e) => setZona(e.target.value)}><option value="">Ninguna</option>
          {zonas.map((z) => <option key={z.id} value={z.id}>{z.nombre}</option>)}</select></label>}
      </div>
      <label className="campo"><span>Detalles (opcional)</span><textarea rows={2} maxLength={2000} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
      <div className="acciones-cal" style={{ marginTop: 6 }}>
        <label className="check"><input type="checkbox" checked={urgente} onChange={(e) => setUrgente(e.target.checked)} /> Urgente</label>
        {puedeHecho && <label className="check"><input type="checkbox" checked={hecho} onChange={(e) => setHecho(e.target.checked)} /> Ya lo he hecho</label>}
        <label className="boton sec peq">{fotos.length ? `${fotos.length} foto${fotos.length > 1 ? 's' : ''}` : 'Añadir fotos'}
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { setFotos([...fotos, ...Array.from(e.target.files ?? [])].slice(0, 10)); e.target.value = ''; }} /></label>
      </div>
      <label className="campo"><span>Buscar en la lista</span><input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="taladrina, derrame…" /></label>
      {lista === null ? <p className="nota">Cargando…</p> : (
        <div className="lista compacta">
          {vistas.map((h) => (
            <button key={h.id} type="button" className="fila" disabled={ocupado} onClick={() => crear(h.id)}>
              <span className="fila-txt"><b>{h.titulo}</b><small>{[h.maquina, h.lugar, h.minutos_est ? durTxt(h.minutos_est) : ''].filter(Boolean).join(' · ')}</small></span>
            </button>))}
          {!vistas.length && <p className="nota" style={{ padding: '0 12px' }}>No hay ninguno con ese nombre.</p>}
        </div>)}
      <label className="campo" style={{ marginTop: 14 }}><span>¿No está? Escríbelo</span><input maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Recoger cartones de la Nave 2" /></label>
      <div className="acciones-cal"><button type="button" className="boton" disabled={ocupado} onClick={() => crear(null)}>Crear</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

/** Lo contestado en la checklist: lo que está mal, primero. */
export function Checklist({ c }: { c: { texto: string; valor: unknown }[] }) {
  const mal = c.filter((x) => x.valor === 'mal'), bien = c.filter((x) => x.valor === 'bien').length, num = c.filter((x) => typeof x.valor === 'number');
  const na = c.filter((x) => x.valor === 'na').length, txt = c.filter((x) => typeof x.valor === 'string' && !['bien', 'mal', 'na'].includes(x.valor));
  return <div className="campo"><span>Checklist</span>
    <p className="nota" style={{ margin: 0 }}>{[bien ? `${bien} bien` : null, mal.length ? `${mal.length} mal: ${mal.map((x) => x.texto).join(', ')}` : null,
      ...num.map((x) => `${x.texto}: ${x.valor}`), na ? `${na} no aplica` : null, ...txt.map((x) => `${x.texto}: «${x.valor}»`)].filter(Boolean).join(' · ') || 'Sin contestar'}</p></div>;
}
