# Día del cambio · lista paso a paso

Preparado el 22/11/2026 con Cristian (parte 8); el Almacén y lo que gasta Limpieza, añadidos el 29/11. Los operarios cambian de app
**una sola vez**, este día. Los archivos están en `scripts/dia-del-cambio/` y `scripts/copia-semanal/`. Todos se pegan en el **SQL Editor**
de Supabase.

**Cuándo:** mejor antes de que empiece el turno (o al acabar el día anterior), cuando ya nadie apunta en las apps viejas. Lo que se
apunte en la vieja después de la última copia no llega a la nueva (y un trabajo de Limpieza terminado en la vieja descontaría del
almacén viejo, no del nuevo).

## La víspera o el mismo día, antes de empezar
1. **Avisar** a los operarios de qué día y a qué hora se cambia, y que tengan el móvil a mano.
2. **Imprimir** nada todavía: los códigos caducan a los 7 días; la hoja se saca el mismo día (paso 6).

## El día del cambio
3. **Última copia semanal** (la vieja todavía manda): los cuatro `leer-vieja-*.sql` en el SQL Editor de **limpieza-cie** y la casilla
   de cada uno en el de **colada-mapri** (la de tareas trae también lo que gasta cada tarea y los hornos con sus piezas).
   Y la del **Almacén**: `scripts/copia-semanal/almacen.sql` tal cual en **colada-mapri**.
   Decirle a Claude «ya está la última copia» para que compruebe que todo cuadra.
3b. **Comprobar el Almacén**: pegar `scripts/dia-del-cambio/comprobar-almacen.sql` en **colada-mapri** (solo mira). Tiene que salir
   «Stock: parejas artículo-almacén distintas» = **0** y los movimientos iguales en la vieja y en la nueva (el 29/11: 122 parejas,
   687 / 687). Si sale alguna distinta, avisar a Claude antes de seguir.
4. **Ver qué se borra**: pegar `scripts/dia-del-cambio/ver-pruebas.sql` en **colada-mapri** (solo mira). Revisar la lista.
   Apuntar los «Archivo: …» que salgan (diploma, firmas antiguas, fotos de los trabajos de prueba).
5. **Borrar las pruebas**: pegar `scripts/dia-del-cambio/borrar-pruebas.sql` en **colada-mapri**. Sale un resumen de lo borrado.
   Después, en Supabase → Storage, quitar a mano los archivos apuntados en el paso 4.
6. **Hoja de códigos**: en la app nueva, Configuración → Usuarios → **«Hoja de códigos (PDF)»**. Comprobar que salen todos los
   operarios, rol «Operario», y sacar el PDF. Imprimir y recortar.
7. **Repartir las tarjetas** y que cada uno dé de alta su móvil y elija su PIN (en iPhone: primero añadir la app a la pantalla de
   inicio y escribir el código dentro de la app). Ir mirando en Usuarios que a cada uno le sale «Con PIN».
8. **Certificados**: volver a subir a mano en la ficha de cada uno los 3 archivos de certificados que había en la app vieja
   (Prevención → Fichas → la persona → Cursos).
9. **Almacén: encender lo que gasta Limpieza**. En la app nueva, Almacén → Ajustes → «Lo que gasta Limpieza» → «Descontar desde el» =
   **hoy** → Guardar. Desde ese momento las tareas que gastan material (bidones, GRG, sacas, Pistonwax) y los cambios de piezas de los
   hornos descuentan solos del almacén nuevo. (Ya están puestos: de qué almacén sale cada cosa, el Pistonwax reponiendo N1A o N2, las
   11 tareas con su material y los 33 hornos con sus piezas.)
10. **Usuarios del Almacén**: Configuración → Usuarios → invitar con su correo, en la unidad **Fábrica**, a las dos personas que usaban
   el almacén viejo: quien apunta con el rol **Encargado** (apunta, corrige, cambia ajustes y da el visto bueno en «Por aprobar») y
   quien consulta con **Solo lectura** (decidido por Cristian el 29/11). Ninguna de las dos tenía usuario en la nueva el 29/11.
11. **Hornos**: decir a los de hornos que el vaciado y los cambios se apuntan en la app nueva, **Mi día → «Horno»** (eligen el horno
   de la lista). Los **QR pegados en los hornos abren la app vieja**: hasta que haya ficha del horno con QR en la nueva, no se usan.
12. **Avisar a todos** de que desde ahora se apunta todo en la app nueva (también el almacén).
13. **Al acabar el día**: volver a pegar `comprobar-almacen.sql`. La última línea («consumos apuntados / salidas en el almacén») tiene que
   tener los dos números iguales, o más salidas si hay Pistonwax (cada reposición son dos apuntes: lo gastado del punto y el traslado).
   Mirar en Almacén → Movimientos que salen las de Limpieza («Limpieza: …» y «Horno …»).

## Ensayo del 30/11 (Claude, sin guardar nada: cada script dentro de una transacción que se deshace al final)
- **Comprobar el Almacén (3b), antes de copiar:** 4 parejas distintas y movimientos 696 / 687: la vieja tiene 9 movimientos nuevos desde la
  última copia. Normal: lo arregla la copia.
- **Copia del Almacén (3), ensayada:** 9 movimientos nuevos, 4 marcas de SAP, 11 lecturas de contadores; ningún aviso. Justo después,
  **0 parejas distintas y 696 / 696**: el paso 3b saldría bien.
- **Ver qué se borra (4):** las 2 fichas de prueba con sus 4 usuarios, 5 trabajos de Limpieza de prueba (15 y 16/11), 9 firmas, 5 documentos,
  1 certificado, 1 charla con 2 asistencias, 2 envíos y 1 calendario; **1 archivo** para quitar a mano en Storage (el PDF del certificado).
- **Borrar las pruebas (5), ensayado:** borra exactamente esa lista y no queda ninguna ficha de prueba; sin errores.
- **Copia de Coladas, ensayada:** 58 coladas, 732 apuntes, **0 coladas con fardos distintos**; sin avisos. (Coladas cambia aparte, antes del
  1/1; de momento solo la usa Cristian. Su lista se hará entonces.)
- **Limpieza (3), solo mirado:** la última copia de la vieja es del **21/11**: la vieja tiene 1.040 trabajos y la nueva 801 copiados. La
  última copia del día del cambio los trae; **no saltarse el paso 3**. (No se ensayó entera: lo de la vieja lo pega Cristian, va de un
  Supabase al otro.)

## Después
- **Las copias semanales se acaban**: desde el día del cambio no se vuelven a pegar (la nueva manda). La app vieja del almacén queda
  para consultar; no se apunta en ella.
- **Pendiente del Almacén para después del cambio**: la ficha del horno con su QR (y que los QR pegados abran la nueva), «toca vaciar»,
  el gasto en € de cada horno, descontar solo las juntas que falten si ya se cambiaron ese día en ese horno.
- Las **fotos** de los trabajos anteriores se quedan en la app vieja (en la nueva, cada trabajo dice cuántas tenía).
- **Qué hacer con la app vieja** (dejarla para consultar, cerrarla…): lo decide Cristian más adelante. Claude no toca las apps viejas.
- Los encargados con correo siguen entrando con su correo; si alguno quiere PIN, se le quitan los roles de su usuario con correo y se
  le saca un código.
