// Coladas → Precios, como la vieja (07 vPrecios): el precio del aluminio de cada mes por proveedor y aleación (en €/kg; lo vacío toma el del
// mes anterior, en gris), el «general» de cada aleación para un proveedor sin precio propio, el nº de pedido de cada proveedor, las entradas
// del mes sin precio y el precio para el cierre (la media de los camiones del mes). Y en Ajustes, cuáles son los proveedores de aluminio.
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso } from '../componentes/basicos';
import { col, colorAl, hoy, mesDe, nomMes, type DatosColadas } from './datos';
import { mesSig } from './dia';
import { Mayus } from './informe';
import { deKg, entradasMes, eurKg, kgTxt, pedidoDe, precioDe, precioMedio, precioPropio, provsAlu } from './precio';

export function Precios({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.precio.editar');
  const act = mesDe(hoy());
  const [m, setM] = useState(act);
  const ms = [...new Set([act, mesSig(act), ...D.precios.map((x) => x.mes), ...D.movs.filter((r) => r.f).map((r) => r.f.slice(0, 7))])].sort().reverse();
  const provs = provsAlu(D), als = D.aleaciones.filter((a) => !a.baja);
  async function poner(prov: string | null, mat: string, t: string) {
    const v = t.trim() === '' ? null : deKg(t);
    if (v !== null && !(v > 0)) return aviso('Pon el precio en € por kg, por ejemplo 2,7875');
    const { error } = await col().rpc('poner_precio', { p_empresa: D.emp, p_mes: m, p_proveedor: prov, p_aleacion: mat, p_eur_t: v });
    if (error) return aviso('No se pudo guardar');
    aviso(v ? 'Precio guardado' : 'Precio quitado: se usa el del mes anterior'); recargar();
  }
  async function pedido(prov: string, t: string) {
    const { error } = await col().rpc('poner_pedido', { p_empresa: D.emp, p_mes: m, p_proveedor: prov, p_numero: t.trim() });
    if (error) return aviso('No se pudo guardar');
    aviso(t.trim() ? 'Pedido guardado' : 'Pedido quitado'); recargar();
  }
  const celda = (prov: string | null, mat: string, nom: string) => {
    const own = precioPropio(D, m, prov, mat), her = own ? null : precioDe(D, m, prov, mat);
    return <td key={mat} data-t={`${D.aleaciones.find((a) => a.id === mat)?.nombre} €/kg`}><input key={`${m}-${prov}-${mat}-${own}`} className="num" inputMode="decimal" disabled={!edita} defaultValue={kgTxt(own)} aria-label={`${nom} ${D.aleaciones.find((a) => a.id === mat)?.nombre} €/kg`}
      placeholder={her?.v ? `${eurKg(her.v)}${her.m !== m ? ` (${nomMes(her.m!).slice(0, 3)})` : ''}` : '€/kg'} onBlur={(e) => { if (e.target.value.trim() !== kgTxt(own)) void poner(prov, mat, e.target.value); }} /></td>;
  };
  const sinP = entradasMes(D, m).filter((x) => !(precioDe(D, m, x.prov, x.mat).v > 0));
  return (
    <>
      <section className="tarjeta-seccion" aria-label="Precios del aluminio">
        <div className="col-hd"><h3>Precios del aluminio</h3>
          <select value={m} aria-label="Mes" onChange={(e) => setM(e.target.value)} style={{ width: 'auto' }}>{ms.map((v) => <option key={v} value={v}>{Mayus(nomMes(v))}{v === act ? ' (este mes)' : ''}</option>)}</select></div>
        <p className="nota">En € por kg (por ejemplo 2,7875). Lo que dejes vacío toma el precio del mes anterior (sale en gris). Solo cambia los que suban o bajen.</p>
        {!provs.length && <p className="aviso-linea">Todavía no hay proveedores de aluminio: elígelos en Ajustes.</p>}
        <div className="tabla-scroll"><table className="tabla-inventario col-precios">
          <thead><tr><th>Proveedor</th>{als.map((a) => <th key={a.id}>{a.nombre} €/kg</th>)}<th>Nº pedido</th></tr></thead>
          <tbody>
            {provs.map((p) => <tr key={p.id}><td>{p.nombre}</td>{als.map((a) => celda(p.id, a.id, p.nombre))}
              <td data-t="Nº pedido"><input key={`${m}-${p.id}-${pedidoDe(D, m, p.id)}`} disabled={!edita} inputMode="numeric" defaultValue={pedidoDe(D, m, p.id)} placeholder="—" aria-label={`Nº de pedido de ${p.nombre}`}
                onBlur={(e) => { if (e.target.value.trim() !== pedidoDe(D, m, p.id)) void pedido(p.id, e.target.value); }} /></td></tr>)}
            <tr><td>Otros<div className="nota" style={{ margin: 0 }}>de un proveedor sin precio propio</div></td>{als.map((a) => celda(null, a.id, 'Otros'))}<td className="nota col-sin-movil">—</td></tr>
          </tbody></table></div>
        {sinP.length > 0 && <p className="aviso-linea">{sinP.length} entrada(s) de este mes sin precio: {[...new Set(sinP.map((x) => `${D.proveedores.find((p) => p.id === x.prov)?.nombre || 'sin proveedor'} ${D.aleaciones.find((a) => a.id === x.mat)?.nombre ?? ''}`))].join(', ')}.</p>}
      </section>
      <section className="tarjeta-seccion" aria-label="Precio para el cierre">
        <h3>Precio para el cierre</h3>
        <p className="nota">El cierre valora todo (stock inicial, entradas, consumo y stock final) al precio del mes: la media de los camiones que han entrado, cada uno a su precio de proveedor.</p>
        <div className="tabla-scroll"><table className="tabla-inventario"><tbody>{als.map((a) => { const x = precioMedio(D, m, a.id);
          return <tr key={a.id}><td><span className="col-dot" style={{ background: colorAl(D, a.id) }} /> {a.nombre}</td><td className="num" style={{ fontWeight: 600 }}>{x.v ? `${eurKg(x.v)} €/kg` : '—'}</td>
            <td className="nota">{x.fuente === 'entradas' ? `media de ${x.n} camión(es) de este mes${x.sin ? ` · ${x.sin} sin precio` : ''}` : x.fuente === 'tarifa' ? 'sin entradas: media de la tarifa' : 'sin precios'}</td></tr>; })}</tbody></table></div>
      </section>
    </>
  );
}

/** Ajustes → Proveedores de aluminio (en la vieja, una lista aparte): los que salen en Entrada, Precios y el Plan. */
export function ProveedoresAlu({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.ajuste.editar');
  const [sel, setSel] = useState(new Set(D.provAlu));
  async function guardar() {
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'proveedores', p_valor: [...sel] });
    if (error) return aviso('No se pudo guardar');
    aviso('Proveedores guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Proveedores de aluminio">
      <h2 className="titulo-ir">Proveedores de aluminio</h2>
      <p className="nota">Los que salen al registrar una entrada, en los precios y en el plan. Los proveedores se dan de alta en Configuración.</p>
      <div className="col-hn-lst">{D.proveedores.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => <label key={p.id} className="col-hn-chk">
        <input type="checkbox" disabled={!edita} checked={sel.has(p.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(p.id); else n.delete(p.id); setSel(n); }} /> {p.nombre}</label>)}</div>
      {edita && <button type="button" className="boton sec peq" onClick={guardar}>Guardar los proveedores</button>}
    </section>
  );
}
