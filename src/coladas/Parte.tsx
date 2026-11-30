// Coladas: el parte, como la vieja (01 vParte: «Parte del día», lo que Cristian le pasa a su jefe cada mañana; 03c textoParteCompras:
// el parte para compras al acabar el recuento diario; botonesEnviar: WhatsApp, correo o compartir con un toque, con el destinatario
// guardado en el ajuste «envio_parte»). Cada nave con su aleación por separado, nunca mezcladas.
import { kg3, kgCorto } from './cobre';
import { useState } from 'react';
import { aviso, Ventana } from '../componentes/basicos';
import { bloques, col, colorAl, dmy, fmt, granallaKg, hoy, key, kgAp, lineas, nombreAl, nombreNave, nomLote, saldos, sumarDias, type Bloque, type DatosColadas } from './datos';
import { relevosDia } from './dia';

const GRANALLA = '#D08A57';
const NOMDIAL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fDate = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
const mayus = (s: string) => s.toUpperCase();

/** El último día COMPLETO con consumo (si no, el último con consumo). */
export function diaParte(D: DatosColadas) {
  const h = hoy(), f = D.movs.filter((r) => r.t === 'C' && !r.h && r.f).map((r) => r.f).sort(), a = f.filter((x) => x < h);
  return a.length ? a[a.length - 1] : f.length ? f[f.length - 1] : null;
}

function granallaDia(D: DatosColadas, ud: string | null) {
  const gc: Record<string, number> = { tot: 0 };
  D.movs.forEach((r) => { if (r.t === 'G' && !r.aj && r.f === ud && typeof r.kg === 'number' && r.kg < 0) { const n = r.nv || ''; gc[n] = (gc[n] || 0) - r.kg; gc.tot -= r.kg; } });
  const naves = D.naves.filter((n) => gc[n.id]).map((n) => `${n.nombre} ${fmt(gc[n.id])} kg`).concat(gc[''] ? [`sin nave ${fmt(gc[''])} kg`] : []);
  return { tot: gc.tot, naves };
}

export function textoParte(D: DatosColadas, P: Record<string, Bloque>, ud: string | null) {
  const gk = granallaKg(D, ud), gc = granallaDia(D, ud);   // lo que quedaba al cierre de ese día (como el aluminio)
  const L = [`PARTE ${ud ? dmy(ud) : '—'}`];
  lineas(D).map(([n, m]) => P[key(n, m)]).filter((x) => x && (x.fa > 0 || x.kg > 0 || x.cUdFa > 0)).forEach((x) => {
    L.push(''); L.push(`${mayus(nombreNave(D, x.nave))} · ${nombreAl(D, x.mat)}`);
    L.push(`  Consumido: ${fmt(x.cUdFa)} fardos  (${fmt(x.cUd)} kg)`);
    L.push(`  En nave: ${fmt(x.faN)} f (${fmt(x.kgN)} kg)  ·  Externo: ${fmt(x.faE)} f (${fmt(x.kgE)} kg)`);
    L.push(`  Total: ${fmt(x.fa)} fardos  (${fmt(x.kg)} kg)`);
    if (x.dias != null) L.push(`  Material en nave para ${x.dias} día${x.dias === 1 ? '' : 's'}`);
  });
  L.push(''); L.push('GRANALLA DE COBRE');
  L.push(`  Consumido: ${fmt(gc.tot)} kg${gc.naves.length > 1 ? `  (${gc.naves.join(' · ')})` : ''}`);
  L.push(`  Quedan: ${fmt(gk)} kg`);
  return L.join('\n');
}

/** Stock → Parte del día. */
export function ParteDia({ D, pasaF, ubi, recargar }: { D: DatosColadas; pasaF: (n: string, m: string) => boolean; ubi: '' | 'nave' | 'externo'; recargar: () => void }) {
  const [dia, setDia] = useState('');
  const [copiar, setCopiar] = useState(false);
  const h = hoy(), ud = dia && dia <= h ? dia : diaParte(D);
  const P = ud ? bloques(D, ud, ud).B : bloques(D).B, ahora = bloques(D).B;
  const gk = granallaKg(D, ud), gc = granallaDia(D, ud);   // lo que quedaba al cierre de ese día (como el aluminio)
  const filas = lineas(D).map(([n, m]) => P[key(n, m)]).filter((x) => x && (x.fa > 0 || x.kg > 0 || x.cUdFa > 0) && pasaF(x.nave, x.mat));
  const despues = !!ud && ud < h && D.movs.some((r) => !r.h && r.f > ud && ['C', 'A', 'E', 'T'].includes(r.t));
  const dual = (fa: number, kg: number, fuerte?: boolean, cls = '') => <td className={`r num ${cls}`}><div style={fuerte ? { fontWeight: 600 } : undefined}>{fmt(fa)} f</div><div className="nota" style={{ margin: 0 }}>{fmt(kg)} kg</div></td>;
  const sinMat = lineas(D).some(([n, m]) => !pasaF(n, m));
  return (
    <section className="tarjeta-seccion" aria-label="Parte del día">
      <div className="col-hd"><h3>Parte del {ud ? dmy(ud) : '—'}</h3>
        <input type="date" max={h} value={ud ?? ''} aria-label="Día del parte" onChange={(e) => setDia(e.target.value || '')} style={{ width: 'auto' }} />
        {dia && <button type="button" className="boton sec peq" onClick={() => setDia('')}>Último día</button>}
        <button type="button" className="boton sec peq" onClick={() => setCopiar(true)}>Copiar parte</button></div>
      {despues && <p className="aviso-linea">Este parte es al cierre del {dmy(ud)}. Con lo apuntado después, en nave hay ahora: {lineas(D).filter(([n, m]) => pasaF(n, m) && ahora[key(n, m)] && (ahora[key(n, m)].faN || P[key(n, m)].faN))
        .map(([n, m]) => `${nombreNave(D, n)} ${nombreAl(D, m)} ${fmt(ahora[key(n, m)].faN)} f`).join(' · ')}.</p>}
      {ud === h && <p className="aviso-linea">Hoy aún no ha terminado: el consumo y el stock son los apuntados hasta ahora.</p>}
      {filas.length ? <div className="tabla-scroll"><table className={`tabla-inventario col-parte${ubi === 'nave' ? ' solo-n' : ubi === 'externo' ? ' solo-e' : ''}`}>
        <thead><tr><th>Nave y aleación</th><th className="r">Consumido</th><th className="r c-n">En nave</th><th className="r c-e">En externo</th><th className="r c-t">Total</th><th className="r">Días</th></tr></thead>
        <tbody>{filas.map((x) => <tr key={key(x.nave, x.mat)}>
          <td><span className="col-dot" style={{ background: colorAl(D, x.mat) }} /> {nombreNave(D, x.nave)}<div className="nota" style={{ margin: 0 }}>{nombreAl(D, x.mat)}</div></td>
          {dual(x.cUdFa, x.cUd, true)}{dual(x.faN, x.kgN, false, 'c-n')}{dual(x.faE, x.kgE, false, 'c-e')}
          <td className="r num c-t"><div>{fmt(x.fa)} f</div><div className="nota" style={{ margin: 0 }}>{fmt(x.kg)} kg</div><div className="nota col-solo-movil" style={{ margin: 0 }}>nave {fmt(x.faN)} · ext. {fmt(x.faE)}</div></td>
          <td className="r num">{x.dias != null ? String(x.dias) : '—'}</td></tr>)}
          {!sinMat && <tr><td><span className="col-dot" style={{ background: GRANALLA }} /> Granalla de cobre{gc.naves.length > 0 && <div className="nota" style={{ margin: 0 }}>{gc.naves.join(' · ')}</div>}</td>
            <td className="r num"><b>{fmt(gc.tot)} kg</b></td><td className="r num c-n">{fmt(gk)} kg<div className="nota" style={{ margin: 0 }}>quedan</div></td><td className="r num nota c-e">—</td>
            <td className="r num c-t">{fmt(gk)} kg<div className="nota" style={{ margin: 0 }}>quedan</div></td><td className="r num nota">—</td></tr>}
        </tbody></table></div> : <p className="nota">Sin existencias.</p>}
      <p className="nota">Cada nave con su aleación por separado, sin mezclar. Arriba los fardos, debajo los kilos. «Copiar parte» lo deja listo para pegarlo en un correo o en WhatsApp (siempre lleva todo, sin el filtro).</p>
      {copiar && <VentanaTexto D={D} titulo={`Parte del ${ud ? dmy(ud) : '—'}`} texto={textoParte(D, P, ud)} asunto={`Parte de aluminio ${ud ? dmy(ud) : ''}`} alCerrar={() => setCopiar(false)} recargar={recargar} />}
    </section>
  );
}

/** El parte para compras (al acabar el recuento diario): consumo del día anterior y lo que queda de cada colada en nave y externo. */
export function textoParteCompras(D: DatosColadas) {
  const S = saldos(D), h = hoy();
  // el día anterior que se trabajó
  let fa = sumarDias(h, -1);
  for (let k = 0; relevosDia(D, fa) === 0 && k < 10; k++) fa = sumarDias(fa, -1);
  const L = [`PARTE DE ALUMINIO · ${NOMDIAL[fDate(h).getDay()]} ${h.split('-').reverse().join('/')}`];
  const hs = D.naves.filter((n) => recuentoHoy(D, n.id)).map((n) => `${n.nombre} a las ${ultRecuento(D, n.id)!.hora}`);
  if (hs.length) L.push(`(recuento: ${hs.join(', ')})`);
  lineas(D).forEach(([n, m]) => {
    const lt = D.lotes.filter((l) => l.nave === n && l.material === m);
    const cons = D.movs.filter((r) => r.t === 'C' && r.f === fa && lt.some((l) => l.id === r.o));
    const byE = (a: typeof lt) => a.sort((x, y) => (x.entrada || '').localeCompare(y.entrada || ''));
    const nave = byE(lt.filter((l) => l.donde !== 'externo' && S[l.id] && S[l.id].fa > 0)), ext = byE(lt.filter((l) => l.donde === 'externo' && S[l.id] && S[l.id].fa > 0));
    if (!cons.length && !nave.length && !ext.length) return;
    const sum = (a: typeof lt) => a.reduce((s, l) => s + S[l.id].fa, 0), sumK = (a: typeof lt) => a.reduce((s, l) => s + S[l.id].kg, 0);
    L.push(''); L.push(`${mayus(nombreNave(D, n))} · ${mayus(nombreAl(D, m))}`);
    const cf = cons.reduce((s, r) => s + (r.fa || 0), 0), ck = cons.reduce((s, r) => s + Math.abs(kgAp(r, S)), 0);
    const porT = D.turnos.map((t) => [t.nombre, cons.filter((r) => r.u === t.id).reduce((s, r) => s + (r.fa || 0), 0)] as [string, number]).filter((x) => x[1]);
    L.push(`Consumo del ${NOMDIAL[fDate(fa).getDay()]} ${dmy(fa)}: ${fmt(cf)} fardos · ${fmt(ck)} kg${porT.length ? ` (${porT.map(([u, v]) => `${u.toLowerCase()} ${v}`).join(', ')})` : ''}`);
    const pc: Record<string, number> = {}; cons.forEach((r) => { pc[r.o!] = (pc[r.o!] || 0) + (r.fa || 0); });
    const pcL = Object.keys(pc).map((id) => `${nomLote(D, id)} ${pc[id]} f`);
    if (pcL.length) L.push(`  Por colada: ${pcL.join(', ')}`);
    L.push(`Queda en nave: ${fmt(sum(nave))} f · ${fmt(sumK(nave))} kg`); nave.forEach((l) => L.push(`  ${l.nombre}: ${fmt(S[l.id].fa)} f · ${fmt(S[l.id].kg)} kg`));
    L.push(`Queda en externo: ${fmt(sum(ext))} f · ${fmt(sumK(ext))} kg`); ext.forEach((l) => L.push(`  ${l.nombre}: ${fmt(S[l.id].fa)} f · ${fmt(S[l.id].kg)} kg`));
    L.push(`Total ${nombreNave(D, n)} · ${nombreAl(D, m)}: ${fmt(sum(nave) + sum(ext))} f · ${fmt(sumK(nave) + sumK(ext))} kg`);
  });
  const gk = granallaKg(D, fa); L.push(''); L.push('GRANALLA DE COBRE');
  // con decimales, como la hoja del cobre, y por relevo y por nave (como la vieja, 30/11)
  const G = D.movs.filter((r) => r.t === 'G' && !r.aj && r.f === fa && typeof r.kg === 'number' && r.kg < 0), gc = G.reduce((s, r) => s - (r.kg ?? 0), 0), nH = G.filter((r) => r.extra?.cg).length;
  L.push(`Consumo del ${NOMDIAL[fDate(fa).getDay()]} ${dmy(fa)}: ${kg3(gc)} kg${nH ? ` (${nH} carga${nH === 1 ? '' : 's'} de la hoja)` : ''}`);
  const porT = D.turnos.map((t) => [t.nombre, G.filter((r) => r.u === t.id).reduce((s, r) => s - (r.kg ?? 0), 0)] as const).filter((x) => x[1] > 0);
  if (porT.length) L.push(`  Por relevo: ${porT.map(([u, v]) => `${u.toLowerCase()} ${kg3(v)} kg`).join(' · ')}`);
  const porN = D.naves.map((n) => [n.nombre, G.filter((r) => r.nv === n.id).reduce((s, r) => s - (r.kg ?? 0), 0)] as const).filter((x) => x[1] > 0);
  if (porN.length > 1) L.push(`  Por nave: ${porN.map(([n, v]) => `${n} ${kg3(v)} kg`).join(' · ')}`);
  L.push(`Quedan: ${kgCorto(gk)} kg`);
  return L.join('\n');
}
export const ultRecuento = (D: DatosColadas, n: string) => { const x = D.recuentos.filter((r) => r.nave === n); return x.length ? x[x.length - 1] : null; };
export const recuentoHoy = (D: DatosColadas, n: string) => { const x = ultRecuento(D, n); return !!x && new Date(x.ts).toDateString() === new Date().toDateString(); };

/** Ventana con el texto para copiar y mandar. */
export function VentanaTexto({ D, titulo, texto, asunto, alCerrar, recargar }: { D: DatosColadas; titulo: string; texto: string; asunto: string; alCerrar: () => void; recargar: () => void }) {
  async function copiarlo() {
    try { await navigator.clipboard.writeText(texto); aviso('Parte copiado'); alCerrar(); } catch { aviso('Selecciona el texto y cópialo'); }
  }
  return (
    <Ventana titulo={titulo} alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cerrar</button><button type="button" className="boton" onClick={copiarlo}>Copiar parte</button></>}>
      <textarea readOnly value={texto} aria-label="Texto del parte" className="col-parte-txt" onFocus={(e) => e.target.select()} />
      <BotonesEnviar D={D} texto={texto} asunto={asunto} recargar={recargar} />
    </Ventana>
  );
}

/** WhatsApp abre el chat con el parte ya escrito (directo al del destinatario si está guardado su móvil); Correo abre el correo con asunto
 *  y texto; «Para quién» se guarda en el ajuste «envio_parte». */
export function BotonesEnviar({ D, texto, asunto, recargar }: { D: DatosColadas; texto: string; asunto: string; recargar: () => void }) {
  const [dest, setDest] = useState(D.envioParte);
  const [poner, setPoner] = useState(false);
  const para = dest.tel || dest.email ? `Para: ${[dest.tel ? `+${dest.tel}` : '', dest.email].filter(Boolean).join(' · ')} (cambiar)` : 'Elegir a quién se manda';
  const compartir = typeof navigator !== 'undefined' && 'share' in navigator;
  return (
    <div className="col-env">
      <div className="botones-eleccion">
        <button type="button" className="boton sec peq" onClick={() => window.open(`https://wa.me/${dest.tel || ''}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')}>WhatsApp</button>
        <button type="button" className="boton sec peq" onClick={() => { location.href = `mailto:${encodeURIComponent(dest.email || '').replace(/%2C/gi, ',').replace(/%40/g, '@')}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`; }}>Correo</button>
        {compartir && <button type="button" className="boton sec peq" onClick={async () => { try { await navigator.share({ title: asunto, text: texto }); } catch { /* cancelado */ } }}>Compartir…</button>}
      </div>
      <button type="button" className="boton-texto" onClick={() => setPoner(true)}>{para}</button>
      {poner && <PonerDestino D={D} dest={dest} alCerrar={() => setPoner(false)} alGuardar={(d) => { setDest(d); setPoner(false); recargar(); }} />}
    </div>
  );
}

function PonerDestino({ D, dest, alCerrar, alGuardar }: { D: DatosColadas; dest: { tel?: string; email?: string }; alCerrar: () => void; alGuardar: (d: { tel: string; email: string }) => void }) {
  const [tel, setTel] = useState(dest.tel ?? '');
  const [email, setEmail] = useState(dest.email ?? '');
  async function guardar() {
    const v = { tel: tel.replace(/[^\d]/g, ''), email: email.trim() };
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'envio_parte', p_valor: v });
    if (error) return aviso('No se pudo guardar');
    aviso('Destinatario guardado'); alGuardar(v);
  }
  return (
    <Ventana titulo="¿A quién se manda el parte?" alCerrar={alCerrar} pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button><button type="button" className="boton" onClick={guardar}>Guardar</button></>}>
      <label className="campo"><span>Móvil para WhatsApp (con prefijo, p. ej. 34600111222). Vacío para elegir el chat cada vez.</span><input inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} /></label>
      <label className="campo"><span>Correo del destinatario (puedes poner varios separados por comas). Vacío para elegirlo cada vez.</span><input inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
    </Ventana>
  );
}
