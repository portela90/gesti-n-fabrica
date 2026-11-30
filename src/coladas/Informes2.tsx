// Coladas → Informes, tanda 4b, como la vieja: Registro de cambios (06e), Informe del año (06f), Por aprobar (06i), Repaso de la semana
// (06b vRepaso, con «¿por qué no cuadraba?» de cada ajuste) y Aluminio por mes (06 cardGraficos).
// Diferencias con la vieja: aprueban quienes tienen el permiso «coladas.aprobacion.dar» (en la vieja, una lista de personas); el aviso al
// móvil de lo que hay por aprobar llega más adelante.
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { bajarArchivo, cab, libro, neg, type Celda } from '../componentes/informes';
import { col, colorAl, dmy, dmyA, dondeEn, fmt, hoy, key, kgAp, lineas, mesDe, nombreAl, nombreNave, nomLote, nomMes, saldos, sumarDias, type DatosColadas, type Lote, type Mov, type PlanEnt } from './datos';
import { coladasConResto, diaSem, huecos } from './dia';
import { AJ_MOT, difBascula, informeMes, Mayus, nomLinea, tipoTxt } from './informe';
import { pedidoDe, valoracion } from './precio';
import { DlgPend, pendientesEt } from './Recuento';
import { EditarApunte } from './Ficha';
import { YaMetido } from './Plan';

const PILL = { ok: 'chapa firmado', bad: 'chapa sin-cuadrar', warn: 'chapa pendiente', na: 'chapa sin' } as const;
const hora = (t: string) => { const d = new Date(t); return `${dmy(d.toLocaleDateString('sv-SE'))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// ---------- registro de cambios ----------
export interface Cambio { id: number; en: string; tabla: string; accion: 'crear' | 'cambiar' | 'borrar'; antes: Record<string, unknown> | null; despues: Record<string, unknown> | null; quien: string | null }
const N_AP: Record<string, string> = { fardos: 'fardos', kg: 'kilos', fecha: 'fecha', turno_id: 'relevo', colada_o: 'colada', colada_d: 'colada', albaran: 'albarán', kg_bascula: 'báscula', nota: 'nota', proveedor_id: 'proveedor' };
const N_AJ: Record<string, string> = { minimos: 'Mínimos', granalla: 'Granalla de cobre', relevos_semana: 'Relevos de cada día', calendario: 'Calendario de relevos', cargador: 'Cargador de bebederos',
  rotacion: 'Rotación de los horneros', envio_parte: 'Envío del parte', fab: 'Cifras de la fábrica', cierres: 'Cierres enviados', aprobaciones: 'Qué pide visto bueno', tipos_incidencia: 'Tipos de incidencia', proveedores: 'Proveedores de aluminio' };
export function txtCambio(D: DatosColadas, c: Cambio): { t: string; d: string } {
  const v = (c.despues || c.antes || {}) as Record<string, string | number | null | Record<string, unknown>>;
  if (c.tabla === 'apuntes') {
    const l = D.lotes.find((x) => x.id === (v.colada_o || v.colada_d));
    const base = `${tipoTxt({ t: v.tipo, aj: v.es_ajuste } as unknown as Mov)} · ${l?.nombre || (v.tipo === 'G' ? 'granalla' : 'colada sin saber')}${l ? ` · ${nombreNave(D, l.nave)}` : ''} · ${v.fecha ? dmy(String(v.fecha)) : ''}${v.turno_id ? ` ${(D.turnos.find((t) => t.id === v.turno_id)?.nombre ?? '').toLowerCase()}` : ''}`;
    const cant = `${v.fardos != null ? `${Math.abs(Number(v.fardos))} f` : ''}${typeof v.kg === 'number' ? ` · ${fmt(Math.abs(v.kg))} kg` : ''}`;
    if (c.accion === 'crear') return { t: `Nuevo: ${base}`, d: cant };
    if (c.accion === 'borrar') return { t: `Borrado: ${base}`, d: cant };
    const A = c.antes || {}, Dd = c.despues || {};
    const f = (k: string, x: unknown) => (x == null ? '—' : k === 'colada_o' || k === 'colada_d' ? nomLote(D, String(x)) : k === 'fecha' ? dmy(String(x)) : k === 'turno_id' ? D.turnos.find((t) => t.id === x)?.nombre ?? '?'
      : k === 'proveedor_id' ? D.proveedores.find((p) => p.id === x)?.nombre ?? '?' : k === 'kg' || k === 'kg_bascula' ? fmt(Math.abs(Number(x))) : String(x));
    const ch = Object.keys(N_AP).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(Dd[k])).map((k) => `${N_AP[k]} ${f(k, A[k])} → ${f(k, Dd[k])}`);
    const ma = (A.extra as Record<string, unknown> | undefined)?.mot, md = (Dd.extra as Record<string, unknown> | undefined)?.mot;
    if (ma !== md) ch.push(`motivo ${ma ? AJ_MOT[String(ma)] || ma : '—'} → ${md ? AJ_MOT[String(md)] || md : '—'}`);
    return { t: `Cambiado: ${base}`, d: ch.join(' · ') || 'cambio interno' };
  }
  if (c.tabla === 'coladas') {
    const n = String(v.nombre || 'colada');
    if (c.accion !== 'cambiar') return { t: `${c.accion === 'crear' ? 'Colada nueva: ' : 'Colada borrada: '}${n}`, d: [nombreNave(D, v.centro_id as string), nombreAl(D, v.aleacion_id as string), v.externo ? 'externo' : 'nave'].filter(Boolean).join(' · ') };
    const A = c.antes || {}, Dd = c.despues || {};
    return { t: `Colada cambiada: ${n}`, d: Object.keys({ ...A, ...Dd }).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(Dd[k])).map((k) => `${k} ${A[k] == null ? '—' : String(A[k])} → ${Dd[k] == null ? '—' : String(Dd[k])}`).join(' · ') };
  }
  if (c.tabla === 'meses_cerrados') return { t: `Candado de mes: ${c.accion === 'borrar' ? 'reabierto' : 'cerrado'} ${nomMes(String(v.mes))}`, d: '' };
  if (c.tabla === 'aprobaciones') return { t: `Visto bueno: ${v.estado === 'ok' ? 'aprobado' : v.estado === 'no' ? 'rechazado' : 'corregido'}`, d: String(v.motivo || '') };
  if (c.tabla === 'incidencias') {
    const E: Record<string, string> = { abierta: 'abierta', reclamada: 'reclamada', cerrada: 'cerrada' };
    return { t: `${c.accion === 'crear' ? 'Incidencia nueva' : c.accion === 'borrar' ? 'Incidencia borrada' : 'Incidencia cambiada'}: ${v.tipo || ''} · ${v.colada || ''}`,
      d: c.accion === 'cambiar' && c.antes && c.despues && c.antes.estado !== c.despues.estado ? `estado ${E[String(c.antes.estado)]} → ${E[String(c.despues.estado)]}`
        : [D.proveedores.find((p) => p.id === v.proveedor_id)?.nombre, v.fardos ? `${v.fardos} f` : '', v.nota].filter(Boolean).join(' · ') };
  }
  if (c.tabla === 'aleaciones') return { t: `Aleación ${c.accion === 'crear' ? 'nueva' : c.accion === 'borrar' ? 'borrada' : 'cambiada'}: ${v.nombre}`, d: '' };
  return { t: `Ajustes de la app: ${N_AJ[String(v.clave)] || v.clave}`, d: '' };
}
function FilaCambio({ D, c }: { D: DatosColadas; c: Cambio }) {
  const x = txtCambio(D, c);
  return <div className={`col-cambio ${c.accion === 'borrar' ? 'bad' : c.accion === 'cambiar' ? 'warn' : ''}`}><b>{x.t}</b>{x.d && <div style={{ overflowWrap: 'anywhere' }}>{x.d}</div>}
    <div className="nota" style={{ margin: 0 }}>{hora(c.en)} · {c.quien || 'directo en la base de datos'}</div></div>;
}
function useRegistro(D: DatosColadas, mes?: string) {
  const [L, setL] = useState<Cambio[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { let vivo = true;
    void col().rpc('registro', { p_empresa: D.emp, p_mes: mes ?? null, p_limite: 500 }).then(({ data, error }) => { if (!vivo) return; if (error) { setErr('No se pudo leer el registro.'); setL([]); } else setL((data ?? []) as Cambio[]); });
    return () => { vivo = false; }; }, [D, mes]);
  return { L, err };
}
export function Registro({ D }: { D: DatosColadas }) {
  const { L, err } = useRegistro(D);
  const [filtro, setFiltro] = useState<'cambios' | 'todo' | 'cfg'>('cambios');
  const F = (L ?? []).filter((c) => filtro === 'todo' || (filtro === 'cambios' ? c.accion !== 'crear' : c.tabla === 'ajustes'));
  return (
    <section className="tarjeta-seccion" aria-label="Registro de cambios">
      <div className="col-hd"><h3>Registro de cambios</h3><span className="nota" style={{ margin: 0 }}>quién cambió qué y cuándo</span></div>
      <p className="nota">Cada apunte nuevo, cambiado o borrado queda guardado para siempre con la hora y la persona. Lo que se ha cambiado directamente en la base de datos (como la copia de la app vieja) sale como «directo en la base de datos».</p>
      {err ? <p className="aviso-linea">{err}</p> : !L ? <p className="cargando" aria-busy="true">Cargando el registro…</p> : <>
        <div className="botones-eleccion" role="group" aria-label="Qué enseñar">{([['cambios', 'Cambios y borrados'], ['todo', 'Todo'], ['cfg', 'Ajustes de la app']] as const).map(([k, t]) =>
          <button key={k} type="button" className={'boton peq' + (filtro === k ? '' : ' sec')} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}</div>
        {F.length ? F.slice(0, 200).map((c) => <FilaCambio key={c.id} D={D} c={c} />) : <p className="vacio">Nada que enseñar con este filtro.</p>}
        {F.length > 200 && <p className="nota">Se ven los 200 más recientes.</p>}
      </>}
    </section>
  );
}
/** En la ficha del mes: lo que se ha cambiado o borrado de los apuntes de ese mes. */
export function RegistroMes({ D, m }: { D: DatosColadas; m: string }) {
  const { L, err } = useRegistro(D, m);
  const C = (L ?? []).filter((c) => c.accion !== 'crear');
  return (
    <section className="tarjeta-seccion" aria-label="Cambios en los apuntes de este mes">
      <h3>Cambios en los apuntes de este mes</h3>
      {err ? <p className="aviso-linea">{err}</p> : !L ? <p className="cargando">Cargando…</p> : <>
        <p className="nota">{C.length ? `${C.length}${C.length === 1 ? ' apunte cambiado o borrado después de hacerlo.' : ' apuntes cambiados o borrados después de hacerlos.'} Todos los apuntes nuevos también quedan guardados (${L.length - C.length}).`
          : `Ningún apunte de este mes se ha cambiado ni borrado (${L.length} apuntes guardados en el registro).`}</p>
        {C.slice(0, 100).map((c) => <FilaCambio key={c.id} D={D} c={c} />)}</>}
    </section>
  );
}

// ---------- informe del año ----------
const mesesDelAno = (D: DatosColadas, y: string) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).filter((m) => D.movs.some((r) => !r.h && r.f && r.f.startsWith(m)));
export async function excelAnual(D: DatosColadas, y: string) {
  const MS = mesesDelAno(D, y), I = MS.map((m) => informeMes(D, m)), r0 = (v: number) => Math.round(v || 0);
  const res: Celda[][] = [[neg(`Aluminio · año ${y}`)], [`Kilos por mes, nave y aleación. Inicio + entradas − consumo ± ajustes = final. Sacado de la app Coladas el ${dmyA(hoy())}.`], [],
    cab(['Mes', 'Nave', 'Aleación', 'Inicio', 'Entradas', 'Consumo', 'Ajustes', 'Final', 'Cuadra', 'Mes cerrado'])];
  const tot: Record<string, { n: string; m: string; ent: number; con: number; aju: number }> = {};
  I.forEach((x) => { const C = D.cerradoInfo[x.m]; x.filas.forEach((z) => { const con = z.conTot.kg;
    res.push([Mayus(nomMes(x.m)), nombreNave(D, z.nave), nombreAl(D, z.mat), r0(z.ini.kg), r0(z.ent.kg), r0(con), r0(z.aju.kg), r0(z.fin.kg), z.cua.ok ? 'Sí' : 'No', C ? `Sí, ${dmyA(C.ts.slice(0, 10))}` : 'No']);
    const k = key(z.nave, z.mat), t = (tot[k] ??= { n: z.nave, m: z.mat, ent: 0, con: 0, aju: 0 }); t.ent += z.ent.kg; t.con += con; t.aju += z.aju.kg; }); });
  res.push([], cab(['Total del año', 'Nave', 'Aleación', '', 'Entradas', 'Consumo', 'Ajustes', '', '']));
  Object.values(tot).forEach((t) => res.push(['', neg(nombreNave(D, t.n)), nombreAl(D, t.m), '', r0(t.ent), r0(t.con), r0(t.aju), '', '']));
  const conP = D.precios.length > 0;
  const cam: Celda[][] = [cab(['Fecha', 'Proveedor', 'Nº pedido', 'Colada', 'Albarán', 'Nave', 'Aleación', 'Descargado en', 'Fardos', 'Kg albarán', 'Kg báscula', 'Diferencia', ...(conP ? ['€/kg', 'Importe €'] : []), 'Foto del albarán'])];
  I.forEach((x) => { const V = valoracion(D, x); x.entradas.filter((e) => !e.h).sort((a, c) => a.r.f.localeCompare(c.r.f)).forEach((e) => { const kb = typeof e.r.kb === 'number' ? e.r.kb : null, pr = V.entradas.find((y) => y.e === e);
    cam.push([dmyA(e.r.f), e.l.proveedor || '', pedidoDe(D, x.m, e.l.proveedor_id ?? e.r.p), e.l.nombre || '', e.r.a || e.l.albaran || (e.r.sa ? 'sin albarán' : ''), nombreNave(D, e.l.nave), nombreAl(D, e.l.material),
      dondeEn(D, e.l as Lote, e.r.f) === 'externo' ? 'Almacén externo' : 'Nave', r0(e.fa), r0(e.kg), kb == null ? '' : r0(kb), kb == null ? '' : r0(kb - e.kg),
      ...(conP ? [pr?.precio ? Math.round(pr.precio * 10) / 10000 : '', pr?.precio ? Math.round(pr.importe * 100) / 100 : ''] : []), e.r.ft ? 'Sí' : 'No']); }); });
  const prov: Celda[][] = [cab(['Mes', 'Proveedor', 'Nº pedido', 'Camiones', 'Fardos', 'Kg', ...(conP ? ['€/kg medio', 'Importe €'] : [])])];
  I.forEach((x) => { const V = valoracion(D, x), P: Record<string, { id: string | null; n: number; fa: number; kg: number; eur: number }> = {};
    x.entradas.filter((e) => !e.h).forEach((e) => { const p = e.l.proveedor || 'Sin proveedor'; P[p] ??= { id: e.l.proveedor_id ?? e.r.p ?? null, n: 0, fa: 0, kg: 0, eur: 0 }; P[p].n++; P[p].fa += e.fa; P[p].kg += e.kg; P[p].eur += V.entradas.find((y) => y.e === e)?.importe ?? 0; });
    Object.entries(P).sort((a, c) => c[1].kg - a[1].kg).forEach(([p, o]) => prov.push([Mayus(nomMes(x.m)), p, pedidoDe(D, x.m, o.id), o.n, r0(o.fa), r0(o.kg),
      ...(conP ? [o.kg ? Math.round((o.eur / o.kg) * 10000) / 10000 : '', Math.round(o.eur * 100) / 100] : [])])); });
  const aj: Celda[][] = [cab(['Fecha', 'Colada', 'Nave', 'Aleación', 'Fardos', 'Kg', 'Motivo', 'Nota'])];
  I.forEach((x) => D.movs.filter((r) => r.t === 'A' && !r.h && r.f >= x.d1 && r.f <= x.dn).sort((a, c) => a.f.localeCompare(c.f)).forEach((r) => { const l = D.lotes.find((z) => z.id === (r.o || r.d)), sg = r.d ? 1 : -1;
    aj.push([dmyA(r.f), l?.nombre || '', nombreNave(D, l?.nave), nombreAl(D, l?.material), sg * Math.abs(r.fa || 0), sg * r0(Math.abs(kgAp(r, x.Sf) || 0)), AJ_MOT[String(r.extra?.mot || 'sin')] || 'Sin motivo', r.n || '']); }));
  const cie: Celda[][] = [cab(['Mes', 'Cerrado', 'Cerrado por', 'Enviado', 'Cifras de la fábrica', 'Línea', 'Final app (kg)', 'Final fábrica (kg)', 'Diferencia'])];
  I.forEach((x) => { const C = D.cerradoInfo[x.m], E = D.cierres[x.m] || {}, F = D.fab[x.m] || {};
    (x.filas.length ? x.filas : [null]).forEach((z, i) => { const fb = z ? F[key(z.nave, z.mat)] : null;
      cie.push([i ? '' : Mayus(nomMes(x.m)), i ? '' : C ? dmyA(C.ts.slice(0, 10)) : 'No', i ? '' : C?.por || '', i ? '' : E.enviado ? dmyA(E.enviado.slice(0, 10)) : 'No', i ? '' : Object.keys(F).length ? 'Sí' : 'No',
        z ? nomLinea(D, z) : '', z ? r0(z.fin.kg) : '', fb?.fin != null ? r0(fb.fin) : '', z && fb?.fin != null ? r0(z.fin.kg - fb.fin) : '']); }); });
  return libro([
    { nombre: 'Resumen del año', filas: res, anchos: [16, 10, 10, 13, 13, 13, 12, 13, 9, 16] },
    { nombre: 'Camiones', filas: cam, anchos: [11, 14, 22, 14, 8, 9, 15, 8, 12, 12, 11, 10] },
    { nombre: 'Por proveedor', filas: prov, anchos: [16, 16, 10, 9, 12] },
    { nombre: 'Ajustes', filas: aj, anchos: [11, 22, 8, 9, 8, 10, 30, 44] },
    { nombre: 'Cierres', filas: cie, anchos: [16, 12, 14, 12, 12, 16, 14, 16, 12] },
  ]);
}
export function InformeAnual({ D }: { D: DatosColadas }) {
  const anos = [...new Set(D.movs.filter((r) => !r.h && r.f).map((r) => r.f.slice(0, 4)))].sort().reverse();
  const [ano, setAno] = useState(anos[0] ?? hoy().slice(0, 4));
  const [yendo, setYendo] = useState(false);
  if (!anos.length) return <p className="vacio">Todavía no hay apuntes.</p>;
  const MS = mesesDelAno(D, ano), act = mesDe(hoy()), pas = MS.filter((m) => m < act), cerr = pas.filter((m) => D.cerradoInfo[m]).length;
  async function bajar() { setYendo(true); try { await bajarArchivo(await excelAnual(D, ano), `colada-ano-${ano}.xlsx`); aviso(`Informe de ${ano} descargado`); } catch { aviso('No se pudo generar el informe'); } setYendo(false); }
  return (
    <section className="tarjeta-seccion" aria-label="Informe del año">
      <div className="col-hd"><h3>Informe del año</h3><span className="nota" style={{ margin: 0 }}>{MS.length}{MS.length === 1 ? ' mes' : ' meses'} · {cerr}{cerr === 1 ? ' cerrado' : ' cerrados'}</span></div>
      <label className="campo"><span>Año</span><select value={ano} onChange={(e) => setAno(e.target.value)}>{anos.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
      <p className="nota">Para la auditoría: un Excel con el resumen de cada mes por nave y aleación, todos los camiones (proveedor, pedido, albarán, dónde se descargaron, báscula, precio e importe), las compras por proveedor, los ajustes con su motivo y el estado de cada cierre. </p>
      {pas.length > cerr && <p className="aviso-linea">{pas.length - cerr}{pas.length - cerr === 1 ? ' mes sin cerrar' : ' meses sin cerrar'} este año. Ciérralos con el candado antes de pasárselo al auditor.</p>}
      <button type="button" className="boton" disabled={yendo} onClick={bajar}>{yendo ? 'Preparando…' : 'Descargar el año en Excel'}</button>
    </section>
  );
}

// ---------- por aprobar ----------
interface Visto { apunte_id: string; estado: 'ok' | 'no' | 'corr'; motivo: string | null; creado: string; por: string | null }
export function aprobLista(D: DatosColadas) {
  const lim = Number(D.aprob.ajuste_kg) || 0; if (!(lim > 0)) return [];
  const desde = D.aprob.desde || '2000-01-01', S = saldos(D);
  return D.movs.filter((r) => r.t === 'A' && !r.h && r.f && r.f >= desde).map((r) => ({ r, kg: Math.abs(kgAp(r, S) || 0) * (r.o && !r.d ? -1 : 1) })).filter((x) => Math.abs(x.kg) > lim)
    .map(({ r, kg }) => { const l = D.lotes.find((x) => x.id === (r.o || r.d));
      return { r, txt: `Ajuste de ${kg > 0 ? '+' : '−'}${fmt(Math.abs(kg))} kg${r.fa != null ? ` (${Math.abs(r.fa)} f)` : ''}${l ? ` · colada ${l.nombre}` : ''}`, det: [nombreNave(D, l?.nave ?? r.nv), r.n || null].filter(Boolean).join(' · ') }; })
    .sort((a, b) => b.r.f.localeCompare(a.r.f));
}
export function useVistos(D: DatosColadas) {
  const [V, setV] = useState<Visto[] | null>(null);
  const cargar = () => { void col().rpc('aprobaciones_lista', { p_empresa: D.emp }).then(({ data }) => setV((data ?? []) as Visto[])); };
  useEffect(cargar, [D]);
  return { V, cargar };
}
export function PorAprobar({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const { V, cargar } = useVistos(D);
  const [rechazo, setRechazo] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [conf, setConf] = useState({ desde: D.aprob.desde ?? '', kg: D.aprob.ajuste_kg ? String(D.aprob.ajuste_kg) : '' });
  if (!V) return <p className="cargando" aria-busy="true">Cargando…</p>;
  const ult = (id: string) => V.filter((v) => v.apunte_id === id).pop();
  const L = aprobLista(D).map((x) => ({ ...x, v: ult(x.r.i) }));
  const P = L.filter((x) => !x.v), R = L.filter((x) => x.v?.estado === 'no'), H = L.filter((x) => x.v && x.v.estado !== 'no').sort((a, b) => b.v!.creado.localeCompare(a.v!.creado)).slice(0, 10);
  const aprueba = puede('coladas.aprobacion.dar'), apunta = puede('coladas.apunte.apuntar');
  async function marca(id: string, estado: 'ok' | 'no' | 'corr', mot?: string) {
    const { error } = await col().from('aprobaciones').insert({ empresa_id: D.emp, apunte_id: id, estado, motivo: mot?.trim() || null });
    if (error) return aviso('No se pudo guardar');
    aviso(estado === 'ok' ? 'Aprobado' : estado === 'no' ? 'Rechazado: queda marcado para corregir' : 'Marcado como corregido'); setRechazo(null); setMotivo(''); cargar();
  }
  async function guardarConf() {
    const kg = Number(conf.kg.replace(',', '.'));
    const v: Record<string, unknown> = {}; if (conf.desde) v.desde = conf.desde; if (conf.kg.trim()) { if (!(kg >= 0)) return aviso('Pon un número de kilos'); v.ajuste_kg = kg; }
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'aprobaciones', p_valor: v });
    if (error) return aviso('No se pudo guardar');
    aviso('Guardado'); recargar();
  }
  const fila = (x: (typeof L)[number], botones: React.ReactNode) => <div key={x.r.i} className="col-fila">
    <div><b>{x.txt}</b><div className="nota" style={{ margin: 0 }}>{[x.det, dmy(x.r.f)].filter(Boolean).join(' · ')}</div>
      {x.v && <div className={x.v.estado === 'no' ? 'col-neg' : 'nota'} style={{ margin: 0 }}>{x.v.estado === 'ok' ? 'Aprobado' : x.v.estado === 'no' ? 'Rechazado' : 'Corregido'} por {x.v.por ?? '?'} el {hora(x.v.creado)}{x.v.motivo ? `: «${x.v.motivo}»` : ''}</div>}</div>
    {botones}</div>;
  return (
    <section className="tarjeta-seccion" aria-label="Por aprobar">
      <div className="col-hd"><h3>Por aprobar</h3><span className={P.length ? PILL.warn : PILL.ok}>{P.length ? `${P.length} pendientes` : '✓ Nada pendiente'}</span></div>
      <p className="nota">{D.aprob.ajuste_kg ? `Piden el visto bueno los ajustes de stock de más de ${fmt(D.aprob.ajuste_kg)} kg${D.aprob.desde ? `, desde el ${dmyA(D.aprob.desde)}` : ''}.` : 'Todavía no está puesto qué pide visto bueno.'} El ajuste cuenta desde el principio; esto es el visto bueno.</p>
      {P.map((x) => fila(x, aprueba ? <span className="botones-eleccion">
        <button type="button" className="boton peq" onClick={() => marca(x.r.i, 'ok')}>Aprobar</button>
        {rechazo === x.r.i ? <><input aria-label="Por qué no" value={motivo} maxLength={300} placeholder="Por qué no (opcional)" onChange={(e) => setMotivo(e.target.value)} />
          <button type="button" className="boton sec peq" onClick={() => marca(x.r.i, 'no', motivo)}>Confirmar rechazo</button></>
          : <button type="button" className="boton sec peq" onClick={() => { setRechazo(x.r.i); setMotivo(''); }}>Rechazar</button>}</span> : <span className="nota">Esperando el visto bueno</span>))}
      {R.length > 0 && <><h4>Rechazados: hay que corregir ({R.length})</h4>{R.map((x) => fila(x, apunta ? <button type="button" className="boton peq" onClick={() => marca(x.r.i, 'corr')}>Ya está corregido</button> : null))}</>}
      {H.length > 0 && <><h4>Últimos vistos</h4>{H.map((x) => fila(x, null))}</>}
      {puede('coladas.ajuste.editar') && <details className="plegable"><summary>Qué pide visto bueno</summary>
        <div className="fila-campos">
          <label className="campo"><span>Ajustes de más de (kg)</span><input className="num" inputMode="decimal" value={conf.kg} onChange={(e) => setConf({ ...conf, kg: e.target.value })} /></label>
          <label className="campo"><span>Desde el día</span><input type="date" value={conf.desde} onChange={(e) => setConf({ ...conf, desde: e.target.value })} /></label>
        </div>
        <button type="button" className="boton sec peq" onClick={guardarConf}>Guardar</button></details>}
      {!aprueba && <p className="nota">Aprueban quienes tienen el permiso «Dar el visto bueno» de Coladas (de partida, el administrador y el encargado).</p>}
    </section>
  );
}

// ---------- repaso de la semana ----------
const lunesDe = (f: string) => { const d = new Date(f + 'T12:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toLocaleDateString('sv-SE'); };
export function Repaso({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const [sem, setSem] = useState(0);
  const [mot, setMot] = useState<Mov | null>(null);
  const [pend, setPend] = useState<Mov | null>(null);
  const [apunte, setApunte] = useState<Mov | null>(null);
  const [ya, setYa] = useState<PlanEnt | null>(null);
  const h = hoy(), d1 = sumarDias(lunesDe(h), -7 * sem), d7 = sumarDias(d1, 6), dn = d7 < h ? d7 : h;
  type It = { ok: boolean; t: string; det?: string | null; chips?: { t: string; fn: () => void }[] };
  const it: It[] = [];
  const irHueco = (f: string, u: string) => { try { sessionStorage.setItem('coladas.relevo.ir', JSON.stringify({ f, u })); } catch { /* sin almacenamiento */ } location.hash = '#/m/coladas/consumo'; };
  const H = huecos(D, d1, dn), nH = H.reduce((a, d) => a + d.falta.length, 0);
  it.push({ ok: !nH, t: nH ? `${nH}${nH === 1 ? ' relevo sin consumo apuntado' : ' relevos sin consumo apuntado'}` : 'Todos los relevos tienen consumo',
    chips: H.flatMap((d) => d.falta.map((x) => ({ t: `${x.g ? `Granalla ${nombreNave(D, x.n)}` : nombreNave(D, x.n)} · ${diaSem(x.f)} ${dmy(x.f)} · ${(D.turnos.find((t) => t.id === x.t)?.nombre ?? '').toLowerCase()}`, fn: () => irHueco(x.f, x.t) }))) });
  const AJ = D.movs.filter((r) => r.t === 'A' && !r.h && r.f >= d1 && r.f <= dn), sinM = AJ.filter((r) => !r.extra?.mot);
  it.push({ ok: !sinM.length, t: sinM.length ? `${sinM.length}${sinM.length === 1 ? ' ajuste sin motivo' : ' ajustes sin motivo'}` : AJ.length ? 'Todos los ajustes tienen motivo' : 'Sin ajustes esta semana',
    det: sinM.length ? 'Toca uno para decir por qué no cuadraba: así el cierre separa el consumo mal apuntado de los fardos cambiados de colada.' : null,
    chips: sinM.map((r) => ({ t: `${nomLote(D, r.o || r.d)} · ${dmy(r.f)} · ${r.d ? '+' : '−'}${fmt(r.fa || 0)} f`, fn: () => setMot(r) })) });
  const PB = D.movs.filter((r) => r.t === 'E' && r.extra?.pb && !r.h && !((r.kb ?? 0) > 0));
  it.push({ ok: !PB.length, t: PB.length ? `${PB.length}${PB.length === 1 ? ' entrada pendiente de pesar' : ' entradas pendientes de pesar'}` : 'Todas las entradas tienen su peso de báscula (o no se pesan)',
    det: PB.length ? 'Pon el peso de la báscula de la fábrica para que el cierre compare con el albarán.' : null,
    chips: PB.map((r) => ({ t: `${nomLote(D, r.d)} · ${dmy(r.f)} · ${fmt(r.kg)} kg`, fn: () => { location.hash = '#/m/coladas/entrada'; } })) });
  // camiones del plan unidos a una entrada que no es suya (otra nave o aleación) o dos camiones con la misma entrada
  { const usa: Record<string, PlanEnt[]> = {}; D.planEnt.forEach((x) => { if (x.rec?.l) (usa[x.rec.l] ??= []).push(x); });
    const mal: { x: PlanEnt; mot: string }[] = [];
    Object.values(usa).forEach((L) => L.forEach((x, i) => { const l = D.lotes.find((z) => z.id === x.rec!.l);
      const mot = !l ? 'su entrada ya no existe' : x.k && x.k !== key(l.nave, l.material) ? `está unido a ${l.nombre || '?'} de ${nomLinea(D, { nave: l.nave, mat: l.material })}` : L.length > 1 && i > 0 ? `la entrada ${l.nombre || '?'} también está unida a otro camión` : null;
      if (mot) mal.push({ x, mot }); }));
    it.push({ ok: !mal.length, t: mal.length ? `${mal.length}${mal.length === 1 ? ' camión unido a una entrada que no es suya' : ' camiones unidos a una entrada que no es suya'}` : 'Cada camión recibido está unido a su entrada',
      det: mal.length ? 'Toca uno y elige con qué entrada llegó de verdad («Ya está metido»).' : null,
      chips: mal.map(({ x, mot }) => ({ t: `${dmy(x.f)} · ${x.k ? nomLinea(D, { nave: x.k.split('|')[0], mat: x.k.split('|')[1] }) : '?'}: ${mot}`, fn: () => setYa(x) })) }); }
  const PV = pendientesEt(D).filter((r) => r.f < sumarDias(h, -7));
  it.push({ ok: !PV.length, t: PV.length ? `${PV.length}${PV.length === 1 ? ' fardo pendiente de etiqueta' : ' fardos pendientes de etiqueta'} desde hace más de una semana` : 'Ningún fardo lleva más de una semana sin etiqueta',
    det: PV.length ? 'Mira si ya han pegado la etiqueta en la hoja de ese relevo o si se ha perdido, y ciérralo.' : null,
    chips: PV.map((r) => ({ t: `${nomLote(D, r.o)} · ${dmy(r.f)} · ${fmt(r.fa)} f`, fn: () => setPend(r) })) });
  // en qué línea se abre diferencia: ajustes frente al consumo apuntado
  const S = saldos(D), Lx: Record<string, { n: string; m: string; c: number; a: number; fifo: number }> = {};
  D.movs.filter((r) => !r.h && r.f >= d1 && r.f <= dn && (r.t === 'C' || r.t === 'A')).forEach((r) => { const l = D.lotes.find((x) => x.id === (r.o || r.d)); if (!l) return;
    const x = (Lx[key(l.nave, l.material)] ??= { n: l.nave, m: l.material, c: 0, a: 0, fifo: 0 }), kg = Math.abs(typeof r.kg === 'number' ? r.kg : (r.fa || 0) * (S[l.id]?.ratio || 0));
    if (r.t === 'C') { x.c += kg; if (/Fuera de FIFO/.test(r.n || '')) x.fifo++; } else x.a += r.d ? kg : -kg; });
  const Ls = lineas(D).map(([n, m]) => Lx[key(n, m)]).filter(Boolean), malL = Ls.filter((x) => x.c && Math.abs(x.a) / x.c > 0.02);
  it.push({ ok: !malL.length, t: malL.length ? `Se abre diferencia en ${malL.map((x) => nomLinea(D, { nave: x.n, mat: x.m })).join(', ')}` : 'Ninguna línea se desvía más del 2 %',
    det: Ls.map((x) => `${nomLinea(D, { nave: x.n, mat: x.m })}: consumo ${fmt(x.c)} kg · ajustes ${x.a > 0 ? '+' : x.a < 0 ? '−' : ''}${fmt(Math.abs(x.a))} kg${x.c ? ` (${String(Math.round((Math.abs(x.a) / x.c) * 1000) / 10).replace('.', ',')} %)` : ''}${x.fifo ? ` · ${x.fifo} fuera de FIFO` : ''}`).join(' · ') || null });
  const RS = coladasConResto(D);
  it.push({ ok: !RS.length, t: RS.length ? `${RS.length}${RS.length === 1 ? ' colada acabada con kilos sueltos' : ' coladas acabadas con kilos sueltos'}` : 'Ninguna colada acabada con kilos sueltos',
    chips: RS.map((x) => ({ t: `${x.l.nombre} · ${x.kg > 0 ? 'sobran ' : 'faltan '}${fmt(Math.abs(x.kg))} kg`, fn: () => { try { sessionStorage.setItem('coladas.consumo.ir', 'restos'); } catch { /* sin almacenamiento */ } location.hash = '#/m/coladas/consumo'; } })) });
  const SA = D.movs.filter((r) => r.t === 'E' && r.sa && !r.h && r.f >= d1 && r.f <= dn), BD = difBascula(D, d1, dn);
  it.push({ ok: !SA.length && !BD.length, t: SA.length || BD.length ? `${[SA.length ? `${SA.length} sin albarán` : null, BD.length ? `${BD.length} con la báscula distinta del albarán` : null].filter(Boolean).join(' · ')} en las entradas` : 'Entradas con albarán y sin diferencias de báscula',
    chips: SA.map((r) => ({ t: `${nomLote(D, r.d)} · ${dmy(r.f)} · sin albarán`, fn: () => { location.hash = '#/m/coladas/entrada'; } }))
      .concat(BD.map((x) => ({ t: `${x.l?.nombre || '?'} · báscula ${x.d > 0 ? '+' : '−'}${fmt(Math.abs(x.d))} kg`, fn: () => setApunte(x.r) }))) });
  const mal = it.filter((x) => !x.ok).length;
  return (
    <section className="tarjeta-seccion" aria-label="Repaso de la semana">
      <div className="col-hd"><h3>Repaso de la semana</h3><span className={mal ? PILL.warn : PILL.ok}>{mal ? `${mal} por revisar` : '✓ Todo en orden'}</span></div>
      <div className="botones-eleccion" role="group" aria-label="Semana">{[[0, 'Esta semana'], [1, 'La pasada']].map(([v, t]) =>
        <button key={v} type="button" className={'boton peq' + (sem === v ? '' : ' sec')} aria-pressed={sem === v} onClick={() => setSem(v as number)}>{t}</button>)}</div>
      <p className="nota">Del {dmyA(d1)} al {dmyA(dn)}. Dos minutos cada lunes: lo que se arregla en la semana no llega descuadrado al cierre.</p>
      {it.map((c, i) => <div key={i} className="col-chk-cierre">
        <div className="col-chk-fila"><span className={c.ok ? PILL.ok : PILL.warn}>{c.ok ? '✓' : '!'}</span><div><b>{c.t}</b>{c.det && <div className="nota" style={{ margin: 0 }}>{c.det}</div>}</div></div>
        {!!c.chips?.length && <div className="botones-eleccion col-chips">{c.chips.slice(0, 12).map((x, j) => <button key={j} type="button" className="boton sec peq" onClick={x.fn}>{x.t}</button>)}
          {c.chips.length > 12 && <span className="nota">y {c.chips.length - 12} más</span>}</div>}</div>)}
      {mot && <MotivoAjuste D={D} r={mot} alCerrar={() => setMot(null)} recargar={recargar} />}
      {pend && <DlgPend D={D} r={pend} alCerrar={() => setPend(null)} recargar={recargar} />}
      {apunte && <EditarApunte D={D} r={apunte} alCerrar={() => setApunte(null)} alGuardar={() => { setApunte(null); recargar(); }} />}
      {ya && <YaMetido D={D} x={ya} alCerrar={() => setYa(null)} recargar={recargar} />}
    </section>
  );
}
function MotivoAjuste({ D, r, alCerrar, recargar }: { D: DatosColadas; r: Mov; alCerrar: () => void; recargar: () => void }) {
  const [v, setV] = useState(String(r.extra?.mot || 'con'));
  const l = D.lotes.find((x) => x.id === (r.o || r.d));
  async function guardar() {
    const { error } = await col().rpc('poner_motivo', { p_empresa: D.emp, p_apunte: r.i, p_motivo: v });
    if (error) return aviso(/MES_CERRADO/.test(error.message) ? error.message.replace(/^.*MES_CERRADO: /, '') : 'No se pudo guardar');
    aviso('Motivo guardado'); alCerrar(); recargar();
  }
  return (
    <Ventana titulo="¿Por qué no cuadraba?" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" onClick={guardar}>Guardar</button></>}>
      <p className="nota">{l?.nombre || '?'} · {nombreNave(D, l?.nave)} · {dmy(r.f)} · {r.d ? 'sobraban ' : 'faltaban '}{fmt(r.fa || 0)} f</p>
      <label className="campo"><span>Motivo</span><select value={v} onChange={(e) => setV(e.target.value)}>{Object.keys(AJ_MOT).filter((k) => k !== 'sin').map((k) => <option key={k} value={k}>{AJ_MOT[k]}</option>)}</select></label>
    </Ventana>
  );
}

// ---------- aluminio por mes (gráficos) ----------
export function Graficos({ D }: { D: DatosColadas }) {
  const S = saldos(D), M: string[] = [];
  { let [y, m] = mesDe(hoy()).split('-').map(Number); for (let k = 0; k < 12; k++) { M.unshift(`${y}-${String(m).padStart(2, '0')}`); m--; if (m < 1) { m = 12; y--; } } }
  const C: Record<string, number[]> = {}, E: Record<string, number[]> = {};
  lineas(D).forEach(([n, m]) => { C[key(n, m)] = M.map(() => 0); E[key(n, m)] = M.map(() => 0); });
  D.movs.forEach((r) => { if (!r.f || r.h) return; const i = M.indexOf(r.f.slice(0, 7)); if (i < 0) return;
    if (r.t === 'C') { const l = D.lotes.find((x) => x.id === r.o); if (l && C[key(l.nave, l.material)]) C[key(l.nave, l.material)][i] += Math.abs(kgAp(r, S) || 0); }
    else if (r.t === 'E') { const l = D.lotes.find((x) => x.id === r.d); if (l && E[key(l.nave, l.material)]) E[key(l.nave, l.material)][i] += Math.abs(r.kg || 0); } });
  const ser = (O: Record<string, number[]>) => Object.keys(O).filter((k) => O[k].some((v) => v > 0)).map((k, i) => { const [n, m] = k.split('|');
    return { k, nombre: nomLinea(D, { nave: n, mat: m }), color: `color-mix(in srgb, ${colorAl(D, m)} ${[100, 55, 80, 40][Math.floor(i / Math.max(1, D.aleaciones.length)) % 4]}%, #1f2937)`, d: O[k].map(Math.round) }; });
  const sc = ser(C), se = ser(E);
  if (!sc.length && !se.length) return <p className="vacio">Sin consumo ni entradas en los últimos 12 meses.</p>;
  const x = M.map((m) => `${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][+m.slice(5) - 1]} ${m.slice(2, 4)}`);
  return (
    <section className="tarjeta-seccion" aria-label="Aluminio por mes">
      <div className="col-hd"><h3>Aluminio por mes</h3><span className="nota" style={{ margin: 0 }}>últimos 12 meses</span></div>
      {sc.length > 0 && <><h4>Consumo</h4><Barras x={x} series={sc} titulo="Consumo de aluminio por mes" /></>}
      {se.length > 0 && <><h4>Entradas</h4><Barras x={x} series={se} titulo="Entradas de aluminio por mes" /></>}
    </section>
  );
}
/** Barras apiladas por mes (cada serie, una nave y aleación), con su leyenda y el total al tocar. */
function Barras({ x, series, titulo }: { x: string[]; series: { k: string; nombre: string; color: string; d: number[] }[]; titulo: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const tot = x.map((_, i) => series.reduce((a, s) => a + s.d[i], 0)), mx = Math.max(1, ...tot);
  const W = 600, H = 200, bw = W / x.length;
  return (
    <div className="col-graf">
      <svg viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label={titulo} width="100%" preserveAspectRatio="none">
        {x.map((lab, i) => { let y0 = H; return <g key={i} onClick={() => setSel(sel === i ? null : i)} style={{ cursor: 'pointer' }}>
          <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
          {series.map((s) => { const h = (s.d[i] / mx) * (H - 8); y0 -= h; return h > 0 ? <rect key={s.k} x={i * bw + bw * 0.15} y={y0} width={bw * 0.7} height={h} fill={s.color} opacity={sel == null || sel === i ? 1 : 0.45} /> : null; })}
          <text x={i * bw + bw / 2} y={H + 16} textAnchor="middle" fontSize="12" fill="currentColor">{lab}</text></g>; })}
      </svg>
      <div className="col-ley">{series.map((s) => <span key={s.k}><span className="col-dot" style={{ background: s.color }} /> {s.nombre}</span>)}</div>
      <p className="nota">{sel == null ? 'Toca un mes para ver sus kilos.' : `${x[sel]}: ${series.filter((s) => s.d[sel]).map((s) => `${s.nombre} ${fmt(s.d[sel])} kg`).join(' · ') || 'nada'} · total ${fmt(tot[sel])} kg`}</p>
    </div>
  );
}
