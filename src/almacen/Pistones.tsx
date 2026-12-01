// Almacén → Pistones (trozo 2a, decidido por Cristian el 28/11; como la app vieja puesta al día, con pantallas limpias):
// registrar un cambio de pistón (con su salida del almacén), stock por diámetro, zona de pistones usados (retirar, taller,
// chatarra, sacados de ejes, pesar), cambios de pistón, marcas de SAP e informe diario.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { waLink } from '../componentes/whatsapp';
import { useOrdenador } from '../componentes/Tabla';
import { PreguntaAveria, preguntaPor } from './Averias';
import { cargarOCopia, llamar, pendientes } from './cola';
import { bajarArchivo, cab, libro, type Celda } from '../componentes/informes';
import { alm, codMaq, fCorta, fLarga, fmt, hoy, nombreDe, NIVEL, relevoAhora, relevoDeGestor, RELEVOS, stockDe, sumarDias, textoError, type Catalogo } from './datos';
import {
  articuloDe, cambiosZona, cargarPistones, conColaPistones, estadoUsados, eurKg, faltasAnio, filasDiametro, naveDe, pendientesSap, rebajeAlEnviar, rebajeAlRecibir, rebajes,
  esPiston, porInyectora, ultimoDiametro, urgeRecuperar, valorPiston, type Cambio, type DatosPistones, type EstadoUsados, type TipoUsado,
} from './pistones';

export function usePistones(c: Catalogo | null) {
  const { empresa } = useSesion();
  const [P, setP] = useState<DatosPistones | null>(null);
  const cargar = useCallback(async () => {
    if (!c) return;
    try { setP(conColaPistones(await cargarOCopia(`pistones:${empresa!.id}`, () => cargarPistones(empresa!.id, c.ajustesCrudos)), await pendientes())); }
    catch (e) { aviso(textoError((e as Error).message)); }
  }, [empresa, c]);
  useEffect(() => { cargar(); }, [cargar]);
  return { P, cargar };
}

const CHAPA = { bad: 'chapa mal', warn: 'chapa pendiente', ok: 'chapa firmado', na: 'chapa sin' } as const;
const dest = (P: DatosPistones, cod: string | null) => P.conf.destinos.find((x) => x.codigo === cod)?.nombre ?? cod ?? '—';
const quien = (c: Catalogo, x: Cambio) => (x.persona_id ? nombreDe(c.personas, x.persona_id) : x.quien_texto ?? (x.extra?.quien_no_se_sabe ? 'No se sabe' : '—'));

export function Pistones({ c, recargar, ir }: { c: Catalogo; recargar: () => void; ir: (r: string) => void }) {
  const { puede } = useSesion();
  const { P, cargar } = usePistones(c);
  const [form, setForm] = useState(false);
  const [mas, setMas] = useState(false);
  const [informe, setInforme] = useState(false);
  const [abierto, setAbierto] = useState<'usados' | 'cambios' | 'sap' | 'iny' | null>(null);
  const apunta = puede('almacen.movimiento.apuntar'), sap = puede('almacen.sap.apuntar');
  const listo = () => { cargar(); recargar(); };
  if (!P) return <p className="cargando" aria-busy="true">Cargando…</p>;
  if (!P.conf.diametros.length) return (
    <div className="vacio"><p><b>Todavía no hay diámetros de pistón.</b></p><p>Ponlos en Almacén → Ajustes (diámetros, motivos y qué se hace con el usado).</p>
      {puede('almacen.dotacion.editar') && <button type="button" className="boton" onClick={() => ir('/m/almacen/ajustes')}>Ir a Ajustes</button>}</div>);
  const E = estadoUsados(c, P);
  const pend = pendientesSap(c, P);
  const urge = E ? urgeRecuperar(c, P, E) : [];
  const toggle = (k: typeof abierto) => setAbierto((x) => (x === k ? null : k));
  return (
    <>
      <div className="acciones-cal">
        {apunta && <button type="button" className="boton" onClick={() => setForm(true)}>Registrar cambio</button>}
        <button type="button" className="boton sec peq" aria-expanded={mas} onClick={() => setMas((x) => !x)}>⋯ Más</button>
      </div>
      {mas && <div className="panel-mas acciones-cal" role="group" aria-label="Más opciones de pistones">
        {sap && <button type="button" className="boton sec peq" onClick={() => setInforme(true)}>Informe diario</button>}
        {puede('almacen.dotacion.editar') && <button type="button" className="boton sec peq" onClick={() => ir('/m/almacen/ajustes')}>Ajustes de pistones</button>}
      </div>}
      {pend.total > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-warn" onClick={() => setAbierto('sap')}>
        <span>{pend.total} {pend.total > 1 ? 'pistones' : 'pistón'} sin pasar a SAP</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {urge.map((u) => <button key={u.d} type="button" className="linea-aviso-ir aviso-suelto aviso-bad" onClick={() => setAbierto('usados')}>
        <span>Urge recuperar: falta {u.d} y hay usados de {u.fuentes.map((f) => `${f.d} (${f.n})`).join(', ')}</span><span className="fila-flecha" aria-hidden="true">›</span></button>)}

      <StockDiametros c={c} P={P} />

      <details className="plegable" open={abierto === 'usados'} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open !== (abierto === 'usados')) toggle('usados'); }}>
        <summary>Pistones usados{E ? ` (${E.tot.Z} en la zona · ${E.tot.R} para recuperar · ${E.tot.M} en el taller)` : ' (sin contar todavía)'}</summary>
        {abierto === 'usados' && <Usados c={c} P={P} E={E} alCambiar={listo} />}
      </details>
      <details className="plegable" open={abierto === 'cambios'} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open !== (abierto === 'cambios')) toggle('cambios'); }}>
        <summary>Cambios de pistón</summary>
        {abierto === 'cambios' && <Cambios c={c} P={P} alCambiar={listo} />}
      </details>
      <details className="plegable" open={abierto === 'iny'} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open !== (abierto === 'iny')) toggle('iny'); }}>
        <summary>Por inyectora{(() => { const a = porInyectora(P, hoy()).F.filter((x) => x.al).length; return a ? ` (${a} con aviso)` : ''; })()}</summary>
        {abierto === 'iny' && <PorInyectora c={c} P={P} />}
      </details>
      <details className="plegable" open={abierto === 'sap'} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open !== (abierto === 'sap')) toggle('sap'); }}>
        <summary>SAP{pend.total ? ` (${pend.total} pendientes)` : ''}</summary>
        {abierto === 'sap' && <Sap c={c} P={P} alCambiar={listo} />}
      </details>
      {form && <FormCambio c={c} P={P} alCerrar={() => setForm(false)} alGuardar={() => { setForm(false); listo(); }} />}
      {informe && <InformeDiario c={c} P={P} alCerrar={() => setInforme(false)} alGuardar={() => { setInforme(false); listo(); }} />}
    </>
  );
}

// =====================================================================================
// Stock por diámetro
// =====================================================================================
function StockDiametros({ c, P }: { c: Catalogo; P: DatosPistones }) {
  const ordenador = useOrdenador();
  const F = filasDiametro(c, P);
  const almacenes = c.almacenes.filter((a) => !a.baja && F.some((f) => f.art && stockDe(c, f.art.id, a.id) !== 0));
  const dura = (x: number | null) => (x === null ? '—' : x > 365 ? '+1 año' : `${Math.floor(x)} d`);
  return (
    <section className="tarjeta-seccion" aria-label="Stock de pistones">
      <h2 className="titulo-ir">Stock de pistones</h2>
      {ordenador ? (
        <div className="tabla-scroll"><table className="tabla-inventario">
          <thead><tr><th>Ø</th><th className="num">Hay</th>{almacenes.map((a) => <th key={a.id} className="num">{a.codigo}</th>)}<th className="num">Mín.</th><th>Estado</th>
            <th className="num">Al mes</th><th className="num">Dura</th><th className="num">Mín. sugerido</th></tr></thead>
          <tbody>{F.map((f) => (
            <tr key={f.d}><td><b>{f.d}</b>{!f.art && <small className="suave"> · sin artículo</small>}</td><td className="num">{fmt(f.total)}</td>
              {almacenes.map((a) => <td key={a.id} className="num">{f.art ? fmt(stockDe(c, f.art.id, a.id)) || '' : ''}</td>)}
              <td className="num">{fmt(f.minimo)}</td><td><span className={CHAPA[f.estado]}>{NIVEL[f.estado]}</span></td>
              <td className="num">{fmt(Math.round(f.consMes * 10) / 10)}</td><td className={'num' + (f.cobertura !== null && f.cobertura < 14 ? ' error' : '')}>{dura(f.cobertura)}</td>
              <td className="num">{f.minSugerido || ''}</td></tr>))}</tbody>
        </table></div>
      ) : (
        <div className="lista">{F.map((f) => (
          <div key={f.d} className={'fila nivel-' + f.estado}>
            <span className="fila-txt"><b>{f.d}</b><small>mín {fmt(f.minimo)} · {fmt(Math.round(f.consMes * 10) / 10)} al mes · dura {dura(f.cobertura)}{!f.art ? ' · sin artículo' : ''}</small></span>
            <span className="fila-cifra">{fmt(f.total)}</span>
          </div>))}</div>
      )}
      <p className="nota">Consumo de los últimos 60 días. «Mín. sugerido» = lo que se gasta en el plazo de entrega × 1,5.</p>
    </section>
  );
}

// =====================================================================================
// Registrar un cambio de pistón
// =====================================================================================
export function FormCambio({ c, P, alCerrar, alGuardar, inicial }: { c: Catalogo; P: DatosPistones; alCerrar: () => void; alGuardar: () => void;
  inicial?: { activo?: string; diametro?: string; cantidad?: number; fecha?: string } }) {
  const { empresa } = useSesion();
  const [fecha, setFecha] = useState(inicial?.fecha ?? hoy());
  const [persona, setPersona] = useState('');
  const [noSeSabe, setNoSeSabe] = useState(false);
  const [gestor, setGestor] = useState('');
  const [relevo, setRelevo] = useState(fecha === hoy() ? relevoAhora() : '');
  const [activo, setActivo] = useState(inicial?.activo ?? '');
  const [cant, setCant] = useState(String(inicial?.cantidad ?? 1));
  const [diam, setDiam] = useState(inicial?.diametro ?? '');
  const [destino, setDestino] = useState(() => { try { return localStorage.getItem('gf-piston-destino') ?? ''; } catch { return ''; } });
  const [motivo, setMotivo] = useState('');
  const [otro, setOtro] = useState('');
  const [descontar, setDescontar] = useState(true);
  const [almacen, setAlmacen] = useState('');
  const [nota, setNota] = useState('');
  const [avisado, setAvisado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [averia, setAveria] = useState<{ id: string; que: string } | null>(null);
  const art = diam ? articuloDe(c, P.conf, diam) : null;
  const maquinas = c.maquinas.filter((m) => !m.baja);
  const operarios = c.personas.filter((p) => !p.baja && !c.gestores.has(p.id));
  const gestores = c.personas.filter((p) => !p.baja && c.gestores.has(p.id)).map((p) => ({ p, r: relevoDeGestor(c, p.id, fecha) }))
    .sort((x, y) => (x.r ? RELEVOS.indexOf(x.r) : 9) - (y.r ? RELEVOS.indexOf(y.r) : 9));
  // almacén: el de producción de la nave de la máquina con stock; si no, cualquiera con stock
  useEffect(() => {
    if (!art) return;
    const nave = activo ? naveDe(c, activo) : null;
    const con = (id: string) => stockDe(c, art.id, id) > 0;
    const a = c.almacenes.find((x) => !x.baja && x.tipo === 'produccion' && x.centro_id === nave && con(x.id)) ?? c.almacenes.find((x) => !x.baja && con(x.id))
      ?? c.almacenes.find((x) => x.id === c.fichas.get(art.id)?.almacen_principal_id);
    setAlmacen(a?.id ?? '');
  }, [art, activo, c]);
  const elegirMaquina = (id: string) => { setActivo(id); if (!diam && id) { const d = ultimoDiametro(P.cambios, id); if (d) setDiam(d); } };

  async function guardar() {
    setError(null);
    const n = Number(cant);
    if (!activo) return setError('Elige la inyectora.');
    if (!diam) return setError('Elige el diámetro.');
    if (!(Number.isInteger(n) && n >= 1)) return setError('La cantidad tiene que ser un número entero (1 o más).');
    if (!destino) return setError('Di qué ha sido del pistón usado.');
    if (motivo === 'OTRO' && !otro.trim()) return setError('Escribe cuál es el motivo.');
    if (!motivo && !avisado) { setAvisado(true); return setError('Falta el motivo. Si no se sabe, pulsa «Guardar» otra vez y quedará sin motivo.'); }
    if (descontar && art && !almacen) return setError('Elige de qué almacén sale.');
    setOcupado(true);
    const idCambio = crypto.randomUUID();
    const { error: e, enCola } = await llamar('apuntar_cambio_piston', { p: {
      id: idCambio, empresa: empresa!.id, fecha, activo, diametro: diam, cantidad: n, motivo: motivo === 'OTRO' ? otro.trim() : motivo, destino, persona: persona || null,
      relevo: relevo || null, gestor: gestor || null, nota: nota.trim() || null, extra: noSeSabe ? { quien_no_se_sabe: true } : {},
      descontar: descontar && art ? { articulo: art.id, almacen } : null } }, `Cambio de pistón (${diam})`);
    setOcupado(false);
    if (e) return setError(textoError(e));
    try { localStorage.setItem('gf-piston-destino', destino); } catch { /* sin almacenamiento */ }
    aviso(enCola ? 'Sin conexión: guardado en el móvil, se manda solo' : 'Cambio de pistón apuntado');
    const mot = motivo === 'OTRO' ? otro.trim() : motivo;
    if (!enCola && preguntaPor(c, mot)) { setAveria({ id: String(idCambio), que: `Pistón ${mot.toLowerCase()}` }); return; }
    alGuardar();
  }
  const botones = (lista: string[], valor: string, poner: (v: string) => void, etiqueta: string) => (
    <div className="botones-eleccion" role="group" aria-label={etiqueta}>
      {lista.map((x) => <button key={x} type="button" className={'boton peq' + (valor === x ? '' : ' sec')} aria-pressed={valor === x}
        onClick={() => { poner(valor === x ? '' : x); setAvisado(false); }}>{x}</button>)}
    </div>);
  return (
    averia ? <PreguntaAveria c={c} maquina={activo} enlace={{ piston_id: averia.id }} que={averia.que} alCerrar={alGuardar} /> :
    <Ventana titulo="Cambio de pistón" alCerrar={alCerrar} pie={<button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar</button>}>
      <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      <div className="campo"><span>Operario</span>
        <div className="fila-boton">
          <select aria-label="Operario" value={persona} disabled={noSeSabe} onChange={(e) => setPersona(e.target.value)}>
            <option value="">—</option>{operarios.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
          <button type="button" className={'boton peq' + (noSeSabe ? '' : ' sec')} aria-pressed={noSeSabe} onClick={() => { setNoSeSabe((x) => !x); setPersona(''); }}>No se sabe</button>
        </div></div>
      <div className="campo"><span>Gestor <small className="suave">(el relevo se pone solo)</small></span>
        <div className="botones-eleccion" role="group" aria-label="Gestor">
          {gestores.map(({ p, r }) => <button key={p.id} type="button" className={'boton peq' + (gestor === p.id ? '' : ' sec')} aria-pressed={gestor === p.id}
            onClick={() => { const v = gestor === p.id ? '' : p.id; setGestor(v); if (v && r) setRelevo(r); }}>{p.nombre}{r ? ` (${r})` : ''}</button>)}
        </div></div>
      <label className="campo"><span>Relevo</span><select value={relevo} onChange={(e) => setRelevo(e.target.value)}><option value="">—</option>{RELEVOS.map((r) => <option key={r}>{r}</option>)}</select></label>
      <div className="fila-campos">
        <label className="campo"><span>Inyectora</span><select value={activo} onChange={(e) => elegirMaquina(e.target.value)}>
          <option value="">Elige</option>{maquinas.map((m) => <option key={m.id} value={m.id}>{m.codigo}</option>)}</select></label>
        <label className="campo"><span>Cantidad</span><input inputMode="numeric" value={cant} onChange={(e) => setCant(e.target.value)} /></label>
      </div>
      <div className="campo"><span>Diámetro</span>{botones(P.conf.diametros, diam, setDiam, 'Diámetro')}</div>
      <div className="campo"><span>Qué ha sido del pistón usado</span>
        <div className="botones-eleccion" role="group" aria-label="Qué ha sido del pistón usado">
          {P.conf.destinos.map((x) => <button key={x.codigo} type="button" className={'boton peq' + (destino === x.codigo ? '' : ' sec')} aria-pressed={destino === x.codigo}
            onClick={() => setDestino(destino === x.codigo ? '' : x.codigo)}>{x.nombre}</button>)}
        </div></div>
      <div className="campo"><span>Motivo del cambio</span>{botones([...P.conf.motivos, 'OTRO'], motivo, setMotivo, 'Motivo del cambio')}</div>
      {motivo === 'OTRO' && <label className="campo"><span>¿Cuál es el motivo?</span><input value={otro} maxLength={120} onChange={(e) => setOtro(e.target.value)} /></label>}
      {art ? <>
        <label className="check"><input type="checkbox" checked={descontar} onChange={(e) => setDescontar(e.target.checked)} />Descontar del stock</label>
        {descontar && <label className="campo"><span>De almacén</span><select value={almacen} onChange={(e) => setAlmacen(e.target.value)}><option value="">Elige</option>
          {c.almacenes.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.nombre} ({fmt(stockDe(c, art.id, x.id))})</option>)}</select></label>}
      </> : diam ? <p className="aviso-linea">No hay artículo de pistón {diam} en el catálogo, así que no se descuenta stock.</p> : null}
      <label className="campo"><span>Observaciones</span><input value={nota} maxLength={1000} onChange={(e) => setNota(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

// =====================================================================================
// Zona de pistones usados
// =====================================================================================
const TXT_USADO: Record<TipoUsado, string> = { cuenta: 'Recuento', clasif: 'Retirada de la zona', envio: 'Enviado al taller', recep: 'Recibido del taller',
  chat: 'A la chatarrería', saca: 'Sacado de un eje', pesa: 'Cajones pesados' };
const lista = (o: unknown) => Object.entries((o ?? {}) as Record<string, number>).filter(([, x]) => Number(x)).map(([d, x]) => `${d} ×${x}`).join(', ') || '—';

function Usados({ c, P, E, alCambiar }: { c: Catalogo; P: DatosPistones; E: EstadoUsados | null; alCambiar: () => void }) {
  const { puede } = useSesion();
  const [accion, setAccion] = useState<TipoUsado | null>(null);
  const [nave, setNave] = useState<string | null>(null);
  const apunta = puede('almacen.movimiento.apuntar'), corrige = puede('almacen.movimiento.corregir');
  const ordenador = useOrdenador();
  const naves = c.centros.filter((x) => !x.baja);
  const taller = nombreDe(c.proveedores, P.conf.taller) || 'el taller';
  const ultimos = [...P.usados].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado.localeCompare(a.creado)).slice(0, 15);
  const anio = hoy().slice(0, 4);
  const chatAnio = P.usados.filter((e) => e.tipo === 'chat' && e.fecha.startsWith(anio));
  const sacados = P.usados.filter((e) => e.tipo === 'saca' && e.fecha.startsWith(anio));
  async function deshacer(id: string) {
    if (!confirm('¿Deshacer este apunte? Si metió pistones en el stock, se quitan.')) return;
    const { error } = await alm().from('usados').delete().eq('id', id);
    if (error) return aviso(textoError(error.message));
    aviso('Deshecho'); alCambiar();
  }
  const describe = (e: (typeof P.usados)[number]) => {
    const d = e.datos as Record<string, unknown>;
    if (e.tipo === 'clasif') return `${d.centro ? nombreDe(c.centros, d.centro as string) : 'Toda la zona'}: recuperar ${lista(d.rec)} · chatarra ${lista(d.des)}`;
    if (e.tipo === 'envio') return `${lista(d.c)}${d.albaran ? ` · alb. ${d.albaran}` : ''}`;
    if (e.tipo === 'recep') return `bien ${lista(d.ok)} · no sirven ${lista(d.mal)}`;
    if (e.tipo === 'chat') return `${lista(d.c)}${d.kg ? ` · ${fmt(Number(d.kg))} kg` : ''}${d.eur ? ` · ${fmt(Number(d.eur))} €` : ''}`;
    if (e.tipo === 'saca') return `${d.d}${d.maquina ? ` de la ${codMaq(c, d.maquina as string)}` : ''} · a la zona de ${nombreDe(c.centros, d.centro as string)}`;
    if (e.tipo === 'pesa') return `${fmt(Number(d.kg))} kg`;
    return 'Recuento';
  };
  return (
    <div className="dentro-plegable">
      {E && !ordenador && <div className="lista">{P.conf.diametros.filter((d) => E.S[d] && (E.S[d].Z || E.S[d].R || E.S[d].M || E.S[d].C)).map((d) => (
        <div key={d} className="fila"><span className="fila-txt"><b>{d}</b>
          <small>{naves.map((x) => `zona ${x.nombre} ${E.ZN[x.id]?.[d] ?? 0}`).join(' · ')} · para recuperar {E.S[d].R} · en {taller} {E.S[d].M} · chatarra {E.S[d].C}</small></span></div>))}
        <div className="fila"><span className="fila-txt"><b>Total</b><small>{naves.map((x) => `zona ${x.nombre} ${E.totN[x.id] ?? 0}`).join(' · ')} · para recuperar {E.tot.R} · en {taller} {E.tot.M} · chatarra {E.tot.C}</small></span></div>
      </div>}
      {!E ? <p className="nota">Todavía no se ha contado la zona. Haz el primer recuento: desde entonces, los cambios con el usado «a la zona» se suman solos en la zona de su nave.</p> : (
        !ordenador ? null : <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Pistones usados por sitio">
          <thead><tr><th>Ø</th>{naves.map((x) => <th key={x.id} className="num">Zona {x.nombre}</th>)}<th className="num">Para recuperar</th><th className="num">En {taller}</th><th className="num">Chatarra</th></tr></thead>
          <tbody>{P.conf.diametros.filter((d) => E.S[d] && (E.S[d].Z || E.S[d].R || E.S[d].M || E.S[d].C)).map((d) => (
            <tr key={d}><td><b>{d}</b></td>{naves.map((x) => <td key={x.id} className="num">{E.ZN[x.id]?.[d] || ''}</td>)}
              <td className="num">{E.S[d].R || ''}</td><td className="num">{E.S[d].M || ''}</td><td className="num">{E.S[d].C || ''}</td></tr>))}</tbody>
          <tfoot><tr><td><b>Total</b></td>{naves.map((x) => <td key={x.id} className="num"><b>{E.totN[x.id] ?? 0}</b></td>)}<td className="num"><b>{E.tot.R}</b></td><td className="num"><b>{E.tot.M}</b></td><td className="num"><b>{E.tot.C}</b></td></tr></tfoot>
        </table></div>)}
      {apunta && <div className="acciones-cal">
        {E && naves.map((x) => <button key={x.id} type="button" className="boton sec peq" onClick={() => { setNave(x.id); setAccion('clasif'); }}>Retirar de la zona de {x.nombre}</button>)}
        {E && E.tot.R > 0 && <button type="button" className="boton sec peq" onClick={() => setAccion('envio')}>Enviar a {taller}</button>}
        {E && E.tot.M > 0 && <button type="button" className="boton sec peq" onClick={() => setAccion('recep')}>Recibir de {taller}</button>}
        {E && E.tot.C > 0 && <button type="button" className="boton sec peq" onClick={() => setAccion('chat')}>Llevar a la chatarrería</button>}
        <button type="button" className="boton sec peq" onClick={() => setAccion('saca')}>Sacado de un eje agarrotado</button>
        <button type="button" className="boton sec peq" onClick={() => setAccion('pesa')}>Pesar los cajones</button>
        <button type="button" className="boton sec peq" onClick={() => setAccion('cuenta')}>{E ? 'Recuento' : 'Primer recuento'}</button>
      </div>}
      {E && <p className="nota">Este año: {faltasAnio(P)} pistones han faltado al retirar la zona · {chatAnio.length} viajes a la chatarrería
        ({fmt(chatAnio.reduce((s, e) => s + Number(e.datos.kg ?? 0), 0))} kg, {fmt(chatAnio.reduce((s, e) => s + Number(e.datos.eur ?? 0), 0))} €) ·
        {' '}{sacados.length} sacados de ejes (≈ {fmt(Math.round(sacados.reduce((s, e) => s + valorPiston(P, e.datos.d as string), 0)))} €; {fmt(Math.round(eurKg(P) * 100) / 100)} €/kg).</p>}
      <h3 className="grupo-lista">Últimos apuntes</h3>
      <ul className="lista-simple">{ultimos.map((e) => (
        <li key={e.id}>{fCorta(e.fecha)} · <b>{TXT_USADO[e.tipo]}</b> · {describe(e)}
          {corrige && !String((e as { origen?: string }).origen ?? '').startsWith('colada') && <> <button type="button" className="enlace" onClick={() => deshacer(e.id)}>Deshacer</button></>}</li>))}
        {!ultimos.length && <li>Nada todavía.</li>}</ul>
      {accion && <FormUsado c={c} P={P} E={E} tipo={accion} nave={nave} alCerrar={() => setAccion(null)} alGuardar={() => { setAccion(null); alCambiar(); }} />}
    </div>
  );
}

/** Formularios de la zona de usados: una fila por diámetro con sus cantidades. */
function FormUsado({ c, P, E, tipo, nave, alCerrar, alGuardar }: { c: Catalogo; P: DatosPistones; E: EstadoUsados | null; tipo: TipoUsado; nave: string | null;
  alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [fecha, setFecha] = useState(hoy());
  const [v, setV] = useState<Record<string, Record<string, string>>>({});
  const [paso, setPaso] = useState(1);
  const [albaran, setAlbaran] = useState('');
  const [kg, setKg] = useState('');
  const [eur, setEur] = useState('');
  const [cajones, setCajones] = useState([{ b: '', t: '' }]);
  const [maquina, setMaquina] = useState('');
  const [diam, setDiam] = useState('');
  const [almacen, setAlmacen] = useState(() => { const a = articuloDe(c, P.conf, P.conf.diametros[0] ?? ''); return (a && c.fichas.get(a.id)?.almacen_principal_id) || c.almacenes.find((x) => !x.baja)?.id || ''; });
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const D = P.conf.diametros, naves = c.centros.filter((x) => !x.baja);
  const taller = nombreDe(c.proveedores, P.conf.taller) || 'el taller';
  const num = (k: string, d: string) => { const x = Number(String(v[k]?.[d] ?? '').replace(',', '.')); return Number.isFinite(x) && x > 0 ? x : 0; };
  const pon = (k: string, d: string, x: string) => setV((o) => ({ ...o, [k]: { ...(o[k] ?? {}), [d]: x } }));
  const obj = (k: string, ds = D) => Object.fromEntries(ds.filter((d) => num(k, d)).map((d) => [d, num(k, d)]));
  const campo = (k: string, d: string, pre?: number) => <input inputMode="numeric" aria-label={`${k} ${d}`} placeholder={pre ? String(pre) : '0'} value={v[k]?.[d] ?? ''}
    onChange={(e) => pon(k, d, e.target.value)} />;
  // lo que debe haber en la zona de la nave (al retirar) y los cambios de los que sale
  const esp = (d: string) => (nave && E ? Math.max(0, E.ZN[nave]?.[d] ?? 0) : 0);
  const filasClasif = D.filter((d) => esp(d) > 0 || d !== D[0]);
  const haySel = (d: string) => (v.hay?.[d] ?? '') !== '';
  const elegidos = (k: string, d: string, opciones: string[]) => v[k]?.[d] || opciones[0] || '';

  async function guardar(datos: Record<string, unknown>, entradas: unknown[] = []) {
    setOcupado(true);
    const { error: e, enCola } = await llamar('apuntar_usados', { p_empresa: empresa!.id, p_fecha: fecha, p_tipo: tipo, p_datos: datos, p_entradas: entradas, p_id: crypto.randomUUID() },
      'Pistones usados');
    setOcupado(false);
    if (e) return setError(textoError(e));
    aviso(enCola ? 'Sin conexión: guardado en el móvil, se manda solo' : 'Guardado'); alGuardar();
  }
  async function ok() {
    setError(null);
    if (tipo === 'cuenta') {
      const zonas = Object.fromEntries(naves.map((x) => [x.id, Object.fromEntries(D.map((d) => [d, num('Z' + x.id, d)]))]));
      return guardar({ zonas, R: Object.fromEntries(D.map((d) => [d, num('R', d)])), M: Object.fromEntries(D.map((d) => [d, num('M', d)])), C: Object.fromEntries(D.map((d) => [d, num('C', d)])) });
    }
    if (tipo === 'clasif') {
      if (paso === 1) {
        const sin = filasClasif.filter((d) => esp(d) > 0 && !haySel(d));
        if (sin.length) return setError(`Pon cuántos hay de ${sin.join(', ')} (0 si no hay).`);
        return setPaso(2);
      }
      const hay = Object.fromEntries(filasClasif.filter(haySel).map((d) => [d, Number(v.hay[d]) || 0]));
      const falta: Record<string, number> = {}; filasClasif.forEach((d) => { const df = (hay[d] ?? 0) - esp(d); if (df) falta[d] = -df; });
      const rec: Record<string, number> = {}, des: Record<string, number> = {};
      Object.entries(hay).forEach(([d, h]) => { const r = rebajes(P.conf, d).length ? Math.min(h, num('rec', d)) : 0; if (r) rec[d] = r; if (h - r) des[d] = h - r; });
      return guardar({ centro: nave, esp: Object.fromEntries(D.filter((d) => esp(d) > 0).map((d) => [d, esp(d)])), enc: hay, falta, rec, des });
    }
    if (tipo === 'envio') {
      const cc = obj('c'); if (!Object.keys(cc).length) return setError('Pon cuántos envías.');
      for (const [d, x] of Object.entries(cc)) if (x > (E?.S[d]?.R ?? 0)) return setError(`De ${d} solo hay ${E?.S[d]?.R ?? 0} para recuperar.`);
      return guardar({ c: cc, a: Object.fromEntries(Object.keys(cc).map((d) => [d, elegidos('a', d, rebajeAlEnviar(c, P, d))])), albaran: albaran.trim() || undefined });
    }
    if (tipo === 'recep') {
      const okk = obj('ok'), mal = obj('mal');
      if (!Object.keys(okk).length && !Object.keys(mal).length) return setError('Pon cuántos vuelven.');
      for (const d of D) if (num('ok', d) + num('mal', d) > (E?.S[d]?.M ?? 0)) return setError(`De ${d} solo hay ${E?.S[d]?.M ?? 0} en ${taller}.`);
      const como = Object.fromEntries(Object.keys(okk).map((d) => [d, elegidos('como', d, rebajeAlRecibir(P, d))]));
      const entradas = [];
      for (const [d, x] of Object.entries(okk)) {
        const a = articuloDe(c, P.conf, como[d]); if (!a) return setError(`No hay artículo de pistón ${como[d]} en el catálogo.`);
        entradas.push({ articulo: a.id, almacen, cantidad: x, albaran: albaran.trim() || null, nota: `Recuperado por ${taller} (era ${d})` });
      }
      if (entradas.length && !almacen) return setError('Elige en qué almacén entran.');
      return guardar({ ok: okk, como, mal, albaran: albaran.trim() || undefined, almacen }, entradas);
    }
    if (tipo === 'chat') {
      const cc = obj('c'); if (!Object.keys(cc).length) return setError('Pon cuántos se llevan.');
      for (const [d, x] of Object.entries(cc)) if (x > (E?.S[d]?.C ?? 0)) return setError(`De ${d} solo hay ${E?.S[d]?.C ?? 0} en el cajón.`);
      return guardar({ c: cc, kg: Number(kg.replace(',', '.')) || undefined, eur: Number(eur.replace(',', '.')) || undefined });
    }
    if (tipo === 'saca') {
      if (!maquina || !diam) return setError('Elige la máquina y el diámetro.');
      return guardar({ centro: naveDe(c, maquina), d: diam, n: 1, maquina });
    }
    if (tipo === 'pesa') {
      const C = cajones.map((x) => ({ b: Number(x.b.replace(',', '.')) || 0, t: Number(x.t.replace(',', '.')) || 0 })).filter((x) => x.b > 0);
      if (!C.length) return setError('Pon el peso de algún cajón.');
      return guardar({ kg: C.reduce((s, x) => s + x.b - x.t, 0), cajones: C.map((x) => x.b - x.t), bruto: C.map((x) => x.b), tara: C.map((x) => x.t) });
    }
  }
  const titulo = tipo === 'clasif' ? `Retirar de la zona de ${nombreDe(c.centros, nave)} · ${paso}/2 ${paso === 1 ? 'contar' : 'separar'}` : tipo === 'envio' ? `Enviar a ${taller}`
    : tipo === 'recep' ? `Recibir de ${taller}` : tipo === 'chat' ? 'Llevar a la chatarrería' : tipo === 'saca' ? 'Pistón sacado de un eje agarrotado'
    : tipo === 'pesa' ? 'Pesar los cajones de chatarra' : E ? 'Recuento de pistones usados' : 'Primer recuento de pistones usados';
  const tablaD = (ds: string[], cols: [string, string, (d: string) => React.ReactNode][]) => (
    <div className="tabla-scroll"><table className="tabla-inventario"><thead><tr><th>Ø</th>{cols.map(([k, t]) => <th key={k} className="num">{t}</th>)}</tr></thead>
      <tbody>{ds.map((d) => <tr key={d}><td><b>{d}</b></td>{cols.map(([k, , f]) => <td key={k} className="num">{f(d)}</td>)}</tr>)}</tbody></table></div>);
  const selRebaje = (k: string, d: string, o: string[]) => (o.length > 1
    ? <select aria-label={`${k} ${d}`} value={elegidos(k, d, o)} onChange={(e) => pon(k, d, e.target.value)}>{o.map((x) => <option key={x}>{x}</option>)}</select>
    : <span>{o[0] ?? 'no se recupera'}</span>);
  return (
    <Ventana titulo={titulo} alCerrar={alCerrar} pie={<>
      {tipo === 'clasif' && paso === 2 && <button type="button" className="boton sec" onClick={() => setPaso(1)}>Atrás</button>}
      <button type="button" className="boton" disabled={ocupado} onClick={ok}>{tipo === 'clasif' && paso === 1 ? 'Siguiente' : 'Guardar'}</button></>}>
      {tipo !== 'pesa' && <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>}
      {tipo === 'cuenta' && <>
        <p className="nota">Cuenta lo que hay en cada sitio. Lo que pongas aquí sustituye a lo que calcula la app.</p>
        {tablaD(D, [...naves.map((x) => ['Z' + x.id, `Zona ${x.nombre}`, (d: string) => campo('Z' + x.id, d, E?.ZN[x.id]?.[d])] as [string, string, (d: string) => React.ReactNode]),
          ['R', 'Recuperar', (d) => campo('R', d, E?.S[d]?.R)], ['M', taller, (d) => campo('M', d, E?.S[d]?.M)], ['C', 'Chatarra', (d) => campo('C', d, E?.S[d]?.C)]])}</>}
      {tipo === 'clasif' && paso === 1 && <>
        <p className="nota">Cuenta lo que hay de verdad en la zona y apúntalo en «Hay» (0 si no hay ninguno). La diferencia sale sola.</p>
        {tablaD(filasClasif, [['esp', 'Debe haber', (d) => esp(d) || '·'], ['hay', 'Hay', (d) => campo('hay', d)],
          ['dif', 'Dif.', (d) => { if (!haySel(d)) return ''; const df = (Number(v.hay[d]) || 0) - esp(d); return df === 0 ? '✓' : <span className={df < 0 ? 'error' : ''}>{df > 0 ? '+' : ''}{df}</span>; }]])}
        {nave && <details><summary>De dónde salen los que debe haber</summary><ul className="lista-simple">{cambiosZona(c, P, nave).map((x, i) =>
          <li key={i}>{fCorta(x.fecha)} · {codMaq(c, x.activo_id)} · {x.diametro}{x.cantidad > 1 ? ` ×${x.cantidad}` : ''}{x.sacado ? ' (sacado del eje)' : ''}</li>)}</ul></details>}</>}
      {tipo === 'clasif' && paso === 2 && <>
        <p className="nota">De los que has encontrado, ¿cuántos van a recuperar ({taller})? El resto va al cajón de chatarra.</p>
        {tablaD(filasClasif.filter((d) => Number(v.hay?.[d]) > 0), [['h', 'Hay', (d) => v.hay[d]],
          ['rec', 'Recuperar', (d) => (rebajes(P.conf, d).length ? campo('rec', d) : 'no se recupera')],
          ['des', 'Chatarra', (d) => (Number(v.hay[d]) || 0) - (rebajes(P.conf, d).length ? Math.min(Number(v.hay[d]) || 0, num('rec', d)) : 0)]])}</>}
      {tipo === 'envio' && E && <>
        <p className="nota">En «Rebajar a» elige el diámetro que pides: sale primero el que te falta.</p>
        {tablaD(D.filter((d) => E.S[d]?.R > 0), [['h', 'Para recuperar', (d) => E.S[d].R], ['c', 'Enviar', (d) => campo('c', d, E.S[d].R)], ['a', 'Rebajar a', (d) => selRebaje('a', d, rebajeAlEnviar(c, P, d))]])}
        <label className="campo"><span>Nº de albarán (opcional)</span><input value={albaran} maxLength={80} onChange={(e) => setAlbaran(e.target.value)} /></label></>}
      {tipo === 'recep' && E && <>
        <p className="nota">Los que vuelven bien entran en el stock con el diámetro al que los han rebajado. Los que no sirven pasan al cajón de chatarra.</p>
        {tablaD(D.filter((d) => E.S[d]?.M > 0), [['h', `En ${taller}`, (d) => E.S[d].M], ['ok', 'Vuelven bien', (d) => campo('ok', d)],
          ['como', 'Vuelven a', (d) => selRebaje('como', d, rebajeAlRecibir(P, d))], ['mal', 'No sirven', (d) => campo('mal', d)]])}
        <label className="campo"><span>Entran en el almacén</span><select value={almacen} onChange={(e) => setAlmacen(e.target.value)}>
          {c.almacenes.filter((x) => !x.baja).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
        <label className="campo"><span>Nº de albarán (opcional)</span><input value={albaran} maxLength={80} onChange={(e) => setAlbaran(e.target.value)} /></label></>}
      {tipo === 'chat' && E && <>
        {tablaD(D.filter((d) => E.S[d]?.C > 0), [['h', 'En el cajón', (d) => E.S[d].C], ['c', 'Se llevan', (d) => campo('c', d, E.S[d].C)]])}
        <div className="fila-campos">
          <label className="campo"><span>Kilos (todos juntos)</span><input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} /></label>
          <label className="campo"><span>Importe que pagan, € (si lo sabes)</span><input inputMode="decimal" value={eur} onChange={(e) => setEur(e.target.value)} /></label>
        </div></>}
      {tipo === 'saca' && <>
        <p className="nota">El pistón va a la zona de usados de la nave de la máquina.</p>
        <label className="campo"><span>Máquina</span><select value={maquina} onChange={(e) => setMaquina(e.target.value)}><option value="">Elige</option>
          {c.maquinas.filter((m) => !m.baja).map((m) => <option key={m.id} value={m.id}>{m.codigo}</option>)}</select></label>
        <label className="campo"><span>Ø del pistón</span><select value={diam} onChange={(e) => setDiam(e.target.value)}><option value="">Elige</option>{D.map((d) => <option key={d}>{d}</option>)}</select></label></>}
      {tipo === 'pesa' && <>
        <p className="nota">Por cada cajón, el peso total y la tara (el cajón vacío): la app resta. No cambia lo que hay en el cajón.</p>
        {cajones.map((x, i) => (
          <div key={i} className="fila-campos">
            <label className="campo"><span>Cajón {i + 1}: peso total (kg)</span><input inputMode="decimal" value={x.b} onChange={(e) => setCajones((l) => l.map((y, k) => (k === i ? { ...y, b: e.target.value } : y)))} /></label>
            <label className="campo"><span>Tara (kg)</span><input inputMode="decimal" value={x.t} onChange={(e) => setCajones((l) => l.map((y, k) => (k === i ? { ...y, t: e.target.value } : y)))} /></label>
          </div>))}
        <button type="button" className="boton sec peq" onClick={() => setCajones((l) => [...l, { b: '', t: '' }])}>+ Otro cajón</button>
        <p className="calculo">= {fmt(cajones.reduce((s, x) => s + (Number(x.b.replace(',', '.')) || 0) - (Number(x.t.replace(',', '.')) || 0), 0))} kg de pistones
          {eurKg(P) ? ` ≈ ${fmt(Math.round(cajones.reduce((s, x) => s + (Number(x.b.replace(',', '.')) || 0) - (Number(x.t.replace(',', '.')) || 0), 0) * eurKg(P)))} €` : ''}</p></>}
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}

// =====================================================================================
// Cambios de pistón
// =====================================================================================
function Cambios({ c, P, alCambiar }: { c: Catalogo; P: DatosPistones; alCambiar: () => void }) {
  const { puede } = useSesion();
  const [periodo, setPeriodo] = useState(90);
  const [filtro, setFiltro] = useState<{ k: 'd' | 'm' | 'mo'; v: string } | null>(null);
  const desde = periodo ? sumarDias(hoy(), -periodo) : '0000';
  const L = P.cambios.filter((x) => x.fecha >= desde);
  const vistos = L.filter((x) => !filtro || (filtro.k === 'd' ? x.diametro === filtro.v : filtro.k === 'm' ? x.activo_id === filtro.v : (x.motivo ?? 'Sin motivo') === filtro.v))
    .slice().reverse();
  const cuenta = (f: (x: Cambio) => string) => { const m = new Map<string, number>(); L.forEach((x) => m.set(f(x), (m.get(f(x)) ?? 0) + x.cantidad)); return [...m].sort((a, b) => b[1] - a[1]); };
  async function borrar(x: Cambio) {
    const enSap = P.sap.find((m) => m.piston_id === x.id);
    if (!confirm(`¿Borrar el cambio del ${fLarga(x.fecha)} en la ${codMaq(c, x.activo_id)}? El pistón vuelve al stock.${enSap ? ` Ojo: ya está metido en SAP (el ${fLarga(enSap.fecha)}); hay que anularlo también en SAP.` : ''}`)) return;
    const { error } = await alm().from('pistones').delete().eq('id', x.id);
    if (error) return aviso(textoError(error.message));
    aviso('Borrado'); alCambiar();
  }
  const barras = (t: string, k: 'd' | 'm' | 'mo', datos: [string, number][], nom: (v: string) => string) => (
    <div><h3 className="grupo-lista">{t}</h3><div className="mosaicos-cortos">{datos.slice(0, 12).map(([v, n]) =>
      <button key={v} type="button" className={'boton peq' + (filtro?.k === k && filtro.v === v ? '' : ' sec')} onClick={() => setFiltro(filtro?.k === k && filtro.v === v ? null : { k, v })}>{nom(v)} · {n}</button>)}</div></div>);
  return (
    <div className="dentro-plegable">
      <div className="botones-eleccion" role="group" aria-label="Periodo">
        {[[30, '30 días'], [90, '3 meses'], [365, '1 año'], [0, 'Todo']].map(([d, t]) =>
          <button key={d} type="button" className={'boton peq' + (periodo === d ? '' : ' sec')} aria-pressed={periodo === d} onClick={() => setPeriodo(d as number)}>{t}</button>)}
      </div>
      <p className="nota">{L.reduce((s, x) => s + x.cantidad, 0)} pistones cambiados{periodo ? ` en ${periodo === 30 ? '30 días' : periodo === 90 ? '3 meses' : 'un año'}` : ''}.</p>
      {barras('Por diámetro', 'd', cuenta((x) => x.diametro), (v) => v)}
      {barras('Por máquina', 'm', cuenta((x) => x.activo_id), (v) => codMaq(c, v))}
      {barras('Por motivo', 'mo', cuenta((x) => x.motivo ?? 'Sin motivo'), (v) => v)}
      {filtro && <p className="nota">Mirando solo: {filtro.k === 'm' ? codMaq(c, filtro.v) : filtro.v} <button type="button" className="enlace" onClick={() => setFiltro(null)}>✕ quitar</button></p>}
      <ul className="lista-simple">{vistos.slice(0, 80).map((x) => (
        <li key={x.id}>{fCorta(x.fecha)} · <b>{codMaq(c, x.activo_id)}</b> · {x.diametro}{x.cantidad > 1 ? ` ×${x.cantidad}` : ''} · {x.motivo ?? 'sin motivo'} · {dest(P, x.destino)} · {quien(c, x)}
          {puede('almacen.movimiento.corregir') && <> <button type="button" className="enlace" onClick={() => borrar(x)}>Borrar</button></>}</li>))}</ul>
    </div>
  );
}

// =====================================================================================
// SAP
// =====================================================================================
function Sap({ c, P, alCambiar }: { c: Catalogo; P: DatosPistones; alCambiar: () => void }) {
  const { empresa, puede, estado } = useSesion();
  const [ver, setVer] = useState<'pend' | 'ya' | 'todo'>('pend');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const marca = useMemo(() => new Map(P.sap.map((m) => [m.piston_id ?? m.movimiento_id!, m])), [P]);
  const filas = [
    ...P.cambios.map((x) => ({ id: x.id, tipo: 'cambio' as const, fecha: x.fecha, maq: codMaq(c, x.activo_id), nave: nombreDe(c.centros, naveDe(c, x.activo_id)), d: x.diametro,
      n: x.cantidad, motivo: x.motivo ?? '', quien: quien(c, x), relevo: x.relevo ?? '', usado: dest(P, x.destino), nota: x.nota ?? '' })),
    ...c.movs.filter((m) => m.perdida && m.tipo === 'salida' && P.conf.diametros.some((d) => articuloDe(c, P.conf, d)?.id === m.articulo_id))
      .map((m) => ({ id: m.id, tipo: 'perdida' as const, fecha: m.fecha, maq: '', nave: nombreDe(c.centros, m.centro_id), d: P.conf.diametros.find((d) => articuloDe(c, P.conf, d)?.id === m.articulo_id) ?? '',
        n: m.cantidad, motivo: m.motivo ?? 'Pérdida', quien: '', relevo: '', usado: '', nota: m.nota ?? '' })),
  ].filter((f) => (ver === 'todo' ? true : ver === 'ya' ? marca.has(f.id) : !marca.has(f.id))).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const totD = new Map<string, number>(); filas.forEach((f) => totD.set(f.d, (totD.get(f.d) ?? 0) + f.n));
  const puedeMarcar = puede('almacen.sap.apuntar');
  async function marcar(ids: string[]) {
    const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id : null;
    const ins = ids.map((id) => { const f = filas.find((x) => x.id === id)!; return { empresa_id: empresa!.id, ...(f.tipo === 'cambio' ? { piston_id: id } : { movimiento_id: id }), fecha: hoy(), creado_por: yo }; });
    const { error } = await alm().from('sap').insert(ins);
    if (error) return aviso(textoError(error.message));
    aviso(`Marcados como metidos en SAP (${ids.length})`); setSel(new Set()); alCambiar();
  }
  async function quitar(id: string) {
    if (!confirm('¿Quitar la marca de SAP? Volverá a salir como pendiente.')) return;
    const { error } = await alm().from('sap').delete().eq('id', marca.get(id)!.id);
    if (error) return aviso(textoError(error.message));
    alCambiar();
  }
  async function excel() {
    const F: Celda[][] = [cab(['Fecha', 'Nave', 'Máquina', 'Diámetro', 'Cantidad', 'Motivo', 'Responsable', 'Relevo', 'Pistón usado', 'Tipo', 'Nota', 'En SAP', 'Fecha SAP'])];
    filas.forEach((f) => F.push([fLarga(f.fecha), f.nave, f.maq, f.d, f.n, f.motivo, f.quien, f.relevo, f.usado, f.tipo === 'cambio' ? 'Cambio en máquina' : 'Pérdida',
      f.nota, marca.has(f.id) ? 'Sí' : 'No', marca.has(f.id) ? fLarga(marca.get(f.id)!.fecha) : '']));
    bajarArchivo(await libro([{ nombre: 'Pistones SAP', filas: F, anchos: [11, 10, 9, 10, 8, 22, 18, 9, 26, 16, 30, 7, 11] }]), `Pistones SAP ${hoy()}.xlsx`);
  }
  return (
    <div className="dentro-plegable">
      <div className="botones-eleccion" role="group" aria-label="Qué ver">
        {([['pend', 'Pendientes de SAP'], ['ya', 'Ya en SAP'], ['todo', 'Todos']] as const).map(([k, t]) =>
          <button key={k} type="button" className={'boton peq' + (ver === k ? '' : ' sec')} aria-pressed={ver === k} onClick={() => { setVer(k); setSel(new Set()); }}>{t}</button>)}
        <button type="button" className="boton sec peq" disabled={!filas.length} onClick={excel}>Excel</button>
      </div>
      {totD.size > 0 && <p className="nota">{[...totD].map(([d, x]) => `${d}: ${x}`).join(' · ')}</p>}
      <div className="lista">{filas.slice(0, 200).map((f) => (
        <div key={f.id} className={'fila' + (f.tipo === 'perdida' ? ' naranja' : '')}>
          {puedeMarcar && !marca.has(f.id) && <input type="checkbox" className="marca" aria-label={`Elegir ${f.d} del ${fCorta(f.fecha)}`} checked={sel.has(f.id)}
            onChange={(e) => setSel((s) => { const x = new Set(s); if (e.target.checked) x.add(f.id); else x.delete(f.id); return x; })} />}
          <span className="fila-txt"><b>{f.d}{f.n > 1 ? ` ×${f.n}` : ''} · {f.tipo === 'cambio' ? f.maq : 'Pérdida'}</b>
            <small>{fCorta(f.fecha)} · {f.nave} · {f.motivo}{f.quien ? ` · ${f.quien}` : ''}</small>
            {marca.has(f.id) && <small>En SAP el {fCorta(marca.get(f.id)!.fecha)}{puedeMarcar && <> · <button type="button" className="enlace" onClick={() => quitar(f.id)}>Quitar la marca</button></>}</small>}</span>
        </div>))}
        {!filas.length && <div className="vacio"><p>{ver === 'pend' ? 'No hay nada pendiente de SAP.' : 'Nada.'}</p></div>}</div>
      {puedeMarcar && ver === 'pend' && filas.length > 0 && <div className="pie-apuntar">
        <button type="button" className="boton sec peq" onClick={() => setSel(new Set(filas.map((f) => f.id)))}>Elegir todos</button>
        <button type="button" className="boton" disabled={!sel.size} onClick={() => marcar([...sel])}>Marcar {sel.size || ''} como metidos en SAP</button></div>}
    </div>
  );
}

// =====================================================================================
// Informe diario
// =====================================================================================
function InformeDiario({ c, P, alCerrar, alGuardar }: { c: Catalogo; P: DatosPistones; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const I = P.informe;
  const ult = I.ultimo ?? null, env = I.enviado_en ?? null;
  // apuntado tarde: con fecha ya enviada, pero apuntado después de enviar (se guarda la hora del envío, como la vieja)
  const tarde = (creado: string, fecha: string) => !!ult && fecha <= ult && (env ? creado > env : creado.slice(0, 10) > ult);
  const pendAtras = P.cambios.filter((x) => tarde(x.creado, x.fecha)).map((x) => x.fecha).sort()[0];
  const [repetir, setRepetir] = useState(false);
  const [desde, setDesde] = useState(pendAtras ?? (ult ? sumarDias(ult, 1) : hoy()));
  const [hasta, setHasta] = useState(hoy());
  const [nombre, setNombre] = useState(I.nombre ?? '');
  const [email, setEmail] = useState(I.email ?? '');
  const [tel, setTel] = useState(I.telefono ?? '');
  const [detalle, setDetalle] = useState(true);
  // lo ya enviado no se repite (salvo que se pida)
  const nuevo = (creado: string, fecha: string) => repetir || !ult || fecha > ult || tarde(creado, fecha);
  const L = P.cambios.filter((x) => x.fecha >= desde && x.fecha <= hasta && nuevo(x.creado, x.fecha));
  // los pistones perdidos o robados: SAP los tiene que dar como consumidos (como la vieja)
  const Lp = c.movs.filter((m) => m.perdida && m.tipo === 'salida' && esPiston(c, P.conf, m.articulo_id) && m.fecha >= desde && m.fecha <= hasta && nuevo(m.creado, m.fecha));
  const diamDe = (art: string) => String(c.fichas.get(art)?.atributos?.diametro ?? c.articulos.find((a) => a.id === art)?.nombre ?? '');
  const porD = new Map<string, number>(); L.forEach((x) => porD.set(x.diametro, (porD.get(x.diametro) ?? 0) + x.cantidad));
  const codigo = (d: string) => { const a = articuloDe(c, P.conf, d); return a && /\d/.test(a.codigo) ? ` [${a.codigo}]` : ''; };
  const texto = [`Pistones consumidos del ${fLarga(desde)} al ${fLarga(hasta)}${nombre ? ` (para ${nombre})` : ''}`, '',
    'RESUMEN POR DIÁMETRO', ...[...porD].map(([d, n]) => `- ${d}${codigo(d)}: ${n}`), ...(porD.size ? [] : ['- Ninguno']),
    ...(Lp.length ? ['', 'PERDIDOS O ROBADOS (dar como consumidos)', ...Lp.map((m) => `- ${fCorta(m.fecha)} · ${diamDe(m.articulo_id)}: ${m.cantidad}${m.nota ? ` · ${m.nota}` : ''}`)] : []),
    ...(detalle && L.length ? ['', 'DETALLE', ...L.map((x) => `- ${fCorta(x.fecha)} · ${codMaq(c, x.activo_id)} · ${x.diametro}${x.cantidad > 1 ? ` ×${x.cantidad}` : ''} · ${x.motivo ?? 'sin motivo'} · ${quien(c, x)} · ${dest(P, x.destino)}${x.nota ? ` · ${x.nota}` : ''}`)] : [])].join('\n');
  async function guardarAjuste(extra: Record<string, unknown> = {}) {
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'informe_pistones', p_valor: { nombre, email, telefono: tel, ultimo: ult, enviado_en: env, ...extra } });
    if (error) { aviso(textoError(error.message)); return false; }
    return true;
  }
  async function copiar() { try { await navigator.clipboard.writeText(texto); aviso('Copiado'); } catch { aviso('No se ha podido copiar'); } }
  async function excel() {
    const R: Celda[][] = [cab(['Material', 'Descripción', 'Cantidad'])]; [...porD].forEach(([d, n]) => { const a = articuloDe(c, P.conf, d); R.push([a?.codigo ?? '', `Pistón ${d}`, n]); });
    const D: Celda[][] = [cab(['Fecha', 'Máquina', 'Diámetro', 'Cantidad', 'Motivo', 'Responsable', 'Pistón usado', 'Nota'])];
    L.forEach((x) => D.push([fLarga(x.fecha), codMaq(c, x.activo_id), x.diametro, x.cantidad, x.motivo ?? '', quien(c, x), dest(P, x.destino), x.nota ?? '']));
    Lp.forEach((m) => { const a = c.articulos.find((z) => z.id === m.articulo_id); R.push([a?.codigo ?? '', `Pistón ${diamDe(m.articulo_id)} (perdido o robado)`, m.cantidad]);
      D.push([fLarga(m.fecha), '', diamDe(m.articulo_id), m.cantidad, 'PÉRDIDA O ROBO', '', '', m.nota ?? '']); });
    bajarArchivo(await libro([{ nombre: 'Consumo por material', filas: R, anchos: [14, 24, 10] }, { nombre: 'Detalle', filas: D, anchos: [11, 9, 10, 8, 22, 18, 26, 30] }]), `Pistones ${desde} a ${hasta}.xlsx`);
  }
  return (
    <Ventana titulo="Informe diario de pistones" alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={copiar}>Copiar</button>
      <a className="boton sec" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Pistones consumidos')}&body=${encodeURIComponent(texto)}`}>Correo</a>
      <a className="boton sec" href={waLink(tel, texto)} target="_blank" rel="noreferrer">WhatsApp</a>
      <button type="button" className="boton sec" onClick={excel}>Excel para SAP</button>
      <button type="button" className="boton" onClick={async () => { if (await guardarAjuste({ ultimo: hasta > (ult ?? '') ? hasta : ult, enviado_en: new Date().toISOString() })) { aviso('Marcado como enviado'); alGuardar(); } }}>Marcar como enviado</button></>}>
      <div className="fila-campos">
        <label className="campo"><span>Desde</span><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="campo"><span>Hasta</span><input type="date" value={hasta} max={hoy()} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      {ult && <p className="nota">Último enviado: hasta el {fLarga(ult)}.{pendAtras ? ' Hay cambios apuntados después con fecha anterior: se incluyen.' : ''} Lo ya enviado no se repite.</p>}
      {ult && <label className="check"><input type="checkbox" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} /> Incluir también lo ya enviado</label>}
      <details><summary>A quién se manda</summary>
        <label className="campo"><span>Nombre</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
        <label className="campo"><span>Correo</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="campo"><span>Teléfono (WhatsApp)</span><input value={tel} onChange={(e) => setTel(e.target.value)} /></label>
        <button type="button" className="boton sec peq" onClick={async () => { if (await guardarAjuste()) aviso('Guardado'); }}>Guardar destinatario</button>
      </details>
      <label className="check"><input type="checkbox" checked={detalle} onChange={(e) => setDetalle(e.target.checked)} />Con el detalle de cada cambio</label>
      <pre className="texto-pedido">{texto}</pre>
    </Ventana>
  );
}

// =====================================================================================
// Por inyectora (como la vieja): cambios en 3 meses con aviso frente a la media, último cambio y días entre cambios;
// y el consumo de todas las máquinas en 30 días, 3 meses o un año (pistones, material sacado y las 3 piezas que más).
// =====================================================================================
function PorInyectora({ c, P }: { c: Catalogo; P: DatosPistones }) {
  const ordenador = useOrdenador();
  const h = hoy(), { F, media } = porInyectora(P, h);
  const [per, setPer] = useState(91);
  const desde = sumarDias(h, -per);
  const R = new Map<string, { pis: number; sal: number; eur: number; piezas: Map<string, number> }>();
  const de = (m: string) => { if (!R.has(m)) R.set(m, { pis: 0, sal: 0, eur: 0, piezas: new Map() }); return R.get(m)!; };
  P.cambios.filter((x) => x.fecha >= desde).forEach((x) => { de(x.activo_id).pis += x.cantidad || 1; });
  c.movs.filter((m) => m.tipo === 'salida' && !m.perdida && m.fecha >= desde && m.activos?.length).forEach((m) => {
    const parte = m.cantidad / m.activos.length, a = c.articulos.find((x) => x.id === m.articulo_id), pr = c.precios.get(m.articulo_id)?.precio ?? 0;
    m.activos.forEach((id) => { const r = de(id); r.sal += 1 / m.activos.length; r.eur += parte * pr; if (a) r.piezas.set(a.nombre, (r.piezas.get(a.nombre) ?? 0) + parte); });
  });
  const rk = [...R].sort((a, b) => b[1].pis - a[1].pis || b[1].eur - a[1].eur || b[1].sal - a[1].sal);
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => `${n} (${fmt(Math.round(v * 10) / 10)})`).join(', ');
  const chapa = (al: string) => (al ? <span className={'chapa ' + (al === 'bad' ? 'mal' : 'pendiente')}>{al === 'bad' ? 'Alto' : 'Vigilar'}</span> : null);
  return (
    <div className="dentro-plegable">
      <p className="nota" style={{ marginTop: 0 }}>Media de la planta en 3 meses: {fmt(Math.round(media * 10) / 10)} cambios. «Alto»: 1,5 veces la media; «Vigilar»: 1,2 veces (con 4 cambios o más). Horas: días laborables × 24 h.</p>
      {!F.length ? <p className="nota">Aún no hay cambios registrados.</p> : !ordenador
        ? <div className="lista">{F.map((x) => <div key={x.maq} className="fila"><span className="fila-txt"><b>{codMaq(c, x.maq)} {chapa(x.al)}</b>
            <small>{x.c3} en 3 meses · último el {fCorta(x.ult.fecha)} ({x.ult.diametro}), hace {x.dd} d · {fmt(x.hh)} h{x.media != null ? ` · media ${fmt(Math.round(x.media))} d entre cambios` : ''}</small></span></div>)}</div>
        : <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Pistones por inyectora">
            <thead><tr><th>Inyectora</th><th className="num">3 meses</th><th>Aviso</th><th>Último</th><th>Ø</th><th className="num">Días</th><th className="num">Horas est.</th><th className="num">Media días</th></tr></thead>
            <tbody>{F.map((x) => <tr key={x.maq}><td><b>{codMaq(c, x.maq)}</b></td><td className="num">{x.c3}</td><td>{chapa(x.al)}</td><td>{fCorta(x.ult.fecha)}</td><td>{x.ult.diametro}</td>
              <td className="num">{x.dd}</td><td className="num">{fmt(x.hh)}</td><td className="num">{x.media != null ? fmt(Math.round(x.media)) : '—'}</td></tr>)}</tbody></table></div>}
      <h3 className="titulo-ir">Consumo de cada máquina</h3>
      <div className="botones-eleccion" role="group" aria-label="Periodo del consumo">{[[30, '30 días'], [91, '3 meses'], [365, '1 año']].map(([d, t]) =>
        <button key={d} type="button" className={'boton peq' + (per === d ? '' : ' sec')} aria-pressed={per === d} onClick={() => setPer(d as number)}>{t}</button>)}</div>
      {!rk.length ? <p className="nota">Nada en ese tiempo.</p> : <div className="lista" aria-label="Consumo por máquina">{rk.map(([m, r]) => <div key={m} className="fila">
        <span className="fila-txt"><b>{codMaq(c, m)}</b><small>{[`${r.pis} pistones`, `${fmt(Math.round(r.sal))} salidas de material`, r.eur ? `${fmt(Math.round(r.eur))} €` : null, top(r.piezas)].filter(Boolean).join(' · ')}</small></span></div>)}</div>}
    </div>
  );
}
