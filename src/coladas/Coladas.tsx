// Módulo Coladas (Fábrica; decidido por Cristian el 29/11: lo más parecida posible a la vieja, sin nada de la planta en el código).
// Trozo 1: Stock (mosaicos, stock de un día, mínimos, ficha de cada colada y de cada albarán, editar un apunte) y Ajustes (aleaciones).
// De momento solo la usa el administrador; los permisos (coladas.*) ya están para dárselos a quien haga falta.
import { useEffect, useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { Tablon } from '../nucleo/Tablon';
import { aviso } from '../componentes/basicos';
import { col, useColadas, type Aleacion, type DatosColadas } from './datos';
import { Stock } from './Stock';
import { Consumo } from './Consumo';
import { RotacionHorneros } from './Horneros';
import { Entrada } from './Entrada';
import { Lotes } from './Lotes';
import { Informes } from './Informes';
import { Precios, ProveedoresAlu } from './Precios';
import { Plan, ReglasPlan } from './Plan';
import { NoCuadra } from './Incidencias';
import { usePublicarProduccion } from './produccion';
import { Buscador } from './Buscador';
import { Ventana } from '../componentes/basicos';
import { cobrePendiente, leerPend, ponerPend } from './cobre';
import { IR_COBRE } from './Recuento';
import { nombreNave } from './datos';
import { Campana } from '../componentes/Campana';
import { avisosColadas } from './avisos';
import { aprobLista } from './Informes2';

type Pestana = 'stock' | 'consumo' | 'entrada' | 'lotes' | 'informes' | 'precios' | 'plan' | 'ajustes';
export function apartadosColadas(puede: (p: string) => boolean): [Pestana, string][] {
  const ve = puede('coladas.stock.ver');
  return ([['stock', 'Stock', ve], ['consumo', 'Consumo', ve], ['entrada', 'Entrada', ve], ['lotes', 'Lotes', ve], ['informes', 'Informes', ve], ['precios', 'Precios', ve && puede('coladas.precio.ver')], ['plan', 'Plan', ve], ['ajustes', 'Ajustes', ve && (puede('coladas.ajuste.editar') || puede('coladas.colada.editar') || puede('coladas.hornero.editar'))]] as [Pestana, string, boolean][])
    .filter((p) => p[2]).map(([c, n]) => [c, n]);
}

export function Coladas({ ruta }: { ruta: string; ir: (r: string) => void }) {
  const { puede } = useSesion();
  const pestanas = apartadosColadas(puede);
  const pedida = (ruta.split('/')[3] ?? '') as Pestana;
  const actual = pestanas.find((p) => p[0] === pedida)?.[0] ?? pestanas[0]?.[0];
  const { D, error, cargar } = useColadas();
  usePublicarProduccion(D, puede('coladas.apunte.apuntar'));
  // ir a una ventana de la misma pestaña (desde la campana): se vuelve a abrir la pestaña para que la lea
  const [vez, setVez] = useState(0);
  useEffect(() => { const f = () => setVez((n) => n + 1); window.addEventListener('coladas-ir', f); return () => window.removeEventListener('coladas-ir', f); }, []);
  const porAprobar = usePorAprobar(D, puede('coladas.aprobacion.dar'));
  useRecordarCobre(D);
  const [lupa, setLupa] = useState(false);
  useEffect(() => { const f = () => setLupa(false); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return (
    <main className="contenido" style={{ ['--area' as string]: '#3b6e99' }}>
      <Tablon compacto />
      {D && pestanas.length > 0 && <div className="col-campana">
        {/* la lupa en todas las pestañas (como la vieja): colada, albarán, proveedor, fecha, nave, aleación, relevo… */}
        {actual !== 'informes' && <button type="button" className="boton sec peq" aria-label="Buscar en Coladas" onClick={() => setLupa(true)}>🔍 Buscar</button>}
        <Campana avisos={avisosColadas(D, porAprobar)} /></div>}
      {lupa && D && <Ventana titulo="Buscar en Coladas" alCerrar={() => setLupa(false)}><Buscador D={D} recargar={cargar} activo={() => {}} /></Ventana>}
      {!pestanas.length ? <div className="vacio"><p><b>No tienes nada de Coladas.</b></p><p>Si crees que deberías, díselo a tu administrador.</p></div>
        : error ? <div className="vacio"><p><b>No se han podido cargar las coladas.</b></p><p className="nota">{error}</p>
          <button type="button" className="boton" onClick={cargar}>Reintentar</button></div>
        : !D ? <p className="cargando" aria-busy="true">Cargando…</p>
        : <div key={vez} style={{ display: 'contents' }}>
          {actual === 'stock' && <Stock D={D} recargar={cargar} />}
          {actual === 'consumo' && <Consumo D={D} recargar={cargar} />}
          {actual === 'entrada' && <Entrada D={D} recargar={cargar} />}
          {actual === 'lotes' && <Lotes D={D} recargar={cargar} />}
          {actual === 'informes' && <Informes D={D} recargar={cargar} />}
          {actual === 'precios' && <Precios D={D} recargar={cargar} />}
          {actual === 'plan' && <Plan D={D} recargar={cargar} />}
          {actual === 'ajustes' && <AjustesColadas D={D} recargar={cargar} />}
          <NoCuadra pie titulo={pestanas.find((p) => p[0] === actual)?.[1] ?? 'Coladas'} datos={{ pant: actual }} dentro={() => document.querySelector('main.contenido')} />
        </div>}
    </main>
  );
}

/** Cuántos ajustes grandes esperan el visto bueno (solo para quien lo da). */
function usePorAprobar(D: DatosColadas | null, da: boolean) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!D || !da) { setN(null); return; }
    const L = aprobLista(D); if (!L.length) { setN(0); return; }
    let vivo = true;
    void col().rpc('aprobaciones_lista', { p_empresa: D.emp }).then(({ data }) => {
      if (!vivo) return; const V = (data ?? []) as { apunte_id: string }[];
      setN(L.filter((x) => !V.some((v) => v.apunte_id === x.r.i)).length);
    });
    return () => { vivo = false; };
  }, [D, da]);
  return n;
}

/** Ajustes: las aleaciones (lo que en la vieja estaba escrito en el programa). Los mínimos están en Stock → Mínimos. */
function AjustesColadas({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.colada.editar');
  return (
    <>
      <p className="nota" style={{ marginTop: 0 }}>Aquí se cambian las listas de Coladas sin tener que programar. Todo queda en el historial. Los mínimos de fardos y de granalla, en Stock → Mínimos;
        las naves, los relevos y los proveedores, en Configuración.</p>
      <section className="tarjeta-seccion" aria-label="Aleaciones">
        <h2 className="titulo-ir">Aleaciones</h2>
        <p className="nota">El nombre corto y el color salen en el stock; las palabras son las que entiende el buscador («blancas», «azul»…).</p>
        {D.aleaciones.map((a) => <FilaAleacion key={a.id} a={a} edita={edita} recargar={recargar} />)}
        {edita && <NuevaAleacion D={D} recargar={recargar} />}
      </section>
      <ProveedoresAlu D={D} recargar={recargar} />
      <ReglasPlan D={D} recargar={recargar} />
      <RelevosSemana D={D} recargar={recargar} />
      <RotacionHorneros D={D} recargar={recargar} />
      <TiposIncid D={D} recargar={recargar} />
    </>
  );
}

function FilaAleacion({ a, edita, recargar }: { a: Aleacion; edita: boolean; recargar: () => void }) {
  const [x, setX] = useState({ nombre: a.nombre, color: a.color, palabras: a.palabras.join(', ') });
  async function guardar() {
    if (!x.nombre.trim()) return aviso('Pon el nombre.');
    const { error } = await col().from('aleaciones').update({ nombre: x.nombre.trim(), color: x.color, palabras: x.palabras.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean) }).eq('id', a.id);
    if (error) return aviso(error.message);
    aviso('Aleación guardada'); recargar();
  }
  return (
    <div className="fila-campos col-aleacion">
      <label className="campo"><span>Código</span><input value={a.codigo} disabled /></label>
      <label className="campo"><span>Nombre</span><input value={x.nombre} disabled={!edita} onChange={(e) => setX({ ...x, nombre: e.target.value })} /></label>
      <label className="campo"><span>Color</span><input type="color" value={x.color} disabled={!edita} onChange={(e) => setX({ ...x, color: e.target.value })} /></label>
      <label className="campo"><span>Palabras (separadas por comas)</span><input value={x.palabras} disabled={!edita} onChange={(e) => setX({ ...x, palabras: e.target.value })} /></label>
      {edita && <button type="button" className="boton sec peq" onClick={guardar}>Guardar</button>}
    </div>
  );
}

function NuevaAleacion({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const [x, setX] = useState({ codigo: '', nombre: '', color: '#94a3b8' });
  async function crear() {
    if (!x.codigo.trim() || !x.nombre.trim()) return aviso('Pon el código y el nombre.');
    const { error } = await col().from('aleaciones').insert({ empresa_id: D.emp, codigo: x.codigo.trim(), nombre: x.nombre.trim(), color: x.color, orden: D.aleaciones.length + 1 });
    if (error) return aviso(error.message);
    aviso('Aleación añadida'); setX({ codigo: '', nombre: '', color: '#94a3b8' }); recargar();
  }
  return (
    <div className="fila-campos col-aleacion">
      <label className="campo"><span>Código nuevo</span><input value={x.codigo} placeholder="L-2630" onChange={(e) => setX({ ...x, codigo: e.target.value })} /></label>
      <label className="campo"><span>Nombre</span><input value={x.nombre} placeholder="AlSi9" onChange={(e) => setX({ ...x, nombre: e.target.value })} /></label>
      <label className="campo"><span>Color</span><input type="color" value={x.color} onChange={(e) => setX({ ...x, color: e.target.value })} /></label>
      <button type="button" className="boton sec peq" onClick={crear}>+ Añadir aleación</button>
    </div>
  );
}

const NDIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Cuántos relevos se trabajan cada día de la semana (en la vieja estaba escrito en el programa: de lunes a jueves 3, viernes 2). */
/** Qué se puede elegir al apuntar una incidencia con el material (en la vieja estaba escrito en el programa). */
function TiposIncid({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.ajuste.editar');
  const [v, setV] = useState(D.tiposIncid.join('\n'));
  async function guardar() {
    const L = [...new Set(v.split('\n').map((x) => x.trim()).filter(Boolean))];
    if (!L.length) return aviso('Pon al menos un tipo');
    if (L.some((x) => x.length > 120)) return aviso('Cada tipo, como mucho 120 letras');
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'tipos_incidencia', p_valor: L });
    if (error) return aviso(error.message);
    aviso('Tipos de incidencia guardados'); recargar();
  }
  return (
    <section className="tarjeta-seccion" aria-label="Tipos de incidencia">
      <h2 className="titulo-ir">Tipos de incidencia con el material</h2>
      <p className="nota">Lo que se puede elegir al apuntar una incidencia en la ficha de una colada. Uno por línea.</p>
      <label className="campo"><span>Tipos</span><textarea rows={6} value={v} disabled={!edita} onChange={(e) => setV(e.target.value)} /></label>
      {edita && <button type="button" className="boton sec peq" onClick={guardar}>Guardar los tipos</button>}
    </section>
  );
}

function RelevosSemana({ D, recargar }: { D: DatosColadas; recargar: () => void }) {
  const { puede } = useSesion();
  const edita = puede('coladas.ajuste.editar');
  const [v, setV] = useState(D.relevosSemana.slice());
  async function guardar() {
    const { error } = await col().rpc('guardar_ajuste', { p_empresa: D.emp, p_clave: 'relevos_semana', p_valor: v });
    if (error) return aviso(error.message);
    aviso('Relevos guardados'); recargar();
  }
  const orden = [1, 2, 3, 4, 5, 6, 0];
  return (
    <section className="tarjeta-seccion" aria-label="Relevos de cada día">
      <h2 className="titulo-ir">Relevos de cada día de la semana</h2>
      <p className="nota">Cuántos relevos se trabajan normalmente (cuentan para «Falta por apuntar» y la previsión). Las fiestas y los días distintos van en el calendario.</p>
      <div className="fila-campos col-aleacion">{orden.map((d) => <label key={d} className="campo"><span>{NDIAS[d]}</span>
        <select value={v[d]} disabled={!edita} onChange={(e) => setV(v.map((x, i) => (i === d ? Number(e.target.value) : x)))}>
          {Array.from({ length: Math.max(4, D.turnos.length + 1) }, (_, i) => <option key={i} value={i}>{i}</option>)}</select></label>)}</div>
      {edita && <button type="button" className="boton sec peq" onClick={guardar}>Guardar los relevos</button>}
    </section>
  );
}

/** El cobre dejado para luego («Ahora no» en el recuento): pasada la hora, se pregunta (cada 5 minutos y al volver a la app). */
function useRecordarCobre(D: DatosColadas | null) {
  useEffect(() => {
    if (!D) return;
    let preguntando = false;
    const mira = () => {
      if (preguntando || document.hidden) return;
      const p = cobrePendiente(D).find((x) => Date.now() >= x.av); if (!p) return;
      preguntando = true;
      if (confirm(`Dejaste para luego el cobre de ${nombreNave(D, p.nave)} (${p.quedan.length} relevo${p.quedan.length === 1 ? '' : 's'}).\n\nPásalo ahora o marca «No hubo consumo» en los relevos en que no se echó.\n\nAceptar = apuntar ahora · Cancelar = dentro de 1 hora`)) {
        try { sessionStorage.setItem(IR_COBRE, p.nave); sessionStorage.setItem('coladas.consumo.ir', 'rdiario'); } catch { /* sin almacenamiento */ }
        location.hash = '#/m/coladas/consumo'; window.dispatchEvent(new Event('coladas-ir'));
      } else { const P = leerPend(D.emp); if (P[p.nave]) { P[p.nave].av = Date.now() + 3600e3; ponerPend(D.emp, P); } }
      preguntando = false;
    };
    const t = setInterval(mira, 5 * 60e3), t0 = setTimeout(mira, 8000), v = () => { if (!document.hidden) setTimeout(mira, 1500); };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); clearTimeout(t0); document.removeEventListener('visibilitychange', v); };
  }, [D]);
}
