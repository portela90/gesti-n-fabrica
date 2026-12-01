// Almacén sin red (del cotejo, 30/11; como la vieja): se abre con lo último leído (una copia en el móvil) y lo apuntado sin conexión
// (consumos, entradas, traslados y recuentos) se guarda en el móvil (IndexedDB) y se manda en orden en cuanto hay conexión.
// Cada apunte lleva su id puesto por el móvil: si llega dos veces, la base de datos no lo repite (y aquí cuenta como hecho).
// Mientras tanto, el stock y los movimientos de la pantalla ya lo cuentan.
// Desde el 1/12 también Pistones y Ejes (como la vieja): cambios de pistón y usados (funciones con su id) y los pasos de los ejes
// (altas y cambios de filas, cada alta con su id), que se ven en la pantalla aunque aún no se hayan mandado.
import { useEffect, useState } from 'react';
import { alm, type Catalogo, type Mov } from './datos';

export type FilaMov = Omit<Mov, 'creado' | 'creado_por' | 'origen'> & { creado_por?: string | null };
/** Un paso sobre una tabla del almacén que se puede guardar en el móvil (las altas llevan su id, para no repetirlas). */
export type Op = { tabla: string; op: 'insert' | 'update'; valores: Record<string, unknown>; id?: string };
export const alta = (tabla: string, valores: Record<string, unknown>): Op => ({ tabla, op: 'insert', valores: { id: crypto.randomUUID(), ...valores } });
export const cambio = (tabla: string, valores: Record<string, unknown>, id: string): Op => ({ tabla, op: 'update', valores, id });
type Accion = { tipo: 'movs'; filas: FilaMov[]; texto: string }
  | { tipo: 'ops'; ops: Op[]; texto: string }
  | { tipo: 'rpc'; fn: string; args: Record<string, unknown>; texto: string };
export type Guardada = Accion & { n?: number; en: string };

const BD = 'almacen-sin-red', COLA = 'acciones', COPIA = 'catalogo';
function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(COLA, { keyPath: 'n', autoIncrement: true }); r.result.createObjectStore(COPIA); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
async function con<T>(almacen: string, modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise((ok, mal) => {
    const tx = db.transaction(almacen, modo); const r = f(tx.objectStore(almacen));
    tx.oncomplete = () => { db.close(); ok(r.result); };
    tx.onerror = () => { db.close(); mal(tx.error); };
  });
}
const todas = () => con<Guardada[]>(COLA, 'readonly', (s) => s.getAll() as IDBRequest<Guardada[]>);
const quitar = (n: number) => con(COLA, 'readwrite', (s) => s.delete(n));

// ---------- la copia del almacén para abrir sin red ----------
type Plano = Omit<Catalogo, 'fichas' | 'stock' | 'dotacion' | 'gestores' | 'ajustesCrudos' | 'precios'> & {
  fichas: [string, unknown][]; stock: [string, [string, number][]][]; dotacion: [string, [string, number][]][]; gestores: string[];
  ajustesCrudos: [string, unknown][]; precios: [string, unknown][]; guardado: string };
export async function guardarCopia(emp: string, c: Catalogo) {
  const p: Plano = { ...c, fichas: [...c.fichas], stock: [...c.stock].map(([k, m]) => [k, [...m]]), dotacion: [...c.dotacion].map(([k, m]) => [k, [...m]]),
    gestores: [...c.gestores], ajustesCrudos: [...c.ajustesCrudos], precios: [...c.precios], guardado: new Date().toISOString() };
  try { await con(COPIA, 'readwrite', (s) => s.put(p, emp)); } catch { /* sin sitio: no pasa nada */ }
}
export async function leerCopia(emp: string): Promise<(Catalogo & { guardado: string }) | null> {
  let p: Plano | undefined;
  try { p = await con<Plano | undefined>(COPIA, 'readonly', (s) => s.get(emp) as IDBRequest<Plano | undefined>); } catch { return null; }
  if (!p) return null;
  return { ...p, fichas: new Map(p.fichas) as Catalogo['fichas'], stock: new Map(p.stock.map(([k, m]) => [k, new Map(m)])), dotacion: new Map(p.dotacion.map(([k, m]) => [k, new Map(m)])),
    gestores: new Set(p.gestores), ajustesCrudos: new Map(p.ajustesCrudos), precios: new Map(p.precios) as Catalogo['precios'] };
}
/** Los movimientos que lleva una acción guardada (también la salida de un cambio de pistón y las entradas de los usados). */
function movsDe(a: Guardada): FilaMov[] {
  if (a.tipo === 'movs') return a.filas;
  if (a.tipo !== 'rpc') return [];
  const base = { destino_id: null, contado: null, teorico: null, centro_id: null, activos: [], persona_id: null, gestor_id: null, proveedor_id: null, albaran: null,
    pedido_en: null, motivo: null, perdida: false, nota: null, extra: {} };
  if (a.fn === 'apuntar_cambio_piston') {
    const p = a.args.p as Record<string, unknown>, d = p.descontar as { articulo: string; almacen: string } | null;
    if (!d) return [];
    return [{ ...base, id: `cola-${String(p.id)}`, empresa_id: String(p.empresa), fecha: String(p.fecha), tipo: 'salida', articulo_id: d.articulo, almacen_id: d.almacen,
      cantidad: Number(p.cantidad) || 1, activos: [String(p.activo)], nota: 'Cambio de pistón', extra: { piston: true } }];
  }
  if (a.fn === 'apuntar_usados') {
    const E = (a.args.p_entradas ?? []) as { articulo: string; almacen: string; cantidad: number; albaran?: string; nota?: string }[];
    return E.map((e, i) => ({ ...base, id: `cola-${String(a.args.p_id)}-${i}`, empresa_id: String(a.args.p_empresa), fecha: String(a.args.p_fecha), tipo: 'entrada',
      articulo_id: e.articulo, almacen_id: e.almacen, cantidad: Number(e.cantidad), albaran: e.albaran ?? null, nota: e.nota ?? null, extra: { recuperado: true } }));
  }
  return [];
}
/** Lo que aún no se ha mandado, ya contado en la pantalla (stock y movimientos), para que se vea igual que si hubiera red. */
export function conPendientes(c: Catalogo, P: Guardada[]): Catalogo {
  const filas = P.flatMap((a) => movsDe(a).map((f) => ({ f, en: a.en }))); if (!filas.length) return c;
  const ya = new Set(c.movs.map((m) => m.id));
  const nuevas = filas.filter(({ f }) => !ya.has(f.id));
  if (!nuevas.length) return c;
  const stock = new Map([...c.stock].map(([k, m]) => [k, new Map(m)]));
  const suma = (art: string, alm_: string, v: number) => { if (!stock.has(art)) stock.set(art, new Map()); const m = stock.get(art)!; m.set(alm_, (m.get(alm_) ?? 0) + v); };
  nuevas.forEach(({ f }) => {
    if (f.tipo === 'entrada' || f.tipo === 'ajuste') suma(f.articulo_id, f.almacen_id, f.cantidad);
    else if (f.tipo === 'salida') suma(f.articulo_id, f.almacen_id, -f.cantidad);
    else { suma(f.articulo_id, f.almacen_id, -f.cantidad); if (f.destino_id) suma(f.articulo_id, f.destino_id, f.cantidad); }
  });
  return { ...c, stock, movs: [...c.movs, ...nuevas.map(({ f, en }) => ({ creado_por: null, origen: null, ...f, creado: en, extra: { ...(f.extra ?? {}), sin_enviar: true } } as Mov))] };
}

// ---------- avisos para la pantalla ----------
type Estado = { pendientes: Guardada[]; errores: string[]; enviando: boolean; sinRed: boolean };
let estado: Estado = { pendientes: [], errores: [], enviando: false, sinRed: false };
const oyentes = new Set<(e: Estado) => void>();
const avisar = (c: Partial<Estado>) => { estado = { ...estado, ...c }; oyentes.forEach((f) => f(estado)); };
let alTerminar: (() => void) | null = null;
/** Lo que hay que hacer cuando la cola se vacía (volver a cargar el almacén). */
export const alVaciarse = (f: (() => void) | null) => { alTerminar = f; };
export const pendientes = async () => { try { return await todas(); } catch { return []; } };
export const marcarSinRed = (si: boolean) => avisar({ sinRed: si });
export const borrarErrores = () => avisar({ errores: [] });
export function useColaAlmacen() {
  const [e, setE] = useState(estado);
  useEffect(() => { oyentes.add(setE); void pendientes().then((p) => avisar({ pendientes: p })); return () => { oyentes.delete(setE); }; }, []);
  return e;
}
export const esDeRed = (m: string) => /Failed to fetch|NetworkError|Load failed|network|fetch failed|timeout/i.test(m);

/** Guarda unos movimientos para mandarlos luego (con su id puesto aquí) y lo intenta ya. */
export async function encolarMovs(filas: FilaMov[], texto: string) {
  await con(COLA, 'readwrite', (s) => s.add({ tipo: 'movs', filas, texto, en: new Date().toISOString() }));
  avisar({ pendientes: await todas() });
  void enviar();
}

type Resp = { error: { message: string; code?: string } | null };
// si ya llegó (mismo id), no se repite: cuenta como hecho
const yaEsta = (r: Resp) => !!r.error && /duplicate key|23505/i.test(`${r.error.message} ${r.error.code ?? ''}`);
const errorDe = (r: Resp) => (r.error && !yaEsta(r) ? r.error.message || 'error' : null);
async function paso(o: Op): Promise<Resp> {
  if (o.op === 'insert') return await alm().from(o.tabla).insert(o.valores);
  return await alm().from(o.tabla).update(o.valores).eq('id', o.id!);
}
/** Manda una acción guardada; devuelve el error (null si fue bien o ya estaba). */
async function mandar(a: Guardada): Promise<string | null> {
  if (a.tipo === 'movs') return errorDe(await alm().from('movimientos').insert(a.filas));
  if (a.tipo === 'rpc') return errorDe(await alm().rpc(a.fn, a.args));
  for (const o of a.ops) { const e = errorDe(await paso(o)); if (e) return e; }
  return null;
}

/** Pasos de Pistones o Ejes: con red se hacen ya; si se va la red, lo que falte se guarda en el móvil y se manda luego.
 *  Devuelve null si está hecho (o guardado para luego) o el error, para enseñarlo. */
export async function hacerOps(ops: Op[], texto: string): Promise<string | null> {
  for (let i = 0; i < ops.length; i++) {
    let e: string | null;
    try { e = errorDe(await paso(ops[i])); } catch (x) { e = (x as Error).message || 'Failed to fetch'; }
    if (e && (esDeRed(e) || !navigator.onLine)) { await guardar({ tipo: 'ops', ops: ops.slice(i), texto }); return null; }
    if (e) return e;
  }
  return null;
}
/** Una función de la base de datos (cambio de pistón, usados) que lleva su id: sin red se guarda y se manda luego.
 *  Devuelve el error (o null) y si se ha quedado guardada en el móvil. */
export async function llamar(fn: string, args: Record<string, unknown>, texto: string): Promise<{ error: string | null; enCola: boolean }> {
  let e: string | null;
  try { e = errorDe(await alm().rpc(fn, args)); } catch (x) { e = (x as Error).message || 'Failed to fetch'; }
  if (e && (esDeRed(e) || !navigator.onLine)) { await guardar({ tipo: 'rpc', fn, args, texto }); return { error: null, enCola: true }; }
  return { error: e, enCola: false };
}
async function guardar(a: Accion) {
  await con(COLA, 'readwrite', (s) => s.add({ ...a, en: new Date().toISOString() }));
  avisar({ pendientes: await todas(), sinRed: true });
}
/** Lo guardado sin mandar de unas tablas, para verlo ya en la pantalla. */
export function opsPendientes(P: Guardada[], tablas: string[]): Op[] {
  return P.flatMap((a) => (a.tipo === 'ops' ? a.ops.filter((o) => tablas.includes(o.tabla)) : []));
}
/** Aplica altas y cambios guardados a unas filas (por id). */
export function aplicarOps<T extends { id: string }>(filas: T[], ops: Op[], tabla: string, vacia: Partial<T> = {}): T[] {
  let L = filas;
  for (const o of ops.filter((x) => x.tabla === tabla)) {
    if (o.op === 'insert') { if (!L.some((f) => f.id === o.valores.id)) L = [...L, { ...vacia, ...o.valores } as unknown as T]; }
    else L = L.map((f) => (f.id === o.id ? { ...f, ...o.valores } : f));
  }
  return L;
}

// ---------- copia de otros datos (Pistones, Ejes) para abrir sin red ----------
export async function guardarDatos(clave: string, d: unknown) { try { await con(COPIA, 'readwrite', (s) => s.put(d, clave)); } catch { /* sin sitio */ } }
export async function leerDatos<T>(clave: string): Promise<T | null> {
  try { return (await con<T | undefined>(COPIA, 'readonly', (s) => s.get(clave) as IDBRequest<T | undefined>)) ?? null; } catch { return null; }
}
/** Carga con red y guarda la copia; sin red, la copia. Con lo pendiente ya puesto (lo hace quien llama). */
export async function cargarOCopia<T>(clave: string, cargar: () => Promise<T>): Promise<T> {
  try { const d = await cargar(); void guardarDatos(clave, d); return d; }
  catch (e) {
    const m = (e as Error).message ?? '';
    if (esDeRed(m) || !navigator.onLine) { const k = await leerDatos<T>(clave); if (k) { marcarSinRed(true); return k; } }
    throw e;
  }
}

let enMarcha: Promise<void> | null = null;
/** Manda lo que haya, en orden. Para en el primer fallo de red (se reintenta luego). */
export function enviar(): Promise<void> {
  if (enMarcha) return enMarcha;
  enMarcha = (async () => {
    avisar({ enviando: true });
    let mandada = false;
    try {
      let L: Guardada[] = []; try { L = await todas(); } catch { L = []; }
      for (const a of L) {
        let error: string | null = null;
        try { error = await mandar(a); } catch (e) { error = (e as Error).message || 'Failed to fetch'; }
        if (error && esDeRed(error)) { avisar({ sinRed: true }); break; }   // sin red: se queda para luego
        if (error) avisar({ errores: [...estado.errores, `${a.texto}: ${error}`] });
        await quitar(a.n!); mandada = true;
        avisar({ pendientes: await todas(), sinRed: false });
      }
    } finally {
      avisar({ enviando: false });
      enMarcha = null;
      if (mandada && !estado.pendientes.length) alTerminar?.();
    }
  })();
  return enMarcha;
}

// reintentar al volver la red y cada medio minuto
if (typeof window !== 'undefined') {
  addEventListener('online', () => { void enviar(); });
  setInterval(() => { if (navigator.onLine && estado.pendientes.length) void enviar(); }, 30000);
}
