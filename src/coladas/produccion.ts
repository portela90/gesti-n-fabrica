// Producción para el Almacén (como la vieja, 11d-produccion-para-almacen.js): los kilos de aluminio consumidos por semana y por mes en cada
// nave y en cada máquina, y los días en marcha de cada máquina. El Almacén los usa para medir el gasto «por tonelada» y saber qué máquinas
// estaban paradas. Se publica en nucleo.produccion (el núcleo, para que el Almacén no dependa de Coladas).
// El consumo de cada relevo se reparte entre las máquinas en marcha de esa nave con esa aleación.
import { useEffect } from 'react';
import { col, hoy, kgAp, saldos, sumarDias, type DatosColadas } from './datos';
import { estadoMaq, primerEvMaq, type EstMaq } from './dia';
import { lunesH } from './Horneros';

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

let ultimo = '';
/** Publica el resumen un rato después de cargar (como la vieja, 30 s), y solo si ha cambiado desde la última vez. */
export function usePublicarProduccion(D: DatosColadas | null, puede: boolean) {
  useEffect(() => {
    if (!D || !puede) return;
    const espera = Number((window as unknown as { __prodMs?: number }).__prodMs ?? 30000);
    const t = setTimeout(async () => {
      try {
        const R = prodResumen(D), u = JSON.stringify([D.emp, R]); if (u === ultimo) return;
        const { error } = await col().rpc('publicar_produccion', { p_empresa: D.emp, p: R });
        if (!error) ultimo = u;
      } catch { /* si falla, se vuelve a intentar en la próxima carga */ }
    }, espera);
    return () => clearTimeout(t);
  }, [D, puede]);
}
