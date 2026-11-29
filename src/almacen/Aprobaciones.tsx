// Almacén → Por aprobar (decidido por Cristian el 29/11; como las aprobaciones de la app vieja, con permiso «almacen.aprobacion.dar»):
// las salidas de más de X € y las bajas de ejes piden el visto bueno. El apunte cuenta desde el principio; el visto bueno va aparte.
// Quien aprueba: Aprobar o Rechazar (con motivo). Rechazado = «hay que corregir» hasta que quien apunta pulsa «Ya está corregido».
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { alm, fCorta, fmt, textoError, type Catalogo } from './datos';

export interface ItemAprob { tipo: 'mov' | 'eje'; id: string; fecha: string; texto: string; detalle: string | null; eur: number | null; estado: 'ok' | 'no' | 'corr' | null;
  motivo: string | null; por: string | null; cuando: string | null; apunto: string | null }
export interface ConfAprob { desde?: string; salida_eur?: number; baja_eje?: boolean }
export const confAprob = (c: Catalogo): ConfAprob | null => (c.ajustesCrudos.get('aprobaciones') as ConfAprob | undefined) ?? null;

export function useAprobaciones(c: Catalogo | null, callado = false) {
  const { empresa } = useSesion();
  const [L, setL] = useState<ItemAprob[] | null>(null);
  const cargar = useCallback(async () => {
    if (!c) return;
    const { data, error } = await alm().rpc('por_aprobar', { p_empresa: empresa!.id });
    if (error) { if (!callado) aviso(textoError(error.message)); setL([]); return; }
    setL(((data ?? []) as ItemAprob[]).map((x) => ({ ...x, eur: x.eur == null ? null : Number(x.eur) })));
  }, [empresa, c, callado]);
  useEffect(() => { cargar(); }, [cargar]);
  return { L, cargar };
}
const hora = (t: string | null) => (t ? new Date(t).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

export function Aprobaciones({ c }: { c: Catalogo; recargar: () => void }) {
  const { empresa, puede } = useSesion();
  const { L, cargar } = useAprobaciones(c);
  const [rechazo, setRechazo] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const cf = confAprob(c);
  if (!L) return <p className="cargando" aria-busy="true">Cargando…</p>;
  const aprueba = puede('almacen.aprobacion.dar'), apunta = puede('almacen.movimiento.apuntar');
  const P = L.filter((x) => !x.estado), R = L.filter((x) => x.estado === 'no'), V = L.filter((x) => x.estado === 'ok' || x.estado === 'corr').sort((a, b) => (b.cuando ?? '').localeCompare(a.cuando ?? '')).slice(0, 10);
  async function marca(x: ItemAprob, estado: 'ok' | 'no' | 'corr', mot?: string) {
    const { error } = await alm().from('aprobaciones').insert({ empresa_id: empresa!.id, [x.tipo === 'mov' ? 'movimiento_id' : 'eje_id']: x.id, estado, motivo: mot?.trim() || null });
    if (error) return aviso(textoError(error.message));
    aviso(estado === 'ok' ? 'Aprobado' : estado === 'no' ? 'Rechazado: queda marcado para corregir' : 'Marcado como corregido');
    setRechazo(null); setMotivo(''); cargar();
  }
  const fila = (x: ItemAprob, botones: ReactNode, clase = '') => (
    <div key={`${x.tipo}-${x.id}`} className={`recuento-eje ${clase}`}>
      <span className="fila-txt"><b>{x.texto}{x.eur != null ? ` · ${fmt(Math.round(x.eur))} €` : ''}</b>
        <small>{[x.detalle, x.apunto, fCorta(x.fecha)].filter(Boolean).join(' · ')}</small>
        {x.estado === 'no' && <small className="error">Rechazado por {x.por ?? '?'} el {hora(x.cuando)}{x.motivo ? `: «${x.motivo}»` : ''}</small>}
        {(x.estado === 'ok' || x.estado === 'corr') && <small className="suave">{x.estado === 'ok' ? 'Aprobado' : 'Corregido'} por {x.por ?? '?'} el {hora(x.cuando)}</small>}</span>
      {botones}
    </div>);
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>{cf ? `Piden el visto bueno: ${[cf.salida_eur ? `las salidas de más de ${fmt(cf.salida_eur)} €` : null, cf.baja_eje !== false ? 'las bajas de ejes' : null].filter(Boolean).join(' y ') || 'nada'}${cf.desde ? `, desde el ${fCorta(cf.desde)}` : ''}.` : 'Todavía no está puesto qué pide visto bueno (Ajustes → Aprobaciones).'} El apunte cuenta desde el principio; esto es el visto bueno.</p>
      <h3 className="titulo-ir">Pendientes ({P.length})</h3>
      {P.length ? <div className="lista-recuento">{P.map((x) => fila(x, aprueba
        ? <div className="acciones-cal">
          <button type="button" className="boton peq" onClick={() => marca(x, 'ok')}>Aprobar</button>
          {rechazo === x.id ? <>
            <input aria-label="Por qué no" value={motivo} maxLength={300} placeholder="Por qué no (opcional)" onChange={(e) => setMotivo(e.target.value)} />
            <button type="button" className="boton sec peq" onClick={() => marca(x, 'no', motivo)}>Confirmar rechazo</button></>
            : <button type="button" className="boton sec peq" onClick={() => { setRechazo(x.id); setMotivo(''); }}>Rechazar</button>}</div>
        : <small className="suave">Esperando el visto bueno</small>))}</div>
        : <p className="cuadre cuadre-ok">✓ No hay nada pendiente de aprobar.</p>}
      {R.length > 0 && <><h3 className="titulo-ir">Rechazados: hay que corregir ({R.length})</h3>
        <div className="lista-recuento">{R.map((x) => fila(x, apunta ? <button type="button" className="boton peq" onClick={() => marca(x, 'corr')}>Ya está corregido</button> : null, 'es-baja'))}</div></>}
      {V.length > 0 && <><h3 className="titulo-ir">Últimos vistos</h3><div className="lista-recuento">{V.map((x) => fila(x, null, 'marcado'))}</div></>}
      {!aprueba && <p className="nota">Aprueban quienes tienen el permiso «Dar el visto bueno» (de partida, el administrador y el encargado).</p>}
    </>
  );
}
