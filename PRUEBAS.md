# Lista de pruebas para testers

## Revisión de 8.0.1

- [ ] Descomprime `steam-ofertas-8.0.1.zip` en una carpeta vacía y cárgala en Chrome y Edge: debe mostrar versión 8.0.1, sin errores en la consola, y conservar bienvenida, carga, búsqueda y parecidos.
- [ ] Con la sesión de Steam abierta en Chrome, sin API key ni SteamID64, una búsqueda debe detectar la cuenta mediante `userdata` y `/account/`; revisa que excluya poseídos, cargue la wishlist y avise de que las horas completas requieren API key.
- [ ] Actualiza desde una carpeta anterior descomprimiendo el ZIP nuevo encima y recargando la extensión: deben conservarse ajustes, búsquedas guardadas, ocultos, votos y vigilancia.
- [ ] Comprueba que el ZIP solo contiene los archivos de la extensión, iconos, sprites, `LEEME.md` y `PRIVACIDAD.md`; no debe incluir tests, scripts locales, `.private`, `.git` ni ZIP históricos.
- [ ] Lee `PRIVACIDAD.md` y confirma que los permisos (`storage`, `alarms`, `notifications` y los cuatro dominios) coinciden con lo explicado.
- [ ] Completa las pruebas manuales pendientes de 7.9 y 7.10: cuenta real, dos países/monedas, IsThereAnyDeal con clave, notificaciones, dos pestañas, 320 px, zoom al 200 %, lector de pantalla y parecidos con juegos conocidos.
- [ ] Revisa `DISTRIBUCION.md` y prepara capturas y responsable/contacto antes de publicar. Publicar requiere decisión expresa.
- [ ] En escritorio y móvil: la barra lateral/ cabecera marca la sección activa, la bienvenida cabe sin dominar la pantalla, los botones/inputs tienen foco visible y las tarjetas de resultados se leen con claridad a 320 px y zoom 200 %.

## Revisión de 7.10

- [ ] En **Juegos parecidos**, escribe *Disco Elysium* con un precio máximo razonable: aparecen ofertas parecidas, no el propio juego, ordenadas por parecido.
- [ ] Con *Dark Souls* como referencia se elige la entrega base/remasterizada (no una secuela) y, si están entre las ofertas del presupuesto, Dark Souls II/III y Elden Ring quedan por delante de Dragon's Dogma; con *Dark Souls 3* se elige esa secuela.
- [ ] Cada tarjeta explica «Parecido a …», el porcentaje y hasta cuatro etiquetas compartidas.
- [ ] El precio máximo limita cada juego individualmente; un juego que cuesta más que el máximo no aparece, aunque quepa en una combinación.
- [ ] Cambiar el precio máximo y pulsar **Actualizar datos** o Intro en el precio repite la búsqueda de parecidos con el nuevo límite.
- [ ] Los packs, juegos ocultos, poseídos y filtros básicos se respetan; sin sesión también funciona.
- [ ] Aparecen también juegos sin descuento bajo el precio máximo; con un presupuesto suficiente, *Dark Souls* incluye secuelas aunque no estén en oferta.
- [ ] Funciona con un juego de referencia que no esté en oferta y con nombres con edición o subtítulo.
- [ ] Si no hay parecidos suficientes o el juego no existe, el mensaje es claro y no se muestran resultados inventados.
- [ ] Al borrar o cambiar el juego de referencia, los parecidos anteriores desaparecen; al intentar otra búsqueda sin datos válidos tampoco quedan visibles.
- [ ] Tras intentar buscar parecidos con el campo vacío, una búsqueda posterior con un juego válido sí muestra resultados.
- [ ] Los filtros de descuento, nota o año de Ofertas no bloquean los parecidos; junto al campo se ve el estado o error correspondiente.
- [ ] Ordenar por **Parecido al juego** y cambiar de orden, incluso después de haber hecho antes una búsqueda normal; la copia de resultados incluye la línea de parecido.
- [ ] Intro inicia la búsqueda; el foco y los mensajes de error son correctos; cancelar recupera la búsqueda anterior.
- [ ] Prueba en dos países/monedas y con etiquetas de Steam distintas para comprobar que el parecido no mezcla regiones ni monedas.

## Revisión de 7.9

- [ ] Instalación limpia en Chrome y Edge: la extensión carga sin errores, la versión visible es 7.9 y la bienvenida funciona.
- [ ] Actualización desde 7.8, 7.4 o 6.9 conservando ajustes, ocultos, búsquedas, vigilancia y el mismo ID de extensión.
- [ ] Búsqueda real con sesión de Steam: cuenta, biblioteca, familia y deseados; prueba al menos dos países con monedas distintas (por ejemplo ES y US) y revisa precios, packs y caché en la segunda búsqueda.
- [ ] Sin sesión o con biblioteca privada: el mensaje es claro y no se presenta una identidad inventada.
- [ ] IsThereAnyDeal con clave: mínimo, tienda de origen, moneda y reintento de lotes fallidos; sin clave: se usa el descuento disponible.
- [ ] Vigilancia y aviso diario: notificación real, sin repeticiones indebidas, y alarma estable tras reiniciar el navegador.
- [ ] Dos pestañas: votos, vigilancia, perfiles y borradores no se pierden ni se pisan.
- [ ] Presupuesto con las seis estrategias, duración conocida y comparación con la mejor opción individual; sin duplicados ni superar el límite.
- [ ] 320 píxeles y zoom al 200 %: lista, cuadrícula, compacta, bienvenida, presupuesto, perfiles y vigilancia sin desbordamiento ni foco recortado.
- [ ] Lector de pantalla NVDA/JAWS/VoiceOver: regiones, progreso, resultado vacío, foco y cambios de estado.
- [ ] Exportar e importar ajustes; las claves no aparecen en el JSON exportado y los archivos inválidos no cambian los datos.

## Revisión de 7.8

- [ ] En una instalación sin datos, **Empezar: buscar ofertas** cierra la bienvenida, enfoca el precio máximo y no inicia consultas.
- [ ] Desde el estado vacío, **Buscar ofertas** inicia la búsqueda; Intro en los filtros de precio/valoración/año también, y no mientras se compone texto.
- [ ] Con teclado: recorre las regiones con nombres accesibles, abre el combobox de etiquetas, usa Inicio/Fin, elige una etiqueta y comprueba que la lista se cierra y el foco vuelve al control.
- [ ] Al cambiar el filtro de tipo o añadir una etiqueta, el foco no se pierde al terminar la consulta.
- [ ] Los paginadores no aparecen con una sola página y sí con varias.
- [ ] Excluir una etiqueta (también una que ya se hubiera cruzado con tu perfil) actualiza la lista al instante, sin recargar la página.
- [ ] Cambiar el tipo de juego (Indie/AA/AAA) se aplica al instante, permite volver a cambiarlo y no bloquea añadir/excluir etiquetas.
- [ ] Al iniciar varias búsquedas, aparece un personaje pixel-art original distinto sobre la barra, camina al avanzar el progreso y desaparece al terminar; con movimiento reducido no se muestra.
- [ ] A 320 píxeles y con zoom al 200 %, revisa lista, cuadrícula, compacta, presupuesto, perfiles, vigilancia y bienvenida sin desbordamiento horizontal ni foco recortado.
- [ ] Con lector de pantalla (NVDA/JAWS/VoiceOver), comprueba regiones, estados de progreso, resultado vacío, presupuesto y foco tras hidratar/vigilar/borrar.
- [ ] El informe copiado incluye una línea **Rendimiento:** con consultas de catálogo, aciertos de caché y lotes de etiquetas, sin claves ni SteamID64.
- [ ] Ejecuta `node scripts/medir-rendimiento.cjs` con Node 26 y anota los tiempos y la memoria final en tu equipo.

## Revisión de 7.7

- [ ] Añade o excluye una etiqueta que no esté entre las primeras 20 de un juego: la consulta debe completarse y el filtro debe aplicarse en todas las ofertas.
- [ ] Un pack con más de 5 juegos muestra «se analizan 5» y no recibe etiquetas de partes fuera de ese límite.
- [ ] Si una biblioteca familiar está vacía o un perfil falla, el mensaje lo distingue; la comparación indica que es parcial y no muestra SteamID64.
- [ ] Si la biblioteca familiar automática falla, no se anuncia como detectada.
- [ ] Con el objetivo **Duración**, el presupuesto indica «Duración conocida en X de N juegos filtrados» y no cuenta packs.
- [ ] El panel de presupuesto muestra «Mejor opción individual» y un veredicto frente a la combinación en los seis objetivos; al paginar no cambia el cálculo.
- [ ] El nombre de la opción individual se muestra escapado y el bloque nuevo no añade enlaces a aplicaciones ajenas.

## Revisión de 7.6

- [ ] En EE. UU. o México, con **Incluir packs** activado, una búsqueda no queda marcada como incompleta solo por un pack con símbolo `$`; los juegos con precio confirmado sí aprovechan la caché.
- [ ] Una fila gratuita real («Gratis»/«Free») se trata como precio 0 y no como dato desconocido ni como búsqueda incompleta.
- [ ] Una fila sin precio o con «—» no provoca el aviso de búsqueda incompleta; una fila con importe o moneda contradictorios sí lo muestra.
- [ ] Un descuento confirmado del 0 % no aparece como «-0%».
- [ ] Con el precio máximo vacío o inválido, el mensaje distingue al pulsar **Vigilar** de al pulsar **Importar mi wishlist de Steam**.
- [ ] Si la vigilancia no recibe respuesta del servicio, la lista no conserva precios anteriores como si siguieran vigentes.

## Regresión de la versión 6.9

Con Node.js 26, ejecuta `node --test --test-isolation=none tests/regresion.test.cjs` desde la carpeta del proyecto. Las pruebas usan datos simulados. Comprueba también estos casos en el navegador.

- [ ] Busca hasta 9,10 € y luego hasta 9,90 €. Compara los resultados con **Actualizar datos** a 9,90 €.
- [ ] Vigila un juego en España y cambia a Estados Unidos. Los resultados anteriores desaparecen y el aviso conserva ES y EUR al recargar.
- [ ] Exporta con claves de prueba. Verifica que el JSON excluye ambas claves. Al importar una copia antigua, las claves locales deben mantenerse.
- [ ] Importa un archivo con `{"wish":[{}]}`. Debe rechazarse y conservar los ajustes anteriores.

Marca cada punto como **OK**, **FALLA** o **N/A**, y anota lo que veas. Si algo falla, pulsa **Copiar informe** (abajo de la página) y pégalo junto a tus notas.

Datos a anotar al empezar: navegador y versión · sistema operativo · país elegido · si usas sesión automática o API key · versión de la extensión.

## 1. Instalación
- [ ] La extensión se carga sin errores en `chrome://extensions`.
- [ ] El icono aparece y al pulsarlo se abre la página.
- [ ] Sale la pantalla de bienvenida y **Entendido** la cierra. **Ver guía** (abajo) la vuelve a abrir.
- [ ] El número de versión sale abajo de la página.

## 2. Primera búsqueda (con la sesión de Steam iniciada, sin API key)
- [ ] Se detecta tu cuenta sola (el campo SteamID64 se rellena).
- [ ] La barra de progreso avanza sin quedarse parada mucho rato. Anota en qué porcentaje se atasca, si pasa.
- [ ] Al terminar sale la lista y el mensaje «Listo:». **Anota la línea «Tiempos:»**.
- [ ] El mensaje dice «Etiquetas completas de cada juego» (vía rápida). Si dice «Cruzadas N de tus etiquetas», anótalo.
- [ ] Los juegos que ya tienes no aparecen.
- [ ] Si tienes biblioteca familiar: sale «Biblioteca familiar detectada» y esos juegos no aparecen.
- [ ] Las imágenes cargan (anota cuántas fallan).
- [ ] No hay juegos repetidos.

## 3. Segunda búsqueda
- [ ] Cambiar el precio máximo y volver a buscar funciona sin recargar la página.
- [ ] La repetición con el mismo precio es mucho más rápida.
- [ ] **Actualizar datos** vuelve a descargar todo.

## 4. Resultados y filtros
- [ ] Orden por afinidad coherente con lo que juegas (¿te parecen razonables los primeros?).
- [ ] «Encaja por…» y «Se parece a…» tienen sentido.
- [ ] Filtros de usuarios %, año, descuento y nota de prensa.
- [ ] Incluir y excluir etiquetas: el desplegable muestra todas, con barra de scroll y flechas del teclado.
- [ ] Tipo de juego (Indie / AA / AAA): ¿las clasificaciones son razonables? Anota los fallos.
- [ ] Ordenar por precio, descuento, valoración, año.
- [ ] Por página (20/50/100), vista compacta y «Mis deseados primero».
- [ ] «No me interesa» oculta el juego y **Restaurar** lo devuelve.
- [ ] **Copiar lista** pega bien los resultados.
- [ ] Interruptor **Incluir packs**, y los packs muestran «Pack de N juegos».

## 5. Lupa
- [ ] Buscar un juego por nombre muestra resultados con su afinidad.
- [ ] Buscar una saga (por ejemplo «Resident Evil») muestra también packs.

## 6. Wishlist y vigilancia
- [ ] **Gestionar wishlist en Steam** abre la ficha oficial sin modificar los deseados.
- [ ] **En tu wishlist · Ver en Steam** conserva la identificación y remite a la ficha.
- [ ] **Importar mi wishlist de Steam** trae los juegos a la lista de vigilancia.
- [ ] **★ Vigilar** añade un juego; puedes cambiar su precio límite y quitarlo.
- [ ] Pon un límite muy alto en un juego y recarga: debe salir una **notificación** de oferta.

## 7. Avisos, búsquedas guardadas y ajustes
- [ ] **Probar aviso ahora** (en «Avisos y copia de seguridad») responde o envía una notificación.
- [ ] Guardar una búsqueda, cargarla desde el desplegable y borrarla.
- [ ] **Exportar ajustes** descarga un archivo. **Importar ajustes** lo recupera tras recargar.
- [ ] Cambiar de **país** cambia la moneda y los precios.
- [ ] Mínimo histórico (solo si tienes clave de IsThereAnyDeal): aparece «mínimo histórico».

## 8. Casos raros
- [ ] Sin sesión iniciada en Steam: el mensaje de error es claro.
- [ ] Con perfil privado: el mensaje es claro.
- [ ] Biblioteca con muy pocas horas jugadas: ¿salen resultados razonables?

## Al terminar
Pega aquí tus notas, el **informe** y capturas de lo que haya fallado.
