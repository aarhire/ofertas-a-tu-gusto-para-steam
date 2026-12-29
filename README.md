# Ofertas a tu gusto para Steam

Extensión gratuita en español para Chromium de escritorio. Permite responder «Tengo 20 € y quiero jugar a algo nuevo. ¿Qué puedo comprar hoy según mis gustos?».

El motor local aprende de historial, actividad reciente, deseados y votos. Las tarjetas distinguen afinidad, calidad del precio y recomendación. Puedes filtrar, guardar búsquedas, comparar bibliotecas, vigilar objetivos de precio y combinar juegos por afinidad, ahorro, cantidad, variedad, calidad o duración conocida.

## Precios y avisos en el hito interno 7.6

El catálogo público se consulta sin credenciales. Si Steam solo muestra «$», la extensión contrasta cada aplicación con su ficha de precios. Un importe sin confirmar queda fuera del presupuesto y los avisos. Los packs sin divisa acreditada también quedan fuera. No se convierte dinero entre países.

Elige el país y escribe un máximo positivo con uno o dos decimales como máximo, por ejemplo 19,90. Al vigilar, ese importe se convierte en tu límite. Si una consulta queda incompleta, revisa el aviso antes de tomar una decisión. Cambiar de país requiere buscar de nuevo. Los juegos vigilados conservan su región.

## Instalación para desarrollo

1. Usa la carpeta del código actual. El ZIP de 6.9 es anterior a los motores actuales.
2. En Chrome abre `chrome://extensions` o en Edge `edge://extensions`. Activa el modo de desarrollador y pulsa **Cargar descomprimida**.
3. Selecciona la raíz que contiene manifest.json. Pulsa el icono de la extensión.
4. Elige país e introduce 20 como precio máximo. Pulsa **Buscar ofertas** y abre **Combinar ofertas con mi presupuesto**. El límite se aplica a la suma de la cesta.
5. Para personalizar, inicia sesión en Steam. Consulta [LEEME.md](LEEME.md) para alternativas de cuenta y filtros. La wishlist se gestiona en la ficha oficial de Steam. Repite la búsqueda para actualizar los deseados.

No requiere compilación. Se necesita conexión para consultar datos externos. Node.js 26 permite ejecutar las pruebas locales desde PowerShell.

```powershell
node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs
node scripts/medir-rendimiento.cjs
node scripts/empaquetar.cjs
```

## Estructura y estado

app.html y app.js coordinan la interfaz. red.js comparte el transporte del catálogo y la confirmación de precios con background.js, que comprueba vigilancia y avisos. gustos.js, ofertas.js, filtros.js y optimizador.js contienen los motores. tests/ reúne pruebas de lógica e integraciones simuladas.

El manifiesto declara 8.0. El hito 8.0 prepara el cierre: paquete limpio `steam-ofertas-8.0.zip` mediante `node scripts/empaquetar.cjs`, validación del ZIP con `node scripts/validar-navegadores.cjs --paquete`, y documentación de privacidad y permisos en [PRIVACIDAD.md](PRIVACIDAD.md) y [DISTRIBUCION.md](DISTRIBUCION.md). Publicar requiere una decisión expresa. El hito 7.10 añade el buscador **Juegos parecidos**: escribes un juego de referencia y recomienda juegos por etiquetas de Steam dentro del país y precio máximo actuales, estén o no de oferta, aplicando el límite a cada juego y explicando las coincidencias. El hito 7.9 consolida la validación integral en Chrome y Edge: instalación limpia, migraciones, avisos y precios públicos en cinco regiones, además de comprobar la interfaz y el movimiento reducido. Las pruebas reales con cuenta y servicios autorizados, lector de pantalla y ventanas estrechas siguen requiriendo revisión manual. El hito 7.8 facilita la primera búsqueda, mejora la accesibilidad y el teclado y añade métricas de peticiones, caché y lotes en el informe. El hito 7.7 añade cobertura de etiquetas y packs, avisos de bibliotecas parciales y comparación con la mejor opción individual. Para medir tiempos y memoria locales con un catálogo sintético ejecuta `node scripts/medir-rendimiento.cjs`. Las migraciones desde 6.9 y 7.4 conservaron los datos de prueba. Consulta [cambios](CHANGELOG.md), [hoja de ruta](ROADMAP.md) y [pruebas y límites de la validación](PRUEBAS_MANUALES.md).

Si Steam cambia de cuenta, revisa el SteamID configurado y repite la búsqueda. No introduzcas secretos en nombres de perfiles o búsquedas. Las copias conservan esos textos.

Las rutas y el HTML de Steam pueden cambiar. Las bibliotecas privadas y los datos incompletos limitan las recomendaciones. No se convierten divisas. La afinidad es una puntuación heurística. Los mínimos de IsThereAnyDeal pueden incluir otras tiendas. Las alarmas dependen del navegador.

## Privacidad

Los cálculos se realizan localmente, sin servidor propio ni IA de pago. La extensión consulta Steam, SteamSpy e IsThereAnyDeal según la función. Las claves opcionales se guardan localmente sin cifrado adicional. Trata las copias como privadas porque pueden contener identificadores, gustos y listas. No compartas copias antiguas ni informes sin revisarlos.
