// Constructor de reglas automáticas, común a los módulos (como el de la vieja, comun/reglas.js). Una regla se monta como una frase:
// [qué miro] · [de qué] · [cuándo] · [más de / menos de] · [número] · [aviso, urgente o solo informar], y la app avisa sola en la campana.
// Cada módulo pone sus «cosas que mirar» (Metrica) y sus filtros (FiltroRegla); aquí están la cuenta, la pantalla y la ventana.
import { useState } from 'react';
import { aviso, Ventana } from './basicos';

export type Periodo = 'ahora' | 'hoy' | '7d' | '30d' | 'mes' | 'mesant';
export type Op = '>' | '<' | '>=' | '=';
export type Nivel = 'warn' | 'bad' | 'info';
export interface Regla { id: string; m: string; f: Record<string, string>; p?: Periodo; op: Op; n: number; niv: Nivel; activa: boolean }
export interface ItemRegla { nom?: string; v: number; det?: string; btn?: string; ir?: () => void }
export interface Metrica {
  g: string; e: string; d?: string; s: string; t: string; u: string; pl?: boolean; f?: string[]; per?: Periodo[]; cada?: string; cadaF?: string; op: Op; def: number;
  calc: (f: Record<string, string>, P: { p: Periodo; d0: string | null; d1: string; hoy: string }) => ItemRegla[];
}
export interface FiltroRegla { e: string; todos: string; opts: () => [string, string][]; txt: (v: string) => string }
/** Un aviso para la campana. */
export interface AvisoCampana { niv: Nivel; t: string; d?: string; btn?: string; ir?: () => void }

export const PER: Record<Periodo, [string, string]> = { ahora: ['Ahora mismo', ''], hoy: ['Hoy', ' hoy'], '7d': ['Últimos 7 días', ' en los últimos 7 días'],
  '30d': ['Últimos 30 días', ' en los últimos 30 días'], mes: ['Este mes', ' este mes'], mesant: ['El mes pasado', ' el mes pasado'] };
const OPS: Record<Op, [string, (v: number, n: number) => boolean]> = { '>': ['más de', (v, n) => v > n], '<': ['menos de', (v, n) => v < n], '>=': ['al menos', (v, n) => v >= n], '=': ['exactamente', (v, n) => Math.abs(v - n) < 1e-9] };
const NIV: [Nivel, string][] = [['warn', 'Aviso'], ['bad', 'Urgente'], ['info', 'Solo informar']];
const iso = (d: Date) => d.toLocaleDateString('sv-SE');
const num = (v: number) => (Math.round((+v || 0) * 10) / 10).toLocaleString('es-ES');
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Del periodo a las fechas [desde, hasta] (desde = null: todo hasta hoy). */
export function rango(p: Periodo, h: string): [string | null, string] {
  const d = new Date(h + 'T12:00:00'), menos = (n: number) => { const x = new Date(d); x.setDate(x.getDate() - n); return iso(x); };
  if (p === 'hoy') return [h, h]; if (p === '7d') return [menos(6), h]; if (p === '30d') return [menos(29), h]; if (p === 'mes') return [h.slice(0, 7) + '-01', h];
  if (p === 'mesant') return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1, 12)), iso(new Date(d.getFullYear(), d.getMonth(), 0, 12))];
  return [null, h];
}
const perDe = (M: Record<string, Metrica>, m: string): Periodo[] => (M[m]?.per?.length ? M[m].per! : ['ahora']);
const pOk = (M: Record<string, Metrica>, m: string, p?: Periodo) => { const L = perDe(M, m); return p && L.includes(p) ? p : L[0]; };

export function frase(M: Record<string, Metrica>, F: Record<string, FiltroRegla>, r: Regla) {
  const x = M[r.m]; if (!x) return '(regla de un tipo que ya no existe)';
  let s = x.s; (x.f ?? []).forEach((k) => { if (r.f[k] && F[k]) s += F[k].txt(r.f[k]); });
  if (x.cada && !r.f[x.cadaF ?? '']) s += x.cada;
  s += PER[pOk(M, r.m, r.p)][1];
  return `Avisar si ${s}${x.pl ? ' son ' : ' es '}${(OPS[r.op] ?? OPS['>'])[0]} ${num(r.n)}${x.u ? ` ${x.u}` : ''}`;
}
/** Lo que cumple una regla ahora. */
export function cuenta(M: Record<string, Metrica>, r: Regla, hoy: string): ItemRegla[] {
  const x = M[r.m]; if (!x) return [];
  const p = pOk(M, r.m, r.p), [d0, d1] = rango(p, hoy);
  let L: ItemRegla[] = []; try { L = x.calc(r.f ?? {}, { p, d0, d1, hoy }) ?? []; } catch { L = []; }
  const t = OPS[r.op] ?? OPS['>'], n = +r.n || 0;
  return L.filter((it) => it && Number.isFinite(it.v) && t[1](+it.v, n));
}
/** Todos los avisos de las reglas encendidas. */
export function evaluar(M: Record<string, Metrica>, reglas: Regla[], hoy: string): (AvisoCampana & { r: Regla })[] {
  return reglas.filter((r) => M[r.m] && r.activa !== false).flatMap((r) => cuenta(M, r, hoy).map((it) => {
    const x = M[r.m];
    return { r, niv: r.niv || 'warn', t: `${it.nom ? `${cap(it.nom)} — ${x.t}` : cap(x.t)}: ${num(it.v)}${x.u ? ` ${x.u}` : ''}`,
      d: [it.det, `regla: ${(OPS[r.op] ?? OPS['>'])[0]} ${num(r.n)}${x.u ? ` ${x.u}` : ''}`].filter(Boolean).join(' · '), btn: it.btn || 'Ver', ir: it.ir };
  }));
}
const CHAPA: Record<Nivel | 'ok' | 'off', string> = { bad: 'chapa sin-cuadrar', warn: 'chapa pendiente', info: 'chapa sin', ok: 'chapa firmado', off: 'chapa sin' };

/** La pantalla: las reglas, lo que salta ahora y el botón de nueva regla. */
export function PantallaReglas({ M, F, ejemplos, reglas, hoy, edita, guardar, pie }: {
  M: Record<string, Metrica>; F: Record<string, FiltroRegla>; ejemplos: { nom: string; r: Partial<Regla> }[]; reglas: Regla[]; hoy: string; edita: boolean;
  guardar: (L: Regla[], msg: string) => Promise<boolean>; pie?: string;
}) {
  const [ed, setEd] = useState<Partial<Regla> | null>(null);
  const [quitar, setQuitar] = useState('');
  const L = reglas.filter((r) => M[r.m]), S = evaluar(M, L, hoy);
  return (
    <section className="tarjeta-seccion" aria-label="Reglas automáticas">
      <div className="col-hd"><h3>Reglas automáticas</h3><span className="nota" style={{ margin: 0 }}>{L.length ? `${L.length} ${L.length === 1 ? 'regla' : 'reglas'}` : 'ninguna todavía'}</span></div>
      {!L.length && <p className="nota">Monta una regla como una frase (qué miro, de qué, cuándo y a partir de cuánto) y la app te avisará sola cuando se cumpla.</p>}
      {L.map((r) => {
        const n = S.filter((x) => x.r.id === r.id).length, off = r.activa === false;
        return <div key={r.id} className="col-fila col-regla" aria-label={frase(M, F, r)}>
          <div><b>{frase(M, F, r)}</b>
            <div className="nota" style={{ margin: 0 }}>{M[r.m].g} · {(NIV.find((z) => z[0] === r.niv) ?? NIV[0])[1].toLowerCase()} · <span className={CHAPA[off ? 'off' : n ? r.niv : 'ok']}>{off ? 'apagada' : n ? `salta ahora: ${n} ${n === 1 ? 'aviso' : 'avisos'}` : 'ahora no salta'}</span></div></div>
          {edita && <span className="botones-eleccion">
            <button type="button" className="boton sec peq" onClick={() => void guardar(reglas.map((z) => (z.id === r.id ? { ...z, activa: off } : z)), off ? 'Regla encendida' : 'Regla apagada')}>{off ? 'Encender' : 'Apagar'}</button>
            <button type="button" className="boton sec peq" onClick={() => setEd(r)}>Cambiar</button>
            <button type="button" className="boton sec peq" onClick={() => setEd({ ...r, id: '' })}>Copiar</button>
            <button type="button" className="boton sec peq" onClick={() => {
              if (quitar !== r.id) { setQuitar(r.id); setTimeout(() => setQuitar(''), 3500); return; }
              void guardar(reglas.filter((z) => z.id !== r.id), 'Regla quitada');
            }}>{quitar === r.id ? '¿Seguro? Toca otra vez' : 'Quitar'}</button></span>}
        </div>;
      })}
      {edita && <button type="button" className="boton" onClick={() => setEd({})}>＋ Nueva regla</button>}
      {S.length > 0 && <>
        <h4 className="titulo-ir">Lo que salta ahora ({S.length})</h4>
        {S.map((a, i) => <div key={i} className="col-fila"><div><span className={CHAPA[a.niv]}>{(NIV.find((z) => z[0] === a.niv) ?? NIV[0])[1]}</span> <b>{a.t}</b><div className="nota" style={{ margin: 0 }}>{a.d}</div></div>
          {a.ir && <button type="button" className="boton peq" onClick={a.ir}>{a.btn}</button>}</div>)}
      </>}
      {pie && <p className="nota">{pie}</p>}
      {ed && <EditorRegla M={M} F={F} ejemplos={ejemplos} r0={ed} hoy={hoy} alCerrar={() => setEd(null)}
        guardar={async (r) => { const ok = await guardar(reglas.filter((z) => z.id !== r.id).concat([r]), 'Regla guardada'); if (ok) setEd(null); }} />}
    </section>
  );
}

function EditorRegla({ M, F, ejemplos, r0, hoy, alCerrar, guardar }: {
  M: Record<string, Metrica>; F: Record<string, FiltroRegla>; ejemplos: { nom: string; r: Partial<Regla> }[]; r0: Partial<Regla>; hoy: string;
  alCerrar: () => void; guardar: (r: Regla) => Promise<void>;
}) {
  const nuevo = !r0.id, k0 = Object.keys(M)[0];
  const [r, setR] = useState<Regla>(() => {
    const m = r0.m && M[r0.m] ? r0.m : k0;
    return { id: r0.id || nid(), m, f: { ...(r0.f ?? {}) }, p: pOk(M, m, r0.p), op: r0.op ?? M[m].op, n: r0.n ?? M[m].def, niv: r0.niv ?? 'warn', activa: r0.activa !== false };
  });
  const [nTxt, setNTxt] = useState(String(r.n).replace('.', ','));
  const [yendo, setYendo] = useState(false);
  const x = M[r.m], ps = perDe(M, r.m);
  const pon = (m: string) => { const y = M[m], ok = y.f ?? []; const f = Object.fromEntries(Object.entries(r.f).filter(([k]) => ok.includes(k)));
    setR({ ...r, m, f, p: pOk(M, m, r.p), op: y.op, n: y.def }); setNTxt(String(y.def).replace('.', ',')); };
  const L = Number.isFinite(r.n) ? cuenta(M, r, hoy) : [];
  const grupos = [...new Set(Object.values(M).map((y) => y.g))];
  return (
    <Ventana titulo={nuevo ? 'Nueva regla' : 'Cambiar regla'} alCerrar={alCerrar}
      pie={<><button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
        <button type="button" className="boton" disabled={yendo} onClick={async () => {
          if (!Number.isFinite(r.n)) return aviso('Pon un número');
          setYendo(true); await guardar(r); setYendo(false);
        }}>Guardar</button></>}>
      {nuevo && ejemplos.length > 0 && <label className="campo"><span>Empezar desde un ejemplo (opcional)</span>
        <select value="" onChange={(e) => { const ej = ejemplos[+e.target.value]?.r; if (!ej?.m || !M[ej.m]) return;
          setR({ ...r, m: ej.m, f: { ...(ej.f ?? {}) }, p: pOk(M, ej.m, ej.p), op: ej.op ?? M[ej.m].op, n: ej.n ?? M[ej.m].def, niv: ej.niv ?? 'warn' }); setNTxt(String(ej.n ?? M[ej.m].def).replace('.', ',')); }}>
          <option value="">Elige un ejemplo…</option>{ejemplos.map((e, i) => <option key={i} value={i}>{e.nom}</option>)}</select></label>}
      <label className="campo"><span>1 · Qué miro</span>
        <select value={r.m} onChange={(e) => pon(e.target.value)}>{grupos.map((g) => <optgroup key={g} label={g}>
          {Object.entries(M).filter(([, y]) => y.g === g).map(([k, y]) => <option key={k} value={k}>{y.e}</option>)}</optgroup>)}</select></label>
      {x.d && <p className="nota">{x.d}</p>}
      {(x.f ?? []).length > 0 && <div className="fila-campos">{(x.f ?? []).map((k, i) => F[k] && <label key={k} className="campo"><span>{i === 0 ? '2 · ' : ''}{F[k].e} (opcional)</span>
        <select value={r.f[k] ?? ''} onChange={(e) => { const f = { ...r.f }; if (e.target.value) f[k] = e.target.value; else delete f[k]; setR({ ...r, f }); }}>
          <option value="">{F[k].todos}</option>{F[k].opts().map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>)}</div>}
      {ps.length > 1 && <label className="campo"><span>3 · Cuándo</span>
        <select value={r.p} onChange={(e) => setR({ ...r, p: e.target.value as Periodo })}>{ps.map((p) => <option key={p} value={p}>{PER[p][0]}</option>)}</select></label>}
      <div className="fila-campos">
        <label className="campo"><span>4 · Avisar si es</span><select value={r.op} onChange={(e) => setR({ ...r, op: e.target.value as Op })}>
          {(Object.keys(OPS) as Op[]).map((k) => <option key={k} value={k}>{OPS[k][0]}</option>)}</select></label>
        <label className="campo"><span>Número{x.u ? ` (${x.u})` : ''}</span><input className="num" inputMode="decimal" value={nTxt}
          onChange={(e) => { setNTxt(e.target.value); const v = parseFloat(e.target.value.replace(/\./g, '').replace(',', '.')); setR({ ...r, n: Number.isFinite(v) ? v : NaN }); }} /></label>
      </div>
      <div className="campo"><span>5 · Cómo aviso</span><div className="botones-eleccion" role="group" aria-label="Cómo aviso">{NIV.map(([k, t]) =>
        <button key={k} type="button" className={'boton peq' + (r.niv === k ? '' : ' sec')} aria-pressed={r.niv === k} onClick={() => setR({ ...r, niv: k })}>{t}</button>)}</div></div>
      <div className="col-regla-prev" aria-label="Cómo quedará">
        <p style={{ margin: 0 }}>Quedará así: «<b>{frase(M, F, r)}</b>»</p>
        {!Number.isFinite(r.n) ? <p className="nota" style={{ margin: 0 }}>Pon un número</p>
          : <p className="nota" style={{ margin: 0 }}>{L.length ? `Ahora mismo saltaría ${L.length} ${L.length === 1 ? 'vez' : 'veces'}: ${L.slice(0, 4).map((it) => `${it.nom ? `${cap(it.nom)}: ` : ''}${num(it.v)}${x.u ? ` ${x.u}` : ''}`).join(' · ')}${L.length > 4 ? ` y ${L.length - 4} más` : ''}` : 'Ahora mismo no saltaría.'}</p>}
      </div>
    </Ventana>
  );
}
