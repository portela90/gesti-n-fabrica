// Módulo Coladas (Fábrica; decidido por Cristian el 29/11: lo más parecida posible a la vieja, sin nada de la planta en el código).
// Trozo 1: Stock (mosaicos, stock de un día, mínimos, ficha de cada colada y de cada albarán, editar un apunte) y Ajustes (aleaciones).
// De momento solo la usa el administrador; los permisos (coladas.*) ya están para dárselos a quien haga falta.
import { useState } from 'react';
import { useSesion } from '../nucleo/sesion';
import { Tablon } from '../nucleo/Tablon';
import { aviso } from '../componentes/basicos';
import { col, useColadas, type Aleacion, type DatosColadas } from './datos';
import { Stock } from './Stock';

type Pestana = 'stock' | 'ajustes';
export function apartadosColadas(puede: (p: string) => boolean): [Pestana, string][] {
  const ve = puede('coladas.stock.ver');
  return ([['stock', 'Stock', ve], ['ajustes', 'Ajustes', ve && (puede('coladas.ajuste.editar') || puede('coladas.colada.editar'))]] as [Pestana, string, boolean][])
    .filter((p) => p[2]).map(([c, n]) => [c, n]);
}

export function Coladas({ ruta }: { ruta: string; ir: (r: string) => void }) {
  const { puede } = useSesion();
  const pestanas = apartadosColadas(puede);
  const pedida = (ruta.split('/')[3] ?? '') as Pestana;
  const actual = pestanas.find((p) => p[0] === pedida)?.[0] ?? pestanas[0]?.[0];
  const { D, error, cargar } = useColadas();
  return (
    <main className="contenido" style={{ ['--area' as string]: '#3b6e99' }}>
      <Tablon compacto />
      {!pestanas.length ? <div className="vacio"><p><b>No tienes nada de Coladas.</b></p><p>Si crees que deberías, díselo a tu administrador.</p></div>
        : error ? <div className="vacio"><p><b>No se han podido cargar las coladas.</b></p><p className="nota">{error}</p>
          <button type="button" className="boton" onClick={cargar}>Reintentar</button></div>
        : !D ? <p className="cargando" aria-busy="true">Cargando…</p>
        : <>
          {actual === 'stock' && <Stock D={D} recargar={cargar} />}
          {actual === 'ajustes' && <AjustesColadas D={D} recargar={cargar} />}
        </>}
    </main>
  );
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
