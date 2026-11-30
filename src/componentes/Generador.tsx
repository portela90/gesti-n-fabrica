// Generador de informes, común a los módulos (como el de la vieja, 10-generador-de-informes-comun-a-colada.js): eliges un informe de serie
// o uno «especial» tuyo, marcas los campos y el periodo, y lo copias, lo mandas por WhatsApp o correo, o lo bajas en Excel.
// Cada módulo pone sus campos (BloqueInf) y sus informes de serie; los especiales se guardan en sus ajustes.
import { useState } from 'react';
import { aviso, Ventana } from './basicos';
import { bajarArchivo, cab, libro, type Celda } from './informes';

export interface Per { d: string; h: string }
export interface BloqueInf {
  id: string; grupo: string; nom: string; tit?: string; per: boolean; opts?: [string, string, boolean?][];
  texto: (P: Per, o: Record<string, boolean>) => string[];
  hoja?: (P: Per, o: Record<string, boolean>) => { nombre: string; filas: Record<string, string | number>[] } | null;
}
export interface DefInf { id: string | null; nom: string; desc?: string; bloques: string[]; opts: Record<string, Record<string, boolean>>; per: string }
export interface ConfInf { app: string; bloques: BloqueInf[]; base: DefInf[]; periodos: [string, string][]; perDe: (k: string) => Per; perDef: string }

const iso = (d: Date) => d.toLocaleDateString('sv-SE');
const dmyA = (f: string) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '');
export const PERIODOS: [string, string][] = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['sem', 'Esta semana'], ['s7', 'Últimos 7 días'], ['mes', 'Este mes'], ['mesant', 'Mes pasado'], ['m30', 'Últimos 30 días'], ['ano', 'Este año']];
export function perComun(k: string, t = new Date()): Per {
  const d = (n: number) => { const x = new Date(t); x.setDate(x.getDate() - n); return iso(x); };
  if (k === 'hoy') return { d: d(0), h: d(0) }; if (k === 'ayer') return { d: d(1), h: d(1) };
  if (k === 'sem') return { d: d((t.getDay() + 6) % 7), h: d(0) }; if (k === 's7') return { d: d(6), h: d(0) };
  if (k === 'mes') return { d: iso(t).slice(0, 8) + '01', h: d(0) };
  if (k === 'mesant') { const a = new Date(t.getFullYear(), t.getMonth(), 0, 12); return { d: iso(a).slice(0, 8) + '01', h: iso(a) }; }
  if (k === 'ano') return { d: iso(t).slice(0, 5) + '01-01', h: d(0) };
  return { d: d(29), h: d(0) };
}
const optsDe = (b: BloqueInf, def: DefInf) => ({ ...Object.fromEntries((b.opts ?? []).map(([k, , v]) => [k, v !== false])), ...(def.opts[b.id] ?? {}) });
const blDe = (C: ConfInf, def: DefInf) => C.bloques.filter((b) => def.bloques.includes(b.id));
export function textoInf(C: ConfInf, def: DefInf, P: Per) {
  const bl = blDe(C, def), L = [`${(def.nom || 'Informe').toUpperCase()} · ${C.app}`];
  if (bl.some((b) => b.per)) L.push(P.d === P.h ? `Día ${dmyA(P.d)}` : `Del ${dmyA(P.d)} al ${dmyA(P.h)}`);
  if (!bl.length) { L.push('', '(No has elegido ningún campo)'); return L.join('\n'); }
  bl.forEach((b) => {
    let ls: string[]; try { ls = b.texto(P, optsDe(b, def)) ?? []; } catch { ls = ['(no se pudo calcular)']; }
    L.push('', `${(b.tit || b.nom).toUpperCase()}${b.per ? '' : ` (a ${dmyA(iso(new Date()))})`}`, ...ls);
  });
  return L.join('\n');
}
export async function excelInf(C: ConfInf, def: DefInf, P: Per) {
  const hojas: { nombre: string; filas: Celda[][]; anchos: number[] }[] = [{ nombre: 'Informe', filas: textoInf(C, def, P).split('\n').map((x, i) => [i === 0 ? { value: x, fontWeight: 'bold' as const } : x]), anchos: [110] }];
  const vistos = new Set<string>(['Informe']);
  blDe(C, def).forEach((b) => {
    let h: ReturnType<NonNullable<BloqueInf['hoja']>> = null; try { h = b.hoja?.(P, optsDe(b, def)) ?? null; } catch { h = null; }
    if (!h || !h.filas.length) return;
    let n = h.nombre.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28), i = 1; while (vistos.has(n)) n = `${n.slice(0, 25)} ${++i}`; vistos.add(n);
    const ks = Object.keys(h.filas[0]);
    hojas.push({ nombre: n, filas: [cab(ks), ...h.filas.map((f) => ks.map((k) => f[k] ?? ''))], anchos: ks.map((k) => Math.max(10, Math.min(40, k.length + 4))) });
  });
  return libro(hojas);
}

/** Ventana 1: elegir el informe. */
export function Generador({ C, especiales, guardar, alCerrar }: { C: ConfInf; especiales: DefInf[]; guardar?: (L: DefInf[]) => Promise<boolean>; alCerrar: () => void }) {
  const [ed, setEd] = useState<{ def: DefInf; esp: boolean } | null>(null);
  if (ed) return <EditorInf C={C} def0={ed.def} esp={ed.esp} especiales={especiales} guardar={guardar} volver={() => setEd(null)} alCerrar={alCerrar} />;
  const item = (def: DefInf, esp: boolean) => <button key={def.id ?? def.nom} type="button" className="campana-it" onClick={() => setEd({ def, esp })}>
    <span className="campana-tx"><b>{def.nom}</b><small>{[def.desc, blDe(C, def).map((b) => b.nom).join(', ')].filter(Boolean).join(' · ')}</small></span><span aria-hidden="true">›</span></button>;
  return (
    <Ventana titulo="Generar informe" alCerrar={alCerrar} pie={<button type="button" className="boton sec" onClick={alCerrar}>Cerrar</button>}>
      <p className="nota" style={{ marginTop: 0 }}>Elige un informe. En la siguiente ventana marcas los campos que quieres, el periodo, y lo copias, envías o descargas.</p>
      <h4 className="titulo-ir">Informes</h4>
      {C.base.map((d) => item(d, false))}
      <h4 className="titulo-ir">Mis informes especiales</h4>
      {especiales.length ? especiales.map((d) => item(d, true)) : <p className="nota">Todavía no tienes ninguno. Crea uno con los campos que quieras y se guarda para la próxima vez.</p>}
      {guardar && <button type="button" className="boton sec" onClick={() => setEd({ def: { id: null, nom: '', bloques: [], opts: {}, per: C.perDef }, esp: true })}>＋ Crear informe especial</button>}
    </Ventana>
  );
}

/** Ventana 2: campos, periodo, vista previa y enviar. */
function EditorInf({ C, def0, esp, especiales, guardar, volver, alCerrar }: {
  C: ConfInf; def0: DefInf; esp: boolean; especiales: DefInf[]; guardar?: (L: DefInf[]) => Promise<boolean>; volver: () => void; alCerrar: () => void;
}) {
  const [def, setDef] = useState<DefInf>(() => JSON.parse(JSON.stringify({ ...def0, opts: def0.opts ?? {} })));
  const [P, setP] = useState<Per>(() => C.perDe(def0.per || C.perDef));
  const [borrar, setBorrar] = useState(false);
  const nuevo = esp && !def.id;
  const usaPer = blDe(C, def).some((b) => b.per);
  const t = textoInf(C, def, P);
  const asunto = `${def.nom || 'Informe'} · ${P.d === P.h ? dmyA(P.d) : `${dmyA(P.d)} a ${dmyA(P.h)}`}`;
  const fich = `${(def.nom || 'Informe').replace(/[^\wáéíóúñÁÉÍÓÚÑ ]+/g, '').trim().replace(/\s+/g, '_')}_${P.d}${P.d !== P.h ? `_a_${P.h}` : ''}.xlsx`;
  const marca = (id: string, on: boolean) => {
    const bl = on ? [...new Set([...def.bloques, id])] : def.bloques.filter((x) => x !== id);
    bl.sort((a, b) => C.bloques.findIndex((z) => z.id === a) - C.bloques.findIndex((z) => z.id === b));
    setDef({ ...def, bloques: bl });
  };
  async function copiar() { try { await navigator.clipboard.writeText(t); aviso('Informe copiado'); } catch { aviso('Selecciona el texto y cópialo'); } }
  async function excel() { try { await bajarArchivo(await excelInf(C, def, P), fich); aviso('Excel descargado'); } catch { aviso('No se pudo crear el Excel'); } }
  async function guarda() {
    if (!guardar) return;
    if (!def.nom.trim()) return aviso('Ponle un nombre');
    if (!def.bloques.length) return aviso('Marca al menos un campo');
    const x: DefInf = { id: def.id || `u${Date.now().toString(36)}`, nom: def.nom.trim(), desc: def.desc || '', bloques: def.bloques, opts: def.opts, per: def.per || '' };
    const L = especiales.filter((z) => z.id !== x.id).concat([x]);
    if (await guardar(L)) { aviso(`Informe «${x.nom}» guardado`); setDef(x); }
  }
  async function quita() { if (!guardar) return; if (await guardar(especiales.filter((z) => z.id !== def.id))) { aviso('Informe borrado'); volver(); } }
  const grupos = [...new Set(C.bloques.map((b) => b.grupo))];
  return (
    <Ventana titulo={nuevo ? 'Nuevo informe especial' : def.nom || 'Informe'} alCerrar={alCerrar}
      pie={<><button type="button" className="boton sec" onClick={volver}>← Otros</button><button type="button" className="boton" onClick={copiar}>Copiar</button></>}>
      {esp && <label className="campo"><span>Nombre</span><input value={def.nom} placeholder="Nombre del informe (p. ej. Informe para gerencia)" onChange={(e) => setDef({ ...def, nom: e.target.value })} /></label>}
      {usaPer && <div className="campo"><span>Periodo</span>
        <div className="botones-eleccion" role="group" aria-label="Periodo">{C.periodos.map(([k, tt]) =>
          <button key={k} type="button" className={'boton peq' + (def.per === k ? '' : ' sec')} aria-pressed={def.per === k} onClick={() => { setDef({ ...def, per: k }); setP(C.perDe(k)); }}>{tt}</button>)}</div>
        <div className="fila-campos">
          <label className="campo"><span>Desde</span><input type="date" value={P.d} onChange={(e) => { const d = e.target.value || P.d; setP({ d, h: d > P.h ? d : P.h }); setDef({ ...def, per: '' }); }} /></label>
          <label className="campo"><span>Hasta</span><input type="date" value={P.h} onChange={(e) => { const h = e.target.value || P.h; setP({ d: P.d > h ? h : P.d, h }); setDef({ ...def, per: '' }); }} /></label>
        </div></div>}
      <fieldset className="col-inf-campos"><legend>Campos del informe</legend>
        {grupos.map((g) => <div key={g}><div className="nota" style={{ margin: '6px 0 2px', fontWeight: 600 }}>{g}</div>
          {C.bloques.filter((b) => b.grupo === g).map((b) => { const on = def.bloques.includes(b.id), o = optsDe(b, def);
            return <div key={b.id}>
              <label className="col-inf-ck"><input type="checkbox" checked={on} onChange={(e) => marca(b.id, e.target.checked)} /> {b.nom}{b.per ? '' : ' (situación actual)'}</label>
              {on && (b.opts ?? []).length > 0 && <div className="botones-eleccion col-inf-sub" role="group" aria-label={`Opciones de ${b.nom}`}>{b.opts!.map(([k, tt]) =>
                <button key={k} type="button" className={'boton peq' + (o[k] ? '' : ' sec')} aria-pressed={!!o[k]} onClick={() => setDef({ ...def, opts: { ...def.opts, [b.id]: { ...o, [k]: !o[k] } } })}>{tt}</button>)}</div>}
            </div>; })}</div>)}
      </fieldset>
      <label className="campo"><span>Vista previa</span><textarea readOnly rows={10} value={t} className="col-inf-ta" /></label>
      <div className="botones-eleccion">
        <button type="button" className="boton peq" onClick={copiar}>Copiar</button>
        <a className="boton sec peq" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(t)}`}>WhatsApp</a>
        <a className="boton sec peq" target="_blank" rel="noopener" href={`mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(t.length > 1800 ? `${t.slice(0, 1800)}\n…(texto completo en el Excel)` : t)}`}>Correo</a>
        <button type="button" className="boton sec peq" onClick={excel}>Excel</button>
      </div>
      {guardar && <div className="botones-eleccion">
        {esp ? <button type="button" className="boton sec peq" onClick={guarda}>{nuevo ? 'Guardar informe especial' : 'Guardar cambios'}</button>
          : <button type="button" className="boton sec peq" onClick={() => setDef({ ...def, id: null, nom: '', desc: '' })}>Guardar como informe especial</button>}
        {esp && !nuevo && <button type="button" className="boton sec peq" onClick={() => (borrar ? quita() : setBorrar(true))}>{borrar ? 'Toca otra vez para borrarlo' : 'Borrar este informe'}</button>}
      </div>}
    </Ventana>
  );
}
