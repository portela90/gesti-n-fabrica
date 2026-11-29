// Almacén → Ejes (trozo 2b, decidido por Cristian el 28/11; como la app vieja puesta al día, con la pantalla limpia):
// cuarentena (sale sola de los cambios de pistón), preparar, enviar al taller, recibir (OK / NO-OK), revisar lo que llega, pedir al
// taller que traiga (WhatsApp), modelos y su mínimo, en qué máquina está cada eje y la ficha de cada uno con su historia.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, codMaq, fCorta, fLarga, fmt, hoy, plano, textoError, type Catalogo } from './datos';
import {
  abiertaDe, abiertas, avisosEjes, cargarEjes, cuarentenaDeGrupo, ESTADOS, estadoGrupos, grupo, laborables, limPedido, modelosDeMaquina, nombreGrupo, plazoTaller,
  repsDe, tasaRecup, textoPedirTaller, ejeEnMaquina, type Cuarentena, type DatosEjes, type Eje, type EstadoEje, type Modelo,
} from './ejes';
import { AlbaranTaller, AnalisisEjes, CostesEjes, RecuentoEjes, RevisarEjes } from './EjesRecuento';
import { usePistones } from './Pistones';
import { CajaPlano, objModelo, revTxt } from './Planos';

export function useEjes(c: Catalogo | null) {
  const { empresa } = useSesion();
  const [D, setD] = useState<DatosEjes | null>(null);
  const cargar = useCallback(async () => {
    if (!c) return;
    try { setD(await cargarEjes(empresa!.id, c.ajustesCrudos)); } catch (e) { aviso(textoError((e as Error).message)); }
  }, [empresa, c]);
  useEffect(() => { cargar(); }, [cargar]);
  return { D, cargar };
}

const mod = (D: DatosEjes, e: Eje) => D.modelos.find((m) => m.id === e.modelo_id);
const ESTADO_CHAPA: Record<EstadoEje, string> = { planta: 'chapa firmado', preparado: 'chapa pendiente', reparacion: 'chapa sin', devuelto: 'chapa mal', revisar: 'chapa pendiente', baja: 'chapa sin' };
async function hacer(pasos: (() => PromiseLike<{ error: { message: string } | null }>)[]) {
  for (const p of pasos) { const { error } = await p(); if (error) { aviso(textoError(error.message)); return false; } }
  return true;
}

export function Ejes({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { puede } = useSesion();
  const { D, cargar } = useEjes(c);
  const { P } = usePistones(c);
  const [q, setQ] = useState('');
  const [ficha, setFicha] = useState<Eje | null>(null);
  const [ventana, setVentana] = useState<'enviar' | 'recibir' | 'pedir' | 'cuarentena' | 'nuevo' | 'recuento' | 'revisar' | 'albaran' | null>(null);
  const [mas, setMas] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const apunta = puede('almacen.movimiento.apuntar');
  if (!D) return <p className="cargando" aria-busy="true">Cargando…</p>;
  if (!D.modelos.length) return <div className="vacio"><p><b>Todavía no hay modelos de eje.</b></p><p>Llegan con la copia de la app vieja.</p></div>;
  const A = avisosEjes(D), G = estadoGrupos(D);
  const tot = D.ejes.filter((e) => e.estado !== 'baja').length, planta = D.ejes.filter((e) => e.estado === 'planta').length;
  const encontrados = q.trim() ? D.ejes.filter((e) => plano(e.codigo).includes(plano(q))).slice(0, 12) : [];
  const listo = () => { cargar(); };
  const plegable = (k: string, titulo: string, hijo: () => React.ReactNode) => (
    <details className="plegable" open={abierto === k} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; if (o !== (abierto === k)) setAbierto(o ? k : null); }}>
      <summary>{titulo}</summary>{abierto === k && <div className="dentro-plegable">{hijo()}</div>}</details>);
  const enTaller = D.ejes.filter((e) => e.estado === 'reparacion' || e.estado === 'devuelto');
  const lim = limPedido(D), pt = plazoTaller(D);
  return (
    <>
      <p className="resumen-reponer"><b>{planta} de {tot} ejes en planta ({tot ? Math.round((planta / tot) * 100) : 0} %)</b></p>
      {apunta && <div className="acciones-cal">
        {A.preparados > 0 && <button type="button" className="boton" onClick={() => setVentana('enviar')}>Enviar preparados ({A.preparados})</button>}
        {enTaller.length > 0 && <button type="button" className="boton sec" onClick={() => setVentana('recibir')}>Recibir del taller</button>}
        {enTaller.length > 0 && <button type="button" className="boton sec" onClick={() => setVentana('albaran')}>📷 Albarán</button>}
        <button type="button" className="boton sec peq" aria-expanded={mas} onClick={() => setMas((x) => !x)}>⋯ Más</button>
      </div>}
      {mas && <div className="panel-mas acciones-cal" role="group" aria-label="Más opciones de ejes">
        <button type="button" className="boton sec peq" onClick={() => setVentana('pedir')}>Pedir al taller que traiga</button>
        <button type="button" className="boton sec peq" onClick={() => setVentana('cuarentena')}>Poner eje en cuarentena</button>
        <button type="button" className="boton sec peq" onClick={() => setVentana('nuevo')}>Nuevo eje</button>
        <button type="button" className="boton sec peq" onClick={() => setVentana('recuento')}>Recuento de ejes</button>
        <button type="button" className="boton sec peq" onClick={() => setVentana('revisar')}>Revisar ejes por código</button>
      </div>}
      {A.sinNumero > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-bad" onClick={() => setAbierto('cuarentena')}><span>{A.sinNumero} eje{A.sinNumero > 1 ? 's' : ''} en cuarentena sin número</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {A.revisar > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-warn" onClick={() => setAbierto('revisar')}><span>{A.revisar} llegado{A.revisar > 1 ? 's' : ''} del taller por revisar</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {A.pedir > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-bad" onClick={() => setAbierto('modelos')}><span>Pedir {A.pedir} eje{A.pedir > 1 ? 's' : ''} al taller</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {A.retrasados > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-warn" onClick={() => setAbierto('taller')}><span>{A.retrasados} pedido{A.retrasados > 1 ? 's' : ''} al taller con retraso</span><span className="fila-flecha" aria-hidden="true">›</span></button>}

      <div className="buscar-mas"><input aria-label="Buscar eje" value={q} placeholder="Buscar eje (p. ej. 2.3.C-3)" onChange={(e) => setQ(e.target.value)} /></div>
      {encontrados.length > 0 && <div className="lista">{encontrados.map((e) => (
        <button key={e.id} type="button" className="fila" onClick={() => setFicha(e)}>
          <span className="fila-txt"><b>{e.codigo}</b><small>{mod(D, e)?.referencia ?? ''}{e.maquina_id ? ` · puesto en la ${codMaq(c, e.maquina_id)}` : ''}</small></span>
          <span className={ESTADO_CHAPA[e.estado]}>{ESTADOS[e.estado]}</span></button>))}</div>}

      {plegable('cuarentena', `Ejes en cuarentena (${abiertas(D).length})`, () => <ListaCuarentena c={c} D={D} alCambiar={listo} />)}
      {plegable('revisar', `Llegados del taller, por revisar (${A.revisar})`, () => (
        <div className="lista">{D.ejes.filter((e) => e.estado === 'revisar').map((e) => <FilaEje key={e.id} c={c} D={D} e={e} alAbrir={setFicha} />)}
          {!A.revisar && <p className="nota">Nada por revisar.</p>}</div>))}
      {plegable('taller', `En el taller (${enTaller.length})`, () => (
        <>
          <p className="nota">Suelen tardar {pt.med ?? '—'} días laborables desde que se piden (con retraso a partir de {lim}).</p>
          <div className="lista">{enTaller.sort((a, b) => (abiertaDe(D, a.id)?.enviado ?? '').localeCompare(abiertaDe(D, b.id)?.enviado ?? '')).map((e) => {
            const r = abiertaDe(D, e.id), d = r?.enviado ? laborables(r.enviado, hoy()) : null, dp = r?.traer ? laborables(r.traer, hoy()) : null;
            return <FilaEje key={e.id} c={c} D={D} e={e} alAbrir={setFicha} extra={`${r?.enviado ? `enviado el ${fCorta(r.enviado)} (${d} d)` : 'sin fecha de envío'}${r?.traer ? ` · pedido hace ${dp} d${dp! > lim ? ' · CON RETRASO' : ''}` : r?.a_pedir ? ' · en la lista para pedir' : ''}`} />;
          })}</div></>))}
      {plegable('modelos', `Modelos (${G.length})`, () => <Modelos c={c} D={D} alCambiar={listo} />)}
      {plegable('grabar', `Sin el código grabado (${D.ejes.filter((e) => !e.marcado && e.estado !== 'baja').length})`, () => (
        <div className="lista">{D.ejes.filter((e) => !e.marcado && e.estado !== 'baja').map((e) => (
          <div key={e.id} className="fila"><span className="fila-txt"><b>{e.codigo}</b><small>{ESTADOS[e.estado]}</small></span>
            {apunta && <button type="button" className="boton sec peq" onClick={async () => { if (await hacer([() => alm().from('ejes').update({ marcado: true }).eq('id', e.id)])) { aviso('Marcado como grabado'); listo(); } }}>Ya grabado</button>}</div>))}</div>))}
      {plegable('costes', 'Costes de reparación y ahorro', () => <CostesEjes c={c} D={D} P={P} />)}
      {plegable('analisis', 'Análisis de reparaciones', () => <AnalisisEjes D={D} alAbrir={setFicha} />)}
      <p className="nota">De los ejes con pistón agarrotado, se recupera en planta un {Math.round(tasaRecup(D) * 100)} % (se ajusta con lo que vas marcando).</p>

      {ficha && <FichaEje c={c} D={D} e={D.ejes.find((x) => x.id === ficha.id) ?? ficha} alCerrar={() => setFicha(null)} alCambiar={listo} />}
      {ventana === 'enviar' && <EnviarPreparados c={c} D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
      {ventana === 'recibir' && <RecibirTaller D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
      {ventana === 'pedir' && <PedirTaller c={c} D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
      {ventana === 'cuarentena' && <PonerCuarentena c={c} D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
      {ventana === 'albaran' && <AlbaranTaller D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
      {ventana === 'recuento' && <RecuentoEjes c={c} D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
      {ventana === 'revisar' && <RevisarEjes c={c} D={D} alCerrar={() => setVentana(null)} alCambiar={listo} alEmpezar={recargar} />}
      {ventana === 'nuevo' && <NuevoEje D={D} alCerrar={() => setVentana(null)} alGuardar={() => { setVentana(null); listo(); }} />}
    </>
  );
}

function FilaEje({ c, D, e, alAbrir, extra }: { c: Catalogo; D: DatosEjes; e: Eje; alAbrir: (e: Eje) => void; extra?: string }) {
  return (
    <button type="button" className="fila" onClick={() => alAbrir(e)}>
      <span className="fila-txt"><b>{e.codigo}</b><small>{mod(D, e)?.referencia ?? ''}{e.maquina_id ? ` · en la ${codMaq(c, e.maquina_id)}` : ''}{extra ? ` · ${extra}` : ''}</small></span>
      <span className={ESTADO_CHAPA[e.estado]}>{ESTADOS[e.estado]}</span>
    </button>
  );
}

// =====================================================================================
// Cuarentena
// =====================================================================================
const motivoTxt = (D: DatosEjes, q: Cuarentena) => (q.motivo === D.conf.agarrotado ? 'Pistón agarrotado' : !q.motivo || q.motivo === 'ROTURA' ? 'Rotura de pistón' : q.motivo === 'OTRO' ? q.nota ?? 'Otro' : q.motivo);

function ListaCuarentena({ c, D, alCambiar }: { c: Catalogo; D: DatosEjes; alCambiar: () => void }) {
  const { puede } = useSesion();
  const [preparar, setPreparar] = useState<Cuarentena | null>(null);
  const [resolver, setResolver] = useState<{ q: Cuarentena; como: 'recuperado' | 'sin_reparar' } | null>(null);
  const L = abiertas(D).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const apunta = puede('almacen.movimiento.apuntar');
  return (
    <>
      {!L.length && <p className="nota">No hay ejes en cuarentena.</p>}
      <div className="lista">{L.map((q) => (
        <div key={q.id} className={'fila ' + (q.motivo === D.conf.agarrotado ? 'aviso-warn' : 'aviso-bad')}>
          <span className="fila-txt"><b>{q.maquina_id ? codMaq(c, q.maquina_id) : '¿?'} · {q.modelos.map((id) => D.modelos.find((m) => m.id === id)?.codigo).filter(Boolean).join(' / ') || 'modelo sin saber'}</b>
            <small>{motivoTxt(D, q)}{q.nota && q.motivo !== 'OTRO' ? ` · ${q.nota}` : ''} · desde el {fCorta(q.fecha)}{q.manual ? ' · sin número todavía' : ' · ya se ha puesto otro eje de planta'}</small>
            {apunta && <span className="botones-fila">
              <button type="button" className="boton peq" onClick={() => setPreparar(q)}>Poner número y preparar</button>
              <button type="button" className="boton sec peq" onClick={() => setResolver({ q, como: 'recuperado' })}>Recuperado en planta</button>
              <button type="button" className="boton sec peq" onClick={() => setResolver({ q, como: 'sin_reparar' })}>No hay que repararlo</button></span>}</span>
        </div>))}</div>
      <p className="nota">Salen solos al apuntar un cambio de pistón por rotura, por pistón agarrotado o con el pistón puesto en el eje; o los pones tú. Mientras estén aquí cuentan como un eje menos en planta.</p>
      {preparar && <PrepararCuarentena c={c} D={D} q={preparar} alCerrar={() => setPreparar(null)} alGuardar={() => { setPreparar(null); alCambiar(); }} />}
      {resolver && <ResolverCuarentena c={c} D={D} q={resolver.q} como={resolver.como} alCerrar={() => setResolver(null)} alGuardar={() => { setResolver(null); alCambiar(); }} />}
    </>
  );
}

function PrepararCuarentena({ c, D, q, alCerrar, alGuardar }: { c: Catalogo; D: DatosEjes; q: Cuarentena; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const ids = new Set(q.modelos.flatMap((id) => { const m = D.modelos.find((x) => x.id === id); return m ? grupo(D, m).map((x) => x.id) : []; }));
  const lista = D.ejes.filter((e) => e.estado === 'planta' && (!ids.size || ids.has(e.modelo_id))).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const puesto = q.maquina_id ? ejeEnMaquina(D, q.maquina_id) : null;
  const [eje, setEje] = useState(puesto?.id ?? '');
  const [desp, setDesp] = useState(q.motivo === D.conf.agarrotado ? '' : !q.motivo || q.motivo === 'ROTURA' ? 'ROTURA DE PISTÓN' : q.motivo === 'OTRO' ? (q.nota ?? '').toUpperCase() : q.motivo + (q.nota ? ` (${q.nota.toUpperCase()})` : ''));
  async function guardar() {
    if (!eje) return aviso('Elige el eje que se ha quitado.');
    if (!desp.trim()) return aviso('Pon el desperfecto.');
    const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id : null;
    const { data, error } = await alm().from('eje_reparaciones').insert({ empresa_id: empresa!.id, eje_id: eje, maquina_id: q.maquina_id, alta: q.fecha, desperfecto: desp.trim().toUpperCase(),
      cuarentena_id: q.id, creado_por: yo }).select('id').single();
    if (error) return aviso(textoError(error.message));
    const ok = await hacer([() => alm().from('ejes').update({ estado: 'preparado', maquina_id: null, maquina_desde: null }).eq('id', eje),
      () => alm().from('eje_cuarentena').update({ resuelta: 'preparado', resuelta_en: hoy(), reparacion_id: (data as { id: string }).id }).eq('id', q.id)]);
    if (ok) { aviso('Preparado para enviar'); alGuardar(); }
  }
  return (
    <Ventana titulo={`Eje de la ${q.maquina_id ? codMaq(c, q.maquina_id) : '¿?'}`} alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Preparar para enviar</button>}>
      <p className="nota" style={{ marginTop: 0 }}>{motivoTxt(D, q)} el {fLarga(q.fecha)}{q.diametro ? ` (${q.diametro})` : ''}.{puesto ? ` La app tenía apuntado que en esa máquina estaba el ${puesto.codigo}: cámbialo si no es ese.` : ''}</p>
      <label className="campo"><span>Eje que se ha quitado</span><select value={eje} onChange={(e) => setEje(e.target.value)}><option value="">Elige</option>
        {lista.map((e) => <option key={e.id} value={e.id}>{e.codigo}{e.maquina_id ? ` (en la ${codMaq(c, e.maquina_id)})` : ''}</option>)}</select></label>
      <label className="campo"><span>Desperfecto</span><input value={desp} maxLength={300} placeholder="NO SE PUEDE SACAR EL PISTÓN, FUGA DE AGUA, POROS…" onChange={(e) => setDesp(e.target.value)} /></label>
    </Ventana>
  );
}

/** «Recuperado en planta» o «No hay que repararlo»; si era un agarrotado, pregunta si se ha sacado el pistón (pistón salvado). */
function ResolverCuarentena({ c, D, q, como, alCerrar, alGuardar }: { c: Catalogo; D: DatosEjes; q: Cuarentena; como: 'recuperado' | 'sin_reparar'; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const ag = q.motivo === D.conf.agarrotado;
  const [sacado, setSacado] = useState<boolean | null>(ag ? null : false);
  const [diam, setDiam] = useState(q.diametro ?? '');
  const diametros = ((c.ajustesCrudos.get('pistones') as { diametros?: string[] } | undefined)?.diametros) ?? [];
  async function guardar() {
    if (ag && sacado === null) return aviso('Di si habéis podido sacar el pistón.');
    if (sacado && !diam) return aviso('Elige el Ø del pistón.');
    if (!(await hacer([() => alm().from('eje_cuarentena').update({ resuelta: como, resuelta_en: hoy() }).eq('id', q.id)]))) return;
    if (sacado && q.maquina_id) {
      const nave = c.maquinas.find((m) => m.id === q.maquina_id)?.centro_id ?? null;
      const { error } = await alm().rpc('apuntar_usados', { p_empresa: empresa!.id, p_fecha: hoy(), p_tipo: 'saca', p_datos: { centro: nave, d: diam, n: 1, maquina: q.maquina_id, cuarentena: q.id } });
      if (error) aviso(textoError(error.message));
    }
    aviso(como === 'recuperado' ? 'Recuperado en planta' : 'Quitado de la cuarentena'); alGuardar();
  }
  return (
    <Ventana titulo={como === 'recuperado' ? '¿Recuperado en planta?' : '¿No hay que repararlo?'} alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>{como === 'recuperado' ? 'Recuperado' : 'Quitar de la cuarentena'}</button>}>
      <p className="nota" style={{ marginTop: 0 }}>{como === 'recuperado' ? 'El eje se ha arreglado aquí: vuelve a contar como disponible y suma en «recuperados en planta» (ahorro).' : 'El eje no se manda a reparar y vuelve a contar como disponible. No cuenta como recuperado.'}</p>
      {ag && <div className="campo"><span>¿Habéis podido sacar el pistón agarrotado?</span>
        <div className="botones-eleccion" role="group" aria-label="Pistón sacado">
          <button type="button" className={'boton peq' + (sacado === true ? '' : ' sec')} aria-pressed={sacado === true} onClick={() => setSacado(true)}>Sí, lo hemos sacado</button>
          <button type="button" className={'boton peq' + (sacado === false ? '' : ' sec')} aria-pressed={sacado === false} onClick={() => setSacado(false)}>No, sigue puesto</button>
        </div></div>}
      {sacado && <label className="campo"><span>Ø del pistón (va a la zona de usados de su nave)</span><select value={diam} onChange={(e) => setDiam(e.target.value)}><option value="">Elige</option>
        {diametros.map((d) => <option key={d}>{d}</option>)}</select></label>}
    </Ventana>
  );
}

function PonerCuarentena({ c, D, alCerrar, alGuardar }: { c: Catalogo; D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const [maq, setMaq] = useState('');
  const [motivo, setMotivo] = useState(D.conf.motivos_manual[0] ?? 'OTRO');
  const [fecha, setFecha] = useState(hoy());
  const [nota, setNota] = useState('');
  const mods = maq ? modelosDeMaquina(D, maq) : [];
  async function guardar() {
    if (!maq) return aviso('Elige la inyectora.');
    if (motivo === 'OTRO' && !nota.trim()) return aviso('Escribe el motivo en la nota.');
    if (await hacer([() => alm().from('eje_cuarentena').insert({ empresa_id: empresa!.id, fecha, maquina_id: maq, modelos: mods.map((m) => m.id), motivo, nota: nota.trim() || null, manual: true,
      creado_por: estado.fase === 'dentro' ? estado.sesion.usuario?.id : null })])) { aviso('Eje en cuarentena'); alGuardar(); }
  }
  return (
    <Ventana titulo="Poner eje en cuarentena" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Poner en cuarentena</button>}>
      <p className="nota" style={{ marginTop: 0 }}>Sin saber todavía qué eje es. Cuando lo sepas, pones su número y lo preparas para enviar.</p>
      <label className="campo"><span>Inyectora</span><select value={maq} onChange={(e) => setMaq(e.target.value)}><option value="">Elige</option>
        {c.maquinas.filter((m) => !m.baja).map((m) => <option key={m.id} value={m.id}>{m.codigo}</option>)}</select></label>
      {maq && <p className="nota">{mods.length ? `Eje de esa máquina: ${mods.map((m) => `${m.referencia ?? ''} (${m.codigo})`).join(' o ')}. Contará un eje menos en planta.` : 'Esta máquina no tiene modelo de eje: se apunta igual, pero no descuenta de ningún modelo.'}</p>}
      <div className="campo"><span>Motivo</span><div className="botones-eleccion" role="group" aria-label="Motivo">
        {[...D.conf.motivos_manual, 'OTRO'].map((m) => <button key={m} type="button" className={'boton peq' + (motivo === m ? '' : ' sec')} aria-pressed={motivo === m} onClick={() => setMotivo(m)}>{m === 'OTRO' ? 'Otro' : m}</button>)}
      </div></div>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Nota{motivo === 'OTRO' ? '' : ' (opcional)'}</span><input value={nota} maxLength={500} placeholder="qué le pasa" onChange={(e) => setNota(e.target.value)} /></label>
      </div>
    </Ventana>
  );
}

// =====================================================================================
// Enviar, recibir, pedir al taller, nuevo eje
// =====================================================================================
function EnviarPreparados({ c, D, alCerrar, alGuardar }: { c: Catalogo; D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const P = D.ejes.filter((e) => e.estado === 'preparado');
  const [sel, setSel] = useState<Set<string>>(new Set(P.map((e) => e.id)));
  const [fecha, setFecha] = useState(hoy());
  async function guardar() {
    if (!sel.size) return aviso('Marca los que envías.');
    const pasos: (() => PromiseLike<{ error: { message: string } | null }>)[] = [];
    for (const id of sel) {
      const r = abiertaDe(D, id);
      if (r) pasos.push(() => alm().from('eje_reparaciones').update({ enviado: fecha }).eq('id', r.id));
      pasos.push(() => alm().from('ejes').update({ estado: 'reparacion', maquina_id: null }).eq('id', id));
    }
    if (await hacer(pasos)) { aviso(`Enviados (${sel.size})`); alGuardar(); }
  }
  return (
    <Ventana titulo="Enviar preparados al taller" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Enviar ({sel.size})</button>}>
      <label className="campo"><span>Fecha de envío</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      {P.map((e) => { const r = abiertaDe(D, e.id); return (
        <label key={e.id} className="check"><input type="checkbox" checked={sel.has(e.id)} onChange={(x) => setSel((s) => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} />
          {e.codigo} · {r?.desperfecto ?? 'sin desperfecto'}{r?.maquina_id ? ` · de la ${codMaq(c, r.maquina_id)}` : ''}</label>); })}
    </Ventana>
  );
}

function RecibirTaller({ D, alCerrar, alGuardar }: { D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const T = D.ejes.filter((e) => e.estado === 'reparacion' || e.estado === 'devuelto' || e.estado === 'revisar');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [fecha, setFecha] = useState(hoy());
  const [albaran, setAlbaran] = useState('');
  const [importe, setImporte] = useState('');
  const [nook, setNook] = useState<Record<string, string>>({});
  async function guardar() {
    if (!sel.size) return aviso('Marca los que han vuelto.');
    for (const id of sel) if (nook[id] !== undefined && !nook[id].trim()) return aviso('Escribe por qué no está bien (NO-OK).');
    const imp = Number(importe.replace(',', '.')) || null;
    const pasos: (() => PromiseLike<{ error: { message: string } | null }>)[] = [];
    for (const id of sel) {
      const r = abiertaDe(D, id), mal = nook[id] !== undefined;
      if (r) pasos.push(() => alm().from('eje_reparaciones').update(mal ? { nook: true, devuelto: fecha, obs: nook[id].trim(), llegado: r.llegado ?? fecha, albaran: albaran.trim() || r.albaran }
        : { resultado: 'ok', recibido: fecha, llegado: r.llegado ?? fecha, albaran: albaran.trim() || r.albaran, importe: imp ?? r.importe, a_pedir: false }).eq('id', r.id));
      pasos.push(() => alm().from('ejes').update({ estado: mal ? 'devuelto' : 'planta' }).eq('id', id));
    }
    if (await hacer(pasos)) { aviso(`Recibidos (${sel.size})`); alGuardar(); }
  }
  return (
    <Ventana titulo="Recibir del taller" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Recibir ({sel.size})</button>}>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Albarán</span><input value={albaran} maxLength={80} onChange={(e) => setAlbaran(e.target.value)} /></label>
        <label className="campo"><span>Importe por eje (€)</span><input inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} /></label>
      </div>
      {T.map((e) => (
        <div key={e.id} className="fila-recibir">
          <label className="check"><input type="checkbox" checked={sel.has(e.id)} onChange={(x) => setSel((s) => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} />
            {e.codigo} <small className="suave">{ESTADOS[e.estado]}</small></label>
          {sel.has(e.id) && <label className="check peq"><input type="checkbox" checked={nook[e.id] !== undefined}
            onChange={(x) => setNook((o) => { const n = { ...o }; if (x.target.checked) n[e.id] = ''; else delete n[e.id]; return n; })} />NO-OK (no viene bien: se devuelve)</label>}
          {nook[e.id] !== undefined && <input aria-label={`Por qué NO-OK ${e.codigo}`} value={nook[e.id]} placeholder="Por qué no está bien" onChange={(x) => setNook((o) => ({ ...o, [e.id]: x.target.value }))} />}
        </div>))}
    </Ventana>
  );
}

function PedirTaller({ c, D, alCerrar, alGuardar }: { c: Catalogo; D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const G = estadoGrupos(D);
  const urgentes = new Set(G.filter((g) => g.pedir > 0).flatMap((g) => g.sinPedir.map((e) => e.id)));
  const L = D.ejes.filter((e) => (e.estado === 'reparacion' || e.estado === 'devuelto') && !abiertaDe(D, e.id)?.traer)
    .sort((a, b) => Number(urgentes.has(b.id)) - Number(urgentes.has(a.id)) || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const [sel, setSel] = useState<Set<string>>(new Set(L.filter((e) => urgentes.has(e.id) || abiertaDe(D, e.id)?.a_pedir).map((e) => e.id)));
  const taller = c.proveedores.find((p) => p.id === ((c.ajustesCrudos.get('pistones') as { taller?: string } | undefined)?.taller ?? ''));
  const tel = String(taller?.contacto?.whatsapp ?? taller?.contacto?.telefono ?? '').replace(/\D/g, '');
  const texto = textoPedirTaller(D, L.filter((e) => sel.has(e.id)));
  async function marcar() {
    if (!sel.size) return aviso('Marca los ejes que pides.');
    const pasos = [...sel].map((id) => { const r = abiertaDe(D, id)!; return () => alm().from('eje_reparaciones').update({ traer: hoy(), a_pedir: false }).eq('id', r.id); });
    if (await hacer(pasos)) { aviso('Apuntado que se han pedido hoy'); alGuardar(); }
  }
  return (
    <Ventana titulo="Pedir al taller que traiga" alCerrar={alCerrar} pie={<>
      <a className="boton sec" href={`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">WhatsApp{taller ? ` a ${taller.nombre}` : ''}</a>
      <button type="button" className="boton" onClick={marcar}>Ya lo he enviado ({sel.size})</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>Salen primero los de los modelos que están en el mínimo.</p>
      {L.map((e) => <label key={e.id} className="check"><input type="checkbox" checked={sel.has(e.id)} onChange={(x) => setSel((s) => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} />
        {e.codigo} · {mod(D, e)?.referencia ?? ''}{urgentes.has(e.id) ? ' · hace falta' : ''}{abiertaDe(D, e.id)?.a_pedir ? ' · en la lista' : ''}</label>)}
      {!L.length && <p>No hay ejes en el taller sin pedir.</p>}
      <pre className="texto-pedido">{texto}</pre>
    </Ventana>
  );
}

function NuevoEje({ D, alCerrar, alGuardar }: { D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [modelo, setModelo] = useState('');
  const [marcado, setMarcado] = useState(true);
  const m = D.modelos.find((x) => x.id === modelo);
  const numero = useMemo(() => Math.max(0, ...D.ejes.filter((e) => e.modelo_id === modelo).map((e) => e.numero)) + 1, [D, modelo]);
  const [num, setNum] = useState('');
  async function guardar() {
    if (!m) return aviso('Elige el modelo.');
    const n = Number(num || numero);
    if (!(n >= 0)) return aviso('El número tiene que ser un número.');
    if (await hacer([() => alm().from('ejes').insert({ empresa_id: empresa!.id, modelo_id: m.id, numero: n, codigo: `${m.codigo}-${n}`, marcado, alta: hoy() })])) { aviso(`Eje ${m.codigo}-${n} dado de alta`); alGuardar(); }
  }
  return (
    <Ventana titulo="Nuevo eje" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Dar de alta</button>}>
      <label className="campo"><span>Modelo</span><select value={modelo} onChange={(e) => { setModelo(e.target.value); setNum(''); }}><option value="">Elige</option>
        {D.modelos.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.codigo} · {x.referencia ?? ''}</option>)}</select></label>
      {m && <label className="campo"><span>Número</span><input inputMode="numeric" value={num} placeholder={String(numero)} onChange={(e) => setNum(e.target.value)} /></label>}
      <label className="check"><input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />Tiene el código grabado</label>
    </Ventana>
  );
}

// =====================================================================================
// Modelos
// =====================================================================================
function Modelos({ c, D, alCambiar }: { c: Catalogo; D: DatosEjes; alCambiar: () => void }) {
  const { puede } = useSesion();
  const [editar, setEditar] = useState<Modelo | null>(null);
  const [plano, setPlano] = useState<string | null>(null);
  const G = estadoGrupos(D).sort((a, b) => (a.planta - a.minimo) - (b.planta - b.minimo));
  return (
    <>
      <div className="lista">{G.map((g) => {
        const est = g.minimo > 0 && g.planta < g.minimo ? ['Bajo mínimo', 'chapa mal'] : g.minimo > 0 && g.planta === g.minimo ? ['En el mínimo', 'chapa pendiente'] : ['Bien', 'chapa firmado'];
        const total = D.ejes.filter((e) => e.estado !== 'baja' && grupo(D, g.m).some((x) => x.id === e.modelo_id)).length;
        return (
          <div key={g.m.id} className="fila">
            <span className="fila-txt"><b>{nombreGrupo(D, g.m)}</b>
              <small>{g.planta} en planta de {total} · mínimo {g.minimo} · {g.maquinas} máquina{g.maquinas === 1 ? '' : 's'} · {g.taller} en el taller{g.pedidos ? ` (${g.pedidos} pedidos)` : ''}{g.llegados ? ` · ${g.llegados} por revisar` : ''}{cuarentenaDeGrupo(D, g.m).length ? ` · ${cuarentenaDeGrupo(D, g.m).length} en cuarentena` : ''}{g.pedir ? ` · PEDIR ${g.pedir}` : ''}</small>
              <span className="plano-botones">{grupo(D, g.m).map((m) => {
                const R = Array.isArray(m.revisiones) ? m.revisiones as { n: number }[] : [], n = R.reduce((t, r) => Math.max(t, Number(r?.n) || 0), 0);
                return <button key={m.id} type="button" className="boton sec peq" onClick={() => setPlano(m.id)}>Plano {m.codigo}{n ? ` · ${revTxt(n)}` : ''}</button>;
              })}
              {puede('almacen.dotacion.editar') && grupo(D, g.m).map((m) => <button key={m.id} type="button" className="boton sec peq" onClick={() => setEditar(m)}>Cambiar {m.codigo}</button>)}</span></span>
            <span className={est[1]}>{est[0]}</span>
          </div>);
      })}</div>
      {plano && (() => { const m = D.modelos.find((x) => x.id === plano); return m ? (
        <Ventana titulo={`Plano del modelo ${m.codigo}`} alCerrar={() => setPlano(null)}><CajaPlano c={c} o={objModelo(c, D, m)} alCambiar={alCambiar} /></Ventana>) : null; })()}
      {editar && <EditarModelo c={c} m={editar} alCerrar={() => setEditar(null)} alGuardar={() => { setEditar(null); alCambiar(); }} />}
    </>
  );
}

function EditarModelo({ c, m, alCerrar, alGuardar }: { c: Catalogo; m: Modelo; alCerrar: () => void; alGuardar: () => void }) {
  const [minimo, setMinimo] = useState(String(m.minimo ?? ''));
  const [precio, setPrecio] = useState(String(m.precio_reparacion ?? ''));
  const [referencia, setReferencia] = useState(m.referencia ?? '');
  const [iny, setIny] = useState<Set<string>>(new Set(m.inyectoras));
  async function guardar() {
    if (await hacer([() => alm().from('eje_modelos').update({ minimo: minimo === '' ? null : Number(minimo), precio_reparacion: precio === '' ? null : Number(precio.replace(',', '.')),
      referencia: referencia.trim() || null, inyectoras: [...iny], actualizado: new Date().toISOString() }).eq('id', m.id)])) { aviso('Modelo guardado'); alGuardar(); }
  }
  return (
    <Ventana titulo={`Modelo ${m.codigo}`} alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <label className="campo"><span>Referencia</span><input value={referencia} onChange={(e) => setReferencia(e.target.value)} /></label>
      <div className="fila-campos">
        <label className="campo"><span>Mínimo en planta</span><input inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value)} /></label>
        <label className="campo"><span>Precio de reparación (€)</span><input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} /></label>
      </div>
      <fieldset className="maquinas-varias"><legend>Inyectoras donde va</legend>
        {c.maquinas.filter((x) => !x.baja).map((x) => <label key={x.id} className="check"><input type="checkbox" checked={iny.has(x.id)}
          onChange={(e) => setIny((s) => { const n = new Set(s); if (e.target.checked) n.add(x.id); else n.delete(x.id); return n; })} />{x.codigo}</label>)}
      </fieldset>
    </Ventana>
  );
}

// =====================================================================================
// Ficha del eje
// =====================================================================================
function FichaEje({ c, D, e, alCerrar, alCambiar }: { c: Catalogo; D: DatosEjes; e: Eje; alCerrar: () => void; alCambiar: () => void }) {
  const { empresa, puede, estado } = useSesion();
  const [accion, setAccion] = useState<'maquina' | 'preparar' | 'mover' | null>(null);
  const [desp, setDesp] = useState('');
  const [maq, setMaq] = useState(e.maquina_id ?? '');
  const [destino, setDestino] = useState<EstadoEje>('planta');
  const apunta = puede('almacen.movimiento.apuntar');
  const m = mod(D, e), R = repsDe(D, e.id), r = abiertaDe(D, e.id);
  const coste = R.filter((x) => x.resultado === 'ok').reduce((s, x) => s + (x.importe ?? m?.precio_reparacion ?? 0), 0);
  const maquinasGrupo = m ? [...new Set(grupo(D, m).flatMap((x) => x.inyectoras))] : [];
  const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id : null;
  const listo = (t: string) => { aviso(t); setAccion(null); alCambiar(); };
  async function ponerEnMaquina() {
    const pasos: (() => PromiseLike<{ error: { message: string } | null }>)[] = [];
    if (maq) { const otro = ejeEnMaquina(D, maq); if (otro && otro.id !== e.id) pasos.push(() => alm().from('ejes').update({ maquina_id: null, maquina_desde: null }).eq('id', otro.id)); }
    pasos.push(() => alm().from('ejes').update({ estado: 'planta', maquina_id: maq || null, maquina_desde: maq ? hoy() : null }).eq('id', e.id));
    if (await hacer(pasos)) listo(maq ? `Puesto en la ${codMaq(c, maq)}` : 'De repuesto');
  }
  async function preparar() {
    if (!desp.trim()) return aviso('Pon el desperfecto.');
    if (await hacer([() => alm().from('eje_reparaciones').insert({ empresa_id: empresa!.id, eje_id: e.id, maquina_id: e.maquina_id, alta: hoy(), desperfecto: desp.trim().toUpperCase(), creado_por: yo }),
      () => alm().from('ejes').update({ estado: 'preparado', maquina_id: null, maquina_desde: null }).eq('id', e.id)])) listo('Preparado para enviar');
  }
  /** Mover a mano (como cambiarEstadoEje de la vieja): mantiene las reparaciones coherentes. */
  async function mover() {
    const pasos: (() => PromiseLike<{ error: { message: string } | null }>)[] = [];
    if (destino === 'planta' && r) pasos.push(() => alm().from('eje_reparaciones').update(r.enviado ? { resultado: 'ok', recibido: hoy() } : { resultado: 'anulada' }).eq('id', r.id));
    if (destino === 'reparacion') {
      if (r && !r.enviado) pasos.push(() => alm().from('eje_reparaciones').update({ enviado: hoy() }).eq('id', r.id));
      if (!r) pasos.push(() => alm().from('eje_reparaciones').insert({ empresa_id: empresa!.id, eje_id: e.id, alta: hoy(), enviado: hoy(), desperfecto: 'SIN DATOS (REVISIÓN)', creado_por: yo }));
    }
    if (destino === 'baja' && r) pasos.push(() => alm().from('eje_reparaciones').update({ resultado: 'anulada' }).eq('id', r.id));
    pasos.push(() => alm().from('ejes').update({ estado: destino, ...(destino !== 'planta' ? { maquina_id: null, maquina_desde: null } : {}) }).eq('id', e.id));
    if (await hacer(pasos)) listo(ESTADOS[destino]);
  }
  async function simple(cambio: Record<string, unknown>, rep: Record<string, unknown> | null, t: string) {
    const pasos: (() => PromiseLike<{ error: { message: string } | null }>)[] = [];
    if (rep && r) pasos.push(() => alm().from('eje_reparaciones').update(rep).eq('id', r.id));
    if (Object.keys(cambio).length) pasos.push(() => alm().from('ejes').update(cambio).eq('id', e.id));
    if (await hacer(pasos)) listo(t);
  }
  return (
    <Ventana titulo={`Eje ${e.codigo}`} alCerrar={alCerrar}>
      <p><span className={ESTADO_CHAPA[e.estado]}>{ESTADOS[e.estado]}</span> <span className="suave">{m?.referencia ?? ''}{e.maquina_id ? ` · puesto en la ${codMaq(c, e.maquina_id)}${e.maquina_desde ? ` desde el ${fCorta(e.maquina_desde)}` : ''}` : e.estado === 'planta' ? ' · de repuesto' : ''}</span></p>
      <dl className="cifras-ficha">
        <div><dt>Veces en el taller</dt><dd>{R.filter((x) => x.enviado).length}</dd></div>
        <div><dt>Ha costado</dt><dd>{fmt(Math.round(coste))} €</dd></div>
        {r?.traer && <div><dt>Pedido hace</dt><dd>{laborables(r.traer, hoy())} d</dd></div>}
      </dl>
      {apunta && <div className="acciones-cal">
        {e.estado === 'planta' && <>
          <button type="button" className="boton sec peq" onClick={() => setAccion('maquina')}>{e.maquina_id ? 'Cambiar de máquina' : 'Puesto en máquina…'}</button>
          <button type="button" className="boton sec peq" onClick={() => setAccion('preparar')}>Preparar para enviar</button></>}
        {e.estado === 'preparado' && <>
          <button type="button" className="boton peq" onClick={() => simple({ estado: 'reparacion' }, { enviado: hoy() }, 'Enviado al taller')}>Enviar a reparar (hoy)</button>
          <button type="button" className="boton sec peq" onClick={() => simple({ estado: 'planta' }, { resultado: 'anulada' }, 'Vuelve a planta')}>Vuelve a planta</button>
          <button type="button" className="boton sec peq" onClick={() => simple({ estado: 'planta' }, { resultado: 'anulada', recuperado: true }, 'Recuperado en planta')}>Recuperado en planta</button></>}
        {(e.estado === 'reparacion' || e.estado === 'devuelto') && <>
          <button type="button" className="boton sec peq" onClick={() => simple({ estado: 'revisar' }, { llegado: hoy() }, 'Llegado: por revisar')}>Ha llegado (por revisar)</button>
          {r && !r.traer && <button type="button" className="boton sec peq" onClick={() => simple({}, { a_pedir: !r.a_pedir }, r.a_pedir ? 'Quitado de la lista' : 'Añadido a la lista para pedir')}>{r.a_pedir ? 'Quitar de la lista para pedir' : 'Añadir a la lista para pedir'}</button>}</>}
        {e.estado === 'revisar' && <>
          <button type="button" className="boton peq" onClick={() => simple({ estado: 'planta' }, { resultado: 'ok', recibido: hoy() }, 'OK: en planta')}>OK</button>
          <button type="button" className="boton sec peq" onClick={() => { const obs = prompt('¿Por qué no está bien (NO-OK)?'); if (obs && obs.trim()) simple({ estado: 'devuelto' }, { nook: true, devuelto: hoy(), obs: obs.trim() }, 'NO-OK: se devuelve al taller'); }}>NO-OK</button></>}
        <button type="button" className="boton sec peq" onClick={() => setAccion('mover')}>Mover…</button>
        {!e.marcado && <button type="button" className="boton sec peq" onClick={() => simple({ marcado: true }, null, 'Marcado como grabado')}>Ya grabado</button>}
      </div>}
      {accion === 'maquina' && <div className="panel-mas">
        <label className="campo"><span>¿Dónde está puesto?</span><select value={maq} onChange={(x) => setMaq(x.target.value)}><option value="">Es repuesto (no está puesto)</option>
          {[...maquinasGrupo.map((id) => c.maquinas.find((x) => x.id === id)).filter(Boolean), ...c.maquinas.filter((x) => !maquinasGrupo.includes(x.id) && !x.baja)].map((x) => <option key={x!.id} value={x!.id}>{x!.codigo}{ejeEnMaquina(D, x!.id) ? ` (ahora ${ejeEnMaquina(D, x!.id)!.codigo})` : ''}</option>)}</select></label>
        <button type="button" className="boton peq" onClick={ponerEnMaquina}>Guardar</button></div>}
      {accion === 'preparar' && <div className="panel-mas">
        <label className="campo"><span>Desperfecto detectado</span><input value={desp} maxLength={300} onChange={(x) => setDesp(x.target.value)} /></label>
        <button type="button" className="boton peq" onClick={preparar}>Preparar para enviar</button></div>}
      {accion === 'mover' && <div className="panel-mas">
        <label className="campo"><span>Mover a</span><select value={destino} onChange={(x) => setDestino(x.target.value as EstadoEje)}>
          {(['planta', 'preparado', 'reparacion', 'baja'] as EstadoEje[]).map((k) => <option key={k} value={k}>{ESTADOS[k]}</option>)}</select></label>
        <button type="button" className="boton peq" onClick={mover}>Mover</button></div>}
      <h3 className="titulo-ir">Reparaciones</h3>
      <ul className="lista-simple">{[...R].reverse().map((x) => (
        <li key={x.id}>{x.enviado ? `enviado ${fCorta(x.enviado)}` : `preparado ${fCorta(x.alta)}`}{x.recibido ? ` · recibido ${fCorta(x.recibido)}` : x.llegado ? ` · llegado ${fCorta(x.llegado)}` : ''} · <b>{x.desperfecto ?? '—'}</b>
          {x.albaran ? ` · alb. ${x.albaran}` : ''}{x.importe ? ` · ${fmt(x.importe)} €` : ''} · {x.resultado === 'ok' ? 'OK' : x.resultado === 'anulada' ? 'anulada' : x.resultado === 'cerrada' ? 'cerrada' : x.nook ? `NO-OK${x.obs ? `: ${x.obs}` : ''}` : 'abierta'}
          {x.maquina_id ? ` · de la ${codMaq(c, x.maquina_id)}` : ''}</li>))}
        {!R.length && <li>Nunca ha ido al taller.</li>}</ul>
      {e.obs && <p className="nota">{e.obs}</p>}
      <p className="nota">{e.contado ? `Contado el ${fLarga(e.contado)}. ` : ''}{e.revisado ? `Revisado el ${fLarga(e.revisado.slice(0, 10))}.` : ''}</p>
    </Ventana>
  );
}
