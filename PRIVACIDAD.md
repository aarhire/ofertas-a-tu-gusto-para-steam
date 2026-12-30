# Privacidad y permisos · Ofertas a tu gusto para Steam

Política de privacidad y explicación de permisos para la versión 8.0.1.

**Responsable:** Adrián Arhire · Contacto: adrianarhire03@gmail.com

**Independencia:** este proyecto no está afiliado, patrocinado ni respaldado por Valve Corporation. Steam y sus marcas pertenecen a Valve Corporation.

## Resumen

**Ofertas a tu gusto para Steam** es una extensión local para navegadores Chromium. No tiene servidor propio, no usa inteligencia artificial de pago, no muestra publicidad y no vende datos. Los cálculos de afinidad, filtros, optimización y parecidos se ejecutan en tu navegador.

La extensión consulta únicamente estos servicios externos cuando usas sus funciones:

- **Steam Store y Web API** (`store.steampowered.com`, `api.steampowered.com`): catálogo, ofertas, precios, etiquetas, sesión, biblioteca y deseados.
- **CDN de imágenes de Steam** (`cdn.cloudflare.steamstatic.com`, `shared.cloudflare.steamstatic.com`): portadas y miniaturas de juegos.
- **SteamSpy** (`steamspy.com`): respaldo de etiquetas cuando Steam no las facilita.
- **IsThereAnyDeal** (`api.isthereanydeal.com`): mínimos históricos opcionales si introduces una clave.

También puedes abrir enlaces externos de Steam, de la página de API key o de steamid.io desde la interfaz; solo se contacta con ellos si decides abrirlos. Las consultas públicas del catálogo se hacen sin cookies. Solo las funciones de sesión de Steam usan la sesión abierta en el navegador.

## Datos que guarda en tu navegador

La extensión guarda en `chrome.storage.local`, sin cifrado adicional:

- Ajustes: país, moneda, precio máximo, filtros, vista, perfiles de gustos y sus pesos.
- Preferencias locales: votos, juegos ocultos, búsquedas guardadas, vigilancia y deseados importados.
- Cachés temporales de ofertas, etiquetas, metadatos e identificadores de etiquetas consultados.
- Derivaciones del perfil de gustos (`profP`, `profDenom`, `profWish`), la lista de AppID de tu biblioteca usada para excluir juegos poseídos (`ownedArr`), el último informe técnico (`lastReport`) y hasta 30 errores locales redactados (`errlog`).
- De forma opcional, los campos que escribas de SteamID64, SteamID64 familiares y claves de API de Steam o IsThereAnyDeal.

Estos datos no se envían a servidores propios. Puedes borrarlos desinstalando la extensión o borrando los datos de la extensión desde el navegador. No hay un botón de borrado completo dentro de la extensión; los botones de restablecer pesos y valoraciones solo restablecen esas partes. Desinstalar la extensión elimina también los ajustes guardados salvo que hayas exportado una copia.

## Exportación e importación

La copia de ajustes excluye las claves API, pero puede contener identificadores personales, votos, etiquetas, perfiles, juegos vigilados, ocultos y búsquedas guardadas. Trata el archivo exportado como privado y no lo publiques sin revisarlo. Las copias antiguas anteriores a la versión 6.9 pueden incluir claves API.

## Permisos

| Permiso | Para qué se usa |
|---|---|
| `storage` | Guardar ajustes, perfiles, votos, vigilancia, ocultos, búsquedas y cachés locales. |
| `alarms` | Programar la vigilancia de precios cada tres horas y el aviso diario opcional. |
| `notifications` | Mostrar avisos locales de ofertas y precios vigilados. |
| `host_permissions` de Steam Store, Steam API, SteamSpy e IsThereAnyDeal | Consultar los datos públicos o de tu sesión necesarios para las funciones descritas. |

No se solicita el permiso `cookies`. Algunas funciones de sesión (cuenta, biblioteca y deseados) usan la sesión de Steam abierta en el navegador para consultar esos datos; las lecturas públicas del catálogo se hacen sin cookies. La extensión no modifica la wishlist ni realiza otras escrituras en tu cuenta: las modificaciones se hacen en la ficha oficial de Steam.

## Conservación y control

- Los datos locales permanecen en tu perfil del navegador hasta que los borres o desinstales la extensión.
- Las cachés tienen caducidad y se reemplazan al repetir búsquedas.
- No hay cuentas propias, servidores de sincronización ni venta de datos.
- Para ejercer tus derechos o hacer consultas de privacidad, escribe a adrianarhire03@gmail.com.
