// Almacén → Ronda (trozo 3c, decidido por Cristian el 29/11; como la «Ronda de consumos» de la app vieja): la vuelta de cada mañana
// paso a paso y en el orden en que se anda. Cada contador se guarda solo al escribirlo; se puede salir a apuntar otra cosa y volver.
// Los pasos y su orden son el ajuste «ronda» (Ajustes → Ronda de consumos).
import { useCallback, useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { alm, codMaq, fCorta, fmt, hoy, nombreDe, textoError, type Catalogo } from './datos';
import { avisoLectura, lecturasDe, sumarDias, type Contador } from './aceites';
import { FotoContador, useAceites } from './Aceites';
import { FormCambio, usePistones } from './Pistones';
import { FormMovimiento, type Inicial } from './Movimientos';
import { cambiosHoy, cargarMarcas, consumoHoy, estadoRonda, hecho, lecturaHoy, marcaAntes, marcaHoy, rondaSigue, rondaTermina, type Estado, type Marca, type Paso } from './ronda';

export function useRonda(c: Catalogo | null) {
  const { empresa } = useSesion();
  const { D, cargar: cargarD } = useAceites(c);
  const { P, cargar: cargarP } = usePistones(c);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const cargarM = useCallback(async () => { try { setMarcas(await cargarMarcas(empresa!.id, sumarDias(hoy(), -60))); } catch (e) { aviso(textoError((e as Error).message)); } }, [empresa]);
  useEffect(() => { cargarM(); }, [cargarM, c]);
  const E: Estado = { marcas, D, P };
  return { E, cargar: () => { cargarM(); cargarD(); cargarP(); } };
}

/** Tarjeta para Hoy: cómo va la ronda de hoy. */
export function TarjetaRonda({ c, ir }: { c: Catalogo; ir: (r: string) => void }) {
  const { puede } = useSesion();
  const { E } = useRonda(c);
  const h = hoy(), R = estadoRonda(c, E, h);
  if (!R.tot || !puede('almacen.movimiento.apuntar')) return null;
  return (
    <div className="linea-aviso aviso-info">
      <button type="button" className="linea-aviso-ir" onClick={() => ir('/m/almacen/ronda')}>
        <span><b>Ronda de consumos</b> · {R.n ? (R.sig ? `${R.n} de ${R.tot} hechos · sigue: ${R.sig.titulo}` : 'hecha hoy ✓') : `${R.tot} pasos: ${R.pasos.slice(0, 3).map((p) => p.titulo.toLowerCase()).join(', ')}…`}</span>
        <span className="fila-flecha" aria-hidden="true">›</span></button>
    </div>
  );
}

/** Barra «‹ Volver a la ronda» en las demás pantallas del Almacén mientras la ronda está empezada. */
export function BarraRonda({ c, ir }: { c: Catalogo; ir: (r: string) => void }) {
  const { E } = useRonda(c);
  const R = estadoRonda(c, E, hoy());
  if (!R.sig) return null;
  return (
    <button type="button" className="linea-aviso-ir aviso-suelto aviso-warn barra-ronda" onClick={() => ir('/m/almacen/ronda')}>
      <span><b>‹ Volver a la ronda</b> · {R.n} de {R.tot} · sigue: {R.sig.titulo}</span><span className="fila-flecha" aria-hidden="true">›</span></button>
  );
}

export function Ronda({ c, recargar, ir }: { c: Catalogo; recargar: () => void; ir: (r: string) => void }) {
  const { empresa, puede } = useSesion();
  const { E, cargar } = useRonda(c);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ventana, setVentana] = useState<{ que: 'piston' | 'consumo'; p: Paso } | null>(null);
  const h = hoy();
  useEffect(() => { rondaSigue(h); }, [h]);
  if (!E.D || !E.P) return <p className="cargando" aria-busy="true">Cargando…</p>;
  const R = estadoRonda(c, E, h);
  if (!R.tot) return <div className="vacio"><p><b>Todavía no hay pasos en la ronda.</b></p><p>Llegan con la copia de la app vieja, o se ponen en Ajustes → Ronda de consumos.</p></div>;
  const apunta = puede('almacen.movimiento.apuntar');
  const abre = abierto === '__' ? null : abierto ?? R.sig?.id ?? null;
  async function marcar(p: Paso, nada = false) {
    const { error } = await alm().from('ronda_marcas').insert({ empresa_id: empresa!.id, fecha: h, paso: p.id, nada });
    if (error) return aviso(textoError(error.message));
    setAbierto(null); cargar();
  }
  const hora = (m: Marca) => new Date(m.creado).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const contador = (id: string) => E.D!.contadores.find((k) => k.id === id);
  function resumen(p: Paso) {
    if (p.tipo === 'contadores') return (p.contadores ?? []).map((id) => `${contador(id)?.nombre ?? '?'} ${fmt(lecturaHoy(E, id, h)?.valor ?? 0)}`).join(' · ');
    if (p.tipo === 'pistones' && !marcaHoy(E, p, h)) { const n = cambiosHoy(c, E, p, h).length; return `${n} ${n === 1 ? 'cambio apuntado' : 'cambios apuntados'} hoy`; }
    if (p.tipo === 'consumo' && !marcaHoy(E, p, h)) return `${fmt(consumoHoy(c, p, h).reduce((s, m) => s + m.cantidad, 0))} apuntado hoy`;
    const m = marcaHoy(E, p, h);
    return m ? (m.nada ? 'Ninguno' : `Revisado a las ${hora(m)}`) : '';
  }
  return (
    <>
      <div className="tarjeta-seccion">
        <p className="resumen-reponer"><b>{R.n} de {R.tot}</b> · {R.sig ? `siguiente: ${R.sig.titulo}` : 'ronda terminada ✓'}</p>
        <div className="barra-progreso" role="progressbar" aria-valuemin={0} aria-valuemax={R.tot} aria-valuenow={R.n}><i style={{ width: `${Math.round((R.n * 100) / R.tot)}%` }} /></div>
        <p className="nota">Puedes salir a apuntar otra cosa y volver cuando quieras: lo que has hecho hoy queda guardado.</p>
      </div>
      <div className="lista-recuento">{R.pasos.map((p, i) => {
        const ok = hecho(c, E, p, h), ab = p.id === abre;
        return (
          <section key={p.id} className={`recuento-eje ronda-paso${ok ? ' marcado' : ''}`} aria-label={p.titulo}>
            <button type="button" className="recuento-cab boton-plano" aria-expanded={ab} onClick={() => setAbierto(ab ? '__' : p.id)}>
              <span><b>{i + 1}. {p.titulo}</b><br /><small>{ok ? `✓ ${resumen(p)}` : p.sub ?? ''}</small></span>
              <span className={ok ? 'chapa firmado' : 'chapa sin'}>{ok ? '✓' : ab ? '▾' : '▸'}</span></button>
            {ab && apunta && <div className="recuento-linea">
              {p.tipo === 'contadores' && <PasoContadores E={E} p={p} alGuardar={cargar} />}
              {p.tipo === 'pistones' && <PasoPistones c={c} E={E} p={p} alApuntar={() => setVentana({ que: 'piston', p })} alRevisado={() => marcar(p)} />}
              {p.tipo === 'consumo' && <PasoConsumo c={c} E={E} p={p} alApuntar={() => setVentana({ que: 'consumo', p })} alNinguno={() => marcar(p, true)} />}
              {p.tipo === 'hecho' && <div className="acciones-cal">
                {p.enlace && <a className="boton sec" href={p.enlace} target={p.enlace.startsWith('#') ? undefined : '_blank'} rel="noreferrer">Abrir</a>}
                {!marcaHoy(E, p, h) && <button type="button" className="boton" onClick={() => marcar(p)}>✓ Hecho</button>}</div>}
            </div>}
          </section>);
      })}</div>
      <div className="acciones-cal">
        {puede('almacen.dotacion.editar') && <button type="button" className="boton sec peq" onClick={() => ir('/m/almacen/ajustes')}>Cambiar los pasos o el orden</button>}
        <button type="button" className="boton sec peq" onClick={() => { rondaTermina(); ir('/m/almacen/hoy'); }}>Terminar por hoy</button>
      </div>
      {ventana?.que === 'piston' && <FormCambio c={c} P={E.P} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); recargar(); cargar(); }} />}
      {ventana?.que === 'consumo' && <FormMovimiento c={c} inicial={{ tipo: 'salida', articulo_id: ventana.p.articulo ?? undefined, almacen_id: ventana.p.almacen ?? undefined, cantidad: ventana.p.cantidad ?? undefined } as Inicial}
        alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); recargar(); }} />}
    </>
  );
}

/** Cada contador se guarda solo al salir de la casilla; si la lectura es rara, avisa y hay que confirmarla. */
function PasoContadores({ E, p, alGuardar }: { E: Estado; p: Paso; alGuardar: () => void }) {
  const K = (p.contadores ?? []).map((id) => E.D!.contadores.find((k) => k.id === id)).filter(Boolean) as Contador[];
  return (<>{K.map((k) => <UnContador key={k.id} E={E} k={k} alGuardar={alGuardar} />)}
    <p className="nota">Cada contador se guarda solo al pasar al siguiente. Los GRG se apuntan en Aceites → Apuntar lecturas.</p></>);
}
function UnContador({ E, k, alGuardar }: { E: Estado; k: Contador; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const h = hoy(), D = E.D!, ant = lecturasDe(D, k).filter((l) => l.fecha < h).pop(), ya = lecturaHoy(E, k.id, h);
  const [v, setV] = useState(ya ? String(ya.valor).replace('.', ',') : '');
  const [av, setAv] = useState<string | null>(null);
  const [estado, setEstado] = useState<'' | 'guardando' | 'ok' | 'mal'>(ya ? 'ok' : '');
  const x = v.trim() === '' ? null : Number(v.trim().replace(/\./g, '').replace(',', '.'));
  async function guarda(forzar: boolean) {
    if (x == null) return;
    if (!(x >= 0) || !Number.isFinite(x)) { setAv('Lectura no válida'); return; }
    if (ya && ya.valor === x && !forzar) return;
    if (!forzar) { const t = avisoLectura(D, k, h, x); if (t) { setAv(t); return; } }
    setAv(null); setEstado('guardando');
    const r = ya ? await alm().from('lecturas').update({ valor: x }).eq('id', ya.id) : await alm().from('lecturas').insert({ empresa_id: empresa!.id, contador_id: k.id, fecha: h, valor: x });
    if (r.error) { setEstado('mal'); return aviso(textoError(r.error.message)); }
    setEstado('ok'); aviso(`${k.nombre} guardado`); alGuardar();
  }
  const d = ant && x != null ? Math.round((x - ant.valor) * 100) / 100 : null;
  return (
    <label className="campo"><span>{k.nombre}{ant ? ` · antes ${fmt(ant.valor)} (${fCorta(ant.fecha)})` : ''}</span>
      <span className="fila-boton"><input inputMode="decimal" autoComplete="off" enterKeyHint="next" value={v} placeholder={ant ? fmt(ant.valor) : 'lectura'}
        onChange={(e) => { setV(e.target.value); setAv(null); if (estado === 'ok') setEstado(''); }} onBlur={() => guarda(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
        {k.pista && <FotoContador k={k} prev={ant?.valor ?? null} alLeer={(n) => { setV(String(n).replace('.', ',')); setAv(null); }} />}</span>
      {av ? <span className="error">{av} <button type="button" className="boton sec peq" onClick={() => guarda(true)}>Está bien, guardar</button></span>
        : estado === 'ok' && x != null ? <small className="suave">✓ Guardado {fmt(x)}{d != null ? ` = ${fmt(d)} ${k.unidad}` : ''}</small>
        : estado === 'guardando' ? <small className="suave">Guardando…</small> : d != null ? <small className="suave">= {fmt(d)} {k.unidad}</small> : null}
    </label>
  );
}

function PasoPistones({ c, E, p, alApuntar, alRevisado }: { c: Catalogo; E: Estado; p: Paso; alApuntar: () => void; alRevisado: () => void }) {
  const h = hoy(), ult = marcaAntes(E, p, h), mh = marcaHoy(E, p, h), desde = ult ? ult.creado : '';
  const L = (E.P?.cambios ?? []).filter((x) => c.maquinas.find((m) => m.id === x.activo_id)?.centro_id === p.centro && x.creado > desde).slice(-30).reverse();
  return (<>
    <p className="nota">{ult ? `La última vez que miraste fue el ${fCorta(ult.fecha)}. Cambios apuntados desde entonces:` : 'Primera vez: estos son los últimos cambios apuntados.'}</p>
    {L.length ? <div className="lista">{L.map((x) => (
      <div key={x.id} className="fila"><span className="fila-txt"><b>Pistón {x.diametro} · {codMaq(c, x.activo_id)}</b><small>{fCorta(x.fecha)}{x.motivo ? ` · ${x.motivo.toLowerCase()}` : ''}{x.quien_texto ? ` · ${x.quien_texto}` : ''}</small></span></div>))}</div>
      : <p className="nota">Ninguno apuntado.</p>}
    <div className="acciones-cal">
      <button type="button" className="boton sec" onClick={alApuntar}>＋ Apuntar cambio de pistón</button>
      <button type="button" className="boton" disabled={!!mh} onClick={alRevisado}>{mh ? `✓ Revisado a las ${new Date(mh.creado).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : '✓ Revisado, no falta ninguno'}</button>
    </div>
  </>);
}

function PasoConsumo({ c, E, p, alApuntar, alNinguno }: { c: Catalogo; E: Estado; p: Paso; alApuntar: () => void; alNinguno: () => void }) {
  const h = hoy(), G = consumoHoy(c, p, h), mh = marcaHoy(E, p, h), a = c.articulos.find((x) => x.id === p.articulo);
  if (!a) return <p className="nota">Este paso no tiene artículo: ponlo en Ajustes → Ronda de consumos.</p>;
  const tot = G.reduce((s, m) => s + m.cantidad, 0), uno = p.cantidad ?? 1;
  return (<>
    {G.length > 0 && <p className="cuadre cuadre-ok">✓ Apuntado hoy: {fmt(tot)} {a.unidad}{p.unidad && uno > 1 ? ` (${fmt(Math.round((tot / uno) * 10) / 10)} ${p.unidad}s)` : ''}</p>}
    <div className="acciones-cal">
      <button type="button" className="boton" onClick={alApuntar}>{G.length ? `＋ Apuntar más${p.unidad ? ` ${p.unidad}s` : ''}` : `＋ Apuntar${p.unidad ? ` ${p.unidad}s` : ' consumo'}`}</button>
      {!G.length && <button type="button" className="boton sec" disabled={!!mh} onClick={alNinguno}>{mh ? '✓ Ninguno' : 'Ninguno'}</button>}
    </div>
    <p className="nota">Viene puesto {a.nombre}{p.almacen ? ` del ${nombreDe(c.almacenes, p.almacen)}` : ''}{p.unidad ? ` y un ${p.unidad} (${fmt(uno)} ${a.unidad}): cambia la cantidad si son más` : ''}.</p>
  </>);
}
