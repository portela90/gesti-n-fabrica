// «Pedir quedarse» y el aviso de fin de jornada, como en la app vieja (pedido por Cristian el 29/11, tras el cotejo).
//  · Al abrir el día y cada minuto: si a un trabajo mío de hoy no le da tiempo (o quedan 30 min de jornada), «Se acaba tu jornada»:
//    «Me da tiempo», «No me da tiempo: pedir permiso» o «Lo dejo para mañana».
//  · Pedir: +30, +60, +90 o +120 min, por qué y una foto de cómo está (obligatoria). Lo contesta el jefe (limpieza.quedarse.responder).
//  · El «sí» se apunta solo como hora extra de hoy (lo hace la base de datos). El trabajador ve la respuesta al abrir la app.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { durTxt, fotoAJpeg, hoy, limp, minutosHastaAhora, textoError, type Trabajo } from './MiDia';
import { FotosTrabajo } from './Hornos';

export interface Peticion {
  id: string; trabajo_id: string | null; titulo: string; fecha: string; persona_id: string; minutos: number; motivo: string; foto: string; urgente: boolean;
  estado: 'pendiente' | 'si' | 'no'; respuesta: string | null; respondido: string | null; creado: string; nombre: string | null; lugar: string | null;
  respondido_por_nombre: string | null;
}
export const durPet = (m: number) => (m < 60 ? `${m} min` : `${String(Math.round(m / 6) / 10).replace('.', ',')} h`);
const leer = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const marcar = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* sin almacenamiento */ } };
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const minutosDelDia = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** Mi jornada de hoy y mis peticiones (o todas, si soy quien contesta). */
export function useQuedarse(fecha = hoy()) {
  const { empresa } = useSesion();
  const [fin, setFin] = useState<string | null>(null);
  const [tramos, setTramos] = useState<[string, string][]>([]);
  const [cubre, setCubre] = useState<string[]>([]);
  const [pets, setPets] = useState<Peticion[]>([]);
  const cargar = useCallback(async () => {
    const [j, q] = await Promise.all([limp().rpc('mi_jornada', { p_empresa: empresa!.id }), limp().rpc('quedarse_lista', { p_empresa: empresa!.id, p_fecha: fecha })]);
    if (!j.error) { const x = (j.data ?? {}) as { fin?: string; tramos?: [string, string][]; cubre?: string[] }; setFin(x.fin ?? null); setTramos(x.tramos ?? []); setCubre(x.cubre ?? []); }
    if (!q.error) setPets((q.data ?? []) as Peticion[]);
  }, [empresa, fecha]);
  useEffect(() => { void cargar(); }, [cargar]);
  return { fin, tramos, cubre, pets, recargar: cargar };
}

/** ¿Hay que avisar de que se acaba la jornada con este trabajo? Devuelve lo que falta y lo que queda. */
export function hayQueAvisar(t: Trabajo, fin: string | null, pets: Peticion[], ahora = new Date()) {
  if (!fin || !t.mio || !t.puedo || t.fecha !== hoy() || !(t.estado === 'pendiente' || t.estado === 'en_curso')) return null;
  if (pets.some((p) => p.trabajo_id === t.id)) return null;
  const quedan = minutosDelDia(fin) - (ahora.getHours() * 60 + ahora.getMinutes());
  const falta = t.minutos_est ? (t.estado === 'en_curso' ? Math.max(0, t.minutos_est - (minutosHastaAhora(t, ahora.getTime()) ?? 0)) : t.minutos_est) : null;
  if (!(quedan <= 30 || (falta != null && falta > quedan))) return null;
  const k = `limpieza.jornada.${t.id}.${hoy()}.${quedan <= 0 ? 'fin' : 'pre'}`;
  if (leer(k)) return null;
  return { quedan, falta, clave: k };
}

/** «Se acaba tu jornada». */
export function FinJornada({ t, fin, quedan, falta, alCerrar, alPedir }: { t: Trabajo; fin: string; quedan: number; falta: number | null; alCerrar: () => void; alPedir: (sugerido: number) => void }) {
  const urg = !!t.urgente;
  return (
    <Ventana titulo="Se acaba tu jornada" alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={alCerrar}>Me da tiempo</button>
      <button type="button" className="boton sec" onClick={() => { aviso('Se queda para mañana: te saldrá en «Atrasados».'); alCerrar(); }}>Lo dejo para mañana</button>
      <button type="button" className="boton" onClick={() => alPedir(falta != null ? falta - Math.max(0, quedan) : 60)}>No me da tiempo: pedir permiso</button></>}>
      <p style={{ marginTop: 0, fontSize: 17 }}><b>{quedan > 0 ? `Tu jornada termina a las ${fin}: te quedan ${durTxt(quedan)}.` : `Tu jornada terminó a las ${fin}.`}</b></p>
      <p>{t.titulo}{falta != null ? ` · ${t.estado === 'en_curso' ? `te falta ~${durTxt(falta)}` : `suele llevar ~${durTxt(falta)}`}` : ''}</p>
      <p className={urg ? 'error' : 'aviso-linea'}><b>{urg ? 'Este trabajo es URGENTE.' : 'Este trabajo NO es urgente.'}</b><br />
        {urg ? 'Si no te da tiempo, pide permiso para quedarte.' : 'Lo normal es dejarlo para mañana. Pide quedarte solo si de verdad hace falta.'}</p>
      <p className="nota">Sin el sí del jefe, no te quedes.</p>
    </Ventana>
  );
}

/** «¿Necesitas quedarte?» (necesita red: la foto y la petición van al momento). */
export function PedirQuedarse({ t, sugerido, alCerrar, alPedido }: { t: Trabajo; sugerido?: number; alCerrar: () => void; alPedido: () => void }) {
  const { empresa } = useSesion();
  const [min, setMin] = useState(() => (sugerido && sugerido > 0 ? Math.min(120, Math.max(30, Math.ceil(sugerido / 30) * 30)) : 60));
  const [motivo, setMotivo] = useState('');
  const [foto, setFoto] = useState<Blob | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);
  async function elegir(f: File | undefined) {
    if (!f) return;
    try { const b = await fotoAJpeg(f); setFoto(b); setVista(URL.createObjectURL(b)); } catch { aviso('Esa foto no se ha podido leer. Prueba otra vez.'); }
  }
  async function pedir() {
    if (!motivo.trim()) return aviso('Escribe por qué hace falta hoy.');
    if (!foto) return aviso('Haz una foto de cómo está el trabajo.');
    setOcupado(true);
    const ruta = `${empresa!.id}/trabajos/${t.id}/${Date.now()}-quedarse.jpg`;
    const up = await supabase.storage.from('limpieza').upload(ruta, foto, { contentType: 'image/jpeg', upsert: false });
    if (up.error) { setOcupado(false); return aviso(textoError(up.error.message)); }
    const { error } = await limp().rpc('pedir_quedarse', { p_trabajo: t.id, p_minutos: min, p_motivo: motivo.trim(), p_foto: ruta });
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    aviso('Enviado. Espera la respuesta antes de quedarte.');
    alPedido();
  }
  const urg = !!t.urgente;
  return (
    <Ventana titulo="¿Necesitas quedarte?" alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={ocupado} onClick={pedir}>{ocupado ? 'Enviando…' : 'Pedir permiso'}</button></>}>
      <p className={urg ? 'error' : 'aviso-linea'} style={{ marginTop: 0 }}><b>{urg ? 'Este trabajo es URGENTE.' : 'Este trabajo NO es urgente.'}</b><br />
        {urg ? 'Pide permiso igualmente: te contestan al momento.' : 'Si no da tiempo, lo normal es dejarlo para mañana. Pide permiso solo si de verdad hace falta.'}</p>
      <p><b>{t.titulo}</b></p>
      <div className="campo"><span>¿Cuánto tiempo más?</span>
        <div className="botones-eleccion" role="group" aria-label="Cuánto tiempo más">{[30, 60, 90, 120].map((m) =>
          <button key={m} type="button" className={'boton peq' + (min === m ? '' : ' sec')} aria-pressed={min === m} onClick={() => setMin(m)}>+{durPet(m)}</button>)}</div></div>
      <label className="campo"><span>¿Por qué hace falta hoy?</span><textarea rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
      <label className="boton sec">{foto ? 'Cambiar la foto' : 'Hacer foto de cómo está (obligatoria)'}
        <input type="file" accept="image/*" capture="environment" hidden aria-label="Foto de cómo está" onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {vista && <img src={vista} alt="Foto de cómo está" style={{ maxHeight: 160, marginTop: 8, borderRadius: 8 }} />}
      <p className="nota">Le llega un aviso al jefe. No te quedes hasta que te responda que sí.</p>
    </Ventana>
  );
}

/** Lo que pone en la fila del trabajo. */
export function textoPet(p: Peticion | undefined) {
  if (!p) return null;
  return p.estado === 'pendiente' ? `Pidió quedarse +${durPet(p.minutos)} · esperando respuesta`
    : p.estado === 'si' ? `Puede quedarse +${durPet(p.minutos)}` : 'No quedarse: se deja para mañana';
}

/** El trabajador ve la respuesta del jefe al abrir la app (una vez). */
export function RespuestaQuedarse({ pets }: { pets: Peticion[] }) {
  const [p, setP] = useState<Peticion | null>(null);
  useEffect(() => { if (!p) setP(pets.find((x) => x.estado !== 'pendiente' && !leer(`limpieza.quedarse.visto.${x.id}`)) ?? null); }, [pets, p]);
  if (!p) return null;
  const cerrar = () => { marcar(`limpieza.quedarse.visto.${p.id}`); setP(null); };
  const si = p.estado === 'si';
  return (
    <Ventana titulo={si ? 'Puedes quedarte' : 'No hace falta quedarse'} alCerrar={cerrar} pie={<button type="button" className="boton" onClick={cerrar}>Entendido</button>}>
      <p className={si ? 'aviso-linea' : 'error'} style={{ marginTop: 0 }}><b>{si ? `Puedes quedarte +${durPet(p.minutos)}.` : 'Vete a casa: se deja para mañana.'}</b><br />{p.titulo}</p>
      {p.respuesta && <p style={{ fontSize: 16 }}>{(p.respondido_por_nombre ?? 'El jefe').split(' ')[0]}: «{p.respuesta}»</p>}
    </Ventana>
  );
}

/** El jefe: «Piden quedarse (N)» y las ya contestadas de ese día. */
export function PidenQuedarse({ fecha }: { fecha: string }) {
  const { puede } = useSesion();
  const { pets, recargar } = useQuedarse(fecha);
  const [contestar, setContestar] = useState<{ p: Peticion; si: boolean } | null>(null);
  if (!puede('limpieza.quedarse.responder') || !pets.length) return null;
  const pend = pets.filter((p) => p.estado === 'pendiente'), resto = pets.filter((p) => p.estado !== 'pendiente');
  const fila = (p: Peticion) => (
    <div key={p.id} className="peticion">
      <p style={{ margin: 0 }}><b>{(p.nombre ?? '').split(' ')[0]} pide quedarse +{durPet(p.minutos)}</b></p>
      <p className="nota" style={{ marginTop: 2 }}>
        <span className={'chapa ' + (p.urgente ? 'urgente' : 'sin')}>{p.urgente ? 'Urgente' : 'No urgente'}</span> {p.titulo}{p.lugar ? ` · ${p.lugar}` : ''} · a las {hora(p.creado)}
        {p.estado !== 'pendiente' && <> · <span className={'chapa ' + (p.estado === 'si' ? 'firmado' : 'sin-cuadrar')}>{p.estado === 'si' ? 'Sí' : 'No'}{p.respondido ? ` · ${hora(p.respondido)}` : ''}</span></>}</p>
      <p style={{ margin: '4px 0' }}>{p.motivo}{p.respuesta ? ` · Respuesta: ${p.respuesta}` : ''}</p>
      <FotosTrabajo rutas={[p.foto]} />
      {p.estado === 'pendiente' && <div className="acciones-cal">
        <button type="button" className="boton peq" onClick={() => setContestar({ p, si: true })}>Sí</button>
        <button type="button" className="boton sec peq peligro" onClick={() => setContestar({ p, si: false })}>No, mañana</button></div>}
    </div>);
  return (
    <>
      {pend.length > 0 && <section className="tarjeta-seccion aviso-quedarse" aria-label="Piden quedarse"><h2 className="titulo-ir">Piden quedarse ({pend.length})</h2>{pend.map(fila)}</section>}
      {resto.length > 0 && <details className="plegable"><summary>Peticiones contestadas ({resto.length})</summary><div className="dentro-plegable">{resto.map(fila)}</div></details>}
      {contestar && <Contestar p={contestar.p} si={contestar.si} alCerrar={() => setContestar(null)} alGuardar={() => { setContestar(null); void recargar(); }} />}
    </>
  );
}

function Contestar({ p, si, alCerrar, alGuardar }: { p: Peticion; si: boolean; alCerrar: () => void; alGuardar: () => void }) {
  const [nota, setNota] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function guardar() {
    setOcupado(true);
    const { error } = await limp().rpc('responder_quedarse', { p_id: p.id, p_si: si, p_nota: nota.trim() || null });
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    aviso(si ? 'Le ha llegado el sí' : 'Le ha llegado el no'); alGuardar();
  }
  const quien = (p.nombre ?? '').split(' ')[0];
  return (
    <Ventana titulo={si ? 'Sí, puede quedarse' : 'No, se deja para mañana'} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className={'boton' + (si ? '' : ' peligro')} disabled={ocupado} onClick={guardar}>{si ? 'Sí, que se quede' : 'No, mañana'}</button></>}>
      <p style={{ marginTop: 0 }}>{p.nombre} · {p.titulo} · +{durPet(p.minutos)}</p>
      <label className="campo"><span>Mensaje para {quien} (opcional)</span><input maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)}
        placeholder={si ? 'Vale, pero no más de esa hora' : 'Mañana lo terminas a primera hora'} /></label>
      {si && <p className="nota">Se apunta solo como hora extra de hoy, con el trabajo y el motivo.</p>}
    </Ventana>
  );
}
