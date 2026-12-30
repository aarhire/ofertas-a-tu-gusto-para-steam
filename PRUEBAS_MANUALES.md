# Verificaciones del proyecto

## 8.0.1 · Sesión de Steam sin token

El propietario reportó que la extensión publicada 8.0 no detectaba la cuenta con la sesión de Steam abierta si no se introducían SteamID64 y API key. El informe técnico indicó `sin sesión`. Las comprobaciones en Chrome mostraron que `pointssummary/ajaxgetasyncconfig` respondía 200 con `data` vacío tanto desde la extensión como desde la propia tienda, mientras que `dynamicstore/userdata/` devolvía la biblioteca y los deseados y la página `/account/` contenía un enlace `/profiles/<SteamID64>`.

Se añadió un modo de sesión sin token que obtiene el SteamID64 de `/account/`, lee `userdata` y lo usa para excluir juegos poseídos y cargar la wishlist cuando `authInfo` no devuelve `webapi_token`. No se añadieron permisos ni dominios; la API key sigue siendo opcional y necesaria para horas e historial completo. Se añadieron dos regresiones: detección de sesión sin token e importación de deseados por esa vía; también se adaptó la prueba de sesión cerrada para comprobar que se consulta `userdata` pero no se leen bibliotecas privadas.

Desde la raíz se ejecutó `node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs`: **253/253 pruebas superadas**. Todos los JS principales pasaron `node --check`. `node scripts/empaquetar.cjs` generó `steam-ofertas-8.0.1.zip` (18 archivos, 102086 bytes, SHA-256 `f900609d7bbdf2ed49348a561faa00f0c4360d334851ed7306e8084b8244348f`). `node scripts/validar-navegadores.cjs --paquete` validó el ZIP en Chrome 159.0.8154.113 y Edge 159.0.4402.78: versión y pie 8.0.1, sección de parecidos, 800/320 px, movimiento reducido y sin excepciones no capturadas.

Queda pendiente probar en la cuenta real del propietario que una búsqueda sin API key muestra la sesión detectada, excluye los juegos poseídos y carga la wishlist; y subir la 8.0.1 a Chrome Web Store como actualización.

## 8.0 en preparación

### Regresiones, paquete y navegadores

Desde la raíz, en PowerShell con Node 26 y Git en PATH, se ejecutó la suite con `node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs`: **251/251 pruebas superadas** y ninguna omitida. Los archivos JavaScript principales y los scripts nuevos pasaron `node --check`. La nueva prueba `tests/paquete80.test.cjs` comprueba la lista blanca de 18 archivos del paquete y que no incluya tests, scripts, `.private`, `.git`, `.commandcode` ni ZIP históricos.

Se ejecutó `node scripts/empaquetar.cjs`: `steam-ofertas-8.0.zip` contiene 18 archivos (101665 bytes), SHA-256 `293e9bfb46556ad2a67deb66f2169e7cb395dfadf9076ff59252ec2204ee2023`, con la extensión, iconos, cuatro SVG, `LEEME.md` y `PRIVACIDAD.md`; sin tests, scripts, `.private`, `.git` ni ZIP históricos.

Se ejecutó `node scripts/validar-navegadores.cjs --paquete` con Chrome 159.0.8154.113 y Edge 159.0.4402.78: ambos extraen el ZIP, comprueban que la lista y el contenido de cada archivo coinciden con el repositorio, que la versión del ZIP coincide con la del manifiesto y lo cargan como extensión limpia en 8.0, con versión y pie 8.0, sección de parecidos, 800/320 px, movimiento reducido y sin excepciones no capturadas. La forma `--paquete=archivo.zip` se comprueba también tras la revisión independiente.

### Rediseño visual

Se revisó la interfaz en escritorio (1280 × 900) y móvil (390 × 844) antes y después del rediseño. Se mantuvieron todos los IDs, flujos y atributos accesibles; la suite (251/251), la comprobación de contraste/reflejos de diseño (0 FAIL; únicos WARN de `.wishb`/`.swbtn`, ya existentes) y la validación del ZIP en Chrome/Edge se reejecutaron, incluida la ausencia de desbordamiento a 320 px. El rediseño incluye barra lateral fija tipo consola de ofertas, marca pixel-art, navegación vertical con sección activa, cabecera móvil compacta y desplazable, bienvenida en tres pasos, esquinas rectas, marcadores pixel, cifras monoespaciadas, botones/inputs con foco visible y tarjetas de resultados refinadas.

### Redacción para tienda

Se precisó en `PRIVACIDAD.md` y `DISTRIBUCION.md` que no se solicita el permiso `cookies`, pero las funciones de sesión usan la sesión de Steam abierta para cuenta, biblioteca y deseados, mientras que las lecturas públicas van sin cookies. Se añadió el aviso de independencia de Valve Corporation en política, README y ficha. El paquete 8.0 se regeneró y validó en Chrome y Edge; suite 251/251.

### Informe real del propietario (28 de diciembre de 2026)

Se recibió un informe de la extensión v8.0 en Chrome 159 en España con acceso mediante API key y 24 juegos vigilados. La última búsqueda, con precio máximo 100 €, packs activados y filtros `minReviews=500` y `minUser=70`, encontró 2648 ofertas y mostró 1722 en 13 s, con 32 consultas de catálogo, 0 aciertos de caché, 23 lotes de etiquetas y 26,2 MB de memoria. El informe indica resultados parciales y errores históricos 429 de Steam (el último, a las 15:10; la búsqueda fue a las 16:09). Al ser parcial, la búsqueda no se guarda en caché, lo que explica los 0 aciertos de caché. No aparecen claves, cookies ni identificadores personales en el informe. Queda pendiente repetir cuando Steam no limite las consultas y comprobar el texto de aviso de la búsqueda incompleta si vuelve a ocurrir.

### Documentación y límites

Se añadieron `PRIVACIDAD.md` (datos tratados, permisos, servicios externos y conservación) y `DISTRIBUCION.md` (borrador de ficha, permisos, capturas pendientes y decisión expresa de publicación). No se añadieron permisos, dominios ni servicio de fondo.

Quedan pendientes las pruebas manuales con cuenta/servicios reales, lector de pantalla, zoom al 200 %, notificaciones visuales/sonoras, capturas y la revisión del responsable/contacto antes de publicar. Publicar o distribuir requiere una decisión expresa del propietario.

## 7.10 validado en rama

### Regresiones y sintaxis

Desde la raíz, en PowerShell con Node 26 y Git en PATH, se ejecutó la suite con `node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs`: **250/250 pruebas superadas** y ninguna omitida. Las 238 pruebas previas se conservan; las 12 nuevas de `tests/hito-7.10.test.cjs` cubren el cálculo de parecido por etiquetas y su prioridad por posición, la separación entre secuelas y juegos del mismo género, la resolución del juego base frente a secuelas, el presupuesto por juego, la disponibilidad de la opción de orden tras una búsqueda normal, la limpieza al quitar o cambiar la referencia, la búsqueda válida después de un intento vacío, la independencia de los filtros de ofertas, la repetición con **Actualizar datos** e Intro en el precio, la exclusión del juego de referencia y de resultados sin parecido suficiente, las validaciones de entrada y la presencia accesible de la nueva sección y opción de orden. Los archivos JavaScript principales pasaron `node --check`.

### Alcance implementado

El buscador resuelve el juego de referencia en el catálogo público de Steam, obtiene sus etiquetas y candidatos por lotes, puntúa con `Gustos.similarity` y filtra por país, precio máximo por juego y ajustes compatibles. Busca por las etiquetas principales del juego de referencia (hasta 3) para incluir también juegos sin descuento bajo el presupuesto sin descargar todo el catálogo. No se añadieron permisos, dominios ni recursos externos.

### Instalación en navegadores

Se ejecutó `node scripts/validar-navegadores.cjs` con Chrome 159.0.8154.113 y Edge 159.0.4402.78: la instalación limpia reconoce la versión y el pie 7.10, la sección `#similar`, el campo `#sim`, el botón `#simbtn` y el enlace de navegación; también se mantuvieron las migraciones 42/42 y 36/36, la interfaz a 800 y 320 px y el movimiento reducido.

### Pendiente de validación manual

Quedan sin probar en navegador real: la calidad de los parecidos con juegos conocidos (por ejemplo *Disco Elysium*), la búsqueda con nombres con edición/subtítulo, la respuesta con un juego de referencia que no esté en oferta, dos países/monedas, filtros y orden en la interfaz, y la copia de resultados.

## 7.9 en validación integral

### Regresiones y sintaxis

Desde la raíz, en PowerShell con Node 26 y Git en PATH, se ejecutó la suite con `node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs`: **238/238 pruebas superadas** y ninguna omitida. Los archivos JavaScript principales pasaron `node --check`. No se añadieron pruebas nuevas en este hito; se actualizó la expectativa de versión visible a 7.9 y se conservan las 238 pruebas de los hitos anteriores.

Se ejecutó `node scripts/medir-rendimiento.cjs` con el catálogo sintético determinista de 2000 juegos y 40 etiquetas (semilla 7801): `Gustos.sample` 0,33 ms; `Gustos.learn` 0,47 ms; `Gustos.rate` 5,01 ms; `Filtros` 2,72 ms; `Ofertas.evaluate` 1,14 ms; optimizador entre 1,16 y 19,81 ms según objetivo; mejor opción individual 0,40 ms; `Gustos.bulk` 4,51 ms; memoria final 8 MB heap y 46 MB RSS. Son valores de simulación local, no de una búsqueda real y varían entre ejecuciones; el script no impone umbrales de tiempo.

### Instalación, interfaz, migraciones y movimiento reducido

Se ejecutó `node scripts/validar-navegadores.cjs` con Chrome 159.0.8154.113 y Edge 159.0.4402.78. El script usa perfiles temporales aislados, rutas locales y bloqueo de red para las comprobaciones simuladas.

- Instalación limpia e interfaz: en ambos navegadores se comprobó versión y pie 7.9, bienvenida visible, barra de progreso accesible, personaje SVG local cargado (16 × 16, animación `andar`, sobre la barra), ausencia de desbordamiento horizontal a 800 y 320 px, controles `kind`, `q` y `qx` sin bloqueo al cambiar el tipo de juego, y ausencia de excepciones no capturadas durante el arranque y la comprobación en la página y el servicio de fondo.
- Movimiento reducido: con emulación `prefers-reduced-motion: reduce`, `.cameo` queda oculto y `.barwrap` sin relleno superior.
- Migraciones con reinicio: desde `v7.4-baseline` se conservaron 42/42 campos y desde `steam-ofertas-6.9.zip` 36/36 en Chrome y Edge, con enlaces oficiales verificados y sin POST, XHR, `sendBeacon` ni API de cookies. El paquete candidato de validación incluye `red.js` y los cuatro SVG de `sprites/`. Los perfiles temporales se eliminan al terminar el script.

### Avisos, reinicios y precios públicos

- `node scripts/validar-navegadores.cjs --avisos`: en Chrome y Edge aparecieron los identificadores `alert` y `w42`, no se repitieron en la segunda consulta, la alarma de vigilancia recuperó 180 minutos y las alarmas de vigilancia y diaria mantuvieron 0 ms de variación tras dos reinicios completos. El recorrido emite notificaciones reales del sistema operativo con datos ficticios; no se comprobó su presentación visual o sonora ni el paso real de 3 y 24 horas.
- `node scripts/validar-navegadores.cjs --precios`: en Chrome y Edge se consultaron catálogos públicos sin credenciales y se contrastó la primera aplicación con `price_overview`. Resultado observado (sujeto a cambios de Steam): ES 1091500 17,99 EUR / 70 %; US 1091500 17,99 USD / 70 % con confirmación por aplicación; MX 4080220 519,60 MXN / 60 %; BR 227300 16,74 BRL / 75 %; GB 1091500 14,99 GBP / 70 %. En cada región se toma la primera fila no-pack del catálogo público en ese momento; las cifras de MX no son comparables con la tabla de 7.6 porque proceden de otra aplicación.

### Pendiente de validación manual

Quedan sin ejecutar: sesión real de Steam y lectura de biblioteca/deseados familiares, búsqueda real en dos países y monedas distintas desde la interfaz con cuenta, IsThereAnyDeal con clave, apariencia/sonido del sistema para notificaciones, sincronización con dos pestañas, 320 píxeles en el resto de vistas (el validador cubre 320 px en la instalación limpia), zoom al 200 % y recorrido con NVDA/JAWS/VoiceOver. Las pruebas manuales están en `PRUEBAS.md`.

## 7.8 validado en rama

### Regresiones, simulación y medición

Desde la raíz, en PowerShell con Node 26 y Git en PATH, ejecuta el comando de README.md. Resultado integrado en Node 26.14.0 de 238/238 pruebas superadas y ninguna omitida. Las 212 pruebas previas se conservan; las 26 nuevas de `tests/hito-7.8.test.cjs` cubren bienvenida y estado vacío accionables, Enter en filtros, regiones/ARIA, CSS de foco y movimiento reducido, combobox Home/End y cierre sin selección residual, restauración de foco, exclusión inmediata de etiquetas (también ya cruzadas en el perfil), cambio inmediato del tipo de juego sin bloquear controles, personajes originales aleatorios en la barra de carga, panel de características, paginadores, contadores de rendimiento e informe copiado.

Se ejecutó `node scripts/medir-rendimiento.cjs` con un catálogo sintético determinista de 2000 juegos y 40 etiquetas (semilla 7801). En esta ejecución: `Gustos.sample` 0,35 ms; `Gustos.learn` 0,59 ms; `Gustos.rate` 5,38 ms; `Filtros` 2,79 ms; `Ofertas.evaluate` 0,91 ms; optimizador entre 0,85 y 18,31 ms según objetivo; mejor opción individual 0,45 ms; `Gustos.bulk` 4,29 ms; memoria final 8 MB heap y 48 MB RSS. Son valores de simulación local, no de una búsqueda real y varían entre ejecuciones; el script no impone umbrales de tiempo.

Se ejecutó `node scripts/validar-navegadores.cjs` con Chrome 159.0.8154.108 y Edge 159.0.4402.72: migraciones desde v7.4-baseline (42/42 campos) y desde `steam-ofertas-6.9.zip` (36/36) y enlaces verificados. No se ejecutaron `--avisos`, `--precios` ni una sesión real de Steam. Queda pendiente revisar en navegador real con lector de pantalla, a 320 píxeles y con zoom al 200 % la bienvenida, el estado vacío, las tres vistas, los paneles de presupuesto/perfiles/vigilancia y el foco tras las acciones; las pruebas automáticas usan DOM simulado. Las pruebas manuales están en `PRUEBAS.md`.

## Cierre de 7.7

### Regresiones con datos ficticios

Desde la raíz, en PowerShell con Node 26 y Git en PATH, ejecuta el comando de README.md. Resultado integrado en Node 26.14.0 de 212/212 pruebas superadas y ninguna omitida. Las 190 pruebas previas se conservan; las 22 nuevas cubren cobertura de etiquetas y packs, bibliotecas parciales, duración compartida, comparación de la mejor opción individual con la combinación, escapado y presentación del presupuesto. Se adaptaron dobles de pruebas anteriores para modelar las consultas `&tags=` reales. El manifiesto declara 7.7 y el pie de página muestra la misma versión.

Se ejecutó `node scripts/validar-navegadores.cjs` con Chrome 159.0.8154.108 y Edge 159.0.4402.72: migraciones desde v7.4-baseline (42/42 campos) y desde `steam-ofertas-6.9.zip` (36/36) y enlaces verificados. No se ejecutaron `--avisos`, `--precios` ni una sesión real de Steam. Queda pendiente contrastar en Chrome y Edge: etiquetas fuera de las 20 principales, packs con más de 5 juegos, bibliotecas familiares vacías o privadas, `data-duration-minutes` real y la comparación del presupuesto con las seis estrategias. Las pruebas manuales están en `PRUEBAS.md`.

## Cierre de 7.6

### Regresiones con datos ficticios

Desde la raíz, en PowerShell con Node 26 y Git en PATH, ejecuta el comando de README.md. Resultado integrado en Node 26.14.0 de 190/190 pruebas superadas y ninguna omitida. Las 175 pruebas previas se conservan con dobles adaptados a los requisitos de moneda, éxito explícito, límite válido y carga de red.js; las 15 nuevas son regresiones de la revisión independiente. La cobertura incluye las cinco divisas, símbolos ambiguos, decimales, caché regional, catálogos parciales y vacíos, 429, 503, desconexión, JSON inválido, tiempo agotado, cancelación, concurrencia, reinicio, interrupción, credenciales de lecturas públicas y de sesión, precios gratuitos frente a desconocidos, packs pendientes, descuento cero, marcas de alarma, avisos parciales acumulados, persistencia de retiradas de vigilancia, estados corruptos de vigilancia, imágenes y appids. Los 500 catálogos deterministas forman parte de la suite. No son 500 pruebas adicionales.

El 21 de diciembre de 2026 se ejecutó además `node scripts/validar-navegadores.cjs` con Chrome 159.0.8154.108 y Edge 159.0.4402.72: migraciones desde v7.4-baseline (42/42 campos) y desde `steam-ofertas-6.9.zip` (36/36) y enlaces verificados. No se ejecutaron `--avisos` ni `--precios` ni una sesión real de Steam. El manifiesto declara 7.6 desde ese día con autorización del propietario; las compilaciones históricas citadas para migraciones siguen declarando 6.9. Queda pendiente contrastar en Chrome/Edge una búsqueda en US/MX con packs y «$», filas gratuitas reales («Gratis»/«Free»), filas sin precio y la carga de vigilancia corrupta. Las pruebas manuales de la revisión se añaden en `PRUEBAS.md`.

### Navegadores reales en perfiles temporales

Desde la raíz, ejecuta cada comando por separado. El script comprueba el identificador de instalación y el contenido de app.js. Usa una tubería local de depuración y perfiles nuevos en el directorio temporal. No carga perfiles personales. Se pueden indicar otras instalaciones con CHROME_BIN y EDGE_BIN.

- `node scripts/validar-navegadores.cjs` prueba la migración desde v7.4-baseline y, si existe el ZIP local, 6.9. Verifica también los enlaces oficiales de deseados sin navegar a Steam y la instalación limpia con la interfaz, los SVG locales y `prefers-reduced-motion` en Chrome y Edge.
- `node scripts/validar-navegadores.cjs --avisos` usa precios ficticios y API reales de almacenamiento, alarmas y notificaciones. Comprueba los identificadores alert y w42, los retira y repite la consulta sin nuevos avisos. Borra y repone la alarma de vigilancia de 180 minutos. Compara los vencimientos de ambas alarmas y el registro diario después de dos reinicios completos. El doble de red debe permitir cargar el icono local. La detección del servicio de Chrome se hace con Target.getTargets después de cargar la extensión por Extensions.loadUnpacked.
- `node scripts/validar-navegadores.cjs --precios` realiza lecturas públicas en Chrome y Edge sin credenciales. Contrasta la primera aplicación de cada catálogo con price_overview. Muestra observada en esta validación, sujeta a cambios de Steam.

| País | AppID | Precio | Rebaja |
|---|---|---|---|
| ES | 1091500 | 17,99 EUR | 70 % |
| US | 1091500 | 17,99 USD | 70 % |
| MX | 1091500 | 299,70 MXN | 70 % |
| BR | 227300 | 16,74 BRL | 75 % |
| GB | 1091500 | 14,99 GBP | 70 % |

El símbolo estadounidense requirió confirmación por aplicación. El filtro remoto de precio máximo no se toma como garantía de presupuesto. Se vuelve a filtrar localmente.

### Resultado de avisos y reinicios

Chrome 159.0.8154.108 y Edge 159.0.4402.55 registraron ambos avisos locales y ninguno repetido. Una prueba intermedia detectó que perder la alarma tras arrancar desplazaba la vigilancia 3140 ms en Chrome y 3299 ms en Edge al segundo reinicio. Tras persistir el próximo vencimiento se midieron 0 ms de variación en ambas alarmas, en ambos reinicios y navegadores. Se usó una URL de extensión explícita para el icono y se permitió el acceso local del navegador durante la simulación.

### Límites

La API del navegador permite comprobar qué avisos registra. Queda fuera de esta prueba su presentación visual o sonora por Windows, el paso real de 3 y 24 horas y una caída justo entre la emisión y la persistencia, que podría permitir una repetición. Las pausas HTTP viven en memoria por contexto y ruta. No se usaron cuentas reales. Los resultados históricos de 7.5 se conservan debajo.

## Cierre de 7.5

En Windows con Node 26 y Git en PATH ejecuta `node scripts/validar-navegadores.cjs` desde la raíz. Usa perfiles temporales aislados y el ZIP histórico local si existe. En 99f8829 se comprobaron Chrome y Edge 159, las cuatro migraciones (36 y 42 campos), los dos estados del enlace, su URL oficial, la apertura solicitada en pestaña nueva y la ausencia de POST y de permiso cookies. El clic se interceptó antes de navegar. La suite local pasó 144/144 tras adaptar los casos del flujo retirado.

El propietario comunicó resultados satisfactorios para reconocimiento de cuenta, sesión cerrada y persistencia de ajustes con importación y exportación. No se atribuyen a navegadores específicos. No se modificaron cuentas de Steam en estas pruebas de desarrollo.

La decisión final elimina el POST y el permiso cookies. Comprueba en una tarjeta individual que el enlace abre la ficha HTTPS de Steam en otra pestaña, sin enviar un cambio ni modificar el estado local. Para comprobar un cambio previo realizado en Steam, repite la búsqueda y contrasta el indicador de deseado. La prueba de hito-7.0 simula esa nueva lectura. Las pruebas de identidad sustituyen los casos del POST retirado por controles de lectura aislada, salida segura y ausencia de escrituras. La evidencia anterior sobre cookies y las propuestas de modificación directa de cuenta son históricas.

## Validación del 19 de diciembre de 2026

Se probó el código de 49e4426 con perfiles temporales en Windows. Las pruebas sin interfaz se ejecutaron por el protocolo de depuración de Chromium (CDP) mediante una tubería local. Los perfiles personales quedaron fuera de las pruebas. Se bloquearon las conexiones en los escenarios simulados. Las entradas de red por recursos bloqueados eran esperadas.

| Comprobación | Chrome 159.0.8154.59 | Edge 159.0.4402.55 |
|---|---|---|
| Carga y servicio de fondo | Extensions.loadUnpacked, servicio activo y alarmas wish y daily presentes | Carga de carpeta al arrancar y funciones del servicio disponibles |
| Interfaz y consola | Capturas de inicio y cesta a 1280 × 850 sin solapes apreciables. Sin excepciones de JavaScript observadas | Capturas a 1024, 1050 y 320 píxeles sin desbordamiento horizontal. Sin excepciones de JavaScript observadas |
| Dos pestañas | Claves ficticias sincronizadas y borradas, borrador preservado, dos votos y dos vigilados | Mismos resultados |
| Catálogo simulado | Afinidades 100, 80 y 80. Cesta de 11 + 8,90 € sin saldo | Afinidades 100, 70 y 70. Cesta de 11 + 9 €. Los seis objetivos respetaron los 20 € |
| Copias | Descarga JSON real sin campos de claves. Archivo inválido rechazado y máximo restaurado a 19,90 | Descarga JSON real sin campos de claves. Archivo inválido rechazado y máximo restaurado a 20 |
| Reinicio completo | Tras volver a cargar la carpeta por CDP con el mismo ID se conservaron el máximo, perfil, 50 por página, bienvenida, votos, vigilancia y claves vacías | Tras repetir el arranque con la carpeta de extensión se conservaron el máximo, perfil, 50 por página, cuadrícula, votos, vigilancia y claves vacías |
| Cookie ficticia y POST simulado | Cambio previo bloqueado, cambio transitorio durante el envío marcado incierto y reintento bloqueado | Mismos resultados |

El intento inicial en Chrome utilizaba una opción [retirada de Chrome oficial desde la versión 137](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY). La carga temporal por CDP resolvió el problema. No se demostró activación automática tras instalación manual. En ambos navegadores se pulsó Importar ajustes, se interceptó el selector con Page.fileChooserOpened y se entregaron archivos mediante DOM.setFileInputFiles. No se operó el diálogo nativo de Windows.

### Migraciones con reinicio

Se cargaron los archivos originales en una carpeta temporal por caso. Se escribieron datos sintéticos en chrome.storage.local del origen, se cerró el proceso y se instalaron los archivos de la candidata en esa misma ruta. Se reabrió el mismo perfil y se comparó el ID de extensión, el contenido de app.js, el almacenamiento completo, los campos visibles y la copia saneada. Los cuatro casos conservaron el ID dentro de su par y no hubo diferencias de almacenamiento.

| Origen | Chrome | Edge | Campos exportables sin claves |
|---|---|---|---|
| ZIP histórico 6.9 | 36/36 entradas idénticas | 36/36 entradas idénticas | 18 |
| v7.4-baseline | 42/42 entradas idénticas | 42/42 entradas idénticas | 22 |

La prueba incluyó importes, filtros, país, preferencias, avisos, vigilancia, ocultos, búsquedas, caché y marcadores ficticios de credenciales. Para 7.4 se incluyeron perfiles y votos. Las tres compilaciones declaran 6.9. Se distinguieron por los archivos de origen. Este ensayo comprueba la actualización de una carpeta descomprimida, sin una publicación en tienda.

### Steam anónimo en Edge

Se limitaron las solicitudes a GET sin cookies ni credenciales. La ruta de configuración de sesión respondió con una redirección que no se siguió. No se obtuvo identidad. La tienda devolvió biblioteca y deseados vacíos. Las búsquedas de España y EE. UU. devolvieron 25 filas utilizables cada una. En la última muestra el objetivo cantidad seleccionó seis por 19,89 EUR y tres por 14,92 USD. Son observaciones puntuales, sin garantía de vigencia ni de cobertura de todo el catálogo. También respondieron el diccionario de 429 etiquetas, el lote de tres juegos, una ficha rápida, el detalle de precio y la información del servidor.

### P0-01 y límite de la garantía

La [referencia pública de Valve](https://partner.steamgames.com/doc/webapi) no acredita una escritura de deseados condicionada al SteamID esperado para las rutas internas usadas. El cuerpo contiene appid y sessionid. El navegador adjunta [las credenciales de la solicitud](https://developer.mozilla.org/en-US/docs/Web/API/Request/credentials) y controla [la cabecera Cookie](https://developer.mozilla.org/en-US/docs/Glossary/Forbidden_request_header). No hay evidencia de que sessionid por sí solo identifique la cuenta ni de que el servidor rechace un cambio de titular en esa ventana.

| Alternativa | Ventaja | Límite |
|---|---|---|
| Verificar identidad y cookie antes y después, observar [cookies.onChanged](https://developer.chrome.com/docs/extensions/reference/api/cookies#event-onChanged) durante la operación | Se conserva el flujo actual y se detectan cambios transitorios notificados | Una notificación puede llegar tarde o cambiar la cuenta sin cambiar esa cookie. La comprobación y el envío no son atómicos |
| Abrir la ficha para que el usuario actúe en Steam | Evita que la extensión envíe el POST | Exige otro paso y cambiaría la función actual. Requiere decisión del propietario |
| Utilizar una API con cuenta vinculada por el servidor | Permitiría exigir correspondencia en el destino | No se encontró un contrato público aplicable. No se implementó |

Decisión del propietario al cerrar el hito: usar la ficha de Steam. Queda retirada la escritura directa.

## Evidencia inicial del 18 de diciembre, anterior a la estabilización

El 18 de diciembre de 2026 se ejecutó Edge 159.0.4402.55 sin interfaz, con un perfil temporal vacío, región inicial ES y sin sesión de Steam. Se cargó la extensión 6.9 desde la carpeta de desarrollo. Se abrieron dos pestañas, se introdujo una clave ficticia, se borró y se modificó el máximo en la segunda. Ambas y una tercera recién abierta mostraron 19,90 y la clave vacía. Se verificó el almacenamiento local. Un borrador sobrevivió al guardado de otro perfil. El manejador de importación rechazó un archivo ficticio con vigilancia inválida sin cambiar el importe. Un segundo archivo cambió el máximo a 12 y su clave se ignoró.

Chrome 159.0.8154.59 arrancó, pero el método automatizado no detectó el servicio de fondo de la extensión. Queda pendiente cargarla manualmente. Las comprobaciones anteriores no cubren el selector de archivos, la experiencia visual, un reinicio completo, los servicios externos ni las cuentas reales.

## Guía opcional de repetición manual

Los estados de esta tabla corresponden solo al recorrido manual. Para repetirlo en Chrome y Edge de escritorio usa perfiles de navegador desechables y datos ficticios. Guarda las copias fuera del repositorio. Registra fecha, versión del navegador, commit, región y resultado observado, sin identificadores, cookies ni claves.

No realices escrituras en Steam. Los casos de cambio de wishlist deben probarse con los dobles automatizados. Una prueba real de escritura requiere autorización independiente incluso con una cuenta de prueba.

### Casos de referencia

| Objetivo | Preparación | Pasos | Resultado esperado y señal de fallo | Chrome | Edge |
|---|---|---|---|---|---|
| Arranque | Perfil nuevo | Abre chrome://extensions o edge://extensions, activa modo desarrollador, carga la carpeta descomprimida, pulsa el icono y revisa Errores. | Se abre la página sin excepciones. Falla si queda en blanco o hay errores. | Pendiente | Pendiente |
| Conservar ajustes | Perfil de prueba con la referencia 7.4 en otra carpeta | Carga la referencia, guarda una búsqueda, configura 19,90 y exporta ajustes. Actualiza los archivos de esa misma instalación de prueba a la candidata, recarga la extensión y vuelve a abrirla. | Mismo ID de extensión, búsqueda e importe. Si cambia el ID, la prueba no es válida. Si faltan datos, falla. | Pendiente | Pendiente |
| Borrado de claves | Sin sesión, dos campos con marcadores ficticios, sin buscar | Abre una segunda pestaña mediante el icono. Borra ambos marcadores en la primera. Cambia el máximo a 20 en la segunda. Cierra ambas y vuelve a abrir. | Ambos campos vacíos y máximo 20. Si reaparece algún marcador, falla. | Pendiente | Pendiente |
| Preferencias concurrentes | Dos pestañas | Cambia el tamaño de página en una y el máximo en otra. Comprueba ambas, espera diez segundos y recarga. | Persisten ambos cambios. Oscilaciones o pérdidas indican fallo. | Pendiente | Pendiente |
| Vigilancia y votos | Dos pestañas con resultados de la misma región | Pulsa Vigilar en dos juegos distintos, uno por pestaña. Vota en juegos distintos. Reabre y repite la búsqueda. | Aparecen ambos vigilados una sola vez y se conservan ambos votos. Falla ante pérdidas o duplicados. | Pendiente | Pendiente |
| Exportación | Perfil desechable con marcadores ficticios y búsqueda guardada | Sin iniciar consultas con los marcadores, abre Avisos y copia de seguridad, pulsa Exportar ajustes e inspecciona el JSON localmente. | Incluye la búsqueda y excluye ambos marcadores. Cualquier credencial es fallo. | Pendiente | Pendiente |
| Recuperación | Copia válida anterior | Cambia el máximo, pulsa Importar ajustes, elige la copia y vuelve a abrir la extensión. | Se recuperan los campos de la copia sin reintroducir claves. Un campo perdido o clave restaurada es fallo. | Pendiente | Pendiente |
| Rechazo íntegro | Máximo 20 y región ES | Crea dos archivos locales, uno con solo una llave de apertura y otro con `{"cc":"US","wish":false}`. Importa cada uno por separado y recarga tras cada intento. | Mensaje de error sin contenido privado. Falla si cambia la región, el máximo o la vigilancia. | Pendiente | Pendiente |
| Sesión cerrada | Navegador sin sesión Steam | Abre la extensión sin credenciales, busca ofertas y revisa el aviso de cuenta. No pulses acciones de wishlist. | El estado no da por verificada una biblioteca ausente. Falla si presenta una identidad confirmada. | Pendiente | Pendiente |
| Presupuesto | País ES, sin marcadores | Busca con 20 €, abre el combinador y elige cantidad. Suma precios, compara saldo y cambia el límite a 15 €. | Sin duplicados ni exceso. Si no hay candidatos, repetir con datos disponibles. | Pendiente | Pendiente |

Para errores de cuota, fallos de lectura y cambios de sesión usa las pruebas simuladas. No llenes el almacenamiento de un perfil personal ni intentes provocar una escritura real. Para una migración desde la versión histórica 6.9 registra por separado el origen exacto y verifica que se mantenga el ID. Consulta también PRUEBAS.md.
