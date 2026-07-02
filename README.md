# Dashboard ASRS - Registro de Cambios y Documentación de Diseño

Este archivo detalla todas las mejoras visuales, estructurales y de sincronización de datos implementadas en el Dashboard de Monitoreo General ASRS.

---

## Resumen de Cambios Realizados

### 1. Orden de Columnas Coherente (Todos los Turnos)
- **Problema anterior:** Las cabeceras de la tabla Hora/Hora no coincidían con la información mostrada en sus casillas editables.
- **Solución:** Se reestructuró el HTML dinámico generado en [app.js](app.js) para que las celdas coincidan exactamente con la cabecera en todos los turnos. El orden final es:
  1. `INICIO` y `FIN`
  2. `INBOUND` (y su Meta)
  3. `OUTBOUND` (y su Meta)
  4. `COMENTARIOS` (vinculado a `comment`)
  5. `TIEMPO INTERVENCIÓN` (vinculado a `intervention`)
  6. `CÓD. SAP` (vinculado a `sap`)
  7. `AVISOS SAP` (vinculado a `notice`)
- Todos los datos que edite el operador se persisten correctamente en `localStorage` utilizando el turno actual y la hora del intervalo.

### 2. Ancho de Campos Editables
- **Solución:** Se añadieron selectores `nth-child` en [styles.css](styles.css) para forzar los anchos de columna:
  - La columna **Comentarios** (columna 7) se amplió al `30%` (con un mínimo de `220px`) para facilitar la lectura de textos largos.
  - La columna **Tiempo de Intervención** (columna 8) se redujo al `10%` (mínimo de `80px`) para textos breves.

### 3. Tamaño de Letra de 18px en la Tabla Hora/Hora
- **Solución:** Se configuró un tamaño de fuente de **`18px`** en todo el cuerpo de la tabla, celdas editables de entrada y los badges de tasa (Inbound/Outbound). Las cabeceras de columna se configuraron en **`15px`** en negrita para una óptima lectura desde el piso de operaciones.

### 4. Tabla Completa y KPIs Compactos (Eliminación de Scrollbar)
- **Problema anterior:** La tabla Hora/Hora tenía una altura restringida (470px) y una barra lateral de desplazamiento vertical que obligaba a bajar para ver los turnos.
- **Solución:**
  - Se modificaron `.table-wrapper` y `.table-scroll-container` en [styles.css](styles.css) para utilizar `height: auto` y `overflow: visible`, eliminando y ocultando completamente la barra lateral vertical.
  - Para asegurar que la tabla se aprecie completa en pantallas estándar sin hacer tanto scroll en la página completa, se compactaron los márgenes del cabezal general y se redujeron las dimensiones de las tarjetas de KPIs de la parte superior (reduciendo paddings de `24px` a `14px`, tamaño de iconos de `56px` a `44px` y tamaño de fuente de los valores de `28px` a `22px`).

### 5. Sincronización de Tiempos de Detención con SBS
- **Problema anterior:** Los tiempos de Crane 9 y Robot 600A no coincidían con el sistema SBS corporativo. Además, solo se actualizaban las grúas de los pasillos.
- **Solución:**
  - **Normalización de Claves:** Se corrigió el backend en [server.py](server.py) para limpiar ceros a la izquierda en los IDs de pasillo (ej: convirtiendo `"09"` en `"9"`). De esta forma, el frontend y el backend se comunican sin perder el mapeo de Crane 9.
  - **Resolvedor Técnico Flexible:** Se implementó la función `resolve_machine_id` en el backend para detectar cualquier ID proveniente de la página web SBS (ej: mapea `600A` o `robot_600a` a su código unificado `L504-600A`).
  - **Soporte Multi-máquina:** Se modificó la API y el bucle principal de [app.js](app.js) para que se actualice la eficiencia, estado y tiempo parado de todos los robots, caballos de fuerza (Horseshoes), plummers y servidores en tiempo real, no solo las grúas.
  - **Alineación de Datos Mock (Fichero server.py):** Se actualizaron las estructuras `MOCK_CRANES` y `MOCK_MACHINES` para reflejar fielmente los valores del SBS real:
    - **Crane 9:** `1.1%` de downtime / `5 min` de detención (Estado: `Running`).
    - **Crane 4:** `99.5%` de downtime / `437 min` de detención (Estado: `Stopped`).
    - **Press Robot 600A:** `23.8%` de downtime / `246 min` de detención (Estado: `Stopped`).

---

## Guía de Mantenimiento Futuro

Si necesitas realizar modificaciones más adelante, los puntos clave de edición son:

### 1. Cambiar los Valores Mock o de Simulación (Modo Fuera de Línea)
En [server.py](server.py):
- Busca la variable `MOCK_CRANES` para actualizar los pasillos del ASRS.
- Busca la variable `MOCK_MACHINES` para actualizar el listado completo de equipos.
- Cada registro soporta los campos `efficiency` (número float de `0` a `100`), `stopped_minutes` (minutos enteros), `stopped_time_str` (ej: `'5 min'`), y `status` (`'Running'` o `'Stopped'`).

### 2. Modificar el Mapeo de Nombres de Máquina
Si en SBS se cambia el nombre o ID de una máquina, edita la función `resolve_machine_id(input_id)` en [server.py](server.py) para que asocie la nueva cadena de texto al ID técnico del dashboard (los cuales están listados en [machinesData.js](machinesData.js)).

### 3. Modificar Estilos Visuales de la Tabla o Tarjetas
En [styles.css](styles.css):
- **Tamaño de letra de la tabla:** Cambia el valor en `.sbs-rates-table { font-size: 18px; }` y los `.comment-cell`, `.sap-code-cell`, `.notice-code-cell`.
- **Ancho de columnas:** Modifica los selectores `.sbs-rates-table td:nth-child(...)` para cambiar el espacio de los campos.
