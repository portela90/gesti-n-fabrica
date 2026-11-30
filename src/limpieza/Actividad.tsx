// Limpieza, parte 6 del cotejo: «Actividad reciente» (como la vieja, 07b-actividad.js): lo último de los 30 días en los trabajos y las
// incidencias, con quién y hace cuánto, juntando lo que se repite seguido. La ven el jefe y el encargado (lo comprueba la base de datos).
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { limp } from './MiDia';

interface Ev { en: string; que: string; titulo: string | null; quien: string | null; trabajo?: string; incidencia?: string; urgente?: boolean; baja?: boolean; lugar?: string | null; n?: number }
export function hace(en: string, ahora = Date.now()) {
  const m = Math.round((ahora - Date.parse(en)) / 60000); if (m < 1) return 'ahora'; if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `hace ${h} h`; const d = Math.round(h / 24); return d === 1 ? 'ayer' : `hace ${d} días`;
}
/** Lo mismo, de la misma persona y en el mismo trabajo en menos de 10 min, va junto («3 fotos»). */
function juntar(L: Ev[]) {
  const o: Ev[] = [];
  L.forEach((x) => { const p = o[o.length - 1];
    if (p && p.que === x.que && p.quien === x.quien && p.trabajo && p.trabajo === x.trabajo && Math.abs(Date.parse(p.en) - Date.parse(x.en)) < 600000) { p.n = (p.n ?? 1) + 1; return; }
    o.push({ ...x, n: 1 }); });
  return o;
}
const texto = (x: Ev) => (x.incidencia ? `${x.que}${x.lugar ? ` en ${x.lugar}` : ''}: ${x.titulo ?? ''}`
  : x.que === 'Foto añadida' && (x.n ?? 1) > 1 ? `${x.n} fotos en «${x.titulo}»` : `${x.que}: «${x.titulo ?? ''}»`);
const iniciales = (q: string | null) => String(q ?? '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function Actividad() {
  const { empresa } = useSesion();
  const [L, setL] = useState<Ev[] | null>(null);
  const [todo, setTodo] = useState(false);
  useEffect(() => { let vivo = true;
    void limp().rpc('actividad', { p_empresa: empresa!.id, p_limite: 150 }).then(({ data, error }) => { if (vivo) setL(error ? [] : juntar((data ?? []) as Ev[])); });
    return () => { vivo = false; }; }, [empresa]);
  if (!L || !L.length) return null;   // sin permiso o sin nada: no se enseña
  const V = todo ? L : L.slice(0, 12);
  return (
    <section className="tarjeta-seccion actividad" aria-label="Actividad reciente">
      <div className="col-hd"><h2 className="subtitulo" style={{ margin: 0 }}>Actividad reciente</h2><span className="nota" style={{ margin: 0 }}>últimos 30 días</span></div>
      <ul className="act-l">{V.map((x, i) => <li key={i} className={'act-it' + (x.baja || x.urgente ? ' baja' : '')}>
        <span className="act-av" aria-hidden="true">{iniciales(x.quien)}</span>
        <span className="act-tx"><span>{texto(x)}</span><small>{x.quien ?? 'La app'} · {hace(x.en)}</small></span></li>)}</ul>
      {L.length > 12 && <button type="button" className="boton sec peq" onClick={() => setTodo(!todo)}>{todo ? 'Ver menos' : `Ver más (${L.length - 12})`}</button>}
    </section>
  );
}
