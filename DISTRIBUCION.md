# Distribución · borrador para revisión

Preparación de ficha de tienda para **Ofertas a tu gusto para Steam** (versión 8.0). No publicar ni enviar a revisión sin decisión expresa del propietario.

## Nombre y descripción

**Nombre:** Ofertas a tu gusto para Steam

**Descripción corta (132 caracteres máximo):**  
Ordena las ofertas de Steam según tus gustos, tu presupuesto y los precios vigilados. Sin servidor propio.

**Descripción larga:**  
Ofertas a tu gusto para Steam ayuda a decidir qué comprar con un presupuesto limitado. Aprende de tu historial, actividad reciente, deseados y votos locales; cruza ofertas de Steam por país y moneda; explica la afinidad y la calidad del precio; y permite combinar juegos según afinidad, ahorro, cantidad, variedad, calidad o duración conocida. Incluye búsqueda por nombre, buscador de juegos parecidos a una referencia, filtros avanzados, perfiles de gustos, vigilancia de precios, aviso diario opcional y copias de seguridad. Los cálculos se hacen en el navegador, sin servidores propios ni IA de pago.

## Permisos que se explican al usuario

- **Almacenamiento:** guarda ajustes, perfiles, votos, vigilancia, búsquedas y cachés locales.
- **Alarmas:** programa la vigilancia de precios y el aviso diario.
- **Notificaciones:** muestra avisos locales de ofertas y precios vigilados.
- **Acceso a Steam, SteamSpy e IsThereAnyDeal:** consulta catálogo, precios, etiquetas, biblioteca o mínimos según la función.

No se solicita permiso de cookies ni acceso a pestañas. La wishlist se gestiona abriendo la ficha oficial de Steam.

## Política de privacidad

Enlazar o copiar [PRIVACIDAD.md](PRIVACIDAD.md). Antes de publicar hay que completar el responsable y un medio de contacto válido.

## Capturas y materiales pendientes

- [ ] Captura de bienvenida y primera búsqueda.
- [ ] Captura de resultados con explicaciones de afinidad y cargador con personaje.
- [ ] Captura del panel de presupuesto y comparación con la mejor opción individual.
- [ ] Captura del buscador de juegos parecidos.
- [ ] Captura de Mis gustos y perfil editable.
- [ ] Captura de vigilancia/avisos o ajustes.
- [ ] Icono de tienda y textos finales revisados en español.
- [ ] Revisión manual con cuenta real, lector de pantalla, zoom al 200 % y ventanas de 320 px.
- [ ] Decisión expresa de publicar y cuenta de desarrollador verificada.

## Paquete

El paquete limpio se genera con `node scripts/empaquetar.cjs` y se valida con `node scripts/validar-navegadores.cjs --paquete`. El ZIP resultante está ignorado por Git y no debe subirse al repositorio.
