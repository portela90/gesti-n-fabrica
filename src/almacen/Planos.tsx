// Planos de barras (y tornillos) y de modelos de eje, como en la app vieja (decidido por Cristian el 29/11: todo menos dibujar encima).
//  · Cada plano tiene revisiones (Rev. 01, 02…): la última es la vigente; las anteriores quedan en el historial y no se borran.
//  · Una revisión se hace cambiando las medidas (el plano se dibuja solo con ellas) o subiendo el plano (PDF o foto).
//  · Cada revisión guarda qué cambia, por qué, quién, las cotas críticas y cuánto stock había.
//  · Lo del cajetín (nombre de la empresa, material de las barras) y qué familias llevan plano: ajuste «planos».
import { useEffect, useRef, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { supabase } from '../nucleo/supabase';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, codMaq, fmt, hoy, stockDe, textoError, type Articulo, type Catalogo } from './datos';
import { cotasEje, cotasGeo, difEje, difGeo, EXT_T, geoDef, geoEjeDef, lstN, revTxt, svgBarra, svgEje } from './planos-dibujo';
import type { DatosEjes, Modelo } from './ejes';

export { revTxt };

export interface Cota { n: string; v: string }
export interface DocPlano { ruta?: string; id?: string; nombre?: string; tipo?: string; fecha?: string }
export interface Rev {
  n: number; f: string; ts?: number; by?: string; cambio?: string; motivo?: string | null; gen?: Record<string, unknown> | null; doc?: DocPlano | null;
  cotas?: Cota[]; stock?: number; antes?: number | null; nueva?: boolean;
}
export interface ConfPlanos { empresa: string; material: string; familias: string[] }

export function confPlanos(c: Catalogo): ConfPlanos {
  const v = (c.ajustesCrudos.get('planos') ?? {}) as Partial<ConfPlanos>;
  return { empresa: v.empresa ?? '', material: v.material ?? '', familias: Array.isArray(v.familias) ? v.familias : [] };
}

/** Lo que necesita el cuadro del plano, igual para una barra que para un modelo de eje. */
export interface ObjPlano {
  clave: string; nombre: string; articulo: string | null; modelo: string | null; eje: boolean;
  revs: Rev[]; geo: Record<string, unknown> | null; dib: Record<string, unknown>; ud: string; stock: number; va: string[];
}

const ordenar = (R: unknown): Rev[] => (Array.isArray(R) ? (R as Rev[]) : []).filter((r) => r && Number.isFinite(Number(r.n))).slice().sort((a, b) => a.n - b.n);
const obj = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length ? (x as Record<string, unknown>) : null);

export function objBarra(c: Catalogo, a: Articulo): ObjPlano {
  const f = c.fichas.get(a.id), at = f?.atributos ?? {};
  const va = (f?.maquinas ?? []).filter((id) => c.maquinas.some((m) => m.id === id)).map((id) => codMaq(c, id));
  return {
    clave: a.id, nombre: a.codigo || a.nombre, articulo: a.id, modelo: null, eje: false, revs: ordenar(at.revisiones), geo: obj(at.geometria),
    dib: { cod: a.codigo || a.nombre, maquinas: va, tipoIny: String(at.tipo_inyectora ?? '') }, ud: a.unidad || 'uds', stock: stockDe(c, a.id), va,
  };
}

export function objModelo(c: Catalogo, D: DatosEjes, m: Modelo): ObjPlano {
  const va = m.inyectoras.filter((id) => c.maquinas.some((x) => x.id === id)).map((id) => codMaq(c, id));
  return {
    clave: m.id, nombre: `${m.codigo}${m.referencia ? ` · ${m.referencia}` : ''}`, articulo: null, modelo: m.id, eje: true, revs: ordenar(m.revisiones), geo: obj(m.geometria),
    dib: { cod: m.codigo, ref: m.referencia ?? '', maquinas: va }, ud: 'ejes', stock: D.ejes.filter((e) => e.modelo_id === m.id && e.estado !== 'baja').length, va,
  };
}

/** ¿Lleva plano este artículo? Si ya tiene revisiones o medidas, o su familia está en el ajuste «planos». */
export function llevaPlano(c: Catalogo, a: Articulo) {
  const at = c.fichas.get(a.id)?.atributos ?? {};
  if (ordenar(at.revisiones).length || obj(at.geometria)) return true;
  const fam = c.familias.find((f) => f.id === a.familia_id)?.codigo;
  return !!fam && confPlanos(c).familias.includes(fam);
}

const G = (o: ObjPlano) => (o.eje
  ? { def: geoEjeDef, svg: svgEje, cotas: cotasEje, dif: difEje }
  : { def: geoDef, svg: svgBarra, cotas: cotasGeo, dif: difGeo });
const vigente = (o: ObjPlano) => o.revs[o.revs.length - 1] ?? null;
const cotasTxt = (cs: Cota[] | undefined) => (cs ?? []).filter((x) => x.n).map((x) => x.n + (x.v ? ` ${x.v}` : '')).join(' · ');
const fF = (f: string | undefined) => { if (!f) return '—'; const [y, m, d] = String(f).slice(0, 10).split('-'); return `${d}/${m}/${y.slice(2)}`; };
const dias = (f: string) => Math.round((new Date(hoy()).getTime() - new Date(f.slice(0, 10)).getTime()) / 86400000);

/** El SVG del plano de una revisión, con el historial hasta ella (para el cuadro de revisiones del cajetín). */
function svgDe(c: Catalogo, o: ObjPlano, r: Rev, hist?: Rev[]) {
  const cp = confPlanos(c);
  return G(o).svg(o.dib, r, hist ?? o.revs.filter((x) => x.n <= r.n), { empresa: cp.empresa, material: cp.material }) as string;
}
const ancho = (svg: string) => svg.replace(' width="297mm" height="210mm"', ' width="100%"');

/** El plano dibujado convertido en imagen PNG (A4 a 300 ppp), para descargarlo o mandarlo. */
function pngDe(svg: string): Promise<Blob> {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = 3508; cv.height = 2480;
      const g = cv.getContext('2d'); if (!g) return ko(new Error('no se pudo dibujar'));
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob((b) => (b ? ok(b) : ko(new Error('no se pudo dibujar'))), 'image/png');
    };
    img.onerror = () => ko(new Error('no se pudo dibujar el plano'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
function bajar(b: Blob, nombre: string) {
  const u = URL.createObjectURL(b), x = document.createElement('a');
  x.href = u; x.download = nombre; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
const nombreArchivo = (o: ObjPlano, r: Rev, ext: string) => `${o.dib.cod || 'plano'}_${revTxt(r.n).replace('. ', '')}.${ext}`;

async function urlDoc(d: DocPlano) {
  if (!d.ruta) return null;
  const { data } = await supabase.storage.from('almacen').createSignedUrl(d.ruta, 600);
  return data?.signedUrl ?? null;
}
async function abrirDoc(d: DocPlano) {
  if (!d.ruta) return aviso('Ese archivo se subió en la app vieja y no está en la nueva.');
  const u = await urlDoc(d);
  if (!u) return aviso('No se ha podido abrir el archivo.');
  window.open(u, '_blank', 'noopener');
}

/** Miniatura de una foto subida (los PDF, un botón). */
function MiniDoc({ d }: { d: DocPlano }) {
  const [u, setU] = useState<string | null>(null);
  const img = (d.tipo ?? '').startsWith('image/');
  useEffect(() => { let vivo = true; if (img && d.ruta) urlDoc(d).then((x) => { if (vivo) setU(x); }); return () => { vivo = false; }; }, [d.ruta, img]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d.ruta) return <p className="nota">Archivo de la app vieja ({d.nombre ?? 'plano'}): no está en la nueva.</p>;
  return u ? <button type="button" className="plano-mini" onClick={() => abrirDoc(d)} aria-label="Abrir el plano"><img src={u} alt={`Plano ${d.nombre ?? ''}`} /></button>
    : <button type="button" className="boton sec peq" onClick={() => abrirDoc(d)}>Abrir {d.nombre ?? 'plano'}</button>;
}

// =====================================================================================
// El cuadro «Plano» de la ficha
// =====================================================================================
export function CajaPlano({ c, o, alCambiar }: { c: Catalogo; o: ObjPlano; alCambiar: () => void }) {
  const { puede } = useSesion();
  const [v, setV] = useState<null | 'medidas' | 'subir' | 'hist' | { ver: Rev }>(null);
  const r = vigente(o), edita = puede('almacen.plano.editar');
  const reciente = r && r.n > 1 && r.f && dias(r.f) <= 30;
  const listo = () => { setV(null); alCambiar(); };
  return (
    <section className="tarjeta-seccion" aria-label="Plano">
      <h3 className="titulo-ir">Plano · {r ? `${revTxt(r.n)} vigente` : 'sin plano'}</h3>
      {!o.eje && o.va.length > 0 && <p className="nota">Va en: {o.va.join(', ')}</p>}
      {reciente && <p className="aviso-linea">Modificado hace {dias(r.f)} días ({fF(r.f)}): {r.cambio}</p>}
      {r ? <div className="plano-fila">
        {r.gen ? <button type="button" className="plano-mini" onClick={() => setV({ ver: r })} aria-label="Abrir el plano" dangerouslySetInnerHTML={{ __html: ancho(svgDe(c, o, r)) }} />
          : r.doc ? <MiniDoc d={r.doc} /> : null}
        <p className="nota">{revTxt(r.n)} · {fF(r.f)}{r.by ? ` · ${r.by}` : ''}{r.n > 1 && r.cambio ? ` · ${r.cambio}` : ''}</p>
      </div> : <p className="nota">Todavía no hay plano.{edita ? (o.geo ? ' Créalo con las medidas o súbelo como Rev. 01.' : ' Créalo con las medidas o súbelo (PDF o foto) como Rev. 01.') : ''}</p>}
      {r && (r.cotas ?? []).length > 0 && <p className="nota">Cotas críticas: {cotasTxt(r.cotas)}</p>}
      <div className="plano-botones">
        {r?.gen && <button type="button" className="boton sec peq" onClick={() => setV({ ver: r })}>Ver plano</button>}
        {edita && <button type="button" className="boton sec peq" onClick={() => setV('medidas')}>{r?.gen ? 'Cambiar medidas (nueva revisión)' : 'Crear plano con las medidas'}</button>}
        {edita && <button type="button" className="boton sec peq" onClick={() => setV('subir')}>{r ? 'Subir otro plano (nueva revisión)' : 'Subir plano (Rev. 01)'}</button>}
        {o.revs.length > 0 && <button type="button" className="boton sec peq" onClick={() => setV('hist')}>Historial ({o.revs.length})</button>}
      </div>
      {v === 'medidas' && <FormMedidas c={c} o={o} alCerrar={() => setV(null)} alGuardar={listo} />}
      {v === 'subir' && <FormSubir o={o} alCerrar={() => setV(null)} alGuardar={listo} />}
      {v === 'hist' && <Historial c={c} o={o} alCerrar={() => setV(null)} />}
      {v && typeof v === 'object' && <VerPlano c={c} o={o} r={v.ver} alCerrar={() => setV(null)} />}
    </section>
  );
}

/** El plano a pantalla completa: acercar, descargar (PNG) e imprimir. */
export function VerPlano({ c, o, r, alCerrar }: { c: Catalogo; o: ObjPlano; r: Rev; alCerrar: () => void }) {
  const [z, setZ] = useState(1);
  const svg = svgDe(c, o, r);
  async function descargar() {
    try { bajar(await pngDe(svg), nombreArchivo(o, r, 'png')); aviso('Plano descargado'); } catch { aviso('No se ha podido descargar'); }
  }
  function imprimir() {
    const w = window.open('', '_blank');
    if (!w) return aviso('El navegador no deja abrir la ventana para imprimir.');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${nombreArchivo(o, r, 'pdf')}</title><style>@page{size:A4 landscape;margin:0}body{margin:0}svg{width:297mm;height:210mm}</style></head><body>${svg}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  }
  return (
    <Ventana titulo={`Plano ${o.nombre} · ${revTxt(r.n)}`} alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec peq" aria-label="Alejar" onClick={() => setZ((x) => Math.max(1, x / 1.4))}>−</button>
      <button type="button" className="boton sec peq" aria-label="Acercar" onClick={() => setZ((x) => Math.min(4, x * 1.4))}>+</button>
      <button type="button" className="boton sec" onClick={imprimir}>Imprimir</button>
      <button type="button" className="boton" onClick={descargar}>Descargar</button></>}>
      <div className="plano-grande"><div style={{ width: `${z * 100}%` }} dangerouslySetInnerHTML={{ __html: ancho(svg) }} /></div>
    </Ventana>
  );
}

function Cotas({ cotas, antes, cambiar }: { cotas: Cota[]; antes: Cota[]; cambiar: (c: Cota[]) => void }) {
  return (
    <fieldset className="maquinas-varias"><legend>Cotas críticas (las que garantiza el proveedor)</legend>
      {cotas.map((x, i) => {
        const p = antes.find((y) => y.n === x.n), cambia = antes.length > 0 && (!p || p.v !== x.v);
        return (
          <div key={i} className="fila-campos">
            <label className="campo"><span>Cota</span><input value={x.n} placeholder="p. ej. Ø46" onChange={(e) => cambiar(cotas.map((y, j) => (j === i ? { ...y, n: e.target.value } : y)))} /></label>
            <label className="campo"><span>Valor{cambia ? ' (cambia)' : ''}</span><input value={x.v} placeholder="p. ej. -0.03/-0.06" onChange={(e) => cambiar(cotas.map((y, j) => (j === i ? { ...y, v: e.target.value } : y)))} /></label>
            <button type="button" className="boton sec peq" aria-label={`Quitar la cota ${x.n}`} onClick={() => cambiar(cotas.filter((_, j) => j !== i))}>✕</button>
          </div>);
      })}
      <button type="button" className="boton sec peq" onClick={() => cambiar([...cotas, { n: '', v: '' }])}>＋ Cota crítica</button>
    </fieldset>
  );
}

async function guardarRev(o: ObjPlano, emp: string, rev: Record<string, unknown>) {
  const { data, error } = await alm().rpc('nueva_revision', { p_empresa: emp, p_articulo: o.articulo, p_modelo: o.modelo, p_rev: rev });
  if (error) { aviso(textoError(error.message)); return false; }
  aviso(`${revTxt(Number(data))} guardada`); return true;
}

// =====================================================================================
// Cambiar las medidas → nueva revisión dibujada
// =====================================================================================
type Campo = { k: string; t: string; num?: boolean; lista?: boolean; ph?: string; opc?: [string, string][] };
const CAMPOS_BARRA: Campo[][] = [
  [{ k: 'L', t: 'Longitud importante (±0.2)', num: true }, { k: 'd', t: 'Ø cuerpo (±0.25)', num: true }],
  [{ k: 'lr', t: 'Largo rosca punta', num: true }, { k: 'ec', t: 'Entrecaras (e/c)', num: true }],
  [{ k: 'ext', t: 'Extremo', opc: Object.entries(EXT_T) as [string, string][] }, { k: 'rd', t: 'Rosca punta', opc: [['M20', 'M20'], ['M16', 'M16']] }],
  [{ k: 'nota', t: 'Nota en el plano (opcional)', ph: 'p. ej. Tornillos DIN912 M20x120' }],
];
const CAMPOS_EJE: Campo[][] = [
  [{ k: 'L', t: 'Cota importante (±0.5)', num: true }, { k: 'T', t: 'Cota total (±0.5)', num: true }],
  [{ k: 'Dc', t: 'Ø cabeza', num: true }, { k: 'tDc', t: 'Tolerancia' }],
  [{ k: 'lc', t: 'Cota cabeza', num: true }, { k: 'tlc', t: 'Tolerancia' }],
  [{ k: 'db', t: 'Ø cuerpo', num: true }, { k: 'tdb', t: 'Tolerancia' }],
  [{ k: 'df', t: 'Ø delantero (0 = no tiene)', num: true }, { k: 'ec', t: 'Entrecaras (e.c.)' }],
  [{ k: 'Ds', t: 'Ø escalón (0 = no tiene)', num: true }, { k: 'ls', t: 'Largo hasta fin del escalón', num: true }],
  [{ k: 'juntas', t: 'Cotas de juntas', lista: true, ph: '125, 135, 150' }, { k: 'refr', t: 'Refrigeración G1/4', lista: true, ph: '112' }],
  [{ k: 'rosca', t: 'Rosca' }, { k: 'tubo', t: 'Largo tubo latón', num: true }],
  [{ k: 'mat', t: 'Material' }, { k: 'tipo', t: 'Tipo (título)', ph: 'STP 900' }],
  [{ k: 'nota', t: 'Nota en el plano (opcional)' }],
];
const aTexto = (x: unknown) => (Array.isArray(x) ? x.join(', ') : x == null ? '' : String(x));

function FormMedidas({ c, o, alCerrar, alGuardar }: { c: Catalogo; o: ObjPlano; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const g0 = useRef(G(o)).current, v = vigente(o), n = v ? v.n + 1 : 1;
  const base = g0.def(JSON.parse(JSON.stringify(v?.gen ?? o.geo ?? {}))) as Record<string, unknown>;
  const [txt, setTxt] = useState<Record<string, string>>(() => Object.fromEntries(Object.keys(base).map((k) => [k, aTexto(base[k])])));
  const [cambio, setCambio] = useState(''), [tocado, setTocado] = useState(false), [motivo, setMotivo] = useState('');
  const [por, setPor] = useState(estado.fase === 'dentro' ? estado.sesion.usuario?.nombre ?? '' : '');
  const [ocupado, setOcupado] = useState(false);
  const campos = o.eje ? CAMPOS_EJE : CAMPOS_BARRA;
  const todos = campos.flat();
  // las medidas tal como se dibujan: los números como números y las listas como listas
  const g: Record<string, unknown> = { ...base };
  todos.forEach((f) => {
    const t = txt[f.k] ?? '';
    if (f.num) { const q = parseFloat(t.replace(',', '.')); if (Number.isFinite(q) && q >= 0) g[f.k] = q; }
    else if (f.lista) g[f.k] = lstN(t);
    else g[f.k] = t;
  });
  const ds: string[] = v?.gen ? g0.dif(v.gen, g) : [];
  const auto = ds.join(' · ');
  const cambioFinal = tocado ? cambio : auto;
  const prev = ancho(g0.svg(o.dib, { n, f: hoy(), by: por, gen: g }, [...o.revs, { n, f: hoy(), cambio: cambioFinal || '(sin describir)' }], confPlanos(c)) as string);
  const malos = todos.filter((f) => f.num && (txt[f.k] ?? '').trim() !== '' && !(parseFloat((txt[f.k] ?? '').replace(',', '.')) >= 0));
  async function guardar() {
    if (malos.length) return aviso(`Revisa «${malos[0].t}»: tiene que ser un número.`);
    if (v?.gen && !ds.length) return aviso('No has cambiado ninguna medida.');
    if (v && !cambioFinal.trim()) return aviso('Escribe qué cambia.');
    if (!por.trim()) return aviso('Pon quién lo modifica.');
    setOcupado(true);
    const ok = await guardarRev(o, empresa!.id, { por: por.trim(), cambio: v ? cambioFinal.trim() : 'Plano inicial', motivo: motivo.trim() || null, gen: g, cotas: g0.cotas(g) });
    setOcupado(false);
    if (ok) alGuardar();
  }
  return (
    <Ventana titulo={`${v ? 'Modificar medidas' : 'Plano'} · ${o.nombre} · ${revTxt(n)}`} alCerrar={alCerrar}
      pie={<button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar {revTxt(n)}</button>}>
      {campos.map((fila, i) => (
        <div key={i} className="fila-campos">{fila.map((f) => (
          <label key={f.k} className="campo"><span>{f.t}</span>
            {f.opc ? <select value={txt[f.k] ?? ''} onChange={(e) => setTxt((x) => ({ ...x, [f.k]: e.target.value }))}>{f.opc.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
              : <input value={txt[f.k] ?? ''} inputMode={f.num ? 'decimal' : undefined} placeholder={f.ph} autoComplete="off" onChange={(e) => setTxt((x) => ({ ...x, [f.k]: e.target.value }))} />}
          </label>))}</div>))}
      <div className="plano-grande" aria-label="Cómo queda el plano" dangerouslySetInnerHTML={{ __html: prev }} />
      {v && <p className="nota">{ds.length ? `Cambios: ${auto}` : v.gen ? 'Todavía no has cambiado ninguna medida.' : ''}</p>}
      {v && <label className="campo"><span>Qué cambia (se rellena solo; puedes completarlo)</span>
        <input value={cambioFinal} autoComplete="off" onChange={(e) => { setCambio(e.target.value); setTocado(true); }} /></label>}
      {v && <label className="campo"><span>Por qué (opcional)</span><input value={motivo} autoComplete="off" placeholder="p. ej. se agarrotaba el pistón" onChange={(e) => setMotivo(e.target.value)} /></label>}
      <label className="campo"><span>Quién lo modifica</span><input value={por} autoComplete="off" onChange={(e) => setPor(e.target.value)} /></label>
      <p className="nota">Ahora hay {fmt(o.stock)} {o.ud}{v ? ` de la ${revTxt(v.n)}` : ''}. Se apunta en la revisión.</p>
    </Ventana>
  );
}

// =====================================================================================
// Subir un plano (PDF o foto) → nueva revisión
// =====================================================================================
const TIPOS_DOC: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

function FormSubir({ o, alCerrar, alGuardar }: { o: ObjPlano; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const v = vigente(o), n = v ? v.n + 1 : 1;
  const [arch, setArch] = useState<File | null>(null);
  const [cambio, setCambio] = useState(''), [motivo, setMotivo] = useState('');
  const [por, setPor] = useState(estado.fase === 'dentro' ? estado.sesion.usuario?.nombre ?? '' : '');
  const [cotas, setCotas] = useState<Cota[]>(() => JSON.parse(JSON.stringify(v?.cotas ?? [])));
  const [ocupado, setOcupado] = useState(false);
  function elegir(f: File | null) {
    if (!f) return setArch(null);
    if (!TIPOS_DOC[f.type]) return aviso('Tiene que ser un PDF o una foto (JPG o PNG).');
    if (f.size > 20 * 1024 * 1024) return aviso('El archivo pasa de 20 MB.');
    setArch(f);
  }
  async function guardar() {
    if (!arch) return aviso('Elige el archivo del plano.');
    if (v && !cambio.trim()) return aviso('Escribe qué cambia.');
    if (!por.trim()) return aviso('Pon quién lo modifica.');
    setOcupado(true);
    const ruta = `${empresa!.id}/planos/${crypto.randomUUID()}.${TIPOS_DOC[arch.type]}`;
    const up = await supabase.storage.from('almacen').upload(ruta, arch, { contentType: arch.type, upsert: false });
    if (up.error) { setOcupado(false); return aviso(`No se ha podido subir: ${textoError(up.error.message)}`); }
    const doc: DocPlano = { ruta, nombre: arch.name.slice(0, 120), tipo: arch.type, fecha: hoy() };
    const ok = await guardarRev(o, empresa!.id, { por: por.trim(), cambio: v ? cambio.trim() : 'Plano inicial', motivo: motivo.trim() || null, doc,
      cotas: cotas.filter((x) => x.n.trim()).map((x) => ({ n: x.n.trim(), v: x.v.trim() })) });
    setOcupado(false);
    if (ok) alGuardar();
  }
  return (
    <Ventana titulo={`${v ? 'Modificar plano' : 'Plano'} · ${o.nombre} · ${revTxt(n)}`} alCerrar={alCerrar}
      pie={<button type="button" className="boton" disabled={ocupado} onClick={guardar}>{ocupado ? 'Subiendo…' : `Guardar ${revTxt(n)}`}</button>}>
      {v && <p className="nota" style={{ marginTop: 0 }}>Ahora está vigente la {revTxt(v.n)} ({fF(v.f)}). La nueva será la {revTxt(n)}; la anterior queda en el historial.</p>}
      <label className="campo"><span>Plano (PDF o foto)</span><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => elegir(e.target.files?.[0] ?? null)} /></label>
      {arch && <p className="nota">✓ {arch.name}</p>}
      {v && <label className="campo"><span>Qué cambia</span><input value={cambio} autoComplete="off" placeholder="p. ej. cota 790 → 795 ±0.5" onChange={(e) => setCambio(e.target.value)} /></label>}
      {v && <label className="campo"><span>Por qué (opcional)</span><input value={motivo} autoComplete="off" placeholder="p. ej. se agarrotaba el pistón" onChange={(e) => setMotivo(e.target.value)} /></label>}
      <label className="campo"><span>Quién lo modifica</span><input value={por} autoComplete="off" onChange={(e) => setPor(e.target.value)} /></label>
      <Cotas cotas={cotas} antes={v?.cotas ?? []} cambiar={setCotas} />
      <p className="nota">Ahora hay {fmt(o.stock)} {o.ud}{v ? ` de la ${revTxt(v.n)}` : ''}. Se apunta en la revisión para que conste cuántas había antes del cambio.</p>
    </Ventana>
  );
}

// =====================================================================================
// Historial
// =====================================================================================
export function difCotas(a: Cota[] | undefined, b: Cota[] | undefined) {
  const o: string[] = [];
  (b ?? []).forEach((x) => { const p = (a ?? []).find((z) => z.n === x.n); if (!p) o.push(`${x.n}: nueva ${x.v}`); else if (p.v !== x.v) o.push(`${x.n}: ${p.v} → ${x.v}`); });
  (a ?? []).forEach((x) => { if (!(b ?? []).some((z) => z.n === x.n)) o.push(`${x.n}: quitada`); });
  return o;
}

function Historial({ c, o, alCerrar }: { c: Catalogo; o: ObjPlano; alCerrar: () => void }) {
  const [ver, setVer] = useState<Rev | null>(null);
  const R = o.revs.slice().reverse();
  return (
    <Ventana titulo={`Historial del plano · ${o.nombre}`} alCerrar={alCerrar}>
      <div className="lista">{R.map((r, i) => {
        const prev = o.revs.find((z) => z.n === r.antes), dc = prev ? difCotas(prev.cotas, r.cotas) : [];
        return (
          <div key={r.n} className="fila">
            <span className="fila-txt"><b>{revTxt(r.n)} · {i === 0 ? 'vigente' : 'obsoleta'} · {fF(r.f)}</b>
              <small>{[r.by ? `por ${r.by}` : null, r.n > 1 ? `Cambio: ${r.cambio ?? '—'}` : 'Plano inicial', r.motivo ? `Motivo: ${r.motivo}` : null,
                dc.length ? `Cotas: ${dc.join('; ')}` : null,
                r.antes != null ? `Había ${fmt(Number(r.stock ?? 0))} ${o.ud} de la ${revTxt(r.antes)}` : `Al subirlo había ${fmt(Number(r.stock ?? 0))} ${o.ud}`].filter(Boolean).join(' · ')}</small></span>
            {r.gen ? <button type="button" className="boton sec peq" onClick={() => setVer(r)}>Ver plano</button>
              : r.doc ? <button type="button" className="boton sec peq" onClick={() => abrirDoc(r.doc!)}>{r.doc.ruta ? 'Ver plano' : 'De la app vieja'}</button> : null}
          </div>);
      })}</div>
      <p className="nota">Las revisiones no se borran: así siempre se puede consultar qué plano había y cuándo cambió.</p>
      {ver && <VerPlano c={c} o={o} r={ver} alCerrar={() => setVer(null)} />}
    </Ventana>
  );
}

/** Las últimas modificaciones de planos (Rev. 02 en adelante) de una lista de piezas. */
export function ModificacionesPlanos({ c, A, alAbrir }: { c: Catalogo; A: Articulo[]; alAbrir: (a: Articulo) => void }) {
  const mods = A.flatMap((a) => objBarra(c, a).revs.filter((r) => r.n > 1).map((r) => ({ a, r })))
    .sort((x, y) => (y.r.ts ?? 0) - (x.r.ts ?? 0) || String(y.r.f).localeCompare(String(x.r.f))).slice(0, 10);
  if (!mods.length) return <p className="nota">Ningún plano modificado todavía.</p>;
  return (
    <div className="lista">{mods.map(({ a, r }) => (
      <button key={`${a.id}-${r.n}`} type="button" className="fila" onClick={() => alAbrir(a)}>
        <span className="fila-txt"><b>{a.codigo || a.nombre} · {revTxt(r.n)} · {fF(r.f)}</b>
          <small>{[r.cambio, r.by ? `por ${r.by}` : null, r.antes != null ? `quedaban ${fmt(Number(r.stock ?? 0))} de la ${revTxt(r.antes)}` : null].filter(Boolean).join(' · ')}</small></span>
      </button>))}</div>
  );
}
