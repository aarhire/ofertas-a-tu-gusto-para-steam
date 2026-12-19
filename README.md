# Ofertas a tu gusto para Steam

Extensión gratuita en español para Chromium de escritorio. Permite responder «Tengo 20 € y quiero jugar a algo nuevo. ¿Qué puedo comprar hoy según mis gustos?».

El motor local aprende de historial, actividad reciente, deseados y votos. Las tarjetas distinguen afinidad, calidad del precio y recomendación. Puedes filtrar, guardar búsquedas, comparar bibliotecas, vigilar objetivos de precio y combinar juegos por afinidad, ahorro, cantidad, variedad, calidad o duración conocida.

## Instalación para desarrollo

1. Usa la carpeta del código actual. El ZIP de 6.9 es anterior a los motores actuales.
2. En Chrome abre `chrome://extensions` o en Edge `edge://extensions`. Activa el modo de desarrollador y pulsa **Cargar descomprimida**.
3. Selecciona la raíz que contiene manifest.json. Pulsa el icono de la extensión.
4. Elige país e introduce 20 como precio máximo. Pulsa **Buscar ofertas** y abre **Combinar ofertas con mi presupuesto**. El límite se aplica a la suma de la cesta.
5. Para personalizar, inicia sesión en Steam. Consulta [LEEME.md](LEEME.md) para alternativas de cuenta y filtros. Las acciones de wishlist pueden modificar Steam.

No requiere compilación. Se necesita conexión para consultar datos externos. Node.js 26 permite ejecutar las pruebas locales desde PowerShell.

```powershell
node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs
```

## Estructura y estado

app.html y app.js coordinan la interfaz y las peticiones. gustos.js, ofertas.js, filtros.js y optimizador.js contienen los motores. background.js comprueba vigilancia y avisos. tests/ reúne pruebas de lógica e integraciones simuladas.

El manifiesto declara 6.9. La candidata 7.5 pasó 144 pruebas locales, incluidas las 109 originales. Chrome y Edge conservaron los datos sintéticos al actualizar desde 6.9 y 7.4. Las consultas reales a Steam fueron anónimas y de solo lectura. Quedan pendientes las cuentas autenticadas y la aprobación. Consulta [cambios](CHANGELOG.md), [hoja de ruta](ROADMAP.md) y [pruebas y límites de la validación](PRUEBAS_MANUALES.md).

Si Steam cambia de cuenta, revisa el SteamID configurado y repite la búsqueda. Si la sesión cambia durante un envío, comprueba los deseados en Steam antes de reintentar. No introduzcas secretos en nombres de perfiles o búsquedas. Las copias conservan esos textos.

Las rutas y el HTML de Steam pueden cambiar. Las bibliotecas privadas y los datos incompletos limitan las recomendaciones. No se convierten divisas. La afinidad es una puntuación heurística. Los mínimos de IsThereAnyDeal pueden incluir otras tiendas. Las alarmas dependen del navegador.

## Privacidad

Los cálculos se realizan localmente, sin servidor propio ni IA de pago. La extensión consulta Steam, SteamSpy e IsThereAnyDeal según la función. Las claves opcionales se guardan localmente sin cifrado adicional. Trata las copias como privadas porque pueden contener identificadores, gustos y listas. No compartas copias antiguas ni informes sin revisarlos.
