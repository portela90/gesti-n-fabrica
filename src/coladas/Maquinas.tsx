// Coladas → Stock → Máquinas y Previsión de gasto, como la vieja (02-huecos-sin-apuntar.js: vMaquinas y vPrevision).
// Las máquinas son las inyectoras de cada nave del núcleo; cada una trabaja con una de las aleaciones (en la vieja solo «AlSi12 sí o no»).
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { bloques, col, colorAl, dmy, fmt, granallaKg, hoy, key, lineas, mesDe, nombreAl, nombreLinea, nombreNave, nombreTurno, nomMes, type DatosColadas } from './datos';
import { pendientesPlan } from './plan';
import {
  CARG, cargadorRoto, cuentaMaq, desdeCargador, estadoMaq, faseCargador, finDeMes, laborables, mediaCamion, mesSig, prevision, primerEvMaq, relevosDia, turnoAhora,
} from './dia';

const GRANALLA = '#D08A57';

export function Maquinas({ D, recargar, naveF }: { D: DatosColadas; recargar: () => void; naveF?: string }) {
  const { puede } = useSesion();
  const apunta = puede('coladas.apunte.apuntar');
  const [f, setF] = useState(hoy());
  const [u, setU] = useState(() => turnoAhora(D));
  const st = estadoMaq(D, f, u), sinDatos = !primerEvMaq(D);
  async function cambia(ids: string[], patch: (x: { on: boolean; cu: boolean; al: string | null }) => Partial<{ on: boolean; cu: boolean; al: string | null }>, txt?: string) {
    if (!apunta || !ids.length) return;
    const filas = ids.map((m) => { const x = { ...st[m], ...patch(st[m]) }; return { empresa_id: D.emp, fecha: f, turno_id: u, clase: 'maquina', activo_id: m, en_marcha: x.on, granalla: x.cu, aleacion_id: x.al }; });
    const { error } = await col().from('maquinas_eventos').insert(filas);
    if (error) return aviso('No se pudo guardar');
    if (txt) aviso(txt); recargar();
  }
  async function cargador(n: string, roto: boolean) {
    const { error } = await col().from('maquinas_eventos').insert({ empresa_id: D.emp, fecha: f, turno_id: u, clase: 'cargador', centro_id: n, en_marcha: roto });
    if (error) return aviso('No se pudo guardar');
    aviso(`${nombreNave(D, n)}: cargador ${roto ? 'arreglado' : 'roto'} desde ${dmy(f)} ${nombreTurno(D, u).toLowerCase()}`); recargar();
  }
  const als = D.aleaciones.filter((a) => !a.baja);
  const tot = D.naves.reduce((a, n) => { const c = cuentaMaq(D, st, n.id); a.on += c.on; a.c += c.c; return a; }, { on: 0, c: 0 });
  return (
    <section className="tarjeta-seccion" aria-label="Máquinas">
      <p className="nota" style={{ marginTop: 0 }}>{tot.on} en marcha · {tot.c} con granalla de cobre</p>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" max={hoy()} value={f} onChange={(e) => setF(e.target.value || hoy())} /></label>
        <div className="campo"><span>Relevo</span><div className="botones-eleccion" role="group" aria-label="Relevo">{D.turnos.map((t) =>
          <button key={t.id} type="button" className={'boton peq' + (u === t.id ? '' : ' sec')} aria-pressed={u === t.id} onClick={() => setU(t.id)}>{t.nombre}</button>)}</div></div>
      </div>
      {sinDatos && <p className="aviso-linea">Marca qué máquinas están paradas y cuáles llevan granalla de cobre o con qué aleación trabajan. Mientras no marques nada, todas cuentan en marcha con {als[0]?.nombre ?? 'la primera aleación'} y sin granalla de cobre.</p>}
      <p className="nota">Toca el nombre para ponerla en marcha o pararla, «Granalla» para lo que lleva y la aleación para cambiarla. Cada cambio se guarda con la fecha de arriba{f !== hoy() ? ` (${dmy(f)})` : ' (hoy)'} y el relevo elegido, y sigue igual en los relevos siguientes hasta que la vuelvas a cambiar.</p>
      {D.naves.filter((n) => !naveF || naveF === n.id).map((n) => {
        const c = cuentaMaq(D, st, n.id), roto = cargadorRoto(D, f, u, n.id), fz = faseCargador(D, f, u, n.id), ms = D.maquinas.filter((m) => m.nave === n.id);
        return (
          <div key={n.id} className="col-maq-nave">
            <div className={'col-carg' + (roto ? ' roto' : '')}><span><b>Cargador de bebederos: </b>{roto ? 'ROTO (solo lingote)' : fz === 'recupera' ? 'funciona · recuperando bebederos' : 'funciona'}</span>
              {apunta && <button type="button" className="boton sec peq" onClick={() => cargador(n.id, roto)}>{roto ? 'Ya funciona' : 'Marcar roto'}</button>}</div>
            <div className="col-maq-tit"><b>{n.nombre}</b><span className="nota" style={{ margin: 0 }}>{c.on} en marcha · {c.c} con granalla de cobre{als.map((a) => ` · ${c.al[a.id] || 0} ${a.nombre}`).join('')}</span>
              {apunta && <><button type="button" className="boton sec peq" onClick={() => cambia(ms.filter((m) => !st[m.id].on).map((m) => m.id), () => ({ on: true }), `${n.nombre}: todas en marcha`)}>Todas en marcha</button>
                <button type="button" className="boton sec peq" onClick={() => cambia(ms.filter((m) => st[m.id].on).map((m) => m.id), () => ({ on: false }), `${n.nombre}: todas paradas`)}>Todas paradas</button></>}</div>
            {!ms.length && <p className="nota">Esta nave no tiene máquinas dadas de alta (Configuración → Máquinas).</p>}
            <div className="col-maq-grid">{ms.map((m) => { const x = st[m.id];
              return (
                <div key={m.id} className={'col-maq' + (x.on ? ' on' : '')} style={{ borderColor: x.on ? colorAl(D, x.al) : undefined }}>
                  <button type="button" className="col-maq-on" aria-pressed={x.on} aria-label={`${m.codigo}${x.on ? ' en marcha' : ' parada'}`} disabled={!apunta} onClick={() => cambia([m.id], (y) => ({ on: !y.on }))}>
                    <b>{m.codigo}</b><span>{x.on ? 'En marcha' : 'Parada'}</span></button>
                  <div className="col-maq-op">
                    <button type="button" className="boton peq sec" aria-pressed={x.cu} aria-label={`${m.codigo} con granalla de cobre`} disabled={!apunta} onClick={() => cambia([m.id], (y) => ({ cu: !y.cu }))}
                      style={x.cu ? { background: GRANALLA, color: '#fff' } : undefined}>Granalla</button>
                    {als.length > 1 && <select aria-label={`Aleación de ${m.codigo}`} value={x.al ?? ''} disabled={!apunta} onChange={(e) => cambia([m.id], () => ({ al: e.target.value }))}>
                      {als.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>}
                  </div>
                </div>); })}</div>
          </div>);
      })}
    </section>
  );
}

export function Prevision({ D, naveF, matF }: { D: DatosColadas; naveF?: string; matF?: string }) {
  const P = prevision(D), { B } = bloques(D), h = hoy(), mes = mesDe(h), fin = finDeMes(mes), T = D.turnos.length || 3;
  const hayHoy = D.movs.some((r) => r.t === 'C' && r.f === h && !r.h);
  const restan = Math.max(0, Math.round((laborables(D, h, fin) - (hayHoy ? relevosDia(D, h) / T : 0)) * 100) / 100);
  const sig = mesSig(mes), diasSig = laborables(D, `${sig}-01`, finDeMes(sig));
  const filas = lineas(D).filter(([n, m]) => (!naveF || naveF === n) && (!matF || matF === m)).map(([n, m]) => {
    const k = key(n, m), x = P.lineas[k], b = B[k], mc = mediaCamion(D, m);
    const kgf = b && b.fa > 0 ? b.kg / b.fa : mc.kg && mc.fa ? mc.kg / mc.fa : 25000 / 37;
    // los camiones del Plan de este mes que aún no han llegado (como la vieja)
    const prev = pendientesPlan(D).filter((e) => e.k === k && e.f > h && e.f.slice(0, 7) === mes).reduce((t, e) => t + (Number(e.fa) || 0), 0);
    return { k, b, kgf, prev, resto: x.dia * restan, sg: x.dia * diasSig, ...x };
  }).filter((x) => x.maq > 0 || (x.b && x.b.fa > 0));
  const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('es-ES');
  const cam = (f: number, mt: string) => (f > 0 ? ` ≈ ${(Math.round((f / mediaCamion(D, mt).fa) * 10) / 10).toLocaleString('es-ES')} cam.` : '');
  const avisos: string[] = [];
  filas.forEach((x) => { const disp = (x.b ? x.b.fa : 0) + x.prev, falta = x.resto - disp;
    if (falta > 0.5) avisos.push(`${nombreLinea(D, x.nave, x.mat)}: para acabar el mes faltan unos ${fmt(Math.ceil(falta))} fardos${cam(falta, x.mat)} (tienes ${fmt(x.b ? x.b.fa : 0)} en nave y externo${x.prev ? ` + ${fmt(x.prev)} previstos` : ''}).`); });
  D.naves.filter((n) => !naveF || naveF === n.id).forEach((n) => {
    const e = desdeCargador(D, n.id); if (!e) return; const ls = filas.filter((x) => x.nave === n.id && x.rRoto);
    avisos.unshift(`${n.nombre}: cargador de bebederos ROTO desde el ${dmy(e.f)} (${nombreTurno(D, e.u).toLowerCase()}). Se funde solo lingote${ls.length ? `: ahora ${ls.map((x) => `${nombreAl(D, x.mat)} ${f1(x.diaAhora)} f/día (${x.rRoto! >= 1 ? '+' : ''}${Math.round((x.rRoto! - 1) * 100)}%)`).join(', ')}` : '; cuando haya datos de otras veces, la app calculará cuánto sube'}. Esos relevos no cuentan para el consumo normal.`);
  });
  D.naves.filter((n) => !naveF || naveF === n.id).forEach((n) => { if (filas.some((x) => x.nave === n.id && x.fase === 'recupera'))
    avisos.unshift(`${n.nombre}: cargador arreglado, se están metiendo los bebederos acumulados; el consumo de lingote estará más bajo unos relevos y tampoco cuenta para el consumo normal.`); });
  const gk = granallaKg(D), ns = D.naves.filter((n) => !naveF || naveF === n.id);
  const gTot = matF ? 0 : ns.reduce((a, n) => a + P.gran[n.id].dia, 0), gMaq = matF ? 0 : ns.reduce((a, n) => a + P.gran[n.id].maq, 0);
  if (gTot > 0 && gk < gTot * restan) avisos.push(`Granalla de cobre: para acabar el mes faltan unos ${fmt(gTot * restan - gk)} kg.`);
  const nuevo = filas.some((x) => x.fuente === 'media') || D.naves.some((n) => P.gran[n.id].maq > 0 && P.gran[n.id].fuente === 'media');
  const nsig = nomMes(sig).split(' ')[0];
  return (
    <section className="tarjeta-seccion" aria-label="Previsión de gasto">
      <p className="nota" style={{ marginTop: 0 }}>Quedan {restan.toLocaleString('es-ES')} día{restan === 1 ? '' : 's'} de trabajo este mes.</p>
      <div className="tabla-scroll"><table className="tabla-inventario col-hist col-prev" aria-label="Previsión">
        <thead><tr><th>Línea</th><th className="num">Máquinas</th><th className="num">Al día</th><th className="num">Días en nave</th><th className="num">Resto del mes</th><th className="num">{nsig.charAt(0).toUpperCase() + nsig.slice(1)}</th></tr></thead>
        <tbody>
          {filas.map((x) => <tr key={x.k}>
            <td><span className="col-dot" style={{ background: colorAl(D, x.mat) }} /> {nombreNave(D, x.nave)}<small className="nota col-solo-movil">{x.maq} máquinas</small><small className="nota" style={{ display: 'block', margin: 0 }}>{nombreAl(D, x.mat)}{x.fuente === 'recta' && x.pend != null ? ` · ${x.pend < 0 ? `cada máquina parada suma ${f1(-x.pend * T)} f/día` : `cada máquina en marcha suma ${f1(x.pend * T)} f/día`}` : ''}</small></td>
            <td className="num">{x.maq}</td>
            <td className="num"><b>{f1(x.diaAhora)} f</b><small className="nota" style={{ display: 'block', margin: 0 }}>{fmt(x.diaAhora * x.kgf)} kg</small>
              {x.fase !== 'ok' && <small className="nota" style={{ display: 'block', margin: 0, color: '#b45309' }}>{x.fase === 'roto' ? 'cargador roto' : 'recuperando bebederos'}{(x.fase === 'roto' ? x.rRoto : x.rRecup) ? '' : ` · normal ${f1(x.dia)} f`}</small>}</td>
            <td className="num">{x.diaAhora > 0 && x.b ? String(Math.floor(x.b.faN / x.diaAhora)) : '—'}</td>
            <td className="num">{fmt(Math.ceil(x.resto))} f<small className="nota" style={{ display: 'block', margin: 0 }}>{fmt(x.resto * x.kgf)} kg</small></td>
            <td className="num">{fmt(Math.ceil(x.sg))} f<small className="nota" style={{ display: 'block', margin: 0 }}>{fmt((x.sg * x.kgf) / 1000)} t{cam(x.sg, x.mat)}</small></td></tr>)}
          {(gMaq > 0 || gTot > 0) && <tr><td><span className="col-dot" style={{ background: GRANALLA }} /> Granalla de cobre<small className="nota" style={{ display: 'block', margin: 0 }}>{ns.filter((n) => P.gran[n.id].maq).map((n) => `${n.nombre} ${f1(P.gran[n.id].dia)} kg/día`).join(' · ')}</small></td>
            <td className="num">{gMaq}</td><td className="num"><b>{f1(gTot)} kg</b></td><td className="num">{gTot > 0 ? String(Math.floor(gk / gTot)) : '—'}</td><td className="num">{fmt(gTot * restan)} kg</td><td className="num">{fmt(gTot * diasSig)} kg</td></tr>}
        </tbody></table></div>
      {avisos.map((t) => <p key={t} className="aviso-linea">{t}</p>)}
      <p className="nota">{nuevo ? 'Estimación inicial con el gasto medio real. ' : ''}{P.relevos ? `Aprendido de ${P.relevos} relevo${P.relevos === 1 ? '' : 's'} con consumo y máquinas registradas. ` : ''}Con 8 relevos y distintas cantidades de máquinas en marcha, la app calcula cuánto cambia el gasto de lingote al parar o arrancar máquinas (con máquinas paradas hay menos bebederos y se funde más lingote). Los días cuentan según el calendario de relevos. El mes siguiente equivale a {diasSig.toLocaleString('es-ES')} días completos.</p>
    </section>
  );
}
export { CARG };
