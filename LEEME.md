# Ofertas a tu gusto para Steam

## Precios, avisos y presupuesto

Escribe un precio positivo con hasta dos decimales antes de vigilar o importar deseados. Si dejas el campo vacío o escribes letras, se avisa del error. Si editas un objetivo y el importe es inválido, se conserva el anterior. Se avisa al alcanzar el objetivo o bajar de él. Si el precio vuelve a superarlo, se reactiva el aviso para la siguiente bajada hasta el límite.

El aviso diario utiliza el país y el máximo de la última búsqueda de ofertas. Repite la búsqueda después de cambiar de país. Si ves «Búsqueda incompleta», algunas páginas o precios quedaron sin verificar. Puedes consultar los datos confirmados y repetir la búsqueda más tarde.

El panel **Combinar ofertas con mi presupuesto** compara la combinación con la mejor opción individual en los seis criterios. Con **Duración** indica cuántos juegos filtrados tienen duración conocida; los packs muestran cuántos juegos se analizan (hasta 5). Las etiquetas seleccionadas o excluidas se consultan aunque el lote inicial no las incluyera, y las bibliotecas familiares vacías o inaccesibles se señalan como comparación parcial.

## Seguridad y ajustes

- Si tu SteamID configurado difiere de la sesión, la extensión omite los datos de tienda de la otra cuenta. Si cambias de cuenta, vacía el identificador anterior y la clave manual para usar la detección automática. Vuelve a buscar.
- Para cambiar tu wishlist, abre la ficha oficial desde la tarjeta y comprueba la cuenta allí. Repite la búsqueda después de modificar la lista.
- Los ajustes se sincronizan entre pestañas. Algunos cambios esperan al final de la búsqueda. Si hay un conflicto de perfiles, copia tu borrador antes de recargar. Los votos y la vigilancia locales siguen compartidos en el perfil del navegador.
- Si falla un guardado, comprueba el espacio disponible, reintenta y vuelve a abrir la extensión para confirmar los cambios. Revisa importes, porcentajes y años si no puedes exportar. Las copias antiguas pueden contener credenciales que se ignoran al importar. Los nombres y demás textos libres se conservan.

Extensión de navegador que ordena las ofertas de Steam según lo que más juegas, hasta el precio máximo que tú indiques. Es una versión de pruebas: algunas funciones usan direcciones internas de Steam que no son oficiales y pueden fallar o cambiar sin aviso.

## Funciones principales
- Usa **Más como este** o **Menos como este** para ajustar la afinidad. Repite el voto para quitarlo o pulsa **Restablecer valoraciones** para retirar todos los votos locales. Se conservan la biblioteca, la wishlist, la vigilancia y los filtros.
- En **Resultados**, abre **Combinar ofertas con mi presupuesto** para elegir qué quieres maximizar.

### Filtros y cooperación

Abre **Idiomas, cooperación y características** en **Buscar ofertas** o pulsa **Ajustar características** en los resultados. Los cambios se aplican de inmediato a todas las páginas de ofertas, búsquedas por nombre y juegos en común. También afectan a **Copiar lista**, la comparación de mínimos y el cálculo de presupuesto. El aviso diario mantiene sus propios criterios.

- Puedes elegir textos o subtítulos y voces por separado. Por ejemplo, selecciona **Español de España** para los textos e **Inglés** para las voces. El español de Latinoamérica figura por separado.
- Los filtros de cooperativo local, cooperativo en línea y multijugador son independientes. Si eliges los dos primeros, el juego debe admitir ambos. La etiqueta genérica de multijugador por sí sola no acredita cooperativo.
- Para mando puedes pedir compatibilidad o exigir compatibilidad total. En Steam Deck, **Jugable o verificado** incluye ambos niveles. Linux se comprueba por separado.
- **Reseñas mínimas** exige una cantidad de reseñas. El porcentaje de usuarios satisfechos sigue en **Filtros de precio, valoración y año**. También puedes filtrar por acceso anticipado, compras internas y DRM de terceros.
- La duración usa minutos indicados para el juego. Las horas jugadas de la biblioteca se reservan para calcular gustos. **Fin de oferta** incluye solo plazos futuros dentro de la ventana elegida al filtrar. La ficha muestra la fecha en hora local. Comprueba en Steam que la oferta siga vigente antes de comprar.

Todos los criterios activos deben cumplirse. Al activar cualquiera de estos filtros se excluyen los packs. Abre **Características** en cada tarjeta para ver los datos disponibles. El guion indica un dato desconocido. Por defecto, si falta información necesaria se omite el juego. **Admitir datos desconocidos** permite incluirlo con el aviso **Coincidencia sin confirmar** en la tarjeta, el presupuesto y la copia. Una incompatibilidad conocida siempre lo descarta. La vista previa muestra solo coincidencias confirmadas.

Los datos proceden de las filas de búsqueda y de las consultas por lotes de Steam que también obtienen las etiquetas. Algunas etiquetas de la comunidad pueden aportar indicios de modo de juego, mando y acceso anticipado. La cobertura depende de la respuesta de Steam. En particular, pueden faltar duración, fin de oferta y declaraciones explícitas sobre DRM o compras internas. Elegir **No** requiere una indicación negativa expresa. La ausencia de un aviso de DRM no garantiza que el juego esté libre de DRM.

La extensión recuerda los filtros de características. **Guardar búsqueda actual** conserva también la opción de admitir datos desconocidos y el estado de **Incluir packs**. Las búsquedas anteriores abren los filtros nuevos sin restricciones y conservan la opción de packs vigente si no la guardaban. Al cancelar la carga se recuperan los filtros anteriores. La copia de ajustes incluye estas preferencias. **Quitar filtros de características** mantiene las etiquetas y demás criterios.

#### Encontrar juegos en común

1. En **Cuenta y biblioteca familiar**, introduce los SteamID64 que quieras comparar, separados por comas. Si lo dejas vacío y usas la sesión de Steam, se intentan identificar otros propietarios en las copias compartidas de la familia.
2. En **Juegos en común**, elige al menos otra biblioteca o todas las accesibles y pulsa **Ver juegos en común**. Se indica cuántas se pudieron comparar. Los perfiles privados o inaccesibles quedan fuera del cálculo, incluso al elegir todas. Se ignoran tu propio identificador y los repetidos.
3. Prueba **Cooperativo en línea** o **Cooperativo local**. La coincidencia se calcula por identificador de aplicación entre tu biblioteca propia y las demás. La biblioteca compartida por sí sola no prueba que haya varias licencias. La detección automática solo cubre las copias y propietarios que Steam identifica. El resultado no garantiza que se pueda jugar a la vez.

Esta vista incluye juegos aunque no estén de oferta. No calcula presupuestos ni reemplaza la última búsqueda de los avisos. Los conjuntos por propietario se comparan en memoria. Los identificadores que escribes en el campo familiar se siguen guardando localmente y pueden aparecer en la copia de ajustes.

**Pruebas locales.** Ejecuta `node --test --test-isolation=none tests/hito-7.4.test.cjs` desde la raíz con Node.js 26. Las respuestas de Steam y el navegador están simulados. Falta contrastar los campos disponibles, las bibliotecas y la interfaz con una sesión real en Chromium.

### Presupuesto en desarrollo para 7.3

Busca ofertas con un **Precio máximo** positivo de hasta dos decimales. Ese importe también es el límite para toda la combinación. Si lo bajas, el panel recalcula al escribir. Si superas el importe de la última búsqueda, vuelve a buscar para incluir las ofertas que faltan. Con 10,00 € de presupuesto, dos juegos de 4,99 € y 5,00 € suman 9,99 € y dejan 0,01 € de saldo.

| Criterio | Cómo se eligen los juegos |
|---|---|
| Afinidad contigo | Opción inicial. Suma las afinidades positivas, con nueve decimales de precisión antes de mostrarlas como puntos. |
| Ahorro en Steam | Suma las diferencias positivas entre el precio original observado en Steam y el actual, en la misma moneda. Si la caché antigua carece de precios tachados, prueba **Actualizar datos**. El porcentaje de descuento por sí solo no permite conocer el ahorro exacto. |
| Cantidad de juegos | Elige el mayor número de juegos que caben, incluso sin perfil, etiquetas o reseñas. |
| Variedad de etiquetas | Maximiza el número de primeras etiquetas distintas. Elige el juego más barato de cada grupo. Si la cobertura es parcial, cuenta la primera etiqueta disponible. |
| Calidad del precio | Suma los puntos de calidad de las tarjetas. Puede cambiar cuando llegan más mínimos históricos. Para comparar con el historial de todas las páginas, ordena los resultados por calidad con la clave opcional configurada. |
| Duración de los juegos | Suma los minutos explícitos de duración, si los hay. Las horas de tu biblioteca y de juegos parecidos se excluyen del cálculo. |

El panel usa todas las páginas filtradas de la última búsqueda de ofertas. Descarta packs, juegos ocultos, títulos ya detectados en bibliotecas, precios ausentes o sin coste y divisas incompatibles. Cada aplicación cuenta una sola vez. Si faltan datos para un criterio, se omite ese juego. En caso de empate se gasta menos. El total y el saldo se calculan en céntimos y abarcan toda la selección, aunque se muestre en páginas de 50 juegos.

El cálculo es local y admite hasta 20 000 filas. Cantidad y variedad ordenan por precio. Los demás criterios usan una tabla cuando el conjunto supera el presupuesto. Si hacen falta más de 1 000 000 de columnas o 25 000 000 de celdas, el panel pide reducir el presupuesto o aplicar más filtros.

Las pruebas locales del proyecto usan datos simulados y no se incluyen en el ZIP distribuido. Queda pendiente contrastar el precio tachado en Chromium y comprobar si alguna fila real aporta duración en minutos (`data-duration-minutes`). Sin ese dato, el panel indica que no hay juegos con duración conocida.

### Calidad de la oferta

En **Resultados** puedes ordenar por tres criterios. También se muestran en las tarjetas y al copiar la lista.

| Criterio | Qué mide | Si faltan datos |
|---|---|---|
| Afinidad | Cuánto encaja el juego contigo según tu perfil, votos y wishlist. Es el criterio del aviso diario y la opción inicial del presupuesto. | Se muestra un guion cuando no se puede calcular. |
| Calidad del precio | Media del descuento actual de Steam y la cercanía al mínimo histórico, con el mismo peso. | Con una sola señal se indica **solo descuento** o **solo mínimo**. Si falta el precio actual o se desconocen las dos señales, se muestra un guion. |
| Recomendación | Media de la afinidad y la calidad del precio que ves en pantalla, sobre 100. | Requiere las dos puntuaciones. Un cero conocido sí cuenta. |

La cercanía se calcula dividiendo el mínimo histórico entre el precio actual y multiplicando por 100. Igualar o mejorar el mínimo da 100 puntos de cercanía, también si el precio actual es cero. Las notas se redondean al entero más próximo. El filtro **Solo mínimos históricos** compara los importes en céntimos, así que una nota redondeada de 100 no basta para entrar. Los packs pueden tener calidad por descuento y quedan fuera del filtro.

Para consultar mínimos, introduce tu clave opcional de **IsThereAnyDeal** en **Cuenta y biblioteca familiar**. El precio actual y el descuento proceden de Steam. El mínimo corresponde a las tiendas que recoge IsThereAnyDeal para el país elegido y puede proceder de otra tienda. La tarjeta indica la diferencia respecto al precio de Steam y, cuando constan, la tienda, la fecha, el precio de lista y el descuento de aquel momento. Se descartan importes en otra moneda. Si Steam solo proporciona céntimos, se usa la moneda de la región solicitada. No se hace conversión de divisas.

Con clave se consultan los identificadores de los juegos con precio de la página visible. Al filtrar por mínimos u ordenar por calidad o recomendación se consultan todas las páginas que pasan los demás filtros, en lotes sucesivos de hasta 100 juegos. El indicador de cobertura avisa si faltan consultas. Si falla un lote, **Reintentar consulta de mínimos** conserva los ya completados. El historial solo se mantiene en memoria para esa búsqueda. Sin clave puedes seguir ordenando por calidad y recomendación cuando hay descuento, pero el filtro de mínimos queda sin coincidencias.

El filtro también se aplica al presupuesto y a **Copiar lista**. Se guarda con la búsqueda y se puede desmarcar o quitar con **Limpiar filtros de resultados** si la lista queda vacía. La búsqueda por nombre empieza con el filtro desmarcado.

Las pruebas locales del proyecto usan datos simulados y no se incluyen en el ZIP distribuido. Queda pendiente contrastar en Chromium los importes, la tienda y la cobertura con las respuestas reales de Steam e IsThereAnyDeal en distintos países.

### Interfaz

La barra de navegación lleva a las ofertas, la búsqueda por nombre, tus gustos, los resultados, la vigilancia y los avisos. Los datos de cuenta y familia están en **Cuenta y biblioteca familiar**. Los filtros de valoración, descuento y año se despliegan dentro de **Buscar ofertas**. El botón **Diagnóstico** está en **Avisos y copia de seguridad**.

En **Resultados** puedes elegir **Lista**, **Cuadrícula** o **Vista compacta**. La extensión recuerda la elección y respeta la vista compacta de instalaciones anteriores. En compacto se ocultan las imágenes, las etiquetas y las explicaciones largas. Se mantienen los botones de voto, vigilancia, wishlist y ocultación. Si una combinación de filtros deja la lista vacía, puedes quitar etiquetas una a una o pulsar **Limpiar filtros de resultados**. Ese botón también retira las exclusiones guardadas. Los juegos ocultos se restauran por separado.

**Resultados progresivos.** Durante la descarga aparecen hasta 20 tarjetas provisionales cuando los datos permiten comprobar los filtros. Los puntos suspensivos indican una afinidad pendiente. Las puntuaciones y el orden pueden cambiar. Al terminar se habilitan las acciones, la paginación y el cálculo de presupuesto. Pulsa **Cancelar** o **Esc** durante una búsqueda de ofertas o por nombre para detener las consultas y volver a los resultados anteriores. La búsqueda cancelada no sustituye el informe, el perfil del aviso diario ni la caché de ofertas anterior. Los campos que escribes se siguen guardando automáticamente. Al empezar el guardado final se desactiva la cancelación.

**Teclado.** Con Tab puedes usar **Saltar a resultados** al principio de la página. Intro inicia la búsqueda desde el precio máximo o el nombre del juego. En los campos de etiquetas, usa las flechas arriba y abajo para recorrer sugerencias, Intro para elegir y Esc para cerrar la lista. Usa las flechas para alternar las vistas. Al cambiar de página, el foco pasa a los resultados. El editor de gustos incluye un enlace para saltar directamente al botón de guardar.

### Perfiles de gustos

En **Mis gustos** se resumen los juegos de cada muestra, los votos y las etiquetas principales. Abre **Analizar y editar mi perfil** para ver el origen de cada etiqueta y su peso relativo. La etiqueta de mayor peso del perfil guardado marca el 100 %. Una etiqueta sin peso activo aparece con un guion.

1. Elige un perfil o pulsa **Nuevo perfil** y escribe un nombre único. Cada perfil nuevo empieza con los pesos 55, 30 y 15 de la tabla inferior.
2. Ajusta cada fuente entre 0 y 100. Son pesos relativos y pueden sumar cualquier cantidad. Cero desactiva la aportación de esa fuente. Para cada etiqueta puedes elegir **Normal**, **Doble**, **Mitad** o **Ignorar**.
3. Pulsa **Guardar perfil** para activarlo y recalcular la lista con los datos disponibles. **Restablecer pesos** prepara los valores iniciales y requiere guardar. **Descartar cambios** recupera los ajustes del perfil activo.

Los perfiles son formas de ponderar la misma biblioteca. Comparten los votos, la vigilancia y la bonificación directa por estar en la wishlist. Ignorar una etiqueta afecta al peso aprendido. Para excluir juegos usa el filtro de resultados. Si faltan etiquetas, vuelve a buscar con el perfil activo para actualizar los cruces disponibles.

El aviso diario se recalcula al guardar o seleccionar un perfil si esta pestaña conserva la última búsqueda de ofertas. En otro caso, vuelve a buscar ofertas para actualizarlo. La copia de ajustes incluye la vista, los nombres de perfiles, los pesos y las etiquetas ajustadas manualmente. El historial calculado y las claves quedan fuera de la copia.

Las pruebas locales de interfaz simulan el navegador y las respuestas externas; no forman parte del ZIP distribuido. Sigue pendiente comprobar en Chromium el diseño a 320 píxeles y con zoom al 200 %, el recorrido completo por teclado y lector de pantalla, y la cancelación durante una descarga real.

### Cómo se calcula la afinidad

**Encaja por** muestra hasta tres etiquetas y su procedencia. Una misma etiqueta puede aparecer en varias fuentes. Estos son los pesos iniciales del hito 7.0.

| Fuente | Peso relativo | Juegos considerados |
|---|---:|---|
| Historial | 55 | Hasta 25 con más de una hora, ordenados por tiempo total. |
| Últimas dos semanas | 30 | Hasta 10 por minutos recientes, aunque no lleguen a una hora. Si faltan esos minutos, se usa la fecha de la última partida dentro de los 14 días y se da el mismo peso a cada juego reciente. |
| Wishlist de Steam | 15 | Los primeros 12 deseados distintos de la sesión con las etiquetas disponibles. La lista local de vigilancia es independiente. |

El tiempo cuenta de forma logarítmica y cada fuente se normaliza por separado. Solo intervienen las fuentes disponibles. Las etiquetas generales como **Indie**, **Action** o **Singleplayer** conservan el 35 % del peso que tendría una etiqueta específica en la misma posición. La afinidad suma las coincidencias, toma como referencia las ocho etiquetas de mayor peso y aplica un ajuste de hasta el 15 % si hay reseñas de usuarios. Los packs promedian los juegos con datos entre los cinco primeros.

Un juego de tu wishlist suma hasta 10 puntos, incluso fuera de la muestra de 12. Un voto directo ajusta hasta 18 puntos. Para los demás juegos, cada coincidencia entre las seis primeras etiquetas aporta o resta 3 puntos, hasta 12. Los votos opuestos se compensan. El resultado se limita al intervalo de 0 a 100. Las tarjetas muestran el ajuste efectivo.

**Si faltan datos**, un guion indica que no se pudo calcular la afinidad. Un 0 % puede significar que las etiquetas conocidas no coinciden. Si solo hay una señal de voto o de wishlist, se muestra la base neutral del 50 % y el ajuste. Un voto sobre un juego sin etiquetas solo afecta a ese juego. Sin afinidades disponibles, las ofertas se ordenan por descuento. Puedes cambiar el orden y seguir valorando. Si falta la sesión o la biblioteca es privada, pueden aparecer títulos que ya tienes.

**El aviso diario** usa el país, el precio máximo y el perfil de la última búsqueda de ofertas, además de tus votos actuales. Compara el porcentaje redondeado que ves en pantalla con el umbral. Omite juegos sin afinidad calculable, ocultos y poseídos conocidos. Si Steam devuelve etiquetas distintas o parciales, puede cambiar la puntuación. Repite la búsqueda para actualizar el historial y los cambios hechos directamente en Steam. Si el navegador rechaza la notificación, la extensión puede reintentarla.

La copia de ajustes incluye los votos locales y sus etiquetas. El perfil calculado y los identificadores de deseados usados por el aviso se quedan en el almacenamiento local. Para probar la personalización con respuestas simuladas, ejecuta `node --test --test-isolation=none tests/hito-7.0.test.cjs`. Se comprobaron precios públicos de Steam y avisos locales mediante las API de Chrome y Edge. Consulta PRUEBAS_MANUALES.md para conocer el alcance.

## Cambios de la versión 6.9
- La caché reutiliza búsquedas completas con un presupuesto igual o superior en el mismo país. Conserva hasta seis entradas y 4 MiB durante tres horas. Los juegos y los packs se guardan por separado. Si falta una página, la extensión vuelve a consultar esa categoría en la siguiente búsqueda.
- Cada juego vigilado conserva su país y moneda originales. Al actualizar, los avisos antiguos reciben el país seleccionado en ese momento. Revisa los límites si antes usabas varias monedas. Para cambiar el país de un aviso, quita el juego y añádelo de nuevo.
- Las subidas dentro del límite ya no disparan avisos. Si Steam devuelve otra moneda, el precio aparece como no disponible.
- Las copias nuevas excluyen las claves API. Al importar copias antiguas se ignoran ambas claves y se conservan las que ya estén en el navegador.

## Qué necesitas
- **Chrome, Edge, Brave u Opera** (cualquier navegador basado en Chromium). En Firefox no funciona.
- Para detectar la biblioteca y la wishlist automáticamente, inicia sesión en Steam en el mismo navegador. También puedes explorar ofertas públicas y usar votos locales sin sesión.

## Instalación (una sola vez)
1. **Descomprime** el zip en una carpeta que no vayas a borrar ni mover (por ejemplo `Documentos/steam-ofertas`).
   Dentro deben verse directamente `manifest.json`, `app.html`, `app.js`… y no otra carpeta intermedia.
2. En el navegador escribe en la barra de direcciones `chrome://extensions` (en Edge: `edge://extensions`).
3. Activa **Modo de desarrollador** (interruptor arriba a la derecha).
4. Pulsa **Cargar descomprimida** y elige esa carpeta.
5. Haz clic en el icono de la extensión (etiqueta verde con un %). Si no lo ves, pulsa el icono del puzzle y fija la extensión.

> Es normal que el navegador avise de «extensiones en modo desarrollador» cada vez que lo abras. No es un virus: es porque la extensión no viene de la tienda oficial.

## Primer uso
1. Lee la pantalla de bienvenida y pulsa **Empezar: buscar ofertas** (o **Entendido**). El foco pasa al precio máximo sin iniciar ninguna consulta.
2. Deja **SteamID64** y **API key** en blanco para usar tu sesión. Puedes dejar cerrado el panel de cuenta; también puedes buscar sin sesión.
3. Elige tu **país**, escribe un **precio máximo** y pulsa **Buscar ofertas** (también desde el estado vacío o con Intro en los filtros de precio y año).
4. La primera búsqueda tarda más. Después los datos se guardan 3 horas y repetir es casi instantáneo. El botón **Actualizar datos** fuerza una descarga nueva.

## Actualizar sin perder tus datos
Tus ajustes, lista de vigilancia y ocultos se guardan **ligados a la carpeta**. Por eso:
1. Descomprime el zip nuevo **encima de la misma carpeta**, aceptando sobrescribir.
2. En `chrome://extensions` pulsa el icono de **recargar** (flecha circular) de la extensión. **No la quites ni la cargues desde otra carpeta**: si lo haces, se borra todo lo guardado.
3. Comprueba el número de versión en la parte de abajo de la página.

Antes de una actualización grande puedes usar **Avisos y copia de seguridad → Exportar ajustes**.

## Qué hace
- Ordena ofertas por **afinidad** con tus etiquetas más jugadas, con explicación («Encaja por…», «Se parece a…»).
- Filtros: etiquetas (incluir y excluir), tipo (indie / AA / AAA, estimado), año, valoración de usuarios, nota de prensa, descuento mínimo, packs.
- **★ Vigilar**: te avisa con una notificación cuando un juego alcanza tu límite o baja de él.
- **♡ Gestionar wishlist en Steam** abre la ficha oficial en otra pestaña.
- **Juegos parecidos**: escribe un juego de referencia y busca parecidos por etiquetas dentro de tu país y precio máximo por juego, estén o no de oferta.
- **Aviso diario** de ofertas nuevas que encajen contigo, búsquedas guardadas, vista compacta y copia de seguridad de ajustes.

## Privacidad y límites
- Usa la sesión de Steam mediante un token temporal para leer tu biblioteca y tu wishlist. No necesita acceso directo a las cookies.
- Tus ajustes y, si la usas, tu API key se guardan en el almacenamiento local del navegador, **sin cifrar**.
- Los datos solo se envían a Steam, SteamSpy e IsThereAnyDeal. No hay ningún servidor propio.
- La copia de ajustes puede contener identificadores personales. Las copias anteriores a la 6.9 también pueden contener claves API. Guárdalas en privado. Si reinstalas, vuelve a introducir las claves que necesites.
- Consulta **PRIVACIDAD.md** en la carpeta de la extensión para ver los datos tratados, los permisos y los servicios externos.
- Si haces muchas consultas seguidas, Steam puede **limitar tu conexión un rato** (verás «Access Denied»). Espera unos minutos y no uses VPN.

## Problemas frecuentes
| Síntoma | Qué hacer |
|---|---|
| «No he podido detectar tu cuenta» | Inicia sesión en Steam en este navegador o rellena SteamID64 y API key. Después vuelve a buscar. |
| «No se pudo leer la biblioteca» | Comprueba tu sesión, los datos de acceso y la privacidad de «Detalles del juego». Puedes seguir explorando y valorando juegos. |
| «Steam ha rechazado una consulta» / Access Denied | Límite temporal de Steam. Espera unos minutos y vuelve a probar. |
| Las notificaciones no salen | Permite las notificaciones de tu navegador en los ajustes del sistema y desactiva «No molestar». |
| Se me han borrado los ajustes | Probablemente cargaste la extensión desde otra carpeta. Usa Importar ajustes con tu copia de seguridad. |
| Algo no funciona | Pulsa **Copiar informe** (abajo) y pégalo en un mensaje. No incluye tus claves. |
