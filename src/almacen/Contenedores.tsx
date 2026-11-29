// Almacén → Contenedores (trozo 2d, decidido por Cristian el 29/11: apartado propio; como la app vieja).
// El panel de la pared (largo × Ø: cuántos hay en la estantería), qué lleva cada máquina, el cambio de contenedor (el quitado va a la
// estantería, al taller o de baja), inventario rápido por números grabados, todos con buscador y la ficha con su historial.
import { useCallback, useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { aviso, Ventana } from '../componentes/basicos';
import { alm, codMaq, fCorta, hoy, nombreDe, plano, textoError, type Catalogo } from './datos';
import {
  ampliables, cargarContenedores, colorPegatina, confContenedores, cuentaTipo, diamDe, donde, enTaller, ESTADOS, historial, largoDe, letraDe, numeroDiam, paraMaquina, paraTaller,
  puestoEn, puestosRetirar, retirar, siguienteNumero, sinRepuesto, textoTipo, vivos,
  type ConfContenedores, type Contenedor, type DatosCont, type Estado,
} from './contenedores';
import { usePistones } from './Pistones';
import { ultimoDiametro } from './pistones';

/** La pegatina con su color. */
export const Pegatina = ({ p }: { p: string | null }) => (p ? <span className="pegatina"><span className="pegatina-punto" style={{ background: colorPegatina(p) }} aria-hidden="true" />{p}</span> : null);
const CHAPA: Record<Estado | 'maquina', string> = { estanteria: 'chapa firmado', maquina: 'chapa sin', taller: 'chapa pendiente', baja: 'chapa mal' };

export function Contenedores({ c }: { c: Catalogo; recargar: () => void }) {
  const { empresa, puede } = useSesion();
  const conf = confContenedores(c);
  const { P } = usePistones(c);
  const [D, setD] = useState<DatosCont | null>(null);
  const cargar = useCallback(async () => { try { setD(await cargarContenedores(empresa!.id)); } catch (e) { aviso(textoError((e as Error).message)); } }, [empresa]);
  useEffect(() => { cargar(); }, [cargar]);
  const [ventana, setVentana] = useState<{ que: 'tipo' | 'inventario' | 'ficha' | 'cambio' | 'elegir' | 'enviar' | 'vuelta'; t?: string; k?: Contenedor; maq?: string; poner?: string } | null>(null);
  const [filtroPeg, setFiltroPeg] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const apunta = puede('almacen.movimiento.apuntar');
  if (!D) return <p className="cargando" aria-busy="true">Cargando…</p>;
  if (!conf.tipos.length) return <div className="vacio"><p><b>Todavía no está el panel de contenedores.</b></p><p>Llega con la copia de la app vieja, o se pone en Ajustes.</p></div>;
  const diamPiston = (maq: string) => (P ? numeroDiam(ultimoDiametro(P.cambios, maq)) : null);
  const V = vivos(D), sin = sinRepuesto(conf, D);
  const listo = () => { setVentana(null); cargar(); };
  const plegable = (k: string, titulo: string, hijo: () => React.ReactNode) => (
    <details className="plegable" open={abierto === k} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; if (o !== (abierto === k)) setAbierto(o ? k : null); }}>
      <summary>{titulo}</summary>{abierto === k && <div className="dentro-plegable">{hijo()}</div>}</details>);
  const maquinas = conf.largos.flatMap((l) => l.maquinas.map((id) => ({ id, l }))).filter((x) => c.maquinas.some((m) => m.id === x.id && !m.baja))
    .sort((a, b) => codMaq(c, a.id).localeCompare(codMaq(c, b.id), 'es', { numeric: true }));
  const sinApuntar = maquinas.filter((x) => !puestoEn(D, x.id)).length;
  const encontrados = D.lista.filter((k) => (!filtroPeg || (filtroPeg === '-' ? !k.pegatina : k.pegatina === filtroPeg))
    && (!q.trim() || plano([k.codigo, textoTipo(conf, k.tipo), k.maquina_id ? `puesto ${codMaq(c, k.maquina_id)}` : ESTADOS[k.estado], k.notas, k.grabado, k.pegatina].join(' ')).includes(plano(q))));
  const PT = paraTaller(conf, D), PR = puestosRetirar(conf, D), ET = enTaller(D);
  const fila = (k: Contenedor) => (
    <button key={k.id} type="button" className="fila" onClick={() => setVentana({ que: 'ficha', k })}>
      <span className="fila-txt"><b>{k.codigo} <Pegatina p={k.pegatina} /></b><small>{[textoTipo(conf, k.tipo).split(' · ').slice(1).join(' · '), k.grabado, k.notas].filter(Boolean).join(' · ')}</small></span>
      <span className={CHAPA[donde(k)]}>{k.maquina_id ? codMaq(c, k.maquina_id) : ESTADOS[k.estado]}</span></button>);
  return (
    <>
      <dl className="cifras-ficha">
        <div><dt>Contenedores</dt><dd>{V.length}</dd></div>
        <div><dt>En la estantería</dt><dd>{V.filter((k) => donde(k) === 'estanteria').length}</dd></div>
        <div><dt>Puestos en máquina</dt><dd>{V.filter((k) => donde(k) === 'maquina').length}</dd></div>
        <div><dt>En el taller</dt><dd>{V.filter((k) => donde(k) === 'taller').length}</dd></div>
      </dl>
      {sin.length > 0 && <p className="cuadre cuadre-ojo">Sin ninguno de repuesto en la estantería: {sin.join(', ')}.</p>}
      {PR.length > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-bad" onClick={() => setAbierto('maquinas')}>
        <span>Con pegatina {conf.pegatina_retirar} puesto{PR.length > 1 ? 's' : ''} en máquina: {PR.map((k) => `${k.codigo} (${codMaq(c, k.maquina_id!)})`).join(', ')}. Cámbialo{PR.length > 1 ? 's' : ''} en cuanto puedas.</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {PT.length > 0 && <button type="button" className="linea-aviso-ir aviso-suelto aviso-warn" onClick={() => setAbierto('taller')}>
        <span>{PT.length} para mandar al taller a ampliar</span><span className="fila-flecha" aria-hidden="true">›</span></button>}
      {apunta && <div className="acciones-cal">
        <button type="button" className="boton" onClick={() => setVentana({ que: 'elegir' })}>Cambio en una máquina</button>
        <button type="button" className="boton sec" onClick={() => setVentana({ que: 'inventario' })}>Inventario rápido</button>
      </div>}
      <Panel conf={conf} D={D} alTipo={(t) => setVentana({ que: 'tipo', t })} />
      <p className="nota">El número grande es cuántos hay en la estantería para poner{conf.pegatina_retirar ? ` (sin contar los de pegatina ${conf.pegatina_retirar})` : ''}; en rojo, no queda ninguno de repuesto. La letra es el largo; arriba, el Ø interior.</p>

      {(PT.length > 0 || ET.length > 0) && plegable('taller', `Taller: ${PT.length} para mandar · ${ET.length} allí`, () => (<>
        {PT.length > 0 && <><h3 className="titulo-ir">Para mandar al taller (pegatina {conf.pegatina_retirar})</h3>
          <div className="lista">{PT.map(fila)}</div>
          {apunta && <button type="button" className="boton peq" onClick={() => setVentana({ que: 'enviar' })}>Mandar al taller</button>}</>}
        {ET.length > 0 && <><h3 className="titulo-ir">En el taller</h3>
          <div className="lista">{ET.map((k) => { const ev = [...D.eventos].reverse().find((e) => e.contenedor_id === k.id && e.tipo === 'taller'); return (
            <div key={k.id} className="fila"><span className="fila-txt"><b>{k.codigo}</b><small>{ev ? `desde el ${fCorta(ev.fecha)}${ev.datos.albaran ? ` · alb. ${String(ev.datos.albaran)}` : ''}` : 'en el taller'}</small></span>
              {apunta && <button type="button" className="boton sec peq" onClick={() => setVentana({ que: 'vuelta', k })}>Ha vuelto</button>}</div>); })}</div></>}
      </>))}

      {plegable('maquinas', `Qué lleva cada máquina${sinApuntar ? ` (${sinApuntar} sin apuntar)` : ''}`, () => (
        <div className="lista">{maquinas.map(({ id, l }) => {
          const k = puestoEn(D, id), dp = diamPiston(id), mal = !!k && !!dp && diamDe(conf, k.tipo) !== dp;
          return (
            <button key={id} type="button" className="fila" disabled={!apunta} onClick={() => setVentana({ que: 'cambio', maq: id })}>
              <span className="fila-txt"><b>{codMaq(c, id)} · {k ? k.codigo : 'sin apuntar'} {k && <Pegatina p={k.pegatina} />}</b>
                <small>{[`largo ${l.letra} (${l.mm} mm)`, dp ? `pistón Ø${dp}` : null, mal ? `el contenedor es Ø${diamDe(conf, k!.tipo)} y el pistón Ø${dp}` : null, k?.maquina_desde ? `desde el ${fCorta(k.maquina_desde)}` : null].filter(Boolean).join(' · ')}</small></span>
              <span className={k && retirar(conf, k) ? 'chapa mal' : mal ? 'chapa pendiente' : k ? 'chapa firmado' : 'chapa sin'}>{k && retirar(conf, k) ? 'Cambiar' : mal ? 'Ojo Ø' : k ? 'Apuntado' : '—'}</span></button>);
        })}</div>))}
      {plegable('todos', `Todos los contenedores (${D.lista.length})`, () => (<>
        <div className="buscar-mas"><input aria-label="Buscar contenedor" value={q} placeholder="Busca: D5-04, Ø90, taller, F28…" onChange={(e) => setQ(e.target.value)} /></div>
        <div className="botones-eleccion" role="group" aria-label="Filtrar por pegatina">
          {[['', 'Todas'], ...conf.pegatinas.map((p) => [p, p.charAt(0).toUpperCase() + p.slice(1)]), ['-', 'Sin pegatina']].map(([v, t]) => (
            <button key={v} type="button" className={'boton peq' + (filtroPeg === v ? '' : ' sec')} aria-pressed={filtroPeg === v} onClick={() => setFiltroPeg(v)}>
              {t} ({D.lista.filter((k) => k.estado !== 'baja' && (!v || (v === '-' ? !k.pegatina : k.pegatina === v))).length})</button>))}</div>
        <div className="lista">{encontrados.map(fila)}{!encontrados.length && <p className="nota">Ninguno coincide.</p>}</div></>))}
      {plegable('largos', 'Qué largo lleva cada máquina', () => (
        <div className="lista">{conf.largos.map((l) => (
          <div key={l.letra} className="fila"><span className="largo-letra" style={{ background: l.color }}>{l.letra}</span>
            <span className="fila-txt"><b>{l.mm} mm</b><small>{l.maquinas.map((id) => codMaq(c, id)).filter(Boolean).join(' ') || 'sin máquinas'}</small></span></div>))}</div>))}

      {ventana?.que === 'tipo' && ventana.t && <VentanaTipo c={c} conf={conf} D={D} t={ventana.t} apunta={apunta} alCerrar={() => setVentana(null)}
        alAbrir={(k) => setVentana({ que: 'ficha', k })} alAlta={() => setVentana({ que: 'inventario', t: ventana.t })} />}
      {ventana?.que === 'enviar' && <EnviarTaller c={c} D={D} L={PT} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'vuelta' && ventana.k && <VueltaTaller conf={conf} D={D} k={ventana.k} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'inventario' && <Inventario conf={conf} D={D} t0={ventana.t} alCerrar={() => setVentana(null)} alGuardar={listo} />}
      {ventana?.que === 'ficha' && ventana.k && <FichaContenedor c={c} conf={conf} D={D} k={D.lista.find((x) => x.id === ventana.k!.id) ?? ventana.k} apunta={apunta}
        alCerrar={() => setVentana(null)} alGuardar={listo} alPoner={(maq) => setVentana({ que: 'cambio', maq, poner: ventana.k!.id })} />}
      {ventana?.que === 'elegir' && <Ventana titulo="¿En qué máquina?" alCerrar={() => setVentana(null)}>
        <div className="botones-eleccion">{maquinas.map(({ id }) => <button key={id} type="button" className="boton sec peq" onClick={() => setVentana({ que: 'cambio', maq: id })}>{codMaq(c, id)}{puestoEn(D, id) ? ` (${puestoEn(D, id)!.codigo})` : ''}</button>)}</div>
      </Ventana>}
      {ventana?.que === 'cambio' && ventana.maq && <CambioContenedor c={c} conf={conf} D={D} maq={ventana.maq} poner={ventana.poner} diamPiston={diamPiston(ventana.maq)}
        alCerrar={() => setVentana(null)} alGuardar={listo} alAlta={(t) => setVentana({ que: 'inventario', t })} />}
    </>
  );
}

/** El panel de la pared: largos × Ø; cada casilla, cuántos hay en la estantería. */
function Panel({ conf, D, alTipo }: { conf: ConfContenedores; D: DatosCont; alTipo: (t: string) => void }) {
  return (
    <div className="panel-cont" role="table" aria-label="Contenedores por largo y diámetro" style={{ gridTemplateColumns: `auto repeat(${conf.diametros.length}, minmax(0, 1fr))` }}>
      <div role="row" className="panel-cont-fila"><span role="columnheader" />{conf.diametros.map((d) => <span key={d.num} role="columnheader" className="panel-cont-h">Ø{d.d}</span>)}</div>
      {conf.largos.map((l) => (
        <div key={l.letra} role="row" className="panel-cont-fila">
          <span role="rowheader" className="panel-cont-l" style={{ background: l.color }}><b>{l.letra}</b><small>{l.mm}</small></span>
          {conf.diametros.map((d) => {
            const t = l.letra + d.num;
            if (!conf.tipos.includes(t)) return <span key={t} role="cell" className="panel-cont-c no">····</span>;
            const k = cuentaTipo(D, t, conf);
            return (
              <button key={t} type="button" role="cell" className={`panel-cont-c${!k.tot ? ' vacio' : !k.est ? ' sin' : ''}`} onClick={() => alTipo(t)}
                aria-label={`${t}: ${k.est} en la estantería, ${k.maq} puestos, ${k.tal} en el taller${k.rojas ? `, ${k.rojas} para el taller` : ''}`}>
                <b>{t}</b><span>{k.tot ? k.est : '—'}</span><small>{k.tot ? [k.maq ? `${k.maq} puesto${k.maq > 1 ? 's' : ''}` : null, k.tal + k.rojas ? `${k.tal + k.rojas} taller` : null].filter(Boolean).join(' · ') : 'sin alta'}</small></button>);
          })}
        </div>))}
    </div>
  );
}

function VentanaTipo({ c, conf, D, t, apunta, alCerrar, alAbrir, alAlta }: { c: Catalogo; conf: ConfContenedores; D: DatosCont; t: string; apunta: boolean;
  alCerrar: () => void; alAbrir: (k: Contenedor) => void; alAlta: () => void }) {
  const L = D.lista.filter((k) => k.tipo === t), k = cuentaTipo(D, t, conf), l = largoDe(conf, t);
  return (
    <Ventana titulo={textoTipo(conf, t)} alCerrar={alCerrar} pie={apunta ? <button type="button" className="boton" onClick={alAlta}>＋ Dar de alta</button> : undefined}>
      <p className="nota">Lo llevan: {l?.maquinas.map((id) => codMaq(c, id)).filter(Boolean).join(', ') || '—'}</p>
      <p className="nota">{k.tot ? `${k.est} en la estantería para poner · ${k.maq} puestos · ${k.tal} en el taller${k.rojas ? ` · ${k.rojas} para mandar al taller` : ''}` : 'Todavía no hay ninguno dado de alta.'}</p>
      <div className="lista">{L.map((x) => (
        <button key={x.id} type="button" className="fila" onClick={() => alAbrir(x)}><span className="fila-txt"><b>{x.codigo} <Pegatina p={x.pegatina} /></b><small>{[x.grabado, x.notas].filter(Boolean).join(' · ')}</small></span>
          <span className={CHAPA[donde(x)]}>{x.maquina_id ? codMaq(c, x.maquina_id) : ESTADOS[x.estado]}</span></button>))}</div>
    </Ventana>
  );
}

/** Inventario rápido: eliges el tipo y tocas los números grabados que hay. */
function Inventario({ conf, D, t0, alCerrar, alGuardar }: { conf: ConfContenedores; D: DatosCont; t0?: string; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [t, setT] = useState(t0 ?? '');
  const [nue, setNue] = useState<Set<string>>(new Set());
  const [extra, setExtra] = useState('');
  const ya = new Set(D.lista.filter((k) => k.tipo === t).map((k) => k.numero.padStart(2, '0')));
  const max = Math.max(12, ...[...ya].map(Number).filter((n) => n > 0).map((n) => n + 3));
  async function guardar() {
    if (!t) return aviso('Elige el tipo');
    const todos = new Set(nue); const ex = parseInt(extra, 10); if (ex > 0) todos.add(String(ex).padStart(2, '0'));
    const L = [...todos].filter((n) => !ya.has(n)).sort();
    if (!L.length) return aviso('Marca algún número');
    const { error } = await alm().from('contenedores').insert(L.map((n) => ({ empresa_id: empresa!.id, codigo: `${t}-${n}`, tipo: t, numero: n, alta: hoy() })));
    if (error) return aviso(textoError(error.message));
    aviso(`${L.length} contenedor${L.length > 1 ? 'es' : ''} dado${L.length > 1 ? 's' : ''} de alta`); alGuardar();
  }
  return (
    <Ventana titulo="Inventario rápido de contenedores" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Dar de alta</button>}>
      <div className="campo"><span>1. ¿Qué tipo? (lo que pone en el panel)</span>
        <div className="botones-eleccion" role="group" aria-label="Tipo">{conf.tipos.map((x) => (
          <button key={x} type="button" className={'boton peq' + (t === x ? '' : ' sec')} aria-pressed={t === x} style={{ borderLeft: `6px solid ${largoDe(conf, x)?.color ?? 'transparent'}` }}
            onClick={() => { setT(x); setNue(new Set()); }}>{x}</button>))}</div></div>
      {t && <>
        <div className="campo"><span>2. Toca los números que hay grabados ({textoTipo(conf, t)}). Los que ya están dados de alta salen apagados.</span>
          <div className="botones-eleccion" role="group" aria-label="Números">{Array.from({ length: max }, (_, i) => String(i + 1).padStart(2, '0')).map((n) => (
            <button key={n} type="button" disabled={ya.has(n)} className={'boton peq' + (nue.has(n) && !ya.has(n) ? '' : ' sec')} aria-pressed={ya.has(n) || nue.has(n)}
              onClick={() => setNue((s) => { const x = new Set(s); if (x.has(n)) x.delete(n); else x.add(n); return x; })}>{t}-{n}</button>))}</div></div>
        <label className="campo"><span>Otro número (si pasa de {max})</span><input inputMode="numeric" value={extra} placeholder="p. ej. 15" onChange={(e) => setExtra(e.target.value.replace(/\D/g, ''))} /></label>
        <p className="nota">{nue.size ? `Se darán de alta ${nue.size}: ${[...nue].sort().map((n) => `${t}-${n}`).join(', ')}. Quedan en la estantería; si alguno está puesto, apúntalo en «Qué lleva cada máquina».` : 'Marca uno o varios.'}</p>
      </>}
    </Ventana>
  );
}

function FichaContenedor({ c, conf, D, k, apunta, alCerrar, alGuardar, alPoner }: { c: Catalogo; conf: ConfContenedores; D: DatosCont; k: Contenedor; apunta: boolean;
  alCerrar: () => void; alGuardar: () => void; alPoner: (maq: string) => void }) {
  const [tipo, setTipo] = useState(k.tipo);
  const [num, setNum] = useState(k.numero);
  const [estado, setEstado] = useState<Estado>(k.estado);
  const [peg, setPeg] = useState(k.pegatina ?? '');
  const [grab, setGrab] = useState(k.grabado ?? '');
  const [notas, setNotas] = useState(k.notas ?? '');
  const [elegir, setElegir] = useState(false);
  const [ampliar, setAmpliar] = useState<'' | 'si' | 'no'>('');
  const { empresa } = useSesion();
  const H = historial(D, k.id), l = largoDe(conf, k.tipo), E = D.eventos.filter((e) => e.contenedor_id === k.id).slice().reverse();
  const poneRoja = !!conf.pegatina_retirar && peg === conf.pegatina_retirar && k.pegatina !== peg;
  const cod = (id: string | null) => D.lista.find((x) => x.id === id)?.codigo ?? '?';
  async function guardar() {
    const n = num.replace(/\D/g, '');
    if (!tipo) return aviso('Elige el tipo');
    if (!n) return aviso('Pon el número grabado');
    const codigo = `${tipo}-${n.padStart(2, '0')}`;
    if (D.lista.some((x) => x.id !== k.id && x.codigo.toUpperCase() === codigo)) return aviso(`Ya existe el ${codigo}`);
    if (poneRoja && !ampliar) return aviso('Di si se puede ampliar a un Ø mayor.');
    if (poneRoja && ampliar === 'no' && k.maquina_id) return aviso('Está puesto en una máquina: primero haz el cambio de contenedor y luego dalo de baja.');
    const { error } = await alm().from('contenedores').update({ codigo, tipo, numero: n.padStart(2, '0'), ...(k.maquina_id || poneRoja ? {} : { estado }),
      grabado: grab.trim() || null, notas: notas.trim() || null }).eq('id', k.id);
    if (error) return aviso(textoError(error.message));
    if ((k.pegatina ?? '') !== peg) {
      const r = await alm().rpc('evento_contenedor', { p: { empresa: empresa!.id, accion: 'pegatina', contenedor: k.id, fecha: hoy(), pegatina: peg || null, ...(poneRoja ? { ampliar: ampliar === 'si' } : {}) } });
      if (r.error) return aviso(textoError(r.error.message));
    }
    aviso(poneRoja ? (ampliar === 'si' ? `${codigo}: para mandar al taller` : `${codigo}: de baja`) : 'Guardado'); alGuardar();
  }
  return (
    <Ventana titulo={`Contenedor ${k.codigo}`} alCerrar={alCerrar} pie={apunta ? <button type="button" className="boton" onClick={guardar}>Guardar</button> : undefined}>
      <div className="fila-campos">
        <label className="campo"><span>Tipo</span><select value={tipo} disabled={!apunta} onChange={(e) => setTipo(e.target.value)}>{conf.tipos.map((t) => <option key={t} value={t}>{textoTipo(conf, t)}</option>)}</select></label>
        <label className="campo"><span>Número grabado</span><input inputMode="numeric" value={num} disabled={!apunta} onChange={(e) => setNum(e.target.value)} /></label>
      </div>
      {k.maquina_id ? <p className="cuadre">Puesto en la {codMaq(c, k.maquina_id)}{k.maquina_desde ? ` desde el ${fCorta(k.maquina_desde)}` : ''}. Para quitarlo, haz el cambio de contenedor en esa máquina.</p>
        : <div className="campo"><span>Dónde está</span><div className="botones-eleccion" role="group" aria-label="Dónde está">
          {(['estanteria', 'taller', 'baja'] as Estado[]).map((x) => <button key={x} type="button" disabled={!apunta} className={'boton peq' + (estado === x ? '' : ' sec')} aria-pressed={estado === x} onClick={() => setEstado(x)}>{ESTADOS[x]}</button>)}</div></div>}
      <div className="campo"><span>Pegatina</span><div className="botones-eleccion" role="group" aria-label="Pegatina">
        {['', ...conf.pegatinas].map((x) => <button key={x} type="button" disabled={!apunta} className={'boton peq' + (peg === x ? '' : ' sec')} aria-pressed={peg === x} onClick={() => setPeg(x)}>{x ? x.charAt(0).toUpperCase() + x.slice(1) : 'Sin pegatina'}</button>)}</div></div>
      {poneRoja && <div className="campo"><span>Pegatina {peg}: se retira. ¿Se puede ampliar a un Ø mayor?</span>
        <div className="botones-eleccion" role="group" aria-label="Se puede ampliar">
          <button type="button" className={'boton peq' + (ampliar === 'si' ? '' : ' sec')} aria-pressed={ampliar === 'si'} onClick={() => setAmpliar('si')}>Sí: para mandar al taller</button>
          <button type="button" className={'boton peq' + (ampliar === 'no' ? '' : ' sec')} aria-pressed={ampliar === 'no'} onClick={() => setAmpliar('no')}>No: de baja</button></div>
        {k.maquina_id && <small className="nota">Está puesto en la {codMaq(c, k.maquina_id)}: cámbialo en cuanto puedas.</small>}</div>}
      <label className="campo"><span>Lo que lleva grabado (fecha, marcas…)</span><input value={grab} maxLength={120} disabled={!apunta} placeholder="p. ej. TE 12/24" onChange={(e) => setGrab(e.target.value)} /></label>
      <label className="campo"><span>Notas</span><input value={notas} maxLength={500} disabled={!apunta} onChange={(e) => setNotas(e.target.value)} /></label>
      {apunta && !k.maquina_id && k.estado !== 'baja' && l && <>
        <button type="button" className="boton sec peq" onClick={() => setElegir((x) => !x)}>Ponerlo en una máquina</button>
        {elegir && <div className="panel-mas"><div className="botones-eleccion">{l.maquinas.map((id) => (
          <button key={id} type="button" className="boton sec peq" onClick={() => alPoner(id)}>{codMaq(c, id)}{puestoEn(D, id) ? ` (ahora ${puestoEn(D, id)!.codigo})` : ''}</button>))}</div>
          <p className="nota">Solo salen las máquinas de largo {l.letra} ({l.mm} mm).</p></div>}
      </>}
      {E.length > 0 && <><h3 className="titulo-ir">Pegatinas y taller</h3>
        <ul className="lista-simple">{E.map((e) => (
          <li key={e.id}>{fCorta(e.fecha)} · {e.tipo === 'pegatina' ? `pegatina ${String(e.datos.a ?? 'quitada')}${e.datos.de ? ` (antes ${String(e.datos.de)})` : ''}`
            : e.tipo === 'taller' ? `al taller${e.datos.albaran ? ` · alb. ${String(e.datos.albaran)}` : ''}`
            : e.tipo === 'ampliado' ? `ampliado: era el ${String(e.datos.codigo_antes)}, ahora ${String(e.datos.codigo)}${e.datos.importe ? ` · ${String(e.datos.importe)} €` : ''}`
            : e.tipo === 'sin_ampliar' ? 'no se pudo ampliar: de baja' : `de baja${e.datos.motivo ? ` (${String(e.datos.motivo)})` : ''}`}</li>))}</ul></>}
      {H.length > 0 && <><h3 className="titulo-ir">Historial</h3>
        <ul className="lista-simple">{H.map((x) => (
          <li key={x.id}>{fCorta(x.fecha)} · {x.puesto_id === k.id ? 'puesto en' : 'quitado de'} la {codMaq(c, x.maquina_id)}
            {x.puesto_id === k.id && x.quitado_id ? ` · quitó el ${cod(x.quitado_id)}` : ''}{x.quitado_id === k.id && x.puesto_id ? ` · se puso el ${cod(x.puesto_id)}` : ''}
            {x.quitado_id === k.id && x.destino ? ` · fue a: ${ESTADOS[x.destino].toLowerCase()}` : ''}{x.quien_texto || x.persona_id ? ` · ${x.quien_texto ?? nombreDe(c.personas, x.persona_id)}` : ''}</li>))}</ul></>}
    </Ventana>
  );
}

/** Cambio de contenedor en una máquina: solo los de su largo; el que se quita va a la estantería, al taller o de baja. */
function CambioContenedor({ c, conf, D, maq, poner, diamPiston, alCerrar, alGuardar, alAlta }: { c: Catalogo; conf: ConfContenedores; D: DatosCont; maq: string; poner?: string;
  diamPiston: number | null; alCerrar: () => void; alGuardar: () => void; alAlta: (t: string) => void }) {
  const { empresa } = useSesion();
  const antes = puestoEn(D, maq), l = largoDe(conf, letraDe(conf, maq) ?? '');
  const L = paraMaquina(conf, D, maq, diamPiston);
  const [fecha, setFecha] = useState(hoy());
  const [val, setVal] = useState(poner ?? '');
  const [dest, setDest] = useState<Estado>('estanteria');
  const [persona, setPersona] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const x = D.lista.find((k) => k.id === val);
  async function guardar(soloQuitar: boolean) {
    if (!soloQuitar && !val) return aviso('Elige el contenedor');
    setOcupado(true);
    const { error } = await alm().rpc('cambiar_contenedor', { p: { empresa: empresa!.id, fecha, maquina: maq, poner: soloQuitar ? null : val, destino: dest, persona: persona || null } });
    setOcupado(false);
    if (error) return aviso(textoError(error.message));
    aviso(soloQuitar ? `${antes!.codigo} quitado` : `${x!.codigo} puesto en la ${codMaq(c, maq)}`); alGuardar();
  }
  const tipoAlta = l && diamPiston ? l.letra + (conf.diametros.find((d) => d.d === diamPiston)?.num ?? '') : '';
  return (
    <Ventana titulo={`Cambio de contenedor · ${codMaq(c, maq)}`} alCerrar={alCerrar}
      pie={<>{antes && <button type="button" className="boton sec" disabled={ocupado} onClick={() => guardar(true)}>Solo quitar el {antes.codigo}</button>}
        <button type="button" className="boton" disabled={ocupado} onClick={() => guardar(false)}>Guardar</button></>}>
      <p className="nota">{l ? `La ${codMaq(c, maq)} lleva largo ${l.letra} (${l.mm} mm)` : 'Esta máquina no está en el panel'}{diamPiston ? ` · pistón Ø${diamPiston}` : ''}{antes ? ` · ahora tiene el ${antes.codigo}` : ''}</p>
      <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
      <label className="campo"><span>Contenedor que se pone</span><select value={val} onChange={(e) => setVal(e.target.value)}>
        <option value="">{L.length ? 'Elige…' : `No hay ninguno de largo ${l?.letra ?? '?'} dado de alta`}</option>
        {L.map((k) => <option key={k.id} value={k.id}>{k.codigo} · Ø{diamDe(conf, k.tipo) ?? '?'} · {(k.maquina_id ? `puesto en la ${codMaq(c, k.maquina_id)}` : ESTADOS[k.estado]).toLowerCase()}</option>)}</select></label>
      <button type="button" className="boton-texto" onClick={() => alAlta(conf.tipos.includes(tipoAlta) ? tipoAlta : '')}>＋ Dar de alta otro</button>
      {x && diamPiston && diamDe(conf, x.tipo) !== diamPiston && <p className="cuadre cuadre-ojo">Ojo: el {x.codigo} es Ø{diamDe(conf, x.tipo)} y la máquina lleva pistón Ø{diamPiston}.</p>}
      {x?.maquina_id && <p className="cuadre">El {x.codigo} está apuntado en la {codMaq(c, x.maquina_id)}: se quitará de allí.</p>}
      {x && !x.maquina_id && x.estado === 'taller' && <p className="cuadre">La app lo tenía en el taller: pasa a estar puesto.</p>}
      {antes && <div className="campo"><span>El que se quita ({antes.codigo}) va:</span><div className="botones-eleccion" role="group" aria-label="El que se quita">
        {(['estanteria', 'taller', 'baja'] as Estado[]).map((d) => <button key={d} type="button" className={'boton peq' + (dest === d ? '' : ' sec')} aria-pressed={dest === d} onClick={() => setDest(d)}>{d === 'estanteria' ? 'A la estantería' : d === 'taller' ? 'Al taller' : 'De baja'}</button>)}</div></div>}
      <label className="campo"><span>Quién lo apunta</span><select value={persona} onChange={(e) => setPersona(e.target.value)}><option value="">—</option>
        {c.personas.filter((p) => !p.baja).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
    </Ventana>
  );
}

/** Mandar al taller los de la pegatina de retirar (para ampliarlos). */
function EnviarTaller({ c, D, L, alCerrar, alGuardar }: { c: Catalogo; D: DatosCont; L: Contenedor[]; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const [sel, setSel] = useState<Set<string>>(new Set(L.map((k) => k.id)));
  const [fecha, setFecha] = useState(hoy());
  const [prov, setProv] = useState('');
  const [alb, setAlb] = useState('');
  async function guardar() {
    if (!sel.size) return aviso('Marca alguno');
    const { error } = await alm().rpc('evento_contenedor', { p: { empresa: empresa!.id, accion: 'enviar', fecha, contenedores: [...sel], proveedor: prov || null, albaran: alb.trim() || null } });
    if (error) return aviso(textoError(error.message));
    aviso(`Mandado${sel.size > 1 ? 's' : ''} al taller (${sel.size})`); alGuardar();
  }
  return (
    <Ventana titulo="Mandar al taller a ampliar" alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Mandar ({sel.size})</button>}>
      {L.map((k) => (
        <label key={k.id} className="check"><input type="checkbox" checked={sel.has(k.id)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(k.id); else n.delete(k.id); return n; })} />
          {k.codigo} <small className="suave">{k.grabado ?? ''}</small></label>))}
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Taller</span><select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">—</option>
          {c.proveedores.filter((p) => !p.baja).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label className="campo"><span>Nº albarán (opcional)</span><input value={alb} maxLength={80} onChange={(e) => setAlb(e.target.value)} /></label>
      </div>
      <p className="nota">{D.lista.filter((k) => k.estado === 'taller').length ? `Ya hay ${D.lista.filter((k) => k.estado === 'taller').length} en el taller.` : ''}</p>
    </Ventana>
  );
}

/** Ha vuelto del taller: ampliado (con su código nuevo grabado: otro tipo y el siguiente número) o, si no se pudo, de baja. */
function VueltaTaller({ conf, D, k, alCerrar, alGuardar }: { conf: ConfContenedores; D: DatosCont; k: Contenedor; alCerrar: () => void; alGuardar: () => void }) {
  const { empresa } = useSesion();
  const A = ampliables(conf, k.tipo);
  const [ampliado, setAmpliado] = useState(A.length > 0);
  const [tipo, setTipo] = useState(A[0] ?? '');
  const [num, setNum] = useState(A[0] ? siguienteNumero(D, A[0]) : '');
  const [fecha, setFecha] = useState(hoy());
  const [importe, setImporte] = useState('');
  const [alb, setAlb] = useState('');
  const codigo = tipo && num ? `${tipo}-${num.padStart(2, '0')}` : '';
  const repetido = !!codigo && D.lista.some((x) => x.id !== k.id && x.codigo === codigo);
  async function guardar() {
    if (ampliado && (!tipo || !num.replace(/\D/g, ''))) return aviso('Elige el tipo nuevo y el número grabado.');
    if (ampliado && repetido) return aviso(`Ya existe el ${codigo}: pon el número que lleva grabado.`);
    const e = importe.trim() === '' ? null : Number(importe.replace(',', '.'));
    if (e != null && !(e >= 0)) return aviso('Importe no válido.');
    const { error } = await alm().rpc('evento_contenedor', { p: { empresa: empresa!.id, accion: 'vuelta', fecha, contenedor: k.id, ampliado, tipo, numero: num.replace(/\D/g, ''), importe: e, albaran: alb.trim() || null } });
    if (error) return aviso(textoError(error.message));
    aviso(ampliado ? `Vuelve como ${codigo}` : `${k.codigo} de baja`); alGuardar();
  }
  return (
    <Ventana titulo={`Ha vuelto del taller: ${k.codigo}`} alCerrar={alCerrar} pie={<button type="button" className="boton" onClick={guardar}>Guardar</button>}>
      <div className="botones-eleccion" role="group" aria-label="Cómo vuelve">
        <button type="button" disabled={!A.length} className={'boton peq' + (ampliado ? '' : ' sec')} aria-pressed={ampliado} onClick={() => setAmpliado(true)}>Ampliado</button>
        <button type="button" className={'boton peq' + (!ampliado ? '' : ' sec')} aria-pressed={!ampliado} onClick={() => setAmpliado(false)}>No se pudo: de baja</button></div>
      {!A.length && <p className="nota">No hay ningún tipo de su largo con un Ø mayor que el {k.tipo}.</p>}
      {ampliado && <div className="fila-campos">
        <label className="campo"><span>Ahora es</span><select value={tipo} onChange={(e) => { setTipo(e.target.value); setNum(siguienteNumero(D, e.target.value)); }}>
          {A.map((t) => <option key={t} value={t}>{textoTipo(conf, t)}</option>)}</select></label>
        <label className="campo"><span>Número que se le graba</span><input inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} /></label>
      </div>}
      {ampliado && codigo && <p className={repetido ? 'cuadre cuadre-mal' : 'nota'}>{repetido ? `Ya existe el ${codigo}.` : `Pasará a ser el ${codigo}, a la estantería y sin pegatina. En su historial queda que era el ${k.codigo}.`}</p>}
      <div className="fila-campos">
        <label className="campo"><span>Fecha</span><input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Importe (€)</span><input inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} /></label>
        <label className="campo"><span>Nº albarán</span><input value={alb} maxLength={80} onChange={(e) => setAlb(e.target.value)} /></label>
      </div>
    </Ventana>
  );
}
