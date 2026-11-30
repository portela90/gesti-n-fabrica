// Almacén → ficha de un artículo → «Editar ficha» (del cotejo, 30/11; como «Editar artículo» de la vieja): lo del almacén de cada artículo,
// que hasta ahora solo llegaba por la copia de la vieja: proveedor y su referencia, plazo de entrega, punto de pedido, almacén principal,
// ubicación, envase, máquinas donde va, cuánto lleva cada una y notas; y, quien puede ver los precios, el precio y el de lo recuperado
// (los precios anteriores quedan en su historial). El nombre, el código, la familia, la unidad y el mínimo siguen en Configuración.
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, hoy, nombreDe, plazoAprendido, textoError, type Articulo, type Catalogo } from './datos';

const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function EditarFicha({ c, a, alCerrar, alGuardar }: { c: Catalogo; a: Articulo; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, puede, estado } = useSesion();
  const f = c.fichas.get(a.id), p = c.precios.get(a.id);
  const conPrecio = puede('almacen.precio.editar');
  const [v, setV] = useState({
    proveedor_id: f?.proveedor_id ?? '', ref_proveedor: txt(f?.ref_proveedor), plazo_dias: txt(f?.plazo_dias), punto_pedido: txt(f?.punto_pedido),
    almacen_principal_id: f?.almacen_principal_id ?? '', ubicacion: txt(f?.ubicacion), envase: txt(f?.envase), por_maquina: txt(f?.por_maquina), notas: txt(f?.notas),
    precio: txt(p?.precio), recuperado: txt(p?.recuperado),
  });
  const [maqs, setMaqs] = useState<string[]>(f?.maquinas ?? []);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pon = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const ap = plazoAprendido(c, a.id);
  async function guardar() {
    setError(null);
    const n = { plazo: num(v.plazo_dias), punto: num(v.punto_pedido), pm: num(v.por_maquina), precio: num(v.precio), rec: num(v.recuperado) };
    if (n.plazo !== null && !(Number.isInteger(n.plazo) && n.plazo >= 0 && n.plazo <= 365)) return setError('El plazo, en días enteros (de 0 a 365).');
    for (const [k, t] of [['punto', 'El punto de pedido'], ['pm', 'Lo que lleva cada máquina'], ['precio', 'El precio'], ['rec', 'El precio de lo recuperado']] as const)
      if (n[k] !== null && !(Number.isFinite(n[k]) && n[k]! >= 0)) return setError(`${t}: un número (0 o más).`);
    setOcupado(true);
    const { error: e1 } = await alm().from('fichas').upsert({
      articulo_id: a.id, empresa_id: empresa!.id, proveedor_id: v.proveedor_id || null, ref_proveedor: v.ref_proveedor.trim() || null, plazo_dias: n.plazo,
      punto_pedido: n.punto, almacen_principal_id: v.almacen_principal_id || null, ubicacion: v.ubicacion.trim() || null, envase: v.envase.trim() || null,
      maquinas: maqs, por_maquina: n.pm, notas: v.notas.trim() || null, actualizado: new Date().toISOString(),
    }, { onConflict: 'articulo_id' });
    if (e1) { setOcupado(false); return setError(textoError(e1.message)); }
    if (conPrecio && (n.precio !== (p?.precio ?? null) || n.rec !== (p?.recuperado ?? null))) {
      // el precio anterior queda en el historial
      const { data: ya } = await alm().from('precios').select('historial').eq('articulo_id', a.id).maybeSingle();
      const quien = estado.fase === 'dentro' ? estado.sesion.usuario?.nombre ?? '' : '';
      const historial = [...(((ya as { historial?: unknown[] } | null)?.historial ?? []) as unknown[]),
        ...(n.precio !== (p?.precio ?? null) ? [{ f: hoy(), de: p?.precio ?? null, a: n.precio, por: quien }] : [])];
      const { error: e2 } = await alm().from('precios').upsert({ articulo_id: a.id, empresa_id: empresa!.id, precio: n.precio, precio_recuperado: n.rec, historial,
        actualizado: new Date().toISOString() }, { onConflict: 'articulo_id' });
      if (e2) { setOcupado(false); return setError(textoError(e2.message)); }
    }
    setOcupado(false); aviso('Ficha guardada'); alGuardar();
  }
  const maquinas = c.maquinas.filter((m) => !m.baja || maqs.includes(m.id)).sort((x, y) => x.codigo.localeCompare(y.codigo, 'es', { numeric: true }));
  return (
    <Ventana titulo={`Editar ficha: ${a.nombre}`} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={ocupado} onClick={() => void guardar()}>Guardar</button></>}>
      <p className="nota" style={{ marginTop: 0 }}>El nombre, el código, la familia, la unidad y el mínimo se cambian en Configuración → Artículos.</p>
      <div className="fila-campos">
        <label className="campo"><span>Proveedor</span><select value={v.proveedor_id} onChange={pon('proveedor_id')}><option value="">—</option>
          {c.proveedores.filter((x) => !x.baja || x.id === v.proveedor_id).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
        <label className="campo"><span>Referencia del proveedor</span><input value={v.ref_proveedor} maxLength={120} onChange={pon('ref_proveedor')} /></label>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Plazo de entrega (días)</span><input inputMode="numeric" value={v.plazo_dias} onChange={pon('plazo_dias')}
          placeholder={ap ? `aprendido: ${ap.dias}` : ''} /></label>
        <label className="campo"><span>Pedir al llegar a ({a.unidad})</span><input inputMode="decimal" value={v.punto_pedido} onChange={pon('punto_pedido')} placeholder="lo calcula la app" /></label>
      </div>
      {!v.plazo_dias && <p className="nota">{ap ? `Sin plazo puesto se usa el aprendido: ${ap.dias} días (mediana de ${ap.n} pedidos del ${ap.de}).` : 'Sin plazo puesto ni pedidos para aprenderlo, se cuenta 0 días: ponlo para que avise a tiempo.'}</p>}
      <div className="fila-campos">
        <label className="campo"><span>Almacén principal</span><select value={v.almacen_principal_id} onChange={pon('almacen_principal_id')}><option value="">—</option>
          {c.almacenes.filter((x) => !x.baja || x.id === v.almacen_principal_id).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
        <label className="campo"><span>Ubicación</span><input value={v.ubicacion} maxLength={120} placeholder="Estantería 3, balda 2" onChange={pon('ubicacion')} /></label>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Envase</span><input value={v.envase} maxLength={80} placeholder="Caja de 10" onChange={pon('envase')} /></label>
        <label className="campo"><span>Lleva cada máquina</span><input inputMode="decimal" value={v.por_maquina} onChange={pon('por_maquina')} /></label>
      </div>
      {conPrecio && <div className="fila-campos">
        <label className="campo"><span>Precio (€ por {a.unidad})</span><input inputMode="decimal" value={v.precio} onChange={pon('precio')} /></label>
        <label className="campo"><span>Precio de lo recuperado (€)</span><input inputMode="decimal" value={v.recuperado} onChange={pon('recuperado')} /></label>
      </div>}
      <details className="plegable"><summary>Máquinas donde va ({maqs.length})</summary>
        <div className="chips" role="group" aria-label="Máquinas donde va">{maquinas.map((m) =>
          <button key={m.id} type="button" className="chip" aria-pressed={maqs.includes(m.id)} onClick={() => setMaqs((l) => (l.includes(m.id) ? l.filter((x) => x !== m.id) : [...l, m.id]))}>
            {m.codigo}</button>)}</div>
        {maqs.length > 0 && <p className="nota">{maqs.map((id) => nombreDe(c.maquinas.map((m) => ({ id: m.id, nombre: m.codigo })), id)).join(', ')}</p>}
      </details>
      <label className="campo"><span>Notas</span><textarea rows={3} maxLength={2000} value={v.notas} onChange={pon('notas')} /></label>
      {error && <p className="error" role="alert">{error}</p>}
    </Ventana>
  );
}
