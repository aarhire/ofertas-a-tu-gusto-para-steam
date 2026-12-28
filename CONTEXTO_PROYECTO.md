# Ofertas a tu gusto para Steam

## Estado de 8.0 en preparación

La rama feature/8.0-cierre continúa desde feature/7.10-parecidos-juego, ya aprobada por el propietario en su rama. El propietario autorizó continuar con 8.0 tras el push de 7.10 y aprobó preparar su cierre técnico. El manifiesto declara 8.0. Se ha generado el paquete limpio `steam-ofertas-8.0.zip` con `scripts/empaquetar.cjs` y se ha comprobado su instalación en Chrome y Edge con `scripts/validar-navegadores.cjs --paquete`; también se añadieron `PRIVACIDAD.md` y `DISTRIBUCION.md`. Las pruebas con cuentas y servicios reales autorizados, lector de pantalla, zoom y capturas manuales siguen pendientes. Publicar requiere una decisión expresa. Las secciones históricas inferiores describen estados anteriores.

El hito 7.10 añadió el buscador de juegos parecidos por etiquetas de Steam, con presupuesto por juego y explicación de coincidencias. El hito 7.9 completó la validación automatizada en Chrome y Edge; las pruebas manuales pendientes se conservan en PRUEBAS.md.

El hito 7.7 añadió cobertura de etiquetas y packs, bibliotecas parciales, duración compartida y comparación de la mejor opción individual con la combinación. El hito 7.6 verificó moneda, región e importe en Ofertas.steamPrice, la confirmación de símbolos ambiguos por aplicación con ConfirmarPrecios.lote, la caché regional con pricesVerified, las consultas públicas sin credenciales y la recuperación de alarmas y avisos en background.js. PRUEBAS_MANUALES.md recoge los límites y los procedimientos reproducibles.

## Continuidad del hito 7.5

La referencia v7.4-baseline conserva el origen. En el cierre de 7.5 se sustituyó el POST por steamWishLink, un enlace a la ficha oficial. authInfo y sessionData mantienen la lectura verificada para personalizar, identificar deseados e importar a vigilancia. No hay acceso directo a cookies. Los cambios hechos en Steam se leen al repetir la búsqueda. updateSetting coordina listas con Web Locks, applySettings sincroniza pestañas y readBackup valida copias.

El propietario confirmó el reconocimiento de cuenta, el comportamiento sin sesión y la persistencia con importación y exportación. Consulta PRUEBAS_MANUALES.md para las migraciones y las pruebas de navegador. El alcance autorizado incluye 7.6; la versión del manifiesto se actualizó a 7.6 con autorización del propietario, sin fusión de su PR ni desarrollo de 7.7.

La nueva serie de tests/matematicas.test.cjs usa semilla 7501 y 500 catálogos de nueve juegos. Se desconoce la semilla de la comprobación puntual anterior. Consulta AGENTS.md, README.md, CHANGELOG.md, ROADMAP.md y PRUEBAS_MANUALES.md. La descripción histórica siguiente sirve como referencia de 7.4.

Documento de contexto para empezar una conversación nueva. Estado revisado el 18 de diciembre de 2026.

## 1. Qué estamos construyendo

Es una extensión de escritorio en español para navegadores basados en Chromium. Su propósito es ayudar a una persona a decidir qué juegos de Steam comprar con un presupuesto limitado, teniendo en cuenta sus gustos, los precios y lo que ya tiene disponible.

La pregunta que guía el producto es «Tengo 20 € y quiero jugar a algo nuevo. ¿Qué juegos me recomendarías comprar hoy y por qué?». Hay tres decisiones distintas. Primero, qué juegos encajan con el jugador. Segundo, si el precio actual resulta atractivo. Tercero, qué conjunto de juegos cabe en el presupuesto. La extensión debe explicar las recomendaciones para que el usuario pueda juzgarlas y corregirlas.

Un segundo caso de uso es descubrir qué títulos ya tienen en común varias personas y cuáles admiten el tipo de cooperativo que buscan. Esta consulta incluye juegos sin descuento.

El producto funciona localmente en el navegador. El cálculo de gustos y las combinaciones se ejecutan en JavaScript. No requiere contratar un modelo de IA ni mantener un servidor propio. Sí necesita conexión para consultar los servicios externos. La extensión propone juegos y enlaza a las tiendas. La decisión de compra corresponde al usuario.

## 2. Estado real y punto de partida

Localiza la raíz que contiene `manifest.json`, `app.html` y `app.js`. Para continuar el desarrollo usa los archivos actuales de la carpeta. El archivo `steam-ofertas-6.9.zip` es un paquete anterior y no contiene todas las mejoras posteriores. Evita extraerlo encima del trabajo actual.

| Hito | Alcance que ya existe en el código |
|---|---|
| 6.9 | Correcciones de caché, presupuestos decimales, avisos por país, privacidad de copias e inicio de pruebas automáticas. Versión declarada antes de 7.6. |
| 7.0 | Motor de afinidad, historial, actividad reciente, deseados, votos reversibles y explicaciones. |
| 7.1 | Navegación, tres vistas, perfiles editables, resultados progresivos, cancelación y controles de teclado. |
| 7.2 | Calidad del precio, recomendación combinada, mínimos históricos por región y tratamiento de datos ausentes. |
| 7.3 | Optimizador con seis criterios, límite conjunto, saldo y protección ante cálculos excesivos. |
| 7.4 | Filtros de características, datos desconocidos y búsqueda de juegos en común. |
| 7.5 | Lectura de deseados mediante enlace oficial, seguridad, sincronización y copias. |
| 7.6 | Precios, moneda regional, fallos de red, avisos y recuperación de alarmas. |
| 7.7 | Cobertura de etiquetas y packs, bibliotecas parciales, duración y comparación de presupuesto. |
| 7.8 | Primera búsqueda guiada, accesibilidad, teclado, rendimiento y cargador con personajes. |
| 7.9 | Validación integral en Chrome y Edge; cuentas y revisión manual pendientes. |
| 7.10 | Buscador de juegos parecidos por etiquetas, con presupuesto por juego. |
| 8.0 | Cierre técnico: manifiesto 8.0, paquete limpio, privacidad y permisos; publicación pendiente de decisión expresa. |

Los números 7.0 a 8.0 identifican hitos de trabajo. No hay que interpretar la tabla como un historial de versiones publicadas. El 23 de diciembre pasaron 251 pruebas locales, sin fallos ni omisiones. La suite combina pruebas de lógica con integraciones simuladas y validaciones en navegadores reales. Queda por demostrar el comportamiento con cuentas y servicios reales, lector de pantalla, zoom y notificaciones visuales. No hay evidencia suficiente para declarar lista la 8.0.

## 3. Cómo probarla por primera vez

1. En Chrome abre `chrome://extensions` o en Edge `edge://extensions`. Activa el modo de desarrollador, pulsa **Cargar descomprimida** y elige la raíz del proyecto. Si ya está cargada desde esa carpeta, utiliza **Recargar** y vuelve a abrir la interfaz. Conserva una copia de ajustes antes de probar una migración.
2. Inicia sesión en la tienda de Steam en el mismo navegador para obtener la experiencia personalizada. Pulsa el icono de la extensión. Se abre una pestaña propia con la interfaz.
3. En **Cuenta y biblioteca familiar** puedes dejar SteamID64 y clave de Steam vacíos si la sesión se detecta correctamente. Como alternativa se pueden usar un SteamID64 de 17 dígitos y una clave de la API de Steam. La ficha oficial gestiona los cambios de wishlist. Una biblioteca privada o inaccesible limita la personalización.
4. Elige país, introduce un precio máximo, por ejemplo 20,00 €, y pulsa **Buscar ofertas**. Para empezar, usa pocos filtros. La clave de IsThereAnyDeal es opcional y habilita la comparación histórica.
5. Examina las explicaciones, prueba un voto, ordena por calidad del precio y abre **Combinar ofertas con mi presupuesto**. Guarda una búsqueda si quieres repetirla. Si encuentras un error, usa **Diagnóstico** y revisa **Copiar informe** antes de compartirlo.

Se admiten España, Alemania, Francia e Italia en EUR, Estados Unidos en USD, Reino Unido en GBP, México en MXN y Brasil en BRL. La aplicación no convierte monedas. Hay que comprobar que la tienda y los servicios devuelven datos compatibles con la región solicitada.

## 4. Qué ocurre durante una búsqueda

1. La interfaz comprueba los datos introducidos y prepara un trabajo cancelable. Obtiene las ofertas y el contexto del jugador en paralelo cuando es posible.
2. Para identificar al jugador puede obtener un token temporal de la sesión de Steam o utilizar las credenciales manuales. Reúne biblioteca, tiempos de juego, deseados y juegos de las bibliotecas familiares accesibles. Cada fuente puede tener una cobertura distinta.
3. Consulta las páginas de resultados de Steam por región y precio. Extrae identificadores, precios, descuentos, reseñas y los demás campos disponibles. Los juegos y los packs se gestionan por separado. Los límites de paginación y los fallos de red pueden producir resultados incompletos.
4. Reutiliza entradas completas de caché durante tres horas si coinciden región y categoría y cubren el presupuesto pedido. La caché de ofertas se limita a seis entradas y unos 4 MiB. El techo de descarga se redondea hacia arriba y el límite exacto se aplica después. Así una consulta de 9,10 € puede aprovecharse para otra de 9,90 € sin perder un juego de 9,50 €. Las páginas incompletas no deben guardarse como completas.
5. Descarta duplicados, juegos ocultos y títulos que ya constan como disponibles, según el modo de búsqueda. Un pack con parte de su contenido en tu biblioteca requiere un tratamiento distinto de un pack que ya tienes entero. Si no se puede leer la biblioteca, pueden aparecer títulos que ya posees.
6. Obtiene etiquetas por lotes. Cuando la cobertura resulta insuficiente, usa búsquedas por etiqueta u otras fuentes de respaldo según la operación. SteamSpy puede complementar datos de juegos. No se debe presentar una descarga parcial como cobertura completa.
7. Calcula afinidad y explicaciones, aplica filtros y ordena los resultados. Mientras se descarga puede mostrar hasta 20 tarjetas provisionales. El orden definitivo se decide al completar la consulta. La comparación histórica puede continuar actualizándose después.
8. Una búsqueda terminada actualiza el contexto que necesitan los avisos. **Cancelar** o **Esc** permite recuperar la consulta anterior antes de la fase final de guardado. Una cancelación no debe sustituir la caché válida, el informe ni el perfil de avisos. Los campos editados sí pueden guardarse automáticamente.

Hay tres recorridos principales. **Buscar ofertas** descubre juegos rebajados y alimenta el presupuesto. **Buscar por nombre** sirve para consultar un juego o saga concreta. **Juegos en común** cruza bibliotecas ya existentes. No conviene aplicar las reglas de exclusión de juegos poseídos a esta última vista.

## 5. Cómo aprende los gustos

El motor de `gustos.js` construye un perfil de etiquetas a partir de tres muestras. Los pesos iniciales son relativos y editables.

| Fuente | Peso | Muestra inicial |
|---|---:|---|
| Historial | 55 | Hasta 25 juegos con más de una hora, ordenados por tiempo total. |
| Actividad reciente | 30 | Hasta 10 juegos por minutos en las dos últimas semanas. Si faltan esos minutos se puede usar la fecha reciente de la última partida. Un cero explícito es distinto de un dato ausente. |
| Wishlist | 15 | Hasta 12 deseados distintos para los que se puedan aprovechar las etiquetas. |

Las horas se ponderan de forma logarítmica para que un juego con miles de horas no absorba casi todo el perfil. Cada fuente se normaliza por separado. Las etiquetas generales como Action, Indie o Singleplayer conservan el 35 % del peso de una etiqueta específica en la misma posición. El usuario puede crear varios perfiles para la misma biblioteca, ajustar las fuentes de 0 a 100 y asignar a una etiqueta peso normal, doble, mitad o cero. Los pesos no tienen que sumar 100.

**Cómo se puntúa una oferta**

- Se suman los pesos de las etiquetas coincidentes y se divide por la suma de las ocho etiquetas de mayor peso del perfil. El cociente se limita a 1.
- Si existen reseñas válidas, se multiplica por `0,85 + 0,15 × proporción de reseñas positivas`. Con un 80 % de reseñas positivas el multiplicador es 0,97. Sin dato válido se mantiene la puntuación calculada.
- Un juego de la wishlist puede sumar hasta 10 puntos aunque no esté en la muestra que formó el perfil.
- **Más como este** y **Menos como este** aplican hasta +18 o −18 puntos al propio juego. Para los demás se consideran las primeras seis etiquetas y se ajustan 3 puntos por coincidencia con una preferencia neta, hasta ±12. Los votos opuestos se compensan. Volver a pulsar el mismo voto lo retira.
- El resultado se limita entre 0 y 100. Un pack promedia los resultados calculables de hasta sus cinco primeros juegos. No representa necesariamente a todos sus componentes.
- **Encaja por** explica hasta tres coincidencias y su origen. Cuando procede, se ofrece una referencia a un juego similar de la biblioteca.

Una afinidad del 90 % es una puntuación de similitud, no una probabilidad demostrada de que el juego vaya a gustar. Un cero puede representar una comparación válida sin coincidencias. Un guion indica que no se pudo calcular. Si solo hay una señal explícita de voto o wishlist, el motor parte de una base neutral del 50 % y lo explica. Cuando no hay afinidades comparables se puede explorar por descuento o precio.

Los perfiles comparten biblioteca, votos y vigilancia. Ignorar una etiqueta elimina su aporte al perfil. Para evitar que aparezcan juegos con esa etiqueta, hay que excluirla en los filtros. Restablecer votos y restablecer pesos son acciones independientes.

## 6. Cómo se decide si compensa comprar

La tarjeta distingue tres métricas. **Afinidad** indica cuánto encaja el juego contigo. **Calidad del precio** refleja qué tan favorable es el precio según los datos disponibles. **Recomendación** combina ambas puntuaciones con el mismo peso.

La cercanía al mínimo se calcula como `mínimo histórico / precio actual × 100`, con un máximo de 100. Igualar o mejorar el mínimo obtiene 100 de cercanía. Si el descuento y la cercanía están disponibles, la calidad es su media. Si solo hay una señal, se identifica cuál se ha utilizado. La recomendación conjunta requiere afinidad y calidad válidas.

**Ejemplo ficticio.** Un juego cuesta 10 €, tiene un descuento del 60 %, un mínimo histórico de 8 € y una afinidad del 90 %. La cercanía es 80, la calidad del precio es 70 y la recomendación es 80 sobre 100. El juego queda fuera de **Solo mínimos históricos** porque hoy cuesta 2 € más que el mínimo. La comparación se hace en céntimos aunque la nota redondeada dé 100.

IsThereAnyDeal puede aportar mínimos de otras tiendas del mismo país. No deben etiquetarse como el mínimo histórico exclusivo de Steam. Los datos incompatibles por divisa o región se descartan. Con clave, la interfaz consulta normalmente la página visible. Al ordenar por calidad o recomendación o filtrar por mínimos, intenta cubrir todas las páginas relevantes con lotes de hasta 100 juegos. Permite reintentar consultas fallidas sin descartar los lotes correctos. Los mínimos de esa búsqueda se mantienen en memoria.

Sin clave se puede usar el descuento cuando esté disponible. La ausencia de historial no prueba que una oferta sea extraordinaria. Los packs quedan fuera del filtro de mínimos. No se debe inventar una fecha de fin, duración, precio original o previsión de futuras rebajas.

## 7. Cómo funciona el optimizador

El precio máximo se usa tanto para buscar juegos individuales como para limitar el coste total de la combinación. Si la búsqueda cubrió hasta 20 € y se reduce el límite a 15 €, se puede recalcular con esos datos. Si se sube a 30 €, se debe repetir la búsqueda para incluir juegos que antes no se descargaron.

El panel trabaja sobre todas las páginas filtradas de la última búsqueda de ofertas. Excluye packs, juegos ocultos, poseídos conocidos, duplicados, precios ausentes o sin coste y divisas incompatibles. Cada aplicación puede seleccionarse una sola vez. Los importes se calculan en céntimos. En caso de empate se favorece gastar menos.

| Estrategia | Qué maximiza y qué hay que saber |
|---|---|
| Afinidad | Suma de afinidades positivas. Puede elegir varios juegos moderadamente afines frente a uno con mejor nota individual. |
| Ahorro | Diferencia entre precio original observado y precio final en la misma moneda. Un porcentaje aislado no garantiza el ahorro exacto. |
| Cantidad | Número de juegos que caben. Puede funcionar sin perfil de gustos. |
| Variedad | Número de primeras etiquetas distintas. Es una aproximación a la diversidad de géneros. |
| Calidad | Suma de las puntuaciones de calidad del precio. Puede variar al completarse las consultas históricas. |
| Duración | Minutos explícitos de duración disponibles. Las horas jugadas de la biblioteca no sustituyen ese dato. |

Por ejemplo, con 20 € y tres juegos de 18 €, 11 € y 9 € que tengan afinidades de 95, 82 y 80, la estrategia de afinidad selecciona los dos últimos. Suman 162 puntos y cuestan exactamente 20 €. No equivale a maximizar la media de afinidad.

Cantidad y variedad usan ordenación por precio. Las demás estrategias pueden recurrir a programación dinámica para la mochila 0/1. Hay límites de 20 000 filas, un millón de columnas y 25 millones de celdas. Si se supera el límite, se pide reducir presupuesto o filtrar. La lista se puede paginar sin alterar el total ni el saldo.

## 8. Filtros, cooperación e interfaz

- Los filtros básicos incluyen texto, etiquetas que deben coincidir, etiquetas excluidas, descuento, precio, fechas, valoraciones de usuarios, nota de prensa, packs y categorías estimadas indie, AA o AAA. Estas categorías son aproximaciones.
- Los filtros avanzados incluyen idioma de textos y voces por separado, cooperativo local y en línea, multijugador, mando, Steam Deck, Linux, reseñas mínimas, acceso anticipado, compras internas, DRM de terceros, duración y fin de oferta.
- Los criterios activos se combinan. Al usar filtros de características se excluyen packs. Por defecto, la falta del dato necesario impide confirmar la coincidencia. **Admitir datos desconocidos** permite mostrarla con una advertencia. Una incompatibilidad conocida sigue descartando el juego. La ausencia de una mención a DRM, por ejemplo, no demuestra que esté libre de DRM.
- **Juegos en común** permite usar SteamID64 introducidos manualmente o propietarios que Steam identifica en las copias familiares. Se comparan identificadores de aplicación de bibliotecas accesibles. Hay que informar de perfiles privados, inaccesibles o repetidos. Una copia compartida no demuestra que dos personas tengan licencias para jugar simultáneamente.
- La interfaz dispone de lista, cuadrícula y vista compacta, navegación con teclado, búsquedas guardadas, copia de resultados, ocultación y restauración. Los filtros de resultados y los juegos ocultos se restablecen por separado.

## 9. Wishlist, vigilancia y avisos

| Función | Comportamiento |
|---|---|
| Wishlist de Steam | Es la lista de deseados real de la cuenta. La extensión abre la ficha y el usuario decide allí si añade o quita el juego. |
| Vigilancia local | El usuario fija un precio objetivo por juego. Puede importar deseados a la vigilancia. Cada aviso conserva su país y moneda originales. |
| Aviso diario | Busca ofertas nuevas por encima de un umbral de afinidad, inicialmente 80 %, usando país, precio máximo y perfil guardados de la última búsqueda de ofertas, además de los votos. |

El servicio de fondo configura comprobaciones de precios cada tres horas y una comprobación diaria opcional. Se ejecuta mediante las alarmas del navegador y necesita que el entorno de la extensión pueda funcionar. No hay garantía de que se ejecute a una hora exacta con el ordenador suspendido o el navegador completamente cerrado.

La vigilancia evita repetir el mismo precio o avisar por una subida dentro del límite. Puede avisar de otra bajada o de una nueva entrada en el rango después de que se haya superado el objetivo. La moneda devuelta debe coincidir. El aviso diario omite juegos poseídos conocidos, ocultos y sin afinidad calculable. Recuerda identificadores ya avisados. No reproduce todos los filtros avanzados de la pestaña. Repetir la búsqueda actualiza el contexto si la biblioteca o la wishlist han cambiado fuera de la extensión.

## 10. Arquitectura y datos

| Archivo | Responsabilidad y puntos de entrada |
|---|---|
| `manifest.json` | Manifest V3, versión, iconos, permisos, dominios y registro del servicio de fondo. |
| `app.html` | Estructura, estilos y carga de scripts clásicos en orden. |
| `app.js` | Coordinación de la interfaz y las peticiones. Empezar por `run`, `buildContext`, `loadDeals`, `manual`, `findCommon`, `view`, `loadLows`, `renderBudget` y `readBackup`. |
| `gustos.js` | Muestreo, aprendizaje por etiquetas, votos y puntuación. El motor se comparte entre la interfaz y los avisos. |
| `ofertas.js` | Evaluación del precio, descuento, mínimo histórico, divisas y recomendación. |
| `red.js` | Consultas públicas de Steam con credenciales omitidas, tiempo máximo, reintentos limitados y confirmación de dólares por aplicación. |
| `optimizador.js` | Selección de juegos por presupuesto y criterio. |
| `filtros.js` | Normalización de características y comprobación de coincidencias. |
| `background.js` | Apertura de la pestaña, alarmas, notificaciones, vigilancia y aviso diario. |
| `icons/` | Iconos de la extensión. |
| `LEEME.md`, `PRUEBAS.md` | Guía funcional y comprobaciones manuales. |
| `tests/*.test.cjs` | Pruebas con el ejecutor integrado de Node.js. Hay pruebas por hito, de regresión, votos, combinaciones y optimización. |

El navegador carga `gustos.js`, `ofertas.js`, `red.js`, `optimizador.js`, `filtros.js` y finalmente `app.js`. Antes de modificar módulos compartidos comprueba su uso tanto en la página como en el servicio de fondo y en los entornos simulados de las pruebas. No se necesita un servidor de desarrollo ni compilación para cargar la carpeta.

**Servicios externos.** Steam Store aporta sesión, catálogo, descuentos y lectura de la wishlist. La API de Steam aporta información de cuenta y biblioteca, según permisos y visibilidad. SteamSpy sirve de respaldo para etiquetas. IsThereAnyDeal aporta el historial opcional. Algunas consultas dependen de rutas internas y del HTML de Steam. Cambios del proveedor, límites de peticiones o datos incompletos pueden provocar fallos aun cuando todas las pruebas locales pasen.

**Privacidad.** El manifiesto declara `storage`, `alarms` y `notifications`, además de acceso a los cuatro dominios de datos. Las claves opcionales se guardan en el almacenamiento local sin cifrado adicional. Los ajustes exportados excluyen las claves API, pero pueden contener identificadores personales, votos, etiquetas, perfiles, juegos vigilados, ocultos y búsquedas. Los perfiles inferidos y las credenciales no deben acabar en informes públicos. Las copias anteriores a 6.9 pueden contener claves. Para depurar, usar datos de prueba y revisar los registros antes de compartirlos.

## 11. Cómo verificar cambios

Desde PowerShell, en la raíz y con Node.js 26 se puede ejecutar la suite local con este comando.

```powershell
node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs
```

Para comprobar la sintaxis de todos los archivos JavaScript principales se puede ejecutar lo siguiente.

```powershell
Get-ChildItem -File -Filter *.js | ForEach-Object {
    node --check $_.FullName
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

Las pruebas relevantes son `regresion.test.cjs`, `gustos.test.cjs`, `combinacion.test.cjs`, `optimizador.test.cjs` y `hito-7.0.test.cjs` hasta `hito-7.4.test.cjs`. Antes de cambiar nada, repetir la suite y anotar el resultado. Después, reproducir el problema concreto, añadir o actualizar pruebas que conserven la cobertura previa, validar la corrección y volver a ejecutar la suite completa.

## 12. Próximo objetivo acordado, versión 8.0 estable

El siguiente trabajo es verificar las funcionalidades existentes en conjunto y corregir los fallos encontrados. Estas son las prioridades recomendadas para organizarlo.

### Prioridad 1. Validación real en Chromium

1. Instalar la carpeta actual y comprobar la consola de la página y la del servicio de fondo. Probar una instalación limpia y una actualización desde 6.9 conservando ajustes, ocultos, búsquedas y vigilancia.
2. Ejecutar `PRUEBAS.md` y ampliar la evidencia para los hitos nuevos. Registrar fecha, navegador, versión, país, tipo de sesión, acción, resultado esperado y observado. Identificar con claridad lo que no se pueda probar.
3. Comparar una selección de ofertas con la tienda real. Revisar presupuesto decimal, precios originales, descuentos, packs, títulos poseídos, bibliotecas privadas y parciales. Probar al menos dos países con monedas distintas cuando sea posible.
4. Contrastar mínimos con y sin clave y comprobar tienda de origen, moneda, recuperación de lotes fallidos y resultados parciales. Revisar especialmente si Steam proporciona duración, fin de oferta, DRM y compras internas. Si no hay datos fiables, conservar el estado desconocido.
5. Probar votos, cambios de perfil, filtros, ordenación, paginación y las seis estrategias de presupuesto sobre la misma búsqueda. Confirmar que ninguna combinación supera el límite o incluye duplicados. Probar dos pestañas al mismo tiempo.
6. Comprobar avisos y vigilancia con el navegador en segundo plano. Usar cuentas y juegos de prueba autorizados para las acciones que modifiquen la wishlist real. Confirmar que no se repiten notificaciones indebidamente.

### Prioridad 2. Rendimiento, accesibilidad y seguridad

- Medir una primera búsqueda y su repetición con caché. Registrar duración, peticiones, memoria, capacidad de respuesta y cobertura con catálogos grandes. Comprobar cancelar, volver a buscar y cambiar de país sin mezclar resultados antiguos.
- Revisar cuadrícula, lista y vista compacta en ventanas estrechas, a 320 píxeles y con zoom al 200 %. Recorrer la interfaz con teclado y lector de pantalla. Validar pérdida de foco, mensajes de error, progreso y estados vacíos.
- Revisar permisos, manejo de sesiones, enlaces e imágenes externos, contenido de Steam insertado en la interfaz, validación de JSON importado y eliminación de secretos de registros y copias. Mantener el acceso a datos al mínimo necesario.
- Contrastar el comportamiento real con la documentación. Corregir primero los errores que puedan mostrar precios equivocados, modificar datos sin intención o hacer perder ajustes.

### Prioridad 3. Cierre y distribución

Antes de declarar la versión 8.0, exigir evidencia de pruebas automáticas y manuales, revisión independiente, documentación al día y ausencia de regresiones críticas conocidas. Si falta probar una integración esencial, dejarla explícitamente pendiente. Una vez superados los criterios, actualizar el manifiesto, preparar un ZIP limpio con la extensión y sus recursos necesarios, verificar una instalación desde ese ZIP y documentar cómo actualizar sin perder datos.

Preparar la política de privacidad, la explicación de permisos, las capturas y la ficha de tienda es parte del trabajo previo a distribución. Publicar o desplegar requerirá una decisión expresa del propietario.

## 13. Ideas posteriores, fuera del alcance inmediato

Se han comentado gráficas de evolución de precios, descubrimiento de juegos poco conocidos, análisis de juegos comprados sin jugar, recomendaciones para grupos, planificación de rebajas y comparación entre tiendas oficiales. Son propuestas para valorar después de estabilizar la versión actual. No deben tratarse como funciones terminadas ni como requisitos ya aprobados para la 8.0.

## 14. Mensaje de arranque para el siguiente chat

> Estoy desarrollando **Ofertas a tu gusto para Steam**, una extensión de Chromium en español. Usa este documento como contexto y contrástalo con la carpeta de código actual. Mi prioridad es que el usuario pueda decidir qué comprar según sus gustos y presupuesto, con precios fiables y recomendaciones explicables. El manifiesto declara 8.0 y están implementados los hitos 7.0 a 7.10; 8.0 está en preparación con paquete limpio y validación manual pendiente. Quiero preparar una 8.0 estable. Empieza por comprobar el estado de los archivos y ejecutar las pruebas. Identifica qué puntos necesitan validación real y prioriza problemas reproducibles de precios, datos, funcionamiento y experiencia de uso. Conserva el trabajo actual, los ajustes de los usuarios y la arquitectura local. Distingue siempre entre lo implementado, lo verificado con simulaciones y lo probado en un navegador real. Si no tienes acceso a los archivos, pídeme la carpeta actual o una copia sin credenciales. No presupongas que el ZIP antiguo contiene las últimas funciones.
