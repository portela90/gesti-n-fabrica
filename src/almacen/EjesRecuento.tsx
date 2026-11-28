// Almacén → Ejes, tanda 2 (como la app vieja): recuento modelo a modelo, revisión por código grabado (avisa de códigos repetidos),
// costes de reparación y ahorro por recuperar en planta, y análisis de reparaciones.
import { useMemo, useRef, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { bajarArchivo, cab, libro, type Celda } from '../componentes/informes';
import { alm, codMaq, fCorta, fLarga, fmt, hoy, textoError, type Catalogo } from './datos';
import {
  analisis, buscarCodigo, cabeceraAlbaran, ejesEnTexto, cuadreGrupo, datosCostes, ESTADOS, estR, grupo, grupos, maquinasGrupo, pasosEstado, precioModelo, revisado,
  type DatosCostes, type DatosEjes, type Eje, type EstadoEje, type Paso, type Periodo, type Salvado,
} from './ejes';
import { valorPiston, type DatosPistones } from './pistones';

async function hacer(pasos: Paso[]) {
  for (const p of pasos) { const { error } = await p(); if (error) { aviso(textoError(error.message)); return false; } }
  return true;
}
const porCodigo = (a: { codigo: string }, b: { codigo: string }) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true });
const pl = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
const eur = (n: number) => `${fmt(Math.round(n * 100) / 100)} €`;
const nomModelo = (D: DatosEjes, id: string | undefined) => { const m = D.modelos.find((x) => x.id === id); return m ? `${m.referencia ? `${m.referencia} ` : ''}(${m.codigo})` : '—'; };

// ---------- Recuento ----------
type Marca = 'visto' | 'maquina' | 'reparacion' | 'preparado' | 'baja';
const MARCAS: [Marca, string][] = [['visto', 'Lo veo'], ['maquina', 'En máquina'], ['reparacion', 'En taller'], ['preparado', 'Preparado']];

export function RecuentoEjes({ c, D, alCerrar, alGuardar }: { c: Catalogo; D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const mods = useMemo(() => D.modelos.filter((m) => !m.baja).sort(porCodigo), [D]);
  const [fecha, setFecha] = useState(hoy());
  const [modId, setModId] = useState(mods[0]?.id ?? '');
  const [mk, setMk] = useState<Record<string, Marca>>({});
  const [nuevos, setNuevos] = useState<{ modelo: string; numero: number }[]>([]);
  const [vistos, setVistos] = useState<Set<string>>(new Set(mods[0] ? [mods[0].id] : []));
  const [num, setNum] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id ?? null : null;
  const m = mods.find((x) => x.id === modId);
  const final = (e: Eje): EstadoEje => { const k = mk[e.id]; return k === 'visto' || k === 'maquina' ? 'planta' : k ?? estR(e); };
  const cambia = (e: Eje) => final(e) !== estR(e);
  const nCambios = (id?: string) => D.ejes.filter((e) => (!id || e.modelo_id === id) && cambia(e)).length + nuevos.filter((x) => !id || x.modelo === id).length;
  const ir = (id: string) => { setModId(id); setVistos((s) => new Set(s).add(id)); setNum(''); };
  const i = mods.findIndex((x) => x.id === modId);
  if (!m) return <Ventana titulo="Recuento de ejes" alCerrar={alCerrar}><p>No hay modelos de eje.</p></Ventana>;
  const es = D.ejes.filter((e) => e.modelo_id === m.id).sort(porCodigo);
  const ids = new Set(grupo(D, m).map((x) => x.id));
  const tocado = D.ejes.some((e) => ids.has(e.modelo_id) && mk[e.id]) || nuevos.some((x) => ids.has(x.modelo));
  const cq = cuadreGrupo(D, m, final, (e) => mk[e.id] === 'visto');
  const vis = D.ejes.filter((e) => ids.has(e.modelo_id) && mk[e.id] === 'visto').length + nuevos.filter((x) => ids.has(x.modelo)).length;
  const otros = grupo(D, m).filter((x) => x.id !== m.id);
  const comp = otros.length ? ` (lo comparte con ${otros.map((x) => x.codigo).join(', ')}: se cuentan juntos)` : '';
  const marcar = (e: Eje, k: Marca) => setMk((s) => { const n = { ...s }; if (n[e.id] === k) delete n[e.id]; else n[e.id] = k; return n; });
  function anadir() {
    const n = parseInt(num, 10);
    if (!(n > 0)) return aviso('Pon el número');
    if (D.ejes.some((z) => z.modelo_id === m!.id && z.numero === n) || nuevos.some((z) => z.modelo === m!.id && z.numero === n)) return aviso(`${m!.codigo}-${n} ya está en la lista`);
    setNuevos((L) => [...L, { modelo: m!.id, numero: n }]); setNum('');
  }
  async function guardar() {
    const t = nCambios();
    if (!t && !Object.keys(mk).length) return aviso('No has marcado nada');
    if (t && !confirm(`Se van a ajustar ${pl(t, 'eje', 'ejes')}. Las reparaciones abiertas se cierran o se anulan según corresponda. ¿Seguir?`)) return;
    setOcupado(true);
    const pasos: Paso[] = [];
    Object.keys(mk).forEach((id) => {
      const e = D.ejes.find((x) => x.id === id); if (!e) return;
      pasos.push(...pasosEstado(D, e, final(e) as 'planta' | 'preparado' | 'reparacion' | 'baja', fecha, { contado: fecha }, empresa!.id, yo, 'recuento'));
    });
    nuevos.forEach((x) => { const mo = D.modelos.find((z) => z.id === x.modelo)!;
      pasos.push(() => alm().from('ejes').insert({ empresa_id: empresa!.id, modelo_id: mo.id, numero: x.numero, codigo: `${mo.codigo}-${x.numero}`, marcado: true, obs: 'Alta en recuento', alta: fecha, contado: fecha })); });
    const ok = await hacer(pasos);
    setOcupado(false);
    if (ok) { aviso(t ? `Recuento guardado: ${pl(t, 'eje ajustado', 'ejes ajustados')}` : 'Recuento guardado: todo cuadraba'); alGuardar(); }
  }
  return (
    <Ventana titulo="Recuento de ejes" alCerrar={alCerrar} pie={<button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar recuento</button>}>
      <p className="nota">Marca solo lo que sabes: «Lo veo» los repuestos que tienes delante y «En taller» los que te confirma el taller. Los puestos en máquina déjalos sin tocar: la app comprueba que cuadren con las máquinas. Lo que no toques se queda como está.</p>
      <label className="campo"><span>Fecha del recuento</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      <label className="campo"><span>Modelo</span><select value={modId} onChange={(e) => ir(e.target.value)}>
        {mods.map((x) => { const n = nCambios(x.id); return <option key={x.id} value={x.id}>{vistos.has(x.id) ? '✓ ' : ''}{x.codigo}{x.referencia ? ` · ${x.referencia}` : ''}{n ? ` (${n} cambios)` : ''}</option>; })}</select></label>
      <div className="acciones-cal">
        <button type="button" className="boton sec peq" disabled={i <= 0} onClick={() => ir(mods[i - 1].id)}>← Anterior</button>
        <button type="button" className="boton sec peq" disabled={i >= mods.length - 1} onClick={() => ir(mods[i + 1].id)}>Siguiente modelo →</button>
      </div>
      <p className="nota">{pl(m.inyectoras.length, 'máquina lo lleva', 'máquinas lo llevan')}{m.inyectoras.length ? ` (${m.inyectoras.map((x) => codMaq(c, x)).filter(Boolean).join(', ')})` : ''}.</p>
      {!tocado ? <p className="nota">Cuando marques los repuestos que ves, aquí te dirá si cuadra con las {pl(cq.maquinas, 'máquina', 'máquinas')} que llevan este eje.</p>
        : <p className={`cuadre ${cq.d === 0 ? 'cuadre-ok' : cq.d > 0 ? 'cuadre-mal' : 'cuadre-ojo'}`} role="status">{cq.d === 0
          ? `Cuadra: ${pl(vis, 'repuesto visto', 'repuestos vistos')} + ${pl(cq.maquinas, 'puesto en máquina', 'puestos en máquina')} = ${vis + cq.maquinas} en planta${comp}.`
          : cq.d > 0 ? `Sobran ${cq.d}: la app tiene ${cq.sinVer} en planta que no ves, pero solo hay ${pl(cq.maquinas, 'máquina', 'máquinas')}${comp}. ${cq.d === 1 ? 'Ese estará en el taller o perdido: márcalo «En taller» (o dalo de baja si se ha desechado).' : `Esos ${cq.d} estarán en el taller o perdidos: márcalos «En taller» (o dales de baja si se han desechado).`}`
          : `Faltan ${-cq.d}: hay ${pl(cq.maquinas, 'máquina', 'máquinas')}${comp} y solo ${cq.sinVer} ejes en planta sin ver. Alguno que la app tiene en el taller estará ya puesto: márcalo «En máquina».`}</p>}
      <div className="lista-recuento">
        {es.map((e) => { const k = mk[e.id]; return (
          <div key={e.id} className={`recuento-eje${k === 'baja' ? ' es-baja' : cambia(e) ? ' cambia' : k ? ' marcado' : ''}`}>
            <div className="recuento-cab"><b>{e.codigo}</b><small>la app dice: {ESTADOS[e.estado]}{e.contado ? ` · contado ${fCorta(e.contado)}` : ''}</small></div>
            {k === 'baja' ? <div className="recuento-cab"><small>Se dará de baja (desechado o perdido)</small><button type="button" className="boton sec peq" onClick={() => marcar(e, 'baja')}>Deshacer</button></div>
              : <>
                <div className="botones-eleccion" role="group" aria-label={`Dónde está ${e.codigo}`}>
                  {MARCAS.map(([kk, t]) => <button key={kk} type="button" className={'boton peq' + (k === kk ? '' : ' sec')} aria-pressed={k === kk} onClick={() => marcar(e, kk)}>{t}</button>)}
                </div>
                <button type="button" className="boton-texto" onClick={() => { if (confirm(`¿Dar de baja ${e.codigo}? Solo si se ha desechado o perdido. Su historial se conserva.`)) marcar(e, 'baja'); }}>Dar de baja…</button></>}
          </div>); })}
        {nuevos.filter((x) => x.modelo === m.id).map((x) => (
          <div key={x.numero} className="recuento-eje marcado"><div className="recuento-cab"><span><b>{m.codigo}-{x.numero}</b> <small>nuevo, lo veo en planta</small></span>
            <button type="button" className="boton sec peq" onClick={() => setNuevos((L) => L.filter((z) => z !== x))}>Quitar</button></div></div>))}
      </div>
      <div className="fila-boton envuelve"><label className="campo"><span>¿Ves uno que no sale? {m.codigo}-</span><input inputMode="numeric" aria-label="Número del eje nuevo" value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, ''))} /></label>
        <button type="button" className="boton sec peq" onClick={anadir}>Añadir</button></div>
      <p className="nota" role="status">{nCambios() ? `${pl(nCambios(), 'eje cambia', 'ejes cambian')} en total` : 'Sin cambios todavía'}</p>
    </Ventana>
  );
}

// ---------- Revisión ----------
export function RevisarEjes({ c, D, alCerrar, alCambiar, alEmpezar }: { c: Catalogo; D: DatosEjes; alCerrar: () => void; alCambiar: () => void; alEmpezar: () => void }) {
  const { empresa, estado } = useSesion();
  const [cod, setCod] = useState('');
  const [msg, setMsg] = useState<{ niv: 'ok' | 'ojo' | 'mal'; t: string; botones?: { t: string; fn: () => void }[] } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id ?? null : null;
  const desde = D.conf.revision_desde ?? null;
  const vivos = D.ejes.filter((e) => e.estado !== 'baja');
  const listo = () => { setCod(''); entrada.current?.focus(); alCambiar(); };
  async function empezar() {
    if (!confirm('¿Empezar una revisión nueva? Todos los ejes vuelven a quedar «sin revisar». No se borra nada más.')) return;
    const { error } = await alm().rpc('guardar_ajuste', { p_empresa: empresa!.id, p_clave: 'ejes', p_valor: { ...(c.ajustesCrudos.get('ejes') as object ?? {}), revision_desde: hoy() } });
    if (error) return aviso(textoError(error.message));
    setMsg(null); aviso('Revisión empezada'); alEmpezar();
  }
  const ponerEn = (e: Eje, maq: string | null) => async () => {
    const pasos: Paso[] = [];
    if (maq) { const otro = D.ejes.find((x) => x.estado === 'planta' && x.maquina_id === maq && x.id !== e.id); if (otro) pasos.push(() => alm().from('ejes').update({ maquina_id: null, maquina_desde: null }).eq('id', otro.id)); }
    pasos.push(() => alm().from('ejes').update({ maquina_id: maq, maquina_desde: maq ? hoy() : null }).eq('id', e.id));
    if (await hacer(pasos)) { setMsg({ niv: 'ok', t: maq ? `✓ ${e.codigo} revisado y puesto en la ${codMaq(c, maq)}.` : `✓ ${e.codigo} revisado · de repuesto.` }); listo(); }
  };
  async function marcar() {
    const raw = cod.trim(); if (!raw) return;
    const b = buscarCodigo(D, raw);
    if (!b.eje) {
      const mo = b.modelo, n = b.numero;
      setMsg({ niv: 'ojo', t: `«${raw}» no existe en la app.${mo && n ? ` ¿Es un eje nuevo del modelo ${mo.referencia ?? ''} (${mo.codigo})?` : ' Revisa el código.'}`,
        botones: mo && n ? [{ t: `Dar de alta ${mo.codigo}-${n}`, fn: async () => {
          if (await hacer([() => alm().from('ejes').insert({ empresa_id: empresa!.id, modelo_id: mo.id, numero: n, codigo: `${mo.codigo}-${n}`, marcado: true, obs: 'Alta en revisión', alta: hoy(), contado: hoy(), revisado: new Date().toISOString() })])) {
            setMsg({ niv: 'ok', t: `✓ ${mo.codigo}-${n} dado de alta y revisado.` }); listo(); } } }] : undefined });
      return;
    }
    const e = b.eje;
    if (revisado(D, e)) { setMsg({ niv: 'mal', t: `${e.codigo} YA ESTÁ REVISADO (${fLarga(e.revisado!.slice(0, 10))}). Puede que haya dos ejes con el mismo código: comprueba la marca grabada.` }); return; }
    const ant = estR(e);
    if (!(await hacer(pasosEstado(D, e, 'planta', hoy(), { revisado: new Date().toISOString(), contado: hoy() }, empresa!.id, yo, 'revisión')))) return;
    setAbierto(e.modelo_id);
    const m = D.modelos.find((x) => x.id === e.modelo_id);
    const maqs = m ? [...new Set(grupo(D, m).flatMap((x) => x.inyectoras))] : [];
    const botones = maqs.filter((x) => x !== e.maquina_id).map((x) => ({ t: `Puesto en la ${codMaq(c, x)}`, fn: ponerEn(e, x) }));
    if (e.maquina_id && ant === 'planta') botones.push({ t: 'Es repuesto', fn: ponerEn(e, null) });
    setMsg({ niv: ant === 'planta' ? 'ok' : 'ojo', t: `${ant === 'planta' ? `✓ ${e.codigo} revisado${m?.referencia ? ` · ${m.referencia}` : ''}.` : `✓ ${e.codigo} revisado. La app lo tenía «${ESTADOS[e.estado]}»: lo he pasado a planta.`}${e.maquina_id && ant === 'planta' ? ` Apuntado puesto en la ${codMaq(c, e.maquina_id)}.` : botones.length ? ' Si está puesto en una máquina, toca cuál:' : ''}`, botones });
    listo();
  }
  const mover = (e: Eje, nu: 'planta' | 'reparacion' | 'baja', t: string) => async () => {
    if (nu === 'baja' && !confirm(`¿Dar de baja ${e.codigo}? Solo si se ha desechado o perdido. Su historial se conserva.`)) return;
    if (await hacer(pasosEstado(D, e, nu, hoy(), { contado: hoy() }, empresa!.id, yo, 'revisión'))) { aviso(`${e.codigo}: ${t}`); alCambiar(); }
  };
  const G = grupos(D).sort(porCodigo);
  return (
    <Ventana titulo="Revisar ejes" alCerrar={alCerrar}>
      <p className="nota">Escribe el código grabado en cada eje que revises y pulsa Intro. Si un código ya está revisado te avisa: puede haber dos ejes con el mismo código. Los puestos en máquina no hace falta revisarlos: la app comprueba que cuadren con las máquinas.</p>
      <div className="fila-boton envuelve">
        <span className="suave">{desde ? `Revisión desde el ${fLarga(desde)}: ${vivos.filter((e) => revisado(D, e)).length} de ${vivos.length} revisados` : 'Sin revisión empezada'}</span>
        <button type="button" className="boton sec peq" onClick={empezar}>{desde ? 'Empezar otra revisión' : 'Empezar revisión'}</button>
      </div>
      {desde && <>
        <form className="fila-boton" onSubmit={(ev) => { ev.preventDefault(); marcar(); }}>
          <input ref={entrada} aria-label="Código del eje" autoComplete="off" list="ejes-sin-revisar" value={cod} placeholder="Código del eje (p. ej. 2.3.C-4)" onChange={(e) => setCod(e.target.value)} autoFocus />
          <button type="submit" className="boton">Revisado</button>
        </form>
        <datalist id="ejes-sin-revisar">{D.ejes.filter((e) => !revisado(D, e) && e.estado !== 'baja').sort(porCodigo).map((e) => <option key={e.id} value={e.codigo} />)}</datalist>
        {msg && <div className={`cuadre ${msg.niv === 'ok' ? 'cuadre-ok' : msg.niv === 'mal' ? 'cuadre-mal' : 'cuadre-ojo'}`} role="status"><p>{msg.t}</p>
          {msg.botones?.length ? <div className="botones-eleccion">{msg.botones.map((b) => <button key={b.t} type="button" className="boton sec peq" onClick={b.fn}>{b.t}</button>)}</div> : null}</div>}
        <div className="lista-recuento">{G.map((m) => {
          const ids = new Set(grupo(D, m).map((x) => x.id)), M = maquinasGrupo(D, m);
          const es = D.ejes.filter((e) => ids.has(e.modelo_id) && e.estado !== 'baja').sort(porCodigo);
          if (!es.length) return null;
          const r = es.filter((e) => revisado(D, e)), sin = es.filter((e) => !revisado(D, e));
          const plSin = sin.filter((e) => estR(e) === 'planta').length, dif = plSin - Math.max(0, M - r.filter((e) => e.maquina_id && e.estado === 'planta').length);
          const k = [...ids].sort().join('+'), abre = abierto != null && ids.has(abierto) || abierto === k;
          const txt = !r.length ? 'sin empezar' : dif === 0 ? 'cuadra' : dif > 0 ? `sobran ${dif}` : `faltan ${-dif}`;
          return (
            <div key={k} className="recuento-eje">
              <button type="button" className="recuento-cab boton-plano" aria-expanded={abre} onClick={() => setAbierto(abre ? null : k)}>
                <span><b>{grupo(D, m).map((x) => x.codigo).join(' + ')}</b> <small>· {r.length}/{es.length} revisados</small></span>
                <span className={!r.length ? 'chapa sin' : dif === 0 ? 'chapa firmado' : dif > 0 ? 'chapa mal' : 'chapa pendiente'}>{txt}</span></button>
              {abre && <>
                <p className="nota">Sin revisar en planta: {plSin} · máquinas que lo llevan: {M}. {dif > 0 ? `Sobran ${dif}: de los que no has visto, alguno estará en el taller o perdido.` : dif < 0 ? `Faltan ${-dif}: algún eje que la app tiene en el taller estará puesto en máquina.` : 'Los que quedan sin revisar en planta son los puestos en máquina.'}</p>
                {sin.map((e) => (
                  <div key={e.id} className="recuento-cab recuento-linea"><span><b>{e.codigo}</b> <small>· {ESTADOS[e.estado]}</small></span>
                    <span className="botones-eleccion">
                      {estR(e) !== 'reparacion' && <button type="button" className="boton sec peq" onClick={mover(e, 'reparacion', 'en el taller')}>Está en el taller</button>}
                      {estR(e) !== 'planta' && <button type="button" className="boton sec peq" onClick={mover(e, 'planta', 'en planta')}>Está en máquina</button>}
                      <button type="button" className="boton-texto" onClick={mover(e, 'baja', 'dado de baja')}>Baja…</button></span></div>))}</>}
            </div>);
        })}</div>
      </>}
    </Ventana>
  );
}

// ---------- Costes y análisis ----------
export function salvadosDe(P: DatosPistones | null): Salvado[] {
  if (!P) return [];
  return P.usados.filter((u) => u.tipo === 'saca').map((u) => {
    const d = String(u.datos.d ?? ''), n = Number(u.datos.n ?? 1) || 1;
    return { fecha: u.fecha, maquina: (u.datos.maquina as string | undefined) ?? null, d, n, eur: d ? valorPiston(P, d) * n : 0 };
  });
}
export function textoCostes(D: DatosEjes, X: DatosCostes) {
  const L = [`INFORME DE EJES DE INYECCIÓN · ${X.P.t.toUpperCase()}`, ''];
  L.push(`Reparados por el taller (recibidos OK): ${X.recib.length} ejes · coste ${eur(X.coste)}`);
  L.push(`Recuperados en planta (no se mandaron al taller): ${X.recu.length} ejes · ahorro ${eur(X.ahorro)}`);
  if (X.nSal) L.push(`Pistones sacados de ejes agarrotados (se quedan en la fábrica): ${X.nSal} · valor ${eur(X.eurSal)}`);
  if (X.perd.length) L.push(`Pistones perdidos en el taller (ejes enviados con el pistón agarrotado): ${X.perd.length} · valor ${eur(X.eurPerd)}`);
  L.push(`Enviados a reparar en el periodo: ${X.env.length}`);
  if (X.pctPlanta != null) L.push(`Arreglados en planta: ${fmt(X.pctPlanta)} % (${X.recu.length} de ${X.recu.length + X.env.length} ejes que se estropearon; el resto fue al taller)`);
  L.push(`En el taller ahora: ${X.taller.length} ejes · coste previsto ${eur(X.costeTaller)}`, '');
  const ms = [...X.porMes.keys()].sort();
  if (ms.length) { L.push('POR MES:'); ms.forEach((k) => { const x = X.porMes.get(k)!; L.push(`- ${fLarga(`${k}-01`).slice(3)}: ${x.rep} reparados (${eur(x.coste)})${x.rec ? ` · ${x.rec} recuperados (${eur(x.ahorro)})` : ''}`); }); L.push(''); }
  const ks = [...X.porMod.keys()].sort((a, b) => X.porMod.get(b)!.coste - X.porMod.get(a)!.coste);
  if (ks.length) { L.push('POR MODELO:'); ks.forEach((k) => { const x = X.porMod.get(k)!; L.push(`- ${nomModelo(D, k)}: ${x.rep} reparados (${eur(x.coste)})${x.rec ? ` · ${x.rec} recuperados (${eur(x.ahorro)} ahorrados)` : ''}`); }); }
  if (X.sinPrecio.length) L.push('', `Sin precio de reparación (no suman): ${X.sinPrecio.join(', ')}`);
  return L.join('\n');
}
async function excelCostes(c: Catalogo, D: DatosEjes, X: DatosCostes) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const res: Celda[][] = [cab(['Informe de ejes de inyección', '']), ['Periodo', `${X.P.t} (${fLarga(X.P.d)} a ${fLarga(X.P.h)})`], [],
    ['Reparados por el taller (recibidos OK)', X.recib.length], ['Coste de reparación (€)', r2(X.coste)], ['Recuperados en planta', X.recu.length], ['Ahorro por recuperar en planta (€)', r2(X.ahorro)],
    ['Pistones sacados de ejes agarrotados', X.nSal], ['Valor de esos pistones (€)', r2(X.eurSal)], ['Pistones perdidos en el taller', X.perd.length], ['Valor de los perdidos (€)', r2(X.eurPerd)],
    ['Enviados a reparar en el periodo', X.env.length], ['% de ejes arreglados en planta', X.pctPlanta ?? ''], ['En el taller ahora', X.taller.length], ['Coste previsto de los que están en el taller (€)', r2(X.costeTaller)]];
  if (X.sinPrecio.length) res.push([], ['Modelos sin precio (no suman)', X.sinPrecio.join(', ')]);
  const cod = (id: string | undefined) => D.modelos.find((m) => m.id === id)?.codigo ?? '', ref = (id: string | undefined) => D.modelos.find((m) => m.id === id)?.referencia ?? '';
  const pm: Celda[][] = [cab(['Modelo', 'Referencia', 'Reparados', 'Coste (€)', 'Recuperados en planta', 'Ahorro (€)', 'Precio reparación (€)'])];
  X.porMod.forEach((x, k) => pm.push([cod(k), ref(k), x.rep, r2(x.coste), x.rec, r2(x.ahorro), precioModelo(D, k) || '']));
  const pmes: Celda[][] = [cab(['Mes', 'Reparados', 'Coste (€)', 'Recuperados en planta', 'Ahorro (€)'])];
  [...X.porMes.keys()].sort().forEach((k) => { const x = X.porMes.get(k)!; pmes.push([k, x.rep, r2(x.coste), x.rec, r2(x.ahorro)]); });
  const det: Celda[][] = [cab(['Eje', 'Modelo', 'Referencia', 'Desperfecto', 'Enviado', 'Recibido', 'Albarán', 'Coste (€)', 'Origen del coste'])];
  [...X.recib].sort((a, b) => a.r.recibido!.localeCompare(b.r.recibido!)).forEach((x) => det.push([D.ejes.find((e) => e.id === x.r.eje_id)?.codigo ?? '', cod(x.mod), ref(x.mod), x.r.desperfecto ?? '',
    x.r.enviado ? fLarga(x.r.enviado) : '', fLarga(x.r.recibido!), x.r.albaran ?? '', x.c.v || '', x.c.o]));
  const rc: Celda[][] = [cab(['Fecha recuperado', 'Inyectora', 'Modelo', 'Referencia', 'Cambio de pistón', 'Ahorro (€)'])];
  X.recu.forEach((x) => rc.push([fLarga(x.f), x.q.maquina_id ? codMaq(c, x.q.maquina_id) : '', cod(x.mod), ref(x.mod), fLarga(x.q.fecha), x.ah || '']));
  const ps: Celda[][] = [cab(['Fecha', 'Inyectora', 'Ø', 'Pistones', 'Valor (€)'])];
  X.sal.forEach((x) => ps.push([fLarga(x.fecha), x.maquina ? codMaq(c, x.maquina) : '', x.d, x.n, r2(x.eur) || '']));
  const pp: Celda[][] = [cab(['Enviado al taller', 'Eje', 'Modelo', 'Ø', 'Valor (€)', 'Desperfecto'])];
  X.perd.forEach((x) => pp.push([fLarga(x.fecha), x.eje, cod(x.modelo), x.d ?? 'sin saber', r2(x.eur) || '', x.desperfecto]));
  bajarArchivo(await libro([{ nombre: 'Resumen', filas: res, anchos: [48, 40] }, { nombre: 'Por modelo', filas: pm, anchos: [12, 24, 10, 10, 12, 10, 12] },
    { nombre: 'Por mes', filas: pmes, anchos: [10, 10, 10, 12, 10] }, { nombre: 'Reparaciones', filas: det, anchos: [12, 12, 22, 30, 11, 11, 12, 10, 16] },
    { nombre: 'Recuperados en planta', filas: rc, anchos: [12, 10, 12, 22, 12, 10] }, { nombre: 'Pistones salvados', filas: ps, anchos: [11, 10, 8, 9, 10] },
    { nombre: 'Pistones perdidos', filas: pp, anchos: [12, 12, 12, 8, 10, 30] }]), `Informe ejes ${X.P.d} a ${X.P.h}.xlsx`);
}

export function CostesEjes({ c, D, P }: { c: Catalogo; D: DatosEjes; P: DatosPistones | null }) {
  const [k, setK] = useState<Periodo>('12m');
  const X = useMemo(() => datosCostes(D, k, salvadosDe(P), P?.conf.diametros ?? [], (d) => (P ? valorPiston(P, d) : 0)), [D, P, k]);
  const ks = [...X.porMod.keys()].sort((a, b) => X.porMod.get(b)!.coste + X.porMod.get(b)!.ahorro - X.porMod.get(a)!.coste - X.porMod.get(a)!.ahorro);
  const ms = [...X.porMes.keys()].sort();
  async function copiar() { try { await navigator.clipboard.writeText(textoCostes(D, X)); aviso('Resumen copiado'); } catch { aviso('No se ha podido copiar'); } }
  const tabla = (titulo: string, filas: [string, ...(string | number)[]][]) => (
    <div className="tabla-scroll"><table className="tabla-inventario" aria-label={titulo}><thead><tr><th>{titulo}</th><th className="num">Reparados</th><th className="num">Coste</th><th className="num">Recuperados</th><th className="num">Ahorro</th></tr></thead>
      <tbody>{filas.map(([a, ...r]) => <tr key={a}><td>{a}</td>{r.map((x, i) => <td key={i} className="num">{x}</td>)}</tr>)}</tbody></table></div>);
  return (
    <>
      <div className="botones-eleccion" role="group" aria-label="Periodo">
        {([['mes', 'Este mes'], ['mesant', 'Mes pasado'], ['ano', 'Este año'], ['12m', '12 meses']] as [Periodo, string][]).map(([kk, t]) => (
          <button key={kk} type="button" className={'boton peq' + (k === kk ? '' : ' sec')} aria-pressed={k === kk} onClick={() => setK(kk)}>{t}</button>))}
      </div>
      <dl className="cifras-ficha">
        <div><dt>Coste taller</dt><dd>{eur(X.coste)}</dd></div>
        <div><dt>Reparados</dt><dd>{X.recib.length}</dd></div>
        <div><dt>Ahorro en planta</dt><dd>{eur(X.ahorro)}</dd></div>
        <div><dt>Recuperados</dt><dd>{X.recu.length}</dd></div>
        <div><dt>Pistones salvados</dt><dd>{X.nSal}{X.eurSal ? ` · ${eur(X.eurSal)}` : ''}</dd></div>
        <div><dt>Perdidos en el taller</dt><dd>{X.perd.length}{X.eurPerd ? ` · ${eur(X.eurPerd)}` : ''}</dd></div>
        <div><dt>En el taller ahora</dt><dd>{X.taller.length} · {eur(X.costeTaller)}</dd></div>
        <div><dt>Arreglados en planta</dt><dd>{X.pctPlanta != null ? `${fmt(X.pctPlanta)} %` : '—'}</dd></div>
      </dl>
      {X.sinPrecio.length > 0 && <p className="cuadre cuadre-ojo">Sin precio de reparación: {X.sinPrecio.join(', ')}. Esos ejes no suman. Ponlo en Modelos → el modelo → precio.</p>}
      <div className="acciones-cal">
        <button type="button" className="boton sec peq" onClick={() => excelCostes(c, D, X)}>Descargar Excel</button>
        <button type="button" className="boton sec peq" onClick={copiar}>Copiar resumen</button>
      </div>
      {ks.length ? tabla('Modelo', ks.map((id) => { const x = X.porMod.get(id)!; return [nomModelo(D, id), x.rep, eur(x.coste), x.rec, eur(x.ahorro)]; }))
        : <p className="nota">No hay reparaciones recibidas ni ejes recuperados en este periodo.</p>}
      {ms.length > 1 && tabla('Mes', ms.map((m) => { const x = X.porMes.get(m)!; return [`${m.slice(5)}/${m.slice(0, 4)}`, x.rep, eur(x.coste), x.rec, eur(x.ahorro)]; }))}
      <p className="nota">Coste = importe del albarán si lo pusiste al recibir; si no, el precio de reparación del modelo. Ahorro = precio de reparación de cada eje en cuarentena que recuperas en planta. Pistones salvados = los sacados de un eje agarrotado: se quedan en la fábrica y valen, como mínimo, lo que pagan en la chatarrería. Perdidos en el taller = ejes mandados al taller con el pistón agarrotado dentro: el pistón no vuelve.</p>
    </>
  );
}

export function AnalisisEjes({ D, alAbrir }: { D: DatosEjes; alAbrir: (e: Eje) => void }) {
  const A = useMemo(() => analisis(D), [D]);
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return (
    <>
      <h3 className="titulo-ir">Envíos y recepciones OK · {A.ano}</h3>
      {A.meses.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Envíos por mes"><thead><tr><th>Mes</th><th className="num">Enviados</th><th className="num">Recibidos OK</th></tr></thead>
        <tbody>{A.meses.map(([m, x]) => <tr key={m}><td>{MES[m - 1]}</td><td className="num">{x.e}</td><td className="num">{x.r}</td></tr>)}</tbody></table></div> : <p className="nota">Sin envíos este año.</p>}
      <h3 className="titulo-ir">Ejes con más reparaciones</h3>
      <div className="lista">{A.top.map((x) => x.eje && (
        <button key={x.eje.id} type="button" className="fila" onClick={() => alAbrir(x.eje!)}>
          <span className="fila-txt"><b>{x.eje.codigo}</b><small>{pl(x.n, 'reparación', 'reparaciones')} · {fmt(x.d)} días fuera · último envío {fCorta(x.u)}</small></span>
          <span className="fila-flecha" aria-hidden="true">›</span></button>))}</div>
      <h3 className="titulo-ir">Plazo y calidad por albarán</h3>
      {A.albaranes.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Por albarán"><thead><tr><th>Albarán</th><th className="num">Ejes</th><th className="num">Días medios</th><th className="num">NO-OK</th></tr></thead>
        <tbody>{A.albaranes.map((x) => <tr key={x.alb}><td>{x.alb}</td><td className="num">{x.n}</td><td className="num">{fmt(Math.round((x.d / x.n) * 10) / 10)}</td><td className="num">{x.nk ? `${x.nk} (${Math.round((x.nk / x.n) * 100)} %)` : '—'}</td></tr>)}</tbody></table></div>
        : <p className="nota">Todavía no hay albaranes apuntados al recibir.</p>}
    </>
  );
}

// ---------- Albarán del taller con una foto ----------
/** Foto al albarán → el móvil lee el texto (gratis) y busca el código grabado de los ejes que están en el taller.
 *  Los marcados quedan «Llegado, por revisar» (la reparación sigue abierta) hasta que se revisan: OK a planta o NO-OK. */
export function AlbaranTaller({ D, alCerrar, alGuardar }: { D: DatosEjes; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id ?? null : null;
  const L = useMemo(() => D.ejes.filter((e) => e.estado === 'reparacion' || e.estado === 'devuelto').sort(porCodigo), [D]);
  const [leyendo, setLeyendo] = useState<string | null>(null);
  const [leido, setLeido] = useState<Map<string, string> | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [albaran, setAlbaran] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [ocupado, setOcupado] = useState(false);
  async function foto(f: File | undefined) {
    if (!f) return;
    setLeyendo('Preparando el lector…');
    try {
      const { leerFoto } = await import('./ocr');
      const T = await leerFoto(f, setLeyendo);
      const en = ejesEnTexto(T, L), cabe = cabeceraAlbaran(T);
      setLeido(en); setSel(new Set(en.keys()));
      if (cabe.albaran) setAlbaran(cabe.albaran);
      if (cabe.fecha && cabe.fecha <= hoy()) setFecha(cabe.fecha);
    } catch (e) { aviso(`No se ha podido leer el albarán: ${(e as Error).message}`); }
    setLeyendo(null);
  }
  const norm = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ya = albaran.trim() ? D.reps.filter((r) => r.albaran && norm(r.albaran) === norm(albaran) && (r.resultado === 'ok' || r.llegado)) : [];
  async function guardar() {
    const lista = L.filter((e) => sel.has(e.id));
    if (!lista.length) return aviso('Marca los ejes que han llegado');
    setOcupado(true);
    const pasos: Paso[] = [];
    lista.forEach((e) => {
      const r = D.reps.filter((x) => x.eje_id === e.id && !x.resultado).pop();
      if (r) pasos.push(() => alm().from('eje_reparaciones').update({ llegado: fecha, albaran: albaran.trim() || r.albaran }).eq('id', r.id));
      else pasos.push(() => alm().from('eje_reparaciones').insert({ empresa_id: empresa!.id, eje_id: e.id, alta: fecha, enviado: fecha, llegado: fecha, desperfecto: '—', albaran: albaran.trim() || null, creado_por: yo }));
      pasos.push(() => alm().from('ejes').update({ estado: 'revisar', maquina_id: null, maquina_desde: null }).eq('id', e.id));
    });
    const ok = await hacer(pasos);
    setOcupado(false);
    if (ok) { aviso(`${pl(lista.length, 'eje ha llegado', 'ejes han llegado')}: quedan por revisar`); alGuardar(); }
  }
  return (
    <Ventana titulo="Albarán del taller" alCerrar={alCerrar} pie={leido ? <button type="button" className="boton" disabled={ocupado} onClick={guardar}>Dar entrada, por revisar ({sel.size})</button> : undefined}>
      {!leido && <>
        <p className="nota">Haz una foto al albarán del taller. El móvil lee el texto (gratis, la foto no sale del móvil) y busca el código grabado de los ejes que tienes en el taller.</p>
        <label className={`boton${leyendo ? ' desactivado' : ''}`}>📷 Hacer la foto al albarán
          <input type="file" accept="image/*" capture="environment" hidden disabled={!!leyendo} aria-label="Foto del albarán" onChange={(e) => foto(e.target.files?.[0])} /></label>
        {leyendo && <p className="nota" role="status" aria-busy="true">{leyendo}</p>}
        <button type="button" className="boton-texto" onClick={() => { setLeido(new Map()); setSel(new Set()); }}>Sin foto: marcar a mano</button>
      </>}
      {leido && <>
        {ya.length > 0 && <p className="cuadre cuadre-mal">Ojo: con el albarán {albaran} ya entraron {ya.map((r) => D.ejes.find((e) => e.id === r.eje_id)?.codigo ?? '').join(', ')}. Revisa que no lo metas dos veces.</p>}
        <p className="nota">{leido.size ? `En el albarán salen ${pl(leido.size, 'eje', 'ejes')} (ya marcados). ` : 'No se ha reconocido ningún eje. '}Estos son todos los que tenías en el taller: marca los que han llegado. Quedan «por revisar» hasta que los revises; no cuentan como OK ni en planta.</p>
        <div className="fila-campos">
          <label className="campo"><span>Nº albarán</span><input value={albaran} maxLength={80} autoComplete="off" onChange={(e) => setAlbaran(e.target.value)} /></label>
          <label className="campo"><span>Fecha de llegada</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        </div>
        <div className="lista-recuento">{[...L].sort((a, b) => Number(leido.has(b.id)) - Number(leido.has(a.id))).map((e) => {
          const r = D.reps.filter((x) => x.eje_id === e.id && !x.resultado).pop();
          return (
            <label key={e.id} className={`recuento-eje check${sel.has(e.id) ? ' marcado' : ''}`}>
              <span className="recuento-cab"><span><input type="checkbox" checked={sel.has(e.id)} onChange={(x) => setSel((s) => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} /> <b>{e.codigo}</b></span>
                {leido.has(e.id) && <span className="chapa firmado">En el albarán</span>}</span>
              <small className="suave">{[r?.enviado ? `en el taller desde el ${fCorta(r.enviado)}` : null, r?.desperfecto, e.estado === 'devuelto' ? 'devuelto NO-OK' : null].filter(Boolean).join(' · ')}</small>
            </label>);
        })}</div>
      </>}
    </Ventana>
  );
}
