// Almacén → Informes (trozo 4b, decidido por Cristian el 29/11; como los «informes de consumo por persona» de la app vieja): a cada
// persona se le marcan sus productos y se le hace un informe de lo gastado (resumen, por nave y detalle) para copiar o mandar por correo.
// «Marcar como enviado» deja dónde empieza el siguiente. Las personas, sus artículos y el último envío son el ajuste «informes».
import { useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { bajarArchivo, nuevoPDF } from '../componentes/informes';
import { waLink } from '../componentes/whatsapp';
import { alm, codMaq, fCorta, fLarga, fmt, hoy, plano, textoError, type Catalogo, type Mov } from './datos';

export interface Persona { codigo: string; nombre: string; email?: string; telefono?: string; articulos: string[]; ultimo?: string }
export const personasDe = (c: Catalogo): Persona[] => (((c.ajustesCrudos.get('informes') ?? {}) as { personas?: Persona[] }).personas ?? []).map((p) => ({ ...p, articulos: p.articulos ?? [] }));
const sumarDias = (f: string, n: number) => { const d = new Date(`${f}T12:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

/** La nave de un consumo: la del apunte; si no, la de su máquina; si no, la del almacén de donde sale. */
export function naveDe(c: Catalogo, m: Mov) {
  const centro = m.centro_id ?? c.maquinas.find((x) => x.id === m.activos?.[0])?.centro_id ?? c.almacenes.find((x) => x.id === m.almacen_id)?.centro_id ?? null;
  return centro ? c.centros.find((x) => x.id === centro)?.nombre ?? 'Sin nave' : 'Sin nave';
}
/** El texto del informe (como textoInfPers de la vieja): resumen con el reparto por nave, por nave y el detalle. */
export function textoInforme(c: Catalogo, p: Persona, desde: string, hasta: string) {
  const S = new Set(p.articulos);
  const movs = c.movs.filter((m) => m.tipo === 'salida' && m.fecha >= desde && m.fecha <= hasta && S.has(m.articulo_id)).sort((a, b) => (a.fecha + a.creado).localeCompare(b.fecha + b.creado));
  if (!movs.length) return 'Sin consumos en este periodo.';
  const art = (id: string) => c.articulos.find((a) => a.id === id);
  const q = (n: number, id: string) => `${fmt(Math.round(n * 100) / 100)} ${art(id)?.unidad ?? ''}`.trim();
  const orden = c.centros.map((x) => x.nombre), ordN = (a: string, b: string) => { const i = orden.indexOf(a), j = orden.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b); };
  const tot = new Map<string, number>(), porN = new Map<string, Map<string, number>>();
  movs.forEach((m) => { const n = naveDe(c, m); tot.set(m.articulo_id, (tot.get(m.articulo_id) ?? 0) + m.cantidad);
    if (!porN.has(n)) porN.set(n, new Map()); porN.get(n)!.set(m.articulo_id, (porN.get(n)!.get(m.articulo_id) ?? 0) + m.cantidad); });
  const naves = [...porN.keys()].sort(ordN);
  const L = ['RESUMEN (total)'];
  tot.forEach((v, id) => { const rep = naves.filter((n) => porN.get(n)!.get(id)).map((n) => `${n} ${q(porN.get(n)!.get(id)!, id)}`);
    L.push(`- ${art(id)?.nombre ?? '?'}: ${q(v, id)}${rep.length > 1 || (rep.length === 1 && !rep[0].startsWith('Sin nave')) ? ` (${rep.join(' · ')})` : ''}`); });
  L.push('', 'POR NAVE');
  naves.forEach((n) => { L.push(n.toUpperCase()); porN.get(n)!.forEach((v, id) => L.push(`- ${art(id)?.nombre ?? '?'}: ${q(v, id)}`)); });
  L.push('', 'DETALLE');
  movs.forEach((m) => L.push([fLarga(m.fecha), naveDe(c, m), art(m.articulo_id)?.nombre ?? '?', q(m.cantidad, m.articulo_id), (m.activos ?? []).map((id) => codMaq(c, id)).filter(Boolean).join('/'), m.nota ?? ''].filter(Boolean).join(' · ')));
  return L.join('\n');
}

async function guardarPersonas(c: Catalogo, emp: string, personas: Persona[]) {
  return alm().rpc('guardar_ajuste', { p_empresa: emp, p_clave: 'informes', p_valor: { ...((c.ajustesCrudos.get('informes') ?? {}) as object), personas } });
}

export function Informes({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { puede } = useSesion();
  const P = personasDe(c);
  const [informe, setInforme] = useState<Persona | null>(null);
  const [lleva, setLleva] = useState(false);
  const edita = puede('almacen.dotacion.editar');
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>Informes de lo que se gasta de los productos de cada persona (aceites, taladrinas, consumibles…). Los pistones van en su informe, en Pistones.</p>
      {!P.length && <div className="vacio"><p><b>Todavía no hay personas para los informes.</b></p><p>Llegan con la copia de la app vieja, o se ponen en «Qué lleva cada uno».</p></div>}
      <div className="lista">{P.map((p) => (
        <button key={p.codigo} type="button" className="fila" onClick={() => setInforme(p)}>
          <span className="fila-txt"><b>Informe para {p.nombre}</b><small>{p.articulos.length} productos · {p.ultimo ? `último enviado hasta el ${fLarga(p.ultimo)}` : 'nunca enviado'}</small></span>
          <span className="fila-flecha" aria-hidden="true">›</span></button>))}</div>
      {edita && <button type="button" className="boton sec peq" onClick={() => setLleva(true)}>Qué lleva cada uno</button>}
      {informe && <VentanaInforme c={c} p={informe} edita={edita} alCerrar={() => setInforme(null)} alGuardar={() => { setInforme(null); recargar(); }} />}
      {lleva && <QueLleva c={c} alCerrar={() => setLleva(false)} alGuardar={() => { setLleva(false); recargar(); }} />}
    </>
  );
}

function VentanaInforme({ c, p, edita, alCerrar, alGuardar }: { c: Catalogo; p: Persona; edita: boolean; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const h = hoy();
  const [desde, setDesde] = useState(p.ultimo && p.ultimo < h ? sumarDias(p.ultimo, 1) : h);
  const [hasta, setHasta] = useState(h);
  const d0 = desde > hasta ? hasta : desde;
  const calculado = useMemo(() => textoInforme(c, p, d0, hasta), [c, p, d0, hasta]);
  // el texto se puede retocar antes de mandarlo (como en la vieja); al cambiar las fechas vuelve a salir el calculado
  const [texto, setTexto] = useState(calculado);
  useEffect(() => { setTexto(calculado); }, [calculado]);
  const per = d0 === hasta ? fLarga(d0) : `${fLarga(d0)} al ${fLarga(hasta)}`;
  const wa = waLink(p.telefono, `Hola ${p.nombre}, te paso el consumo de ${per}.\n\n${texto}`);
  async function pdf() {
    try {
      const P = await nuevoPDF();
      P.cabecera(`Consumo de materiales · ${p.nombre}`, per);
      P.doc.setFont('helvetica', 'normal'); P.doc.setFontSize(10);
      texto.split('\n').forEach((l) => { if (P.s.y > 280) { P.doc.addPage(); P.s.y = 18; } P.doc.text(l.replace(/[^\x20-\x7E -ÿ–—‘’“”•€]/g, ''), P.M, P.s.y); P.s.y += 5; });
      await bajarArchivo(P.doc.output('blob'), `consumo-${p.nombre.replace(/\s+/g, '-').toLowerCase()}-${d0}${d0 !== hasta ? `-a-${hasta}` : ''}.pdf`);
    } catch { aviso('No se ha podido hacer el PDF'); }
  }
  const correo = `mailto:${encodeURIComponent(p.email ?? '')}?subject=${encodeURIComponent(`Consumo de materiales · ${per}`)}&body=${encodeURIComponent(`Hola ${p.nombre},\n\nTe paso el consumo de ${per}.\n\n${texto}\n\nUn saludo.`)}`;
  async function copiar() { try { await navigator.clipboard.writeText(texto); aviso('Informe copiado'); } catch { aviso('No se ha podido copiar'); } }
  async function enviado() {
    const P = personasDe(c).map((x) => (x.codigo === p.codigo ? { ...x, ultimo: hasta > (x.ultimo ?? '') ? hasta : x.ultimo } : x));
    const { error } = await guardarPersonas(c, empresa!.id, P);
    if (error) return aviso(textoError(error.message));
    aviso(`Informado hasta el ${fLarga(hasta)}`); alGuardar();
  }
  return (
    <Ventana titulo={`Informe para ${p.nombre}`} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={copiar}>Copiar</button>
      {edita && <button type="button" className="boton" onClick={enviado}>Marcar como enviado</button>}</>}>
      <p className="nota">{p.ultimo ? `Último informe enviado: hasta el ${fLarga(p.ultimo)}. Empieza el día siguiente para no dejar huecos ni repetir.` : 'Es el primer informe: elige desde qué día.'}</p>
      <div className="fila-campos">
        <label className="campo"><span>Desde</span><input type="date" value={desde} max={h} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="campo"><span>Hasta</span><input type="date" value={hasta} max={h} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      <textarea className="texto-informe" rows={14} aria-label="Texto del informe" value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div className="botones-eleccion">
        <a className="boton sec" href={correo} target="_blank" rel="noreferrer">Enviar por correo a {p.nombre}</a>
        <a className="boton sec" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
        <button type="button" className="boton sec" onClick={pdf}>PDF</button>
      </div>
      <p className="nota">«Enviar por correo» y «WhatsApp» abren el mensaje ya escrito{p.email || p.telefono ? '' : `; pon tú a quién (o guarda el correo y el teléfono de ${p.nombre} en «Qué lleva cada uno»)`}. Puedes retocar el texto antes. Después pulsa «Marcar como enviado».</p>
    </Ventana>
  );
}

/** Las personas de los informes y qué productos lleva cada una (tocar el nombre marca o quita el producto). */
function QueLleva({ c, alCerrar, alGuardar }: { c: Catalogo; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [P, setP] = useState<Persona[]>(personasDe(c));
  const [q, setQ] = useState('');
  const pist = c.familias.find((f) => f.codigo === 'piston')?.id;
  const A = c.articulos.filter((a) => !a.baja && a.familia_id !== pist && (!q.trim() || plano(a.nombre).includes(plano(q)))).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const cambia = (i: number, v: Partial<Persona>) => setP((L) => L.map((x, k) => (k === i ? { ...x, ...v } : x)));
  const marca = (codigo: string, art: string) => setP((L) => L.map((x) => (x.codigo === codigo ? { ...x, articulos: x.articulos.includes(art) ? x.articulos.filter((y) => y !== art) : [...x.articulos, art] } : x)));
  async function guardar() {
    if (P.some((x) => !x.nombre.trim())) return aviso('Cada persona necesita un nombre.');
    const { error } = await guardarPersonas(c, empresa!.id, P.map((x) => ({ ...x, nombre: x.nombre.trim(), email: x.email?.trim() || undefined, telefono: x.telefono?.trim() || undefined })));
    if (error) return aviso(textoError(error.message));
    aviso('Guardado'); alGuardar();
  }
  return (
    <Ventana titulo="Qué lleva cada uno" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      {P.map((p, i) => (
        <div key={p.codigo} className="fila-campos">
          <label className="campo"><span>Nombre</span><input value={p.nombre} onChange={(e) => cambia(i, { nombre: e.target.value })} /></label>
          <label className="campo"><span>Correo (opcional)</span><input type="email" value={p.email ?? ''} onChange={(e) => cambia(i, { email: e.target.value })} /></label>
          <label className="campo"><span>Teléfono (opcional)</span><input type="tel" inputMode="tel" value={p.telefono ?? ''} onChange={(e) => cambia(i, { telefono: e.target.value })} /></label>
        </div>))}
      <button type="button" className="boton sec peq" onClick={() => setP((L) => [...L, { codigo: `p${Date.now().toString(36)}`, nombre: '', articulos: [] }])}>+ Persona</button>
      <p className="nota">Toca el nombre para marcar el producto; si lo tocas otra vez se quita.</p>
      <div className="buscar-mas"><input aria-label="Buscar producto" value={q} placeholder="Buscar producto" onChange={(e) => setQ(e.target.value)} /></div>
      <div className="lista">{A.map((a) => (
        <div key={a.id} className="fila"><span className="fila-txt"><b>{a.nombre}</b></span>
          <span className="botones-eleccion">{P.map((p) => { const on = p.articulos.includes(a.id); return (
            <button key={p.codigo} type="button" className={'boton peq' + (on ? '' : ' sec')} aria-pressed={on} aria-label={`${p.nombre || 'Persona'}: ${a.nombre}`} onClick={() => marca(p.codigo, a.id)}>{p.nombre || '?'}</button>); })}</span></div>))}</div>
      <p className="nota">{fCorta(hoy())}: {P.map((p) => `${p.nombre || '?'} ${p.articulos.length}`).join(' · ')} productos.</p>
    </Ventana>
  );
}
