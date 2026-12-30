# Ofertas a tu gusto para Steam

Extensión gratuita en español para navegadores Chromium de escritorio que ayuda a responder: «Tengo 20 € y quiero jugar a algo nuevo. ¿Qué juegos de Steam me encajan hoy según mis gustos y mi presupuesto?».

Todo el procesamiento —afinidad, filtros, optimización y parecidos— ocurre en el navegador. No hay servidor propio, publicidad ni IA de pago.

## Qué incluye

- **Perfil de gustos local** a partir del historial, la actividad reciente, la wishlist y votos reversibles. Explica por qué encaja cada juego («Encaja por…», «Se parece a…») y permite varios perfiles editables.
- **Ofertas por país y moneda** con caché regional, precios verificados, descuentos y packs. Distingue precios gratuitos, desconocidos y datos parciales.
- **Calidad del precio y recomendación** combinando descuento, mínimo histórico opcional de IsThereAnyDeal y afinidad.
- **Filtros** por etiquetas incluidas/excluidas, texto, tipo estimado (Indie/AA/AAA), año, valoración, nota de prensa, cooperativo, mando, Steam Deck, idiomas, duración y más.
- **Presupuesto** con seis estrategias: afinidad, ahorro, cantidad, variedad, calidad y duración conocida; compara la combinación con la mejor opción individual.
- **Buscador de juegos parecidos**: escribe un juego de referencia y recomienda parecidos por etiquetas dentro del precio máximo por juego.
- **Juegos en común** entre bibliotecas familiares o SteamID64 indicados manualmente.
- **Vigilancia de precios** con notificaciones locales y aviso diario opcional; copias de seguridad exportables e importables.
- **Interfaz accesible**: navegación por teclado, regiones con nombre, foco visible, soporte para zoom y 320 px, movimiento reducido y sprites pixel-art originales.

## Instalación

Requisitos: Chrome, Edge u otro navegador Chromium de escritorio. La extensión no necesita compilación, pero sí conexión para consultar Steam, SteamSpy e IsThereAnyDeal.

### Desde el repositorio

```powershell
git clone https://github.com/aarhire/ofertas-a-tu-gusto-para-steam.git
```

Después:

1. Abre `chrome://extensions` o `edge://extensions`.
2. Activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y selecciona la carpeta que contiene `manifest.json`.
4. Pulsa el icono de la extensión y empieza por **Ofertas**.

### Paquete limpio

```powershell
node scripts/empaquetar.cjs
```

Genera `steam-ofertas-8.0.1.zip` solo con los archivos necesarios de la extensión, iconos, sprites, `LEEME.md` y `PRIVACIDAD.md`. El ZIP está ignorado por Git y no se sube al repositorio.

Para personalizar la experiencia, inicia sesión en Steam en el mismo navegador o configura opcionalmente SteamID64 y una API key. La wishlist se modifica siempre desde la ficha oficial de Steam; la extensión no escribe en tu cuenta.

## Privacidad

Los cálculos y ajustes se guardan en `chrome.storage.local`. La extensión solo consulta Steam, SteamSpy, IsThereAnyDeal y el CDN de imágenes de Steam cuando usas sus funciones; las lecturas públicas se hacen sin cookies. Las claves API opcionales se guardan localmente sin cifrado adicional.

- Política de privacidad y permisos: [PRIVACIDAD.md](PRIVACIDAD.md)
- Ficha de tienda y declaración de datos: [DISTRIBUCION.md](DISTRIBUCION.md)
- Responsable y contacto: Adrián Arhire · adrianarhire03@gmail.com

Las copias de ajustes pueden contener identificadores personales, aunque excluyen las claves API. Trátalas como privadas.

Este proyecto no está afiliado, patrocinado ni respaldado por Valve Corporation. Steam y sus marcas pertenecen a Valve Corporation.

## Desarrollo y pruebas

Con Node.js 26 (PowerShell desde la raíz):

```powershell
node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs
Get-ChildItem -File -Filter *.js | ForEach-Object {
  node --check $_.FullName
  if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
node scripts/medir-rendimiento.cjs
node scripts/empaquetar.cjs
node scripts/validar-navegadores.cjs
node scripts/validar-navegadores.cjs --paquete
```

El proyecto tiene actualmente **251 pruebas** locales con datos ficticios y validaciones en Chrome y Edge para instalación, migraciones, avisos, precios públicos y paquete limpio.

## Arquitectura

| Archivo | Responsabilidad |
|---|---|
| `manifest.json` | Manifest V3, versión, permisos, dominios, iconos y servicio de fondo. |
| `app.html` | Interfaz y estilos; carga los scripts clásicos. |
| `app.js` | Coordinación de búsqueda, estado, caché, cuenta, filtros, presupuesto y parecidos. |
| `gustos.js` | Motor de afinidad, aprendizaje por etiquetas, votos y similitud. |
| `ofertas.js` | Precios, monedas, descuentos, mínimos y recomendación. |
| `red.js` | Transporte de Steam con timeouts, reintentos limitados y confirmación de precios. |
| `filtros.js` | Normalización y cruce de características y bibliotecas. |
| `optimizador.js` | Selección por presupuesto y mejor opción individual. |
| `background.js` | Alarmas, notificaciones, vigilancia y aviso diario. |
| `sprites/` | Sprites SVG originales del cargador. |
| `tests/` | Pruebas de lógica, integración y regresiones con datos ficticios. |

## Estado y documentación

Versión actual del manifiesto: **8.0.1**. Incluye la corrección para detectar la sesión de Steam cuando la tienda no entrega `webapi_token`: usa `userdata` y el SteamID de la página de cuenta para excluir juegos poseídos y leer la wishlist; para horas e historial completo se mantiene la API key opcional. El paquete limpio está validado en Chrome y Edge.

- [LEEME.md](LEEME.md) — guía de uso en español.
- [CHANGELOG.md](CHANGELOG.md) — cambios por hito.
- [ROADMAP.md](ROADMAP.md) — estado y próximos pasos.
- [PRUEBAS.md](PRUEBAS.md) — lista de pruebas manuales.
- [PRUEBAS_MANUALES.md](PRUEBAS_MANUALES.md) — evidencia, alcance y límites de la validación.
