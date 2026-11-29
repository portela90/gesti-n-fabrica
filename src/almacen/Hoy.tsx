// Almacén → Hoy: «lo urgente», una línea por aviso que lleva a su sitio; lo apuntado hoy y este mes, plegados detrás de «Más…»
// (repaso con Cristian del 22/11: sin las cuatro cifras, que repetían lo mismo). Los avisos de pistones, ejes, aceites y averías llegan con sus trozos (2 a 4).
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { Icono, ICONOS } from '../componentes/basicos';
import { alm, avisa, cantPedir, enEnvases, fCorta, fmt, hoy, llegaEl, MESES, nivel, nombreDe, almCorto, signo, TIPOS, type Catalogo } from './datos';
import { paraBajar, prevision } from './reponer';
import { FormMovimiento, type Inicial } from './Movimientos';
import { usePistones } from './Pistones';
import { useEjes } from './Ejes';
import { avisosEjes } from './ejes';
import { avisosAceites, useAceites } from './Aceites';
import { TarjetaRonda } from './Ronda';
import { useAverias } from './Averias';
import { limpiezaPorRevisar } from './averias';
import { useAprobaciones } from './Aprobaciones';
import { porComprobar, useAcciones } from './Investigar';
import { cargarContenedores, confContenedores, paraTaller, puestosRetirar, sinRepuesto, type DatosCont } from './contenedores';
import { estadoUsados, pendientesSap, urgeRecuperar } from './pistones';

interface Aviso { clave: string; nivel: 'bad' | 'warn' | 'info'; texto: string; detalle?: string; boton: string; accion: () => void }

const OCULTOS = 'gf-almacen-avisos-ocultos';
const leerOcultos = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(OCULTOS) ?? '{}'); } catch { return {}; } };

export function Hoy({ c, recargar, ir }: { c: Catalogo; recargar: () => void; ir: (r: string) => void }) {
  const { empresa, puede } = useSesion();
  const h = hoy();
  const [mov, setMov] = useState<Inicial | null>(null);
  const [todos, setTodos] = useState(false);
  const [ocultos, setOcultos] = useState(leerOcultos);
  const [notas, setNotas] = useState(0);
  const apunta = puede('almacen.movimiento.apuntar');
  const { P } = usePistones(c);
  const { D: DE } = useEjes(c);
  const { D: DA } = useAceites(c);
  const { A: AV } = useAverias(c);
  const { L: AP } = useAprobaciones(c, true);
  const { L: AC } = useAcciones(c);
  const [DC, setDC] = useState<DatosCont | null>(null);
  useEffect(() => { cargarContenedores(empresa!.id).then(setDC).catch(() => setDC(null)); }, [empresa, c]);
  useEffect(() => {
    if (!apunta) return;
    alm().from('notas').select('id').eq('empresa_id', empresa!.id).then(({ data }) => setNotas((data ?? []).length));
  }, [empresa, apunta]);

  const vivos = c.articulos.filter((a) => !a.baja);
  const pedir = vivos.filter((a) => ['bad', 'warn'].includes(nivel(c, a)) && !c.fichas.get(a.id)?.pedido_en && avisa(c, a.id));   // los no críticos, sin aviso
  const bajoMin = pedir.filter((a) => nivel(c, a) === 'bad');
  const bajar = paraBajar(c, h);
  const nBajar = new Set(bajar.map((f) => f.articulo_id)).size;
  const negativos: { art: string; alm: string; n: number }[] = [];
  c.stock.forEach((m, art) => m.forEach((n, a) => { if (n < -1e-9 && vivos.some((x) => x.id === art)) negativos.push({ art, alm: a, n }); }));
  const retrasados = vivos.filter((a) => { const l = llegaEl(c, a); return c.fichas.get(a.id)?.pedido_en && l && l < h; });
  const previstos = vivos.filter((a) => !c.fichas.get(a.id)?.pedido_en && (prevision(c, a, h)?.pedir ?? 0) > 0);
  const naves = [...new Set(bajar.map((f) => almCorto(c, f.almacen_id)))];

  const avisos: Aviso[] = [
    ...(pedir.length ? [{ clave: 'pedir', nivel: bajoMin.length ? 'bad' : 'warn', texto: `${pedir.length} artículo${pedir.length > 1 ? 's' : ''} para pedir${bajoMin.length ? ` (${bajoMin.length} bajo mínimo)` : ''}`,
      detalle: pedir.slice(0, 4).map((a) => `${a.nombre} (${enEnvases(c, a, cantPedir(c, a)).texto})`).join(' · ') + (pedir.length > 4 ? '…' : ''), boton: 'Ver en Stock', accion: () => ir('/m/almacen/stock') }] as Aviso[] : []),
    ...(negativos.length ? [{ clave: 'negativos', nivel: 'bad', texto: `${negativos.length} artículo${negativos.length > 1 ? 's' : ''} no cuadra${negativos.length > 1 ? 'n' : ''} (sale en negativo)`,
      detalle: negativos.slice(0, 4).map((x) => `${nombreDe(c.articulos, x.art)} en ${almCorto(c, x.alm)}: ${fmt(x.n)}`).join(' · '), boton: 'Contar',
      accion: () => setMov({ tipo: 'ajuste', articulo_id: negativos[0].art, almacen_id: negativos[0].alm }) }] as Aviso[] : []),
    ...(retrasados.length ? [{ clave: 'retrasados', nivel: 'warn', texto: `${retrasados.length} pedido${retrasados.length > 1 ? 's' : ''} retrasado${retrasados.length > 1 ? 's' : ''}`,
      detalle: retrasados.map((a) => `${a.nombre} (llegaba el ${fCorta(llegaEl(c, a))})`).join(' · '), boton: 'Ver pedidos', accion: () => ir('/m/almacen/stock') }] as Aviso[] : []),
    ...(nBajar ? [{ clave: 'bajar', nivel: 'warn', texto: `Bajar ${nBajar} artículo${nBajar > 1 ? 's' : ''} a planta`, detalle: `A ${naves.join(', ')}`, boton: 'Reponer', accion: () => ir('/m/almacen/reponer') }] as Aviso[] : []),
    ...(previstos.length ? [{ clave: 'previsto-' + h.slice(0, 7), nivel: 'info', texto: `Pedido previsto hasta fin del mes que viene: ${previstos.length} artículo${previstos.length > 1 ? 's' : ''}`,
      boton: 'Ver previsión', accion: () => ir('/m/almacen/prevision') }] as Aviso[] : []),
    ...(notas ? [{ clave: 'notas-' + h, nivel: 'info', texto: `${notas} nota${notas > 1 ? 's' : ''} sin procesar en Apuntar`, boton: 'Apuntar', accion: () => ir('/m/almacen/apuntar') }] as Aviso[] : []),
  ];
  // pistones: lo que falta pasar a SAP (a quien lo lleva) y «urge recuperar»
  if (P) {
    const pend = pendientesSap(c, P);
    if (pend.total && puede('almacen.sap.apuntar')) avisos.push({ clave: 'sap', nivel: 'warn', texto: `${pend.total} ${pend.total > 1 ? 'pistones' : 'pistón'} sin pasar a SAP`, boton: 'Pistones', accion: () => ir('/m/almacen/pistones') });
    const E = estadoUsados(c, P);
    if (E) urgeRecuperar(c, P, E).forEach((u) => avisos.push({ clave: 'urge-' + u.d, nivel: 'bad', texto: `Urge recuperar: falta ${u.d} y hay usados de ${u.fuentes.map((f) => f.d).join(', ')}`,
      boton: 'Pistones', accion: () => ir('/m/almacen/pistones') }));
  }
  // ejes: cuarentena sin número, preparados sin enviar, llegados por revisar, pedir al taller, pedidos con retraso
  if (DE) {
    const A = avisosEjes(DE), ir_ = () => ir('/m/almacen/ejes');
    if (A.sinNumero) avisos.push({ clave: 'ejes-cuar', nivel: 'bad', texto: `${A.sinNumero} eje${A.sinNumero > 1 ? 's' : ''} en cuarentena sin número`, boton: 'Ejes', accion: ir_ });
    if (A.pedir) avisos.push({ clave: 'ejes-pedir', nivel: A.bajo ? 'bad' : 'warn', texto: `Pedir ${A.pedir} eje${A.pedir > 1 ? 's' : ''} al taller`, boton: 'Ejes', accion: ir_ });
    if (A.preparados) avisos.push({ clave: 'ejes-prep', nivel: 'warn', texto: `${A.preparados} eje${A.preparados > 1 ? 's' : ''} preparado${A.preparados > 1 ? 's' : ''} sin enviar`, boton: 'Ejes', accion: ir_ });
    if (A.revisar) avisos.push({ clave: 'ejes-rev', nivel: 'warn', texto: `${A.revisar} eje${A.revisar > 1 ? 's' : ''} llegado${A.revisar > 1 ? 's' : ''} del taller por revisar`, boton: 'Ejes', accion: ir_ });
    if (A.retrasados) avisos.push({ clave: 'ejes-retr', nivel: 'warn', texto: `${A.retrasados} eje${A.retrasados > 1 ? 's' : ''} pedido${A.retrasados > 1 ? 's' : ''} al taller con retraso`, boton: 'Ejes', accion: ir_ });
  }
  // contenedores: puestos con la pegatina de retirar, para mandar al taller y tipos sin repuesto
  if (DC) {
    const cc = confContenedores(c), ir_ = () => ir('/m/almacen/contenedores');
    const PR = puestosRetirar(cc, DC), PT = paraTaller(cc, DC), SR = sinRepuesto(cc, DC);
    if (PR.length) avisos.push({ clave: 'cont-roja', nivel: 'bad', texto: `${PR.length} contenedor${PR.length > 1 ? 'es' : ''} con pegatina ${cc.pegatina_retirar} puesto${PR.length > 1 ? 's' : ''}: cambiar`,
      detalle: PR.map((k) => k.codigo).join(', '), boton: 'Contenedores', accion: ir_ });
    if (PT.length) avisos.push({ clave: 'cont-taller', nivel: 'warn', texto: `${PT.length} contenedor${PT.length > 1 ? 'es' : ''} para mandar al taller a ampliar`, detalle: PT.map((k) => k.codigo).join(', '), boton: 'Contenedores', accion: ir_ });
    if (SR.length) avisos.push({ clave: 'cont-sin', nivel: 'warn', texto: `Contenedores sin repuesto: ${SR.join(', ')}`, boton: 'Contenedores', accion: ir_ });
  }
  // aceites y contadores: lecturas que faltan, raras, desfases de los GRG y del depósito
  if (DA) avisosAceites(c, DA, h).forEach((a, i) => avisos.push({ clave: `aceites-${i}`, nivel: a.nivel, texto: a.texto, boton: 'Aceites', accion: () => ir('/m/almacen/aceites') }));
  // averías: las de Limpieza por revisar y las que no tienen causa
  if (AV) {
    const LR = limpiezaPorRevisar(c, AV), sc = AV.averias.filter((a) => !a.causa && a.fecha < h).length;
    if (LR.length && apunta) avisos.push({ clave: 'aver-limp', nivel: 'warn', texto: `${LR.length} cambio${LR.length > 1 ? 's' : ''} de horno de Limpieza por revisar (¿es avería?)`, boton: 'Averías', accion: () => ir('/m/almacen/averias') });
    if (sc) avisos.push({ clave: `aver-causa-${h}`, nivel: 'info', texto: `${sc} avería${sc > 1 ? 's' : ''} sin causa`, boton: 'Averías', accion: () => ir('/m/almacen/averias') });
  }
  // aprobaciones: lo pendiente, para quien da el visto bueno; lo rechazado, para todos
  if (AP) {
    const np = AP.filter((x) => !x.estado).length, nr = AP.filter((x) => x.estado === 'no').length, ir_ = () => ir('/m/almacen/aprobaciones');
    if (np && puede('almacen.aprobacion.dar')) avisos.push({ clave: 'aprob-pend', nivel: 'warn', texto: `${np} apunte${np > 1 ? 's' : ''} por aprobar`, boton: 'Por aprobar', accion: ir_ });
    if (nr) avisos.push({ clave: 'aprob-no', nivel: 'bad', texto: `${nr} apunte${nr > 1 ? 's' : ''} rechazado${nr > 1 ? 's' : ''}: hay que corregir`, boton: 'Por aprobar', accion: ir_ });
  }
  // acciones apuntadas al investigar: las que ya toca comprobar si han funcionado
  if (AC) { const n = porComprobar(AC, h).length;
    if (n) avisos.push({ clave: 'acc-comprobar', nivel: 'warn', texto: `${n} ${n === 1 ? 'acción' : 'acciones'} para comprobar si ha${n === 1 ? '' : 'n'} funcionado`, boton: 'Investigar', accion: () => ir('/m/almacen/investigar') }); }
  const orden = { bad: 0, warn: 1, info: 2 };
  const visibles = avisos.filter((a) => !(a.nivel === 'info' && ocultos[a.clave])).sort((a, b) => orden[a.nivel] - orden[b.nivel]);
  const nOcultos = avisos.length - visibles.length;
  const tope = typeof matchMedia !== 'undefined' && matchMedia('(min-width: 900px)').matches ? 6 : 4;
  const ocultar = (k: string) => { const o = { ...ocultos, [k]: h }; setOcultos(o); try { localStorage.setItem(OCULTOS, JSON.stringify(o)); } catch { /* sin almacenamiento */ } };
  const mostrarOcultos = () => { setOcultos({}); try { localStorage.removeItem(OCULTOS); } catch { /* */ } };

  const deHoy = c.movs.filter((m) => m.fecha === h && (m.tipo === 'entrada' || m.tipo === 'salida')).slice().reverse();
  const mes = h.slice(0, 7);
  const delMes = c.movs.filter((m) => m.fecha.startsWith(mes));

  return (
    <>
      {apunta && <TarjetaRonda c={c} ir={ir} />}
      <section aria-label="Lo urgente">
        <h2 className="titulo-ir">Lo urgente <small className="suave">· {new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</small></h2>
        {!visibles.length ? <div className="vacio"><p>Todo en orden. No hay nada urgente.</p></div> : (
          <div className="lista">{visibles.slice(0, todos ? undefined : tope).map((a) => (
            <div key={a.clave} className={'linea-aviso aviso-' + a.nivel}>
              <button type="button" className="linea-aviso-ir" title={a.detalle} onClick={a.accion}><span>{a.texto}</span><span className="fila-flecha" aria-hidden="true">›</span></button>
              {a.nivel === 'info' && <button type="button" className="linea-aviso-x" aria-label={`Ocultar: ${a.texto}`} onClick={() => ocultar(a.clave)}><Icono d={ICONOS.cerrar} tam={16} /></button>}
            </div>))}</div>)}
        {visibles.length > tope && <button type="button" className="enlace" onClick={() => setTodos((x) => !x)}>{todos ? 'Ver menos' : `Ver ${visibles.length - tope} avisos más`}</button>}
        {nOcultos > 0 && <p className="nota"><button type="button" className="enlace" onClick={mostrarOcultos}>Ver {nOcultos} aviso{nOcultos > 1 ? 's' : ''} oculto{nOcultos > 1 ? 's' : ''}</button></p>}
      </section>

      {/* «Apuntado hoy» y «Este mes», plegados (decidido por Cristian el 22/11: la pantalla, solo con lo urgente) */}
      <details className="mas-hoy">
        <summary>Más… (apuntado hoy y este mes)</summary>
        <section aria-label="Apuntado hoy">
          <h2 className="titulo-ir">Apuntado hoy ({deHoy.length}) {apunta && <button type="button" className="boton sec peq" onClick={() => ir('/m/almacen/apuntar')}>+ Apuntar</button>}</h2>
          {deHoy.length ? <ul className="lista-simple">{deHoy.slice(0, 12).map((m) => (
            <li key={m.id}>{TIPOS[m.tipo]} <b>{(signo(m) > 0 ? '+' : '') + fmt(signo(m))}</b> {nombreDe(c.articulos, m.articulo_id)} · {almCorto(c, m.almacen_id)}</li>))}</ul>
            : <p className="nota">Todavía nada hoy.</p>}
        </section>
        <section aria-label="Este mes">
          <h2 className="titulo-ir">Este mes ({MESES[Number(mes.slice(5)) - 1]})</h2>
          <dl className="datos-ficha">
            <dt>Consumos</dt><dd>{delMes.filter((m) => m.tipo === 'salida' && !m.perdida).length}</dd>
            <dt>Entradas</dt><dd>{delMes.filter((m) => m.tipo === 'entrada').length}</dd>
            <dt>Pérdidas</dt><dd>{delMes.filter((m) => m.perdida).length}</dd>
            <dt>Artículos en rojo</dt><dd>{bajoMin.length} bajo mínimo · {pedir.length - bajoMin.length} para pedir</dd>
          </dl>
        </section>
      </details>
      {mov && <FormMovimiento c={c} inicial={mov} alCerrar={() => setMov(null)} alGuardar={() => { setMov(null); recargar(); }} />}
    </>
  );
}
