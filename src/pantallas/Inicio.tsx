import { useEffect, useState } from 'react';
import { ConEmpresa, useSesion } from '../nucleo/sesion';
import type { EmpresaSesion } from '../nucleo/tipos';
import { modulosVisibles } from './Lateral';
import { nucleo } from '../nucleo/supabase';
import { Tarjeta, type LineaPendiente } from '../componentes/Panel';
import { TarjetasLimpieza } from '../limpieza/panel';
import { pendientesPersonal } from '../personal/panel';
import { pendientesPrevencion } from '../prevencion/panel';
import { moduloPorCodigo } from '../nucleo/modulos';
import { Icono, ICONOS } from '../componentes/basicos';
import { Personal } from '../personal/Personal';
import { Prevencion } from '../prevencion/Prevencion';
import { Limpieza } from '../limpieza/Limpieza';
import { Almacen } from '../almacen/Almacen';
import { Coladas } from '../coladas/Coladas';
import { MisNotificaciones, Tablon } from '../nucleo/Tablon';
import { AvisosMovil } from '../nucleo/AvisosMovil';
import { TarjetaMisTrabajos } from '../componentes/MisTrabajos';

/** Elegir unidad de trabajo (en la base de datos, «empresa»): solo si tiene más de una y aún no ha elegido. */
export function ElegirEmpresa() {
  const { estado, elegirEmpresa } = useSesion();
  if (estado.fase !== 'dentro') return null;
  return (
    <main className="contenido estrecho">
      <h1 className="titulo">¿En qué unidad de trabajo vas a trabajar?</h1>
      <div className="lista">
        {estado.sesion.empresas.map((e) => (
          <button key={e.id} type="button" className="fila" onClick={() => elegirEmpresa(e.id)}>
            <span className="fila-icono"><Icono d={ICONOS.empresa} /></span>
            <span className="fila-txt"><b>{e.nombre}</b><small>{e.modulos.length} {e.modulos.length === 1 ? 'módulo' : 'módulos'}</small></span>
            <span className="fila-flecha" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </main>
  );
}

/** Inicio: el panel de hoy, lo pendiente y los avisos. Los módulos están en el menú lateral. */
export function Inicio({ ir, configurable }: { ir: (r: string) => void; configurable?: boolean }) {
  const { estado, empresa, elegirEmpresa } = useSesion();
  if (estado.fase !== 'dentro' || !empresa) return null;
  const mios = modulosVisibles(empresa);
  // con varias unidades de trabajo, lo de hoy de cada una, por separado (y al tocar algo, la app se pone en esa unidad)
  const unidades = estado.sesion.empresas.filter((e) => conPanel(e));
  const varias = unidades.length > 1;
  const nombre = estado.sesion.usuario?.nombre.split(' ')[0] ?? '';
  return (
    <main className="contenido">
      <h1 className="titulo">Hola, {nombre}</h1>
      <Tablon />
      <MisNotificaciones ir={ir} />
      <TarjetaMisTrabajos />
      {varias ? unidades.map((e) => (
        <ConEmpresa key={e.id} empresa={e}>
          <h2 className="inicio-unidad">{e.nombre}</h2>
          <PanelUnidad ir={(r) => { if (e.id !== empresa.id) elegirEmpresa(e.id); ir(r); }} />
        </ConEmpresa>
      )) : <PanelUnidad ir={ir} />}
      {/* Para ir a cada módulo, el menú lateral (≡ en el móvil): aquí ya no se repiten (decidido por Cristian el 22/11). */}
      {mios.length === 0 && !configurable && (
        <div className="vacio">
          <p><b>Todavía no tienes ningún módulo en {empresa.nombre}.</b></p>
          <p>Los módulos se irán encendiendo según avance el plan. Si crees que deberías ver alguno, pídeselo a tu administrador.</p>
        </div>
      )}
      <AvisosMovil />
    </main>
  );
}

/** «Pendientes de firmar»: lo que aporta cada módulo (Personal y Prevención), según los permisos de cada uno. */
const CON_PANEL = ['limpieza', 'personal', 'prevencion'];
const conPanel = (e: EmpresaSesion) => modulosVisibles(e).some((m) => CON_PANEL.includes(m.codigo));

/** Las tarjetas de hoy de la unidad de trabajo en la que se está (o la de ConEmpresa). */
function PanelUnidad({ ir }: { ir: (r: string) => void }) {
  return (
    <section className="panel" aria-label="Panel">
      <TarjetasLimpieza ir={ir} />
      <Pendientes ir={ir} />
    </section>
  );
}

function Pendientes({ ir }: { ir: (r: string) => void }) {
  const { estado, empresa, puede } = useSesion();
  const [L, setL] = useState<LineaPendiente[] | null>(null);
  const conPersonal = !!empresa?.modulos.includes('personal'), conPrev = !!empresa?.modulos.includes('prevencion');
  useEffect(() => {
    if (!empresa || estado.fase !== 'dentro' || (!conPersonal && !conPrev)) return;
    (async () => {
      const { data } = await nucleo().from('usuarios').select('persona_id').eq('id', estado.sesion.usuario!.id).maybeSingle();
      const persona = (data as { persona_id: string | null } | null)?.persona_id ?? null;
      const partes = await Promise.all([conPersonal ? pendientesPersonal(empresa.id, puede, persona) : [], conPrev ? pendientesPrevencion(empresa.id, puede, persona) : []]);
      setL(partes.flat());
    })().catch(() => setL([]));
  }, [empresa, estado, puede, conPersonal, conPrev]);
  if (!conPersonal && !conPrev) return null;
  if (!L) return <Tarjeta titulo="Pendientes de firmar" ir={ir} cargando />;
  const n = L.filter((x) => !x.aviso).reduce((s, x) => s + x.n, 0);
  return (
    <Tarjeta titulo="Pendientes de firmar" ir={ir} cifra={n} ruta={L[0]?.ruta} vacio="No hay nada pendiente de firmar."
      lineas={L.map((x) => <><b className={x.aviso ? 'naranja' : undefined}>{x.n}</b> {x.texto}</>)} />
  );
}

/** Pantalla de un módulo (mientras no llega, dice en qué fase llega). */
export function PantallaModulo({ codigo, ruta, ir }: { codigo: string; ruta: string; ir: (r: string) => void }) {
  const { empresa } = useSesion();
  const m = moduloPorCodigo(codigo);
  if (!m || !empresa || !modulosVisibles(empresa).some((x) => x.codigo === codigo)) {
    return (
      <main className="contenido estrecho">
        <div className="vacio"><p><b>No tienes acceso a esta pantalla.</b></p>
          <button type="button" className="boton" onClick={() => ir('/')}>Ir al inicio</button></div>
      </main>
    );
  }
  if (codigo === 'personal') return <Personal ruta={ruta} ir={ir} />;
  if (codigo === 'prevencion') return <Prevencion ruta={ruta} ir={ir} />;
  if (codigo === 'limpieza') return <Limpieza ruta={ruta} ir={ir} />;
  if (codigo === 'almacen') return <Almacen ruta={ruta} ir={ir} />;
  if (codigo === 'coladas') return <Coladas ruta={ruta} ir={ir} />;
  return (
    <main className="contenido estrecho" style={{ ['--area' as string]: m.color }}>
      <h1 className="titulo con-icono"><span className="mosaico-icono"><Icono d={m.icono} /></span>{m.nombre}</h1>
      <div className="vacio">
        <p><b>Este módulo llega en la Fase {m.fase}.</b></p>
        <p>Mientras tanto se sigue usando la app de ahora. Cuando esté listo, se pasarán sus datos y se avisará.</p>
      </div>
    </main>
  );
}
