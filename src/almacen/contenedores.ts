// Contenedores de la cámara de inyección (trozo 2d): datos y cuentas, las de la app vieja (tipoCont, dondeCont, cuentaTipo…).
// El panel (largos con sus máquinas, Ø y tipos que existen) viene del ajuste «contenedores», no del código.
import { alm, todas, type Catalogo } from './datos';

export interface Largo { letra: string; mm: number; color: string; maquinas: string[] }
export interface ConfContenedores { largos: Largo[]; diametros: { num: string; d: number }[]; tipos: string[]; pegatinas: string[]; pegatina_retirar?: string | null }
export const CONF_CONTENEDORES: ConfContenedores = { largos: [], diametros: [], tipos: [], pegatinas: [] };
export const confContenedores = (c: Catalogo): ConfContenedores => ({ ...CONF_CONTENEDORES, ...((c.ajustesCrudos.get('contenedores') ?? {}) as Partial<ConfContenedores>) });

export type Estado = 'estanteria' | 'taller' | 'baja';
export interface Contenedor { id: string; codigo: string; tipo: string; numero: string; estado: Estado; maquina_id: string | null; maquina_desde: string | null;
  pegatina: string | null; grabado: string | null; notas: string | null; alta: string }
export interface CambioCont { id: string; fecha: string; maquina_id: string; puesto_id: string | null; quitado_id: string | null; destino: Estado | null;
  persona_id: string | null; quien_texto: string | null; creado: string }
export interface EventoCont { id: string; contenedor_id: string; fecha: string; tipo: 'pegatina' | 'taller' | 'ampliado' | 'sin_ampliar' | 'baja'; datos: Record<string, unknown>;
  persona_id: string | null; creado: string }
export interface DatosCont { lista: Contenedor[]; cambios: CambioCont[]; eventos: EventoCont[] }
export async function cargarContenedores(emp: string): Promise<DatosCont> {
  const [lista, cambios, eventos] = await Promise.all([
    todas<Contenedor>((a, b) => alm().from('contenedores').select('*').eq('empresa_id', emp).order('codigo').range(a, b)),
    todas<CambioCont>((a, b) => alm().from('contenedor_cambios').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
    todas<EventoCont>((a, b) => alm().from('contenedor_eventos').select('*').eq('empresa_id', emp).order('fecha').range(a, b)),
  ]);
  return { lista: lista.sort((x, y) => x.codigo.localeCompare(y.codigo, 'es', { numeric: true })), cambios, eventos };
}

export const ESTADOS: Record<Estado | 'maquina', string> = { estanteria: 'En la estantería', maquina: 'Puesto', taller: 'En el taller', baja: 'De baja' };
export const donde = (k: Contenedor): Estado | 'maquina' => (k.maquina_id ? 'maquina' : k.estado);
export const largoDe = (conf: ConfContenedores, t: string) => conf.largos.find((l) => l.letra === t.charAt(0)) ?? null;
export const diamDe = (conf: ConfContenedores, t: string) => conf.diametros.find((d) => d.num === t.slice(1))?.d ?? null;
export const textoTipo = (conf: ConfContenedores, t: string) => [t, largoDe(conf, t) ? `${largoDe(conf, t)!.mm} mm` : null, diamDe(conf, t) ? `Ø${diamDe(conf, t)}` : null].filter(Boolean).join(' · ');
/** El largo (letra) que lleva una máquina. */
export const letraDe = (conf: ConfContenedores, maq: string) => conf.largos.find((l) => l.maquinas.includes(maq))?.letra ?? null;
export const vivos = (D: DatosCont) => D.lista.filter((k) => donde(k) !== 'baja');
/** Lleva la pegatina de retirar (la roja): ya no se pone; si se puede ampliar, al taller. */
export const retirar = (conf: ConfContenedores, k: Contenedor) => !!conf.pegatina_retirar && k.pegatina === conf.pegatina_retirar;
/** Por tipo: en la estantería solo cuentan los que se pueden poner (no los de retirar, que van aparte «para el taller»). */
export function cuentaTipo(D: DatosCont, t: string, conf?: ConfContenedores) {
  const L = D.lista.filter((k) => k.tipo === t), d = L.map(donde), r = (k: Contenedor) => !!conf && retirar(conf, k);
  return { tot: d.filter((x) => x !== 'baja').length, est: L.filter((k) => donde(k) === 'estanteria' && !r(k)).length, maq: d.filter((x) => x === 'maquina').length,
    tal: d.filter((x) => x === 'taller').length, rojas: L.filter((k) => donde(k) === 'estanteria' && r(k)).length };
}
/** Tipos de los que no queda ninguno de repuesto en la estantería (habiendo alguno dado de alta). */
export const sinRepuesto = (conf: ConfContenedores, D: DatosCont) => conf.tipos.filter((t) => { const c = cuentaTipo(D, t, conf); return c.tot > 0 && !c.est; });
/** Con la pegatina de retirar en la estantería: para mandar al taller a ampliar. */
export const paraTaller = (conf: ConfContenedores, D: DatosCont) => D.lista.filter((k) => retirar(conf, k) && donde(k) === 'estanteria');
/** Puestos en una máquina con la pegatina de retirar: hay que cambiarlos. */
export const puestosRetirar = (conf: ConfContenedores, D: DatosCont) => D.lista.filter((k) => retirar(conf, k) && k.maquina_id);
export const enTaller = (D: DatosCont) => D.lista.filter((k) => donde(k) === 'taller');
/** A qué tipos se puede ampliar: el mismo largo y un Ø mayor. */
export const ampliables = (conf: ConfContenedores, t: string) => conf.tipos.filter((x) => x.charAt(0) === t.charAt(0) && (diamDe(conf, x) ?? 0) > (diamDe(conf, t) ?? 0));
/** El siguiente número libre de un tipo (para grabarle). */
export const siguienteNumero = (D: DatosCont, t: string) => String(Math.max(0, ...D.lista.filter((k) => k.tipo === t).map((k) => parseInt(k.numero, 10) || 0)) + 1).padStart(2, '0');
/** Color de una pegatina por su nombre (los conocidos; el resto, gris). */
export const colorPegatina = (p: string) => ({ verde: '#16a34a', naranja: '#ea580c', roja: '#dc2626', amarilla: '#ca8a04', azul: '#2563eb' } as Record<string, string>)[p.toLowerCase()] ?? '#6b7280';
export const puestoEn = (D: DatosCont, maq: string) => D.lista.find((k) => k.maquina_id === maq) ?? null;
/** Los que se pueden poner en una máquina: los de su largo, primero los de su Ø y los de la estantería. */
export function paraMaquina(conf: ConfContenedores, D: DatosCont, maq: string, diamPiston: number | null) {
  const l = letraDe(conf, maq), antes = puestoEn(D, maq);
  return vivos(D).filter((k) => (!l || k.tipo.charAt(0) === l) && k.id !== antes?.id && !retirar(conf, k)).sort((a, b) => {
    const pa = diamPiston && diamDe(conf, a.tipo) === diamPiston ? 0 : 1, pb = diamPiston && diamDe(conf, b.tipo) === diamPiston ? 0 : 1;
    const ka = donde(a) === 'estanteria' ? 0 : 1, kb = donde(b) === 'estanteria' ? 0 : 1;
    return pa - pb || ka - kb || a.codigo.localeCompare(b.codigo, 'es', { numeric: true });
  });
}
export const historial = (D: DatosCont, k: string) => D.cambios.filter((x) => x.puesto_id === k || x.quitado_id === k).slice().reverse();
/** El número del Ø de un texto como «Ø 90 esp». */
export const numeroDiam = (t: string | null | undefined) => { const m = String(t ?? '').match(/\d+/); return m ? Number(m[0]) : null; };
