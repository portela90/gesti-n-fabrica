// Almacén → Investigar → «Con el aluminio de Coladas» (decidido por Cristian el 30/11): lo que en la vieja se preguntaba en el buscador de
// Coladas y mezclaba las dos cosas. Por tonelada de aluminio (pistones y gasto por nave y mes) y por hornero (tolvas, pistones y roturas
// por cada 10 relevos). Los kilos y quién estaba en cada relevo los deja Coladas en el núcleo; aquí solo se leen.
import { useEffect, useMemo, useState } from 'react';
import { nucleo } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { useOrdenador } from '../componentes/Tabla';
import { fmt, hoy, nomMes, sumarDias, todas, type Catalogo } from './datos';
import { apuntes, eur } from './investigar';
import { usePistones } from './Pistones';
import { useEjes } from './Ejes';
import { confRecambios } from './recambios';
import { media10, mesesAtras, porHornero, porTonelada, QUE, type Prod, type Que, type RelevoP, type Turno } from './cruces';

const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-ES');
const f2 = (n: number) => (Math.round(n * 100) / 100).toLocaleString('es-ES');

export function Cruces({ c }: { c: Catalogo }) {
  const { empresa } = useSesion();
  const ordenador = useOrdenador();   // en el móvil, lista en vez de tabla (no cabe)
  const { P } = usePistones(c);
  const { D: E } = useEjes(c);
  const [prod, setProd] = useState<Prod[] | null>(null);
  const [rel, setRel] = useState<RelevoP[] | null>(null);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [que, setQue] = useState<Que>('tol');
  const [puesto, setPuesto] = useState<'carga' | 'cuchara'>('carga');
  const [dias, setDias] = useState(90);
  const [nave, setNave] = useState('');
  const h = hoy();
  useEffect(() => {
    const e = empresa!.id, desde = sumarDias(h, -400);
    void Promise.all([
      todas<Prod>((a, b) => nucleo().from('produccion').select('periodo, centro_id, activo_id, kg').eq('empresa_id', e).like('periodo', 'mes:%').range(a, b)),
      todas<RelevoP>((a, b) => nucleo().from('relevos_personas').select('fecha, centro_id, turno_id, puesto, personas').eq('empresa_id', e).gte('fecha', desde).range(a, b)),
      nucleo().from('turnos').select('id, nombre').eq('empresa_id', e),
    ]).then(([p, r, t]) => { setProd(p); setRel(r); setTurnos((t.data ?? []) as Turno[]); }).catch(() => { setProd([]); setRel([]); });
  }, [empresa, h]);
  const A = useMemo(() => (P && E ? apuntes(c, P, E) : null), [c, P, E]);
  const conPrecio = c.precios.size > 0;
  if (!prod || !rel || !A) return <p className="cargando" aria-busy="true">Cargando…</p>;

  const meses = mesesAtras(h, 6), T = porTonelada(c, A, prod, meses, h);
  const tot = new Map<string, { t: number; np: number; eu: number }>();
  T.forEach((x) => { const y = tot.get(x.nave) ?? { t: 0, np: 0, eu: 0 }; y.t += x.t; y.np += x.np; y.eu += x.ep + x.er + x.es; tot.set(x.nave, y); });
  const H = porHornero(c, P, confRecambios(c), rel, turnos, sumarDias(h, -(dias - 1)), h, que, puesto, nave || null), med = media10(H);
  const top = H[0], veces = med && top ? top.por10 / med : 0;
  const per = `los últimos ${dias} días`, nomP = puesto === 'carga' ? 'horneros' : 'cuchara';
  return (
    <section aria-label="Con el aluminio de Coladas">
      <h3 className="titulo-ir">Con el aluminio de Coladas</h3>
      <section className="tarjeta-seccion" aria-label="Por tonelada de aluminio">
        <h4 className="subtitulo" style={{ margin: 0 }}>Por tonelada de aluminio</h4>
        {!prod.length ? <p className="nota">Coladas aún no ha dejado los kilos de aluminio gastados: salen en cuanto alguien abra Coladas.</p> : <>
          <p className="res-frase">{[...tot].map(([n, y]) => `${n}: ${y.t ? `${f2(y.np / y.t)} pistones por tonelada${conPrecio ? ` y ${eur(y.eu / y.t)} por tonelada` : ''}` : 'sin consumo de aluminio'} (${f1(y.t)} t)`).join(' · ')}{tot.size ? '.' : 'Sin datos en los últimos 6 meses.'}</p>
          {!ordenador ? <div className="lista" aria-label="Por mes y nave">{T.map((x) => <div key={x.mes + x.nave} className="fila">
            <span className="fila-txt"><b>{may(nomMes(x.mes))} · {x.nave}</b><small>{f1(x.t)} t · {fmt(x.np)} pistones{x.t ? ` (${f2(x.np / x.t)} por t)` : ''}
              {conPrecio ? ` · pistones ${eur(x.ep)}, ejes ${eur(x.er)}, consumibles ${eur(x.es)}` : ''}</small></span>
            {conPrecio && <span className="fila-cifra"><b>{x.t ? eur((x.ep + x.er + x.es) / x.t) : '—'}</b><small>por t</small></span>}</div>)}</div>
          : <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Por mes y nave">
            <thead><tr><th>Mes</th><th>Nave</th><th className="num">Toneladas</th><th className="num">Pistones</th><th className="num">Por tonelada</th>
              {conPrecio && <><th className="num">Pistones €</th><th className="num">Ejes €</th><th className="num">Consumibles €</th><th className="num">€ por t</th></>}</tr></thead>
            <tbody>{T.map((x) => <tr key={x.mes + x.nave}><td>{may(nomMes(x.mes))}</td><td>{x.nave}</td><td className="num">{f1(x.t)}</td><td className="num">{fmt(x.np)}</td>
              <td className="num">{x.t ? f2(x.np / x.t) : '—'}</td>
              {conPrecio && <><td className="num">{eur(x.ep)}</td><td className="num">{eur(x.er)}</td><td className="num">{eur(x.es)}</td><td className="num">{x.t ? eur((x.ep + x.er + x.es) / x.t) : '—'}</td></>}</tr>)}</tbody>
          </table></div>}
          <p className="nota">El aluminio se apunta por nave, no por máquina: los pistones y el gasto de las máquinas de cada nave entre las toneladas que se gastaron en ella (las deja Coladas).</p>
        </>}
      </section>
      <section className="tarjeta-seccion" aria-label="Por hornero">
        <h4 className="subtitulo" style={{ margin: 0 }}>Por hornero</h4>
        <div className="chips" role="group" aria-label="Qué">
          {(Object.keys(QUE) as Que[]).map((k) => <button key={k} type="button" className="chip" aria-pressed={que === k} onClick={() => setQue(k)}>{may(QUE[k])}</button>)}</div>
        <div className="fila-campos">
          <label className="campo"><span>Puesto</span><select value={puesto} onChange={(e) => setPuesto(e.target.value as 'carga' | 'cuchara')}><option value="carga">Horneros (carga)</option><option value="cuchara">Cuchara</option></select></label>
          <label className="campo"><span>Nave</span><select value={nave} onChange={(e) => setNave(e.target.value)}><option value="">Todas</option>{c.centros.filter((n) => !n.baja).map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>
          <label className="campo"><span>Periodo</span><select value={dias} onChange={(e) => setDias(Number(e.target.value))}>{[30, 90, 180, 365].map((d) => <option key={d} value={d}>Últimos {d} días</option>)}</select></label>
        </div>
        {!rel.length ? <p className="nota">Coladas aún no ha dejado quién estaba en cada relevo: sale en cuanto alguien abra Coladas.</p>
          : !H.some((x) => x.seg + x.dia > 0) ? <p className="res-frase">En {per} no hay {QUE[que]} en los relevos con {nomP} apuntados.</p> : <>
            <p className="res-frase">Por cada 10 relevos ({nomP}, {per}): {H.slice(0, 4).map((x) => `${x.nombre} ${f1(x.por10)}`).join(' · ')}. Media {f1(med)}.
              {veces >= 1.5 && top.rel >= 5 ? ` Con ${top.nombre} salen ${f1(veces)} veces más que la media.` : ''}</p>
            {!ordenador ? <div className="lista" aria-label={`${may(QUE[que])} por persona`}>{H.map((x) => <div key={x.id} className="fila">
              <span className="fila-txt"><b>{x.nombre}</b><small>{x.rel} relevos · {fmt(x.seg)} seguros · {fmt(x.dia)} del día</small></span>
              <span className="fila-cifra"><b>{f1(x.por10)}</b><small>por 10 relevos</small></span></div>)}</div>
            : <div className="tabla-scroll"><table className="tabla-inventario" aria-label={`${may(QUE[que])} por persona`}>
              <thead><tr><th>Persona</th><th className="num">Relevos</th><th className="num">Seguros (su relevo)</th><th className="num">Del día (aprox.)</th><th className="num">Por cada 10 relevos</th></tr></thead>
              <tbody>{H.map((x) => <tr key={x.id}><td>{x.nombre}</td><td className="num">{x.rel}</td><td className="num">{fmt(x.seg)}</td><td className="num">{fmt(x.dia)}</td><td className="num">{f1(x.por10)}</td></tr>)}</tbody>
            </table></div>}
          </>}
        <p className="nota">«Seguros»: el apunte lleva su relevo. «Del día»: no se sabe el relevo y cuenta para todos los que trabajaron ese día en esa nave. Para que sea fiable, pon el relevo al apuntar. Sirve para ver tendencias, no para culpar a nadie de un caso concreto.</p>
      </section>
    </section>
  );
}
