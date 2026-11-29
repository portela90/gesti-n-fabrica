// Almacén → Barras y horno (trozo 2c, decidido por Cristian el 29/11: un apartado con pestañas Barras · Tornillos · Horno).
// Como la app vieja: piezas con su stock y en qué máquinas van, «Registrar cambio» (máquina, pieza, cuántas, motivo, de qué almacén),
// barras rotas guardadas para recuperar (mandar al taller, vuelven convertidas en otra o a chatarra), tolvas del horno quitadas,
// en el taller y de vuelta, qué lleva cada inyectora y los últimos cambios. Secciones, motivos y grupos: ajuste «recambios».
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, codMaq, fCorta, fmt, hoy, nivel, NIVEL, nombreDe, stockDe, sumarDias, textoError, type Articulo, type Catalogo } from './datos';
import {
  cambios, cargarFuera, confRecambios, cuentasRecuperar, esTolva, maquinaDe, maquinasDe, nombrePieza, pendiente, piezas, porGrupos, porMaquina, quitadas,
  type ConfRecambios, type DatosFuera, type Fuera, type Seccion,
} from './recambios';
import { FichaArticulo } from './Stock';
import { llevaPlano, ModificacionesPlanos } from './Planos';
import { PreguntaAveria, preguntaPor } from './Averias';
import { FormMovimiento, type Inicial } from './Movimientos';

const CHAPA = { bad: 'chapa mal', warn: 'chapa pendiente', ok: 'chapa firmado', na: 'chapa sin' } as const;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
const eur = (n: number) => `${fmt(Math.round(n * 100) / 100)} €`;
/** El almacén de donde sale: el de producción de la nave de la máquina con stock; si no, cualquiera con stock; si no, el principal. */
function almacenDe(c: Catalogo, art: string, maq: string | null) {
  const nave = maq ? c.maquinas.find((m) => m.id === maq)?.centro_id : null;
  const con = (id: string) => stockDe(c, art, id) > 0;
  return (c.almacenes.find((x) => !x.baja && x.tipo === 'produccion' && x.centro_id === nave && con(x.id)) ?? c.almacenes.find((x) => !x.baja && con(x.id))
    ?? c.almacenes.find((x) => x.id === c.fichas.get(art)?.almacen_principal_id))?.id ?? '';
}

export function Recambios({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa, puede } = useSesion();
  const conf = useMemo(() => confRecambios(c), [c]);
  const [D, setD] = useState<DatosFuera | null>(null);
  const cargar = useCallback(async () => { try { setD(await cargarFuera(empresa!.id)); } catch (e) { aviso(textoError((e as Error).message)); } }, [empresa]);
  useEffect(() => { cargar(); }, [cargar, c]);
  const [sec, setSec] = useState(() => { try { return localStorage.getItem('gf-recambios') ?? ''; } catch { return ''; } });
  const [ventana, setVentana] = useState<{ que: 'cambio' | 'entrada' | 'enviar' | 'vuelta' | 'tolvas' | 'sinarreglo' | 'corregir'; maq?: string; f?: Fuera } | null>(null);
  const [ficha, setFicha] = useState<Articulo | null>(null);
  const [mas, setMas] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [maq, setMaq] = useState('');
  const apunta = puede('almacen.movimiento.apuntar');
  if (!conf.secciones.length) return <div className="vacio"><p><b>Todavía no hay secciones de barras y horno.</b></p><p>Llegan con la copia de la app vieja, o se ponen en Ajustes.</p></div>;
  const s = conf.secciones.find((x) => x.codigo === sec) ?? conf.secciones[0];
  const elegir = (k: string) => { setSec(k); setMaq(''); try { localStorage.setItem('gf-recambios', k); } catch { /* sin almacenamiento */ } };
  const A = piezas(c, s), h = hoy();
  const C30 = cambios(c, s, sumarDias(h, -30)), C90 = cambios(c, s, sumarDias(h, -90));
  const bajo = A.filter((a) => { const n = nivel(c, a); return n === 'bad' || n === 'warn'; });
  const listo = () => { setVentana(null); recargar(); cargar(); };
  const plegable = (k: string, titulo: string, hijo: () => React.ReactNode) => (
    <details className="plegable" open={abierto === k} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; if (o !== (abierto === k)) setAbierto(o ? k : null); }}>
      <summary>{titulo}</summary>{abierto === k && <div className="dentro-plegable">{hijo()}</div>}</details>);
  const maquinas = c.maquinas.filter((m) => !m.baja).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const sinAsignar = maquinas.filter((m) => !A.some((a) => maquinasDe(c, a).includes(m.id)));
  const filaPieza = (a: Articulo, extra?: string) => {
    const n = nivel(c, a), ms = maquinasDe(c, a), c90 = C90.filter((m) => m.articulo_id === a.id).reduce((t, m) => t + m.cantidad, 0);
    return (
      <button key={a.id} type="button" className="fila" onClick={() => setFicha(a)}>
        <span className="fila-txt"><b>{nombrePieza(a)}</b>
          <small>{extra ?? [ms.length ? `va en ${ms.map((id) => codMaq(c, id)).join(', ')}${s.por_maquina > 1 || porMaquina(c, s, a) > 1 ? ` (${porMaquina(c, s, a)} por máquina)` : ''}` : 'sin máquinas asignadas',
            c.fichas.get(a.id)?.pedido_en ? `pedida el ${fCorta(c.fichas.get(a.id)!.pedido_en)}` : null, c90 ? `cambios en 3 meses: ${fmt(c90)}` : null].filter(Boolean).join(' · ')}</small></span>
        <span className="fila-cifra">{fmt(stockDe(c, a.id))}{a.minimo ? <small> mín {fmt(a.minimo)}</small> : null}</span>
        <span className={CHAPA[n]}>{NIVEL[n]}</span>
      </button>);
  };
  const ultimos = cambios(c, s, sumarDias(h, -60)).slice(0, 25);
  const art = (id: string) => c.articulos.find((x) => x.id === id);
  return (
    <>
      {conf.secciones.length > 1 && <div className="botones-eleccion" role="group" aria-label="Sección">
        {conf.secciones.map((x) => <button key={x.codigo} type="button" className={'boton peq' + (x.codigo === s.codigo ? '' : ' sec')} aria-pressed={x.codigo === s.codigo} onClick={() => elegir(x.codigo)}>{x.nombre}</button>)}
      </div>}
      <dl className="cifras-ficha">
        <div><dt>Referencias</dt><dd>{A.length}</dd></div>
        <div><dt>En stock</dt><dd>{fmt(A.reduce((t, a) => t + stockDe(c, a.id), 0))}</dd></div>
        <div><dt>Para pedir</dt><dd>{bajo.length}</dd></div>
        <div><dt>Cambios 30 días</dt><dd>{fmt(C30.reduce((t, m) => t + m.cantidad, 0))}</dd></div>
      </dl>
      {apunta && <div className="acciones-cal">
        <button type="button" className="boton" disabled={!A.length} onClick={() => setVentana({ que: 'cambio' })}>Registrar cambio</button>
        <button type="button" className="boton sec" disabled={!A.length} onClick={() => setVentana({ que: 'entrada' })}>Entrada</button>
        <button type="button" className="boton sec peq" aria-expanded={mas} onClick={() => setMas((x) => !x)}>⋯ Más</button>
      </div>}
      {mas && <div className="panel-mas"><p className="nota">Las referencias nuevas de {s.nombre.toLowerCase()} se dan de alta en Configuración → Artículos, con la familia «{c.familias.find((f) => f.codigo === s.familia)?.nombre ?? s.familia}». Para contarlas, Stock → ⋯ Más → Inventario.</p></div>}
      {!A.length && <p className="nota">Todavía no hay ninguna {s.uno}. Se dan de alta en Configuración → Artículos con la familia «{s.familia}».</p>}

      {s.recuperar && D && <BarrasRecuperar c={c} D={D} bajo={bajo.length > 0} apunta={apunta} alEnviar={() => setVentana({ que: 'enviar' })} alVuelta={(f) => setVentana({ que: 'vuelta', f })} alCambiar={cargar} />}
      {s.tolvas && D && <Tolvas c={c} conf={conf} D={D} A={A} apunta={apunta} edita={puede('almacen.dotacion.editar')} alAccion={(que, f) => setVentana({ que, f })} />}

      {plegable('piezas', `${s.nombre} (${A.length})`, () => (
        <div className="lista">{porGrupos(c, s, A).map(([g, L]) => (
          <div key={g ?? '-'} className="lista">{g && <h3 className="titulo-ir">{g} ({L.length})</h3>}{L.map((a) => filaPieza(a))}</div>))}</div>))}
      {plegable('maquina', `Por inyectora${sinAsignar.length ? ` (${sinAsignar.length} sin ${s.uno} asignada)` : ''}`, () => {
        const lleva = maq ? A.filter((a) => maquinasDe(c, a).includes(maq)) : [];
        const ult = maq ? cambios(c, s).filter((m) => maquinaDe(m) === maq).slice(0, 5) : [];
        return (<>
          <label className="campo"><span>Inyectora</span><select value={maq} onChange={(e) => setMaq(e.target.value)}><option value="">Elige una inyectora…</option>
            {maquinas.map((m) => <option key={m.id} value={m.id}>{m.codigo}</option>)}</select></label>
          {maq && <>
            {lleva.length ? <div className="lista">{lleva.map((a) => filaPieza(a, maquinasDe(c, a).length > 1 ? `también en ${maquinasDe(c, a).filter((x) => x !== maq).map((x) => codMaq(c, x)).join(', ')}` : ''))}</div>
              : <p className="nota">La {codMaq(c, maq)} no tiene ninguna {s.uno} asignada. Al registrar un cambio en ella se le asigna sola.</p>}
            <p className="nota">{ult.length ? `Últimos cambios: ${ult.map((m) => `${fCorta(m.fecha)} ${art(m.articulo_id) ? nombrePieza(art(m.articulo_id)!) : ''}${m.motivo ? ` (${cap(m.motivo)})` : ''}`).join(' · ')}` : 'Sin cambios apuntados en esta máquina.'}</p>
            {apunta && <button type="button" className="boton sec peq" onClick={() => setVentana({ que: 'cambio', maq })}>Registrar cambio en la {codMaq(c, maq)}</button>}
          </>}
        </>);
      })}
      {plegable('ultimos', `Últimos cambios (60 días: ${ultimos.length})`, () => (
        ultimos.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Últimos cambios"><thead><tr><th>Fecha</th><th>Inyectora</th><th>Pieza</th><th className="num">Cant.</th><th>Motivo</th></tr></thead>
          <tbody>{ultimos.map((m) => <tr key={m.id}><td>{fCorta(m.fecha)}</td><td>{maquinaDe(m) ? codMaq(c, maquinaDe(m)!) : '—'}</td><td>{art(m.articulo_id)?.codigo || art(m.articulo_id)?.nombre || '?'}</td>
            <td className="num">{fmt(m.cantidad)}</td><td>{m.motivo ? cap(m.motivo) : m.nota ?? '—'}</td></tr>)}</tbody></table></div>
          : <p className="nota">Sin cambios en los últimos 60 días.</p>))}

      {A.some((a) => llevaPlano(c, a)) && plegable('planos', 'Modificaciones de planos', () => <ModificacionesPlanos c={c} A={A.filter((a) => llevaPlano(c, a))} alAbrir={setFicha} />)}

      {ficha && <FichaArticulo c={c} a={ficha} alCerrar={() => setFicha(null)} alApuntar={() => setFicha(null)} alRecargar={recargar} />}
      {ventana?.que === 'cambio' && <FormCambioRecambio c={c} conf={conf} s={s} maq={ventana.maq} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'entrada' && <FormMovimiento c={c} inicial={{ tipo: 'entrada', articulo_id: A[0]?.id } as Inicial} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'enviar' && D && <EnviarRecuperar c={c} D={D} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'vuelta' && D && ventana.f && <VueltaTaller c={c} s={s} D={D} f={ventana.f} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'tolvas' && D && <EnviarTolvas c={c} conf={conf} D={D} A={A} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'sinarreglo' && D && <TolvaSinArreglo c={c} conf={conf} D={D} A={A} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'corregir' && D && <CorregirQuitadas c={c} conf={conf} D={D} A={A} alCerrar={() => setVentana(null)} alGuardar={listo} />}
    </>
  );
}

// ---------- Registrar cambio ----------
function FormCambioRecambio({ c, conf, s, maq: maq0, alCerrar, alGuardar }: { c: Catalogo; conf: ConfRecambios; s: Seccion; maq?: string; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const A = piezas(c, s);
  const tornillos = (() => { const t = conf.secciones.find((x) => x.codigo !== s.codigo && x.codigo === 'tornillo'); return t ? piezas(c, t) : []; })();
  const [fecha, setFecha] = useState(hoy());
  const [maq, setMaq] = useState(maq0 ?? '');
  const suyas = maq ? A.filter((a) => maquinasDe(c, a).includes(maq)) : [];
  const [art, setArt] = useState(() => (suyas.length === 1 ? suyas[0].id : ''));
  const [cant, setCant] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [otro, setOtro] = useState('');
  const [rota, setRota] = useState<'' | 'guardar' | 'chatarra'>('');
  const [tor, setTor] = useState(false);
  const [torArt, setTorArt] = useState('');
  const [torCant, setTorCant] = useState('1');
  const [almacen, setAlmacen] = useState('');
  const [persona, setPersona] = useState('');
  const [nota, setNota] = useState('');
  const [avisado, setAvisado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [averia, setAveria] = useState<{ id: string; que: string } | null>(null);
  const a = A.find((x) => x.id === art);
  const pm = a ? porMaquina(c, s, a) : s.por_maquina;
  useEffect(() => { if (art) setAlmacen(almacenDe(c, art, maq || null)); }, [art, maq, c]);
  const elegirMaq = (id: string) => { setMaq(id); const L = A.filter((x) => maquinasDe(c, x).includes(id)); setArt(L.length === 1 ? L[0].id : ''); };
  const roto = !!s.recuperar && conf.motivos_rotura.includes(motivo);
  const otras = A.filter((x) => !suyas.includes(x));
  async function guardar() {
    setError(null);
    const n = Number(cant);
    if (!maq) return setError('Elige la inyectora.');
    if (!a) return setError(`Elige la ${s.uno}.`);
    if (!(Number.isInteger(n) && n >= 1)) return setError('Pon cuántas.');
    if (!almacen) return setError('Elige de qué almacén sale.');
    if (motivo === 'OTRO' && !otro.trim()) return setError('Escribe cuál es el motivo.');
    if (roto && !rota) return setError(`Elige qué se hace con la ${s.uno} rota: guardarla para recuperar o chatarra.`);
    if (roto && tor && (!torArt || !(Number(torCant) >= 1))) return setError('Elige el tornillo tope roto y cuántos.');
    if (!motivo && !avisado) { setAvisado(true); return setError('Falta el motivo. Si no se sabe, pulsa «Guardar» otra vez y quedará sin motivo.'); }
    setOcupado(true);
    const mot = motivo === 'OTRO' ? otro.trim().toUpperCase() : motivo;
    const { data: idMov, error: e } = await alm().rpc('apuntar_cambio_recambio', { p: {
      empresa: empresa!.id, fecha, maquina: maq, articulo: a.id, almacen, cantidad: n, motivo: mot || null, persona: persona || null, seccion: s.codigo,
      nota: [`Cambio de ${s.uno}`, mot ? cap(mot) : null, nota.trim() || null].filter(Boolean).join(' · '),
      tornillo: roto && tor ? { articulo: torArt, almacen: almacenDe(c, torArt, maq), cantidad: Number(torCant) } : null,
      guardar: roto && rota === 'guardar' } });
    setOcupado(false);
    if (e) return setError(textoError(e.message));
    aviso(`Cambio apuntado en la ${codMaq(c, maq)}${stockDe(c, a.id, almacen) - n < 0 ? ' · ¡no había stock en ese almacén, revisa!' : ''}`);
    if (idMov && preguntaPor(c, mot)) { setAveria({ id: String(idMov), que: `${a.nombre}${mot ? ` (${mot.toLowerCase()})` : ''}` }); return; }
    alGuardar();
  }
  const botones = (lista: [string, string][], valor: string, poner: (v: string) => void, etiqueta: string) => (
    <div className="botones-eleccion" role="group" aria-label={etiqueta}>
      {lista.map(([k, t]) => <button key={k} type="button" className={'boton peq' + (valor === k ? '' : ' sec')} aria-pressed={valor === k} onClick={() => poner(valor === k ? '' : k)}>{t}</button>)}
    </div>);
  return (
    averia ? <PreguntaAveria c={c} maquina={maq} enlace={{ movimiento_id: averia.id }} que={averia.que} alCerrar={alGuardar} /> :
    <Ventana titulo={`Cambio de ${s.uno}`} alCerrar={alCerrar} pie={<button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar</button>}>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Inyectora</span><select value={maq} onChange={(e) => elegirMaq(e.target.value)}><option value="">Elige…</option>
          {c.maquinas.filter((m) => !m.baja).sort((x, y) => x.codigo.localeCompare(y.codigo, 'es', { numeric: true })).map((m) => <option key={m.id} value={m.id}>{m.codigo}</option>)}</select></label>
      </div>
      <label className="campo"><span>{cap(s.uno)}</span><select value={art} onChange={(e) => setArt(e.target.value)}><option value="">Elige…</option>
        {suyas.length > 0 && <optgroup label={`Las de la ${codMaq(c, maq)}`}>{suyas.map((x) => <option key={x.id} value={x.id}>{nombrePieza(x)} · hay {fmt(stockDe(c, x.id))}</option>)}</optgroup>}
        {otras.length > 0 && <optgroup label={suyas.length ? 'Otras' : s.nombre}>{otras.map((x) => <option key={x.id} value={x.id}>{nombrePieza(x)} · hay {fmt(stockDe(c, x.id))}</option>)}</optgroup>}</select></label>
      {maq && !suyas.length && A.length > 0 && <p className="nota">La {codMaq(c, maq)} no tiene ninguna asignada: la que elijas se le asigna sola para la próxima vez.</p>}
      <div className="campo"><span>Cuántas se cambian{a ? ` (la máquina lleva ${pm})` : ''}</span>
        {botones(Array.from({ length: Math.min(pm, 12) }, (_, i) => [String(i + 1), i + 1 === pm && pm > 1 ? `${i + 1} (todas)` : String(i + 1)]), cant, (v) => setCant(v || '1'), 'Cuántas')}</div>
      <div className="campo"><span>Motivo</span>{botones(conf.motivos.map((m) => [m, cap(m)]), motivo, (v) => { setMotivo(v); setAvisado(false); }, 'Motivo')}</div>
      {motivo === 'OTRO' && <label className="campo"><span>¿Cuál es el motivo?</span><input value={otro} maxLength={80} onChange={(e) => setOtro(e.target.value)} /></label>}
      {roto && <div className="campo"><span>¿Qué se hace con la {s.uno} rota?</span>{botones([['guardar', 'Guardar para recuperar'], ['chatarra', 'Chatarra']], rota, (v) => setRota(v as typeof rota), 'Pieza rota')}</div>}
      {roto && tornillos.length > 0 && <>
        <label className="check"><input type="checkbox" checked={tor} onChange={(e) => { setTor(e.target.checked); if (!torArt) setTorArt((tornillos.find((t) => maquinasDe(c, t).includes(maq)) ?? tornillos[0]).id); }} />También se ha roto el tornillo tope</label>
        {tor && <div className="fila-campos">
          <label className="campo"><span>Tornillo tope</span><select value={torArt} onChange={(e) => setTorArt(e.target.value)}>{tornillos.map((t) => <option key={t.id} value={t.id}>{nombrePieza(t)} · hay {fmt(stockDe(c, t.id))}</option>)}</select></label>
          <label className="campo"><span>Cuántos</span><input inputMode="numeric" value={torCant} onChange={(e) => setTorCant(e.target.value)} /></label></div>}
      </>}
      <div className="fila-campos">
        <label className="campo"><span>Sale de</span><select value={almacen} onChange={(e) => setAlmacen(e.target.value)}><option value="">Elige…</option>
          {c.almacenes.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.nombre}{a ? ` (hay ${fmt(stockDe(c, a.id, x.id))})` : ''}</option>)}</select></label>
        <label className="campo"><span>Responsable</span><select value={persona} onChange={(e) => setPersona(e.target.value)}><option value="">No se sabe</option>
          {c.personas.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
      </div>
      <label className="campo"><span>Observaciones</span><input value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

// ---------- Barras rotas para recuperar ----------
function BarrasRecuperar({ c, D, bajo, apunta, alEnviar, alVuelta, alCambiar }: { c: Catalogo; D: DatosFuera; bajo: boolean; apunta: boolean; alEnviar: () => void; alVuelta: (f: Fuera) => void; alCambiar: () => void }) {
  const { empresa } = useSesion();
  const R = D.fuera.filter((f) => f.clase === 'recuperar');
  if (!R.length) return null;
  const G = R.filter((f) => pendiente(D, f).guardadas > 0), T = R.filter((f) => pendiente(D, f).taller > 0);
  const nG = G.reduce((s, f) => s + pendiente(D, f).guardadas, 0), nT = T.reduce((s, f) => s + pendiente(D, f).taller, 0);
  const K = cuentasRecuperar(c, D, hoy().slice(0, 4));
  const art = (id: string) => c.articulos.find((x) => x.id === id);
  async function chatarra(f: Fuera) {
    if (!confirm('¿Mandar a chatarra las que quedan guardadas?')) return;
    const { error } = await alm().from('fuera_vueltas').insert({ empresa_id: empresa!.id, fuera_id: f.id, fecha: hoy(), tipo: 'chatarra', cantidad: pendiente(D, f).guardadas });
    if (error) return aviso(textoError(error.message));
    aviso('A chatarra'); alCambiar();
  }
  if (!nG && !nT && !K.n) return null;
  return (
    <section className="tarjeta-seccion" aria-label="Barras rotas para recuperar">
      <h2 className="titulo-ir">Barras rotas para recuperar</h2>
      <dl className="cifras-ficha">
        <div><dt>Guardadas</dt><dd>{nG}</dd></div>
        <div><dt>En el taller</dt><dd>{nT}</dd></div>
        <div><dt>Recuperadas este año</dt><dd>{K.n}</dd></div>
        <div><dt>Gasto en recuperar</dt><dd>{eur(K.eur)}</dd></div>
        {K.ahorro > 0 && <div><dt>Ahorro frente a nuevas</dt><dd>{eur(K.ahorro)}</dd></div>}
      </dl>
      {bajo && nG > 0 && <p className="cuadre cuadre-ojo">Faltan barras y hay {nG} guardadas: puede ser el momento de mandarlas a recuperar.</p>}
      <div className="lista">
        {G.map((f) => (
          <div key={f.id} className="fila"><span className="fila-txt"><b>{art(f.articulo_id) ? nombrePieza(art(f.articulo_id)!) : '?'} × {pendiente(D, f).guardadas}</b>
            <small>rota el {fCorta(f.fecha)}{f.maquina_id ? ` en la ${codMaq(c, f.maquina_id)}` : ''}</small></span>
            {apunta && <button type="button" className="boton sec peq" onClick={() => chatarra(f)}>Chatarra</button>}</div>))}
        {T.map((f) => (
          <div key={f.id} className="fila"><span className="fila-txt"><b>{art(f.articulo_id) ? nombrePieza(art(f.articulo_id)!) : '?'} × {pendiente(D, f).taller}</b>
            <small>en {nombreDe(c.proveedores, f.proveedor_id) || 'el taller'} desde el {fCorta(f.enviado)}</small></span>
            {apunta && <button type="button" className="boton sec peq" onClick={() => alVuelta(f)}>Han vuelto</button>}</div>))}
      </div>
      {apunta && nG > 0 && <button type="button" className="boton peq" onClick={alEnviar}>Mandar a recuperar</button>}
    </section>
  );
}

function EnviarRecuperar({ c, D, alCerrar, alGuardar }: { c: Catalogo; D: DatosFuera; alCerrar: () => void; alGuardar: () => void }) {
  const G = D.fuera.filter((f) => f.clase === 'recuperar' && pendiente(D, f).guardadas > 0);
  const [sel, setSel] = useState<Set<string>>(new Set(G.map((f) => f.id)));
  const [fecha, setFecha] = useState(hoy());
  const [prov, setProv] = useState(() => G.find((f) => f.proveedor_id)?.proveedor_id ?? '');
  const [alb, setAlb] = useState('');
  const art = (id: string) => c.articulos.find((x) => x.id === id);
  async function guardar() {
    if (!sel.size) return aviso('Marca alguna');
    for (const id of sel) {
      const { error } = await alm().from('fuera').update({ enviado: fecha, proveedor_id: prov || null, albaran: alb.trim() || null }).eq('id', id);
      if (error) return aviso(textoError(error.message));
    }
    aviso('Mandadas a recuperar'); alGuardar();
  }
  return (
    <Ventana titulo="Mandar barras a recuperar" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Mandar ({sel.size})</button>}>
      <p className="nota">Marca las que se mandan.</p>
      {G.map((f) => (
        <label key={f.id} className="check"><input type="checkbox" checked={sel.has(f.id)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(f.id); else n.delete(f.id); return n; })} />
          {art(f.articulo_id) ? nombrePieza(art(f.articulo_id)!) : '?'} × {pendiente(D, f).guardadas} <small className="suave">rota el {fCorta(f.fecha)}{f.maquina_id ? ` en la ${codMaq(c, f.maquina_id)}` : ''}</small></label>))}
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Taller</span><select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">—</option>
          {c.proveedores.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Nº albarán (opcional)</span><input value={alb} maxLength={80} onChange={(e) => setAlb(e.target.value)} /></label>
      </div>
    </Ventana>
  );
}

/** Han vuelto del taller: barras (convertidas en otra) o tolvas (reparadas). Lo que no tiene arreglo, a chatarra. */
function VueltaTaller({ c, s, D, f, alCerrar, alGuardar }: { c: Catalogo; s: Seccion; D: DatosFuera; f: Fuera; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const falta = pendiente(D, f).taller;
  const a0 = c.articulos.find((x) => x.id === f.articulo_id);
  const recuperar = f.clase === 'recuperar';
  const [fecha, setFecha] = useState(hoy());
  const [art, setArt] = useState(recuperar ? '' : f.articulo_id);
  const [n, setN] = useState(String(falta));
  const [chat, setChat] = useState('0');
  const [importe, setImporte] = useState('');
  const [alb, setAlb] = useState('');
  const [almacen, setAlmacen] = useState(() => c.fichas.get(f.articulo_id)?.almacen_principal_id ?? c.almacenes.find((x) => !x.baja)?.id ?? '');
  async function guardar() {
    const v = parseInt(n, 10) || 0, ch = parseInt(chat, 10) || 0;
    if (v < 0 || ch < 0 || v + ch < 1 || v + ch > falta) return aviso(`Entre las que vuelven y las de chatarra tienen que sumar como mucho ${falta}.`);
    if (v && !art) return aviso('Elige en qué se han convertido.');
    const e = importe.trim() === '' ? null : Number(importe.replace(',', '.'));
    if (e != null && !(e >= 0)) return aviso('Importe no válido.');
    const { error } = await alm().rpc('apuntar_vuelta_fuera', { p: { empresa: empresa!.id, fuera: f.id, fecha, cantidad: v, chatarra: ch, articulo: art || null, almacen, importe: e, albaran: alb.trim() || null } });
    if (error) return aviso(textoError(error.message));
    aviso([v ? `${v} vuelven al almacén` : null, ch ? `${ch} a chatarra` : null].filter(Boolean).join(' · ')); alGuardar();
  }
  return (
    <Ventana titulo="Han vuelto del taller" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <p className="nota">{a0 ? nombrePieza(a0) : 'Pieza'}: {falta} en el taller desde el {fCorta(f.enviado)}.{recuperar ? ' Vuelven convertidas en otro modelo; las que no se pueden recuperar van a chatarra.' : ''}</p>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        {recuperar && <label className="campo"><span>Convertidas en</span><select value={art} onChange={(e) => setArt(e.target.value)}><option value="">Elige el modelo…</option>
          {piezas(c, s).map((x) => <option key={x.id} value={x.id}>{nombrePieza(x)}</option>)}</select></label>}
        <label className="campo"><span>Cuántas vuelven</span><input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} /></label>
        <label className="campo"><span>A chatarra (sin arreglo)</span><input inputMode="numeric" value={chat} onChange={(e) => setChat(e.target.value)} /></label>
        <label className="campo"><span>Importe del albarán (€)</span><input inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} /></label>
        <label className="campo"><span>Nº albarán</span><input value={alb} maxLength={80} onChange={(e) => setAlb(e.target.value)} /></label>
        <label className="campo"><span>Entran en el almacén</span><select value={almacen} onChange={(e) => setAlmacen(e.target.value)}>
          {c.almacenes.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
      </div>
    </Ventana>
  );
}

// ---------- Tolvas del horno ----------
function Tolvas({ c, conf, D, A, apunta, edita, alAccion }: { c: Catalogo; conf: ConfRecambios; D: DatosFuera; A: Articulo[]; apunta: boolean; edita: boolean;
  alAccion: (que: 'tolvas' | 'vuelta' | 'sinarreglo' | 'corregir', f?: Fuera) => void }) {
  const T = A.filter((a) => esTolva(c, conf, a));
  if (!T.length) return null;
  const taller = D.fuera.filter((f) => f.clase === 'reparar' && f.enviado && pendiente(D, f).taller > 0);
  const q = T.map((a) => ({ a, n: Math.max(0, quitadas(c, conf, D, a.id)) }));
  return (
    <section className="tarjeta-seccion" aria-label="Tolvas del horno">
      <h2 className="titulo-ir">Tolvas del horno</h2>
      <dl className="cifras-ficha">
        {q.map((x) => <div key={x.a.id}><dt>{x.a.nombre}: quitadas</dt><dd>{x.n}</dd></div>)}
        <div><dt>En el taller</dt><dd>{taller.reduce((s, f) => s + pendiente(D, f).taller, 0)}</dd></div>
      </dl>
      {taller.length > 0 && <div className="lista">{taller.map((f) => (
        <div key={f.id} className="fila"><span className="fila-txt"><b>{c.articulos.find((x) => x.id === f.articulo_id)?.nombre ?? '?'} × {pendiente(D, f).taller}</b>
          <small>enviadas el {fCorta(f.enviado)}{f.proveedor_id ? ` a ${nombreDe(c.proveedores, f.proveedor_id)}` : ''}</small></span>
          {apunta && <button type="button" className="boton sec peq" onClick={() => alAccion('vuelta', f)}>Han vuelto</button>}</div>))}</div>}
      {apunta && <div className="acciones-cal">
        <button type="button" className="boton peq" onClick={() => alAccion('tolvas')}>Enviar a reparar</button>
        {q.some((x) => x.n > 0) && <button type="button" className="boton sec peq" onClick={() => alAccion('sinarreglo')}>Sin arreglo (chatarra)</button>}
        {edita && <button type="button" className="boton sec peq" onClick={() => alAccion('corregir')}>Corregir quitadas</button>}
      </div>}
      <p className="nota">Cada cambio de tolva en una máquina deja una quitada esperando a ir al taller; al enviarlas salen de aquí y al volver entran en el almacén.</p>
    </section>
  );
}

function EnviarTolvas({ c, conf, D, A, alCerrar, alGuardar }: { c: Catalogo; conf: ConfRecambios; D: DatosFuera; A: Articulo[]; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const T = A.filter((a) => esTolva(c, conf, a));
  const [fecha, setFecha] = useState(hoy());
  const [n, setN] = useState<Record<string, string>>(() => Object.fromEntries(T.map((a) => { const q = Math.max(0, quitadas(c, conf, D, a.id)); return [a.id, q ? String(q) : '']; })));
  const [prov, setProv] = useState(() => c.fichas.get(T[0]?.id ?? '')?.proveedor_id ?? '');
  const [alb, setAlb] = useState('');
  const [nota, setNota] = useState('');
  async function guardar() {
    const L = T.map((a) => ({ a, k: parseInt(n[a.id] ?? '', 10) })).filter((x) => x.k > 0);
    if (!L.length) return aviso('Pon cuántas tolvas se envían.');
    for (const x of L) {
      const { error } = await alm().from('fuera').insert({ empresa_id: empresa!.id, clase: 'reparar', fecha, articulo_id: x.a.id, cantidad: x.k, enviado: fecha, proveedor_id: prov || null, albaran: alb.trim() || null, nota: nota.trim() || null });
      if (error) return aviso(textoError(error.message));
    }
    aviso(`Apuntado: ${L.map((x) => `${x.k} ${x.a.nombre.toLowerCase()}`).join(' y ')} en el taller`); alGuardar();
  }
  return (
    <Ventana titulo="Enviar tolvas a reparar" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Enviar</button>}>
      <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      {T.map((a) => { const q = Math.max(0, quitadas(c, conf, D, a.id)); return (
        <label key={a.id} className="campo"><span>{a.nombre} · cuántas{q ? ` (hay ${q} quitadas)` : ''}</span><input inputMode="numeric" value={n[a.id] ?? ''} placeholder="0" onChange={(e) => setN((o) => ({ ...o, [a.id]: e.target.value }))} /></label>); })}
      <div className="fila-campos">
        <label className="campo"><span>Taller</span><select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">—</option>
          {c.proveedores.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Nº albarán (opcional)</span><input value={alb} maxLength={80} onChange={(e) => setAlb(e.target.value)} /></label>
      </div>
      <label className="campo"><span>Nota</span><input value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} /></label>
    </Ventana>
  );
}

function TolvaSinArreglo({ c, conf, D, A, alCerrar, alGuardar }: { c: Catalogo; conf: ConfRecambios; D: DatosFuera; A: Articulo[]; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const T = A.filter((a) => esTolva(c, conf, a) && quitadas(c, conf, D, a.id) > 0);
  const [fecha, setFecha] = useState(hoy());
  const [art, setArt] = useState(T[0]?.id ?? '');
  const [n, setN] = useState('1');
  const [nota, setNota] = useState('');
  async function guardar() {
    const k = parseInt(n, 10), mx = Math.max(0, quitadas(c, conf, D, art));
    if (!(k > 0 && k <= mx)) return aviso(`Pon cuántas (como mucho ${mx}).`);
    const { data, error } = await alm().from('fuera').insert({ empresa_id: empresa!.id, clase: 'reparar', fecha, articulo_id: art, cantidad: k, nota: nota.trim() || 'Sin arreglo' }).select('id').single();
    if (error) return aviso(textoError(error.message));
    const r = await alm().from('fuera_vueltas').insert({ empresa_id: empresa!.id, fuera_id: (data as { id: string }).id, fecha, tipo: 'chatarra', cantidad: k });
    if (r.error) return aviso(textoError(r.error.message));
    aviso('Apuntada como chatarra'); alGuardar();
  }
  return (
    <Ventana titulo="Tolva sin arreglo (chatarra)" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <p className="nota">Una tolva quitada que no se va a mandar a reparar porque no tiene arreglo. Sale de «quitadas».</p>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Tolva</span><select value={art} onChange={(e) => setArt(e.target.value)}>{T.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
        <label className="campo"><span>Cuántas</span><input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} /></label>
      </div>
      <label className="campo"><span>Motivo (opcional)</span><input value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} /></label>
    </Ventana>
  );
}

function CorregirQuitadas({ c, conf, D, A, alCerrar, alGuardar }: { c: Catalogo; conf: ConfRecambios; D: DatosFuera; A: Articulo[]; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const T = A.filter((a) => esTolva(c, conf, a));
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(T.map((a) => [a.id, String(Math.max(0, quitadas(c, conf, D, a.id)))])));
  async function guardar() {
    const base = { ...conf.tolvas.base };
    for (const a of T) {
      const k = parseInt(v[a.id] ?? '', 10);
      if (!(k >= 0)) return aviso(`Pon un número en ${a.nombre}.`);
      base[a.id] = (Number(base[a.id]) || 0) + (k - quitadas(c, conf, D, a.id));
    }
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'recambios', p_valor: { ...(c.ajustesCrudos.get('recambios') as object ?? {}), tolvas: { ...conf.tolvas, base } } });
    if (error) return aviso(textoError(error.message));
    aviso('Tolvas quitadas corregidas'); alGuardar();
  }
  return (
    <Ventana titulo="Tolvas quitadas para reparar" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <p className="nota">Cuenta las tolvas quitadas que están esperando a ir al taller y pon cuántas hay de cada una. A partir de aquí la app suma cada cambio en una máquina y resta las que se envían.</p>
      {T.map((a) => <label key={a.id} className="campo"><span>{a.nombre}</span><input inputMode="numeric" value={v[a.id] ?? ''} onChange={(e) => setV((o) => ({ ...o, [a.id]: e.target.value }))} /></label>)}
    </Ventana>
  );
}
