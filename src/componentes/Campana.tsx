// Campana de avisos (como la de la vieja, comun/campana.js): todo lo pendiente de un módulo en un sitio, con un número.
// El número cuenta lo urgente y lo que hay que hacer (rojo y ámbar); lo informativo sale en la lista pero no suma.
import { useState } from 'react';
import { Ventana } from './basicos';
import type { AvisoCampana } from './Reglas';

const ORD = { bad: 0, warn: 1, info: 2 } as const;
const CHAPA = { bad: 'chapa sin-cuadrar', warn: 'chapa pendiente', info: 'chapa sin' } as const;
const NOM = { bad: 'Urgente', warn: 'Aviso', info: 'Para saber' } as const;

export function Campana({ avisos }: { avisos: AvisoCampana[] }) {
  const [abre, setAbre] = useState(false);
  const L = avisos.slice().sort((a, b) => ORD[a.niv] - ORD[b.niv]);
  const n = L.filter((x) => x.niv !== 'info').length, hayBad = L.some((x) => x.niv === 'bad');
  const etq = n ? `Avisos: ${n} pendientes` : 'Avisos: nada pendiente';
  return <>
    <button type="button" className={'campana' + (hayBad ? ' hay-bad' : '')} aria-label={etq} title={etq} onClick={() => setAbre(true)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
      <span>Avisos</span>{n > 0 && <span className="campana-n">{n > 99 ? '99+' : n}</span>}
    </button>
    {abre && <Ventana titulo="Avisos" alCerrar={() => setAbre(false)}>
      {!L.length ? <p className="nota">Todo al día. No hay nada pendiente.</p>
        : L.map((x, i) => <button key={i} type="button" className="campana-it" disabled={!x.ir} onClick={() => { setAbre(false); x.ir?.(); }}>
          <span className={CHAPA[x.niv]}>{NOM[x.niv]}</span>
          <span className="campana-tx"><b>{x.t}</b>{x.d && <small>{x.d}</small>}</span>{x.ir && <span aria-hidden="true">›</span>}
        </button>)}
    </Ventana>}
  </>;
}
