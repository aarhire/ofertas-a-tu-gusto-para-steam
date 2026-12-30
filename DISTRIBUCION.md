# Distribución · ficha de tienda preparada

Ficha de tienda para **Ofertas a tu gusto para Steam** (versión 8.0.1). No publicar ni enviar a revisión sin decisión expresa del propietario.

## Identidad

**Nombre:** Ofertas a tu gusto para Steam

**Categoría:** Compras / Juegos / Utilidades de navegador

**Responsable:** Adrián Arhire · adrianarhire03@gmail.com

**Independencia:** no afiliado, patrocinado ni respaldado por Valve Corporation. Steam y sus marcas pertenecen a Valve Corporation.

**Política de privacidad:** https://github.com/aarhire/ofertas-a-tu-gusto-para-steam/blob/main/PRIVACIDAD.md

> El repositorio es público y `PRIVACIDAD.md` está en `main`; esta es la URL que debe usarse en la ficha de Chrome Web Store y Edge Add-ons.

**Sitio web / soporte:** https://github.com/aarhire/ofertas-a-tu-gusto-para-steam

## Descripción

**Descripción corta (132 caracteres máximo):**  
Ordena las ofertas de Steam según tus gustos, tu presupuesto y los precios vigilados. Sin servidor propio.

**Descripción larga:**  
Ofertas a tu gusto para Steam ayuda a decidir qué comprar con un presupuesto limitado. Aprende de tu historial, actividad reciente, deseados y votos locales; cruza ofertas de Steam por país y moneda; explica la afinidad y la calidad del precio; y permite combinar juegos según afinidad, ahorro, cantidad, variedad, calidad o duración conocida.

Incluye búsqueda por nombre, buscador de juegos parecidos a una referencia, filtros avanzados, perfiles de gustos, vigilancia de precios, aviso diario opcional y copias de seguridad. Los cálculos se hacen en el navegador, sin servidores propios ni IA de pago.

**Privacidad:** la extensión guarda los ajustes y cachés en el navegador, no tiene servidor propio, no vende datos y solo consulta Steam, SteamSpy e IsThereAnyDeal cuando usas sus funciones. Política de privacidad: https://github.com/aarhire/ofertas-a-tu-gusto-para-steam/blob/main/PRIVACIDAD.md

## Permisos que se explican al usuario

| Permiso | Explicación para la ficha |
|---|---|
| `storage` | Guarda ajustes, perfiles, votos, vigilancia, búsquedas y cachés en el navegador. |
| `alarms` | Programa la vigilancia de precios cada tres horas y el aviso diario. |
| `notifications` | Muestra avisos locales de ofertas y precios vigilados. |
| `https://store.steampowered.com/*` | Consulta catálogo, ofertas, precios, etiquetas, sesión, biblioteca y deseados. |
| `https://api.steampowered.com/*` | Consulta la Web API de Steam para datos de biblioteca y deseados. |
| `https://steamspy.com/*` | Respaldo de etiquetas cuando Steam no las facilita. |
| `https://api.isthereanydeal.com/*` | Mínimos históricos opcionales si el usuario introduce una clave. |

No se solicita permiso de cookies ni acceso a pestañas. Algunas funciones de sesión usan la sesión de Steam abierta en el navegador para consultar cuenta, biblioteca y deseados, mientras que las lecturas públicas del catálogo se hacen sin cookies. La wishlist se gestiona abriendo la ficha oficial de Steam; la extensión no escribe en cuentas de Steam.

## Declaración de datos para la tienda (borrador)

- **Datos almacenados localmente:** ajustes, perfiles de gustos, votos, juegos ocultos, búsquedas guardadas, vigilancia, deseados importados, cachés temporales, último informe técnico y errores locales redactados.
- **Datos opcionales del usuario:** SteamID64, SteamID64 familiares y claves API de Steam o IsThereAnyDeal, guardados en el almacenamiento local sin cifrado adicional.
- **Datos enviados a terceros:** consultas a Steam Store/Web API, SteamSpy e IsThereAnyDeal según la función usada; imágenes desde el CDN de Steam. No se envían datos a servidores propios ni se venden datos.
- **Finalidad:** mostrar ofertas, precios, etiquetas, afinidad, presupuesto, vigilancia y avisos.
- **Conservación:** en el perfil del navegador hasta que el usuario borre los datos o desinstale la extensión.

## Capturas y materiales pendientes

- [ ] Captura de bienvenida y primera búsqueda.
- [ ] Captura de resultados con explicaciones de afinidad y cargador con personaje.
- [ ] Captura del panel de presupuesto y comparación con la mejor opción individual.
- [ ] Captura del buscador de juegos parecidos.
- [ ] Captura de Mis gustos y perfil editable.
- [ ] Captura de vigilancia/avisos o ajustes.
- [ ] Icono de tienda (128 × 128) y textos finales revisados en español.
- [ ] Revisión manual con cuenta real, lector de pantalla, zoom al 200 % y ventanas de 320 px.
- [ ] Decisión expresa de publicar y cuenta de desarrollador verificada.

## Checklist de envío

- [ ] Verificar que `PRIVACIDAD.md` es accesible públicamente en la URL elegida.
- [ ] Completar el formulario de privacidad de la tienda con la declaración de datos anterior.
- [ ] Justificar cada permiso con el texto de la tabla de permisos.
- [ ] Subir el ZIP limpio de la versión 8.0.1 y comprobar que la tienda muestra la versión y el nombre correctos.
- [ ] Publicar primero en modo privado/no listado y probar instalación y actualización.
- [ ] Revisar las capturas y textos antes de enviar a revisión.
- [ ] Decidir si se publica en Chrome Web Store, Edge Add-ons o ambos.

## Paquete

El paquete limpio se genera con `node scripts/empaquetar.cjs` y se valida con `node scripts/validar-navegadores.cjs --paquete`. El ZIP resultante está ignorado por Git y no debe subirse al repositorio.
