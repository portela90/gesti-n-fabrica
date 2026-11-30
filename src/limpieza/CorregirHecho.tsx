// Limpieza, parte 5 del cotejo: corregir un trabajo ya hecho (como la vieja: «Corregir nave y kilos», «Corregir material» de un cambio de
// horno, «Corregir fecha y hora» y «Editar registro»). Lo que gastó del almacén se ajusta solo (lo hace la base de datos).
// Quien lo hizo (ese día o el siguiente), el encargado de su equipo o el jefe; el día, la hora y quién, solo el jefe.
import { useEffect, useState } from 'react';
import { nucleo } from '../nucleo/supabase';
import { aviso, Ventana } from '../componentes/basicos';
import { limp, textoError, type Permite, type Trabajo } from './MiDia';

export interface RegistroHecho {
  id: string; empresa_id: string; titulo: string; material: { articulo: string; unidad: string; cantidad: number | null } | null;
  material_cantidad: number | null; material_centro: string | null; piezas: { articulo_id: string; nombre: string; cantidad: number; grupo: string | null }[] | null;
  motivo: string | null; nota: string | null; fin: string | null; hecho_por: string | null; permite?: Permite;
}
export const aRegistro = (t: Trabajo): RegistroHecho => ({
  id: t.id, empresa_id: t.empresa_id, titulo: t.titulo, material: t.material ?? null, material_cantidad: t.material_cantidad ?? null, material_centro: t.material_centro ?? null,
  piezas: t.piezas_info ?? null, motivo: t.motivo ?? null, nota: t.nota, fin: t.fin, hecho_por: t.hecho_por ?? null, permite: t.permite,
});
/** «2026-11-30T09:30» en la hora de aquí (para el campo de fecha y hora). */
const local = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const num = (v: string) => parseFloat(v.replace(',', '.'));

export function CorregirHecho({ r, otrasPiezas = [], alVolver, alGuardar }: {
  r: RegistroHecho; otrasPiezas?: { articulo_id: string; nombre: string; grupo: string | null; cantidad: number }[]; alVolver: () => void; alGuardar: () => void;
}) {
  const variable = !!r.material && r.material.cantidad == null;
  const [cant, setCant] = useState(r.material_cantidad != null ? String(r.material_cantidad).replace('.', ',') : '');
  const [nave, setNave] = useState(r.material_centro ?? '');
  const [naves, setNaves] = useState<{ id: string; nombre: string }[]>([]);
  // las piezas: las que tiene y las demás de su horno, sin marcar
  const todas = [...(r.piezas ?? []), ...otrasPiezas.filter((o) => !(r.piezas ?? []).some((p) => p.articulo_id === o.articulo_id))];
  const [pz, setPz] = useState<Record<string, { si: boolean; cant: string }>>(() => Object.fromEntries(todas.map((p) => {
    const ya = (r.piezas ?? []).find((x) => x.articulo_id === p.articulo_id);
    return [p.articulo_id, { si: !!ya, cant: String(ya?.cantidad ?? p.cantidad ?? 1) }];
  })));
  const [motivo, setMotivo] = useState(r.motivo ?? '');
  const [nota, setNota] = useState(r.nota ?? '');
  const [fin, setFin] = useState(local(r.fin));
  const [quien, setQuien] = useState(r.hecho_por ?? '');
  const [personas, setPersonas] = useState<{ id: string; nombre: string }[]>([]);
  const [yendo, setYendo] = useState(false);
  const cuando = !!r.permite?.cuando;
  useEffect(() => {
    if (variable) void nucleo().from('centros').select('id, nombre').eq('empresa_id', r.empresa_id).is('baja', null).order('nombre').then(({ data }) => setNaves((data ?? []) as { id: string; nombre: string }[]));
    if (cuando) void nucleo().from('personas').select('id, nombre').eq('empresa_id', r.empresa_id).is('baja', null).order('nombre').then(({ data }) => setPersonas((data ?? []) as { id: string; nombre: string }[]));
  }, [variable, cuando, r.empresa_id]);
  const marcadas = todas.filter((p) => pz[p.articulo_id]?.si);

  async function guardar() {
    const p: Record<string, unknown> = {};
    if (variable) {
      const k = num(cant); if (!(k > 0)) return aviso(`Pon cuánto se gastó (${r.material!.unidad}).`); if (!nave) return aviso('Elige la nave.');
      if (k !== r.material_cantidad || nave !== r.material_centro) { p.cantidad = k; p.centro = nave; }
    }
    if (todas.length) {
      const nuevas = marcadas.map((x) => ({ articulo_id: x.articulo_id, cantidad: num(pz[x.articulo_id].cant), grupo: x.grupo }));
      if (nuevas.some((x) => !(x.cantidad > 0))) return aviso('Pon cuántas de cada pieza.');
      const antes = JSON.stringify((r.piezas ?? []).map((x) => [x.articulo_id, Number(x.cantidad)])), ahora = JSON.stringify(nuevas.map((x) => [x.articulo_id, x.cantidad]));
      if (antes !== ahora) p.piezas = nuevas;
      if (nuevas.length && !motivo.trim()) return aviso('Di por qué se ha cambiado.');
    }
    if (motivo.trim() !== (r.motivo ?? '')) p.motivo = motivo.trim();
    if (nota.trim() !== (r.nota ?? '')) p.nota = nota.trim();
    if (cuando) {
      if (fin && fin !== local(r.fin)) p.fin = new Date(fin).toISOString();
      if (quien && quien !== r.hecho_por) p.hecho_por = quien;
    }
    if (!Object.keys(p).length) return alVolver();
    setYendo(true);
    const { error } = await limp().rpc('corregir_hecho', { p_trabajo: r.id, p });
    setYendo(false);
    if (error) return aviso(textoError(error.message));
    alGuardar();
  }
  return (
    <Ventana titulo={`Corregir: ${r.titulo}`} alCerrar={alVolver}
      pie={<><button type="button" className="boton sec" onClick={alVolver}>Cancelar</button><button type="button" className="boton" disabled={yendo} onClick={guardar}>Guardar</button></>}>
      {variable && <fieldset className="campo-grupo"><legend>{r.material!.articulo}</legend>
        <div className="fila-campos">
          <label className="campo"><span>Cantidad ({r.material!.unidad})</span><input className="num" inputMode="decimal" value={cant} onChange={(e) => setCant(e.target.value)} /></label>
          <label className="campo"><span>Nave</span><select value={nave} onChange={(e) => setNave(e.target.value)}><option value="">Elige…</option>{naves.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}</select></label>
        </div></fieldset>}
      {todas.length > 0 && <fieldset className="campo-grupo"><legend>Piezas cambiadas</legend>
        <p className="nota" style={{ marginTop: 0 }}>Desmarca lo que al final no se cambió: lo que se descontó del almacén se devuelve.</p>
        {todas.map((x) => { const v = pz[x.articulo_id];
          return <div key={x.articulo_id} className="fila-pieza">
            <label className="check"><input type="checkbox" checked={v.si} onChange={(e) => setPz({ ...pz, [x.articulo_id]: { ...v, si: e.target.checked } })} /> {x.nombre}{x.grupo ? <small> · {x.grupo}</small> : null}</label>
            {v.si && <input className="num" inputMode="numeric" aria-label={`Cuántas: ${x.nombre}`} value={v.cant} style={{ width: 64 }} onChange={(e) => setPz({ ...pz, [x.articulo_id]: { ...v, cant: e.target.value } })} />}
          </div>; })}
        {marcadas.length > 0 && <label className="campo"><span>Motivo</span><input value={motivo} maxLength={80} onChange={(e) => setMotivo(e.target.value)} /></label>}
      </fieldset>}
      <label className="campo"><span>Nota</span><textarea rows={2} maxLength={1000} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      {cuando && <div className="fila-campos">
        <label className="campo"><span>Cuándo se terminó</span><input type="datetime-local" value={fin} onChange={(e) => setFin(e.target.value)} /></label>
        <label className="campo"><span>Quién lo hizo</span><select value={quien} onChange={(e) => setQuien(e.target.value)}><option value="">—</option>{personas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
      </div>}
    </Ventana>
  );
}
