// Almacén → Aceites (trozo 3a, decidido por Cristian el 29/11; como «Aceites, taladrinas y jabones» de la app vieja):
// contadores de aceite y glicol (apuntar lecturas por nave con avisos de lecturas raras, último consumo y del mes, lecturas por día y mes),
// GRG (cambio del de arriba con el nivel del de abajo, o solo el nivel) y su cotejo con los contadores, el depósito de glicol (recargas
// y niveles), la previsión y el pedido de aceites con el gasto real, y los productos por grupo.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, fCorta, fLarga, fmt, hoy, nivel, NIVEL, plazoDe, stockDe, textoError, type Articulo, type Catalogo } from './datos';
import {
  avisoLectura, cargarAceites, confAceites, cotejo, cotejoDeposito, faltaHoy, gasto, gruposGrg, kgGrg, lecturasDe, litrosMes, raros, sitios, sumarDias, tramos, vivos,
  type Contador, type DatosAceites, type Grupo, type Tramo,
} from './aceites';
import { FichaArticulo } from './Stock';
import { supabase } from '../nucleo/supabase';

/** La foto, en JPEG de 1280 px como mucho (lo que se manda a la IA). */
function aJpeg(f: File): Promise<string> {
  return new Promise((ok, mal) => {
    const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const k = Math.min(1, 1280 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      cv.getContext('2d')!.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', 0.8)); };
    im.onerror = () => { URL.revokeObjectURL(u); mal(new Error('No se ha podido abrir la foto')); };
    im.src = u;
  });
}
type Leido = { valor?: number | null; error?: string; fuera?: boolean; seguro?: boolean; dudosas?: number };
/** Botón 📷: lee el contador con una foto (función «almacen-contador»); el número se pone en la casilla para comprobarlo. */
export function FotoContador({ k, prev, alLeer }: { k: Contador; prev: number | null; alLeer: (v: number) => void }) {
  const [leyendo, setLeyendo] = useState(false);
  async function foto(f: File | undefined) {
    if (!f) return;
    setLeyendo(true);
    try {
      const image = await aJpeg(f);
      const mock = (window as unknown as { __CONT_MOCK?: (c: string) => Leido }).__CONT_MOCK;
      let r: Leido;
      if (mock) r = mock(k.id);
      else { const { data, error } = await supabase.functions.invoke('almacen-contador', { body: { contador: k.id, image } }); if (error) throw new Error(error.message); r = data as Leido; }
      if (r?.error) throw new Error(r.error);
      const v = r?.valor ?? null;
      if (v == null) aviso('No se ha podido leer el número: haz otra foto más cerca o escríbelo a mano');
      else if (r.fuera || (prev != null && (v < prev - 1 || v > prev + Math.max(prev * 0.05, 3000)))) aviso(`La foto se lee como ${fmt(v)}, que no cuadra con la última lectura (${fmt(prev ?? 0)}). Haz otra foto más de frente o escríbelo a mano.`);
      else { alLeer(v); aviso(`Leído ${fmt(v)}${r.seguro === false || r.dudosas ? ' · alguna cifra no estaba clara' : ''}: compruébalo antes de guardar`); }
    } catch (e) { aviso(`No se ha podido leer la foto: ${(e as Error).message}`); }
    setLeyendo(false);
  }
  return (
    <label className={`boton sec foto-cont${leyendo ? ' desactivado' : ''}`} title="Leer el contador con una foto">{leyendo ? '…' : '📷'}
      <input type="file" accept="image/*" capture="environment" hidden disabled={leyendo} aria-label={`Foto del contador ${k.nombre}`} onChange={(e) => { foto(e.target.files?.[0]); e.target.value = ''; }} /></label>
  );
}

const CHAPA = { bad: 'chapa mal', warn: 'chapa pendiente', ok: 'chapa firmado', na: 'chapa sin' } as const;
const n1 = (x: number) => fmt(Math.round(x * 10) / 10);
const lee = (t: string) => { const s = t.trim().replace(/\./g, '').replace(',', '.'); return s === '' ? null : Number(s); };

export function useAceites(c: Catalogo | null) {
  const { empresa } = useSesion();
  const [D, setD] = useState<DatosAceites | null>(null);
  const cargar = useCallback(async () => { if (!c) return; try { setD(await cargarAceites(empresa!.id)); } catch (e) { aviso(textoError((e as Error).message)); } }, [empresa, c]);
  useEffect(() => { cargar(); }, [cargar]);
  return { D, cargar };
}

/** Avisos de los contadores para la pantalla y para Hoy. */
export function avisosAceites(c: Catalogo, D: DatosAceites, h = hoy()) {
  const conf = confAceites(c), out: { nivel: 'bad' | 'warn'; texto: string }[] = [];
  const falta = faltaHoy(D, c, h);
  if (falta.length) out.push({ nivel: 'warn', texto: `Falta la lectura de hoy de ${falta.map((s) => s.nombre).join(' y ')}` });
  const R = raros(D, sumarDias(h, -7));
  if (R.length) out.push({ nivel: 'bad', texto: `Consumo raro: ${R.map((t) => `${t.k.nombre}${t.k.centro_id ? ` ${c.centros.find((x) => x.id === t.k.centro_id)?.nombre ?? ''}` : ''} el ${fCorta(t.f)} (${t.raro === 'baja' ? 'marca menos que antes' : `${n1(t.lpd)} ${t.k.unidad}/día, lo normal ${n1(t.normal ?? 0)}`})`).join(' · ')}` });
  gruposGrg(D).forEach((g) => {
    const R2 = cotejo(D, c.movs, g), u = R2.iv[R2.iv.length - 1];
    if (R2.malos.length) { const m = R2.malos[R2.malos.length - 1]; out.push({ nivel: 'bad', texto: `${g.nombre}: desfase de ${m.pct! > 0 ? '+' : ''}${m.pct} % en el GRG del ${fCorta(m.f)}` }); }
    else if (R2.acuMal) out.push({ nivel: 'bad', texto: `${g.nombre}: desde el ${fCorta(R2.acu!.desde)} los contadores se desvían un ${R2.acu!.pct > 0 ? '+' : ''}${R2.acu!.pct} % de lo que traían los GRG` });
    else if (u && u.cub && !u.hasta && u.l > 0 && (u.queda ?? 0) / u.l < 0.15) out.push({ nivel: 'warn', texto: `${g.nombre}: al GRG de arriba del ${fCorta(u.f)} le quedan ≈ ${n1(u.queda ?? 0)} l` });
    if (R2.sueltas.length && g.articulo_id) out.push({ nivel: 'warn', texto: `${g.nombre}: cambio de GRG apuntado el ${fCorta(R2.sueltas[R2.sueltas.length - 1].fecha)} sin salida en el almacén` });
  });
  if (conf.deposito) {
    const G = cotejoDeposito(D, conf.deposito, h);
    if (G.malos.length) out.push({ nivel: 'bad', texto: `Glicol: desfase de más del 10 % entre el depósito y los contadores (desde el ${fCorta(G.malos[G.malos.length - 1].f)})` });
    if (G.albMal.length) out.push({ nivel: 'warn', texto: `Glicol: en la recarga del ${fCorta(G.albMal[G.albMal.length - 1].f)} el nivel no sube lo que dice el albarán` });
    if (G.dias != null && G.dias < 7) out.push({ nivel: 'warn', texto: `Glicol: quedan ≈ ${n1(G.u!.queda ?? 0)} l en el depósito (unos ${G.dias} días)` });
  }
  return out;
}

/** Previsión de cada aceite con GRG: gasto por día, lo del almacén más lo puesto, cuánto dura y cuándo pedir. */
function prevision(c: Catalogo, D: DatosAceites, h: string) {
  const conf = confAceites(c);
  return gruposGrg(D).filter((g) => g.articulo_id && c.articulos.some((a) => a.id === g.articulo_id)).map((g) => {
    const a = c.articulos.find((x) => x.id === g.articulo_id)!, G = gasto(D, g, h), grg = kgGrg(c.movs, g);
    const salidas = c.movs.filter((m) => m.tipo === 'salida' && m.articulo_id === a.id && m.fecha >= sumarDias(h, -60)).reduce((s, m) => s + m.cantidad, 0) / 60;
    const kd = G?.ok ? G.lpd * g.densidad : salidas, pl = plazoDe(c, a.id) || conf.plazo_defecto;
    const R = cotejo(D, c.movs, g), u = R.iv[R.iv.length - 1];
    const instKg = u && !u.hasta && u.cub ? Math.max(0, u.l + (u.ab ?? 0) - u.cont) * g.densidad : 0;
    const st = stockDe(c, a.id), tot = st + instKg, pp = grg + kd * pl;
    const dias = kd > 0 ? Math.floor(tot / kd) : null, dPed = kd > 0 ? Math.floor((tot - pp) / kd) : null;
    return { g, a, G, porCont: !!G?.ok, kd, ld: kd / g.densidad, grg, pl, plDef: !plazoDe(c, a.id), st, instKg, dias, pp, dPed, pedido: c.fichas.get(a.id)?.pedido_en ?? null };
  });
}

export function Aceites({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa, puede } = useSesion();
  const conf = confAceites(c);
  const { D, cargar } = useAceites(c);
  const [ventana, setVentana] = useState<{ que: 'lecturas' | 'deposito' | 'reinicio'; sitio?: string; fecha?: string } | null>(null);
  const [ficha, setFicha] = useState<Articulo | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [mas, setMas] = useState(false);
  const h = hoy();
  const P = useMemo(() => (D ? prevision(c, D, h) : []), [c, D, h]);
  if (!D) return <p className="cargando" aria-busy="true">Cargando…</p>;
  const apunta = puede('almacen.movimiento.apuntar'), edita = puede('almacen.dotacion.editar');
  const S = sitios(D, c), falta = faltaHoy(D, c, h), R30 = raros(D, sumarDias(h, -30)), A = avisosAceites(c, D, h);
  const listo = () => { setVentana(null); cargar(); };
  const plegable = (k: string, titulo: string, hijo: () => React.ReactNode) => (
    <details className="plegable" open={abierto === k} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; if (o !== (abierto === k)) setAbierto(o ? k : null); }}>
      <summary>{titulo}</summary>{abierto === k && <div className="dentro-plegable">{hijo()}</div>}</details>);
  let prox: { d: number; nom: string } | null = null;
  P.forEach((x) => { if (x.pedido || x.dPed == null) return; if (!prox || x.dPed < prox.d) prox = { d: x.dPed, nom: x.g.nombre }; });
  const px = prox as { d: number; nom: string } | null;
  const hay = D.lecturas.length > 0, m0 = h.slice(0, 7);
  const productos = conf.grupos.map((g) => ({ g, L: c.articulos.filter((a) => !a.baja && String(c.fichas.get(a.id)?.atributos?.grupo ?? '') === g.codigo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) })).filter((x) => x.L.length);
  const g30 = (art: string) => c.movs.filter((m) => m.tipo === 'salida' && m.articulo_id === art && m.fecha >= sumarDias(h, -30)).reduce((s, m) => s + m.cantidad, 0);
  return (
    <>
      <dl className="cifras-ficha">
        <div><dt>Lecturas de hoy</dt><dd>{!hay ? '—' : falta.length ? 'Faltan' : vivos(D).some((k) => D.lecturas.some((l) => l.contador_id === k.id && l.fecha === h)) ? 'Hechas' : 'No toca'}</dd></div>
        <div><dt>Próximo pedido</dt><dd>{px ? (px.d <= 0 ? `Ya · ${px.nom}` : `${fCorta(sumarDias(h, px.d))} · ${px.nom}`) : '—'}</dd></div>
        <div><dt>Lecturas raras (30 días)</dt><dd>{R30.length}</dd></div>
      </dl>
      {A.map((x, i) => <p key={i} className={`cuadre ${x.nivel === 'bad' ? 'cuadre-mal' : 'cuadre-ojo'}`}>{x.texto}</p>)}
      {apunta && <div className="acciones-cal">
        <button type="button" className="boton" disabled={!S.length} onClick={() => setVentana({ que: 'lecturas', sitio: falta[0]?.clave ?? S[0]?.clave })}>Apuntar lecturas</button>
        {conf.deposito && <button type="button" className="boton sec" onClick={() => setVentana({ que: 'deposito' })}>Recarga o nivel del glicol</button>}
        {edita && <button type="button" className="boton sec peq" aria-expanded={mas} onClick={() => setMas((x) => !x)}>⋯ Más</button>}
      </div>}
      {mas && <div className="panel-mas acciones-cal"><button type="button" className="boton sec peq" onClick={() => setVentana({ que: 'reinicio' })}>Empezar de nuevo un contador</button></div>}
      {!S.length && <p className="nota">Todavía no hay contadores. Llegan con la copia de la app vieja, o se dan de alta en Ajustes.</p>}

      {S.length > 0 && plegable('contadores', 'Contadores', () => (
        <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Contadores"><thead><tr><th>Sitio</th><th>Contador</th><th className="num">Última lectura</th><th className="num">Último consumo</th><th className="num">Este mes</th></tr></thead>
          <tbody>{S.flatMap((s) => s.contadores.map((k) => {
            const L = lecturasDe(D, k), u = L[L.length - 1], T = tramos(D, k), t = T[T.length - 1], mes = litrosMes(D, k, m0);
            return (
              <tr key={k.id} className={apunta && u ? 'fila-link' : undefined} onClick={apunta && u ? () => setVentana({ que: 'lecturas', sitio: s.clave, fecha: u.fecha }) : undefined}>
                <td>{s.nombre}</td><td>{k.nombre}{t?.raro ? <span className="chapa mal"> {t.raro === 'baja' ? 'baja' : 'alto'}</span> : null}</td>
                <td className="num">{u ? `${fmt(u.valor)} (${fCorta(u.fecha)})` : '—'}</td>
                <td className="num">{t ? (t.dif < 0 ? '¿?' : `${n1(t.dif)} ${k.unidad}${t.dias > 1 ? ` (${t.dias} d)` : ''}`) : '—'}</td>
                <td className="num">{mes ? `${n1(mes)} ${k.unidad}` : '—'}</td></tr>);
          }))}</tbody></table></div>))}
      {vivos(D).filter((k) => k.dias === 'todos').map((k) => plegable(`todos-${k.id}`, `Contador ${k.nombre === 'Agua' ? 'del agua' : k.nombre}`, () => (
        <AguaVista D={D} k={k} alCorregir={apunta ? (f) => setVentana({ que: 'lecturas', sitio: k.centro_id ?? k.id, fecha: f }) : undefined} />)))}
      {S.length > 0 && plegable('raras', `Lecturas que no cuadran${R30.length ? ` (${R30.length} en 30 días)` : ''}`, () => <Raras D={D} h={h}
        alCorregir={apunta ? (t) => setVentana({ que: 'lecturas', sitio: t.k.centro_id ?? t.k.id, fecha: t.f }) : undefined} />)}
      {S.length > 0 && plegable('dias', 'Consumo por día y por mes', () => <PorDia c={c} D={D} />)}
      {gruposGrg(D).length > 0 && plegable('cotejo', 'Cotejo con los GRG', () => <Cotejo c={c} D={D} />)}
      {conf.deposito && plegable('deposito', 'Glicol · depósito', () => <DepositoVista D={D} grupo={conf.deposito!} alApuntar={apunta ? () => setVentana({ que: 'deposito' }) : undefined} />)}
      {P.length > 0 && plegable('prevision', 'Previsión y pedido de aceites', () => (<>
        {P.some((x) => !x.pedido && x.dPed != null && x.dPed <= 0) && <p className="cuadre cuadre-mal">Hay que pedir ya: {P.filter((x) => !x.pedido && x.dPed != null && x.dPed <= 0).map((x) => x.g.nombre).join(', ')}.</p>}
        {/* como la vieja: lo que toca pedir en los próximos 7 días y el gasto previsto al mes */}
        {P.some((x) => !x.pedido && x.dPed != null && x.dPed > 0 && x.dPed <= 7) && <p className="cuadre cuadre-ojo">Esta semana toca pedir: {P.filter((x) => !x.pedido && x.dPed != null && x.dPed > 0 && x.dPed <= 7)
          .map((x) => `${x.g.nombre} (el ${fCorta(sumarDias(h, x.dPed!))})`).join(', ')}.</p>}
        {P.some((x) => x.kd > 0) && <p className="nota">Gasto previsto al mes: {P.filter((x) => x.kd > 0).map((x) => `${x.g.nombre} ${fmt(Math.round(x.ld * 30))} l ≈ ${fmt(Math.round(x.kd * 30))} kg (${n1((x.kd * 30) / x.grg)} GRG)`).join(' · ')}.</p>}
        <div className="lista">{P.map((x) => (
          <button key={x.g.grupo} type="button" className="fila" onClick={() => setFicha(x.a)}>
            <span className="fila-txt"><b>{x.g.nombre}</b>
              <small>{[x.kd > 0 ? `${n1(x.ld)} l/día ≈ ${n1(x.kd)} kg${x.porCont ? '' : ' *'}` : 'sin gasto', `almacén ${fmt(Math.round(x.st))} kg (${n1(x.st / x.grg)} GRG)${x.instKg > 0 ? ` + ${fmt(Math.round(x.instKg))} kg puestos` : ''}`,
                x.dias != null ? `dura ${x.dias} d` : null, `mínimo ${fmt(Math.round(x.a.minimo ?? 0))} / pedir al llegar a ${fmt(Math.ceil(x.pp))} kg`].filter(Boolean).join(' · ')}</small></span>
            <span className={x.pedido ? 'chapa sin' : x.dPed == null ? 'chapa sin' : x.dPed <= 0 ? 'chapa mal' : x.dPed <= 7 ? 'chapa pendiente' : 'chapa firmado'}>
              {x.pedido ? 'Pedido' : x.dPed == null ? '—' : x.dPed <= 0 ? '¡Pedir ya!' : `Pedir el ${fCorta(sumarDias(h, x.dPed))}`}</span></button>))}</div>
        {P.some((x) => !x.porCont) && <p className="nota">* Con menos de 14 días de lecturas el gasto sale de las salidas del almacén.</p>}
        {P.some((x) => x.plDef) && <p className="nota">Falta el plazo de entrega de {P.filter((x) => x.plDef).map((x) => x.g.nombre).join(', ')}: cuento {conf.plazo_defecto} días (se pone en la ficha del artículo).</p>}
        <p className="nota">Mínimo sugerido = 1 GRG de reserva; pedir al llegar a = el mínimo + lo que se gasta mientras llega el pedido.</p>
        {edita && P.some((x) => Math.round(x.a.minimo ?? 0) !== Math.round(x.grg)) && <button type="button" className="boton sec peq" onClick={async () => {
          const { error } = await alm().rpc('poner_minimos', { p_empresa: empresa!.id, p_minimos: P.map((x) => ({ articulo: x.a.id, minimo: Math.round(x.grg) })) });
          if (error) return aviso(textoError(error.message));
          aviso('Mínimos puestos: 1 GRG de cada aceite'); recargar();
        }}>Poner de mínimo 1 GRG</button>}
      </>))}
      {productos.map(({ g, L }) => plegable(`g-${g.codigo}`, `${g.nombre} (${L.length})`, () => (
        <div className="lista">{L.map((a) => { const nv = nivel(c, a); return (
          <button key={a.id} type="button" className="fila" onClick={() => setFicha(a)}>
            <span className="fila-txt"><b>{a.nombre}</b><small>{[`30 días: ${fmt(Math.round(g30(a.id)))} ${a.unidad}`, c.fichas.get(a.id)?.pedido_en ? `pedido el ${fCorta(c.fichas.get(a.id)!.pedido_en)}` : null].filter(Boolean).join(' · ')}</small></span>
            <span className="fila-cifra">{fmt(Math.round(stockDe(c, a.id)))} {a.unidad}</span><span className={CHAPA[nv]}>{NIVEL[nv]}</span></button>); })}</div>)))}

      {ficha && <FichaArticulo c={c} a={ficha} alCerrar={() => setFicha(null)} alApuntar={() => setFicha(null)} alRecargar={recargar} />}
      {ventana?.que === 'lecturas' && <FormLecturas c={c} D={D} sitio0={ventana.sitio} fecha0={ventana.fecha} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'deposito' && conf.deposito && <FormDeposito D={D} grupo={conf.deposito} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'reinicio' && <Reinicio c={c} D={D} alCerrar={() => setVentana(null)} alGuardar={listo} />}
    </>
  );
}

/** Apuntar (o corregir) las lecturas de un sitio un día; en la nave de los GRG, también el cambio o el nivel de los GRG. */
function FormLecturas({ c, D, sitio0, fecha0, alCerrar, alGuardar }: { c: Catalogo; D: DatosAceites; sitio0?: string; fecha0?: string; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const conf = confAceites(c), S = sitios(D, c);
  const [sitio, setSitio] = useState(sitio0 ?? S[0]?.clave ?? '');
  const [fecha, setFecha] = useState(fecha0 ?? hoy());
  const s = S.find((x) => x.clave === sitio) ?? S[0];
  const deDia = (f: string, k: Contador) => D.lecturas.find((l) => l.contador_id === k.id && l.fecha === f);
  const iniciales = (f: string) => Object.fromEntries((s?.contadores ?? []).map((k) => [k.id, deDia(f, k) ? String(deDia(f, k)!.valor).replace('.', ',') : '']));
  const [v, setV] = useState<Record<string, string>>(() => iniciales(fecha));
  const G = gruposGrg(D);
  const enGrg = !!s && s.clave === conf.centro_grg;
  const [grg, setGrg] = useState<Record<string, { m: 'c' | 'n'; ab: string; ar: string }>>(() => Object.fromEntries(D.grg.filter((x) => x.fecha === fecha).map((x) => [x.grupo, { m: x.arriba == null ? 'c' : 'n', ab: String(x.abajo), ar: x.arriba == null ? '' : String(x.arriba) }])));
  const [avisado, setAvisado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (clave: string, f: string) => { setSitio(clave); setFecha(f); setAvisado(null); const s2 = S.find((x) => x.clave === clave);
    setV(Object.fromEntries((s2?.contadores ?? []).map((k) => [k.id, deDia(f, k) ? String(deDia(f, k)!.valor).replace('.', ',') : ''])));
    setGrg(Object.fromEntries(D.grg.filter((x) => x.fecha === f).map((x) => [x.grupo, { m: x.arriba == null ? 'c' as const : 'n' as const, ab: String(x.abajo), ar: x.arriba == null ? '' : String(x.arriba) }]))); };
  if (!s) return null;
  const ant = (k: Contador) => lecturasDe(D, k).filter((l) => l.fecha < fecha).pop();
  const ya = s.contadores.some((k) => deDia(fecha, k));
  async function guardar() {
    const vals: { k: Contador; x: number }[] = [];
    for (const k of s.contadores) { const x = lee(v[k.id] ?? ''); if (x == null) continue; if (!(x >= 0) || !Number.isFinite(x)) return aviso(`Lectura no válida en ${k.nombre}`); vals.push({ k, x }); }
    const G2: { grupo: string; abajo: number; arriba: number | null }[] = [];
    for (const [grupo, g] of Object.entries(grg)) {
      const cap = G.find((x) => x.grupo === grupo)?.capacidad ?? 1000, ok = (t: string) => { const x = lee(t); return x != null && x >= 0 && x <= cap * 1.2 ? x : null; };
      const ab = ok(g.ab); if (ab == null) return aviso(`Pon cuánto tiene el GRG de abajo de ${G.find((x) => x.grupo === grupo)?.nombre ?? grupo} (en litros)`);
      const ar = g.m === 'n' ? ok(g.ar) : null; if (g.m === 'n' && ar == null) return aviso(`Pon cuánto tiene el GRG de arriba de ${G.find((x) => x.grupo === grupo)?.nombre ?? grupo}`);
      G2.push({ grupo, abajo: ab, arriba: ar });
    }
    if (!vals.length && !G2.length) return aviso('Escribe al menos una lectura');
    const AV = vals.map(({ k, x }) => { const t = avisoLectura(D, k, fecha, x); return t ? `${k.nombre}: ${t}` : null; }).filter(Boolean) as string[];
    const firma = JSON.stringify([sitio, fecha, vals.map((x) => x.x)]);
    if (AV.length && avisado !== firma) { setAvisado(firma); return; }
    setOcupado(true);
    for (const { k, x } of vals) {
      const e = deDia(fecha, k);
      const r = e ? await alm().from('lecturas').update({ valor: x }).eq('id', e.id) : await alm().from('lecturas').insert({ empresa_id: empresa!.id, contador_id: k.id, fecha, valor: x });
      if (r.error) { setOcupado(false); return aviso(textoError(r.error.message)); }
    }
    for (const g of G2) {
      const e = D.grg.find((x) => x.grupo === g.grupo && x.fecha === fecha);
      const r = e ? await alm().from('grg_niveles').update({ abajo: g.abajo, arriba: g.arriba }).eq('id', e.id) : await alm().from('grg_niveles').insert({ empresa_id: empresa!.id, fecha, ...g });
      if (r.error) { setOcupado(false); return aviso(textoError(r.error.message)); }
    }
    setOcupado(false);
    const otra = fecha === hoy() ? faltaHoy(D, c, fecha).find((x) => x.clave !== sitio) : undefined;
    aviso(`Lecturas de ${s.nombre} guardadas${otra ? `. Falta ${otra.nombre}` : ''}`);
    if (otra) { cambiar(otra.clave, fecha); return; }
    alGuardar();
  }
  async function borrar() {
    if (!confirm(`¿Borrar las lecturas de ${s.nombre} del ${fLarga(fecha)}? Los litros se vuelven a calcular con la anterior y la siguiente.`)) return;
    const ids = s.contadores.map((k) => deDia(fecha, k)?.id).filter(Boolean) as string[];
    const { error } = await alm().from('lecturas').delete().in('id', ids);
    if (error) return aviso(textoError(error.message));
    aviso('Lecturas borradas'); alGuardar();
  }
  const AV = avisado ? s.contadores.map((k) => { const x = lee(v[k.id] ?? ''); const t = x != null ? avisoLectura(D, k, fecha, x) : null; return t ? `${k.nombre}: ${t}` : null; }).filter(Boolean) : [];
  return (
    <Ventana titulo="Lectura de contadores" alCerrar={alCerrar} pie={<button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar</button>}>
      {AV.length > 0 && <div className="cuadre cuadre-mal" role="alert"><p><b>Revisa antes de guardar:</b></p>{AV.map((t) => <p key={t!}>• {t}</p>)}<p>Si está bien, pulsa «Guardar» otra vez.</p></div>}
      <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => cambiar(sitio, e.target.value)} /></label>
      {S.length > 1 && <div className="botones-eleccion" role="group" aria-label="Dónde">{S.map((x) => (
        <button key={x.clave} type="button" className={'boton peq' + (x.clave === sitio ? '' : ' sec')} aria-pressed={x.clave === sitio} onClick={() => cambiar(x.clave, fecha)}>{x.nombre}</button>))}</div>}
      {ya && <div className="cuadre cuadre-ojo"><p>Ya hay lecturas de {s.nombre} el {fLarga(fecha)}: cambia los números que estén mal y pulsa «Guardar».</p>
        <button type="button" className="boton sec peq" onClick={borrar}>Borrar las lecturas de este día</button></div>}
      {s.contadores.map((k) => {
        const a = ant(k), x = lee(v[k.id] ?? ''), d = a && x != null ? Math.round((x - a.valor) * 100) / 100 : null, t = x != null ? avisoLectura(D, k, fecha, x) : null;
        return (
          <label key={k.id} className="campo"><span>{k.nombre}{a ? ` · antes ${fmt(a.valor)} (${fCorta(a.fecha)})` : ' · primera lectura'}</span>
            <span className="fila-boton"><input inputMode="decimal" autoComplete="off" value={v[k.id] ?? ''} placeholder={a ? fmt(a.valor) : 'lectura'} onChange={(e) => { setV((o) => ({ ...o, [k.id]: e.target.value })); setAvisado(null); }} />
              {k.pista && <FotoContador k={k} prev={a?.valor ?? null} alLeer={(x) => { setV((o) => ({ ...o, [k.id]: String(x).replace('.', ',') })); setAvisado(null); }} />}</span>
            {d != null && <small className={t ? 'error' : 'suave'}>{t ?? `= ${n1(d)} ${k.unidad}`}</small>}</label>);
      })}
      {enGrg && G.length > 0 && <div className="recuento-eje">
        <b>GRG: ¿se ha cambiado alguno o quieres apuntar cuánto hay?</b>
        <div className="botones-eleccion" role="group" aria-label="GRG">{G.map((g) => (
          <button key={g.grupo} type="button" className={'boton peq' + (grg[g.grupo] ? '' : ' sec')} aria-pressed={!!grg[g.grupo]}
            onClick={() => setGrg((o) => { const n = { ...o }; if (n[g.grupo]) delete n[g.grupo]; else n[g.grupo] = { m: D.grg.some((x) => x.grupo === g.grupo) ? 'c' : 'n', ab: '', ar: '' }; return n; })}>{g.nombre}</button>))}</div>
        {G.filter((g) => grg[g.grupo]).map((g) => { const x = grg[g.grupo], pon = (campo: 'ab' | 'ar', val: string) => setGrg((o) => ({ ...o, [g.grupo]: { ...o[g.grupo], [campo]: val } }));
          const nivelBotones = (campo: 'ab' | 'ar') => <div className="botones-eleccion">{([['Lleno', 1], ['¾', 0.75], ['½', 0.5], ['¼', 0.25], ...(campo === 'ar' ? [['Vacío', 0]] : [])] as [string, number][]).map(([t, f]) =>
            <button key={t} type="button" className="boton sec peq" onClick={() => pon(campo, String(Math.round(g.capacidad * f)))}>{t}</button>)}</div>;
          return (
            <div key={g.grupo} className="recuento-linea">
              <b>{g.nombre}</b>
              <div className="botones-eleccion" role="group" aria-label={`GRG de ${g.nombre}`}>
                {([['c', 'Se ha cambiado'], ['n', 'Solo apunto el nivel']] as ['c' | 'n', string][]).map(([m, t]) => <button key={m} type="button" className={'boton peq' + (x.m === m ? '' : ' sec')} aria-pressed={x.m === m}
                  onClick={() => setGrg((o) => ({ ...o, [g.grupo]: { ...o[g.grupo], m } }))}>{t}</button>)}</div>
              {x.m === 'n' && <label className="campo"><span>GRG de arriba (litros)</span><input inputMode="decimal" aria-label={`GRG de arriba de ${g.nombre}`} value={x.ar} onChange={(e) => pon('ar', e.target.value)} />{nivelBotones('ar')}</label>}
              <label className="campo"><span>GRG de abajo (litros)</span><input inputMode="decimal" aria-label={`GRG de abajo de ${g.nombre}`} value={x.ab} onChange={(e) => pon('ab', e.target.value)} />{nivelBotones('ab')}</label>
            </div>);
        })}
        <small className="nota">Mira la escala del lateral de cada GRG. Si se ha cambiado, solo hace falta el de abajo (el de arriba se cambia vacío).</small>
      </div>}
      {!enGrg && conf.centro_grg && G.length > 0 && <p className="nota">Los cambios y el nivel de los GRG se apuntan en las lecturas de {c.centros.find((x) => x.id === conf.centro_grg)?.nombre ?? 'su nave'}.</p>}
    </Ventana>
  );
}

function PorDia({ c, D }: { c: Catalogo; D: DatosAceites }) {
  const [vista, setVista] = useState<'dia' | 'mes'>('dia');
  const K = vivos(D), h = hoy(), d30 = sumarDias(h, -30);
  const nombre = (k: Contador) => `${k.nombre}${k.centro_id ? ` ${(c.centros.find((x) => x.id === k.centro_id)?.nombre ?? '').replace(/nave\s*/i, 'N')}` : ''}`;
  const filas = vista === 'dia'
    ? [...new Set(K.flatMap((k) => tramos(D, k).filter((t) => t.f > d30).map((t) => t.f)))].sort().reverse().map((f) => [fCorta(f), ...K.map((k) => { const t = tramos(D, k).find((x) => x.f === f); return t ? (t.dif < 0 ? '¿?' : n1(t.dif)) : ''; })])
    : [...new Set(K.flatMap((k) => tramos(D, k).map((t) => t.f.slice(0, 7))))].sort().reverse().map((m) => [`${m.slice(5)}/${m.slice(0, 4)}`, ...K.map((k) => { const x = litrosMes(D, k, m); return x ? n1(x) : ''; })]);
  return (<>
    <div className="botones-eleccion" role="group" aria-label="Ver">{([['dia', 'Por día (30 días)'], ['mes', 'Por mes']] as ['dia' | 'mes', string][]).map(([k, t]) =>
      <button key={k} type="button" className={'boton peq' + (vista === k ? '' : ' sec')} aria-pressed={vista === k} onClick={() => setVista(k)}>{t}</button>)}</div>
    {filas.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Consumo de los contadores"><thead><tr><th>{vista === 'dia' ? 'Día' : 'Mes'}</th>{K.map((k) => <th key={k.id} className="num">{nombre(k)} ({k.unidad})</th>)}</tr></thead>
      <tbody>{filas.map((f) => <tr key={f[0]}>{f.map((x, i) => <td key={i} className={i ? 'num' : undefined}>{x}</td>)}</tr>)}</tbody></table></div> : <p className="nota">Todavía no hay consumos.</p>}
    <p className="nota">Lo que marca cada contador desde la lectura anterior (si hay días sin leer, el consumo va junto en la siguiente).</p>
  </>);
}

function Cotejo({ c, D }: { c: Catalogo; D: DatosAceites }) {
  return (<>{gruposGrg(D).map((g: Grupo) => {
    const R = cotejo(D, c.movs, g);
    return (
      <div key={g.grupo} className="recuento-eje">
        <b>{g.nombre}{g.articulo_id ? ` · ${c.articulos.find((a) => a.id === g.articulo_id)?.nombre ?? ''}` : ' · sin artículo unido (Ajustes)'}</b>
        {R.iv.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label={`Cotejo de ${g.nombre}`}><thead><tr><th>GRG</th><th className="num">Traía</th><th className="num">Marcan los contadores</th><th className="num">Desfase</th></tr></thead>
          <tbody>{R.iv.slice(-8).reverse().map((x) => (
            <tr key={x.fl}><td>{fCorta(x.f)}{x.nivel ? ' · nivel' : ''}</td><td className="num">{n1(x.l)} l{x.ab != null ? ` (+${n1(x.ab)} abajo)` : ''}</td><td className="num">{x.cub ? `${n1(x.cont)} l` : 'sin lecturas'}</td>
              <td className="num">{x.hasta ? (x.cub && x.esp != null ? `${x.des! >= 0 ? '+' : ''}${n1(x.des!)} l (${x.pct! > 0 ? '+' : ''}${x.pct} %)${x.exacto ? '' : ' aprox.'}` : '—') : `quedan ≈ ${n1(x.queda ?? 0)} l`}</td></tr>))}</tbody></table></div>
          : <p className="nota">Todavía no hay cambios de GRG ni salidas de este aceite.</p>}
        {R.acu && <p className="nota">Desde el {fCorta(R.acu.desde)} ({R.acu.n} GRG): los contadores marcan {n1(R.acu.cont)} l y los GRG traían {n1(R.acu.esp)} l ({R.acu.pct > 0 ? '+' : ''}{R.acu.pct} %).</p>}
      </div>);
  })}
    <p className="nota">Cada GRG que se cambia es una salida del aceite en el almacén. Lo gastado entre dos cambios = lo que traía el nuevo + lo que tenía el de abajo − lo que tiene el de abajo en el cambio siguiente; tiene que ser lo que marcan los contadores de las dos naves.</p>
  </>);
}

function DepositoVista({ D, grupo, alApuntar }: { D: DatosAceites; grupo: string; alApuntar?: () => void }) {
  const R = cotejoDeposito(D, grupo, hoy());
  return (<>
    {R.iv.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label="Depósito"><thead><tr><th>Recarga o nivel</th><th className="num">Depósito</th><th className="num">Marcan los contadores</th><th className="num">Desfase</th></tr></thead>
      <tbody>{R.iv.slice(-8).reverse().map((x) => (
        <tr key={x.d.id}><td>{fCorta(x.f)} · {x.tipo === 'recarga' ? `recarga${x.d.albaran ? ` (alb. ${x.d.albaran})` : ''}` : 'nivel'}</td>
          <td className="num">{x.tipo === 'recarga' ? `metió ${x.d.kg ? `${fmt(x.d.kg)} kg ≈ ` : ''}${n1(x.l)} l${x.d.antes != null && x.d.despues != null ? ` · ${fmt(x.d.antes)} → ${fmt(x.d.despues)}${x.albDes != null && Math.abs(x.albDes) >= 5 ? ' ⚠' : ''}` : ''}` : `había ${n1(x.antes ?? 0)} l`}</td>
          <td className="num">{x.cub ? `${n1(x.cont)} l` : 'sin lecturas'}</td>
          <td className="num">{x.hasta ? (x.cub && x.esp != null ? `${x.des! >= 0 ? '+' : ''}${n1(x.des!)} l (${x.pct! > 0 ? '+' : ''}${x.pct} %)${x.exacto ? '' : ' aprox.'}` : '—') : x.queda != null ? `quedan ≈ ${n1(x.queda)} l${R.dias != null ? ` (unos ${R.dias} días)` : ''}` : 'en uso'}</td></tr>))}</tbody></table></div>
      : <p className="nota">Todavía no hay ninguna recarga ni ningún nivel del depósito apuntado.</p>}
    <p className="nota">Lo gastado entre dos apuntes = nivel del depósito después del primero − nivel antes del siguiente. En cada recarga, los kg del albarán y el nivel antes y después.</p>
    {alApuntar && <button type="button" className="boton sec peq" onClick={alApuntar}>Recarga o nivel del glicol</button>}
  </>);
}

function FormDeposito({ D, grupo, alCerrar, alGuardar }: { D: DatosAceites; grupo: string; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const dens0 = vivos(D).find((k) => k.grupo === grupo && k.densidad)?.densidad ?? 1;
  const [tipo, setTipo] = useState<'recarga' | 'nivel'>(D.depositos.some((d) => d.grupo === grupo) ? 'recarga' : 'nivel');
  const [fecha, setFecha] = useState(hoy());
  const [kg, setKg] = useState('');
  const [dens, setDens] = useState(String(dens0).replace('.', ','));
  const [antes, setAntes] = useState('');
  const [despues, setDespues] = useState('');
  const [nv, setNv] = useState('');
  const [alb, setAlb] = useState('');
  const k = lee(kg), d = lee(dens);
  const U = D.depositos.filter((x) => x.grupo === grupo).slice(-5).reverse();
  async function guardar() {
    let fila: Record<string, unknown>;
    if (tipo === 'recarga') {
      const a = lee(antes), z = lee(despues);
      if (!(k != null && k > 0)) return aviso('Pon los kg del albarán');
      if (!(d != null && d > 0.5 && d < 2)) return aviso('Densidad no válida');
      if (a != null && z != null && z < a) return aviso('El nivel después tiene que ser mayor que el de antes');
      fila = { tipo, kg: k, densidad: d, litros: Math.round((k / d) * 10) / 10, antes: a, despues: z, albaran: alb.trim() || null };
    } else { const x = lee(nv); if (x == null || !(x >= 0)) return aviso('Pon el nivel del depósito'); fila = { tipo, nivel: x }; }
    const { error } = await alm().from('depositos').insert({ empresa_id: empresa!.id, grupo, fecha, ...fila });
    if (error) return aviso(textoError(error.message));
    aviso('Apuntado'); alGuardar();
  }
  async function quitar(id: string) {
    if (!confirm('¿Quitar este apunte del depósito?')) return;
    const { error } = await alm().from('depositos').delete().eq('id', id);
    if (error) return aviso(textoError(error.message));
    aviso('Quitado'); alGuardar();
  }
  return (
    <Ventana titulo="Glicol: recarga o nivel del depósito" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <div className="botones-eleccion" role="group" aria-label="Qué apuntas">{([['recarga', 'Recarga de cisterna'], ['nivel', 'Solo apunto el nivel']] as ['recarga' | 'nivel', string][]).map(([t, x]) =>
        <button key={t} type="button" className={'boton peq' + (tipo === t ? '' : ' sec')} aria-pressed={tipo === t} onClick={() => setTipo(t)}>{x}</button>)}</div>
      <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      {tipo === 'recarga' ? <>
        <div className="fila-campos">
          <label className="campo"><span>Kg del albarán</span><input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} />{k && d ? <small className="suave">≈ {n1(k / d)} l</small> : null}</label>
          <label className="campo"><span>Nº de albarán</span><input value={alb} maxLength={80} onChange={(e) => setAlb(e.target.value)} /></label>
          <label className="campo"><span>Densidad (kg por litro)</span><input inputMode="decimal" value={dens} onChange={(e) => setDens(e.target.value)} /></label>
        </div>
        <div className="fila-campos">
          <label className="campo"><span>Nivel antes (l)</span><input inputMode="decimal" value={antes} onChange={(e) => setAntes(e.target.value)} /></label>
          <label className="campo"><span>Nivel después (l)</span><input inputMode="decimal" value={despues} onChange={(e) => setDespues(e.target.value)} /></label>
        </div>
        <p className="nota">El nivel antes de que empiece a descargar la cisterna y cuando termina, como lo marca el indicador del depósito.</p>
      </> : <><label className="campo"><span>Nivel del depósito (l)</span><input inputMode="decimal" value={nv} onChange={(e) => setNv(e.target.value)} /></label>
        <p className="nota">Apúntalo el mismo día que lees los contadores. El primer día sirve de punto de partida.</p></>}
      {U.length > 0 && <><h3 className="titulo-ir">Últimos apuntes</h3><div className="lista">{U.map((x) => (
        <div key={x.id} className="fila"><span className="fila-txt"><b>{fCorta(x.fecha)} · {x.tipo === 'recarga' ? `recarga ${x.kg ? `${fmt(x.kg)} kg ≈ ` : ''}${n1(x.litros ?? 0)} l` : `nivel ${n1(x.nivel ?? 0)} l`}</b>
          <small>{x.tipo === 'recarga' ? [x.antes != null && x.despues != null ? `nivel ${fmt(x.antes)} → ${fmt(x.despues)}` : null, x.albaran ? `alb. ${x.albaran}` : null].filter(Boolean).join(' · ') : ''}</small></span>
          <button type="button" className="boton sec peq" onClick={() => quitar(x.id)}>Quitar</button></div>))}</div></>}
    </Ventana>
  );
}

function Reinicio({ c, D, alCerrar, alGuardar }: { c: Catalogo; D: DatosAceites; alCerrar: () => void; alGuardar: () => void }) {
  const K = vivos(D);
  const [id, setId] = useState(K[0]?.id ?? '');
  const [fecha, setFecha] = useState(hoy());
  async function guardar() {
    const { error } = await alm().from('contadores').update({ contar_desde: fecha }).eq('id', id);
    if (error) return aviso(textoError(error.message));
    aviso('Se cuenta de nuevo desde la siguiente lectura'); alGuardar();
  }
  return (
    <Ventana titulo="Empezar a contar de nuevo" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Empezar de nuevo</button>}>
      <p className="nota">Para un contador con lecturas mal o que se ha cambiado: las lecturas hasta el día que elijas (incluido) dejan de contar, y la siguiente es el nuevo punto de partida. No se borra nada.</p>
      <label className="campo"><span>Contador</span><select value={id} onChange={(e) => setId(e.target.value)}>{K.map((k) => (
        <option key={k.id} value={k.id}>{k.nombre}{k.centro_id ? ` · ${c.centros.find((x) => x.id === k.centro_id)?.nombre ?? ''}` : ''}{k.contar_desde ? ` (ahora desde el ${fCorta(k.contar_desde)})` : ''}</option>))}</select></label>
      <label className="campo"><span>Hasta el día (incluido)</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
    </Ventana>
  );
}

/** Un contador que se lee todos los días (el agua): cifras y cada lectura, con las que no cuadran. */
function AguaVista({ D, k, alCorregir }: { D: DatosAceites; k: Contador; alCorregir?: (f: string) => void }) {
  const h = hoy(), T = tramos(D, k), ok = T.filter((t) => t.dif >= 0), L = lecturasDe(D, k), u = L[L.length - 1], t = T[T.length - 1];
  const mes = h.slice(0, 7), ant = sumarDias(`${mes}-01`, -1).slice(0, 7), enMes = (m: string) => ok.filter((x) => x.f.startsWith(m)).reduce((s, x) => s + x.dif, 0);
  const u30 = ok.filter((x) => x.f >= sumarDias(h, -30)), dd = u30.reduce((s, x) => s + x.dias, 0);
  const dos = (x: number) => fmt(Math.round(x * 100) / 100);
  return (<>
    <dl className="cifras-ficha">
      <div><dt>Última lectura</dt><dd>{u ? `${fmt(u.valor)} ${k.unidad}` : '—'}</dd></div>
      <div><dt>Último consumo</dt><dd>{t ? (t.dif < 0 ? '¿?' : `${dos(t.dif)} ${k.unidad}${t.dias > 1 ? ` (${t.dias} d)` : ''}`) : '—'}</dd></div>
      <div><dt>Este mes</dt><dd>{dos(enMes(mes))} {k.unidad}</dd></div>
      <div><dt>El mes pasado</dt><dd>{dos(enMes(ant))} {k.unidad}</dd></div>
      <div><dt>Al día (30 días)</dt><dd>{dd ? `${dos(u30.reduce((s, x) => s + x.dif, 0) / dd)} ${k.unidad}` : '—'}</dd></div>
    </dl>
    {T.length ? <div className="tabla-scroll"><table className="tabla-inventario" aria-label={`Lecturas de ${k.nombre}`}><thead><tr><th>Fecha</th><th className="num">Marca</th><th className="num">Gastado</th><th className="num">Días</th><th className="num">Al día</th><th>Cómo está</th></tr></thead>
      <tbody>{[...T].reverse().slice(0, 60).map((x) => (
        <tr key={x.f} className={alCorregir ? 'fila-link' : undefined} onClick={alCorregir ? () => alCorregir(x.f) : undefined}>
          <td>{fCorta(x.f)}</td><td className="num">{fmt(x.l.valor)}</td><td className="num">{dos(x.dif)}</td><td className="num">{x.dias}</td><td className="num">{x.dif < 0 ? '—' : dos(x.lpd)}</td>
          <td>{x.raro === 'baja' ? <span className="chapa mal">marca menos</span> : x.raro ? <span className="chapa mal">mucho más</span> : 'bien'}</td></tr>))}</tbody></table></div>
      : <p className="nota">Todavía no hay dos lecturas seguidas para calcular el consumo.</p>}
    <p className="nota">El contador marca el total que ha pasado, como el cuentakilómetros de un coche (1 m³ son 1000 litros). «Marca menos» casi siempre es un número mal apuntado: tócalo y corrígelo. «Mucho más» puede ser una fuga o un llenado.</p>
  </>);
}

/** Las lecturas que no cuadran (marca menos que la anterior o se dispara frente a lo normal) de 30 días, 3 meses o un año, con qué ha
 *  pasado; se toca una para corregirla (como la vieja). */
function Raras({ D, h, alCorregir }: { D: DatosAceites; h: string; alCorregir?: (t: Tramo) => void }) {
  const [dias, setDias] = useState(30);
  const L = raros(D, sumarDias(h, -dias)).sort((a, b) => b.f.localeCompare(a.f));
  const n1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('es-ES');
  return <>
    <div className="chips" role="group" aria-label="Periodo">{[[30, '30 días'], [90, '3 meses'], [365, '1 año']].map(([d, t]) =>
      <button key={d} type="button" className="chip" aria-pressed={dias === d} onClick={() => setDias(d as number)}>{t}</button>)}</div>
    {!L.length ? <p className="nota">Ninguna lectura rara en ese tiempo.</p> : <div className="lista">{L.map((t) => {
      const que = t.raro === 'baja' ? `marca ${n1(-t.dif)} ${t.k.unidad} menos que la anterior (¿lectura mal o cambio de contador?)`
        : `${n1(t.lpd)} ${t.k.unidad}/día, lo normal es ${n1(t.normal ?? 0)} (¿fuga, lectura mal o se gastó de verdad?)`;
      const cuerpo = <><span className="fila-txt"><b>{t.k.nombre} · {fCorta(t.f)}</b><small>{que}</small></span>
        <span className={'chapa ' + (t.raro === 'baja' ? 'mal' : 'pendiente')}>{t.raro === 'baja' ? 'Baja' : 'Alta'}</span></>;
      return alCorregir ? <button key={t.k.id + t.f} type="button" className="fila" onClick={() => alCorregir(t)}>{cuerpo}</button>
        : <div key={t.k.id + t.f} className="fila">{cuerpo}</div>; })}</div>}
    {alCorregir && L.length > 0 && <p className="nota">Toca una para ver y corregir las lecturas de ese día.</p>}
  </>;
}
