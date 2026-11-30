// Producción para el Almacén (como la vieja, 11d-produccion-para-almacen.js): los kilos de aluminio consumidos por semana y por mes en cada
// nave y en cada máquina, y los días en marcha de cada máquina. El Almacén los usa para medir el gasto «por tonelada» y saber qué máquinas
// estaban paradas. Se publica en nucleo.produccion (el núcleo, para que el Almacén no dependa de Coladas).
// El consumo de cada relevo se reparte entre las máquinas en marcha de esa nave con esa aleación.
import { useEffect } from 'react';
import { col, hoy, kgAp, saldos, sumarDias, type DatosColadas } from './datos';
import { diaSig, estadoMaq, primerEvMaq, relevosDia, type EstMaq } from './dia';
import { lunesH, quienEn } from './Horneros';

export interface FilaProd { periodo: string; centro: string; activo: string; kg: number; dias: number }

export function prodResumen(D: DatosColadas): FilaProd[] {
  const S = saldos(D), h = hoy(), lim = sumarDias(h, -400), hayEv = !!primerEvMaq(D);
  const cache: Record<string, Record<string, EstMaq>> = {};
  const est = (f: string, u?: string | null) => (cache[`${f}|${u ?? ''}`] ??= estadoMaq(D, f, u));
  const F = new Map<string, FilaProd>();
  const fila = (periodo: string, centro: string, activo: string) => {
    const k = `${periodo}|${centro}|${activo}`; let x = F.get(k);
    if (!x) { x = { periodo, centro, activo, kg: 0, dias: 0 }; F.set(k, x); }
    return x;
  };
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const periodos = (f: string) => [`sem:${lunesH(f)}`, `mes:${f.slice(0, 7)}`];
  const diasC = new Set<string>();
  D.movs.forEach((r) => {
    if (r.t !== 'C' || !r.f || r.f < lim || r.f > h) return;
    const l = D.lotes.find((x) => x.id === r.o), nv = l ? l.nave : r.nv, ml = l ? l.material : r.ml; if (!nv) return;
    const kg = Math.abs(l ? kgAp(r, S) : typeof r.kg === 'number' ? r.kg : 0); if (!kg) return;
    periodos(r.f).forEach((p) => { fila(p, nv, '').kg += kg; });
    diasC.add(`${r.f}|${nv}`);
    if (!hayEv) return;
    const st = est(r.f, r.u);
    const on = D.maquinas.filter((m) => m.nave === nv && st[m.id]?.on && (!ml || st[m.id].al === ml));
    if (!on.length) return;
    on.forEach((m) => periodos(r.f).forEach((p) => { fila(p, nv, m.id).kg += kg / on.length; }));
  });
  // días en marcha: días con consumo en su nave en que la máquina estaba en marcha
  if (hayEv) diasC.forEach((k) => {
    const [f, nv] = k.split('|'), st = est(f);
    D.maquinas.filter((m) => m.nave === nv && st[m.id]?.on).forEach((m) => periodos(f).forEach((p) => { fila(p, nv, m.id).dias += 1; }));
  });
  return [...F.values()].map((x) => ({ ...x, kg: r1(x.kg) })).sort((a, b) => a.periodo.localeCompare(b.periodo) || a.centro.localeCompare(b.centro) || a.activo.localeCompare(b.activo));
}

export interface FilaRelevo { fecha: string; centro: string; turno: string; puesto: 'carga' | 'cuchara'; personas: string[] }
/** Quién estaba en cada relevo de cada nave (los relevos de ese día, carga y cuchara), desde «desde» hasta hoy. Para el Almacén (tolvas y
 *  pistones por hornero), en nucleo.relevos_personas: así no lee las tablas de Coladas. */
export function relevosResumen(D: DatosColadas, desde: string): FilaRelevo[] {
  const L: FilaRelevo[] = [], h = hoy();
  for (let f = desde; f <= h; f = diaSig(f)) D.turnos.slice(0, relevosDia(D, f)).forEach((t) => D.naves.forEach((n) => (['carga', 'cuchara'] as const).forEach((puesto) => {
    const personas = quienEn(D, f, n.id, t.id, puesto); if (personas.length) L.push({ fecha: f, centro: n.id, turno: t.id, puesto, personas });
  })));
  return L;
}

let ultimo = '', ultimoR = '';
/** Publica el resumen un rato después de cargar (como la vieja, 30 s), y solo si ha cambiado desde la última vez. */
export function usePublicarProduccion(D: DatosColadas | null, puede: boolean) {
  useEffect(() => {
    if (!D || !puede) return;
    const espera = Number((window as unknown as { __prodMs?: number }).__prodMs ?? 30000);
    const t = setTimeout(async () => {
      try {
        const R = prodResumen(D), u = JSON.stringify([D.emp, R]);
        if (u !== ultimo) { const { error } = await col().rpc('publicar_produccion', { p_empresa: D.emp, p: R }); if (!error) ultimo = u; }
      } catch { /* si falla, se vuelve a intentar en la próxima carga */ }
      try {
        const desde = sumarDias(hoy(), -400), R = relevosResumen(D, desde), u = JSON.stringify([D.emp, desde, R]); if (u === ultimoR) return;
        const { error } = await col().rpc('publicar_relevos', { p_empresa: D.emp, p_desde: desde, p: R });
        if (!error) ultimoR = u;
      } catch { /* si falla, se vuelve a intentar en la próxima carga */ }
    }, espera);
    return () => clearTimeout(t);
  }, [D, puede]);
}
