// Almacén → Apuntar → «📷 Leer albarán» (decidido por Cristian el 29/11; como la app vieja, solo lo gratuito):
// la foto la lee la IA gratuita de Cloudflare (función «almacen-albaran»); si falla o se gasta el cupo del día, el propio móvil (Tesseract).
// Luego se revisa todo: proveedor, nº, fecha, almacén y cada línea con su artículo y cantidad. Lo que se corrige se aprende.
// Albaranes de recuperación de pistones («RECUP. PISTONES DE Ø80 A Ø70»): entran como recuperados con su Ø nuevo y, si cuadra con lo
// que hay en el taller, se apunta también la llegada en Pistones usados.
import { useMemo, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { supabase } from '../nucleo/supabase';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, fCorta, hoy, nombreDe, textoError, type Catalogo } from './datos';
import { cantidadRara, cargarAprendidos, diametroDe, interpretarTexto, nq, paraLaIA, type Leido } from './albaran';
import { leerFoto } from './ocr';
import { usePistones } from './Pistones';
import { articuloDe, esPiston, estadoUsados } from './pistones';

/** La foto en JPEG (1800 px como mucho) en base64, para la IA. */
function aJpeg(f: File): Promise<string> {
  return new Promise((ok, mal) => {
    const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const k = Math.min(1, 1800 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', 0.82)); };
    im.onerror = () => { URL.revokeObjectURL(u); mal(new Error('No se ha podido abrir la foto')); };
    im.src = u;
  });
}
type Respuesta = { datos?: Leido; error?: string };

/** Botón de la foto: lee y abre la revisión. */
export function BotonLeerAlbaran({ c, recargar }: { c: Catalogo; recargar: () => void }) {
  const { empresa } = useSesion();
  const [estado, setEstado] = useState<string | null>(null);
  const [leido, setLeido] = useState<{ D: Leido; aprendidos: Map<string, string> } | null>(null);
  async function foto(f: File | undefined) {
    if (!f) return;
    setEstado('La IA gratuita está leyendo la foto…');
    let aprendidos = new Map<string, string>();
    try { aprendidos = await cargarAprendidos(empresa!.id); } catch { /* sin lo aprendido también se lee */ }
    const w = window as unknown as { __ALB_MOCK?: Respuesta; __OCR_MOCK?: string };
    try {
      let r: Respuesta;
      const { ids, cuerpo } = paraLaIA(c);
      if (w.__ALB_MOCK) r = w.__ALB_MOCK;
      else if (w.__OCR_MOCK != null) r = { error: 'sin IA en las pruebas' };
      else { const { data, error } = await supabase.functions.invoke('almacen-albaran', { body: { empresa: empresa!.id, image: await aJpeg(f), ...cuerpo } }); r = error ? { error: error.message } : (data as Respuesta); }
      if (r.error || !r.datos) throw new Error(r.error || 'sin respuesta');
      const D = r.datos;
      if (!(D.lineas ?? []).length && !D.albaran) throw new Error('no ha sacado nada de la foto');
      D.lineas = (D.lineas ?? []).map((l) => ({ ...l, art: l.art ? ids.get(l.art) ?? null : null }));
      setLeido({ D, aprendidos });
    } catch (e) {
      if (!w.__OCR_MOCK) aviso(`La IA gratuita no ha podido leerlo (${(e as Error).message}): lo leo con el lector del móvil`);
      try {
        const texto = await leerFoto(f, setEstado);
        const D = interpretarTexto(c, texto, aprendidos);
        if (!D.lineas.length && !D.albaran) aviso('No he podido leer el albarán: prueba con otra foto más recta y con más luz');
        else setLeido({ D, aprendidos });
      } catch (e2) { aviso(`No se ha podido leer el albarán: ${(e2 as Error).message}`); }
    }
    setEstado(null);
  }
  return (
    <>
      <label className={`boton sec peq${estado ? ' desactivado' : ''}`}>{estado ? 'Leyendo…' : '📷 Leer albarán'}
        <input type="file" accept="image/*" capture="environment" hidden disabled={!!estado} aria-label="Foto del albarán" onChange={(e) => { foto(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {estado && <p className="nota" role="status">{estado}</p>}
      {leido && <RevisarAlbaran c={c} D={leido.D} aprendidos={leido.aprendidos} alCerrar={() => setLeido(null)} alGuardar={() => { setLeido(null); recargar(); }} />}
    </>
  );
}

interface Fila { i: number; texto: string; cant: string; ud: string; art: string; ok: boolean; rec: boolean; desde: string | null }

export function RevisarAlbaran({ c, D, aprendidos, alCerrar, alGuardar }: { c: Catalogo; D: Leido; aprendidos: Map<string, string>; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa, estado } = useSesion();
  const yo = estado.fase === 'dentro' ? estado.sesion.usuario?.id ?? null : null;
  const { P } = usePistones(c);
  const conf = P?.conf;
  const recup = D.tipo === 'recuperacion' || (D.lineas ?? []).some((l) => /recup/i.test(l.texto ?? ''));
  const existe = (id: string | null | undefined) => !!id && c.articulos.some((a) => a.id === id && !a.baja);
  const [L, setL] = useState<Fila[] | null>(null);
  // las filas se arman cuando están los pistones (para unir «a Ø70» con su artículo)
  const filas = useMemo<Fila[] | null>(() => {
    if (L) return L;
    if (!P) return null;
    return (D.lineas ?? []).map((l, i) => {
      const r: Fila = { i, texto: l.texto ?? '', cant: l.cantidad != null ? String(l.cantidad).replace('.', ',') : '', ud: l.unidad ?? '', art: '', ok: l.ok !== false, rec: recup, desde: null };
      if (recup && l.hasta) { const h = diametroDe(P.conf.diametros, l.hasta, l.especial), a = h ? articuloDe(c, P.conf, h) : null; if (a) r.art = a.id; r.desde = diametroDe(P.conf.diametros, l.desde, l.especial); }
      if (!r.art) { const ap = aprendidos.get(nq(l.texto)); r.art = existe(ap) ? ap! : existe(l.art) ? l.art! : ''; }
      return r;
    });
  }, [L, P, D, c, aprendidos, recup]); // eslint-disable-line react-hooks/exhaustive-deps
  const provIni = useMemo(() => {
    const n = nq(D.proveedor), P0 = c.proveedores.filter((p) => !p.baja);
    return (P0.find((p) => nq(p.nombre) === n) ?? P0.find((p) => n && (nq(p.nombre).includes(n.split(' ')[0]) || n.includes(nq(p.nombre).split(' ')[0]))))?.id ?? '';
  }, [D, c]);
  const [prov, setProv] = useState(provIni);
  const [albaran, setAlbaran] = useState(D.albaran ?? '');
  const [fecha, setFecha] = useState(/^\d{4}-\d{2}-\d{2}$/.test(D.fecha ?? '') ? D.fecha! : hoy());
  const [almacen, setAlmacen] = useState('');
  const [raroOk, setRaroOk] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!filas) return <Ventana titulo="Albarán leído" alCerrar={alCerrar}><p className="cargando" aria-busy="true">Cargando…</p></Ventana>;
  const cambia = (i: number, x: Partial<Fila>) => setL(filas.map((r) => (r.i === i ? { ...r, ...x } : r)));
  const almIni = almacen || (filas.map((r) => c.fichas.get(r.art)?.almacen_principal_id).find(Boolean) ?? c.almacenes.find((a) => !a.baja)?.id ?? '');
  const ya = albaran.trim() ? c.movs.filter((m) => m.tipo === 'entrada' && m.albaran && nq(m.albaran) === nq(albaran)) : [];
  const num = (x: string) => { const t = String(x).trim(); return Number(t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t); };
  const S = filas.filter((r) => r.ok);
  const raros = S.map((r) => ({ r, m: r.art ? cantidadRara(c, r.art, num(r.cant)) : null })).filter((x) => x.m);
  const claveRaros = raros.map((x) => `${x.r.i}:${x.r.cant}`).join('|');
  const pistonDe = (art: string) => !!conf && esPiston(c, conf, art);
  const arts = c.articulos.filter((a) => !a.baja).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));

  async function guardar() {
    if (!S.length) return aviso('No hay ninguna línea marcada');
    if (!almIni) return aviso('Elige el almacén');
    for (const r of S) {
      if (!existe(r.art)) return aviso(`Elige el artículo de «${r.texto || `línea ${r.i + 1}`}»`);
      if (!(num(r.cant) > 0)) return aviso(`Cantidad no válida en «${r.texto || `línea ${r.i + 1}`}»`);
    }
    if (raros.length && raroOk !== claveRaros) return;   // primero se confirma que están bien
    setOcupado(true);
    const alb = albaran.trim() || null, taller = nombreDe(c.proveedores, prov) || 'el taller';
    const recs = S.filter((r) => r.rec && pistonDe(r.art)), resto = S.filter((r) => !recs.includes(r));
    const notaRec = (r: Fila) => (r.desde ? `Recuperado por ${taller} (era ${r.desde})` : 'Recuperados');
    const fila = (r: Fila, rec = false) => ({ empresa_id: empresa!.id, fecha, tipo: 'entrada', articulo_id: r.art, almacen_id: almIni, cantidad: num(r.cant), proveedor_id: prov || null,
      albaran: alb, nota: rec ? notaRec(r) : null, extra: rec ? { recuperado: true } : {}, creado_por: yo });
    // si es una recuperación y cuadra con lo que hay en el taller, también la llegada en Pistones usados
    const E = P && recs.length ? estadoUsados(c, P) : null;
    const okD: Record<string, number> = {}, como: Record<string, string> = {};
    recs.forEach((r) => { if (r.desde) { okD[r.desde] = (okD[r.desde] ?? 0) + num(r.cant); como[r.desde] = String(c.fichas.get(r.art)?.atributos?.diametro ?? ''); } });
    const cuadra = !!E && recs.every((r) => r.desde) && Object.keys(okD).length > 0 && Object.keys(okD).every((d) => (E.S[d]?.M ?? 0) >= okD[d]);
    let extra = '';
    if (cuadra) {
      const { error } = await alm().rpc('apuntar_usados', { p_empresa: empresa!.id, p_fecha: fecha, p_tipo: 'recep', p_datos: { ok: okD, como, mal: {}, albaran: alb ?? undefined, almacen: almIni },
        p_entradas: recs.map((r) => ({ articulo: r.art, almacen: almIni, cantidad: num(r.cant), albaran: alb, nota: notaRec(r) })) });
      if (error) { setOcupado(false); return aviso(textoError(error.message)); }
      extra = ' y la llegada en Pistones usados';
    } else if (recs.length) {
      resto.push(...recs);
      if (E) extra = ` (no cuadra con lo que hay en ${taller}: revisa Pistones usados)`;
    }
    if (resto.length) {
      const { error } = await alm().from('movimientos').insert(resto.map((r) => fila(r, recs.includes(r))));
      if (error) { setOcupado(false); return aviso(textoError(error.message)); }
    }
    // aprender: texto de la línea → artículo elegido
    const nuevos = new Map<string, string>();
    S.forEach((r) => { const k = nq(r.texto).slice(0, 200); if (k && !r.desde && aprendidos.get(k) !== r.art) nuevos.set(k, r.art); });
    if (nuevos.size) await alm().from('albaran_textos').upsert([...nuevos].map(([texto, articulo_id]) => ({ empresa_id: empresa!.id, texto, articulo_id, creado_por: yo })), { onConflict: 'empresa_id,texto' });
    setOcupado(false);
    aviso(`Guardadas ${S.length} ${S.length === 1 ? 'entrada' : 'entradas'}${extra}`);
    alGuardar();
  }

  return (
    <Ventana titulo="Albarán leído" alCerrar={alCerrar} pie={<>
      <button type="button" className="boton sec" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="boton" disabled={ocupado} onClick={guardar}>Guardar entradas</button></>}>
      {ya.length > 0 && <p className="cuadre cuadre-mal">Ojo: el albarán {albaran} ya está apuntado ({ya.length} {ya.length === 1 ? 'línea' : 'líneas'} del {fCorta(ya[0].fecha)}). Revisa que no lo metas dos veces.</p>}
      {D.ocr && <p className="cuadre cuadre-ojo">Leído sin IA: revisa sobre todo las cantidades. Las líneas que no ha reconocido salen desmarcadas; márcalas y elige el artículo si son de este albarán.</p>}
      {D.confianza === 'baja' && <p className="cuadre cuadre-ojo">La foto no se lee bien: revisa cada línea.</p>}
      {D.notas && <p className="nota">{D.notas}</p>}
      <p className="nota" style={{ marginTop: 0 }}>{recup ? 'Albarán de recuperación de pistones: entran como recuperados, cada uno con el Ø al que lo han rebajado.' : 'Revisa que cada línea esté unida a su artículo. Lo que corrijas se recuerda para la próxima vez.'}</p>
      <div className="fila-campos">
        <label className="campo"><span>Proveedor</span><select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">—</option>
          {c.proveedores.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Nº de albarán</span><input value={albaran} maxLength={80} autoComplete="off" onChange={(e) => setAlbaran(e.target.value)} /></label>
      </div>
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Entran en el almacén</span><select value={almIni} onChange={(e) => setAlmacen(e.target.value)}>
          {c.almacenes.filter((a) => !a.baja).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
      </div>
      {filas.map((r) => {
        const a = c.articulos.find((x) => x.id === r.art), nombre = r.texto || `línea ${r.i + 1}`;
        return (
          <div key={r.i} className="tarjeta-seccion" style={{ opacity: r.ok ? 1 : 0.55 }} aria-label={`Línea ${nombre}`}>
            <label className="casilla"><input type="checkbox" checked={r.ok} onChange={(e) => cambia(r.i, { ok: e.target.checked })} /> <b>{nombre}</b></label>
            {r.ok && <div className="fila-campos">
              <label className="campo"><span>Artículo</span><select aria-label={`Artículo de ${nombre}`} value={r.art} onChange={(e) => cambia(r.i, { art: e.target.value })}>
                <option value="">Elige artículo…</option>{arts.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
              <label className="campo"><span>Cantidad{a ? ` (${a.unidad})` : r.ud ? ` (${r.ud})` : ''}</span>
                <input aria-label={`Cantidad de ${nombre}`} inputMode="decimal" value={r.cant} onChange={(e) => cambia(r.i, { cant: e.target.value })} /></label>
            </div>}
            {r.ok && a && pistonDe(a.id) && <div className="botones-eleccion" role="group" aria-label={`Nuevos o recuperados: ${nombre}`}>
              {([[false, 'Nuevos'], [true, 'Recuperados']] as const).map(([k, t]) => <button key={t} type="button" aria-pressed={r.rec === k} onClick={() => cambia(r.i, { rec: k })}>{t}</button>)}</div>}
            {r.ok && r.desde && a && <small className="suave">Era {r.desde} → vuelve como {String(c.fichas.get(a.id)?.atributos?.diametro ?? a.nombre)}</small>}
          </div>);
      })}
      {!filas.length && <p className="vacio">No se han encontrado líneas en el albarán.</p>}
      {raros.length > 0 && raroOk !== claveRaros && <div className="cuadre cuadre-ojo" role="alert"><b>Revisa estas cantidades antes de guardar (puede que se hayan leído mal):</b>
        <ul>{raros.map((x) => <li key={x.r.i}>{x.r.cant} {c.articulos.find((a) => a.id === x.r.art)?.unidad} de {nombreDe(c.articulos, x.r.art)}: {x.m}.</li>)}</ul>
        <button type="button" className="boton sec peq" onClick={() => setRaroOk(claveRaros)}>Están bien</button></div>}
    </Ventana>
  );
}
