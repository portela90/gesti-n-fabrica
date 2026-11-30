// Almacén sin red (del cotejo, 30/11; como la vieja): se abre con lo último leído (una copia en el móvil) y lo apuntado sin conexión
// (consumos, entradas, traslados y recuentos) se guarda en el móvil (IndexedDB) y se manda en orden en cuanto hay conexión.
// Cada apunte lleva su id puesto por el móvil: si llega dos veces, la base de datos no lo repite (y aquí cuenta como hecho).
// Mientras tanto, el stock y los movimientos de la pantalla ya lo cuentan.
import { useEffect, useState } from 'react';
import { alm, type Catalogo, type Mov } from './datos';

export type FilaMov = Omit<Mov, 'creado' | 'creado_por' | 'origen'> & { creado_por?: string | null };
type Accion = { tipo: 'movs'; filas: FilaMov[]; texto: string };
type Guardada = Accion & { n?: number; en: string };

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
/** Lo que aún no se ha mandado, ya contado en la pantalla (stock y movimientos), para que se vea igual que si hubiera red. */
export function conPendientes(c: Catalogo, P: Guardada[]): Catalogo {
  const filas = P.flatMap((a) => a.filas.map((f) => ({ f, en: a.en }))); if (!filas.length) return c;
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
        try {
          const r = await alm().from('movimientos').insert(a.filas);
          // si ya llegó (mismo id), no se repite: cuenta como hecho
          if (r.error && !/duplicate key|23505/i.test(`${r.error.message} ${(r.error as { code?: string }).code ?? ''}`)) error = r.error.message || 'error';
        } catch (e) { error = (e as Error).message || 'Failed to fetch'; }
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
