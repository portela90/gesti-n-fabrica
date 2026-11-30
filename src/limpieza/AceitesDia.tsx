// Limpieza, parte 7 del cotejo: la tarjeta «Aceites y taladrinas» del día (como la vieja, 05-consumos-de-aceites-y-taladrinas-registro.js):
// lo que Limpieza ha gastado del almacén ese día, resumido por nave y producto, y cada cambio con la hora, el trabajo, la nave y quién.
// A lo que se quedó sin nave se le pone desde aquí (lo descontado del almacén va a esa nave).
import { useCallback, useEffect, useState } from 'react';
import { nucleo } from '../nucleo/supabase';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { horaDe, limp, textoError, type Permite } from './MiDia';

interface Consumo { trabajo: string; titulo: string; hora: string | null; articulo: string; unidad: string; cantidad: number; nave: string | null; maquina: string | null;
  quien: string | null; fija: boolean; permite?: Permite }
const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString('es-ES');

export function AceitesDia({ fecha, version }: { fecha: string; version?: unknown }) {
  const { empresa } = useSesion();
  const [L, setL] = useState<Consumo[] | null>(null);
  const [naves, setNaves] = useState<{ id: string; nombre: string }[]>([]);
  const cargar = useCallback(async () => {
    const { data, error } = await limp().rpc('consumos_dia', { p_empresa: empresa!.id, p_fecha: fecha });
    setL(error ? [] : (data ?? []) as Consumo[]);
  }, [empresa, fecha]);
  useEffect(() => { void cargar(); }, [cargar, version]);
  useEffect(() => {
    void nucleo().from('centros').select('id, nombre').eq('empresa_id', empresa!.id).is('baja', null).order('nombre').then(({ data }) => setNaves((data ?? []) as { id: string; nombre: string }[]));
  }, [empresa]);
  if (!L || !L.length) return null;
  // resumen por nave y producto
  const R = new Map<string, { nave: string; articulo: string; unidad: string; total: number; n: number }>();
  L.forEach((x) => { const k = `${x.nave ?? ''}|${x.articulo}`; const r = R.get(k) ?? { nave: x.nave ?? 'Sin nave', articulo: x.articulo, unidad: x.unidad, total: 0, n: 0 };
    r.total += Number(x.cantidad); r.n++; R.set(k, r); });
  const sinNave = L.filter((x) => !x.nave).length;
  const porUnidad = new Map<string, number>(); L.forEach((x) => porUnidad.set(x.unidad, (porUnidad.get(x.unidad) ?? 0) + Number(x.cantidad)));
  async function ponNave(x: Consumo, centro: string) {
    const { error } = await limp().rpc('corregir_hecho', { p_trabajo: x.trabajo, p: { centro } });
    if (error) return aviso(textoError(error.message));
    aviso('Nave puesta'); void cargar();
  }
  return (
    <section className="tarjeta-seccion aceites-dia" aria-label="Aceites y taladrinas">
      <div className="col-hd"><h2 className="subtitulo" style={{ margin: 0 }}>Aceites y taladrinas</h2>
        <span className="nota" style={{ margin: 0 }}>{[...porUnidad].map(([u, v]) => `${num(v)} ${u}`).join(' · ')}{sinNave ? ` · ${sinNave} sin nave` : ''}</span></div>
      <div className="tabla-scroll"><table className="tabla-inventario aceites-resumen" aria-label="Por nave y producto">
        <thead><tr><th>Nave</th><th>Producto</th><th className="num">Total</th><th className="num">Cambios</th></tr></thead>
        <tbody>{[...R.values()].sort((a, b) => a.nave.localeCompare(b.nave, 'es') || a.articulo.localeCompare(b.articulo, 'es')).map((r) =>
          <tr key={r.nave + r.articulo}><td>{r.nave}</td><td>{r.articulo}</td><td className="num">{num(r.total)} {r.unidad}</td><td className="num">{r.n}</td></tr>)}</tbody>
      </table></div>
      <ul className="aceites-lineas">{L.map((x, i) => <li key={i}>
        <span><b>{x.hora ? horaDe(x.hora) : '—'}</b> · {x.titulo}{x.maquina ? ` · ${x.maquina}` : ''}</span>
        <small>{num(x.cantidad)} {x.unidad} de {x.articulo} · {x.nave ?? 'sin nave'}{x.quien ? ` · ${x.quien}` : ''}</small>
        {!x.nave && x.permite?.hecho && naves.length > 0 && <span className="botones-eleccion" role="group" aria-label={`¿Qué nave? ${x.titulo}`}>
          <small>¿Qué nave?</small>{naves.map((n) => <button key={n.id} type="button" className="boton sec peq" onClick={() => void ponNave(x, n.id)}>{n.nombre}</button>)}</span>}
      </li>)}</ul>
    </section>
  );
}
