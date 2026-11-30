// Módulo Almacén (Fábrica, Fase 3, trozo 1; decidido por Cristian el 22/11): Hoy, Apuntar, Stock, Reponer y Movimientos.
// Lo ve quien tiene «almacen.stock.ver»; Apuntar, quien además puede apuntar movimientos.
import { useSesion } from '../nucleo/sesion';
import { Tablon } from '../nucleo/Tablon';
import { useCatalogo } from './datos';
import { borrarErrores, useColaAlmacen } from './cola';
import { Stock } from './Stock';
import { Movimientos } from './Movimientos';
import { Apuntar } from './Apuntar';
import { Hoy } from './Hoy';
import { Pistones } from './Pistones';
import { Ejes } from './Ejes';
import { Recambios } from './Recambios';
import { Contenedores } from './Contenedores';
import { Aceites } from './Aceites';
import { BarraRonda, Ronda } from './Ronda';
import { Averias } from './Averias';
import { Informes } from './Informes';
import { Aprobaciones } from './Aprobaciones';
import { Investigar } from './Investigar';
import { rondaActiva } from './ronda';
import { hoy } from './datos';
import { Ajustes } from './Ajustes';
import { Reponer } from './Reponer';

type Pestana = 'hoy' | 'stock' | 'apuntar' | 'pistones' | 'ejes' | 'recambios' | 'contenedores' | 'aceites' | 'ronda' | 'averias' | 'informes' | 'aprobaciones' | 'investigar' | 'reponer' | 'dotacion' | 'prevision' | 'faltasobra' | 'movimientos' | 'ajustes';

export function apartadosAlmacen(puede: (p: string) => boolean): [Pestana, string][] {
  const ve = puede('almacen.stock.ver');
  // Reponer, Dotación, Previsión y Falta y sobra, cada uno en el menú (repaso con Cristian del 22/11)
  return ([['hoy', 'Hoy', ve], ['apuntar', 'Apuntar', ve && puede('almacen.movimiento.apuntar')], ['stock', 'Stock', ve], ['pistones', 'Pistones', ve], ['ejes', 'Ejes', ve], ['recambios', 'Barras y horno', ve], ['contenedores', 'Contenedores', ve], ['aceites', 'Aceites', ve], ['ronda', 'Ronda', ve && puede('almacen.movimiento.apuntar')], ['averias', 'Averías', ve], ['informes', 'Informes', ve], ['aprobaciones', 'Por aprobar', ve], ['investigar', 'Investigar', ve], ['reponer', 'Reponer', ve],
    ['dotacion', 'Dotación', ve], ['prevision', 'Previsión', ve], ['faltasobra', 'Falta y sobra', ve], ['movimientos', 'Movimientos', ve],
    ['ajustes', 'Ajustes', ve && puede('almacen.dotacion.editar')]] as [Pestana, string, boolean][])
    .filter((p) => p[2]).map(([c, n]) => [c, n]);
}

export function Almacen({ ruta, ir }: { ruta: string; ir: (r: string) => void }) {
  const { puede } = useSesion();
  const pestanas = apartadosAlmacen(puede);
  const pedida = (ruta.split('/')[3] ?? '') as Pestana;
  const actual = pestanas.find((p) => p[0] === pedida)?.[0] ?? pestanas[0]?.[0];
  const { cat, error, cargar } = useCatalogo();
  return (
    <main className="contenido" style={{ ['--area' as string]: '#475569' }}>
      <Tablon compacto />
      <AvisoSinRed />
      {!pestanas.length ? <div className="vacio"><p><b>No tienes nada del Almacén.</b></p><p>Si crees que deberías, díselo a tu administrador.</p></div>
        : error ? <div className="vacio"><p><b>No se ha podido cargar el almacén.</b></p><p className="nota">{error}</p>
          <button type="button" className="boton" onClick={cargar}>Reintentar</button></div>
        : !cat ? <p className="cargando" aria-busy="true">Cargando…</p>
        : <>
          {actual !== 'ronda' && rondaActiva(hoy()) && <BarraRonda c={cat} ir={ir} />}
          {actual === 'hoy' && <Hoy c={cat} recargar={cargar} ir={ir} />}
          {actual === 'stock' && <Stock c={cat} recargar={cargar} />}
          {actual === 'pistones' && <Pistones c={cat} recargar={cargar} ir={ir} />}
          {actual === 'ejes' && <Ejes c={cat} recargar={cargar} />}
          {actual === 'recambios' && <Recambios c={cat} recargar={cargar} />}
          {actual === 'contenedores' && <Contenedores c={cat} recargar={cargar} />}
          {actual === 'aceites' && <Aceites c={cat} recargar={cargar} />}
          {actual === 'ronda' && <Ronda c={cat} recargar={cargar} ir={ir} />}
          {actual === 'averias' && <Averias c={cat} recargar={cargar} />}
          {actual === 'informes' && <Informes c={cat} recargar={cargar} />}
          {actual === 'aprobaciones' && <Aprobaciones c={cat} recargar={cargar} />}
          {actual === 'investigar' && <Investigar c={cat} recargar={cargar} />}
          {(actual === 'reponer' || actual === 'dotacion' || actual === 'prevision' || actual === 'faltasobra') && <Reponer c={cat} recargar={cargar} parte={actual === 'reponer' ? 'hoy' : actual} />}
          {actual === 'apuntar' && <Apuntar c={cat} recargar={cargar} />}
          {actual === 'movimientos' && <Movimientos c={cat} recargar={cargar} />}
          {actual === 'ajustes' && <Ajustes c={cat} recargar={cargar} />}
        </>}
    </main>
  );
}

/** Sin conexión: se trabaja con lo último leído y lo apuntado se manda solo al volver la red (como la vieja). */
function AvisoSinRed() {
  const q = useColaAlmacen();
  return <>
    {(q.sinRed || q.pendientes.length > 0) && <p className="aviso-linea sin-red" role="status">
      {q.sinRed ? 'Sin conexión: estás viendo lo último que se leyó. ' : ''}{q.pendientes.length ? `${q.pendientes.length === 1 ? '1 cosa' : `${q.pendientes.length} cosas`} por enviar: se mandan solas cuando haya red.` : 'Lo que apuntes se guarda en el móvil.'}</p>}
    {q.errores.length > 0 && <div className="error" role="alert">{q.errores.map((e, i) => <p key={i} style={{ margin: 0 }}>{e}</p>)}
      <button type="button" className="boton sec peq" onClick={borrarErrores}>Entendido</button></div>}
  </>;
}
