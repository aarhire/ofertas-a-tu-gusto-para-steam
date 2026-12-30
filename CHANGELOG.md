# Registro de cambios

Estos hitos internos describen el código disponible. No acreditan publicaciones en tiendas.

## 8.0.1 · Sesión de Steam sin token

- Corrección de cuenta. Cuando `pointssummary/ajaxgetasyncconfig` devuelve `data` vacío, la extensión usa `dynamicstore/userdata` y el SteamID64 de la página `/account/` para detectar la cuenta, excluir juegos poseídos y leer la wishlist sin API key.
- Importación de deseados. Usa la misma vía de sesión cuando no hay token ni API key, manteniendo las comprobaciones de cambio de cuenta.
- Límites claros. El modo sin token no lee horas ni historial completo; para eso se mantiene la API key opcional. Se usan la sesión de Steam y los permisos de host ya existentes; no se añaden permisos ni dominios.
- Pruebas. Nuevas regresiones para detección de sesión sin token e importación de wishlist; suite 253/253.

## 8.0 · Cierre y paquete limpio · Preparación técnica

- Versión 8.0. El manifiesto declara 8.0 y el pie de página lo refleja; no cambian permisos, dominios, iconos ni servicio de fondo.
- Paquete limpio. `scripts/empaquetar.cjs` genera `steam-ofertas-8.0.zip` con los archivos de la extensión, iconos, sprites, `LEEME.md` y `PRIVACIDAD.md`, sin tests, scripts locales, copias privadas ni ZIP históricos.
- Validación del paquete. `scripts/validar-navegadores.cjs --paquete` extrae el ZIP, comprueba la lista exacta de archivos y lo instala en Chrome y Edge comprobando versión 8.0, interfaz, sección de parecidos, 800/320 px, movimiento reducido y ausencia de excepciones.
- Privacidad y distribución. Nuevo `PRIVACIDAD.md` con responsable y contacto, aviso de independencia de Valve/Steam, uso de la sesión de Steam, datos tratados, permisos y límites; `DISTRIBUCION.md` recoge ficha de tienda, permisos, declaración de datos, capturas pendientes y decisión expresa de publicación.
- Interfaz. Rediseño visual sin cambiar flujos ni IDs: barra lateral fija en escritorio con marca pixel-art y navegación vertical, cabecera compacta en móvil con desplazamiento horizontal, bienvenida en tres pasos, esquinas rectas, marcadores pixel, cifras monoespaciadas, controles y tarjetas unificados, estados vacíos refinados y foco visible conservado.
- Suite local 251/251 y sintaxis limpia, incluida una prueba de lista blanca del paquete. Queda pendiente la validación manual con cuenta/servicios reales, lector de pantalla y zoom, y la decisión expresa de publicar.

## 7.10 · Juegos parecidos · Validado en rama

- Buscador de parecidos. Nueva sección **Juegos parecidos**: el usuario escribe un juego de referencia y se resuelve su ficha pública en Steam. Se recomiendan juegos sueltos buscando por las etiquetas principales del juego de referencia (hasta 3), dentro del país y precio máximo actuales, estén o no de oferta; el límite se aplica a cada juego, no al total.
- Explicación y reglas. `Gustos.similarity` pondera más las etiquetas específicas y las primeras de Steam que las genéricas, y devuelve las coincidencias principales. La referencia prefiere el juego base o remasterizado frente a una secuela cuando la consulta no indica número. Se excluyen el propio juego de referencia, packs, juegos ocultos y poseídos; los filtros de ofertas y de resultado no bloquean esta búsqueda y se reinician al iniciarla. Un estado visible junto al campo muestra errores, progreso y resultados; si falla, no se restaura la lista anterior; la tarjeta muestra «Parecido a …» y el porcentaje, y la lista se puede ordenar por parecido.
- Integración. Nuevo botón, campo y navegación accesible; Enter en el campo o en el precio y **Actualizar datos** repiten la búsqueda de parecidos con el presupuesto vigente; la opción de orden **Parecido al juego** queda siempre disponible y se selecciona automáticamente al buscar parecidos; al borrar o cambiar el juego de referencia se limpian los resultados de parecidos, que no quedan visibles al intentar otra búsqueda; la copia de resultados incluye el parecido y no se añaden permisos, dominios ni recursos externos. La búsqueda guarda la caché de ofertas y etiquetas sin alterar el contexto de avisos.
- El manifiesto declara 7.10; sin cambios en permisos, iconos ni servicio de fondo respecto a 7.9.

## 7.9 · Validación integral · En revisión

- Chrome y Edge. La validación automatizada comprueba instalación limpia, interfaz, versión visible 7.9, bienvenida, carga con personajes locales, ausencia de desbordamiento horizontal a 800 y 320 px, controles del filtro de tipo sin bloqueo, `prefers-reduced-motion` y ausencia de excepciones no capturadas en página y servicio de fondo en ambos navegadores.
- Migraciones y recursos. Las migraciones desde `v7.4-baseline` (42 campos) y `steam-ofertas-6.9.zip` (36 campos) conservan los datos; el paquete de validación incluye los SVG de `sprites/`.
- Avisos y precios. `--avisos` confirma avisos `alert` y `w42` sin repeticiones y alarmas estables tras dos reinicios en Chrome y Edge. `--precios` contrasta cinco regiones (ES/US/MX/BR/GB) con las fichas públicas en ambos navegadores.
- Rendimiento y regresiones. Suite local 238/238, sintaxis limpia y benchmark determinista sin cambios funcionales en los motores. Restan pruebas manuales con cuenta/servicios reales, lector de pantalla y zoom al 200 %.
- El manifiesto declara 7.9; sin cambios en permisos, dominios, iconos ni servicio de fondo respecto a 7.8.

## 7.8 · Primera búsqueda, accesibilidad y rendimiento · Validado en rama

- Primera búsqueda. Bienvenida con título, enlace a Steam y botón **Empezar: buscar ofertas** que enfoca el precio sin consultar la red. Estado vacío con **Buscar ofertas**, aviso accesible y Enter en los filtros de precio y año.
- Cargador con personajes. Cuatro sprites pixel-art originales en SVG local (`sprites/`) caminan sobre la barra de progreso; se elige uno al azar sin repetir el último y se oculta con `prefers-reduced-motion`. Sin recursos externos, permisos nuevos ni personajes de franquicias.
- Accesibilidad y teclado. Regiones con nombre, `aria-atomic` en estados visibles, etiquetas de editor de perfil, combobox con Home/End y cierre limpio, restauración de foco tras `ensureTag`, foco en el panel de características, paginadores ocultos cuando sobra una página y ajustes de padding/altura mínima/movimiento reducido.
- Exclusión inmediata. `ensureTag` vuelve a aplicar la membresía aunque la etiqueta ya estuviera en `queriedTags`, de modo que excluir una etiqueta cruzada en el perfil actualiza la lista sin recargar.
- Tipo de juego inmediato. El filtro Indie/AA/AAA usa las etiquetas ya conocidas y el precio de salida, sin lanzar búsquedas completas por Indie/AAA que dejaban los controles deshabilitados.
- Rendimiento. Contadores de peticiones de catálogo, aciertos de caché y lotes de etiquetas en `lastReport` y en el informe copiado; `cachedOffers` evita resolver la moneda por ítem. Nuevo `scripts/medir-rendimiento.cjs` con catálogo sintético determinista.
- Seguridad y claridad. Redacción de errores en vigilancia e importación, validación propia de `cc`, filtros del informe saneados, aviso de privacidad más completo y endurecimiento de `clean()`.
- El manifiesto declara 7.8; sin cambios en permisos ni dominios respecto a 7.7.

## 7.7 · Cobertura y comparación de presupuesto · Validado

- Etiquetas y packs. `ensureTag` consulta la membresía aunque el lote tenga etiquetas y las exclusiones se cruzan siempre. Los packs indican cuántas aplicaciones se analizan (5) y solo reciben etiquetas en las partes analizadas.
- Bibliotecas parciales. `familyOwned` distingue bibliotecas vacías de fallos; `familyShared` informa de un fallo sin anunciar detección; se cuentan aplicaciones compartidas únicas y la comparación avisa cuando falta alguna biblioteca.
- Duración. `Filtros.duration` comparte la validación entre interfaz y servicio; el presupuesto de duración indica cuántos juegos filtrados tienen dato conocido.
- Presupuesto. `mejorOpcionIndividual` aplica las mismas reglas que la combinación; el panel compara ambas alternativas con veredicto y saldo sin recalcular al paginar. El optimizador comparte la normalización entre ambos cálculos.
- El manifiesto declara 7.7; sin cambios en pesos, permisos ni dominios respecto a 7.6.

## 7.6 · Fiabilidad de precios y notificaciones · Validado

- P1-02 y P1-09. Verificación compartida de moneda, región e importe, confirmación de símbolos ambiguos, caché regional y exclusión de precios incompatibles del presupuesto.
- P1-03. Consultas públicas sin credenciales, tiempo máximo por intento, reintento limitado, pausas ante límites del servicio y mensajes de datos incompletos. Se conservan las categorías válidas.
- P1-04 y P1-06. Recuperación de alarmas y tareas interrumpidas, comprobación de ajustes antes del aviso, límites sin sustitución silenciosa y reintento tras errores de notificación.
- Revisión independiente de 7.6. Las lecturas públicas omiten cookies y solo la sesión las incluye; los precios gratuitos se distinguen de los desconocidos; los packs y los identificadores inválidos no bloquean la confirmación ni la caché; el descuento cero no se muestra como «-0%»; las marcas de comprobación se liberan al fallar; los avisos parciales se acumulan y las retiradas de vigilancia se persisten; la interfaz valida imágenes, identificadores y estados corruptos de vigilancia.
- La versión del manifiesto pasa de 6.9 a 7.6 con autorización del propietario; sin cambios en pesos, objetivos de optimización ni permisos respecto a v7.5.

## 7.5 · Seguridad e integridad

- Cierre. El propietario confirmó las tres pruebas manuales y eligió gestionar los deseados en la ficha oficial. Eliminados el POST directo, la observación de cookies y el permiso cookies. Se mantiene la lectura, incluida la actualización al repetir la búsqueda.

### Validación anterior a la retirada del POST

- P0-01. Separación de cuenta manual y sesión, lectura verificada de deseados y comprobación antes y después de escribir. Una sesión incierta bloquea la escritura. Un cambio durante el envío exige comprobar Steam.
- P1-01. Escrituras por campo, Web Locks para listas compartidas, sincronización entre pestañas y protección de borradores. La detección automática de cuenta deja de guardar el SteamID junto con todos los campos.
- P1-05. Errores de lectura y escritura visibles, confirmación tras el guardado, filtros y alertas validados. Copias saneadas mediante campos permitidos y restauración en una sola escritura. Se conservan formatos anteriores compatibles y se descartan campos de credenciales. Diagnósticos con ocultación adicional.
- Estabilización del 19 de diciembre de 2026. Se observa la cookie de sesión durante la operación, se impiden envíos simultáneos de la misma ficha en una pestaña y se exige éxito explícito. Ante incertidumbre se requiere una nueva búsqueda. Se comprobaron las cuatro migraciones desde 6.9 y 7.4 en Chrome y Edge.
- 144 pruebas locales superadas. Se mantienen los 109 casos anteriores, con dobles de identidad actualizados y más comprobaciones de privacidad. Se añaden 22 de identidad, 6 de sincronización, 6 de integridad y una serie matemática. Sin cambios de manifiesto, permisos o motores.

- Referencia de recuperación del hito anterior en `v7.4-baseline`. Se excluyen del repositorio copias privadas, automatizaciones locales y paquetes ZIP.
- Nueva serie matemática determinista de 500 catálogos de nueve juegos, con enumeración exhaustiva para seis objetivos. Sustituye la comprobación puntual de auditoría cuya semilla y programa originales no estaban disponibles. El optimizador se conserva.

## Antecedentes

| Hito | Evidencia funcional |
|---|---|
| 7.4 | Filtros de características, datos desconocidos y juegos en común. |
| 7.3 | Combinación de ofertas con seis estrategias, saldo y límites de cálculo. |
| 7.2 | Calidad del precio, históricos regionales y recomendación conjunta. |
| 7.1 | Vistas, perfiles, navegación con teclado, progreso y cancelación. |
| 7.0 | Afinidad explicable, actividad, deseados y votos reversibles. |
| 6.9 | Versión del manifiesto. Caché regional, importes decimales, avisos y copias sin claves de primer nivel. |
