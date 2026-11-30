// Coladas → Informes, como la vieja (06-cierre-de-mes.js: vConsultas, vCierre, barraMeses, avisoCierre; 06b: «Antes de cerrar»,
// comparar con la fábrica, consumo como lo calcula la fábrica, recuento de cierre guiado, candado; 06d: ficha del mes). Arriba, las
// pestañas de los meses (al tocar uno, todo lo de ese mes en una página); debajo, los mosaicos: Cierre de mes y Movimientos.
// Más mosaicos (Informes2.tsx): Repaso de la semana, Registro de cambios, Informe del año, Por aprobar y Aluminio por mes.
// Lo que llega más adelante: la valoración en euros (con los precios, trozo 5).
// Diferencia con la vieja: «Enviar por correo» manda el Excel con el menú de compartir del móvil (o lo descarga): no hay servicio de
// correo gratis en la app nueva.
import { useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { bajarArchivo, cab, libro, neg, type Celda } from '../componentes/informes';
import { col, colorAl, dmy, dmyA, dondeEn, fmt, hoy, key, kgAp, mesDe, nombreAl, nombreNave, nombreTurno, nomMes, sumarDias, type DatosColadas, type Lote, type Mov } from './datos';
import { diaSem, finDeMes, huecos } from './dia';
import { Panel, type Tile } from './Consumo';
import { EditarApunte, FichaColada } from './Ficha';
import { RecuentoFisico } from './Lotes';
import { FotoAlbaran } from './Entrada';
import { eur, eurKg, pedidoDe, valoracion } from './precio';
import { evaluar, PantallaReglas } from '../componentes/Reglas';
import { Generador } from '../componentes/Generador';
import { EJEMPLOS, filtrosColadas, leerIr, metricasColadas } from './avisos';
import { confColadas } from './generador';
import { Buscador } from './Buscador';
import { Incidencias, incidAbiertas, IncidMes, ProveedoresAno, Trazabilidad } from './Incidencias';
import { aprobLista, Graficos, InformeAnual, PorAprobar, Registro, RegistroMes, Repaso } from './Informes2';
import {
  AJ_MOT, checksCierre, csvDe, cuadreFab, f2, filtrados, filtroVacio, informeMes, labIni, Mayus, mesesConAlgo, mesesConApuntes, mesPrevDe, nomLinea, periodo,
  recuentoCierre, textoCierre, tipoTxt, type Filtro, type InformeMes, type Ir,
} from './informe';

const GRANALLA = '#D08A57';
const PILL = { ok: 'chapa firmado', bad: 'chapa sin-cuadrar', warn: 'chapa pendiente', na: 'chapa sin' } as const;

export function Informes({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const [vista, setVista] = useState(() => leerIr('informes'));
  const [gen, setGen] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [mesSel, setMesSel] = useState('');
  const ms = mesesConApuntes(D), act = mesDe(hoy());
  const [cierreMes, setCierreMes] = useState(() => ms.find((m) => m < act) || ms[0] || act);
  const [f, setF] = useState<Filtro>(filtroVacio);
  const I = useMemo(() => informeMes(D, cierreMes), [D, cierreMes]);
  const { puede } = useSesion();
  const nApr = aprobLista(D).length, nInc = incidAbiertas(D);
  const nReg = useMemo(() => evaluar(metricasColadas(D), D.reglas, hoy()).length, [D]);
  const tiles: Tile[] = [
    { v: 'cierre', id: 'cierre', st: I.todoOk ? 'ok' : 'bad', t: 'Cierre de mes', big: '', u: '', sub: `${Mayus(nomMes(cierreMes))} · ${I.todoOk ? 'todo cuadra' : 'hay descuadres'}`, pill: I.todoOk ? '✓' : 'Revisar', fn: () => setVista('cierre') },
    { v: 'repaso', id: 'repaso', st: 'na', t: 'Repaso de la semana', big: '', u: '', sub: 'lo que conviene arreglar antes del cierre', fn: () => setVista('repaso') },
    ...(puede('coladas.historial.ver') ? [{ v: 'registro', id: 'registro', st: 'na' as const, t: 'Registro de cambios', big: '', u: '', sub: 'quién cambió qué y cuándo', fn: () => setVista('registro') }] : []),
    { v: 'anual', id: 'anual', st: 'na', t: 'Informe del año', big: '', u: '', sub: 'para la auditoría, en Excel', fn: () => setVista('anual') },
    ...(D.aprob.ajuste_kg || nApr ? [{ v: 'aprob', id: 'aprob', st: 'na' as const, t: 'Por aprobar', big: '', u: '', sub: 'el visto bueno de los ajustes grandes', fn: () => setVista('aprob') }] : []),
    { v: 'incid', id: 'incid', st: nInc ? 'warn' : 'na', t: 'Incidencias del material', big: '', u: '', sub: nInc ? `${nInc} sin cerrar` : 'para reclamar al proveedor', pill: nInc ? String(nInc) : undefined, fn: () => setVista('incid') },
    { v: 'provano', id: 'provano', st: 'na', t: 'Proveedores del año', big: '', u: '', sub: 'camiones, precio, puntualidad e incidencias', fn: () => setVista('provano') },
    { v: 'traza', id: 'traza', st: 'na', t: '¿Qué colada se usaba ese día?', big: '', u: '', sub: 'trazabilidad de una pieza', fn: () => setVista('traza') },
    { v: 'graf', id: 'graf', st: 'na', t: 'Aluminio por mes', big: '', u: '', sub: 'consumo y entradas de los últimos 12 meses', fn: () => setVista('graf') },
    { v: 'reglas', id: 'reglas', st: nReg ? 'warn' : 'na', t: 'Reglas automáticas', big: '', u: '', sub: D.reglas.length ? `${D.reglas.length} ${D.reglas.length === 1 ? 'regla' : 'reglas'}${nReg ? ` · salta${nReg === 1 ? '' : 'n'} ${nReg}` : ''}` : 'que la app avise sola', pill: nReg ? String(nReg) : undefined, fn: () => setVista('reglas') },
    { v: '', id: 'gen', st: 'na', t: 'Generar informe', big: '', u: '', sub: 'parte, resumen o el tuyo: copiar, WhatsApp, correo o Excel', fn: () => setGen(true) },
    { v: 'mov', id: 'mov', st: 'na', t: 'Movimientos', big: '', u: '', sub: 'consultar y descargar para Excel', fn: () => setVista('mov') },
  ];
  const TIT: Record<string, string> = { cierre: 'Cierre de mes', repaso: 'Repaso de la semana', registro: 'Registro de cambios', anual: 'Informe del año', aprob: 'Por aprobar', incid: 'Incidencias del material', provano: 'Proveedores del año', traza: 'Trazabilidad', reglas: 'Reglas automáticas', graf: 'Aluminio por mes', mov: 'Movimientos' };
  const irMes = (m: string) => { setMesSel(m); if (m) { setF({ ...f, desde: `${m}-01`, hasta: finDeMes(m) }); if (ms.includes(m)) setCierreMes(m); } else setF({ ...f, desde: '', hasta: '' }); };
  return (
    <>
      <Buscador D={D} recargar={recargar} activo={setBuscando} />
      {!buscando && <>
      <AvisoCierre D={D} recargar={recargar} revisar={(m) => { setMesSel(''); setCierreMes(m); setVista('cierre'); }} />
      <BarraMeses D={D} sel={mesSel} ir={irMes} />
      {mesSel ? <FichaMes D={D} m={mesSel} recargar={recargar} alCierre={() => { setCierreMes(mesSel); setMesSel(''); setVista('cierre'); }} />
        : <Panel tiles={tiles} vista={vista} setVista={setVista} titulo={TIT[vista] ?? ''}>
          {vista === 'cierre' && <Cierre D={D} I={I} ms={ms} setMes={setCierreMes} recargar={recargar} />}
          {vista === 'mov' && <Movimientos D={D} f={f} setF={setF} recargar={recargar} />}
          {vista === 'repaso' && <Repaso D={D} recargar={recargar} />}
          {vista === 'registro' && <Registro D={D} />}
          {vista === 'anual' && <InformeAnual D={D} />}
          {vista === 'aprob' && <PorAprobar D={D} recargar={recargar} />}
          {vista === 'graf' && <Graficos D={D} />}
          {vista === 'incid' && <Incidencias D={D} recargar={recargar} />}
          {vista === 'provano' && <ProveedoresAno D={D} />}
          {vista === 'traza' && <Trazabilidad D={D} />}
          {vista === 'reglas' && <ReglasColadas D={D} recargar={recargar} />}
        </Panel>}
      </>}
      {gen && <GeneradorColadas D={D} alCerrar={() => setGen(false)} recargar={recargar} />}
    </>
  );
}

/** Las reglas automáticas de Coladas (las monta quien cambia los ajustes; lo que salta va a la campana). */
function ReglasColadas({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const M = useMemo(() => metricasColadas(D), [D]), F = useMemo(() => filtrosColadas(D), [D]);
  return <PantallaReglas M={M} F={F} ejemplos={EJEMPLOS} reglas={D.reglas} hoy={hoy()} edita={puede('coladas.ajuste.editar')}
    pie="Lo que salta sale en la campana de arriba. Las reglas valen para todos los que usan Coladas."
    guardar={async (L, msg) => {
      const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'reglas', p_valor: L });
      if (error) { aviso('No se pudo guardar la regla'); return false; }
      aviso(msg); recargar(); return true;
    }} />;
}
function GeneradorColadas({ D, alCerrar, recargar }: { D: DatosColadas; alCerrar: () => void; recargar: () => void }) {
  const { empresa } = useSesion();
  const C = useMemo(() => confColadas(D, `${empresa?.nombre ?? ''} · Coladas`), [D, empresa]);
  return <Generador C={C} especiales={D.informes} alCerrar={alCerrar}
    guardar={async (L) => {
      const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'informes', p_valor: L });
      if (error) { aviso('No se pudo guardar'); return false; }
      recargar(); return true;
    }} />;
}

function BarraMeses({ D, sel, ir }: { D: DatosColadas; sel: string; ir: (m: string) => void }) {
  const ms = mesesConAlgo(D), act = mesDe(hoy());
  if (!ms.length) return null;
  return (
    <div className="col-meses" role="tablist" aria-label="Ver un mes">
      {[['', 'Todo'] as [string, string]].concat(ms.map((m) => [m, `${Mayus(nomMes(m))}${m === act ? ' (en curso)' : ''}`] as [string, string])).map(([m, t]) =>
        <button key={m || 'todo'} type="button" role="tab" aria-selected={sel === m} className={'boton peq' + (sel === m ? '' : ' sec')} onClick={() => ir(m)}>{t}</button>)}
    </div>
  );
}

/** A partir del día 1: el cierre del mes anterior está listo y no se ha mandado. */
export function AvisoCierre({ D, recargar, revisar }: { D: DatosColadas; recargar: () => void; revisar: (m: string) => void }) {
  const { puede } = useSesion();
  const ant = finDeMes(mesPrevDe(mesDe(hoy()))).slice(0, 7);
  if (!puede('coladas.mes.cerrar') || !D.movs.some((r) => !r.h && r.f && r.f.startsWith(ant)) || D.cierres[ant]) return null;
  const I = informeMes(D, ant);
  async function marca(v: { enviado?: string; omitido?: string }) {
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'cierres', p_valor: { ...D.cierres, [ant]: v } });
    if (error) return aviso('No se pudo guardar');
    recargar();
  }
  return (
    <p className={'aviso-linea col-volver' + (I.todoOk ? ' ok' : '')}>
      <span>El cierre de {nomMes(ant)} está listo{I.todoOk ? ' y todo cuadra.' : ', pero hay descuadres: revísalo antes de enviarlo.'}</span>
      <span className="botones-eleccion">
        <button type="button" className="boton sec peq" onClick={() => revisar(ant)}>Revisar</button>
        <button type="button" className="boton peq" onClick={async () => { if (await mandarCierre(D, I)) await marca({ enviado: new Date().toISOString() }); }}>Enviar</button>
        <button type="button" className="boton sec peq" onClick={() => marca({ omitido: new Date().toISOString() })}>No hace falta</button>
      </span>
    </p>
  );
}

// ---------- cierre de mes ----------
function Cierre({ D, I, ms, setMes, recargar }: { D: DatosColadas; I: InformeMes; ms: string[]; setMes: (m: string) => void; recargar: () => void }) {
  const act = mesDe(hoy());
  const env = D.cierres[I.m];
  const tE = I.filas.reduce((a, x) => a + x.ent.kg, 0), tC = I.filas.reduce((a, x) => a + x.con.kg, 0), tF = I.filas.reduce((a, x) => a + x.fin.kg, 0);
  const prevKg = I.filas.reduce((a, x) => a + x.conPrev.kg, 0);
  async function copiar() { try { await navigator.clipboard.writeText(textoCierre(D, I, D.precios.length ? valoracion(D, I) : undefined)); aviso('Resumen copiado'); } catch { aviso('No se pudo copiar'); } }
  async function excel() { try { await bajarArchivo(await excelCierre(D, I), `cierre-colada-${I.m}.xlsx`); aviso('Informe descargado'); } catch { aviso('No se pudo generar el archivo'); } }
  async function csv() { await bajarArchivo(new Blob([csvDe(D, filtrados(D, { ...filtroVacio(), desde: I.d1, hasta: I.dn }))], { type: 'text/csv' }), `colada-${I.m}.csv`); aviso('Movimientos descargados'); }
  async function enviar() {
    if (!(await mandarCierre(D, I))) return;
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'cierres', p_valor: { ...D.cierres, [I.m]: { enviado: new Date().toISOString() } } });
    if (!error) recargar();
  }
  const { puede } = useSesion();
  return (
    <section className="tarjeta-seccion" aria-label="Cierre de mes">
      <div className="col-hd"><h3>Cierre de mes</h3><span className={I.todoOk ? PILL.ok : PILL.bad}>{I.todoOk ? '✓ Todo cuadra' : 'Hay descuadres'}</span></div>
      <label className="campo"><span>Mes</span><select value={I.m} onChange={(e) => setMes(e.target.value)}>{ms.map((m) => <option key={m} value={m}>{Mayus(nomMes(m))}{m === act ? ' (en curso)' : ''}</option>)}</select></label>
      {env?.enviado && <p className="nota">Enviado el {dmyA(env.enviado.slice(0, 10))}{env.a ? ` a ${env.a}` : ''}.</p>}
      <p className="nota">{I.completo ? `${periodo(I)} ` : I.arranque ? `La app arrancó el ${dmyA(I.arranque)} con inventario físico: ese es el inicial. ` : ''}Entradas {fmt(tE)} kg · Consumo {fmt(tC)} kg · Stock final {fmt(tF)} kg.{I.m === act ? ' El mes aún no ha terminado: el final es el de hoy.' : ''}</p>
      <Candado D={D} I={I} recargar={recargar} />
      <AntesDeCerrar D={D} I={I} recargar={recargar} />
      <TablaCierre D={D} I={I} />
      <Arrastre D={D} I={I} />
      <Fabrica D={D} I={I} recargar={recargar} />
      {I.completo ? <div><p className="nota">Cómo sale el stock a {dmy(I.d1)}: inventario del {dmy(I.arranque)}, menos lo que entró del {dmy(I.d1)} al {dmy(sumarDias(I.arranque!, -1))} (albaranes), más lo que se gastó esos días.</p>
        <TablaSimple D={D} cab={[`Inventario ${dmy(I.arranque)}`, '− Entradas', '+ Consumo', `= Stock ${dmy(I.d1)}`]} I={I} vals={(x) => [x.inv!, x.entPrev, x.conPrev, x.ini]} /></div>
        : prevKg > 0 ? <div><p className="nota">Consumo del mes completo: lo apuntado antes del arranque ya estaba descontado en el inventario, por eso va aparte y no entra en el cuadre.</p>
          <TablaSimple D={D} cab={['Antes del arranque', 'Con la app', 'Total del mes']} I={I} vals={(x) => [x.conPrev, x.con, x.conTot]} /></div> : null}
      {D.precios.length > 0 && <Valoracion D={D} I={I} />}
      <Granalla D={D} I={I} />
      <div className="botones-eleccion">
        <button type="button" className="boton" onClick={excel}>Informe de cierre (Excel)</button>
        <button type="button" className="boton sec" onClick={copiar}>Copiar resumen</button>
        {puede('coladas.mes.cerrar') && <button type="button" className="boton sec" onClick={enviar}>{env?.enviado ? 'Enviar otra vez' : 'Enviar'}</button>}
        <button type="button" className="boton sec" onClick={csv}>Movimientos (CSV)</button>
      </div>
    </section>
  );
}
/** Mandar el cierre: el Excel con el menú de compartir (correo, WhatsApp…) y el resumen copiado; si no se puede, se descarga. */
async function mandarCierre(D: DatosColadas, I: InformeMes) {
  try {
    const b = await excelCierre(D, I), f = new File([b], `cierre-colada-${I.m}.xlsx`, { type: b.type }), texto = textoCierre(D, I, D.precios.length ? valoracion(D, I) : undefined);
    try { await navigator.clipboard.writeText(texto); } catch { /* sin portapapeles */ }
    if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: `Cierre de colada · ${Mayus(nomMes(I.m))}`, text: texto }); }
    else { await bajarArchivo(f, f.name); aviso('Excel descargado y resumen copiado: adjúntalo en el correo'); }
    return true;
  } catch (e) { if ((e as Error).name !== 'AbortError') aviso('No se pudo preparar el cierre'); return false; }
}

const dual = (fa: number, kg: number, sig = false, cls = '') => <td className={`num ${cls}`}><div style={{ fontWeight: 600 }}>{sig && fa > 0 ? '+' : ''}{Number.isFinite(fa) ? fmt(fa) : '—'} f</div><div className="nota" style={{ margin: 0 }}>{sig && kg > 0 ? '+' : ''}{Number.isFinite(kg) ? fmt(kg) : '—'} kg</div></td>;
const celdaLinea = (D: DatosColadas, x: { nave: string; mat: string }) => <td><span className="col-dot" style={{ background: colorAl(D, x.mat) }} /> {nombreNave(D, x.nave)}<div className="nota" style={{ margin: 0 }}>{nombreAl(D, x.mat)}</div></td>;
function TablaCierre({ D, I }: { D: DatosColadas; I: InformeMes }) {
  return (
    <div className="tabla-scroll"><table className="tabla-inventario col-cierre">
      <thead><tr><th>Nave y aleación</th><th className="num">{labIni(I)}</th><th className="num">Entradas</th><th className="num">Consumo</th><th className="num">Ajustes</th><th className="num">En nave</th><th className="num">Externo</th><th className="num">Final</th><th className="num">Cuadre</th></tr></thead>
      <tbody>{I.filas.map((x) => <tr key={key(x.nave, x.mat)}><td><span className="col-dot" style={{ background: colorAl(D, x.mat) }} /> {nombreNave(D, x.nave)}<div className="nota" style={{ margin: 0 }}>{nombreAl(D, x.mat)}</div>
        <div className="nota col-solo-movil">{labIni(I)} {fmt(x.ini.fa)} f · entradas {fmt(x.ent.fa)} f · ajustes {x.aju.fa > 0 ? '+' : ''}{fmt(x.aju.fa)} f</div></td>{dual(x.ini.fa, x.ini.kg)}{dual(x.ent.fa, x.ent.kg)}{dual(x.con.fa, x.con.kg)}{dual(x.aju.fa, x.aju.kg, true)}
        {dual(x.fin.faN, x.fin.kgN)}{dual(x.fin.faE, x.fin.kgE)}{dual(x.fin.fa, x.fin.kg)}
        <td className="num">{x.cua.ok ? <span className={PILL.ok}>✓ cuadra</span> : <span className={PILL.bad} title="Diferencia">{x.cua.fa > 0 ? '+' : ''}{Math.round(x.cua.fa)} f / {x.cua.kg > 0 ? '+' : ''}{fmt(x.cua.kg)} kg</span>}</td></tr>)}</tbody>
    </table></div>
  );
}
function TablaSimple({ D, I, cab: c, vals }: { D: DatosColadas; I: InformeMes; cab: string[]; vals: (x: InformeMes['filas'][number]) => { fa: number; kg: number }[] }) {
  return (
    <div className="tabla-scroll"><table className="tabla-inventario col-cierre">
      <thead><tr><th>Nave y aleación</th>{c.map((t) => <th key={t} className="num">{t}</th>)}</tr></thead>
      <tbody>{I.filas.map((x) => <tr key={key(x.nave, x.mat)}>{celdaLinea(D, x)}{vals(x).map((v, i) => <td key={i} className="num"><div style={{ fontWeight: 600 }}>{fmt(v.fa)} f</div><div className="nota" style={{ margin: 0 }}>{fmt(v.kg)} kg</div></td>)}</tr>)}</tbody>
    </table></div>
  );
}
function Valoracion({ D, I }: { D: DatosColadas; I: InformeMes }) {
  const V = valoracion(D, I), als = D.aleaciones.filter((a) => I.filas.some((x) => x.mat === a.id)), sinPr = als.filter((a) => !V.precio[a.id]?.v);
  const td = (v: number) => <td className="num">{eur(v)}</td>;
  return (
    <div>
      <h4 className="col-h4">Valoración</h4>
      <p className="nota">Al precio del mes: {als.map((a) => `${a.nombre} ${V.precio[a.id]?.v ? `${eurKg(V.precio[a.id].v)} €/kg` : 'sin precio'}`).join(' · ')}. Se cambia en la pestaña Precios.</p>
      {sinPr.length > 0 && <p className="aviso-linea">Falta el precio de {sinPr.map((a) => a.nombre).join(' y ')} para {nomMes(I.m)}: mételo en Precios.</p>}
      <div className="tabla-scroll"><table className="tabla-inventario col-val">
        <thead><tr><th>Nave y aleación</th><th className="num">{labIni(I)}</th><th className="num">Entradas</th><th className="num">Consumo</th><th className="num">Ajustes</th><th className="num">Final</th></tr></thead>
        <tbody>{als.flatMap((a) => { const fs = V.filas.filter((f) => f.x.mat === a.id), sm = (k: 'ini' | 'ent' | 'con' | 'aju' | 'fin') => fs.reduce((t, f) => t + f[k], 0);
          return [...fs.map((f) => <tr key={key(f.x.nave, a.id)}>{celdaLinea(D, f.x)}{td(f.ini)}{td(f.ent)}{td(f.con)}{td(f.aju)}{td(f.fin)}</tr>),
            ...(fs.length > 1 ? [<tr key={`t${a.id}`} style={{ fontWeight: 600 }}><td>Total {a.nombre}</td>{td(sm('ini'))}{td(sm('ent'))}{td(sm('con'))}{td(sm('aju'))}{td(sm('fin'))}</tr>] : [])]; })}</tbody>
      </table></div>
    </div>
  );
}
function Granalla({ D, I }: { D: DatosColadas; I: InformeMes }) {
  const G = I.gran, nv = Object.keys(G.nave);
  const fila = (t: string, v: number | null, sub?: string | null, b = false) => <tr><td style={b ? { fontWeight: 700 } : undefined}>{t}{sub && <div className="nota" style={{ margin: 0 }}>{sub}</div>}</td><td className="num" style={b ? { fontWeight: 700 } : undefined}>{v == null ? '—' : `${f2(v)} kg`}</td></tr>;
  return (
    <div>
      <h4 className="col-h4"><span className="col-dot" style={{ background: GRANALLA }} /> Granalla de cobre</h4>
      <div className="tabla-scroll"><table className="tabla-inventario"><tbody>
        {fila(I.arranque ? `Inicial (arranque ${dmy(I.arranque)})` : 'Stock inicial', G.ini)}
        {fila('+ Entradas', G.ent)}
        {fila('− Consumo', G.con, nv.length ? nv.map((n) => `${nombreNave(D, n) || 'Sin nave'}: ${f2(G.nave[n])} kg`).join(' · ') : null)}
        {fila('± Ajustes por recuento', G.aj, G.ajustes.length ? G.ajustes.map((r) => `${dmy(r.f)}: ${(r.kg ?? 0) > 0 ? '+' : '−'}${f2(Math.abs(r.kg ?? 0))} kg`).join(' · ') : null)}
        {fila('Stock final', G.fin, null, true)}
        <tr><td>Cuadre</td><td className="num">{G.ok ? <span className={PILL.ok}>✓ cuadra</span> : <span className={PILL.bad}>{f2(G.cua)} kg</span>}</td></tr>
      </tbody></table></div>
      {G.aj < 0 && -G.aj > G.con * 0.5 && <p className="aviso-linea">Los recuentos han quitado {f2(-G.aj)} kg de granalla y el consumo apuntado es {f2(G.con)} kg: falta consumo por apuntar (o se gasta más de lo que se anota). Conviene revisarlo antes del cierre.</p>}
    </div>
  );
}

function Candado({ D, I, recargar }: { D: DatosColadas; I: InformeMes; recargar: () => void }) {
  const { puede } = useSesion();
  const act = mesDe(hoy()), C = D.cerradoInfo[I.m];
  if (I.m >= act && !C) return null;
  const RC = recuentoCierre(D, I), falta = RC.filter((x) => !x.hecho);
  async function cerrar() {
    const ok = falta.length
      ? confirm(`Cerrar ${nomMes(I.m)}\n\nFalta el recuento de cierre en ${falta.map((x) => `${nombreNave(D, x.nave)}${x.donde === 'externo' ? ' externo' : ' nave'}`).join(', ')}. Sin él, el final de ${nomMes(I.m)} puede no coincidir con el de la fábrica.\n\n¿Cerrar igualmente?`)
      : confirm(`Cerrar ${nomMes(I.m)}\n\nCuando ${nomMes(I.m)} esté cerrado no se podrá apuntar, cambiar ni borrar nada con fecha de ese mes. Las correcciones se apuntan con fecha de hoy. Se puede reabrir si hace falta.`);
    if (!ok) return;
    const { error } = await col().rpc('cerrar_mes', { p_empresa: D.emp, p_mes: I.m });
    if (error) return aviso('No se pudo guardar');
    aviso(`${Mayus(nomMes(I.m))} cerrado`); recargar();
  }
  async function abrir() {
    if (!confirm(`Reabrir ${nomMes(I.m)}\n\nAl reabrir ${nomMes(I.m)} se podrán cambiar sus apuntes, y el cierre que pasaste a la fábrica puede dejar de coincidir. Hazlo solo para corregir un error, y vuelve a cerrarlo después.`)) return;
    const { error } = await col().rpc('reabrir_mes', { p_empresa: D.emp, p_mes: I.m });
    if (error) return aviso('No se pudo guardar');
    aviso(`${Mayus(nomMes(I.m))} reabierto`); recargar();
  }
  return (
    <p className={'aviso-linea col-volver' + (C ? ' ok' : '')}>
      <span>{C ? <><b>🔒 {Mayus(nomMes(I.m))} cerrado</b> el {dmyA(C.ts.slice(0, 10))}{C.por ? ` por ${C.por}` : ''}. No se puede apuntar ni cambiar nada con fecha de este mes.</>
        : <><b>Mes sin cerrar. </b>{falta.length ? `Antes de cerrarlo, haz el recuento de cierre (${falta.length} de ${RC.length} sitios sin contar).` : 'El recuento de cierre está hecho: ya lo puedes cerrar.'}</>}</span>
      {puede('coladas.mes.cerrar') && (C ? <button type="button" className="boton sec peq" onClick={abrir}>Reabrir</button> : <button type="button" className="boton peq" onClick={cerrar}>Cerrar el mes</button>)}
    </p>
  );
}

function AntesDeCerrar({ D, I, recargar }: { D: DatosColadas; I: InformeMes; recargar: () => void }) {
  const C = checksCierre(D, I), mal = C.filter((c) => !c.ok && !c.pend).length;
  const [ficha, setFicha] = useState<string | null>(null);
  const [apunte, setApunte] = useState<Mov | null>(null);
  const [rec, setRec] = useState<{ nave: string; donde: 'nave' | 'externo'; guiado?: boolean } | null>(null);
  const ir = (x: Ir) => {
    if (x.a === 'hueco') { try { sessionStorage.setItem('coladas.relevo.ir', JSON.stringify({ f: x.f, u: x.u })); } catch { /* sin almacenamiento */ } location.hash = '#/m/coladas/consumo'; }
    else if (x.a === 'entrada') location.hash = '#/m/coladas/entrada';
    else if (x.a === 'restos') { try { sessionStorage.setItem('coladas.consumo.ir', 'restos'); } catch { /* sin almacenamiento */ } location.hash = '#/m/coladas/consumo'; }
    else if (x.a === 'ficha') setFicha(x.id);
    else if (x.a === 'apunte') setApunte(x.r);
    else if (x.a === 'recuento') setRec({ nave: x.nave, donde: x.donde });
    else { const p = recuentoCierre(D, I).find((y) => !y.hecho); if (p) setRec({ nave: p.nave, donde: p.donde, guiado: true }); else aviso('El recuento de cierre ya está hecho en todos los sitios'); }
  };
  // recuento de cierre guiado: al guardar uno, el siguiente sitio sin contar
  const cerrarRec = () => {
    if (rec?.guiado) { const p = recuentoCierre(D, I).find((y) => !y.hecho && !(y.nave === rec.nave && y.donde === rec.donde)); if (p) { setRec({ nave: p.nave, donde: p.donde, guiado: true }); return; } }
    setRec(null);
  };
  return (
    <section className="tarjeta-seccion col-antes" aria-label="Antes de cerrar">
      <div className="col-hd"><h3>Antes de cerrar</h3><span className={mal ? PILL.warn : PILL.ok}>{mal ? `${mal} por revisar` : '✓ Todo listo'}</span></div>
      {C.map((c) => <div key={c.id} className="col-chk-cierre">
        <div className="col-chk-fila"><span className={c.ok && !c.aviso ? PILL.ok : c.pend ? PILL.na : PILL.warn}>{c.ok && !c.aviso ? '✓' : c.pend ? '…' : '!'}</span>
          <div><b>{c.t}</b>{c.det && <div className="nota" style={{ margin: 0 }}>{c.det}</div>}</div></div>
        {c.chips.length > 0 && <div className="botones-eleccion col-chips">{c.chips.slice(0, 12).map((x, i) => <button key={i} type="button" className="boton sec peq" style={x.ok ? { opacity: 0.75 } : undefined} onClick={() => ir(x.ir)}>{x.t}</button>)}
          {c.chips.length > 12 && <span className="nota">y {c.chips.length - 12} más</span>}</div>}
      </div>)}
      {ficha && <FichaColada D={D} id={ficha} alCerrar={() => setFicha(null)} recargar={recargar} abrir={setFicha} />}
      {apunte && <EditarApunte D={D} r={apunte} alCerrar={() => setApunte(null)} alGuardar={() => { setApunte(null); recargar(); }} />}
      {rec && <RecuentoFisico key={rec.nave + rec.donde} D={D} nave0={rec.nave} donde0={rec.donde} recargar={recargar} alCerrar={() => setRec(null)} alGuardar={rec.guiado ? cerrarRec : undefined}
        titulo={rec.guiado ? `Recuento de cierre · ${nombreNave(D, rec.nave)} ${rec.donde === 'nave' ? 'en la nave' : 'en el almacén externo'}` : undefined} />}
    </section>
  );
}

function Arrastre({ D, I }: { D: DatosColadas; I: InformeMes }) {
  const L = cuadreFab(D, I); if (!L.length) return null;
  const fila = (t: string, v: number, sub = false) => <div className="col-fila" style={{ borderTop: 0, padding: 0 }}><span className={sub ? 'nota' : ''}>{t}</span><b className="num">{v < 0 ? '−' : ''}{fmt(Math.abs(Math.round(v)))} kg</b></div>;
  return (
    <section className="tarjeta-seccion" aria-label="Consumo como lo calcula la fábrica">
      <h3>Consumo como lo calcula la fábrica</h3>
      <p className="nota">Se parte del final de la fábrica de {nomMes(mesPrevDe(I.m))}. Inicio de la fábrica + entradas − lo que queda contado a fin de mes = consumo. Si la fábrica cuenta lo mismo el último día, su consumo te tiene que salir igual que este.</p>
      {L.map((c) => <div key={key(c.x.nave, c.x.mat)} className="aviso-linea col-arr">
        <b>{nomLinea(D, c.x)}: {fmt(Math.round(c.fab))} kg de consumo</b>
        <div className="nota" style={{ margin: 0 }}>Inicio fábrica {fmt(c.ini)} + entradas {fmt(Math.round(c.x.ent.kg))} − final {fmt(Math.round(c.x.fin.kg))}{I.dn >= hoy() ? ' (el de hoy: el mes no ha terminado)' : ''}</div>
        {fila('Apuntado en las hojas', c.con)}
        {Object.keys(c.ajuM).filter((k) => Math.round(c.ajuM[k])).map((k) => <div key={k}>{fila(`Ajustes de recuento · ${AJ_MOT[k] || k}`, -c.ajuM[k], true)}</div>)}
        {Math.round(c.arr) !== 0 && fila(`Diferencia de arranque (la app empezó con ${fmt(Math.abs(Math.round(c.arr)))} kg ${c.arr > 0 ? 'más' : 'menos'})`, -c.arr, true)}
      </div>)}
    </section>
  );
}

const COLS: ['ini' | 'ent' | 'con' | 'fin', string][] = [['ini', 'Inicio'], ['ent', 'Entradas'], ['con', 'Consumo'], ['fin', 'Final']];
function Fabrica({ D, I, recargar }: { D: DatosColadas; I: InformeMes; recargar: () => void }) {
  const { puede } = useSesion();
  const F = D.fab[I.m] || {};
  const [ed, setEd] = useState<Record<string, Record<string, string>>>({});
  if (!I.filas.length) return null;
  const app = (x: InformeMes['filas'][number]) => ({ ini: x.ini.kg, ent: x.ent.kg, con: x.conTot.kg, fin: x.fin.kg, aju: x.aju.kg });
  const num = (v: string) => { let t = v.replace(/\s|kg/gi, ''); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, ''); const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : null; };
  async function guardar() {
    const G = { ...F };
    for (const x of I.filas) { const kk = key(x.nave, x.mat); if (!ed[kk]) continue; const o: Record<string, number> = { ...(G[kk] || {}) };
      for (const [k] of COLS) { if (!(k in ed[kk])) continue; const s = ed[kk][k].trim(); if (s === '') { delete o[k]; continue; } const n = num(s); if (n == null) return aviso(`Número no válido en ${nomLinea(D, x)}`); o[k] = n; }
      if (Object.keys(o).length) G[kk] = o; else delete G[kk]; }
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'fab', p_valor: { ...D.fab, [I.m]: G } });
    if (error) return aviso('No se pudo guardar');
    aviso('Cifras de la fábrica guardadas'); setEd({}); recargar();
  }
  const res = I.filas.map((x) => {
    const f = F[key(x.nave, x.mat)]; if (!f) return null; const a = app(x), d: Record<string, number | null> = {};
    COLS.forEach(([k]) => { d[k] = f[k] == null ? null : a[k] - f[k]!; });
    const tol = Math.max(50, (x.ini.kg + x.ent.kg) * 0.001), mal = (k: string) => d[k] != null && Math.abs(d[k]!) > tol, ex: string[] = [];
    if (mal('ini')) ex.push(`Empezáis de distinto stock (la app tiene ${fmt(Math.abs(d.ini!))} kg ${d.ini! > 0 ? 'más' : 'menos'}). Viene del cierre anterior: otro inventario u otra fecha. Esa diferencia se arrastra al final.`);
    if (mal('ent')) { const E = I.entradas.filter((e) => e.l && e.l.nave === x.nave && e.l.material === x.mat); ex.push(`Entradas distintas (${d.ent! > 0 ? '+' : '−'}${fmt(Math.abs(d.ent!))} kg). Comprueba los albaranes del mes: ${E.length ? E.map((e) => `${e.l.nombre || '?'} ${dmy(e.r.f)} ${fmt(e.kg)} kg${e.r.sa ? ' (estimado)' : ''}`).join(' · ') : 'no hay entradas en la app'}.`); }
    if (mal('con')) { const nh = huecos(D, I.d1, I.dn).reduce((s, dd) => s + dd.falta.filter((z) => !z.g && z.n === x.nave).length, 0);
      ex.push(`Consumo distinto (la app tiene ${fmt(Math.abs(d.con!))} kg ${d.con! > 0 ? 'más' : 'menos'}).${nh && d.con! < 0 ? ` Hay ${nh}${nh === 1 ? ' relevo' : ' relevos'} sin consumo apuntado en ${nombreNave(D, x.nave)}.` : ''}${Math.abs(Math.abs(d.con!) - Math.abs(a.aju)) <= tol && a.aju ? ` Coincide con los ajustes de recuento (${fmt(a.aju)} kg): puede que la fábrica los cuente como consumo.` : ''}`); }
    if (mal('fin')) { const esp = (d.ini || 0) + (d.ent || 0) - (d.con || 0);
      if (a.aju && Math.abs(d.fin! - a.aju - esp) <= tol && !mal('ini') && !mal('ent') && !mal('con')) ex.push(`La diferencia del final es justo la de los ajustes de recuento de la app (${a.aju > 0 ? '+' : ''}${fmt(a.aju)} kg): la fábrica no los tiene.`);
      else if (!mal('ini') && !mal('ent') && !mal('con')) ex.push(`Inicio, entradas y consumo coinciden pero el final no: revisa los ajustes (${a.aju > 0 ? '+' : ''}${fmt(a.aju)} kg en la app) y si la fábrica ha hecho otro recuento.`); }
    const ok = !COLS.some(([k]) => mal(k));
    return <div key={key(x.nave, x.mat)} className={'aviso-linea' + (ok ? ' ok' : '')}><b>{nomLinea(D, x)}{ok ? ': cuadra con la fábrica' : ': no cuadra'}</b>
      <div className="nota" style={{ margin: 0 }}>{COLS.filter(([k]) => d[k] != null).map(([k, t]) => `${t} ${Math.abs(d[k]!) <= tol ? 'igual' : `${d[k]! > 0 ? '+' : '−'}${fmt(Math.abs(d[k]!))} kg`}`).join(' · ')}</div>
      {ex.map((t, i) => <div key={i}>• {t}</div>)}</div>;
  });
  return (
    <details className="plegable tarjeta-seccion" open={Object.keys(F).length > 0}>
      <summary><b>Comparar con el cierre de la fábrica</b></summary>
      <p className="nota">Escribe los kilos del cierre que hacéis en la fábrica. La app dice en qué línea está la diferencia y por qué puede ser. Deja en blanco lo que no tengas.</p>
      <div className="tabla-scroll"><table className="tabla-inventario col-fab">
        <thead><tr><th>kg de la fábrica</th>{COLS.map(([k, t]) => <th key={k} className="num">{t}</th>)}</tr></thead>
        <tbody>{I.filas.map((x) => { const kk = key(x.nave, x.mat), a = app(x); return <tr key={kk}>{celdaLinea(D, x)}{COLS.map(([k, t]) => <td key={k} className="num" data-t={t}>
          <input className="num" inputMode="decimal" disabled={!puede('coladas.mes.cerrar')} aria-label={`${t} de la fábrica ${nomLinea(D, x)}`} value={ed[kk]?.[k] ?? (F[kk]?.[k] == null ? '' : String(F[kk]![k]))}
            onChange={(e) => setEd({ ...ed, [kk]: { ...(ed[kk] || {}), [k]: e.target.value } })} />
          <div className="nota" style={{ margin: 0 }}>app {fmt(a[k])}</div></td>)}</tr>; })}</tbody>
      </table></div>
      {puede('coladas.mes.cerrar') && <button type="button" className="boton" onClick={guardar}>Comparar</button>}
      {res}
    </details>
  );
}

// ---------- Excel del cierre ----------
export async function excelCierre(D: DatosColadas, I: InformeMes) {
  const r0 = (v: number) => Math.round(v || 0), tit = Mayus(nomMes(I.m));
  const cua = (x: InformeMes['filas'][number]) => (x.cua.ok ? '✓ Cuadra' : `No cuadra: ${x.cua.fa > 0 ? '+' : ''}${Math.round(x.cua.fa)} f / ${x.cua.kg > 0 ? '+' : ''}${fmt(x.cua.kg)} kg`);
  const codAl = (id: string) => D.aleaciones.find((a) => a.id === id)?.codigo ?? '';
  const res: Celda[][] = [[neg(`Cierre de ${tit}`)], [periodo(I)], [], [neg('ALUMINIO')],
    cab(['Nave', 'Aleación', `${labIni(I)} fardos`, 'kg', 'Entradas fardos', 'kg', 'Consumo fardos', 'kg', 'Ajustes fardos', 'kg', 'Final en nave fardos', 'kg', 'Final en externo fardos', 'kg', 'Stock final fardos', 'kg', 'Cuadre'])];
  I.filas.forEach((x) => res.push([nombreNave(D, x.nave), `${nombreAl(D, x.mat)} (${codAl(x.mat)})`, r0(x.ini.fa), r0(x.ini.kg), r0(x.ent.fa), r0(x.ent.kg), r0(x.con.fa), r0(x.con.kg), r0(x.aju.fa), r0(x.aju.kg),
    r0(x.fin.faN), r0(x.fin.kgN), r0(x.fin.faE), r0(x.fin.kgE), r0(x.fin.fa), r0(x.fin.kg), cua(x)]));
  D.aleaciones.forEach((a) => { const fs = I.filas.filter((x) => x.mat === a.id); if (!fs.length) return;
    const s = (g: 'ini' | 'ent' | 'con' | 'aju', k: 'fa' | 'kg') => fs.reduce((t, x) => t + x[g][k], 0), sf = (k: 'fa' | 'kg' | 'faN' | 'kgN' | 'faE' | 'kgE') => fs.reduce((t, x) => t + x.fin[k], 0);
    res.push([neg(`Total ${a.nombre}`), fs.map((x) => nombreNave(D, x.nave)).join(' + '), r0(s('ini', 'fa')), r0(s('ini', 'kg')), r0(s('ent', 'fa')), r0(s('ent', 'kg')), r0(s('con', 'fa')), r0(s('con', 'kg')),
      r0(s('aju', 'fa')), r0(s('aju', 'kg')), r0(sf('faN')), r0(sf('kgN')), r0(sf('faE')), r0(sf('kgE')), r0(sf('fa')), r0(sf('kg')), fs.every((x) => x.cua.ok) ? '✓ Cuadra' : 'No cuadra']); });
  res.push(['', 'Cuadre = inventario/stock inicial + entradas − consumo ± ajustes tiene que dar el stock final.']);
  const G = I.gran; res.push([], [neg('GRANALLA DE COBRE')], [I.arranque ? 'Inicial (arranque)' : 'Stock inicial', '', Math.round(G.ini * 10) / 10], ['+ Entradas', '', Math.round(G.ent * 10) / 10],
    ['− Consumo', '', Math.round(G.con * 10) / 10], ...Object.keys(G.nave).sort().map((n) => [`      ${nombreNave(D, n) || 'Sin nave'}`, '', Math.round(G.nave[n] * 10) / 10]),
    ['± Ajustes por recuento', '', Math.round(G.aj * 10) / 10], [neg('Stock final'), '', Math.round(G.fin * 10) / 10], ['Cuadre', '', G.ok ? '✓ Cuadra' : `No cuadra: ${f2(G.cua)} kg`]);
  const colad: Celda[][] = [[neg(`Inventario de coladas a ${dmyA(I.dn)}`)], [], cab(['Colada', 'Nave', 'Aleación', 'Ubicación', 'Proveedor', 'Albarán', 'Fecha entrada', 'Fardos', 'Kg'])];
  I.coladas.forEach(({ l, s, donde }) => colad.push([l.nombre, nombreNave(D, l.nave), nombreAl(D, l.material), donde === 'externo' ? 'Externo' : 'Nave', l.proveedor || '', l.albaran || '', dmyA(l.entrada), r0(s.fa), r0(s.kg)]));
  const V = D.precios.length ? valoracion(D, I) : null;
  if (V) {
    res.push([], [neg('VALORACIÓN (todo al precio del mes)')], ['', D.aleaciones.filter((a) => I.filas.some((x) => x.mat === a.id)).map((a) => `${a.nombre}: ${V.precio[a.id]?.v ? `${eurKg(V.precio[a.id].v)} €/kg` : 'SIN PRECIO'}${V.precio[a.id]?.fuente === 'entradas' ? ' (media de las entradas del mes)' : V.precio[a.id]?.fuente === 'tarifa' ? ' (media de la tarifa)' : ''}`).join('   ·   ')],
      cab(['Nave', 'Aleación', `${labIni(I)} (€)`, 'Entradas (€)', 'Consumo (€)', 'Ajustes (€)', 'Final en nave (€)', 'Final en externo (€)', 'Stock final (€)']));
    const e2 = (v: number) => Math.round(v * 100) / 100;
    D.aleaciones.forEach((a) => { const fs = V.filas.filter((f) => f.x.mat === a.id); if (!fs.length) return;
      fs.forEach((f) => res.push([nombreNave(D, f.x.nave), nombreAl(D, a.id), e2(f.ini), e2(f.ent), e2(f.con), e2(f.aju), e2(f.finN), e2(f.finE), e2(f.fin)]));
      const sm = (k: 'ini' | 'ent' | 'con' | 'aju' | 'finN' | 'finE' | 'fin') => e2(fs.reduce((t, f) => t + f[k], 0));
      res.push([neg(`Total ${a.nombre}`), fs.map((f) => nombreNave(D, f.x.nave)).join(' + '), sm('ini'), sm('ent'), sm('con'), sm('aju'), sm('finN'), sm('finE'), sm('fin')]); });
  }
  const ents: Celda[][] = [[neg(`Entradas de ${tit}`)], [], cab(['Fecha', 'Colada', 'Nave', 'Aleación', 'Descargado en', 'Proveedor', 'Albarán', 'Fardos', 'Kg', ...(V ? ['€/kg', 'Importe'] : [])])];
  const E = I.entradas.slice().sort((a, b) => a.r.f.localeCompare(b.r.f));
  if (!E.length) ents.push(['Sin entradas este mes']);
  E.forEach((x) => { const { r, l, kg, fa, h } = x, pr = V?.entradas.find((y) => y.e === x);
    ents.push([dmyA(r.f), l.nombre, nombreNave(D, l.nave), nombreAl(D, l.material), h ? 'Nave (antes de la app)' : l.donde === 'externo' ? 'Externo' : 'Nave', l.proveedor || '', l.albaran || r.a || '', r0(fa), r0(kg),
      ...(V ? [pr?.precio ? Math.round(pr.precio * 10) / 10000 : 'sin precio', pr?.precio ? Math.round(pr.importe * 100) / 100 : ''] : [])]); });
  const movs: Celda[][] = [cab(['Fecha', 'Tipo', 'Nave', 'Aleación', 'Relevo', 'Colada', 'Fardos', 'Kg', 'Nota'])];
  filtrados(D, { ...filtroVacio(), desde: I.d1, hasta: I.dn }).slice().reverse().forEach(({ r, i, kg, fa }) =>
    movs.push([dmyA(r.f), tipoTxt(r), nombreNave(D, i.nave), nombreAl(D, i.mat), nombreTurno(D, r.u), i.colada, fa, Math.round(kg * 100) / 100, `${r.h ? '[anterior al inventario] ' : ''}${r.n || ''}`]));
  const gran: Celda[][] = [[neg(`Granalla de cobre · ${tit}`)], [], cab(['Fecha', 'Relevo', 'Nave', 'Tipo', 'Entrada (kg)', 'Consumo (kg)', 'Ajuste (kg)', 'Queda (kg)', 'Nota'])];
  let sal = G.ini; const k1 = (v: number) => (v ? Math.round(v * 1000) / 1000 : null);
  gran.push(['', '', '', I.arranque ? 'Inicial (arranque)' : 'Stock inicial', null, null, null, k1(sal) || 0, '']);
  G.movs.forEach((r) => { const kg = r.kg ?? 0; sal += kg; gran.push([dmyA(r.f), nombreTurno(D, r.u), nombreNave(D, r.nv), r.aj ? 'Ajuste por recuento' : kg > 0 ? 'Entrada' : 'Consumo', !r.aj && kg > 0 ? k1(kg) : null, !r.aj && kg < 0 ? k1(-kg) : null, r.aj ? k1(kg) : null, Math.round(sal * 1000) / 1000, r.n || '']); });
  gran.push([neg('Total'), '', '', '', k1(G.ent) || 0, k1(G.con) || 0, k1(G.aj) || 0, Math.round(G.fin * 1000) / 1000, G.ok ? '✓ Cuadra con el stock final' : `No cuadra: ${f2(G.cua)} kg`]);
  return libro([
    { nombre: 'Resumen', filas: res, anchos: [22, 22, ...Array(14).fill(11), 26] },
    { nombre: 'Coladas a fin de mes', filas: colad, anchos: [30, 11, 12, 11, 16, 14, 13, 10, 12] },
    { nombre: 'Entradas del mes', filas: ents, anchos: [11, 28, 11, 12, 18, 16, 14, 10, 12] },
    { nombre: 'Movimientos', filas: movs, anchos: [11, 18, 10, 10, 9, 28, 8, 10, 30] },
    { nombre: 'Granalla de cobre', filas: gran, anchos: [11, 9, 9, 20, 13, 13, 12, 12, 50] },
  ]);
}

// ---------- movimientos ----------
function Movimientos({ D, f, setF, recargar }: { D: DatosColadas; f: Filtro; setF: (f: Filtro) => void; recargar: () => void }) {
  const rows = filtrados(D, f);
  const [apunte, setApunte] = useState<Mov | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const cons = rows.filter((x) => x.r.t === 'C' || (x.r.t === 'G' && !x.r.aj && x.kg < 0));
  const tKg = rows.reduce((a, x) => a + (x.r.t === 'C' || x.kg < 0 ? -Math.abs(x.kg) : Math.abs(x.kg)), 0);
  const cKg = cons.reduce((a, x) => a + Math.abs(x.kg), 0), cFa = cons.reduce((a, x) => a + x.fa, 0);
  const set = (k: keyof Filtro, v: string) => setF({ ...f, [k]: v });
  const rango = (k: string) => { const h = hoy(), p = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
    return k === 'hoy' ? [h, h] : k === 'ayer' ? [p(1), p(1)] : k === '7' ? [p(6), h] : k === 'mes' ? [`${mesDe(h)}-01`, h] : ['', '']; };
  const porRel: Record<string, { nave: string; turno: string; kg: number; fa: number; n: number }> = {};
  cons.forEach(({ r, i, kg, fa }) => { const k = `${i.nave}|${r.u || ''}`; porRel[k] ??= { nave: i.nave, turno: r.u || '', kg: 0, fa: 0, n: 0 }; porRel[k].kg += Math.abs(kg); porRel[k].fa += fa; porRel[k].n++; });
  const TI = (u: string) => D.turnos.findIndex((t) => t.id === u);
  const relArr = Object.values(porRel).sort((a, b) => nombreNave(D, a.nave).localeCompare(nombreNave(D, b.nave)) || TI(a.turno) - TI(b.turno));
  const sel = (lab: string, k: keyof Filtro, ops: [string, string][]) => <label className="campo"><span>{lab}</span><select value={f[k]} onChange={(e) => set(k, e.target.value)}>{ops.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  async function bajar() { await bajarArchivo(new Blob([csvDe(D, rows)], { type: 'text/csv' }), `consumos${f.desde ? `-${f.desde}` : ''}${f.hasta ? `-a-${f.hasta}` : ''}.csv`); }
  return (
    <>
      <section className="tarjeta-seccion" aria-label="Consultar movimientos">
        <div className="botones-eleccion">{[['hoy', 'Hoy'], ['ayer', 'Ayer'], ['7', '7 días'], ['mes', 'Este mes'], ['', 'Todo']].map(([k, t]) =>
          <button key={k} type="button" className="boton sec peq" onClick={() => { const [a, b] = rango(k); setF({ ...f, desde: a, hasta: b }); }}>{t}</button>)}</div>
        <div className="fila-campos">
          <label className="campo"><span>Desde</span><input type="date" value={f.desde} onChange={(e) => set('desde', e.target.value)} /></label>
          <label className="campo"><span>Hasta</span><input type="date" value={f.hasta} onChange={(e) => set('hasta', e.target.value)} /></label>
        </div>
        <div className="fila-campos">
          {sel('Tipo', 'tipo', [['', 'Todos'], ['C', 'Consumo'], ['E', 'Entrada'], ['G', 'Granalla de cobre'], ['A', 'Ajuste']])}
          {sel('Nave', 'nave', [['', 'Todas'], ...D.naves.map((n) => [n.id, n.nombre] as [string, string])])}
          {sel('Aleación', 'mat', [['', 'Todas'], ...D.aleaciones.map((a) => [a.id, a.nombre] as [string, string])])}
          {sel('Relevo', 'turno', [['', 'Todos'], ...D.turnos.map((t) => [t.id, t.nombre] as [string, string])])}
        </div>
        <label className="campo"><span>Buscar colada, albarán o nota</span><input value={f.texto} placeholder="C25073…" onChange={(e) => set('texto', e.target.value)} /></label>
        <div className="tabla-scroll"><table className="tabla-inventario"><tbody>
          <tr><td>Apuntes</td><td className="num">{fmt(rows.length)}</td></tr>
          <tr><td>Consumido</td><td className="num">{fmt(cKg)} kg · {fmt(cFa)} fardos</td></tr>
          <tr><td>Saldo del periodo</td><td className="num">{tKg >= 0 ? '+' : '−'}{fmt(Math.abs(tKg))} kg</td></tr>
        </tbody></table></div>
        <div className="botones-eleccion"><button type="button" className="boton sec" onClick={bajar}>Descargar para Excel</button><button type="button" className="boton sec" onClick={() => setF(filtroVacio())}>Limpiar filtros</button></div>
      </section>
      {relArr.length > 0 && <section className="tarjeta-seccion" aria-label="Consumo por nave y relevo"><h3>Consumo por nave y relevo</h3>
        <div className="tabla-scroll"><table className="tabla-inventario"><thead><tr><th>Nave</th><th>Relevo</th><th className="num">Apuntes</th><th className="num">Fardos</th><th className="num">Kg</th></tr></thead>
          <tbody>{relArr.map((x) => <tr key={x.nave + x.turno}><td>{nombreNave(D, x.nave) || '—'}</td><td>{nombreTurno(D, x.turno) || 'Sin relevo'}</td><td className="num">{fmt(x.n)}</td><td className="num">{fmt(x.fa)}</td><td className="num">{fmt(x.kg)}</td></tr>)}</tbody></table></div></section>}
      <section className="tarjeta-seccion" aria-label="Detalle">
        <div className="col-hd"><h3>Detalle</h3><span className="nota" style={{ margin: 0 }}>{rows.length > 300 ? `mostrando 300 de ${fmt(rows.length)}` : `${fmt(rows.length)} apuntes`}</span></div>
        {rows.length ? <div className="tabla-scroll"><table className="tabla-inventario col-det-mov">
          <thead><tr><th>Fecha</th><th>Tipo</th><th>Colada</th><th>Relevo</th><th className="num">Kg</th><th className="num">Fardos</th></tr></thead>
          <tbody>{rows.slice(0, 300).map(({ r, i, kg, fa }) => <tr key={r.i}>
            <td className="num">{dmy(r.f)}</td>
            <td>{tipoTxt(r)}{r.h ? <div className="nota" style={{ margin: 0 }}>histórico</div> : <div><button type="button" className="boton-texto" onClick={() => setApunte(r)}>{r.t === 'T' ? 'Borrar…' : 'Editar'}</button></div>}</td>
            <td><span className="col-dot" style={{ background: i.mat ? colorAl(D, i.mat) : GRANALLA }} /> {(r.o || r.d) && i.colada ? <button type="button" className="enlace" onClick={() => setFicha((r.o || r.d)!)}>{i.colada}</button> : i.colada || '—'}<div className="nota" style={{ margin: 0 }}>{[nombreNave(D, i.nave), r.a || ''].filter(Boolean).join(' · ')}</div>
              {r.ft && <FotoAlbaran ft={r.ft} nombre={i.colada} />}</td>
            <td className="nota">{nombreTurno(D, r.u) || '—'}</td>
            <td className="num">{r.t === 'T' ? '' : r.t === 'C' || kg < 0 ? '−' : '+'}{fmt(Math.abs(kg))}</td>
            <td className="num">{fa ? fmt(fa) : '—'}</td></tr>)}</tbody></table></div> : <p className="vacio">Ningún apunte con esos filtros.</p>}
      </section>
      {apunte && <EditarApunte D={D} r={apunte} alCerrar={() => setApunte(null)} alGuardar={() => { setApunte(null); recargar(); }} />}
      {ficha && <FichaColada D={D} id={ficha} alCerrar={() => setFicha(null)} recargar={recargar} abrir={setFicha} />}
    </>
  );
}

// ---------- ficha del mes (para la auditoría) ----------
function FichaMes({ D, m, recargar, alCierre }: { D: DatosColadas; m: string; recargar: () => void; alCierre: () => void }) {
  const { puede } = useSesion();
  const I = useMemo(() => informeMes(D, m), [D, m]), Sf = I.Sf;
  const lote = (id?: string | null) => D.lotes.find((x) => x.id === id);
  const ms = D.movs.filter((r) => !r.h && r.f && r.f >= I.d1 && r.f <= I.dn);
  const C = D.cerradoInfo[m];
  const sec = (t: string, sub: string, body: React.ReactNode) => <section className="tarjeta-seccion" aria-label={t}><div className="col-hd"><h3>{t}</h3>{sub && <span className="nota" style={{ margin: 0 }}>{sub}</span>}</div>{body}</section>;
  const T = (cabs: string[], filas: React.ReactNode[][], der: number[], pie?: (string | number)[]) => <div className="tabla-scroll"><table className="tabla-inventario col-mes">
    <thead><tr>{cabs.map((t, i) => <th key={i} className={der.includes(i) ? 'num' : ''}>{t}</th>)}</tr></thead>
    <tbody>{filas.map((f, j) => <tr key={j}>{f.map((v, i) => <td key={i} data-t={i ? cabs[i] : undefined} className={der.includes(i) ? 'num' : ''}>{v ?? '—'}</td>)}</tr>)}</tbody>
    {pie && <tfoot><tr>{pie.map((v, i) => <td key={i} data-t={i && v !== '' ? cabs[i] : undefined} className={der.includes(i) ? 'num' : ''} style={{ fontWeight: 700 }}>{v}</td>)}</tr></tfoot>}</table></div>;
  const sg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(Math.round(v)))}`;
  async function bajar() { try { await bajarArchivo(await excelCierre(D, I), `colada-${m}.xlsx`); aviso(`Excel de ${nomMes(m)} descargado`); } catch { aviso('No se pudo generar el archivo'); } }
  const E = I.entradas.filter((x) => !x.h).sort((a, b) => a.r.f.localeCompare(b.r.f));
  const porProv: Record<string, { n: number; fa: number; kg: number }> = {};
  E.forEach((x) => { const p = x.l.proveedor || 'Sin proveedor'; porProv[p] ??= { n: 0, fa: 0, kg: 0 }; porProv[p].n++; porProv[p].fa += x.fa; porProv[p].kg += x.kg; });
  const CM = ms.filter((r) => r.t === 'C'), dias: Record<string, Record<string, { fa: number; kg: number }>> = {};
  CM.forEach((r) => { const l = lote(r.o); if (!l) return; const d = (dias[r.f] ??= {}); const k = `${key(l.nave, l.material)}|${r.u}`; d[k] ??= { fa: 0, kg: 0 }; d[k].fa += Math.abs(r.fa || 0); d[k].kg += Math.abs(kgAp(r, Sf) || 0); });
  const cols = I.filas.flatMap((x) => D.turnos.map((t) => [key(x.nave, x.mat), t.id, x] as const)).filter(([k, u]) => Object.values(dias).some((d) => d[`${k}|${u}`]));
  const H = huecos(D, I.d1, I.dn < hoy() ? I.dn : hoy()), nH = H.reduce((a, d) => a + d.falta.length, 0);
  const TR = ms.filter((r) => r.t === 'T').sort((a, b) => a.f.localeCompare(b.f));
  const AJ = ms.filter((r) => r.t === 'A').sort((a, b) => a.f.localeCompare(b.f));
  const netoAj = AJ.reduce((a, r) => a + (r.d ? 1 : -1) * Math.abs(kgAp(r, Sf) || 0), 0);
  return (
    <>
      <section className="tarjeta-seccion col-fila">
        <div><h3 style={{ margin: 0 }}>{Mayus(nomMes(m))}</h3><div className="nota" style={{ margin: 0 }}>Todo lo de este mes en una página: para revisar o enseñar en la auditoría.</div></div>
        <span className="botones-eleccion"><button type="button" className="boton" onClick={bajar}>Descargar Excel del mes</button>{mesesConApuntes(D).includes(m) && <button type="button" className="boton sec" onClick={alCierre}>Ir al cierre</button>}</span>
      </section>
      {sec(`Resumen de ${nomMes(m)}`, I.todoOk ? '✓ cuadra' : 'hay descuadres', <>
        <p className="nota">Del {dmyA(I.d1)} al {dmyA(I.dn)}. {C ? `🔒 Mes cerrado el ${dmyA(C.ts.slice(0, 10))}${C.por ? ` por ${C.por}` : ''}: estos datos ya no se pueden cambiar.` : 'Mes sin cerrar: los datos todavía se pueden corregir.'}</p>
        {T(['Nave y aleación', 'Inicio', '+ Entradas', '− Consumo', '± Ajustes', '= Final', 'Cuadre'], I.filas.map((x) => [nomLinea(D, x), `${fmt(x.ini.kg)} kg`, `${fmt(x.ent.kg)} kg`, `${fmt(x.conTot.kg)} kg`, `${sg(x.aju.kg)} kg`, `${fmt(x.fin.kg)} kg`,
          <span className={x.cua.ok ? PILL.ok : PILL.bad}>{x.cua.ok ? '✓' : `${fmt(x.cua.kg)} kg`}</span>]), [1, 2, 3, 4, 5])}
        {T(['Nave y aleación', 'Fardos inicio', '+ Entradas', '− Consumo', '± Ajustes', '= Final'], I.filas.map((x) => [nomLinea(D, x), fmt(x.ini.fa), fmt(x.ent.fa), fmt(x.conTot.fa), `${x.aju.fa > 0 ? '+' : ''}${fmt(x.aju.fa)}`, fmt(x.fin.fa)]), [1, 2, 3, 4, 5])}
      </>)}
      {sec('Camiones que entraron', `${E.length}${E.length === 1 ? ' camión' : ' camiones'} · ${fmt(E.reduce((a, x) => a + x.kg, 0))} kg`, E.length ? <>
        {T(['Día', 'Proveedor', 'Pedido', 'Colada', 'Albarán', 'Nave', 'Descarga', 'Fardos', 'Kg albarán', 'Kg báscula', 'Foto'], E.map((x) => { const kb = typeof x.r.kb === 'number' ? x.r.kb : null, l = x.l as { id: string; nave: string; nombre: string } & typeof x.l;
          return [dmyA(x.r.f), x.l.proveedor || '—', pedidoDe(D, mesDe(x.r.f), x.l.proveedor_id ?? x.r.p) || '—', x.l.nombre || '—', x.r.a || x.l.albaran || (x.r.sa ? 'sin albarán' : '—'), nombreNave(D, x.l.nave), !x.h && dondeEn(D, l as unknown as Lote, x.r.f) === 'externo' ? 'Almacén externo' : 'En la nave',
            fmt(x.fa), `${fmt(x.kg)}${x.r.extra?.ke || x.r.sa ? ' (estimado)' : ''}`, kb == null ? '—' : `${fmt(kb)}${Math.abs(kb - x.kg) > Math.max(50, x.kg * 0.005) ? ` (${kb > x.kg ? '+' : '−'}${fmt(Math.abs(kb - x.kg))})` : ''}`,
            x.r.ft ? <FotoAlbaran ft={x.r.ft} nombre={x.l.nombre} /> : '—']; }), [7, 8, 9], ['Total', '', '', '', '', '', '', fmt(E.reduce((a, x) => a + x.fa, 0)), fmt(E.reduce((a, x) => a + x.kg, 0)), '', ''])}
        {T(['Proveedor', 'Nº pedido', 'Camiones', 'Fardos', 'Kg'], Object.entries(porProv).sort((a, b) => b[1].kg - a[1].kg).map(([p, o]) => [p, pedidoDe(D, m, D.proveedores.find((x) => x.nombre === p)?.id) || '—', fmt(o.n), fmt(o.fa), fmt(o.kg)]), [2, 3, 4])}
      </> : <p className="vacio">Este mes no entró ningún camión.</p>)}
      {sec('Consumo por día y relevo', `${fmt(CM.reduce((a, r) => a + Math.abs(kgAp(r, Sf) || 0), 0))} kg · ${fmt(CM.reduce((a, r) => a + Math.abs(r.fa || 0), 0))} fardos`, <>
        {nH > 0 && <p className="aviso-linea">{nH}{nH === 1 ? ' relevo sin consumo apuntado' : ' relevos sin consumo apuntado'} este mes.</p>}
        {Object.keys(dias).length ? T(['Día', ...cols.map(([, u, x]) => `${nomLinea(D, x)} · ${nombreTurno(D, u).toLowerCase()}`), 'Total día'],
          Object.keys(dias).sort().map((d) => [`${dmy(d)} ${diaSem(d)}`, ...cols.map(([k, u]) => { const o = dias[d][`${k}|${u}`]; return o ? `${o.fa} f · ${fmt(o.kg)}` : '—'; }), `${fmt(Object.values(dias[d]).reduce((a, o) => a + o.kg, 0))} kg`]),
          cols.map((_, i) => i + 1).concat([cols.length + 1])) : <p className="vacio">Sin consumo apuntado este mes.</p>}
      </>)}
      {TR.length > 0 && sec('Subidas del almacén externo', `${TR.length}${TR.length === 1 ? ' subida' : ' subidas'}`, <>
        {T(['Día', 'Colada', 'Nave', 'Fardos', 'Kg', 'Nota'], TR.map((r) => { const l = lote(r.d || r.o); const fa = r.o === r.d ? +(String(r.n || '').match(/(\d+) fardos/) || [])[1] || null : Math.abs(r.fa || 0);
          return [dmyA(r.f), l?.nombre || '—', nombreNave(D, l?.nave) || '—', fa == null ? 'todas' : fmt(fa), typeof r.kg === 'number' ? fmt(Math.abs(r.kg)) : '—', r.n || '']; }), [3, 4])}
        <p className="nota">Son traslados dentro de la empresa: no son material nuevo ni cambian el stock total.</p></>)}
      {sec('Ajustes de recuento', AJ.length ? `${AJ.length}${AJ.length === 1 ? ' ajuste' : ' ajustes'} · neto ${sg(netoAj)} kg` : 'ninguno', AJ.length
        ? T(['Día', 'Colada', 'Nave', 'Fardos', 'Kg', 'Motivo', 'Nota'], AJ.map((r) => { const l = lote(r.o || r.d), s = r.d ? '+' : '−';
          return [dmyA(r.f), l?.nombre || '—', l ? nomLinea(D, { nave: l.nave, mat: l.material }) : '—', `${s}${fmt(Math.abs(r.fa || 0))}`, `${s}${fmt(Math.abs(kgAp(r, Sf) || 0))}`, AJ_MOT[String(r.extra?.mot || 'sin')] || 'Sin motivo', r.n || '']; }), [3, 4])
        : <p className="vacio">Este mes no hubo ajustes: todo lo contado coincidía.</p>)}
      {sec('Coladas al final del mes', `${I.coladas.length} coladas · ${fmt(I.coladas.reduce((a, x) => a + x.s.kg, 0))} kg`, I.coladas.length
        ? T(['Colada', 'Nave y aleación', 'Dónde', 'Entró', 'Proveedor', 'Fardos', 'Kg'], I.coladas.map((x) => [x.l.nombre, nomLinea(D, { nave: x.l.nave, mat: x.l.material }), x.donde === 'externo' ? 'Externo' : 'Nave', dmyA(x.l.entrada), x.l.proveedor || '—', fmt(x.s.fa), fmt(x.s.kg)]),
          [5, 6], ['Total', '', '', '', '', fmt(I.coladas.reduce((a, x) => a + x.s.fa, 0)), fmt(I.coladas.reduce((a, x) => a + x.s.kg, 0))])
        : <p className="vacio">No quedaba ninguna colada.</p>)}
      <IncidMes D={D} m={m} recargar={recargar} />
      {puede('coladas.historial.ver') && <RegistroMes D={D} m={m} />}
      <Arrastre D={D} I={I} />
      <Fabrica D={D} I={I} recargar={recargar} />
    </>
  );
}
