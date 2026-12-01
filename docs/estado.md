# Estado del proyecto (para empezar una conversación nueva)

Última actualización: 20/11/2026. Léelo junto con `CLAUDE.md`, `README.md` y `docs/traspaso.md`.

## Qué es
App nueva de planta para MAPRI y CIE que sustituye poco a poco a las apps de ahora (repo `portela90/COLADA`:
Coladas, Almacén, Limpieza, Calendario, Toolbox, Hornos, Encargado, Inicio). Núcleo común configurable + módulos
independientes, con roles y permisos por unidad de trabajo y nave. Plan completo: documento de Claude
«Plan de la nueva app de planta (MAPRI y CIE)» (https://claude.ai/artifact/VbendmqKU4KpTRaJRN8RWD).

- Web: https://portela90.github.io/gesti-n-fabrica/
- Supabase: proyecto colada-mapri (`whemhkcrgwyjucpaswrm`), esquema `nucleo` (expuesto en Data API). Las apps de
  ahora siguen en el mismo proyecto (esquema `public`) y en limpieza-cie (`uddejncrjcyyaxjocbpj`).
- Unidades de trabajo (en la BD «empresas»): **Fábrica** (código `mapri`: Coladas, Almacén, Mantenimiento) y
  **Limpieza** (código `cie`: Limpieza, Personal, Prevención). Cristian es superadministrador.

## Fase 0 (cimientos): TERMINADA
- Migraciones 0001–0007 aplicadas en Supabase (0002–0007 las pegó Cristian en el SQL Editor: el control de
  seguridad no deja a Claude aplicar migraciones en el Supabase de verdad; prepárale un .sql para pegar).
- App: entrar (contraseña o enlace), elegir unidad, menú según permisos, «Tengo un problema», errores, versión.
- Configuración: naves, ubicaciones, tipos de máquina/pieza (con estados), máquinas y piezas, almacenes, familias,
  artículos, proveedores, turnos, equipos, trabajadores; Usuarios (función de servidor `invitar` desplegada: alta con
  contraseña temporal, porque el correo gratuito de Supabase solo envía al equipo); Salud de la app (superadmin).
- Copia nocturna cifrada (`.github/workflows/copia-nocturna.yml`, secretos `SUPABASE_DB_URL` y `COPIA_CLAVE` ya
  puestos; primera copia OK: 43 tablas). Ver `docs/copias.md`.
- Datos reales dados de alta: Fábrica → «NAVE 1» (código interno `nave`). Nada más todavía.

## Fase 1 (Personal y Prevención): EN CURSO
Calendario laboral (festivos, cierres, vacaciones, firmas) y Toolbox (charlas, EPIs, formación, firmas mensuales).
Migrar desde limpieza-cie (tablas `cal_dia`, `cal_vac`, `cal_firma`, `prl_*`) con historial completo y comprobar
que cuadra antes de dejar la app vieja en solo consulta.

### 1.1 Calendario laboral (Personal): APLICADO en Supabase el 13/11 (falta dar de alta equipos y trabajadores)
- Migraciones aplicadas por Cristian en el SQL Editor el 13/11 (comprobado: tablas, funciones, permisos e historial):
  - `0008_firma_imagen.sql`: la imagen de la firma (PNG) se guarda en `nucleo.firmas.imagen` (sin Storage).
  - `0009_personal_calendario.sql`: esquema `personal` con `dias` (por equipo), `vacaciones`, `envios` (foto fija
    del calendario + huella sha256; solo se anulan) y la vista `v_envios` (pendiente / firmado / anulado).
    Funciones: `marcar_dias`, `copiar_dias`, `enviar_calendario`, `anular_envio`, `firmar_calendario`.
    Permisos `personal.*` (tarea.ver, calendario.ver/editar, vacaciones.editar, firma.enviar/ver/recoger, historial.ver).
- Después de aplicarlas: añadir `personal` **al final** de «Exposed schemas» (que `public` siga el primero: el primero es
  el de por defecto y las apps viejas dependen de él, ver Avisos) y encender el módulo Personal en Limpieza.
- Subido a `dev` el 13/11 sin aplicar nada en Supabase: mientras no se apliquen 0008–0009 no existen los permisos
  `personal.*`, así que nadie ve el módulo nuevo y nada cambia para nadie.
- Pantallas (`src/personal/`): Mi calendario (ver y firmar con el dedo, conforme o con observaciones), Calendario
  (tocar días y marcarlos, también en el otro equipo; copiar de otro equipo), Vacaciones, Firmas (quién ha firmado,
  enviar a firmar, anular, ver la firma). «Imprimir o PDF» con el diálogo de imprimir del móvil.
  Recuadro de firma reutilizable: `src/componentes/Firma.tsx` (lo usará Prevención).
- Pruebas: `supabase/pruebas/40-personal-calendario.sql` (52) y `pruebas/personal.spec.ts` (5).

### 1.1 bis · Calendarios con nombre y personas (13/11, noche) — APLICADO (0011 y 0012 pegados el 13/11; comprobado)
- Cristian: «hay operarios que tienen calendarios diferentes». Ya no hay un calendario por equipo: `0011_personal_calendarios.sql`
  crea `personal.calendarios` (nombre, año, días de la semana) y `personal.calendario_personas` (**una persona, un calendario
  por año**). `dias` y `envios` van por `calendario_id`. Funciones nuevas: `marcar_dias(p_calendarios, …)`,
  `copiar_dias(p_de, p_a)`, `poner_personas`, `enviar_calendario(p_calendario, p_personas)`.
- Conversión automática de lo que había: un calendario «<equipo> <año>» por equipo y año (origen `equipo:<código>`) con la
  gente del equipo. Probado con datos como los reales: mismos días y el envío firmado sigue firmado (misma huella).
- Pantallas: elegir año y calendario; «+ Nuevo calendario» (nombre, días de la semana, copiar días de otro, para quién:
  todos o algunos; avisa si alguien se cambia de calendario); «Para N personas · cambiar»; borrar si no se ha enviado.
- Pruebas: 61 de base de datos (40-personal-calendario) y 7 de pantallas de Personal.

### 1.1 ter · Horas anuales que tienen que cuadrar (13/11, noche) — APLICADO; los 4 calendarios convertidos están aún sin horas
- Decidido por Cristian: horas al año del calendario y, a quien sea distinto, las suyas (`calendario_personas.horas_anuales`);
  horas de un día normal por día de la semana (`calendarios.horas_dia`, [dom..sáb]); intensiva, especial y «trabaja»
  con sus horas (`dias.horas`); festivos, cierres, descansos y **vacaciones restan**; **no se envía a firmar si a alguien
  no le cuadra al 100 %** (`enviar_calendario` da `NO_CUADRA: nombres` o `SIN_HORAS: nombres`).
- `0012_personal_horas.sql`: `horas_personas(calendario)` = por persona: objetivo, horas que salen y días de vacaciones.
  La foto firmada lleva `horas_anuales` y `horas`.
- Pantallas: horas por día de la semana y horas al año en el formulario del calendario; cuadro «Horas del año» (cuadra /
  faltan / sobran, «Otras horas» por persona); al marcar intensiva, especial o trabaja se ponen las horas del día.
- Pruebas: 70 de base de datos (cuenta exacta de un año de ejemplo) y 9 de pantallas de Personal.

### 1.1 cuater · Calendario por operario (13/11, noche) — APLICADO (0013 pegado el 13/11; comprobado)
- Cristian: «seleccionar un operario (o varios), meterle sus horas anuales, ir marcando los días y poniendo las horas de
  cada día hasta completar el calendario y darle a guardar». La pestaña **Calendario** es ahora una lista de operarios
  (con su calendario y si le cuadran las horas); se toca uno o se marcan varios → editor (`src/personal/PorOperario.tsx`).
- Editor: horas al año, nombre, **contador fijo arriba** (cuadra / faltan / sobran; por persona si sus vacaciones difieren),
  tocar días → poner horas / festivo / vacaciones / quitar; «Rellenar por días de la semana»; «Borrar todo»; **Guardar**
  manda todo junto. Si los elegidos comparten calendario (y solo ellos), se cambia ese; si no, uno nuevo partiendo del
  calendario del primero (se convierte a horas por día).
- `0013_personal_guardar_calendario.sql`: `guardar_calendario(empresa, año, calendario|null, nombre, horas al año, personas,
  días jsonb, vacaciones nuevas jsonb)`, todo o nada; los días de trabajo se guardan como «trabaja» con horas; quita
  calendarios del año que se quedan sin nadie y sin envíos. Vacaciones y Firmas siguen eligiendo calendario; en Firmas
  está el cuadro «Horas del año».
- Pruebas: `45-calendario-operario.sql` (12) y 4 de pantallas nuevas.
- Cambio pedido por Cristian (13/11, 23:54): **tocar un día suma al momento** («pincel»): arriba se elige qué se pone al
  tocar (unas horas, Festivo o Vacaciones); tocar otra vez lo quita; el contador se recalcula en cada toque. Ya no hay
  «elegir días y luego Poner horas». Las vacaciones nuevas se ponen solo a quien aún no las tenía ese día.

### Lo siguiente de la Fase 1, en orden
1. ~~Dar de alta Limpieza de verdad~~ HECHO 13/11: equipos «Semana» (`semana`) y «Fin de semana» (`finde`) y 13
   trabajadores con el **mismo id** que en limpieza-cie (2 de baja; sin las fichas de prueba; sin teléfonos ni DNI, que
   llegan con Prevención). Ahmed El Hait estaba en los dos equipos: puesto en Semana. Usuario de Cristian enlazado a su ficha.
2. **Entrar con nombre y PIN** (operarios): se hace antes del cambio, para que Cristian lo pruebe; no se da a nadie hasta el día del cambio.
3. ~~Traer los datos del calendario~~ HECHO 13/11: 53 días (`cal_dia`) y 35 vacaciones (`cal_vac`, mismo id) con `origen`;
   `cal_firma` vacía. **Comprobado: idénticos** (misma huella md5 en los dos proyectos, día a día y vacación a vacación).
   La app vieja sigue en uso hasta tener el PIN: antes de dejarla en solo consulta, volver a comparar y traer lo que
   haya cambiado allí. En la vieja: el 12/10/2026 está en `festivos` pero no en `cal_dia` (no se trajo); Ahmed tiene
   dos vacaciones solapadas en verano de 2026 (se trajeron tal cual).
4. **Prevención** (Toolbox). 1.ª parte **aplicada en Supabase el 13/11** (0010 + 6 prendas de Limpieza; `prevencion`
   expuesto con `public` el primero, comprobado):
   - `0010_prevencion.sql`: esquema `prevencion` con `fichas` (DNI, puesto, alta/baja y motivo, contacto, idioma,
     tallas; sin datos de salud), `prendas`, `charlas` (contenido de cada mes), `sesiones` (fecha, lugar, formador,
     previstos, enviada, cerrada), `asistencias` (nombre y puesto al firmar; la firma en `nucleo.firmas`, documento
     «charla»; solo se anulan). Funciones `enviar_charla`, `firmar_charla`, `anular_asistencia`, `cerrar_sesion`.
     Permisos `prevencion.*`; **el encargado y solo lectura ya no tienen `prevencion.*.ver`** (no ven las fichas).
   - Pantallas (`src/prevencion/`): Mis charlas (leer y firmar), Charlas (12 meses; contenido con imagen, sesión,
     enviar, firmas, recoger firma, anular, cerrar/reabrir, hoja para imprimir), Fichas, Prendas con talla.
     Datos por defecto de la sesión (lugar, duración, formador) en `nucleo.ajustes` (módulo prevencion).
   - Pruebas: `supabase/pruebas/50-prevencion.sql` (39) y `pruebas/prevencion.spec.ts` (6).
   - Reconocimiento médico: NO se ha pasado (en la app vieja está escondido hasta que prevención lo autorice).
   - **PDF oficial del Toolbox (SH-CORP-FO-IB-031)** hecho (14/11): `src/prevencion/pdfToolbox.ts`, copia de
     `construirPDF` de la app vieja con jsPDF (se carga solo al usarlo); logo e iconos del pie en `public/prevencion/`.
     Los 5 PDF oficiales (F40R304, FO-014, FO-018, FO-072, FP-022) copiados tal cual a `public/prevencion/plantillas/`
     para los siguientes pasos (decidido por Cristian: los de la app vieja, sin cambios).
   - **Envío a prevención** (14/11): con el mes cerrado, «Enviar desde mi correo» (compartir en el móvil / mailto en el
     ordenador, con el PDF y el texto) y «Ya lo he enviado» → `prevencion.apuntar_envio` (`0014_prevencion_envio.sql`, APLICADO 14/11:
     `sesiones.prev_enviado_en/prev_destino/prev_por`; se puede apuntar con la sesión cerrada). En «Datos por defecto»:
     correo y nombre del técnico, empresa y **firma del formador** (sale en el PDF). El envío **automático** (Gmail
     desde el servidor, como la app vieja) queda para cuando Cristian ponga la cuenta de envío como secreto en Supabase.
   - **Auditoría** (14/11, pedido por Cristian: lo firmado tiene que quedar en la ficha del trabajador):
     en Fichas → trabajador → «Documentos firmados» (todas sus firmas, también anuladas, y el PDF oficial de cada una
     con el documento del técnico detrás; sigue ahí aunque se dé de baja). `0016_prevencion_auditoria.sql`
     (APLICADO 14/11, comprobado): una charla que ya ha firmado alguien no se puede cambiar (YA_FIRMADA; hay que anular
     antes las firmas) y los PDF del técnico no se pueden cambiar ni borrar. Lo siguiente (paso 5): expediente PDF
     completo del trabajador de una vez.
   - **Charlas de 2026 traídas de la app vieja** (14/11, metidas por Claude con el «sí» de Cristian): 10 meses (sin junio
     ni agosto) en `prevencion.charlas` de la unidad `cie`, con texto e imagen (md5 comprobado igual que el original).
   - **Documentos del técnico** (14/11, pedido por Cristian: «que solo suba yo los documentos a la app», cada año sin
     programar): `0015_prevencion_documentos.sql` (APLICADO 14/11): almacén de archivos (bucket privado
     `prevencion`, solo PDF, 20 MB; ruta `<unidad>/charlas/<año>-<mes>-<marca>.pdf`, cada subida es un archivo nuevo),
     permisos en `storage.objects` (ver: su unidad; subir/cambiar/borrar: `prevencion.charla.editar`),
     `charlas.documento_ruta/nombre/sha256`, el compromiso ya no es obligatorio si hay PDF, y la huella de la charla
     incluye el sha256 del PDF. En pantalla: «Subir documentos del año» (varios PDF a la vez, reconoce el mes por el
     nombre y se puede corregir), y en cada mes «Subir el PDF del técnico». El trabajador lo abre antes de firmar.
     El PDF oficial y el envío a prevención llevan detrás el PDF del técnico (pdf-lib). Código en `src/prevencion/documentos.ts`.
   - **Entrega de EPI (FO-014) + tallas** (14/11, paso 2): `0017_prevencion_entregas.sql` (APLICADO 14/11, comprobado):
     tabla `prevencion.documentos` (genérica: tipo epi y luego epi_col, info, autoriz, botiquin), firmada no cambia ni
     se borra (solo se anula, con `firma.anular`), la firma solo con `firmar_documento` (el trabajador si se le ha
     enviado, o quien tenga `firma.recoger`), `enviar_documentos`, `anular_documento`; permisos
     `prevencion.documento.ver/editar` (encargado: los dos; solo lectura: ver). Tallas: `fichas.tallas_propuestas` +
     `proponer_tallas` (el trabajador propone; en su ficha se aceptan o rechazan). En pantalla: pestaña «Entregas de
     EPI» (nueva entrega para varios a la vez, equipos de la hoja oficial con unidades, categorías y motivo, ropa con
     las prendas de la unidad; enviar, firmar aquí, anular, PDF oficial y PDF de todas). El trabajador ve en «Mis
     charlas» lo que tiene por firmar y «Mis tallas». PDF: `src/prevencion/epi.ts` (mismas posiciones que la app
     vieja sobre la plantilla). En «Datos por defecto», el sello de la empresa (foto, sin fondo blanco).
   - **Formación en el puesto (F40R304) y entrega de información (FP-022)** (14/11, paso 3):
     `0018_prevencion_formacion.sql` (APLICADO 14/11, comprobado): tipo `formacion` en `prevencion.documentos` y columna
     `evaluacion` (evaluación de la eficacia, se apunta ya firmada; no entra en la huella). La pestaña «Entregas de
     EPI» pasa a llamarse «Documentos», con EPI / Formación / Información arriba. Textos del reverso del F40R304
     copiados de la app vieja (`src/prevencion/formacion.ts`), FP-022 en `src/prevencion/info.ts`. En «Datos por
     defecto»: dirección de servicio, enlace a la información y firma del responsable de centro.
   - **Arreglo 14/11**: `tsc -b` sin `noEmit` había dejado archivos .js compilados junto a los .tsx (y
     vite.config.js), y se subieron en dos commits. Vite coge el .js antes que el .tsx, así que podían quedar
     pantallas viejas. Borrados, `noEmit` en tsconfig y en .gitignore.
   - **EPI de altura (FO-072), revisión del botiquín (FO-018) y autorización de maquinaria** (14/11, paso 4):
     `0019_prevencion_botiquin.sql` (APLICADO 14/11, comprobado). Van en `prevencion.documentos` (tipos epi_col,
     botiquin, autoriz). El botiquín no es de ningún trabajador: las firmas de quien revisa y quien supervisa van
     en `datos` (más sitio: 400 KB) y `cerrar_botiquin` lo cierra; cerrado = como firmado (no cambia, solo se anula).
     En «Documentos» ahora se elige el tipo en una lista. PDF: `epiAltura.ts` (hasta 4 entregas del mismo
     trabajador por hoja), `botiquin.ts`, `autorizacion.ts` (sin plantilla, como la app vieja). Próxima revisión
     del botiquín = 3 meses. En «Datos por defecto»: quién supervisa el botiquín.
   - **Cursos y certificados + expediente PRL** (14/11, paso 5): `0020_prevencion_cursos.sql` (APLICADO 14/11,
     comprobado): tabla `prevencion.cursos` (tipo, entidad, fecha, horas, caduca, notas, archivos = fotos/PDF en el
     almacén `<unidad>/cursos/<curso>/`). Son datos del trabajador: los ve quien ve fichas y el propio trabajador
     los suyos (el encargado no); los apunta quien edita fichas. El almacén acepta ahora JPEG y PNG, y la carpeta
     cursos tiene sus reglas (charlas igual que antes; fuera de las dos no se sube nada). En la ficha:
     «Cursos y certificados» (caducado / caduca pronto a 60 días, también en la lista de fichas) y botón
     «Expediente PRL (PDF)»: portada con datos, tablas de EPI, formación y cursos e historial, y detrás todos los
     PDF oficiales firmados y los certificados (`src/prevencion/cursos.tsx`).
   - **Mejoras tras las pruebas de Cristian (14/11)**: en Personal → Calendario cada operario dice si su calendario
     está «Cuadra · sin enviar», «Enviado, sin firmar» o «Firmado», y el que cuadra se envía desde la misma lista
     (uno o varios marcados). En Configuración → Usuarios se ve con qué trabajador está enlazado cada usuario y se
     puede enlazar o cambiar («Enlazar con su ficha»); sin enlace no le sale nada para firmar. Sin migración.
   - **Incidente 14/11 (14:41)**: en «Para 7 personas · cambiar» de «Semana 2026» se dejó solo a «pruebas» y luego se
     guardó su calendario encima: los 7 operarios de semana se quedaron sin calendario y sus 12 días especiales se
     cambiaron. Arreglo de datos preparado en `/home/claude/sql/restaurar_semana_2026.sql` (ensayado con rollback:
     Semana 2026 = 12 días y 7 personas; el de «pruebas» pasa a «pruebas 2026» con su firma). APLICADO 14/11 con el «sí» de Cristian y comprobado.
     En la app: quitar gente de un calendario ahora avisa con sus nombres.
   - Orden decidido por Cristian (14/11) para lo que falta: ~~2) Entrega de EPI (FO-014) unida a las tallas~~ hecho;
     ~~3) Formación en el puesto (F40R304) y entrega de información (FP-022)~~ hecho; ~~4) EPI de altura (FO-072), botiquín (FO-018)
     y autorización de maquinaria~~ hecho; ~~5) certificados de cursos y expediente PRL en PDF~~ hecho. **Prevención completa** (falta traer los datos el día del cambio).
   - Datos de la app vieja (`prl_*`): se traen el día del cambio, con las firmas (son imágenes: mejor de proyecto a
     proyecto que pegando SQL).
5. **Decidido 13/11: los operarios cambian de app UNA sola vez**, cuando la app nueva tenga Personal, Prevención y
   Limpieza. Hasta entonces siguen con las apps viejas; ese día se vuelven a traer y comparar los datos y se les da el
   código de alta a todos. Las apps viejas quedan en solo consulta.

## Fase 2 (Limpieza): EN CURSO
Plan por pantallas y roles acordado con Cristian el 14/11 (documento «Fase 2 · Limpieza: pantallas por rol» en Claude).
Decidido: «Encargado hornos» es un encargado (una persona, sale con el puesto) que reparte a Juan José y Freddy;
no hay más encargados que ese y Abdoul kader (fin de semana); el encargado crea trabajos sueltos y reparte;
«pedir quedarse» lo acepta siempre el administrador; el operario solo ve quién comparte su mismo trabajo; se fichan
también las pausas; sin modo sencillo; nadie con solo lectura por ahora.

### 2.1 Base: tareas y checklists (14/11) — APLICADO 14/11 (0021, `limpieza` expuesto con `public` el primero y copia de datos; comprobado)
- `0021_limpieza_base.sql`: esquema `limpieza` con `tareas` (fijas: días, equipo, turno, quién / todo el equipo;
  habituales: grupo, solo para; las dos: máquina, zona, sitio, minutos, artículo y cantidad para la fase 3) y
  `plantillas` (checklists «del encargado» o «al terminar trabajos», con códigos de máquina tipo `F*`, palabras que
  excluyen y tareas habituales; puntos bien/mal o número con mínimo y foto si está mal). No se borra: se da de baja.
  Permisos `limpieza.plan.ver` (encargado y solo lectura, por `limpieza.*.ver`) y `limpieza.plan.editar` (administrador).
  El operario no las ve: cada trabajo llevará su copia de la checklist.
- Naves, zonas y máquinas son del núcleo (Configuración). Las inyectoras de la unidad Limpieza son una copia de las
  de la fábrica (como hoy, que están en otro proyecto).
- Pantalla `src/limpieza/Limpieza.tsx`: pestañas Tareas (Fijas / Habituales) y Checklists, con «Sale en: F4, F10…».
- Pruebas: `supabase/pruebas/60-limpieza-base.sql` (24) y `pruebas/limpieza.spec.ts` (6).
- Copia de la app vieja preparada en `/home/claude/sql/limpieza_base_datos.sql` (generada por `gen_limpieza.py`;
  ensayada dos veces en una base de usar y tirar, la segunda no repite nada): 2 naves, 3 turnos (Partido, Refuerzo,
  Tarde, sin horas), 72 máquinas (30 inyectoras, 33 hornos `H-Fxx`, M3–M11 como centros de mecanizado), 12 zonas,
  16 fijas, 19 habituales y 9 checklists (5 de `enc_check_punto` y 4 de los puntos de cada horno o inyectora).
  En la vieja, «F30» estaba como horno sin puntos: se trae como inyectora. Los artículos de almacén de las
  habituales (`alm_art`) no se traen todavía (fase 3); los consumos siguen saliendo de la app vieja.
- Orden para aplicarlo: 1) pegar 0021; 2) añadir `limpieza` a Exposed schemas (con `public` el primero, en un solo
  guardado); 3) pegar la copia de datos; 4) subir la app.

### 2.2 Horas del día y Mis horas (14/11) — APLICADO 15/11 (0022 y copia de horas; comprobado)
Decidido por Cristian (14/11): de momento las horas del mes = calendario + faltas y extras, con las mismas reglas
que «Horas del día» y el Excel mensual de la app vieja (35 h o las de contrato a la semana, bolsa, festivos). El
fichaje con pausas, más adelante. Y cada trabajador lleva en su ficha su jornada, sus horas de contrato y su horario.
- `0022_personal_horas_dia.sql`: `nucleo.personas.horas_semana`; el horario de la ficha (ya venía de la app vieja con
  los días por su nombre: `{"lunes": [["08:00","13:00"],["14:00","16:00"]]}`) se comprueba (`nucleo.horario_valido`);
  `nucleo.horas_horario`. Tabla `personal.horas_dia` (trabajadas, fuera de presupuesto, extra a mano, falta, motivo
  obligatorio con fuera o extra). `personal.horas_dias(unidad, desde, hasta, persona)`: lo que le toca a cada uno cada
  día (su horario; festivo, cierre y descanso 0 h; intensiva, especial y «trabaja» sus horas; vacaciones = falta) y lo
  que vale. `personal.guardar_horas_dia`. Permiso `personal.horas.editar` (solo el administrador; a propósito no
  acaba en .ver ni .apuntar para que encargado y operario no vean las de los demás).
- Bolsa en la app (`src/personal/horas.ts`, copia de `horasMesExcel` de la vieja). Desde cuándo cuenta: ajuste
  `bolsa_inicio` (Personal) = 5/10/2026. Supuesto mío: los días del calendario sin trabajar (festivo, cierre y
  descanso) no restan de la bolsa, como el festivo en la vieja.
- Pantallas: Personal → «Horas» (administrador: Horas del día y Horas del mes con Excel y detalle) y «Mis horas»
  (cada trabajador). Configuración → Trabajadores: horas de contrato y horario («8-13, 14-16»).
- Pruebas: `supabase/pruebas/42-personal-horas-dia.sql` (30) y `pruebas/horas.spec.ts` (11, 6 del cálculo).
- Copia preparada en `/home/claude/sql/horas_datos.sql` (`gen_horas.py`): horas de contrato de 10 personas, 38 días
  con algo distinto (3 con horas fuera sin motivo en la vieja → «(sin motivo en la app vieja)») y la bolsa desde
  el 5/10/2026. Las 316 jornadas de vacaciones de `horas_dia` ya están todas en `personal.vacaciones`.
- **Comparado 15/11** (del 1/10 al 14/11, día a día y persona a persona: horas, extra, fuera y falta): los 9 trabajadores
  de las dos apps salen idénticos (misma huella md5) tras añadir el festivo del 12/10 (Fiesta Nacional), que no se
  había traído, a «Semana 2026» y «Fin de semana 2026» (con el «sí» de Cristian). En la nueva salen además
  Cristian Portela (decidido 15/11: sus horas sí cuentan; su ficha aún sin jornada ni horas de contrato), «pruebas»
  (se borra el día del cambio), y Abdelila y Hicham hasta su baja (en la vieja no salen por estar inactivos).

### 2.3 Mi día y Trabajo abierto del operario (15/11) — APLICADO 15/11 (0024, comprobado)
Decidido por Cristian (15/11): sin cobertura «a veces, en algún rincón» → se guarda lo básico en el móvil (empezar,
pausar, seguir, terminar, checklist, fotos y aviso) y se manda solo; tiempo igual que la vieja (Empezar/Terminar, si
no, «¿Cuánto has tardado?», nunca menos de lo previsto); fotos como ahora (obligatoria si un punto con «foto si está
mal» está mal); las fijas son de su día y lo creado a mano sigue hasta que se haga.
- `0024_limpieza_trabajos.sql`: `limpieza.trabajos` (sin insert/update directos: todo por funciones). `generar_dia`
  (saca las fijas del día una sola vez), `mi_dia`, `puntos` (checklist que toca), `empezar`/`pausar`/`seguir`/
  `terminar` (con «cuándo» del móvil, de hasta 2 días atrás; repetido = sin efecto o YA_HECHO), `poner_foto`,
  `avisar_problema` (queda en el trabajo; las incidencias, parte 6), `habituales_para_mi`, `crear_trabajo`.
  `limpieza.encaja` = `_check_casa` de la vieja (por el nombre del trabajo y el código de su máquina); la vista previa
  de Checklists usa ahora las mismas reglas. Permisos `limpieza.trabajo.ver/apuntar/corregir` (operario: los suyos =
  está en él, es de todo su equipo o lo creó él). Cubo `limpieza` (fotos, `<unidad>/trabajos/<trabajo>/…`).
- Pantalla: Limpieza → «Mi día» (`src/limpieza/MiDia.tsx`) y cola sin red en IndexedDB (`src/limpieza/cola.ts`).
- Pruebas: `supabase/pruebas/65-limpieza-trabajos.sql` (45) y `pruebas/midia.spec.ts` (6, una sin red).
- Sin datos que traer. Los festivos no paran las fijas (Limpieza no puede leer el calendario de Personal): ese día
  salen y, si nadie las hace, se quedan sin hacer.
- Los operarios aún no pueden entrar (falta el PIN): se prueba con el usuario «pruebas».

### 2.4 Hoy del equipo y repartir (15/11, primera pieza de la parte 4) — APLICADO 15/11 (0025, comprobado)
Pedido por Cristian: cambiar a quién le toca un trabajo que ya ha salido hoy.
- `0025_limpieza_repartir.sql`: permiso `limpieza.trabajo.repartir` (también al encargado de partida);
  `limpieza.repartir` (personas o todo un equipo; solo ese trabajo, no la tarea fija; lo hecho no se reparte);
  `crear_trabajo` con `p_para` (para otros hace falta repartir; sin ficha, tampoco).
- Pantalla: Limpieza → «Hoy del equipo» (`src/limpieza/Hoy.tsx`): trabajos del día por persona (sin asignar primero),
  «Cambiar a quién le toca», «+ Trabajo» con «Para quién». Listas comunes en `src/limpieza/listas.ts`.
- Pruebas: `supabase/pruebas/66-limpieza-repartir.sql` (12) y `pruebas/hoy.spec.ts` (4).
- De momento el encargado reparte entre todos (lo de «Encargado hornos solo su equipo», más adelante).
- Falta de la parte 4: plan de la semana, limpieza de inyectoras por semana, faltas y sustituciones, reparto automático.

### 2.5 Faltas, sustitutos, reparto automático y plan de la semana (15/11, resto de la parte 4) — APLICADO 15/11 (0026, 0027 y datos, comprobado)
Decidido por Cristian: si falta y hay sustituto, se lo lleva el sustituto; si no, «Sin asignar». Reparto solo cada mañana.
Grupos por persona (hornos). Plan de la semana igual que la vieja. «+ Trabajo» con máquina.
- `0026_nucleo_ausencias.sql`: `nucleo.ausencias` (copia de personal.vacaciones y de las faltas de horas_dia, por disparadores),
  `nucleo.ausencia(persona, fecha)`.
- `0027_limpieza_reparto.sql`: `limpieza.personas` (en_reparto, grupos), `limpieza.sustituciones`, `limpieza.repartos`,
  `trabajos.asignados_orig` y `aviso_reparto`; `generar_dia` quita a los que faltan (sustituto o sin asignar) y la primera vez
  de hoy reparte lo que queda (con horario, sin faltar, por minutos; grupo → solo quien lo tenga); `repartir_lo_que_queda`;
  `semana(p_empresa, p_lunes)`; `repartir` borra el aviso.
- Datos de partida: `/home/claude/sql/reparto_datos.sql` (grupo «hornos» en las fijas de horno/escoria; 9 personas en el reparto, Juan José con hornos).
- Pantallas: `src/limpieza/Reparto.tsx` (Sustitutos, PersonasReparto, Semana); pestañas «Semana» y «Personas»; en «Hoy del equipo»
  «Repartir lo que queda» y «Faltas y sustitutos»; aviso del reparto en cada fila; máquina en «+ Trabajo».
- Pruebas: `67-limpieza-reparto.sql` (26) y `pruebas/reparto.spec.ts` (6). El simulador distingue «esquema.tabla».
- Pendiente: el encargado de hornos solo con su equipo; festivos (Limpieza no lee Personal: podría ir también a nucleo).

### 2.6 Festivos y responsables con su equipo (15/11, cierre de la parte 4) — APLICADO 15/11 (0028 y datos, comprobado)
- `0028_limpieza_festivos_responsables.sql`: motivo «festivo» en `nucleo.ausencias` (Personal copia festivo/cierre/descanso de cada
  calendario a su gente, con disparadores en personal.dias y calendario_personas); `limpieza._fija_sale` (una fija no sale si toda su
  gente tiene festivo); `limpieza.responsables` + `mi_equipo` + `_de_mi_equipo` (el responsable solo ve/reparte lo de su equipo y los
  sin asignar de sus grupos; puede soltar; no reparte lo que queda ni ve sustitutos); `repartir` permite dejar sin asignar.
- Datos: `/home/claude/sql/responsables_datos.sql` (Encargado hornos → Juan José y Freddy).
- Pantallas: «Dejar sin asignar», Hoy limitado al equipo, Personas → «Es responsable de un equipo», «Festivo» en la Semana.
- Pruebas: `68-limpieza-festivos-responsables.sql` (23) y 2 más en `pruebas/reparto.spec.ts`.

### 2.7 Fin de semana (15/11, parte 5) — APLICADO 15/11 (0029, comprobado)
Decidido por Cristian: al subir el Excel elige qué hacer con los sin persona (reparto automático, para el encargado, todo el equipo);
solo él sube el Excel; instrucciones («traspasos») y checklist del encargado igual que la vieja.
- `0029_limpieza_finde.sql`: permiso `limpieza.excel.editar`; trabajos `no_repartir`, `urgente`, `grupo`; disparador `soltar`
  (soltar a mano → no_repartir); el reparto de la mañana no toca los no_repartir, el botón sí; `importar` (sin repetidos, días de hoy a +14,
  creado_por vacío), `cambiar_dia`; `instrucciones` (+ `instruccion_leida`; al cambiarlas vuelven a sin leer); `revisiones`
  (+ `puntos_encargado`, `guardar_revision`; enviada = no se cambia salvo plan.editar); fotos en `<empresa>/revisiones/<fecha>/`.
  `es_mio`: crear para otro ya no lo hace tuyo.
- Pantallas: pestaña «Fin de semana» (`src/limpieza/Finde.tsx`), lectura del Excel en `src/limpieza/excel.ts` (librería `read-excel-file`, solo .xlsx);
  aviso «Tienes instrucciones nuevas» para el encargado.
- Pruebas: `69-limpieza-finde.sql` (31) y `pruebas/finde.spec.ts` (6, con `pruebas/datos/finde-inventado.xlsx`).
- Pendiente: el responsable de un equipo (Encargado hornos) ve la pestaña pero no la checklist ni las instrucciones; avisos al móvil (parte 6).

### 2.8 Incidencias, problemas repetidos, tablón y bandeja de notificaciones (16/11, parte 6) — APLICADO 16/11 (0030 y datos, comprobado)
Decidido por Cristian: incidencias automáticas (Hay un problema, puntos Mal de checklists de trabajos y del encargado); solo él las gestiona;
problemas repetidos igual que la vieja; al móvil: incidencias a él, trabajos al operario, instrucciones/checklist del encargado, tablón a todos.
- `0030_incidencias_avisos.sql`: núcleo `usuarios_con_permiso`, `usuarios_de_personas`, `notificaciones` + `notificar` + `marcar_leidas`,
  `avisos` (tablón, permiso `nucleo.aviso.editar`); Limpieza `temas` (+ `_tema`, `_clave_lugar`), `incidencias` + `incidencia_notas`
  (+ `crear_incidencia`, `incidencia_estado`, `incidencia_nota`, permiso `limpieza.incidencia.editar`), `problemas` + `casos` + `problema_notas`
  (+ `problema_estado`, `problema_quitar`, `problemas_lista`); disparadores que crean incidencias, casos y notificaciones; fotos en `<empresa>/incidencias/<id>/`.
- Datos: `/home/claude/sql/incidencias_datos.sql` (5 temas de la vieja y la incidencia abierta de la Karcher).
- Pantallas: pestaña «Incidencias» (`src/limpieza/Incidencias.tsx`), tablón y «Te ha llegado» en Inicio (`src/nucleo/Tablon.tsx`), tablón arriba de Limpieza.
- Pruebas: `70-incidencias-avisos.sql` (36) y `pruebas/incidencias.spec.ts` (6).
- Falta: mandar la bandeja al móvil (función de Supabase + claves; con el «sí» de Cristian).

### 2.9 Avisos al móvil (16/11, parte 6) — APLICADO 16/11 (0031, función «avisos» v2 instalada sin JWT, claves creadas; probado en iPhone: llega)
Con el «sí» de Cristian (instalar la función «avisos» en colada-mapri cuando pegue la migración).
- `0031_avisos_movil.sql`: `nucleo.suscripciones` (+ `guardar_suscripcion`, `quitar_suscripcion`), claves en Vault (`push_secreto` y `push_url`
  los crea la migración; `push_publica`/`push_privada` los crea la función la primera vez), `clave_push` (si no hay, pide a la función que las cree),
  `_push_config/_push_guardar_claves/_push_pendientes/_push_resultado` (solo servicio y con la contraseña), disparador por sentencia en
  `nucleo.notificaciones` que llama a la función con pg_net si algún avisado tiene móvil, y pg_cron `avisos-al-movil` cada 5 min de reintento.
- Función `supabase/functions/avisos` (Deno, web-push 3.6.7; sin JWT: la protege la contraseña del Vault). Probada en Deno: claves y cifrado.
- App: `public/sw-avisos.js` (push y clic), `vite.config.ts` importScripts, «Avisos en este móvil» en Inicio (`src/nucleo/AvisosMovil.tsx`).
- v2: el contacto VAPID es la dirección de la app (Apple rechaza con 403 los inventados).
- ~~Pendiente: `_push_resultado` no borra `envio_error` cuando un reintento sale bien~~: arreglado en la 0032.
- Pruebas: `71-avisos-movil.sql` (17) y 2 en `pruebas/incidencias.spec.ts`. La imitación de Supabase tiene Vault, pg_net y pg_cron de mentira.

### 2.10 Resumen e informes (20/11, parte 7, trozo 1 de 4) — APLICADO 20/11 (0032 pegada por Cristian; comprobado: permisos, funciones, reloj de los lunes, arreglo de avisos e informe con datos reales)
Estudiada la app vieja (informe semanal PDF + Excel, informe por operario, «Por persona», «Cuánto tarda cada trabajo»,
costes, pestaña «Investigar»). Decidido por Cristian (20/11):
- Entra en la parte 7: informe semanal, informe por operario, resumen en pantalla e **Investigar entera** (saturación y pasar
  trabajos, tiempos con «Aplicar», problemas y sitios, «Pregúntale»). **Costes: más adelante.** Las horas del mes ya estaban (2.2).
- **Investigar personas** (días de baja, días y horas trabajadas…) va en **Personal**, no en Limpieza.
- Orden: 1) informes (este trozo); 2) Investigar de Limpieza; 3) Investigar personas en Personal; 4) «Pregúntale».
- Para no saturar: **una sola pestaña «Resumen»** en Limpieza con botones «En pantalla» e «Informes» (e «Investigar» cuando llegue).
- Informe semanal **igual que la vieja + aviso cada lunes a las 9:00** (hora de Madrid) al administrador.
- Informe por operario: lo de la vieja + **tiempo real** + **horas con detalle** (días y horas trabajadas, entre semana / fin de
  semana, extra, fuera de presupuesto, por sustitución, faltas, día a día). **PDF + Excel.**
- Resumen en pantalla: 7 días, 30 días o **entre fechas**.
- Quién lo ve: administrador todo; **encargados sin horas**; el Encargado hornos solo su equipo (`limpieza.responsables`);
  el resto de encargados (el de fin de semana) **los trabajos del equipo de su ficha**.
- `0032_limpieza_informes.sql`: permisos `limpieza.informe.ver` (el encargado lo coge por `limpieza.*.ver`) y `limpieza.informe.todo`
  (solo el administrador, por `*`); `limpieza.informe(empresa, desde, hasta)` (como mucho 400 días) devuelve los trabajos que le
  tocan a quien pregunta con los nombres puestos y su gente; `limpieza._aviso_informe_semanal` + pg_cron `informe-limpieza-lunes`
  (`0 7,8 * * 1` UTC y solo avisa si en Madrid son las 9; una vez por semana; solo si hubo trabajos; ruta
  `/m/limpieza/resumen/informes/<lunes>`); **arreglo de `nucleo._push_resultado`** (un reintento que sale bien borra el error).
- Pantalla: `src/limpieza/Resumen.tsx`; cuentas en `src/limpieza/informe.ts`; PDF y Excel en `src/limpieza/pdfInforme.ts` (se carga
  solo al sacar un informe). Librerías nuevas (MIT): `jspdf-autotable` 5.0.9 (tablas del PDF) y `write-excel-file` 4.1.1 (.xlsx con hojas).
- Diferencias con la vieja: en la nueva no hay «no se pudo hacer»: sale **«Con problema»** (el operario pulsó «Hay un problema») y
  «Sin hacer». Incidencias y problemas repetidos solo en el informe del administrador. Horas solo si la unidad tiene Personal y quien
  lo saca tiene `personal.horas.editar`; «por sustitución» = horas por encima de su horario hasta las del que falta (como la vieja).
- Pruebas: `supabase/pruebas/72-limpieza-informes.sql` (25) y `pruebas/resumen.spec.ts` (7; descargan el PDF y el Excel y miran dentro).
- Sin datos que traer. No hace falta tocar «Exposed schemas» (`limpieza` ya está).

### 2.11 Investigar (21/11, parte 7, trozo 2 de 4) — APLICADO 21/11 (0033 pegada por Cristian; comprobado: funciones, permisos e Investigar con datos reales)
Decidido por Cristian (21/11): igual que la pestaña «Investigar» de la app vieja (`07e`, `07g` de COLADA), con estos cambios:
- **Solo el administrador** (permiso `limpieza.informe.todo`): tercer botón «Investigar» dentro de «Resumen».
- **Problemas con los temas** de la parte 6 (`limpieza.temas`), no con las 7 categorías fijas de la vieja; sitio = máquina o zona
  (`limpieza._clave_lugar`, la misma regla que los problemas repetidos). Las tareas fijas no cuentan como problema.
- **«Pasar» igual que la vieja**: cambia la tarea fija desde hoy y sus trabajos pendientes (lo hecho no). Candidatos: mismo equipo,
  con horario todos los días de la tarea y sin pasar del límite (la ficha no tiene turno, así que no se mira el turno).
- **Tiempos igual que la vieja**: propuesto = (5 × previsto + n × real) / (5 + n), con la mediana de las últimas 20 veces sin las
  que pasan del triple; «Aplicar» y «Aplicar todos».
- **85 % y 30 min se pueden cambiar** («Cambiar» en Investigar): ajustes `investigar_limite` e `investigar_hueco` (módulo limpieza).
- Si la unidad no tiene Personal, la jornada sale del horario de cada ficha.
- `0033_limpieza_investigar.sql`: `limpieza.investigar(empresa, desde, hasta)` (= informe + problemas con tema y sitio + tareas +
  horas de horario por día de la semana), `limpieza.pasar_tarea(tarea, de, a)` y `limpieza.poner_tiempos(empresa, items)` (todo o nada).
- Pantalla `src/limpieza/Investigar.tsx` (se descarga al abrirla), cuentas en `src/limpieza/investigar.ts`, PDF y Excel en
  `src/limpieza/pdfInvestigar.ts` (informe completo, ficha de un sitio y lista de un trabajo).
- Pruebas: `supabase/pruebas/73-limpieza-investigar.sql` (23) y `pruebas/investigar.spec.ts` (6).

### 2.12 Investigar personas (21/11, parte 7, trozo 3 de 4) — PUBLICADO 21/11 (sin migración)
Decidido por Cristian (21/11): en **Personal → Horas**, tercer botón «Investigar» (no una pestaña más), **solo quien edita horas**.
- Tres vistas con un periodo (este mes, mes pasado, 3 meses, este año o entre fechas; solo días ya pasados, hasta ayer):
  **Una persona** (días y horas trabajadas entre semana / sábados / domingos / festivos y previstas; bajas, vacaciones, permisos y
  otras faltas como periodos de días seguidos con su nota; extra y fuera de presupuesto con su motivo; día a día),
  **Todos** (una fila por persona, ordenable por días de baja, horas, días trabajados, vacaciones, permisos, extra o fuera) y
  **Mes a mes** (de una persona o de todos; «bajas nuevas» = bajas que empiezan ese mes).
- PDF de la ficha y Excel (hojas Todos, Faltas, Extra y fuera, Mes a mes, Día a día).
- Sin migración: todo sale de `personal.horas_dias`. Cuentas en `src/personal/investigar.ts`, pantalla `src/personal/InvestigarPersonas.tsx`
  (se descarga al abrirla), PDF/Excel en `src/personal/pdfPersonas.ts`.
- Las piezas comunes de PDF y Excel (cabecera, cajas, tablas, Excel con hojas, bajar o compartir) pasan a `src/componentes/informes.ts`
  para que Personal no dependa de Limpieza.
- Pruebas: `pruebas/personas.spec.ts` (8: 4 de cuentas y 4 de pantallas).

### 2.13 Pregúntale (21/11, parte 7, trozo 4 de 4) — APLICADO 21/11 (0034 y copia de datos pegadas por Cristian; comprobado: 21 del diccionario, 4 preguntas, personas enlazadas)
Decidido por Cristian (21/11): el buscador de la app vieja (`07f` de COLADA) arriba de Limpieza → Resumen → Investigar, **solo el
administrador**, contestando de **trabajos y también de personas**; se traen «Enséñale», «¿Te ha servido?», favoritas y ejemplos, y
**todo lo enseñado en la vieja** (21 entradas: 5 personas, 12 lugares, 4 grupos) y sus 4 preguntas.
- Entiende con reglas (sin servicios de pago), regla a regla como la vieja: periodo, persona (y motes), máquina (las dadas de alta),
  nave (las del núcleo), lugar (con lo enseñado), tema (los de Incidencias, no las 7 categorías fijas), día, turno (el del trabajo; las
  fichas no tienen turno, así que no hay «cuánto sobra por turno»), grupos y palabras del trabajo; y unas 20 intenciones.
- Nuevo: **personas** (bajas, vacaciones, permisos, faltas, días y horas trabajadas, extra, fuera de presupuesto; de una persona, ranking o
  mes a mes) con las horas de Personal; «qué días ha trabajado X» da la lista de días (la vieja no, Cristian lo pidió). Periodos nuevos:
  «del … al …», «entre el … y el …» y dos meses («octubre y noviembre»).
- `0034_limpieza_preguntale.sql`: `limpieza.preguntas_dic` (persona, lugar, problema = tema, frase, grupo, favorita; con historial) y
  `limpieza.preguntas` (pregunta, lo entendido, respuesta, ok, lo que quería), solo con `limpieza.informe.todo`; `limpieza.investigar`
  trae además nave y hora de cada trabajo, temas, naves y máquinas.
- Copia de datos (fuera del repositorio): `preguntale_datos.sql` (ensayado dos veces: no repite; las personas por su nombre en la ficha).
- Motor `src/limpieza/preguntale.ts`, pantalla `src/limpieza/Preguntale.tsx` (dentro de Investigar, que se descarga al abrirlo).
  Las cuentas de personas pasan a `src/componentes/horasPersonas.ts` (las usan Personal y Pregúntale).
- Pruebas: `supabase/pruebas/74-limpieza-preguntale.sql` (13) y `pruebas/preguntale.spec.ts` (14: 10 del motor con preguntas de verdad y 4 de pantalla).
- Ojo (21/11): de 27 trabajos en la nueva solo 1 tiene nave (la sale de la máquina o la zona con su nave en Configuración). Para que
  «compara naves» sirva, las máquinas y zonas de Limpieza tienen que tener su nave puesta y los trabajos su máquina o zona.

## Aspecto nuevo (estilo Holded, «Pizarra») — TERMINADO 21/11
Decidido por Cristian (21/11; propuestas en https://claude.ai/artifact/RPSNo1UMtrmnHC9QEUdP8a): menú lateral, apartados dentro del menú,
panel con cifras en Inicio, tablas en todas las listas en el ordenador, colores «Pizarra». En tres trozos.

### A.1 Menú lateral y colores (21/11) — PUBLICADO 21/11 (sin migración)
- `src/pantallas/Lateral.tsx`: Inicio, los módulos de la unidad (con su puntito de color) y, bajo el módulo abierto, sus apartados (las
  pestañas de antes; cada módulo los da con `apartadosLimpieza/Personal/Prevencion(puede)`, con las mismas reglas de permisos);
  Configuración; al pie «Tengo un problema» y «Tu cuenta» (la ventana de antes: cambiar de unidad, salir, versión).
  Ordenador (≥ 900 px): siempre a la vista. Móvil: se abre con ≡ («Menú») y se cierra al elegir o con ✕.
- La barra de arriba es clara y dice el apartado abierto («Resumen», con «Limpieza · unidad» debajo); si la ruta no dice apartado, el
  de partida de cada módulo. Ya no hay pestañas arriba en Limpieza, Personal ni Prevención.
- Colores en las variables del principio de `src/estilos.css` (menú #18202f, fondo #f3f5f7, acento #0f7f77; con modo oscuro).
- Pruebas: `pruebas/lateral.spec.ts` (4) y ayudas `abrirMenu/irApartado/cerrarMenu` en `pruebas/simulador.ts` (las pruebas que usaban
  las pestañas ahora van por el menú, como una persona).

### A.2 Panel de Inicio (21/11) — PUBLICADO 21/11 (sin migración)
- Inicio: saludo, tablón y «Te ha llegado» como antes; después el panel (`section.panel`) y, más pequeños, «Ir a» con los módulos.
- Tarjetas (componente común `src/componentes/Panel.tsx`), cada una según los permisos de siempre y tocándola se va a su apartado:
  - Limpieza (`src/limpieza/panel.tsx`): **Limpieza de hoy** (`mi_dia`: hechos, pendientes, sin asignar; saturación de la semana con las
    cuentas de Investigar solo con `informe.todo` y horas) o, al operario, **Tus trabajos de hoy** (lo siguiente; va a «Mi día»);
    **Incidencias** (abiertas, urgentes, problemas que se repiten, la última); **Quién falta hoy** (`nucleo.ausencias` sin festivos, con
    quién cubre; con `nucleo.persona.ver` y repartir).
  - **Pendientes de firmar**: suman lo que aporta cada módulo (`src/personal/panel.ts`: calendarios sin firmar del año o el tuyo;
    `src/prevencion/panel.ts`: firmas de charlas que faltan, documentos sin firmar, cursos caducados o que caducan en 60 días; al
    trabajador, sus charlas y documentos).
- Pruebas: `pruebas/panel.spec.ts` (3). El simulador entiende ahora `not.is.null` y `cs.{…}`.
- Aprendido: no usar la clase `aviso` (es la de los mensajes flotantes); el naranja del panel es `naranja`.

### A.3 Tablas (21/11) — PUBLICADO 21/11, los cuatro módulos (sin migración)
Decidido por Cristian (21/11): tabla en los **listados de verdad**; las listas pequeñas de las ventanas y las de escribir horas siguen
en filas. Orden: Configuración, Limpieza, Personal, Prevención.
- `src/componentes/Tabla.tsx`: en el ordenador (≥ 900 px, `useOrdenador`) tabla con buscador, filtros, columnas que se ordenan tocando
  el título (▲ ▼, con números en su orden: F3 antes que F25) y «N filas»; en el móvil, las filas de siempre. Columnas `soloTabla` y
  `soloMovil` para que el móvil se vea igual que antes. Tocar una fila abre su ficha (también con Intro).
- **Configuración** (PUBLICADO 21/11): todos los catálogos (columnas sacadas de sus campos) y Usuarios (en el ordenador, tabla con roles
  y botones; en el móvil, como antes). Salud de la app, sin cambios (listas cortas, solo superadmin).
- **Limpieza** (PUBLICADO 21/11): en el ordenador, tabla en Hoy del equipo (filtros Pendientes / Sin asignar / Con problema / Hechos;
  tocar abre el trabajo), Tareas (los equipos o grupos como filtros), Checklists, Incidencias (urgentes, abiertas, en proceso…),
  Problemas que se repiten y las dos listas de Resumen → En pantalla (por persona y cuánto tarda). Siguen en filas a propósito: Mi día
  (es la agenda del operario), Personas (se escribe en ella), las listas pequeñas del fin de semana y las de Investigar (llevan
  botones y barras). Arreglado de paso: la chapa verde «Hecho/Firmado» cogía el borde de la caja de firmas (misma clase `firmado`).
  Pruebas: una de ordenador en `limpieza`, `hoy` e `incidencias`.
- **Personal** (PUBLICADO 21/11): en el ordenador, tabla en Calendario (operarios: calendario, horas, debe hacer, estado; filtros Sin
  hacer / No cuadran / Sin enviar / Sin firmar / Firmados; casillas para elegir varios), Vacaciones (periodos con «Cambiar», días
  naturales del año, «Añadir»), Firmas (estado, enviado, firmado, conforme, «Ver», casillas), Horas del mes (un dato por columna) e
  Investigar personas (Todos y Mes a mes; en el ordenador se ordena tocando la columna en lugar del desplegable). Siguen en filas:
  Horas del día (se escribe), Mi calendario, Mis horas, el cuadro de horas de Firmas y la ficha de una persona.
  La tabla común admite casillas (`eleccion`) y un botón dentro de una fila ya no abre también la ficha.
  Pruebas: una de ordenador en `personal`, `horas` y `personas`.
- **Prevención** (PUBLICADO 21/11): en el ordenador, tabla en Charlas (los 12 meses: charla, enviada, cerrada, firmas «1 de 2», estado;
  filtros Sin charla / Sin enviar / Firmando / Cerradas), Documentos (trabajador o botiquín, fecha, detalle, estado; filtros Sin firmar /
  Firmados / Anulados), Fichas (puesto, le falta, cursos, estado; filtros Les falta algo / Cursos caducados o a punto) y Stock (hay/mínimo
  por talla en rojo si falta, pedir, estado; filtro Hay que pedir). Siguen en filas: Mis charlas, las firmas de una sesión, los cursos y
  documentos de una ficha (dentro de ventanas). Arreglado de paso: en el ordenador, los campos y botones de arriba de las listas
  (`.filtros`) van en una línea, cada uno de su tamaño (antes «Subir documentos del año» salía partido en tres líneas).
  Pruebas: una de ordenador en `prevencion` y `stock`.
- Pruebas: `pruebas/tabla.spec.ts` (3). Arreglado de paso: una prueba de incidencias que miraba la petición antes de que saliera.

### Stock de ropa y EPI (15/11, pedido por Cristian) — APLICADO 15/11 (0023, comprobado)
Decidido: por talla; se descuenta al hacer la entrega (no al firmar); solo para su unidad (cada unidad el suyo).
- `0023_prevencion_stock.sql`: `prevencion.material` (nombre, línea de la hoja oficial `epi`, prenda de la ficha de donde
  sale la talla, tallas, mínimos por talla) y `prevencion.stock_mov` (solo se añaden: entrada, entrega, devolución,
  ajuste). Vista `v_stock` (stock = suma de movimientos, con mínimo). Disparador en `prevencion.documentos` (tipo epi):
  al crear la entrega descuenta; si se cambia antes de firmar corrige la diferencia; si se borra o se anula, vuelve.
  Al firmar no mueve nada (así las entregas de antes no descuentan). Talla: la elegida en la entrega o la de la ficha.
  `recontar_stock` (recuento: apunta la diferencia). Permiso `prevencion.stock.editar` (solo administrador); quien
  hace entregas ve el stock.
- Pantallas: Prevención → «Stock» (material, «He recibido un pedido», «Recuento», «Hoja del pedido (PDF)») y en la
  entrega de EPI la talla y «quedan N» de lo que es material del almacén (`src/prevencion/stock.tsx`).
- Pruebas: `supabase/pruebas/57-prevencion-stock.sql` (28) y `pruebas/stock.spec.ts` (5).
- Sin datos que traer: Cristian da de alta su material y hace el primer recuento.

### Calendario 2027 (pendiente, viene de la app vieja)
- Semana 2027 ya cargado en la app vieja de Calendario (225 días, como el Excel de la fábrica).
- Fin de semana 2027: solo existe el **relevo B** (la columna A del Excel no es nadie). Del Excel:
  - Trabaja todos los sábados y domingos salvo: 2–3/1, 21–22/8, 9–10/10, sábado 30/10, 11–12/12 y 25–26/12.
  - Vacaciones: 19/7–15/8 y 23–24/12.
  - Trabaja entre semana: 4–5/1; lunes 11, 18 y 25/1, 1 y 8/2; 29/3; 16–20/8; 11–12/10; 1/11; 27–30/12.
  - Decidido (13/11): las vacaciones y los días entre semana del fin de semana **cambian según el año**, así que los
    pone Cristian desde la app nueva, no se dejan fijos: tipos de día «Trabaja» (un día fuera de los de su equipo) y
    «Descanso» (un día de su equipo que no trabaja), y «Vacaciones para todo el equipo» (luego se cambian sueltas).
  - **22/11:** en la nueva, «Fin de semana 2027» tiene los 5 trabajadores y 12 festivos; faltan horas (día y año), fines de semana
    sin trabajo, días entre semana, vacaciones. Cristian lo meterá él más adelante desde la app (se le explicó paso a paso: marcar a
    los 5 → «Hacer su calendario» → horas al año → «Rellenar por días de la semana» S/D → tocar los días → Guardar; vacaciones desde
    Personal → Vacaciones → «Vacaciones para todo…»). Cuando lo haga, comprobar contra la lista de arriba.

### A.4 Inicio sin «Ir a» (22/11, pedido por Cristian) — PUBLICADO 22/11
Los recuadros de «Ir a» (un mosaico por módulo y Configuración) repetían el menú lateral: quitados. Inicio queda con el saludo, el
tablón, lo que te ha llegado, el panel (Limpieza de hoy, pendientes de firmar) y los avisos del móvil. A los módulos se va por el menú
(≡ en el móvil). Pruebas cambiadas para entrar por el menú.

## Parte 8: en paralelo con la app vieja (21/11) — EN CURSO
Decidido por Cristian (21/11): durante las 2–4 semanas en paralelo **solo él** usa la app nueva a la vez que la vieja; los operarios
siguen solo con la vieja y cambian una sola vez, el día del cambio.

### 8.1 Entrar con código de alta + PIN — APLICADO 22/11 (0035, comprobado), función «pin» instalada (v1, sin JWT) y PUBLICADO
Decidido (21/11): código de alta (o su QR) + PIN de 4 cifras; en la pantalla de entrar no sale ningún nombre. Si olvida el PIN,
cambia de móvil o se bloquea (5 fallos seguidos): se le da otro código. Puesto por defecto: el código sirve una vez y caduca a los
7 días; un móvil por persona; rol «Operario» de partida (se puede elegir otro y una nave).
- `0035_nucleo_pin.sql`: `nucleo.codigos_alta` (huella sha256 del código) y `nucleo.moviles` (huellas de la llave del móvil y del PIN con
  sal; fallos, bloqueado, último acceso). La app solo lee columnas sin huellas. `codigo_alta(persona, rol, nave)` (con
  `nucleo.usuario.editar`; no a quien entra con correo, ni a uno mismo, ni de baja; anula el código y el móvil anteriores) y
  `codigo_anular`. Solo para la función de servidor: `pin_codigo`, `pin_alta`, `pin_entrar` (cuenta fallos; al 5.º, bloqueado).
- Función de servidor `supabase/functions/pin` (sin comprobar sesión, verify_jwt = false): «alta» crea la cuenta sin correo de verdad
  (`pin-<id de su ficha>@pin.invalid`, nunca se le manda nada) y «entrar»; las dos devuelven un vale de un solo uso (`generateLink`
  sin enviar correo) con el que la app abre la sesión (`verifyOtp`). La llave secreta del móvil está en `localStorage` (`gf-movil-pin`);
  el PIN no se guarda nunca. PIN demasiado fácil (1111, 1234, 9876) no se deja.
- Pantallas: entrar con PIN (teclado de números grande), «Soy operario: tengo un código de alta», alta con el QR (`#/alta/<código>`);
  Configuración → Usuarios: «Operario: código de alta (PIN)» con el código y su QR (librería `qrcode`, MIT), estado de cada uno
  (con PIN, bloqueado, sin móvil), «Nuevo código de alta» y «Códigos de alta sin usar» (anular). El botón de siempre pasa a llamarse
  «Dar acceso con correo».
- Pruebas: `supabase/pruebas/75-nucleo-pin.sql` (41) y `pruebas/pin.spec.ts` (6).
- **Arreglo 22/11 (prueba de Cristian en iPhone):** el QR abre Safari y el alta se guardaba en Safari; la app de la pantalla de inicio
  del iPhone tiene su propio almacén y no la veía (pedía correo y contraseña). Ahora, en un iPhone en Safari, el alta avisa de que se
  haga dentro de la app (enseña el código y cómo añadir la app a la pantalla de inicio; «Usar la app aquí en Safari de todas formas»).
  La ventana del código lo dice también. En Android no pasa (comparten almacén). Prueba nueva en `pin.spec.ts`.
- **Probado por Cristian 22/11:** «Pruebas 2» entró con PIN desde su iPhone.
- **0036 (22/11, tras sus pruebas) — APLICADO 22/11 (comprobado), función «pin» v2 instalada y PUBLICADO:** (1) una ficha cuyos usuarios con correo ya no tienen ningún rol (se los quitó) sí puede pasar a PIN:
  al dar de alta el móvil esos usuarios se desenlazan de la ficha (no se borran) y se hace el de PIN (`_entra_con_correo`);
  (2) **«He olvidado mi PIN: avisar al administrador»** en la pantalla del PIN: `pin_olvido(móvil, llave)` (función de servidor
  «pin», acción «olvido») avisa a quien tiene `nucleo.usuario.editar` (campana y móvil; un aviso cada 30 minutos por móvil; dice si
  está bloqueado). Pruebas: `76-nucleo-pin-arreglos.sql` (14) y una más en `pin.spec.ts`.
- **Cambiar de usuario (22/11, pedido por Cristian para sus pruebas):** un móvil puede tener varias personas dadas de alta (cada una con
  su código la primera vez en ese móvil). Si hay más de una: «¿Quién eres?» con **solo** los nombres dados de alta en ese móvil; en la
  pantalla del PIN, «Cambiar de usuario» y «Tengo un código de alta (nuevo o de otra persona)». Se guarda en `gf-moviles-pin` (lista) y
  `gf-movil-pin-actual`; lo de antes (`gf-movil-pin`) se pasa solo a la lista. Sin migración ni cambios en el portero.

### 8.2 Copia semanal de la app vieja a la nueva (22/11) — EN CURSO
Decidido por Cristian (22/11): en paralelo **solo apunta en la vieja**; **una vez por semana** se copia a la nueva y él comprueba que
enseña lo mismo. Qué se copia: **Personal**, **Limpieza (lo hecho cada día)**, **Limpieza (tareas y equipos)** y **Prevención**, en ese orden.
- Receta sin datos en `scripts/copia-semanal/` (`LEEME.md`: cómo leer la vieja, montar el archivo de la semana, ensayar y comprobar
  con huellas). Los archivos de cada semana llevan nombres y notas: **fuera del repositorio**.
- **Personal** (`personal.sql`): horas del día (sin las 316 jornadas de vacaciones, que son `cal_vac`; sin motivo → «(sin motivo en la
  app vieja)»), vacaciones (mismo id) y calendario («Semana AAAA» / «Fin de semana AAAA»: pone o cambia, no borra; avisa). Nunca
  toca lo hecho en la app nueva. Resumen al final. Prueba `supabase/pruebas/77-copia-semanal-personal.sql` (16, datos inventados).
- Comparado 22/11 antes de la primera copia: vacaciones y calendario iguales; horas: faltan 4 días en la nueva (21/11 y 22/11 de
  fin de semana con extra; 4/11 y 13/11 con horas fuera de presupuesto).
- **1.ª copia de Personal: PEGADA 22/11 por Cristian y comprobada** (4 días de horas nuevos; huellas iguales en las dos apps:
  42 días de horas y 35 vacaciones).
- **Limpieza, lo hecho cada día** (decidido 22/11): **todo desde el 5/10** (~800 `ots`); las fijas que la nueva saca sola y nadie tocó
  se **cambian por las de la vieja** en esos días (lo hecho a mano en la nueva se queda); **sin fotos** de momento (865 archivos en
  el Storage de limpieza-cie: no se pueden pasar con SQL ni desde aquí; se decide para el día del cambio), en la nota «N fotos en la app vieja».
  Traducción `ots` → `limpieza.trabajos` (mismo id, origen `limpieza-cie:ots:<id>`): origen fija → `fija`; habitual (habitual_id o tipo
  Habitual/limpieza de horno o inyectora) → `habitual`; rápida «Incidencia» y Excel → `suelto`; `borrado` no se copia; estado hecha → hecho,
  en_curso → en_curso, pendiente y no_hecha → pendiente (con el motivo en la nota); tarea por `limpieza.tareas.origen`
  (`limpieza-cie:tareas_fijas:<id>` / `tareas_habituales:<id>`); máquina: `elementos.codigo` = `nucleo.activos.codigo` (Limpieza);
  equipo por nombre (Finde → finde); turno por nombre (Mañana finde no existe → vacío); checklist `{"punto": "OK"}` → `[{texto, tipo, valor}]`;
  minutos = fin − inicio − pausado (mínimo 1). **Al copiar hay que apagar los disparadores `notificar`, `incidencias`, `caso` y `soltar`
  de `limpieza.trabajos`** (si no, cientos de avisos e incidencias) y volver a encenderlos; el historial se deja.
  Receta `scripts/copia-semanal/limpieza-trabajos.sql` y prueba `78-copia-semanal-limpieza.sql` (14). Como son ~800 trabajos (340.000
  letras), Cristian pega `leer-vieja-limpieza.sql` en la vieja y la casilla que sale en colada-mapri (`montar.sh`; ver `LEEME.md`).
  **1.ª copia PEGADA 22/11 por Cristian y comprobada**: 801 trabajos desde el 5/10 (730 hechos; 340 fijas, 73 habituales, 388 sueltos;
  413 con tarea, 59 con máquina; todas las tareas y máquinas existían), 53.152 minutos hechos igual que en la vieja; 23 fijas sacadas
  solas cambiadas; ningún aviso ni incidencia; disparadores encendidos; los 5 trabajos hechos en la nueva siguen.
- **Limpieza, tareas y equipos** (22/11): receta `limpieza-tareas.sql` (+ `leer-vieja-limpieza-tareas.sql`), prueba `79-copia-semanal-tareas.sql` (9).
  Tareas fijas y habituales: la vieja manda en lo suyo (título, descripción, días —«todos» = lunes a viernes, o sábado y domingo en Finde—,
  equipo, turno, quién, minutos, «solo para», sitio, grupo de las habituales, activa); lo que solo tiene la nueva (grupo de las fijas,
  máquina o zona) no se toca; las inactivas que nunca se copiaron no se crean. Equipos de cada trabajador, habilidades y responsable de
  hornos: **solo avisos**. Comparado 22/11: igual salvo «Basuras Nave 2», que en la nueva tenía domingo y «pruebas» (de sus pruebas del 14/11).
  **1.ª copia PEGADA 22/11 y comprobada**: «Basuras Nave 2» vuelve a lunes, miércoles y viernes con su operario; 35 tareas activas, todas con origen de la vieja.
  Aviso que salió: «Prueba Encargado» (trabajador de prueba de la vieja, 29/10) no está en la nueva: correcto. Desde ahí el aviso dice el nombre.
- **Prevención** (22/11): receta `prevencion.sql` (+ `leer-vieja-prevencion.sql`, ~550.000 letras por las imágenes), prueba
  `80-copia-semanal-prevencion.sql` (14, también que la 2.ª vez no duplica). Toolbox (`prl_toolbox` → `charlas`, por año y mes), sesiones
  (`prl_sesion`, mismo id; una cerrada en la nueva no se toca), firmas de charlas (`prl_firma` → `nucleo.firmas` con `imagen` + `asistencias`;
  solo se añaden; huella del documento = sha256 de «limpieza-cie:prl_firma:<id>»), entregas de EPI (`prl_doc`) y formaciones
  (`prl_formacion` → `documentos` tipo formacion, con evaluación): se crean sin firmar y se firman con `prevencion.firmando = si`;
  certificados (`prl_cert` → `cursos`, sin archivo: 3 archivos en `prl_cert_arch`, «N archivos en la app vieja»); fichas (`prl_trab`, sin
  `rm_*`: el reconocimiento médico no se migra). Se apaga el disparador `stock` de `documentos` (no descuenta EPI) y se vuelve a encender.
  Arreglos tras los dos primeros intentos de Cristian (22/11, no se guardó nada): la imagen de la charla en la vieja es un archivo
  (`img/toolbox/…`) → se deja la de la nueva; texto vacío en la vieja = nada en la nueva (si no, «cambiaba» todos los meses); una charla
  con firmas o cerrada en la nueva no se cambia nunca (aviso); una charla del mismo mes hecha en la nueva no se pisa (aviso). Prueba: 18.
  **1.ª copia PEGADA 22/11 (3.er intento) y comprobada**, igual que en la vieja: 4 sesiones, 16 firmas de charlas, 10 documentos (10 firmados),
  4 certificados, 9 fichas (la 10.ª es «Prueba Encargado», que no está en la nueva); 26 firmas con imagen; ningún movimiento de stock ni
  aviso; disparadores encendidos.
- **Rutina semanal (desde el 22/11):** Cristian pega en la vieja `leer-vieja-personal.sql`, `leer-vieja-limpieza.sql`,
  `leer-vieja-limpieza-tareas.sql` y `leer-vieja-prevencion.sql` (uno a uno) y la casilla de cada uno en colada-mapri; Claude comprueba.
  Pendiente para el día del cambio: fotos de trabajos (865) y archivos de certificados (3), que están en el Storage / base de la vieja.

### 8.3 Día del cambio (preparación, 22/11) — EN CURSO
Decidido por Cristian (22/11): las **fotos** de trabajos (865) se quedan en la app vieja (se consultan allí; en la nueva cada trabajo dice
cuántas tenía); los **3 archivos de certificados** los vuelve a subir él a mano en la ficha; los códigos de alta se reparten con una
**hoja para imprimir**; qué hacer con la app vieja después: **lo decide más adelante**.
- **Hoja de códigos (PDF)** en Configuración → Usuarios (PUBLICADO 22/11, sin migración): marca a los trabajadores que aún no tienen
  móvil ni entran con correo, saca sus códigos (`codigo_alta`, rol Operario por defecto) y hace un PDF A4 con 8 tarjetas para recortar
  (nombre en una línea, código, QR, 3 pasos y el aviso del iPhone; `src/configuracion/hojaCodigos.ts`). Los códigos caducan a los 7 días:
  se hace el mismo día del cambio. Prueba en `pin.spec.ts`.
- **Borrar los datos de prueba** (`scripts/dia-del-cambio/`, montados con `montar.sh`): `ver-pruebas.sql` (solo mira; también los archivos
  del Storage a quitar a mano) y `borrar-pruebas.sql` (todo o nada; apaga y vuelve a encender las protecciones de lo firmado).
  Reglas en `objetivos.sql`, sin nombres reales: fichas «pruebas» y «Pruebas 2» con todo lo suyo; del superadmin, documentos y certificados
  hechos en la nueva y sus envíos de calendario de antes del 23/11; trabajos hechos en la nueva antes del 17/11; charlas hechas en la nueva
  antes del 23/11. **Decidido 22/11**: sus vacaciones se quedan; la incidencia de la Karcher es de verdad (copiada de la vieja) y se queda.
  Lista vista el 22/11 en colada-mapri: 2 fichas, 4 usuarios, 5 documentos, 1 certificado, 1 charla con 2 asistencias, 1 calendario,
  2 envíos, 9 firmas, 5 trabajos. Prueba `81-dia-del-cambio-borrar.sql` (12). Las cuentas de Supabase (auth) no se tocan.
- **Lista paso a paso**: `docs/dia-del-cambio.md`.

### 8.4 Naves en máquinas, zonas y trabajos (22/11)
- Datos (pegado por Cristian el 22/11, `naves_limpieza.sql` fuera del repositorio, comprobado): M3–M11, CHIRON A y B, 14024, los dos puntos
  de consumo y la zona de aceites centralizados → Nave 2; MORIZ, OKUMA y Zona SW NUEVA → Nave 1. Ahora las 72 máquinas y las 12 zonas
  de Limpieza tienen nave.
- `0037_limpieza_nave_trabajo.sql` (decidido 22/11: «que la adivine del texto»): `limpieza._nave_trabajo` (su máquina o zona; si no, máquinas
  o zonas nombradas en título/sitio/descripción, si todas son de la misma nave; si no, el nombre de una nave en el texto; dos naves = sin nave)
  y `limpieza._tiene_palabra`; `investigar` la usa en «detalles». Calculado el 22/11 sobre los datos de verdad: 647 de 806 trabajos con nave
  (409 Nave 1, 238 Nave 2; antes 60). Prueba `82-limpieza-nave-trabajo.sql` (12). **APLICADO 22/11 (pegado por Cristian; comprobado: 647 de 806).**

## Menú único y quién ve qué (22/11, pedido por Cristian)
- **Un solo menú con todo lo de la persona, agrupado por unidad de trabajo** (FÁBRICA: Coladas, Almacén, Mantenimiento;
  LIMPIEZA: Limpieza, Personal, Prevención). Al tocar algo de otra unidad, la app se pone sola en ella (y lo recuerda); un enlace
  a un módulo de otra unidad, igual. Ya no pregunta «¿En qué unidad…?» al entrar (empieza en la última o en la primera).
  El Inicio, si hay varias unidades con panel, enseña lo de hoy de cada una bajo su nombre (`ConEmpresa` en `sesion.tsx`).
- **Nadie ve en el menú lo que no puede usar** (`modulosVisibles` en `Lateral.tsx`): el módulo tiene que estar encendido en la
  unidad y tener algún apartado para esa persona; si no, ni sale ni se abre escribiendo la dirección.
- **Operarios** (decidido): Limpieza + Mi calendario y Mis horas (Personal) + Mis charlas para firmar (Prevención); siempre solo
  lo suyo. Es lo que ya da el rol «Operario» (`*.*.apuntar`, `*.tarea.ver`); los operarios solo tienen rol en Limpieza, así que
  Almacén y Coladas (de la Fábrica) no los ven nunca (lo impide la base de datos).

## Fase 3: Almacén y Mantenimiento (Fábrica) — EN CURSO (empezada el 22/11)
Estudio de la app vieja (repo `portela90/colada`, solo lectura; datos en colada-mapri `public.docs`, colecciones `alm_*`): todo el
catálogo en un solo JSON (`alm_cat`: 111 artículos, 6 almacenes, 14 proveedores, 33 máquinas, 19 modelos de eje, 89 contenedores,
14 operarios…), movimientos por mes (`alm_mov`), pistones, ejes (145), reparaciones, contadores, inventario, incidencias, averías;
stock = suma de movimientos; avisos push (`avisos-almacen`); Limpieza descuenta piezas de horno entre dos Supabase (pg_net).
Decidido por Cristian (22/11):
- **Se usa todo**; se hace en 4 trozos: 1) base del almacén (catálogo, movimientos, apuntar y escáner, Hoy, Reponer, previsión,
  copia de datos); 2) piezas (pistones, ejes y reparaciones, contenedores, barras, tolvas + descuento de Limpieza en el mismo Supabase);
  3) aceites y contadores; 4) averías y gestión (consultas, desviaciones, ABC, presupuesto, aprobaciones, reglas, informes).
- **Quién entra:** como ahora, oficina y almacén (con correo); los operarios no entran: se elige de una lista (fichas de la Fábrica).
- **Apuntar:** lector **gratis por reglas** (cantidades, artículos por nombre/código/sinónimos que se enseñan, máquinas, naves, personas;
  pregunta lo que no entiende). Nada de IA de pago (Anthropic).
- **Pedidos:** como ahora (previsión y marca de «pedido» con fecha y cantidad); los pedidos de verdad, más adelante si hace falta.
- **Cambio:** igual que Limpieza (en paralelo con la vieja, copias para comparar, un día de cambio). La vieja y la nueva están en el
  mismo Supabase: la copia lee `public.docs` y escribe en `almacen.*` sin tocar la vieja.
- **Operarios y gestores** (14 + 6 en la vieja, casi todos solo con número): pasan a **fichas de trabajador de la Fábrica**
  («Operario 37» si no tienen nombre); los gestores, marcados como gestores de relevo. Se crea la **Nave 2** de la Fábrica.
- Datos de la vieja (22/11): familias barra 18, consumible 41, pistón 9, horno 43; unidades ud, kg, l, m; 25 artículos sin código;
  637 movimientos (ago–nov); stock = entrada + / salida − / ajuste ± / traslado −origen +destino (`stockMap` de la vieja).
- Trozo 1 en pasos: 1a base de datos + copia + pruebas; 1b pantallas Stock, Movimientos y Apuntar; 1c Hoy y Reponer.
- **1a hecho, APLICADO y COMPROBADO (22/11; 1.ª copia pegada):** 0038 pegada (operarios sin apuntar en almacén; técnico de
  mantenimiento con `almacen.movimiento.apuntar`); copia: 637 movimientos, 111 artículos (111 fichas, 28 precios), 33 máquinas,
  6 almacenes, 14 proveedores, 20 fichas de trabajador (6 gestores), dotación 24; **stock igual que en la vieja en las 134
  parejas artículo-almacén** (total 8646). Falta exponer `almacen` en «Exposed schemas» (cuando lleguen las pantallas, 1b).
- **1b hecho, 0039 APLICADA y `almacen` EXPUESTO (22/11; comprobado: `public` sigue de primero, `almacen` responde):** apartados **Stock** (pedidos en curso con «Ha llegado» y «Anular», para pedir con
  «Marcar pedido», existencias por familia, ficha del artículo con cifras/datos/movimientos/consumo por meses, **lista de pedido** por
  proveedor con WhatsApp, **inventario** por almacén, Excel), **Movimientos** (mes a mes con filtros, corregir y borrar con permiso, Excel)
  y **Apuntar** (botones, **lector por reglas** `src/almacen/lector.ts` que **aprende palabras** en `almacen.sinonimos`, dictado,
  **notas pendientes**, lo que sueles apuntar, apuntado hoy y **escáner**: BarcodeDetector o `@zxing/browser` 0.1.5, MIT). Formulario
  común `FormMovimiento` (avisos de «cantidad rara» y «quién se lo lleva» una vez). Migración **0039** (permiso `almacen.pedido.apuntar`,
  `marcar_pedido`/`anular_pedido`, la entrada de lo pedido quita la marca, `almacen.notas`). Pruebas: BD 85; pantallas `almacen.spec.ts`
  y `lector.spec.ts`. Pistones/ejes/averías: trozo 2; Hoy y Reponer: 1c.
- **1c hecho, 0040 APLICADA (23/11, comprobada):** apartados **Hoy** (cuatro cifras, «lo urgente» con su botón —para pedir, no cuadran,
  retrasados, bajar a planta, pedido previsto, notas—, apuntado hoy, este mes) y **Reponer** (reponer hoy con hoja de carga, casillas,
  cantidades, «Cambiar» solo para hoy, «Quitar», «Repuesto»/«Reponer marcados» → un traslado por artículo sin pasar de lo que hay en el
  origen; qué va en cada almacén; previsión con «Aplicar lo sugerido» y ajustes; falta y sobra). Cuentas en `src/almacen/reponer.ts`
  (las de la vieja). **Decidido:** la dotación, los mínimos y los ajustes los cambian el encargado y el administrador (permiso nuevo
  `almacen.dotacion.editar`, dado al encargado). Migración **0040** (`poner_minimos`, `guardar_ajuste` de `origen_reposicion` y
  `prevision`, tabla `almacen.bajar`). Pruebas: BD 86; `almacen.spec.ts` (14) y `reponer.spec.ts`. Lo que necesita pistones, ejes,
  aceites o averías se añade a «Hoy» en los trozos 2–4.
- **Repaso de pantallas con Cristian (22/11, «que no se vea tan saturada»):** decidido pantalla a pantalla.
  Hoy: sin las cuatro cifras; «lo urgente», una línea por aviso que lleva a su sitio; apuntado hoy y este mes, plegados en «Más…».
  Apuntar: primero el cuadro de escribir/dictar; los formularios, en una fila pequeña; «lo que sueles apuntar» y «apuntado hoy», en «Más…».
  Stock: pedidos en curso y para pedir, plegados con su número; buscador a la vista y lo demás (familia, almacén, lista de pedido,
  inventario, Excel) en «⋯ Más»; debajo de cada artículo solo su stock por almacén. Reponer: Reponer, Dotación, Previsión y Falta y
  sobra, cada uno en el menú lateral; los botones de cada artículo (Consumo, Cambiar, Quitar, Repuesto) detrás de «⋯».
  Movimientos: mes y buscar a la vista, lo demás en «⋯ Más»; corregir y borrar, al tocar el movimiento.
  Siguiente repaso, cuando él quiera: Limpieza y el resto de la app.
- Lo hecho en 1a: migración `0038_almacen_base.sql` (esquema `almacen`: fichas, precios, dotación, movimientos,
  gestores, sinónimos, equivalencias; vista `almacen.stock`; precios solo el administrador) y la copia `scripts/copia-semanal/almacen.sql`
  (sin datos: lee `public.docs` del mismo Supabase; se pega tal cual en colada-mapri; se puede repetir). «Quién se lo lleva» de los
  movimientos viejos va como texto en `extra.se_lo_llevo`; Nave 1A/1B = NAVE 1 (la de la vieja en `extra.nave`); `inc` = pérdida.
  Pruebas 83 y 84 (la 84 comprueba que el stock sale igual que el de la vieja). Datos reales revisados (22/11): sin códigos ni
  nombres repetidos, nada demasiado largo, todas las máquinas, proveedores y almacenes existen. Falta: Cristian pega 0038, añadir
  `almacen` a «Exposed schemas» (preguntar antes; `public` el primero), pegar la copia y comprobar el stock artículo a artículo.

## Trozo 2 del Almacén (28/11, decidido por Cristian)
- Orden: **Pistones → Ejes → Barras, horno y tolvas → Contenedores**. Con todos los extras: planos de ejes y barras, leer albarán del
  taller con foto, costes y análisis de reparaciones, y avisos/documentos/listas por sección.
- SAP (marcar cambios de pistón «metidos en SAP» e informe diario): encargado y administrador.
- Diámetros, motivos, destinos del usado, tipos de contenedor y talleres: filas/ajustes, nunca en el código (la copia los trae de la vieja).
- **La app vieja del almacén se CONGELA (28/11):** tenía 24 cambios desde el 20/11 (pistones salvados, pesar cajones, ronda de
  consumos, envases completos, «No se sabe»…). Las mejoras, desde ahora, solo en la nueva; primero ponerse al día con esos cambios.

- **Puesta al día con la vieja (28/11), 0041 y copia APLICADAS por Claude con el «sí» de Cristian (28/11; stock igual en las 133 parejas, 687 movimientos):** elegido por Cristian: **envases completos** («1000 kg (1 GRG)»,
  `ficha.envase` + `atributos.peso`; lo «puesto en el punto de consumo» llega con Aceites), **artículos sin aviso** (`fichas.sin_aviso`,
  `poner_aviso`; no salen en Hoy ni en Para pedir, sí en la lista de pedido), **artículos parados** (Stock → ⋯ Más; € si se ven precios)
  y **consumo en el orden nuevo** (fecha, quién con «No se sabe», gestor con botones por relevo —ajuste `gestores_relevo`, semana guardada
  + rotación, la copia lo trae—, relevo, artículo, para dónde). Permiso nuevo `almacen.sap.apuntar` (encargado). No se copian las
  «cifras arriba» de la vieja: en el repaso Cristian decidió quitarlas. Ronda de consumos: con Aceites (trozo 3).

- **Regla (28/11, Cristian): cada lista o ajuste nuevo trae su pantalla para cambiarlo sin programar.** Apartado **Almacén → Ajustes**
  (encargado y administrador): de momento **gestores y relevos** (semana guardada + rotación, cambios de un día, rotación, añadir y quitar
  gestores; 0041 da a `almacen.dotacion.editar` la lista de gestores). Con Pistones se añaden diámetros, motivos, destinos, pesos y chatarra.

- **Trozo 2a PISTONES hecho, 0042 y copia APLICADAS por Claude con el «sí» de Cristian (28/11; 136 cambios, 132 marcas SAP de cambios + 12 de pérdidas = las de la vieja, 4 pendientes, 5 apuntes de usados):** apartado **Almacén → Pistones**: «Registrar cambio» (fecha, operario
  con «No se sabe», gestor/relevo, inyectora y cantidad, Ø con botones —propone el último de esa máquina—, qué ha sido del usado, motivo
  —avisa una vez si falta—, descontar del almacén de su nave) → `almacen.apuntar_cambio_piston` (cambio + salida a la vez; borrar uno borra
  el otro). Stock por Ø (consumo 60 días, dura, mín. sugerido ×1,5). Plegados: **Pistones usados** (zona por nave, para recuperar, en el
  taller, chatarra; retirar en 2 pasos, enviar/recibir con rebaje, chatarrería con kg y €, sacado de un eje, pesar cajones, recuento,
  deshacer; cuentas de `puEstado` en `src/almacen/pistones.ts`), **Cambios de pistón** (periodo, por Ø/máquina/motivo, borrar) y **SAP**
  (pendientes / ya / todos, marcar, Excel; pérdidas incluidas). «⋯ Más»: informe diario (correo, WhatsApp, copiar, Excel para SAP, marcar
  enviado) y Ajustes. Un consumo suelto de pistón se manda a «Registrar cambio». En Hoy: «N pistones sin pasar a SAP» y «Urge recuperar».
  **Ajustes → Pistones**: diámetros, motivos, destinos (zona / queda en el eje), rebaje, taller, plazo, familia, €/kg y peso por Ø.
  Migración **0042** (`almacen.pistones`, `almacen.sap`, `almacen.usados`, `apuntar_cambio_piston`, `apuntar_usados`); copia ampliada
  (ajustes de la vieja la primera vez, cambios, marcas de SAP de cambios y pérdidas, eventos de usados con naves y máquinas nuevas).
  Pruebas: BD 84 (37) y 88; pantallas `pistones.spec.ts` (7). Pendiente para Ejes: la cuarentena sale de los cambios (ROTURA,
  AGARROTADO o «queda en el eje»). No hecho: «Recuento de fin de mes» y «Repartir por almacén» de pistones (usar Inventario y Reponer).

- **Trozo 2b EJES, tanda 1 hecha; 0043 y copia APLICADAS por Claude con el «sí» de Cristian (28/11; 19 modelos, 147 ejes con los mismos estados que la vieja, 187 reparaciones, 3 en cuarentena = vieja):** apartado **Almacén → Ejes**: resumen en planta; «Enviar
  preparados», «Recibir del taller» (OK, o NO-OK con el porqué → devuelto), «⋯ Más» (pedir al taller que traiga por WhatsApp y «Ya lo he
  enviado» = `traer`, poner en cuarentena a mano, nuevo eje); avisos (cuarentena sin número, llegados por revisar, pedir N al taller,
  pedidos con retraso); buscador → **ficha del eje** (estado, máquina, veces en el taller, coste, puesto en máquina —el que estaba pasa a
  repuesto—, preparar, enviar, llegado, OK/NO-OK, lista para pedir, mover a mano manteniendo las reparaciones, ya grabado, reparaciones);
  plegados: **cuarentena** (poner número y preparar, recuperado en planta / no hay que repararlo, con «¿habéis sacado el pistón?» → pistón
  salvado en la zona de usados), llegados por revisar, en el taller (plazo y retrasos), **modelos** (grupos que comparten máquina, en planta
  − cuarentena, mínimo, PEDIR k; cambiar mínimo, precio e inyectoras) y sin código grabado. En Hoy, los avisos de ejes. Cuentas en
  `src/almacen/ejes.ts`. Migración **0043** (`eje_modelos`, `ejes`, `eje_reparaciones`, `eje_cuarentena`; la cuarentena sale sola de un
  cambio de pistón con motivo de cuarentena o «queda en el eje», y se junta con una a mano de esa máquina en ±7 días; ajuste «ejes»).
  Copia ampliada (modelos con sus inyectoras «F62-15-16», ejes, reparaciones, cuarentena abierta/recuperada/preparada, ajuste).
  Pruebas: BD 84 (45) y 89; `ejes.spec.ts` (7).
- **Ejes, tanda 2a hecha (28/11, solo pantallas, sin migración):** «⋯ Más» → **Recuento de ejes** (modelo a modelo: Lo veo / En máquina /
  En taller / Preparado / Dar de baja, alta de uno que no sale, cuadre con las máquinas del grupo; al guardar cierra o anula las
  reparaciones abiertas y apunta `contado`) y **Revisar ejes por código** (empezar revisión = ajuste `ejes.revision_desde`; escribir el
  código grabado —da igual puntos y guiones—, avisa si ya estaba revisado —dos ejes con el mismo código—, pasa a planta, «puesto en la
  F..» o «es repuesto», alta si no existe; cuadre por grupo con «está en el taller / en máquina / baja»). Plegados **Costes de
  reparación y ahorro** (este mes / mes pasado / año / 12 meses: coste = importe del albarán o precio del modelo; ahorro = cuarentenas
  recuperadas en planta; pistones salvados = usados «saca» × valor del Ø; perdidos en el taller = enviados con desperfecto «agarrotado»;
  por modelo y por mes; Excel de 7 hojas y copiar resumen) y **Análisis de reparaciones** (por mes del año, los 10 ejes que más van,
  plazo y NO-OK por albarán). Cuentas en `src/almacen/ejes.ts`, pantallas en `src/almacen/EjesRecuento.tsx`; `ejes.spec.ts` (11).
- **Ejes, tanda 2b hecha (28/11, sin migración):** **Previsión de ejes** en Almacén → Previsión (plegado «Ejes de inyección»: por grupo,
  mínimo = puestos + Poisson del ritmo del último año × plazo del taller —mediana de traer→recibido si hay 5, si no 7 días— al nivel de
  servicio; ideal = para aguantar un mes; «pedir N» / «faltan N»; ficha con las cifras) y «Aplicar lo sugerido» pone también el mínimo de
  los modelos de eje. **Albarán del taller con foto** (botón «📷 Albarán» en Ejes): el móvil lee el texto con Tesseract.js 5.1.1 desde
  jsdelivr (gratis, como la vieja; la foto no sale del móvil), busca el código grabado de los ejes que están en el taller, el nº de
  albarán y la fecha, avisa si ese albarán ya entró; los marcados quedan «Llegado, por revisar». `src/almacen/ocr.ts` (en las pruebas,
  `window.__OCR_MOCK`). El lector de verdad no se ha podido probar desde la sesión (la red no llega a jsdelivr). `ejes.spec.ts` (13).
  **Pendiente de Ejes:** planos (necesita guardar archivos en Supabase: migración nueva). **Cristian (29/11): los planos se dejan para más
  adelante** (los de ejes y los de barras, juntos).
- **Trozo 2c BARRAS Y HORNO hecho; 0044 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; ajuste con 3 secciones, la barra BE-04 ×2 rota en la F27 guardada, tolvas quitadas igual que la vieja: hierro 3, refractaria 1):** decidido por Cristian: **un apartado
  «Barras y horno» con pestañas** (las secciones del ajuste `recambios`: Barras, Tornillos, Horno; cada una = las piezas de una familia).
  Cifras (referencias, en stock, para pedir, cambios 30 días); **Registrar cambio** (fecha, inyectora, pieza —primero las de esa máquina; si
  no tenía, se le asigna sola—, cuántas con botones hasta las que lleva la máquina, motivo con aviso si falta y «Otro» escrito, de qué
  almacén —producción de su nave con stock—, responsable con «No se sabe»); si es rotura de barra: **guardar para recuperar o chatarra** y
  «también se ha roto el tornillo tope» → `almacen.apuntar_cambio_recambio` (salidas + barra guardada a la vez). **Barras rotas para
  recuperar** (guardadas, en el taller, recuperadas este año, gasto, ahorro frente a nuevas; mandar al taller; «han vuelto» convertidas
  en otra barra, con importe y albarán, y las que no a chatarra → `almacen.apuntar_vuelta_fuera`). **Tolvas del horno** (quitadas =
  las de partida + cada cambio − las enviadas; en el taller; enviar; han vuelto; sin arreglo; corregir quitadas). Plegados: las piezas
  (horno por grupos), por inyectora (qué lleva, últimos cambios, registrar cambio en ella) y últimos cambios (60 días). **Ajustes →
  Barras y horno**: secciones (nombre, familia, cuántas por máquina, se recuperan, lleva tolvas, grupos), motivos, motivos de rotura y
  cómo se reconocen las tolvas. Migración **0044** (`almacen.fuera`, `almacen.fuera_vueltas`, `_asignar_maquina`, las dos RPC, ajuste
  `recambios`); copia ampliada (ajuste con las listas de la vieja y las tolvas quitadas, barras rotas guardadas `alm_brec`). Pruebas: BD 84
  (49) y 90 (15); `recambios.spec.ts` (6). **No hecho (va con Averías, trozo 4):** preguntar si el cambio fue una avería y revisar los
  cambios de horno que apunta Limpieza; pedidos al proveedor con plano (con los planos); leer albarán de consumibles con foto.

- **Trozo 2d CONTENEDORES hecho; 0045 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; 90 contenedores idénticos a la vieja, las 33 máquinas en su largo del panel):** decidido por Cristian: **apartado
  propio «Contenedores»**. Como la vieja: cifras (contenedores, en la estantería, puestos, en el taller), aviso de tipos sin ninguno de
  repuesto, **el panel de la pared** (largo × Ø: cuántos hay en la estantería, en rojo si ninguno; tocar → los de ese tipo y dar de alta),
  **Cambio en una máquina** (solo los de su largo, primero los del Ø del pistón de esa máquina —el último cambio de pistón— y los de la
  estantería; avisa si el Ø no coincide; el que estaba va a la estantería, al taller o de baja; «solo quitar») → `almacen.cambiar_contenedor`
  con historial, **inventario rápido** (tipo y tocar los números grabados), plegados: qué lleva cada máquina, todos con buscador, qué
  largo lleva cada máquina; **ficha** (tipo, número, dónde está, pegatina, lo grabado, notas, ponerlo en una máquina, historial).
  **Ajustes → Contenedores**: largos (letra, mm, color, máquinas), Ø del panel, tipos que existen y pegatinas. Migración **0045**
  (`almacen.contenedores`, `almacen.contenedor_cambios`, `cambiar_contenedor`, ajuste `contenedores`); copia ampliada (el panel de la
  vieja como ajuste —sus máquinas por número— y los 90 contenedores). Pruebas: BD 84 (53) y 91 (14); `contenedores.spec.ts` (6).
  **Con esto, el trozo 2 del Almacén está hecho** (salvo los planos, aplazados).

- **Contenedores: pegatinas y ampliar en el taller (29/11, pedido por Cristian); 0046 APLICADA por Claude con el «sí» de Cristian, y la roja puesta en el ajuste (29/11):** pegatinas verde,
  naranja y **roja** (ajuste `contenedores.pegatinas` + `pegatina_retirar`, cambiables en Ajustes). Roja = se retira: al ponerla, la app
  pregunta si se puede ampliar a un Ø mayor (sí → «para mandar al taller»; no → de baja). Decidido por Cristian: **las rojas no cuentan como
  repuesto** en el panel y **al volver ampliado se le graba un código nuevo** (otro tipo del mismo largo con Ø mayor y el siguiente número
  libre, que se puede cambiar; su historial dice el de antes). Plegado «Taller» (para mandar con «Mandar al taller» —fecha, taller,
  albarán— y los que están allí con «Ha vuelto»: ampliado o no se pudo → baja), aviso de rojas puestas en máquina («cámbialo»), filtro por
  pegatina, la pegatina con su color en todas las listas, historial de pegatinas y taller en la ficha, y en **Hoy**: rojas puestas, para el
  taller y tipos sin repuesto. Migración **0046** (`almacen.contenedor_eventos`, `almacen.evento_contenedor`); la copia pone la roja en el
  ajuste la primera vez (el ajuste ya aplicado hay que ponerlo al aplicar la 0046). Pruebas: BD 92 (10); `contenedores.spec.ts` (8).

- **Trozo 3a ACEITES Y CONTADORES hecho; 0047 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; 171 lecturas idénticas a la vieja, 8 apuntes de GRG, 1 del depósito, 10 productos con su grupo):** decidido por Cristian: el trozo 3 **por partes**
  (3a aceite y glicol, 3b agua, 3c ronda de consumos). Apartado **Almacén → Aceites**: cifras (lecturas de hoy, próximo pedido, lecturas raras
  en 30 días), avisos (falta la de hoy, consumo raro, desfase de los GRG o del depósito, GRG casi vacío, cambio de GRG sin salida en el
  almacén); **Apuntar lecturas** por nave (o el agua aparte): «antes …», «= N l», avisa antes de guardar si marca menos, si se dispara o si
  parece la de otro contador; corregir o borrar las de un día; al guardar pasa a la nave que falta; en la nave de los GRG, «se ha cambiado»
  (nivel del de abajo) o «solo apunto el nivel» (arriba y abajo) con Lleno/¾/½/¼. Plegados: contadores (última lectura, último consumo,
  este mes), consumo por día y por mes, **cotejo con los GRG**, **glicol · depósito** (recargas con kg, densidad y nivel antes y después;
  niveles), **previsión y pedido de aceites** (gasto real de 60 días si hay 14 de lecturas, lo del almacén + lo puesto, dura, pedir el…;
  «poner de mínimo 1 GRG») y los productos de cada grupo. «⋯ Más»: empezar de nuevo un contador. En **Hoy**, sus avisos.
  **Ajustes → Aceites y contadores**: dar de alta y cambiar contadores (nave, grupo, artículo, densidad, litros del GRG, laborables o todos
  los días), grupos de productos, nave de los GRG, plazo por defecto y depósito. Migración **0047** (`almacen.contadores`, `lecturas`,
  `grg_niveles`, `depositos`, ajuste `aceites`); copia ampliada (los 11 contadores de la vieja —5 por nave y el agua— con su aceite,
  densidad y «empezar de nuevo», lecturas, GRG, depósito y el grupo de cada consumible). Pruebas: BD 84 (60) y 93 (11); `aceites.spec.ts` (6).

- **Trozo 3b AGUA Y FOTO hecho; 0048 APLICADA, pistas puestas en los 11 contadores y función «almacen-contador» INSTALADA por Claude con el «sí» de Cristian (29/11; sin sesión responde 401; la lectura de verdad la tiene que probar Cristian con una foto):** decidido por Cristian: **función nueva**
  `almacen-contador` (copia de «leer-contador» de la vieja con los permisos de la nueva; usa los secretos CF_ACCOUNT_ID y CF_AI_TOKEN que ya
  hay en colada-mapri; si lo leído no cuadra con la última lectura prueba otro modelo). Botón 📷 junto a cada contador que tenga **pista**
  (`almacen.contadores.pista`, en Ajustes: cómo es y qué número leer; la copia pone las de la vieja): el número se pone en la casilla para
  comprobarlo; si no cuadra, no se pone y avisa. Plegado **Contador del agua** (última lectura, último consumo, este mes, mes pasado, al día
  en 30 días y cada lectura con «marca menos / mucho más», tocar para corregir). El aviso de «falta la lectura de hoy», solo entre semana
  (como la vieja). Migración **0048** (`contadores.pista`, `almacen.contador_para_foto`). Pruebas: BD 93 (13), 84 (61); `aceites.spec.ts` (8).

- **Trozo 3c RONDA DE CONSUMOS hecho; 0049 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; los 10 pasos en el orden de la vieja, la granalla con su artículo y almacén, 6 marcas = vieja). Con esto el trozo 3 está hecho:** apartado **Almacén → Ronda** (quien apunta):
  «N de M · siguiente: …» con barra, cada paso plegado (se abre solo el siguiente): **contadores** (cada uno se guarda solo al salir de la
  casilla, con 📷 si tiene pista; si la lectura es rara avisa y «Está bien, guardar»), **pistones de una nave** (cambios desde la última vez
  que miraste, «＋ Apuntar cambio de pistón», «✓ Revisado, no falta ninguno»), **consumo de un artículo** (granalla: «＋ Apuntar sacos»
  abre la salida con el artículo, el almacén y un saco; «Ninguno») y **hecho** (con un enlace opcional; el aluminio, mientras Coladas no
  esté en la app nueva). Hecho = por los datos de hoy o por la marca. Tarjeta en **Hoy** y barra «‹ Volver a la ronda» en las demás
  pantallas del Almacén mientras está empezada. **Ajustes → Ronda de consumos**: subir/bajar, cambiar (título, qué se hace, contadores,
  nave, artículo, almacén, cantidad de uno, enlace), añadir y quitar pasos. Migración **0049** (`almacen.ronda_marcas`, ajuste `ronda`);
  copia (los 10 pasos de la vieja en su orden y sus marcas). Pruebas: BD 94 (5), 84 (63); `ronda.spec.ts` (5).

- **Trozo 4a AVERÍAS hecho; 0050 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; 12 averías = vieja, 12 de sus 15 enlaces —los otros 3 apuntaban a un pistón y dos cuarentenas que ya no existen en la vieja—, 2 de Limpieza revisados):** decidido por Cristian: el trozo 4 **por partes** (4a averías,
  4b informes de consumo por persona). Apartado **Almacén → Averías**: cifras (abiertas, averías y coste del periodo, evitables; los € solo
  con permiso de precios), este mes / este año / 12 meses, «Abrir avería» (máquina, fecha, qué se ha roto con botones), aviso de las que no
  tienen causa, abiertas, por causa / máquina / qué se rompe y todas. **Ficha**: qué, causa (botones del ajuste + «Otra» escrita; pone sola
  si suele ser evitable), ¿se podía evitar?, turno o responsable, nota, lo cambiado por ella con su coste (salida = cantidad × precio;
  pistón; eje = importe del albarán o precio de reparación del modelo, aprox.; cuarentena recuperada = 0), añadir un cambio de esa máquina
  (15 días antes) o quitarlo, «se repite» (misma máquina y lo mismo en 60 días), cerrar (avisa si no tiene causa), abrir de nuevo, borrar
  (quien corrige). **«¿Es por una avería?»** al apuntar un cambio de pistón o de barras/horno con un motivo del ajuste (ROTURA…): añadir a
  una abierta de esa máquina, abrir una nueva o «no, es desgaste normal». **Cambios de horno de Limpieza por revisar** (los copiados de la
  vieja con «hor_»): «No es avería» o «Es avería». En **Hoy**: los de Limpieza por revisar y las averías sin causa. **Ajustes → Averías**:
  causas y si son evitables, motivos que preguntan, lo que más se rompe, cómo se reconocen los de Limpieza. Migración **0050**
  (`almacen.averias` con número solo, `averia_enlaces` —cada cosa en una sola avería, se quita si se borra el apunte—, `averia_revisados`,
  ajuste `averias`); copia (las 12 averías de la vieja con lo que cuelga de ellas, y los de Limpieza ya revisados). No hecho de la vieja:
  pistas para la causa, «investigar» y «apuntar acción». Pruebas: BD 95 (12), 84 (66); `averias.spec.ts` (5).

- **Trozo 4b INFORMES POR PERSONA hecho; 0051 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; 2 personas con 91 y 11 productos = vieja; en la vieja no se había marcado ningún envío). Con esto el trozo 4 está hecho:** apartado **Almacén → Informes**: «Informe para
  …» de cada persona (desde el día siguiente al último enviado; texto con RESUMEN —el total y su reparto por nave—, POR NAVE y DETALLE —fecha,
  nave, producto, cantidad, máquina, nota—; copiar, «Enviar por correo» con el texto escrito, «Marcar como enviado») y **«Qué lleva cada uno»**
  (personas, su correo y sus productos tocando el nombre). La nave de cada consumo: la del apunte, la de su máquina o la del almacén. Los
  pistones van en su informe (Pistones). Sin tablas nuevas: ajuste `informes` (personas, artículos, último envío); migración **0051** solo
  deja guardarlo. La copia saca las personas de lo marcado en cada artículo de la vieja (ficha «informar»), con su nombre puesto en
  mayúscula desde ese código (no se escriben nombres en el repositorio) y el último envío. Pruebas: BD 96 (3), 84 (67); `informes.spec.ts` (3).

- **APROBACIONES hechas; 0052 y copia APLICADAS por Claude con el «sí» de Cristian (29/11; ajuste = vieja: desde 7/11, más de 300 €, bajas de ejes; salen 6 salidas por aprobar; la vieja no tenía marcas ni ejes de baja). La persona que aprobaba en la vieja aún no es usuaria de la nueva: aprobará cuando entre con el rol de encargado o administrador.** Decidido «con un permiso»: `almacen.aprobacion.dar`
  (de partida, encargado; el administrador por su `*`). Piden visto bueno las **salidas de más de X €** (cantidad × precio) y las **bajas de ejes**
  (`ejes.baja_en`, lo pone un disparador al dar de baja), desde la fecha del ajuste `aprobaciones` (`desde`, `salida_eur`, `baja_eje`).
  El apunte cuenta desde el principio: esto es solo el visto bueno. Tabla `almacen.aprobaciones` (solo se añade; la última marca manda:
  ok aprobado, no rechazado con motivo, corr corregido —este lo pone quien apunta—); `almacen.por_aprobar(empresa)` da la lista (los € solo
  a quien ve precios o aprueba). Apartado **Almacén → Por aprobar** (pendientes, rechazados «hay que corregir», últimos vistos), avisos en
  **Hoy** (pendientes a quien aprueba; rechazados a todos) y **Ajustes → Aprobaciones**. La copia trae el ajuste de la vieja (`aprob`) y la
  baja de los ejes. Pruebas: BD 97 (9), 84 (68); `aprobaciones.spec.ts` (4).

- **LEER EL ALBARÁN CON FOTO hecho; 0053 y copia APLICADAS y función `almacen-albaran` instalada por Claude con el «sí» de Cristian (29/11; 13 textos aprendidos = vieja).** Botón
  **«📷 Leer albarán»** en **Almacén → Apuntar** (decidido por Cristian). Solo gratis: la IA de Cloudflare (función nueva `almacen-albaran`,
  mismos secretos que los contadores; modelo con `CF_MODELO_ALBARAN`) y, si falla o se gasta el cupo, el lector del móvil (Tesseract)
  con las reglas de cada proveedor (`contacto.albaran_lee`; proveedor por su CIF o su nombre). La app manda el catálogo con ids cortos y la
  pista de cada proveedor (`contacto.albaran_pista`). Revisión: proveedor, nº, fecha, almacén y cada línea (marcar, artículo, cantidad;
  pistones nuevos o recuperados); avisa si el albarán ya está y de cantidades raras (hay que confirmarlas). Lo confirmado se aprende en
  `almacen.albaran_textos` (texto normalizado → artículo). **Recuperación de pistones** (decidido: también aquí): entran como recuperados con
  su Ø nuevo y, si cuadra con lo que hay en el taller, se apunta la llegada en Pistones usados (`apuntar_usados` «recep»). La copia trae lo
  aprendido en la vieja (`albMap`). Pruebas: BD 98 (11), 84 (69); `albaran.spec.ts` (4). La IA y el lector de verdad hay que probarlos con el móvil.

- **PISTAS DE LAS AVERÍAS hechas (29/11; sin migración, ya en marcha al publicarse).** En la ficha de cada avería, «Pistas para la causa»
  (como pistasAveria de la vieja), sacadas de lo apuntado: 1) cuánto duró el pistón enlazado frente a la mediana de esa máquina (menos de la
  mitad = aviso: «suele ser cómo se ha trabajado»); 2) roturas de pistón y averías de esa máquina en los 60 días anteriores (2 o más = «se
  repite»); 3) quien hizo ese cambio: sus cambios en 90 días y su % de roturas frente a los demás. «Rotura» = los motivos que preguntan «¿es por
  una avería?» (Ajustes → Averías; nada escrito en el código). Pruebas: `averias.spec.ts` (6). Sigue sin hacer de la vieja: «Investigar» y
  «Apuntar acción» (conclusiones que se comprueban a las N semanas), que es un apartado aparte.

- **INVESTIGAR Y APUNTAR ACCIÓN hechos; 0054 APLICADA por Claude con el «sí» de Cristian (29/11; RLS con 4 políticas e historial; en la vieja no había ninguna acción: nada que copiar).**
  Decidido por Cristian: **apartado + fichas** y **completar tocando el apunte**. Apartado **Almacén → Investigar** (máquina, artículo, nave o
  familia → panel de los últimos 90 días; debajo, acciones en marcha y cerradas), botón «🔎 Investigar» en la ficha de cada **avería** (máquina,
  desde 2 meses antes; con «Apuntar acción» unida a la avería) y en la del **artículo**. El panel (`src/almacen/investigar.ts`, como datosInv de
  la vieja): cambios de pistón, salidas (sin las de los cambios de pistón) y ejes al taller; mide en unidades, € o apuntes; periodo y «comparar
  con» lo normal (12 semanas antes), el periodo anterior o el año pasado; lo que llama la atención (cuánto más o menos, motivo disparado, una
  máquina con la mitad, artículo que antes no se gastaba, casi todo de una persona, apuntes de averías), lo que falta (motivo —pistones y
  familias de Barras y horno—, responsable, máquina, precio), cuándo (14 semanas o 12 meses), repartos que se tocan para bajar («‹ Atrás») y
  cada apunte (quien corrige completa el motivo y quién). **Apuntar acción**: causa (propuesta), acción, quién y comprobar en 2, 4 u 8
  semanas; guarda el gasto al día de entonces. En **Hoy**, «N acciones para comprobar»; la ficha compara el gasto al día desde entonces
  (±20 %) y se cierra con «Ha funcionado», «No ha funcionado» o «4 semanas más». No hecho de la vieja: el cambio de molde como pista (la app
  nueva aún no tiene moldes), las desviaciones del cierre y «Investigar esto» desde Consultas. Tabla `almacen.acciones` (0054).
  Pruebas: BD 99 (9); `investigar-almacen.spec.ts` (6).

### Día del cambio del Almacén (29/11) — EN CURSO
Decidido por Cristian: **primero unir Limpieza y Almacén** (en la vieja Limpieza descuenta sola del almacén: 98 salidas en 6 semanas; la
Limpieza nueva no lo hacía), luego los hornos y luego la lista del día del cambio. Por partes:
- **Parte 1, tareas que gastan material, hecha; 0055 APLICADA por Claude con el «sí» de Cristian (29/11): las 11 habituales con su material (= vieja, leída de limpieza-cie sin tocarla), ajuste `consumos` con los 9 aceites, taladrinas y jabones desde Baldas y el Pistonwax reponiendo N1A (Nave 1) o N2 (Nave 2), «desde» VACÍO (no descuenta hasta el día del cambio); 0 consumos y 0 salidas.** Puente por el núcleo (ningún módulo toca
  las tablas de otro): `nucleo.consumos` (lo que una unidad gasta de un almacén; solo lo escriben los disparadores de los módulos con
  `nucleo.apuntar_consumo`/`quitar_consumo`; sin acceso por la API), `nucleo.articulos_para_consumo` (artículos de las unidades con almacén).
  **Limpieza:** la tarea dice qué gasta (artículo de la Fábrica) y cuánto (vacío = lo pone quien la hace, con la nave: «Terminar» lo pide);
  al terminarse, su consumo; si deja de estar hecha o se borra, se quita; si se corrige la cantidad, se corrige. Lo copiado de la vieja
  (con origen) no descuenta: su salida ya viene en la copia del almacén. **Almacén:** cada consumo es una salida (origen `consumo:<id>`)
  del almacén del ajuste `consumos` (o el principal del artículo, o el general), con la máquina y la nave de la Fábrica (por código y
  nombre) y «quién» en `extra`; **reponer** (Pistonwax): lo que había en el punto de esa nave se da por gastado y lo repuesto pasa del
  almacén de origen al punto (como la vieja). **Solo desde la fecha «desde»** del ajuste (Ajustes → «Lo que gasta Limpieza»), que se pone
  el día del cambio: así lo que se prueba en paralelo no descuenta dos veces. La copia semanal de tareas trae ya el artículo y la cantidad
  de la vieja (`alm_art`/`alm_cant` → `almacen.equivalencias`; avisa si falta el artículo). Comprobado con los datos de verdad (29/11): los
  11 artículos de las 11 habituales activas, Baldas y los puntos N1A/N2 existen en la nueva. Pruebas: BD 100 (14), 79 (13);
  `midia.spec.ts` (+2), `limpieza.spec.ts` (+1), `aprobaciones.spec.ts` (+1).
- **Parte 2, HORNOS hecha; 0056 APLICADA por Claude con el «sí» de Cristian (29/11): 33 hornos (F30 no: en la nueva es inyectora), 704 piezas en 26 hornos y 9 motivos, leídos de la vieja sin tocarla; los 33 tienen su máquina en la Fábrica; p. ej. H-F29: Cono = cono CCP-040 + 2 juntas JPC-375 + 1 JPF-365; Tolva = hierro o refractaria (se elige). Sin la fecha «desde» del almacén, todavía no descuenta.** Decidido: **«lo justo para el cambio»** (la ficha con QR,
  «toca vaciar» y el gasto en €, después). En **Mi día → «Horno»**: qué horno, qué se ha hecho (Vaciado y/o «Cambio de <grupo>»), por qué
  (los motivos), las piezas (salen marcadas las «de siempre» del grupo, con su cantidad; las demás se marcan), qué día y cuánto ha llevado;
  va por la cola sin red (`limpieza.registrar_horno`, con id del móvil: no se repite). Queda como trabajo hecho (`accion`, `motivo`,
  `piezas`) y cada pieza es un consumo del núcleo (grupo `horno:<trabajo>`, motivo con su código) → salida del almacén con la máquina de la
  Fábrica (H-F29 → F29, columna `limpieza.hornos.maquina`), su nave y el motivo; **Averías** las muestra en «Cambios de horno de Limpieza por
  revisar». Apartado **Limpieza → Hornos**: hornos, a qué máquina va su gasto, piezas por grupos (artículo, cuántas, si sale marcada) y
  **motivos** con su código (ATASCO, ROTURA, FALLO, FUGA, DESGASTE, PREVENTIVO, OTRO). Todo filas (`limpieza.hornos`, `horno_piezas`,
  `horno_motivos`). La copia semanal de tareas trae los hornos de la vieja (solo las máquinas que en la nueva son de tipo horno), sus piezas (`recambios` → grupos Cono —cono y juntas—, Tolva
  —hierro o refractaria, se elige—, Dosificador, Juntas, Resistencia, Centrador, Centrador Westofen, Conexión estrella, Conexión fase,
  Otras piezas) y los 9 motivos (la primera vez). Comprobado (29/11): los 43 artículos de las piezas de la vieja están en la nueva.
  No hecho de la vieja: descontar solo las juntas que falten si ya se cambiaron ese día en ese horno. Pruebas: BD 101 (11), 79 (17);
  `midia.spec.ts` (+1), `limpieza.spec.ts` (+1).
- **INYECTORAS Y HORNOS, LISTA Y FICHA (29/11, con las fotos de la vieja que mandó Cristian; sin QR). 0057 APLICADA por Claude con el «sí» de Cristian (29/11): 28 precios en el núcleo; los 33 hornos con vaciado cada 180 días, modelo y capacidad de la vieja; lo hecho y el motivo en 37 trabajos de horno ya copiados (6 vaciados; el 7.º llega con la próxima copia). La lista da 72 máquinas, 31 con limpieza apuntada y 27 hornos con el vaciado sin fecha.**
  Decidido: inyectoras también, limpiado y vaciado, qué se descuenta y gasto, y «+ Abrir OT». En **Mi día → «Máquinas»**: «Inyectoras y
  hornos» (buscar, Todos / cada tipo / «Toca vaciar (N)»; en cada una «Limpiado hace N días» o «Nunca limpiado», nave, quién, OT abiertas y,
  en los hornos, el vaciado: sin fecha / atrasado / «vaciar antes del…» 30 días antes / al día, como la vieja; `limpieza.maquinas_estado`).
  **Ficha** (`limpieza.maquina_ficha`): tipo, nave, modelo, capacidad, vaciado, OT abiertas, lo último de cada cosa, **qué se descuenta en
  cada cambio** (por grupos, con € para quien los ve: administrador de Limpieza y responsable de equipo), **gasto de este horno** (este mes,
  este año, todo: cambios por grupo y €), historial; botones **«+ Abrir OT»** (`limpieza.abrir_en_maquina`: trabajo pendiente en esa máquina,
  para uno mismo o, quien reparte o su responsable, para otro; con piezas, se descuentan al terminarla) y **«Registrar en el horno»**.
  Los € salen de `nucleo.precios_consumo`, que mantiene el Almacén (disparador en `almacen.precios`). `limpieza.hornos` + `vaciar_dias`,
  `vaciado_ref` (último vaciado de antes de la app), `vaciado_excepcion`, `modelo`, `capacidad_kg` (Limpieza → Hornos para cambiarlos; la copia
  los trae de la vieja: 180 días en los 34). Ojo (29/11): en la vieja solo 7 hornos tienen un vaciado apuntado; para los demás se puede poner
  el último vaciado conocido. La copia de trabajos trae lo hecho en cada trabajo de horno (`accion`) y el motivo.
  Pruebas: BD 101 (18), 79 (18), 78 (15); `midia.spec.ts`.
- **TERMINAR UN TRABAJO EN UN HORNO CON TODO LO HECHO (29/11, pedido por Cristian; 0058 APLICADA por Claude con su «sí», comprobada con la ficha del H-F15).** En todos los hornos
  salen todos los cambios (los grupos de piezas de todos los hornos; si ese horno no tiene piezas para ese cambio, avisa de que no
  descuenta nada, como los «hornos abiertos» de la vieja). Al **terminar** una OT de cambio salen marcadas sus piezas y se desmarca lo que
  no se cambió; al terminar **cualquier trabajo en un horno** (su limpieza) «¿Se ha cambiado algo?» → cambios, motivo y piezas, que se
  descuentan (queda «Limpieza + Cambio de cono»). El **detalle del trabajo** enseña lo hecho, el motivo, las piezas, la checklist, el aviso y
  las **fotos**; en la ficha de la máquina cada línea del historial se toca y abre ese detalle (para el encargado y los jefes; las fotos,
  quien puede ver ese trabajo). Migración **0058** (`terminar` con `p_piezas`, `p_cambios`, `p_motivo`; `mi_dia` con `piezas_info` y
  `horno_id`; `maquina_ficha` con checklist, aviso y fotos). Pruebas: BD 101 (22); `midia.spec.ts` (+3).
- **Parte 3, LISTA del día del cambio del Almacén hecha (29/11)**, dentro de `docs/dia-del-cambio.md` (una sola lista): cuándo (antes del
  turno), la última copia del Almacén, comprobarlo con `scripts/dia-del-cambio/comprobar-almacen.sql` (solo mira: stock pareja a pareja de
  lo copiado, movimientos vieja/nueva, lo apuntado a mano en la nueva, si ya descuenta lo de Limpieza y consumos/salidas; probado el 29/11
  con los datos de verdad: 0 distintas en 122 parejas, 687/687), encender «Lo que gasta Limpieza» con la fecha del día, invitar a las dos
  personas del almacén viejo (decidido: **Encargado** quien apunta y **Solo lectura** quien consulta), avisar a los de hornos (los QR abren
  la vieja), comprobar al acabar el día; después, se acaban las copias y queda lo pendiente (ficha del horno con QR, «toca vaciar», gasto en €, planos).
- **PLANOS DE BARRAS Y DE EJES (29/11, pedido por Cristian: «todo menos dibujar encima»; 0059 APLICADA por Claude con su «sí» el 29/11, comprobada: 17 barras con revisiones y 18 con medidas, 16 modelos).** Como la vieja:
  en la ficha de cada barra (o tornillo) y en cada modelo de eje (Ejes → Modelos → «Plano …») el cuadro **Plano** con la revisión vigente
  (Rev. 01, 02…), su miniatura, las cotas críticas y «Modificado hace N días» si cambió en el último mes. **Cambiar medidas** dibuja el plano
  solo con ellas (el dibujo es el de la vieja pasado tal cual, `src/almacen/planos-dibujo.ts`) y rellena «qué cambia» con las medidas tocadas;
  **Subir plano** guarda un PDF o foto (almacén de archivos `almacen`, `<unidad>/planos/…`); las dos piden quién y guardan por qué, cotas
  críticas y el stock que había. **Historial** (no se borra nada) con las diferencias de cotas, **ver** (acercar), **descargar** (PNG A4)
  e **imprimir**. En Barras, plegable **«Modificaciones de planos»**. Ajustes → **Planos**: nombre y material del cajetín y qué familias
  llevan plano (nada de la planta en el código). Permiso nuevo **`almacen.plano.editar`** (encargado). Los 34 planos de la vieja ya están en
  la nueva (17 barras con revisiones y 16 modelos); el único archivo subido en la vieja (una foto) no se puede traer: sale como
  «archivo de la app vieja». La copia semanal respeta las revisiones hechas en la nueva. Migración **0059**; pruebas: BD 102 (10);
  `planos.spec.ts` (6). Ajuste «planos» puesto en la base de datos (nombre y material del cajetín; familia de barras y tornillos).

## Fase 4: Coladas (Fábrica) — EN CURSO (empezada el 29/11)
Decidido por Cristian (29/11): **lo más parecida posible a la vieja** (mismos apartados, botones, cuentas y textos), pero **sin nada de la
planta en el código** (naves = nucleo.centros, aleaciones = coladas.aleaciones con color y palabras, relevos = nucleo.turnos, proveedores del
núcleo, mínimos y granalla en Ajustes). **De momento solo la usa el administrador** (los permisos coladas.* ya están; los operarios no entran).
Plan: 6 trozos hasta el 9/12 (1 base y stock, 2 el día a día, 3 entradas, 4 el mes, 5 plan, 6 consultas); el día del cambio, antes del 1/1.
- **Trozo 1 hecho (29/11; 0063 APLICADA y 1.ª copia pegada por Claude con su «sí»: 58 coladas, 723 apuntes —555 consumos, 61 entradas, 35 ajustes, 66 de granalla, 6 traslados—, 2 meses cerrados, 3 relevos y 6 proveedores de aluminio nuevos; **0 coladas con fardos distintos**; falta que Cristian exponga `coladas` en «Exposed schemas»):** migración **0063** (esquema
  `coladas`: aleaciones, coladas, apuntes E/C/A/G/T como en la vieja, meses cerrados con su candado en la base de datos, ajustes mínimos y
  granalla, permisos). Copia `scripts/copia-semanal/coladas.sql` (lee public.docs lotes/mov/cfg; la vieja manda; crea relevos, aleaciones y
  proveedores de aluminio que falten; comprueba los fardos de cada colada). Pantallas: **Stock** con mosaicos (cada nave y aleación con sus
  días de material, granalla, stock de un día, mínimos), stock de cada línea con sus coladas (FIFO), **ficha de la colada** con su historial
  y **ficha del albarán**, **editar/borrar un apunte** (respeta los meses cerrados), ajustar la granalla por recuento, mínimos y
  **Ajustes → Aleaciones**. Las cuentas del stock son las de la vieja tal cual (`src/coladas/datos.ts`); una prueba ejecuta las de la vieja
  (`pruebas/datos/coladas-vieja-saldos.js`) con los mismos datos y comprueba que salen iguales. Pendiente para el trozo 2: máquinas, falta
  por apuntar, parte del día, previsión y el «contado» del recuento en el stock de un día. Las fotos de albaranes de la vieja no se traen.
  Pruebas: BD 106 (14) y 107 (18); `coladas.spec.ts` (11).
- **Trozo 2a hecho (29/11; 0064 APLICADA el 29/11 y copia pegada otra vez: 136 cambios de máquinas, 26 «no hubo consumo», 0 coladas con fardos distintos):** apartado **Consumo** con mosaicos: **Por relevo** (el total de cada línea
  se reparte por FIFO; si se cambia la colada, «Fuera de FIFO» en la nota; pasa al relevo siguiente), **Por kilos** (los kilos de cada
  fardo, los raros, «sumar o sustituir»), **Apunte suelto** (avisa si hay una colada más antigua), **Falta por apuntar** (dos semanas hasta
  ayer, según los relevos de cada día y las máquinas en marcha; «No hubo consumo» y deshacer), **Consumo del mes** (frente al mes pasado,
  el año pasado y 6 meses) y **Diferencias de peso** (coladas acabadas con kilos de más o de menos y su ajuste). En **Stock**, mosaicos de
  **Máquinas** (en marcha o paradas, granalla, la aleación de cada una y el cargador de bebederos de cada nave) y **Previsión de gasto**
  (lo aprendido de los relevos, la recta por máquinas, el cargador roto). **Ajustes → Relevos de cada día de la semana** (en la vieja,
  escrito en el programa) y los % del cargador en Mínimos. Horneros: decidido que serán **fichas de trabajador de la Fábrica** (tanda 2b).
  Migración **0064** (`maquinas_eventos`, `paros`, ajustes relevos_semana, calendario y cargador); la copia trae los cambios de máquinas,
  los «no hubo consumo» y el calendario. Pruebas: BD 107 (25); `coladas-consumo.spec.ts` (8).
- **Tanda 2b hecha (29/11; 0065 APLICADA el 29/11 y copia pegada: 34 recuentos con sus 128 coladas contadas, igual que la vieja; 15 horneros, todos con ficha nueva porque ninguno coincidía con las fichas de la Fábrica; 2 semanas y 1 cambio de un día):** en **Consumo**, **Recuento diario** (cada nave: el total de la hoja de cada
  relevo desde el último recuento, lo ya apuntado se resta solo; los fardos contados de cada colada con su «Por FIFO»; avisa si no cuadra,
  apunta el consumo de cada relevo en las coladas que han bajado, «Fuera de FIFO», pesos por colada si han bajado varias, deja cada colada
  en lo contado con un ajuste y su motivo, o como **fardo pendiente de etiqueta**; luego la otra nave y el **parte para compras**) y
  **Horneros** (fichas de trabajador de la Fábrica; quién está en cada relevo en sus dos puestos, horno y cuchara; la semana siguiente sale
  girando los relevos con el ajuste «rotacion»; cambios de un día; dar de alta, renombrar y quitar). En **Stock**, **Parte del día**
  (cada nave y aleación, granalla; copiar y mandar por WhatsApp o correo, con el destinatario en el ajuste «envio_parte») y la columna
  **Contado** en Stock de un día. **Ajustes → Rotación de los horneros**. Migración **0065** (`recuentos`, `horneros`, `horneros_semana`,
  `horneros_dia`, permiso `coladas.hornero.editar`, `horneros_lista`, `fichas_sin_hornero`, `nuevo_hornero`, `renombrar_hornero`, ajustes
  rotacion y envio_parte); la copia trae los recuentos (rdh y el último de cada nave), los horneros (por nombre a su ficha, o se le hace),
  sus semanas y cambios de un día, la rotación y a quién se manda el parte. Pruebas: BD 107 (39), 108 (29); `coladas-consumo.spec.ts` (15).
  Falta de la vieja en el recuento: «Ha subido del externo» y «Ha llegado un camión» (con el trozo 3) y las consultas por hornero (trozo 6).

- **Trozo 3 hecho (29/11; 0066 APLICADA el 29/11; 2 recuentos físicos de la vieja pasados; las 42 fotos que tienen los apuntes de Coladas están en el almacén `albaranes` y se ven):** pestañas **Entrada** y **Lotes**, como la vieja. **Entrada**: registrar un camión
  (colada nueva y su entrada de una vez, `registrar_entrada`): proveedor, nº, coladas, nave, aleación, dónde se descarga, kilos, báscula
  (diferencia con el albarán), fardos, fecha, «No se va a pesar», observaciones y **foto del albarán**; «No tengo el albarán todavía» (kilos
  estimados con los kg por fardo medios) y **Sin albarán → Completar** (`completar_entrada`); **Pendientes de pesar → Poner peso / No se va a
  pesar** (`poner_bascula`); granalla de cobre que llega y su ajuste. **Lotes**: cada nave en la nave y en el externo («Consumir ésta» /
  «Traer ésta primero»), albarán y foto, **Ajustar**, **Traer a nave** (entera o una parte, `subir_externo`), **Recuento físico** de toda una
  nave con la granalla (`coladas.recuentos_fisicos`) y coladas agotadas. En el **recuento diario**: «Ha subido del externo» y «Ha llegado un
  camión» (la entrada ya rellena y se vuelve al recuento). **Fotos**: las nuevas en el almacén de archivos `coladas`; las de la vieja
  (almacén `albaranes`, no se toca) ya se ven en la ficha y en Lotes (política solo de ver las que tiene algún apunte de Coladas). La copia
  trae los recuentos físicos (`cfg.recuentos`). Pruebas: BD 107 (41), 109 (21); `coladas-entradas.spec.ts` (7).
  Falta de la vieja en Entrada: el precio de cada entrada y los camiones previstos del Plan (trozo 5), el aviso de la nave en la que descarga
  cada proveedor (trozo 6) y **leer el albarán de la foto** (en la vieja con IA de pago: aquí haría falta una función con la IA gratis de
  Cloudflare, como la del Almacén; pendiente de decidir con Cristian).

- **Trozo 4a hecho (29/11; 0067 APLICADA el 29/11 y pasadas las cifras de la fábrica de octubre, 3 líneas, y los cierres de septiembre y octubre):** pestaña **Informes**, como la vieja. Arriba, las pestañas de los meses (al tocar uno,
  la **ficha del mes** para la auditoría: resumen por nave y aleación, camiones con su foto, consumo por día y relevo, subidas del externo,
  ajustes con su motivo, coladas a fin de mes, comparación con la fábrica y si está cerrado; Excel del mes). Mosaicos: **Cierre de mes**
  (inicial + entradas − consumo ± ajustes = final, con arranque e inventario como la vieja; **Antes de cerrar**: relevos sin consumo, sin
  albarán o sin foto, ajustes grandes, diferencias de peso, báscula, **recuento de cierre** (también guiado); **candado**: cerrar y reabrir
  el mes, `cerrar_mes` / `reabrir_mes`, permiso `coladas.mes.cerrar`; **Comparar con el cierre de la fábrica** (ajuste «fab») y **Consumo
  como lo calcula la fábrica**; granalla; **Excel del cierre** con sus 5 hojas, copiar resumen, enviar y CSV) y **Movimientos** (filtros,
  resumen, consumo por nave y relevo, detalle con editar, CSV). Aviso a partir del día 1 si el cierre del mes anterior no se ha mandado
  (ajuste «cierres»). La copia trae `cfg.fab` y `cfg.cierres`. Pruebas: BD 107 (43), 110 (12); `coladas-informes.spec.ts` (5).
  Diferencias: «Enviar por correo» manda el Excel con el menú de compartir del móvil (o lo descarga y copia el resumen): no hay correo gratis
  en la app nueva. El Excel no lleva colores ni celdas unidas. Falta la valoración en euros (trozo 5) y la tanda 4b (registro de cambios,
  informe anual, aprobaciones, repaso de la semana, gráficos).

- **Tanda 4b hecha (29/11; 0068 APLICADA el 29/11; pasados «más de 1.000 kg desde el 07/11» y los 2 vistos buenos de Cristian):** en **Informes**, mosaicos **Repaso de la semana** (relevos sin consumo, ajustes
  sin motivo con «¿por qué no cuadraba?» (`poner_motivo`), pendientes de pesar, fardos sin etiqueta de más de una semana, desvío de cada
  línea, coladas con kilos sueltos, sin albarán y báscula), **Registro de cambios** (`coladas.registro`, del historial del núcleo, con quién;
  también en la ficha del mes; permiso `coladas.historial.ver`), **Informe del año** (Excel con 5 hojas: resumen, camiones, por proveedor,
  ajustes y cierres), **Por aprobar** (los ajustes de más de X kg desde un día, ajuste «aprobaciones»; `coladas.aprobaciones` como en el
  Almacén; permiso `coladas.aprobacion.dar`, de partida administrador y encargado) y **Aluminio por mes** (gráfico de barras propio, sin
  librerías). La copia trae `cfg.aprob` y el visto bueno de cada ajuste. Pruebas: BD 107 (46), 111 (16); `coladas-informes.spec.ts` (9).
  Falta: el aviso al móvil de lo que hay por aprobar, los camiones del Plan en el repaso y los precios del informe del año (trozo 5).

- **Tanda 5a hecha (29/11; 0069 APLICADA el 29/11; pasados 13 precios = vieja, 4 nº de pedido y los 6 proveedores de aluminio):** pestaña **Precios** (permiso `coladas.precio.ver`; poner, `coladas.precio.editar`,
  de partida administrador y encargado), como la vieja: precio de cada mes por proveedor y aleación en €/kg (se guarda en €/t; lo vacío
  toma el del mes anterior, en gris), el **general** de cada aleación («Otros»; en la vieja solo AlSi12), el **nº de pedido** de cada proveedor,
  entradas sin precio y **precio para el cierre** (media de los camiones del mes; si no hay, de la tarifa). Tablas `coladas.precios` y
  `coladas.pedidos` (`poner_precio`, `poner_pedido`). **Valoración en euros** en el cierre (pantalla, resumen y Excel, con €/kg e importe de
  cada entrada) y en el informe del año (camiones y por proveedor, con el pedido). El precio y el importe al **registrar una entrada**.
  **Ajustes → Proveedores de aluminio** (ajuste «proveedores»; en la vieja, cfg.proveedores): los que salen en Entrada, Precios y el Plan.
  La copia trae precios (prov → AlSi9, provAz → AlSi12, azul → general AlSi12), pedidos y la lista. Pruebas: BD 107 (52), 112 (12);
  `coladas-precios.spec.ts` (4). Falta la tanda 5b (plan del mes, camiones, calendario de camiones, días de trabajo, proyección, pedido propuesto).

- **Tanda 5b hecha (29/11; 0070 APLICADA el 30/11; pasado el plan: 13 líneas de contratados con 58 camiones = vieja, 42 camiones en el calendario, 41 recibidos (5 sin entrada unida, igual que en la vieja), la nave de GRUPAL ART, 4 colores y las reglas de descarga):** pestaña **Plan**, como la vieja: el mes y mosaicos **Calendario de camiones** (cada día
  los fardos que habrá de cada línea al empezar, en rojo o amarillo, y los camiones del color de su proveedor; tocar para mover de día, nave
  o proveedor, arrastrar en el ordenador, tocar un hueco para añadir, «pincel» de proveedor, aviso de nave no permitida), **Días de trabajo**
  (tocar un día cambia sus relevos), **Valor del stock**, **Camiones contratados** (con la nave en la que descarga cada proveedor), **Calendario
  de entradas** (destino, por decidir, fardos, «Ha llegado», «Traído», «Traído en parte», retrasado, urgencia; **Completar plan
  automáticamente** y **Rehacer desde mañana**), **Consumo previsto por día**, **Pedido para el mes siguiente** (y pasarlo a contratados) y la
  **proyección** de cada línea (cuándo se acaba). En **Entrada**: los camiones previstos, el banner del camión elegido con «Ya está metido» y,
  al registrar, el camión queda recibido (el elegido o el más cercano ±4 días). En el **recuento diario**, «Ha llegado un camión» enseña los
  previstos. En el **repaso**, los camiones unidos a una entrada que no es suya. **Ajustes → Reglas del plan** (color y nave de cada proveedor,
  cargas al día de cada aleación y días sin descarga). Tablas `plan_camiones` y `plan_entradas` (un camión recibido no se mueve;
  `marcar_plan` lo marca quien apunta), permiso `coladas.plan.editar`, ajustes «plan_consumo», «nave_proveedor», «color_proveedor» y
  «descargas». La copia trae el plan de cada mes, la nave de cada proveedor (GRUPAL ART solo en Nave 2), los colores y las reglas de la
  vieja. Pruebas: BD 107 (61), 113 (17); `coladas-plan.spec.ts` (5). Con esto el trozo 5 está completo.
- **Tanda 6a hecha (30/11; 0071 APLICADA el 30/11; pasados los 9 tipos de incidencia de la vieja, 0 incidencias = vieja, 3 certificados):** como la vieja (06g, 06d, 11d, 11e). **Incidencias del material** (sucio, mojado, faltan
  fardos…, con foto, fardos y kilos): se apuntan desde la **ficha de la colada** y se ven todas en **Informes → Incidencias del material**
  (sin cerrar / cerradas / todas; «Reclamada», «Cerrar», «Reabrir»), también en la ficha del mes y en el registro de cambios. Los tipos que se
  ofrecen son un ajuste (**Ajustes → Tipos de incidencia**; en la vieja estaban escritos en el programa). **Certificado de calidad** en la ficha
  de la colada (una o varias fotos, se quitan). **Informes → Proveedores del año** (camiones, kg, €/kg medio, a tiempo, retrasos y sin llegar
  frente al calendario del plan, báscula distinta e incidencias). **Informes → ¿Qué colada se usaba ese día?** (cada relevo de una nave: qué
  coladas, de qué proveedor, fuera de FIFO, quién estaba en el horno, y lo que quedaba al acabar el día). **«¿Algo no cuadra en esta
  pantalla?»** al pie de cada pestaña y **«¿No cuadra?»** en la ficha de la colada: se apunta en «Tengo un problema» (incidencias del núcleo)
  con el texto de la pantalla, para revisarlo con el caso exacto. **Producción para el Almacén**: 30 s después de cargar (y solo si ha
  cambiado), quien apunta publica en `nucleo.produccion` los kg de cada nave y máquina por semana y por mes (el consumo de un relevo se
  reparte entre las máquinas en marcha con esa aleación) y los días en marcha de cada máquina; el Almacén lo leerá del núcleo. En
  **Entrada**, aviso si el proveedor solo descarga en otra nave. Tabla `coladas.incidencias`, `poner_certificado`, `nucleo.produccion` y
  `publicar_produccion`, ajuste «tipos_incidencia». La copia trae los tipos de la vieja y sus incidencias (hoy 0); los 3 certificados ya
  estaban en las coladas. Pruebas: BD 107 (64), 114 (17); `coladas-incidencias.spec.ts` (10). Falta del trozo 6: la campana de avisos con
  las reglas automáticas y el generador de informes (6b), y el buscador (6c).

- **Tanda 6b hecha (30/11; 0072 APLICADA el 30/11; la vieja no tiene reglas ni informes especiales que pasar):** como la vieja (06h-reglas.js, comun/reglas.js, comun/campana.js y el generador de
  informes, 10-…). **Campana de avisos** arriba en Coladas, con un número (lo urgente y lo que hay que hacer): material para pocos días,
  relevos sin consumo apuntado, entradas sin albarán, el mes pasado sin candado, incidencias abiertas, ajustes por aprobar (a quien da el
  visto bueno), recuento diario sin hacer hoy y lo que salte de las reglas; cada aviso lleva a su pestaña y ventana. **Informes → Reglas
  automáticas**: la regla se monta como una frase (qué miro, de qué nave y aleación, cuándo, más de / menos de, número, aviso / urgente /
  solo informar), con ejemplos y la vista previa de lo que saltaría; encender, apagar, cambiar, copiar y quitar. **Informes → Generar
  informe**: los de serie de la vieja (parte diario, resumen semanal, del mes, cierre, entradas) y los «especiales» de cada uno; se marcan
  los campos y el periodo y se copia, se manda por WhatsApp o correo o se baja en Excel. El constructor de reglas, la campana y el
  generador son comunes (`src/componentes/Reglas.tsx`, `Campana.tsx`, `Generador.tsx`) para usarlos luego en el Almacén. Ajustes
  «reglas» (los cambia quien cambia los ajustes) e «informes» (los guarda cualquiera que ve Coladas, como en la vieja). La copia trae las
  reglas (con la nave y la aleación de la base de datos) y los informes especiales de la vieja (hoy ninguno de los dos). Pruebas: BD 107
  (68), 115 (11); `coladas-reglas.spec.ts` (6). Falta del trozo 6: el buscador (6c).

- **Tanda 6c hecha (30/11; 0073 APLICADA el 30/11; pasadas las 6 palabras enseñadas y las 108 preguntas = vieja):** el **buscador** de la vieja (11, 11b, 11c y las consultas de horneros de 03d), arriba en
  **Informes** («Pregunta lo que necesites»; al escribir se esconde el panel). Entiende las preguntas con las palabras de siempre y contesta
  con una frase, un reparto que se toca (por nave, relevo, aleación, proveedor, mes, día, colada) y la lista: consumo, entradas, ajustes,
  granalla, «el último…», «qué relevo consume más», para cuántos días hay, lo planificado, precios, lo que hay que revisar, negativos, huecos,
  sin albarán, mínimos, valor del stock, más barato, coste, peso de los fardos, comparar periodos, cuándo pedir, fin de mes, camiones
  contratados, FIFO, antigüedad, máquinas, cargador, cuánto pedir, cargas en el externo, albaranes, camiones que han entrado, balance por
  nave, resumen del mes, todo sobre una colada, relevos raros, descuadres, kilos por máquina, coste previsto y horneros (consumo, FIFO, hoja,
  resumen y la ficha de cada uno). Naves, aleaciones (con sus palabras: «blancas», «azules»), relevos, máquinas, proveedores y horneros
  salen de los datos. **Aprende** como la vieja: guarda cada pregunta y si sirvió (👍 / 👎), saca las habituales y se le enseñan palabras
  que no entiende. Tablas `coladas.preguntas` y `coladas.sinonimos`. La copia trae las 6 palabras enseñadas y las 108 preguntas de la
  vieja. Pruebas: BD 107 (70), 116 (14); `coladas-buscador.spec.ts` (5). **Decidido por Cristian (30/11):** las preguntas que en la vieja
  cruzaban con el Almacén (pistones y gasto por tonelada, tolvas y pistones por hornero, la parte de Almacén del resumen) se llevan al
  **Almacén**, que leerá del núcleo los kilos que deja Coladas (`nucleo.produccion`); para las de horneros, Coladas dejará también en el
  núcleo quién estaba en cada relevo. **HECHO el 30/11** (ver «Cruces con Coladas» abajo). En Coladas contestan dónde mirarlo en el Almacén.
  Con esto el **trozo 6 está completo** (era lo último de la lista de Coladas).
- **CRUCES CON COLADAS EN EL ALMACÉN (30/11; 0079 APLICADA por Claude con su «sí» el 30/11, comprobada).** Como la vieja (`pisttn`, `gastotn` y los de horneros `tolvas`, `pist`,
  `aver`), pero en el **Almacén → Investigar → «Con el aluminio de Coladas»**: **por tonelada de aluminio** (de los últimos 6 meses, por mes
  y nave: toneladas, pistones y pistones por tonelada; con precios, también pistones €, ejes €, consumibles € y € por tonelada) y **por
  hornero** (cambios de tolva, cambios de pistón o pistones rotos y agarrotados, de horneros de carga o de cuchara, por nave y en los
  últimos 30, 90, 180 o 365 días, por cada 10 relevos: «seguros» si el apunte dice su relevo, «del día» si no lo dice y cuenta para todos
  los de ese día en esa nave; la media y quien sale 1,5 veces por encima). En el móvil, en lista. El Almacén no lee nada de Coladas:
  **Coladas deja en el núcleo** los kilos (ya lo hacía, `nucleo.produccion`) y ahora también **quién estaba en cada relevo** de los últimos
  400 días (carga y cuchara), con la misma regla que sus horneros (`nucleo.relevos_personas`, `coladas.publicar_relevos`; se publica a la
  vez que la producción y solo si ha cambiado). El relevo del Almacén se busca por el nombre del turno. Migración **0079**; pruebas: BD 122
  (11); `almacen-cruces.spec.ts` (4), `coladas-incidencias.spec.ts` (+1).

## Cotejo de Coladas y Almacén (30/11)
Cinco revisores compararon las apps viejas de Coladas y del Almacén con la nueva (363 cosas; página: https://claude.ai/artifact/GXqumMgvBv3aetrijRwVdv).
Coladas está casi completa; al Almacén le falta más. **Decidido por Cristian (30/11):** antes del 9/12 los fallos, la hoja del cobre de
Coladas, los precios y la ficha del artículo, los plazos y el Almacén sin red; lo grande del Almacén que avisaba solo (desviaciones de
consumo, ABC y recuento semanal, avisos al móvil, reglas e informes de serie) y su buscador de preguntas, **después del cambio**.
- **ARREGLOS DEL COTEJO, TANDA 1 (30/11, sin migración, PUBLICADO).**
  - Almacén · **Apuntar**: un pistón escrito o dictado ya no se guarda como consumo suelto (sale «es un pistón: apúntalo con Registrar
    cambio»); `esArticuloPiston` en `datos.ts`, común con el formulario.
  - Almacén · **Investigar y los cruces**: las pérdidas (robo, caducado…) ya no cuentan como gasto de máquina ni de nave.
  - Almacén · **WhatsApp al taller** (ejes y el informe de pistones): con el 34 delante (`waLink` común).
  - Almacén · **Informe diario de pistones**: guarda la hora del envío (`enviado_en`); lo apuntado después con fecha ya enviada sale en el
    siguiente, lo ya enviado no se repite («Incluir también lo ya enviado» para repetirlo), y lleva los **perdidos o robados** (también
    en el Excel para SAP).
  - Almacén · **Ficha del eje**: «Mover…» usa los mismos pasos que el recuento (crear la reparación al pasar a «Preparado», no contar como
    reparación de verdad al volver a planta) y con fecha; «Recuperado en planta» de un preparado suma en el ahorro y en lo aprendido
    de los agarrotados.
  - Coladas · **Por kilos** con el relevo ya apuntado: sustituir, sumar o **no guardar nada** (antes Cancelar sumaba).
  - Coladas · **Recuento diario**: lo escrito se guarda mientras tanto; «Ha llegado un camión» y volver ya no lo borra.
  - Coladas · **Previsión de gasto**: cuenta los camiones del Plan de este mes que aún no han llegado.
  - Coladas · **Parte del día**: la granalla que queda es la del cierre de ese día.
  Pruebas: `pistones.spec.ts` (+1), `investigar-almacen.spec.ts` (+1), `coladas-consumo.spec.ts` (+1), `almacen-cruces.spec.ts` y
  `ejes.spec.ts` ajustadas.
- **HOJA DEL COBRE DE COLADAS (30/11, del cotejo; sin migración, PUBLICADO).** Lo que la vieja estrenó ese mismo día. En **Consumo → Hoja
  del cobre**: pasar la hoja de la granalla línea a línea (operario, fecha, hora, máquina, kg de aluminio, kg de cobre); cada línea nueva
  copia operario, fecha y máquina; teclado de números («27», «1100» o «7.10», «22» = F22, «3,370»); Intro pasa de casilla y abre otra
  línea; cada línea dice su relevo (por la **hora y las horas de los turnos** del núcleo; la noche que pasa de medianoche es del día
  anterior), su nave (la de la máquina) y el % de cobre, o lo que falta en rojo; resumen por relevo y se guarda todo de una vez como
  granalla (tipo G, con `extra.cg`): stock, cierre y «Falta por apuntar» la cuentan sin más. Avisa de lo ya apuntado; borrador en el
  móvil; «Apuntadas el día» con ◀ ▶ y Borrar, y aviso si el relevo ya tenía cobre por el total. **Recuento diario:** recuadro «Cobre ·
  nave» con el cobre de cada relevo desde el último recuento; y **al guardar cada nave**, la ficha del cobre de sus relevos terminados
  (pasar la hoja ahí mismo, «No hubo consumo» por relevo o «Ninguno tuvo cobre»; no se sigue hasta tenerlo), con **«Ahora no»**: aviso
  arriba del recuento y pregunta a las 2 horas (y cada hora si se pospone). Distinto de la vieja: lo dejado para luego se guarda en el
  móvil (no en la base de datos). **Parte para compras:** el cobre con 3 decimales, por relevo y por nave. Archivos `src/coladas/cobre.ts`
  y `Cobre.tsx`; pruebas: `coladas-consumo.spec.ts` (+4, y la del recuento ajustada).
- **FICHA DEL ARTÍCULO Y PLAZOS DEL ALMACÉN (30/11, del cotejo; sin migración, PUBLICADO).** En la ficha de cada artículo, **«Editar
  ficha»** (quien tiene `almacen.catalogo.editar`): proveedor y su referencia, plazo de entrega, «pedir al llegar a», almacén principal,
  ubicación, envase, lo que lleva cada máquina, las máquinas donde va y notas; y, con `almacen.precio.editar`, el **precio** y el de lo
  recuperado (el anterior queda en el historial de precios). La ficha enseña ya el precio. **Plazo aprendido** (como la vieja): sin plazo
  en la ficha ni en el proveedor, la mediana de lo que tardaron de verdad los pedidos (desde «pedido» hasta la entrada; 2 o más casos,
  primero del artículo y si no del proveedor); si no hay, la ficha dice «sin poner (cuenta 0 días)». Archivo `src/almacen/FichaEditar.tsx`;
  pruebas: `almacen.spec.ts` (+2), `almacen-plazos.spec.ts` (1).
- **ALMACÉN SIN RED (30/11, del cotejo; sin migración, PUBLICADO).** Como la vieja: cada vez que se carga el almacén se guarda una copia en el
  móvil (IndexedDB) y, si no hay red, se abre con ella («Sin conexión: estás viendo lo último que se leyó»). Lo apuntado sin red desde el
  formulario (consumo, entrada, traslado, recuento) y desde «Apuntar» se guarda en una cola del móvil con su id puesto ahí, **ya cuenta en el
  stock y los movimientos** de la pantalla, y se manda solo al volver la red (si llega dos veces, no se repite); arriba sale «N cosas por
  enviar». **Desde el 1/12 también van sin red el cambio de pistón, los usados y los ejes** (ver abajo). **Aún necesitan red:** corregir o
  borrar un movimiento, borrar un cambio de pistón o un usado, y SAP. Para abrir la app entera
  sin red hace falta que la sesión del móvil siga abierta. Archivo `src/almacen/cola.ts`; pruebas: `almacen.spec.ts` (+2).
- **LO MENOR DEL COTEJO, TANDA 1: COLADAS (30/11; sin migración, PUBLICADO).** Como la vieja: el aviso «El cierre de … está listo» sale
  también en **Stock** (lleva al cierre); la **ficha del albarán** enseña su foto o «Este albarán no tiene foto»; al **editar una entrada** se
  puede hacer o cambiar la foto del albarán; la **ficha de la colada** tiene «Ajustar fardos (recuento)»; en **Movimientos** se toca la colada
  para abrir su ficha y los traslados se pueden borrar; la frase del cierre dice bien hasta qué día se quitan las entradas. Pruebas:
  `coladas.spec.ts` (+1, y la del albarán), `coladas-informes.spec.ts` (ajustada).
- **LO MENOR DEL COTEJO, TANDA 2: LIMPIEZA (30/11; sin migración, PUBLICADO).** En «Faltas y sustitutos», cada sustitución lleva **nota** y se
  puede **editar** (antes solo quitar). Pruebas: `reparto.spec.ts` (ajustada). Mirado en la vieja: la frecuencia de limpieza de las máquinas
  solo la tenía 1 de 64, y «Mis trabajos» tiene 2 tareas (las de Cristian): **decidido por Cristian (30/11): sí, las dos**, y también «¿Es la misma?» al abrir y la lupa de Coladas.
- **LO MENOR DEL COTEJO, TANDA 3: ALMACÉN (30/11; sin migración, PUBLICADO; elegido por Cristian).**
  - **Lo puesto en el punto de consumo** (el aceite que queda en los GRG de la instalación, de los contadores) cuenta ya para saber si hay
    que pedir en todo el Almacén (Hoy, Stock, Reponer…), no como stock (como la vieja). `puestosAceite` en `aceites.ts`; `disponible` en
    `datos.ts`.
  - **Aceites:** «Esta semana toca pedir: …» y el **gasto previsto al mes** en la previsión; **«Lecturas que no cuadran»** (30 días, 3
    meses o un año: marca menos que la anterior o se dispara frente a lo normal, con qué ha podido pasar) y se toca para corregir.
  - **Pistones → Por inyectora:** cambios en 3 meses con «Alto» (1,5× la media) o «Vigilar» (1,2×, con 4 o más), último cambio, días y
    horas desde entonces y media de días entre cambios; y el **consumo de cada máquina** en 30 días, 3 meses o un año (pistones, salidas
    de material, € y las 3 piezas que más).
  Pruebas: `aceites.spec.ts` (ajustada), `almacen-plazos.spec.ts` (+1), `pistones.spec.ts` (+1).
- **Coladas · lupa en todas las pestañas (30/11, elegido por Cristian):** «🔍 Buscar» junto a la campana abre el buscador («Pregunta lo que
  necesites») desde cualquier pestaña (en Informes ya está arriba). Prueba: `coladas-buscador.spec.ts` (+1).
- **LO MENOR DEL COTEJO, TANDA 4: LIMPIEZA E INICIO (30/11; 0080 APLICADA por Claude con su «sí» el 30/11, comprobada: las 2 tareas de la vieja traídas; elegido por Cristian).**
  - **«¿Es la misma o es otra cosa?»** al abrir un trabajo suelto que es un problema (aceite, derrame, fuga…): si hubo algo del mismo tema en el
    mismo sitio en los últimos 6 días (trabajo o incidencia), se enseña con sus fotos y quién, y se elige «Sí, vuelve a pasar» o «No, es
    otra cosa» (queda en la nota del trabajo). Función `limpieza.parecido` (la ve también el operario: solo título, fecha, quién y fotos).
    Distinto de la vieja: los problemas repetidos se siguen juntando solos; «No es lo mismo» se quita en Incidencias.
  - **Frecuencia de limpieza** de cada máquina (sin fijar, cada día, semanal, cada 2 semanas, mensual), en su ficha (quien prepara
    Limpieza); en la lista de máquinas, «Atrasado N días», «Toca hoy» o «Al día · toca en N d», lo más urgente primero. Tabla
    `limpieza.frecuencias` (con historial).
  - **«Mis trabajos»** en Inicio: el tablero privado (Pendiente · En marcha · Esperando · Hecho), con prioridad, para cuándo («Vencido»,
    «Hoy»), notas, ‹ › entre columnas y borrar; la tarjeta con las cifras y los 3 primeros (la ven quien lleva gente o quien ya tiene
    algo apuntado). Tabla `nucleo.mis_tareas`, privada de verdad (solo su dueño; **sin historial**, para que nadie más lo vea); la
    migración trae las 2 de la vieja. `src/componentes/MisTrabajos.tsx`.
  Migración **0080**; pruebas: BD 123 (14); `corregir-trabajos.spec.ts` (+1), `midia.spec.ts` (+1), `mis-trabajos.spec.ts` (3).
- **AL DÍA CON LA VIEJA (30/11; 0081 y 0082 APLICADAS por Claude con su «sí» el 30/11, comprobadas).** Lo que la vieja de Limpieza cambió el 30/11 por la tarde:
  - **«¿Quién lo ha hecho?»**: cuando el jefe o el encargado terminan el trabajo de otra persona, eligen a nombre de quién queda (por defecto
    quien lo tenía; o «Yo»). Antes quedaba a nombre de quien pulsaba (si era el jefe, de nadie). `terminar` con `p_por` (migración **0081**).
    En los informes, lo hecho entre varios cuenta para cada uno.
  - **Faltas «Formación» y «Compensa horas de la bolsa»** en Personal (la vieja ya las tenía: sin ellas la copia semanal fallaba con los 2
    días de formación de la vieja) y también en las ausencias del núcleo (migración **0082**). **El permiso y la formación no restan de la
    bolsa** (decidido por Cristian); «compensa» sí.
  - **Informe mensual para el jefe** (Resumen → Informes, quien ve las horas; sin migración, PUBLICADO): PDF con las cifras del mes, «Lo más
    importante» (quién cubrió a quién, ausencias, fuera de presupuesto y extra), el resumen por persona, las ausencias con su nota y quién
    cubrió, «Cómo leer este informe» y una página por persona con sus frases y su mes día a día (azul cubre, naranja ausencia, gris libra);
    Excel con Resumen, Ausencias y quién cubrió, y Día a día (con «Quién cubre» en una sola columna). Mismas cuentas que las horas del
    Resumen y que el Excel mensual de Personal (la bolsa). `src/limpieza/informeMes.ts`; prueba: `resumen.spec.ts` (+1, y otra ajustada).
  Pruebas: BD 124 (5); `midia.spec.ts` (+1), `horas.spec.ts` (+1), `personas.spec.ts` (ajustada).
  **Copias del 30/11 (pegadas por Claude con el «sí» de Cristian):** Almacén (9 movimientos, 4 marcas de SAP y 11 lecturas nuevas; después,
  **0 parejas distintas y 696 / 696**) y Coladas (58 coladas, 732 apuntes, 0 fardos distintos). Las de Limpieza, Personal y Prevención las
  pega Cristian (van de limpieza-cie a colada-mapri); la última era del 21/11.

## Avisos
- **COTEJO DE LIMPIEZA CON LA APP VIEJA (29/11, pedido por Cristian):** dos revisores leyeron toda la Limpieza vieja (más Hornos, el checklist
  del encargado y «Mis trabajos») y la buscaron en la nueva: 230 cosas, 73 iguales, 74 distintas, 46 que no estaban y 37 distintas a propósito.
  La lista, en una página para Cristian (privada). Se arregla por partes, empezando por lo que más se nota.
- **CORREGIR Y ABRIR TRABAJOS COMO EN LA VIEJA (29/11, parte 1 del cotejo; 0060 APLICADA por Claude con su «sí» el 29/11, comprobada).** Las reglas de la vieja:
  **corregir** (título, dónde, detalles, urgente) quien lo abrió, ese día o el siguiente y sin terminar; el encargado sin terminar y también
  el **día**; el jefe (permiso nuevo **`limpieza.trabajo.editar`**, el administrador) **edita todo** (zona, máquina, tiempo previsto, turno),
  también lo hecho. **Quitar**: quien lo abrió (mismo día o el siguiente) o el jefe; una tarea fija quitada no vuelve a salir ese día
  (`limpieza.fijas_quitadas`); lo que gastó del almacén se devuelve. **Reabrir** un trabajo hecho (vuelve a por hacer sin horas; lo descontado
  se devuelve y se vuelve a apuntar al terminarlo): quien lo hizo (hasta el día siguiente), el encargado o el jefe. **Corregir el tiempo** de un
  hecho: quien lo hizo o el jefe. **Abrir un trabajo** con dónde (con los sitios de las habituales), zona, detalles, **urgente**, varias fotos y
  **«Ya lo he hecho»** (va directo a terminar); quien reparte, para **otro día** (hasta 60) y para **varias personas**. Si parece un problema
  (los temas de las incidencias) y no dice dónde, no deja. Lo **urgente** sale el primero y con su chapa en Mi día y en Hoy del equipo (filtro
  «Urgentes» en el ordenador); en el trabajo, «Abierto por». Arreglado de paso: varias fotos seguidas en la cola se mandan todas a la vez (antes la
  segunda esperaba 30 s). Migración **0060**; pruebas: BD 103 (33); `corregir-trabajos.spec.ts` (8).
- **PEDIR QUEDARSE, AVISO DE FIN DE JORNADA Y CHECKLISTS CON «NO APLICA» (29/11, parte 2 del cotejo; 0061 APLICADA por Claude con su «sí» el 29/11, comprobada: un operario de lunes acaba a las 16:00).** Como la vieja:
  al abrir el día y cada minuto, si a un trabajo suyo de hoy no le da tiempo (o quedan 30 min de su jornada, que sale de su horario en la
  ficha; sin horario o si hoy falta, no avisa), **«Se acaba tu jornada»** (urgente o no) con «Me da tiempo», «No me da tiempo: pedir permiso»
  y «Lo dejo para mañana» (sale una vez por trabajo y día). **«¿Necesitas quedarte?»** (también «Necesito quedarme» dentro del trabajo):
  +30/60/90/120 min, por qué y **foto obligatoria**; le llega un aviso al jefe (permiso nuevo **`limpieza.quedarse.responder`**, el
  administrador, como se decidió el 14/11). En **Hoy del equipo**, «Piden quedarse (N)» con la foto y el motivo: «Sí» / «No, mañana» con
  un mensaje; al trabajador le llega el aviso y lo ve al abrir la app; en la fila, «Pidió quedarse… esperando respuesta» / «Puede quedarse».
  El **sí se apunta solo como hora extra** de ese día en Personal → «Horas del día» (extra a mano, con el trabajo y el motivo en la nota),
  por el núcleo (`nucleo.horas_extra`, como los consumos) para que Limpieza no toque tablas de Personal. **Checklists**: «No aplica» en los
  puntos bien/mal y de número, y puntos de **texto** (opcionales), al terminar un trabajo y en la del encargado; lo que no aplica no abre
  incidencias. Migración **0061**; pruebas: BD 104 (25); `quedarse.spec.ts` (8) y `finde.spec.ts` (+1).
- **HOY DEL EQUIPO Y SEMANA COMO EN LA VIEJA (29/11, parte 3 del cotejo; 0062 APLICADA por Claude con su «sí» el 29/11, comprobada con la semana del 30/11: 56 trabajos).** **Hoy del equipo**: cifras
  (total, por hacer, en curso, hechas); filtros por **persona** (o sin asignar), **estado** y **tipo** (fijas, habituales, abiertas por
  trabajadores, puestas por el jefe, urgentes), también en el móvil, con «Mostrando N de M» y «Quitar filtros»; **«Quién trabaja»**: cada
  uno con su horario, el trabajo frente a la jornada (en rojo si se pasa), la falta y quién le cubre, a quién cubre y las horas extra con su
  motivo; quién libra y quién no tiene horario. **Semana**: cifras (trabajo asignado, jornadas, ocupación, días pasados de horas), aviso de
  trabajos sin tiempo previsto y, en pantallas anchas, la **tabla personas × días** («3,5h/7h» con barra: le sobra, casi lleno desde el 80 %,
  se pasa, libra, falta, sin horario) con filas «Sin asignar» y «Todo el equipo»; en el móvil, la lista de cada día. **Tocar una casilla**
  (o la persona en el móvil): sus trabajos de ese día, «Pasar a otro», «＋ Darle trabajo» (para esa persona y ese día) y «Ver el día»
  (Hoy del equipo de ese día filtrado por ella). Quien cubre a otro hace la jornada más larga de las dos; las fijas quitadas ya no salen
  como previstas. Migración **0062** (`limpieza.semana`); pruebas: BD 105 (7); `equipo-semana.spec.ts` (6).
- **MI DÍA COMO EN LA VIEJA (30/11, parte 4 del cotejo; 0074 APLICADA por Claude con su «sí» el 30/11, comprobada).** Arriba, **«N de M hechos»** con su barra y **«Tu turno:
  06:00–14:00»**; **«Hoy cubres a X: haces sus trabajos en lugar de los tuyos»** y, si el trabajo del día pasa de la jornada, **«Hoy tienes
  9 h de trabajo (5 h tuyos y 4 h de los que cubres) y tu jornada es de 8 h: avisa a tu encargado»**. **Orden** de la vieja: lo empezado; si
  no, primero lo **atrasado** y luego lo de hoy, y en cada uno **lo urgente primero**. En la fila, **«Empezó a las 9:10 · lleva 25 min de
  ~40»** contando solo (cada 30 s) y en naranja si se pasa; «En pausa desde las …»; en lo hecho, quién y a qué hora terminó. En el trabajo:
  **«Ya lo he hecho»** sin pulsar Empezar (va a terminar y pregunta cuánto ha tardado; vale también para el fin de semana, como el «Hecha» de
  la vieja), «Empezó», «Terminó», «Llevas … de ~…» y **«Ver el historial»** (creado, empezado, en pausa, sigue, terminado, reabierto, cambiado
  de persona o de día, corregido, tiempo corregido, foto, aviso; con la hora y quién; sale del historial del núcleo). **Al volver a la app**
  (otra pestaña, desbloquear el móvil) se recarga el día y, si ya es otro día, pasa a hoy. Migración **0074** (`historial_trabajo`;
  `mi_jornada` dice también a quién cubres); pruebas: BD 117 (6), 104 ajustada; `limpieza-midia2.spec.ts` (6) y `midia.spec.ts` ajustada
  (lo siguiente ahora es lo atrasado).
- **CORREGIR DESPUÉS DE TERMINAR (30/11, parte 5 del cotejo; 0075 APLICADA por Claude con su «sí» el 30/11, comprobada).** Como la vieja: en un trabajo hecho, **«Corregir lo
  hecho»**: la **cantidad y la nave** de lo que gastó del almacén (si es de cantidad variable), las **piezas** de un cambio de horno
  (desmarcar lo que al final no se cambió, cambiar cuántas o añadir otra de su horno; con motivo), el motivo y la nota; lo descontado del
  almacén se ajusta solo. Lo puede quien lo hizo (ese día o el siguiente), el encargado de su equipo o el jefe. **Solo el jefe**
  (`limpieza.trabajo.editar`): **el día y la hora** y **quién lo hizo** (el descuento del almacén lo sigue). **Quitar una foto** subida por
  error: el jefe o el encargado (queda en el historial). En la **ficha de la máquina**, cada registro con **«Corregir» / «Editar registro»**
  y **«Anular registro»** (es quitarlo: lo descontado se devuelve). Migración **0075** (`corregir_hecho`, `quitar_foto`, `_puedo` con
  «hecho», «fotos» y «cuando», `maquina_ficha` con lo que se puede hacer en cada registro); pruebas: BD 118 (18);
  `limpieza-corregir-hecho.spec.ts` (5).
- **WHATSAPP Y ACTIVIDAD RECIENTE (30/11, parte 6 del cotejo; 0076 APLICADA por Claude con su «sí» el 30/11, comprobada).** Como la vieja. En **Hoy del equipo**, quien reparte
  tiene **«WhatsApp»**: un botón por persona con sus trabajos pendientes de ese día ya escritos (cuenta lo de «todo el equipo» y a quien
  cubre, porque ya va en los asignados) que abre su chat (o eliges el chat si no tiene teléfono en su ficha) y **«Enviar la lista entera a
  un grupo»**; y en cada trabajo, **«WhatsApp»** a quien lo tiene. Gratis: se abre WhatsApp con el texto y solo hay que pulsar enviar (las
  personas se leen ya con su teléfono). Abajo, **«Actividad reciente»** (el jefe y el encargado; los demás no la ven): lo último de 30 días
  en los trabajos (nuevo, empezado, terminado, reabierto, cambiado de persona o de día, corregido, fotos, avisos, quitado) y las
  incidencias, con iniciales, quién (o «La app») y «hace N min»; las fotos seguidas van juntas («3 fotos en …»); 12 y «Ver más». Las tareas
  fijas que salen solas cada día no cuentan. Migración **0076** (`actividad`, `_que_paso` y `historial_trabajo` reescrito con él);
  pruebas: BD 119 (9); `limpieza-whatsapp.spec.ts` (5).
- **ACEITES Y TALADRINAS DEL DÍA (30/11, parte 7 del cotejo; 0077 APLICADA por Claude con su «sí» el 30/11, comprobada).** Como la vieja. En **Hoy del equipo**, la tarjeta
  **«Aceites y taladrinas»** (si ese día se gastó algo del almacén): arriba lo total por unidad y cuántos están **sin nave**; una tabla **por
  nave y producto** (total y cambios) y cada cambio con la hora, el trabajo, la máquina, la cantidad, la nave y quién. A lo que se quedó
  **sin nave** (cantidad fija y sin máquina) se le pone desde ahí con **«¿Qué nave?»** y lo descontado va a esa nave. En el **Almacén →
  Informes por persona**, el texto del informe **se puede retocar**, y además del correo hay **«WhatsApp»** (con el **teléfono** que se
  guarda en «Qué lleva cada uno») y **«PDF»**. WhatsApp va en `src/componentes/whatsapp.ts`, común a los módulos. Migración **0077**
  (`consumos_dia`; `corregir_hecho` deja poner solo la nave a lo de cantidad fija); pruebas: BD 120 (8); `limpieza-aceites.spec.ts` (3),
  `informes.spec.ts` (+2).
- **PROBLEMAS QUE SE REPITEN Y ABRIR SIN CONEXIÓN (30/11, parte 8 del cotejo; 0078 APLICADA por Claude con su «sí» el 30/11, comprobada).** Como la vieja. Los **problemas que se
  repiten** los ve también el **encargado** (solo verlos: «Los gestiona el administrador»), con las **fotos de cada vez**; **«Ver también los
  cerrados»** y **«Reabrir»** uno solucionado o descartado (con nota). **«No es lo mismo»** pide decir por qué (va al seguimiento). En **Hoy del
  equipo**, arriba, **«Problemas que se repiten (N)»** lleva a Incidencias. En **Mi día**, **«+ Trabajo» funciona sin red**: las listas se
  guardan en el móvil, el móvil pone el id del trabajo, sale al momento en la lista y se manda solo al volver la red (si llega dos veces,
  no se repite). Migración **0078** (`crear_trabajo` con `p_id`, `problema_quitar` con motivo obligatorio, `problemas_lista` para el
  encargado con fotos y `gestiona`); pruebas: BD 121 (14), 70 ajustada; `limpieza-problemas.spec.ts` (6), `incidencias.spec.ts` ajustada.
- **PISTONES Y EJES SIN RED (1/12, elegido por Cristian; 0083 APLICADA por Claude con su «sí» el 1/12, comprobada).** Como la vieja. **Pistones y Ejes se abren sin red** con lo
  último leído (copia en el móvil). **Sin red se guardan en el móvil y se mandan solos** al volver la red: el **cambio de pistón** (con su salida
  del almacén, que ya cuenta en el stock), los **usados** (contar, retirar, taller, recibir…, con sus entradas) y **todo lo de los ejes**
  (cuarentena, preparar, enviar, recibir, pedir al taller, recuento, revisión, mover a mano, alta). Se ven ya hechos en la pantalla y salen en
  «N cosas por enviar». Si se va la red a mitad de varios pasos, se guarda lo que falta. Cada cosa lleva su id puesto por el móvil: si llega
  dos veces, no se repite. Sin red, tras un cambio de pistón no se pregunta por la avería (se puede apuntar luego en Averías). Migración
  **0083** (`apuntar_cambio_piston` acepta `id`; `apuntar_usados` con `p_id`, se quita la versión sin él); código en `src/almacen/cola.ts`
  (`hacerOps`, `llamar`, `alta`/`cambio`, `cargarOCopia`), `conColaPistones` y `conColaEjes`; pruebas: BD 125 (10); `pistones.spec.ts` (+2),
  `ejes.spec.ts` (+1); `almacen.spec.ts` ajustada (un movimiento «de hace 10 días» caía el mes pasado los días 1 y 2).
- **PREGÚNTALE: «ENSÉÑALE» Y LAS PREGUNTAS DE HORAS (30/11, parte 9 del cotejo; sin migración, PUBLICADO).** Como la vieja. **Arreglado:**
  «Enséñale» sacaba las personas y los temas de la última pregunta y, si no se había preguntado nada, salían vacíos; ahora salen de la lista
  de personas y de los temas. **Entiende además:** horas por **sustitución** (cuántas, días y a quién cubre; las mismas cuentas que el
  Resumen), la **bolsa de horas** (al empezar, variación y ahora, por semanas enteras, como el Excel mensual; carga los días desde que
  empieza la bolsa), horas **de más o de menos frente a su horario** (día a día con la nota), **qué horario tiene** (jornada, horas a la
  semana y horas de cada día), **quién ha trabajado en festivo**, y **filtrar por día de la semana** («cuántos sábados ha trabajado»,
  «horas los domingos»). Al preguntar de todos, los días y horas salen **repartidos** (entre semana, sábados, domingos y festivos) y la
  extra **separada** como en el Excel. Ejemplos nuevos (los 3 que faltaban de la vieja y los de horas). Las cuentas, en
  `src/limpieza/preguntaleHoras.ts`; pruebas: `limpieza-preguntale-horas.spec.ts` (6), `preguntale.spec.ts` ajustada.

- Al exponer `nucleo` en «Exposed schemas» (12/11) el esquema por defecto de la API de colada-mapri dejó de ser
  `public`: las llamadas que no dicen esquema (pg_net desde limpieza-cie) daban 404. Arreglado en Limpieza con la cabecera
  `Content-Profile: public` (COLADA `supabase/migraciones/limpieza_envios_almacen_esquema_public.sql`). Cualquier llamada
  nueva entre proyectos debe decir siempre el esquema.
- 13/11: el de por defecto había quedado `graphql_public`. Arreglado: `public` vuelve a ser el primero (comprobado con
  una llamada sin esquema → 200). **Para exponer un esquema nuevo**, en dos guardados: 1) dejar solo `public` y guardar;
  2) marcar los demás (`nucleo`, `personal`, …, `graphql_public` el último) y guardar. Nunca desmarcar `public`.
  Comprobarlo después con `net.http_get` a una tabla de `public` sin cabecera de esquema.
- No pedir ni guardar contraseñas ni claves; si Cristian pega una en el chat, decirle que la cambie.
- El revisor de Supabase avisa de funciones de las apps viejas que se pueden llamar sin entrar (p. ej.
  `errores_listar`): pendiente de revisar en COLADA, no tocado.
