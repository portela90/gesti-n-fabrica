// Limpieza, parte 6 del cotejo: mandar por WhatsApp el día a cada persona, la lista entera a un grupo o un trabajo suelto (como la vieja,
// enviarDiaWA y enviarOTWA). Se abre WhatsApp con el mensaje ya escrito: solo hay que pulsar enviar. Es gratis: no hace falta ningún servicio.
import { Ventana } from '../componentes/basicos';
import { hoy, type Trabajo } from './MiDia';
import type { Opcion } from './listas';

/** El teléfono para wa.me: solo números, con el 34 si es de 9 cifras. */
export function telWA(t?: string | null) {
  let d = String(t ?? '').replace(/[^0-9+]/g, ''); if (!d) return '';
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.length === 9) d = `34${d}`;
  return d;
}
export const waLink = (tel: string | null | undefined, txt: string) => `https://wa.me/${telWA(tel)}?text=${encodeURIComponent(txt)}`;
const urlApp = () => `${location.origin}${location.pathname}#/m/limpieza`;
const fLarga = (f: string) => new Date(`${f}T12:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const linea = (t: Trabajo) => `• ${t.titulo}${[t.maquina, t.zona, t.lugar].filter(Boolean).length ? ` (${[t.maquina, t.zona, t.lugar].filter(Boolean).join(' · ')})` : ''}${t.turno ? ` · ${t.turno}` : ''}${t.urgente ? ' URGENTE' : ''}`;
const nom1 = (p: Opcion) => p.nombre.split(' ')[0];

/** Quién tiene que hacer cada trabajo pendiente (los asignados, que ya cuentan a quien cubre, o todo el equipo). */
export function repartoDia(lista: Trabajo[], personas: Opcion[]) {
  const P = new Map<string, Trabajo[]>();
  const pon = (id: string, t: Trabajo) => P.set(id, [...(P.get(id) ?? []), t]);
  lista.filter((t) => t.estado !== 'hecho').forEach((t) => {
    if (t.todo_equipo) personas.filter((p) => !p.baja && p.equipo_id && p.equipo_id === t.equipo_id).forEach((p) => pon(p.id, t));
    else t.asignados.forEach((id) => { if (personas.some((p) => p.id === id)) pon(id, t); });
  });
  return P;
}

/** «Enviar por WhatsApp» del día: un botón por persona con su lista y otro para mandarlo todo a un grupo. */
export function WhatsAppDia({ fecha, lista, personas, alCerrar }: { fecha: string; lista: Trabajo[]; personas: Opcion[]; alCerrar: () => void }) {
  const P = repartoDia(lista, personas);
  const dia = `${fecha === hoy() ? 'de hoy, ' : 'del '}${fLarga(fecha)}`;
  const gente = personas.filter((p) => P.has(p.id));
  const txtDe = (p: Opcion) => `Hola ${nom1(p)}, tus trabajos ${dia}:\n${P.get(p.id)!.map(linea).join('\n')}\n\nMárcalos en la app: ${urlApp()}`;
  const grupo = `Trabajos ${dia}:\n\n${gente.map((p) => `*${p.nombre}*\n${P.get(p.id)!.map(linea).join('\n')}`).join('\n\n')}\n\nApp: ${urlApp()}`;
  return (
    <Ventana titulo="Enviar por WhatsApp" alCerrar={alCerrar} pie={<button type="button" className="boton sec" onClick={alCerrar}>Cerrar</button>}>
      <p className="nota" style={{ marginTop: 0 }}>Se abre WhatsApp con el mensaje ya escrito. Solo tienes que pulsar enviar.</p>
      {!gente.length ? <p className="nota">No hay trabajos pendientes con persona este día.</p> : <>
        <div className="lista">{gente.map((p) => <div key={p.id} className="fila fila-wa">
          <span className="fila-txt"><b>{p.nombre}</b><small>{P.get(p.id)!.length} {P.get(p.id)!.length === 1 ? 'trabajo' : 'trabajos'}{p.telefono ? '' : ' · sin teléfono: elegirás el chat'}</small></span>
          <a className="boton peq" href={waLink(p.telefono, txtDe(p))} target="_blank" rel="noreferrer" aria-label={`WhatsApp a ${p.nombre}`}>WhatsApp</a>
        </div>)}</div>
        <a className="boton sec" style={{ display: 'block', textAlign: 'center', marginTop: 10 }} href={waLink('', grupo)} target="_blank" rel="noreferrer">Enviar la lista entera a un grupo</a>
      </>}
      {personas.some((p) => !p.baja && !p.telefono) && <p className="nota">Pon los teléfonos en la ficha de cada trabajador para que se abra directo su chat.</p>}
    </Ventana>
  );
}

/** WhatsApp de un trabajo suelto: a la persona (o a elegir si son varias). */
export function WhatsAppTrabajo({ t, personas, alCerrar }: { t: Trabajo; personas: Opcion[]; alCerrar: () => void }) {
  const ids = [...(repartoDia([{ ...t, estado: 'pendiente' }], personas).keys())];
  const txt = (p?: Opcion) => `${p ? `Hola ${nom1(p)}, tienes` : 'Tienes'} este trabajo ${t.fecha === hoy() ? 'hoy' : `el ${fLarga(t.fecha)}`}:\n${linea(t)}${t.descripcion ? `\n${t.descripcion}` : ''}\n\nMárcalo en la app: ${urlApp()}`;
  return (
    <Ventana titulo="Enviar por WhatsApp" alCerrar={alCerrar} pie={<button type="button" className="boton sec" onClick={alCerrar}>Cerrar</button>}>
      <p className="nota" style={{ marginTop: 0 }}>«{t.titulo}». Se abre WhatsApp con el mensaje ya escrito.</p>
      {!ids.length ? <a className="boton" href={waLink('', txt())} target="_blank" rel="noreferrer">Elegir el chat en WhatsApp</a>
        : <div className="lista">{ids.map((id) => { const p = personas.find((x) => x.id === id)!;
          return <div key={id} className="fila fila-wa"><span className="fila-txt"><b>{p.nombre}</b>{!p.telefono && <small>sin teléfono: elegirás el chat</small>}</span>
            <a className="boton peq" href={waLink(p.telefono, txt(p))} target="_blank" rel="noreferrer" aria-label={`WhatsApp a ${p.nombre}`}>WhatsApp</a></div>; })}</div>}
    </Ventana>
  );
}
