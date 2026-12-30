# Chrome Web Store · guía de envío

Recursos listos para la versión **8.0.1**. No publicar sin revisar antes la vista previa de la ficha.

## Archivos

| Recurso | Ruta |
|---|---|
| Paquete | `steam-ofertas-8.0.1.zip` (generado con `node scripts/empaquetar.cjs`; ignorado por Git) |
| Icono 128 × 128 | `icons/icon128.png` |
| Captura 1 · resultados parecidos | `docs/tienda/captura-1-parecidos.png` (1280 × 800) |
| Captura 2 · cuadrícula | `docs/tienda/captura-2-cuadricula.png` (1280 × 800) |
| Captura 3 · buscador | `docs/tienda/captura-3-busqueda.png` (1280 × 800) |
| Mosaico promocional | `docs/tienda/promo-440x280.png` (440 × 280) |
| Política de privacidad | https://github.com/aarhire/ofertas-a-tu-gusto-para-steam/blob/main/PRIVACIDAD.md |

Las capturas usan datos públicos de Steam y votos ficticios locales de la sesión de captura; no contienen cuenta, correo, cookies ni datos personales. Si quieres sustituirlas por capturas con tu propio perfil, usa 1280 × 800 o 640 × 400, PNG o JPEG y sin transparencia.

## 1. Crear el ítem

1. Entra en el **Chrome Web Store Developer Dashboard** con la cuenta de desarrollador.
2. Comprueba que la verificación de identidad, el contacto y la verificación en dos pasos estén completos.
3. Pulsa **Nuevo elemento** y sube `steam-ofertas-8.0.1.zip` (para actualizar la ficha ya publicada, usa **Paquete → Subir paquete nuevo**).
4. Si el ZIP no es el último, regenéralo antes con `node scripts/empaquetar.cjs`; debe contener 18 archivos y declarar 8.0.1.

## 2. Ficha de la tienda

**Nombre:** Ofertas a tu gusto para Steam

**Resumen (máximo 132 caracteres):**

```text
Ordena las ofertas de Steam según tus gustos, tu presupuesto y los precios vigilados. Sin servidor propio.
```

**Descripción larga:**

```text
Ofertas a tu gusto para Steam ayuda a decidir qué comprar con un presupuesto limitado. Aprende de tu historial, actividad reciente, deseados y votos locales; cruza ofertas de Steam por país y moneda; explica la afinidad y la calidad del precio; y permite combinar juegos según afinidad, ahorro, cantidad, variedad, calidad o duración conocida.

Incluye búsqueda por nombre, buscador de juegos parecidos a una referencia, filtros avanzados, perfiles de gustos, vigilancia de precios, aviso diario opcional, juegos en común entre bibliotecas familiares y copias de seguridad. Los cálculos se hacen en el navegador, sin servidor propio ni IA de pago.

Todo el procesamiento de gustos, filtros, optimización y parecidos es local. La extensión solo consulta Steam, SteamSpy e IsThereAnyDeal cuando usas sus funciones. No se venden datos ni se comparten con publicidad.

Política de privacidad: https://github.com/aarhire/ofertas-a-tu-gusto-para-steam/blob/main/PRIVACIDAD.md

No afiliado, patrocinado ni respaldado por Valve Corporation. Steam y sus marcas pertenecen a Valve Corporation.
```

**Categoría:** Compras (`Shopping`); si no está disponible en tu panel, usa `Fun` o `Games`.

**Idioma:** Español.

**Países:** España inicialmente o todos los países; la extensión permite cambiar país y moneda.

**Precio:** Gratis, sin compras integradas.

**Visibilidad inicial recomendada:** No listada (`Unlisted`), para probar la instalación desde la tienda antes de hacerla pública.

**Sitio web / soporte:** https://github.com/aarhire/ofertas-a-tu-gusto-para-steam

**Política de privacidad:** https://github.com/aarhire/ofertas-a-tu-gusto-para-steam/blob/main/PRIVACIDAD.md

## 3. Propósito único

```text
Ayudar al usuario a decidir qué juegos comprar en Steam combinando sus gustos locales, el precio, el presupuesto y los juegos parecidos, con vigilancia de precios y avisos locales.
```

## 4. Justificación de permisos

| Permiso | Texto para el panel |
|---|---|
| `storage` | Guarda ajustes, perfiles de gustos, votos, búsquedas guardadas, vigilancia, juegos ocultos y cachés localmente. No se envía a servidores propios. |
| `alarms` | Programa la vigilancia de precios cada tres horas y el aviso diario opcional. |
| `notifications` | Muestra avisos locales de ofertas y precios vigilados. |
| `https://store.steampowered.com/*` | Consulta el catálogo público de ofertas, precios, búsquedas y etiquetas y, solo si el usuario inicia sesión, los datos de su cuenta, biblioteca y deseados en Steam; también abre fichas oficiales de Steam. |
| `https://api.steampowered.com/*` | Consulta la Web API de Steam para biblioteca y deseados cuando el usuario configura su SteamID64 y/o API key. |
| `https://steamspy.com/*` | Obtiene etiquetas de respaldo cuando Steam no las facilita. |
| `https://api.isthereanydeal.com/*` | Consulta mínimos históricos solo si el usuario introduce una clave opcional de IsThereAnyDeal. |

No se solicitan permisos `cookies`, `tabs`, `webRequest` ni acceso a todos los sitios.

## 5. Código remoto y prácticas de privacidad

**¿Usas código remoto?** No. Todo el JavaScript, CSS y los recursos están incluidos en el paquete; no se cargan scripts externos ni `eval`.

**Finalidad y datos:** el formulario de prácticas de privacidad puede variar de nombre entre versiones. Declara de forma coherente con `PRIVACIDAD.md`:

- **Información personal:** SteamID64 propio y de familiares, solo si el usuario los escribe; se envían a Steam para consultar biblioteca/deseados.
- **Información de autenticación:** claves API opcionales de Steam o IsThereAnyDeal; se guardan localmente y solo se envían al servicio correspondiente.
- **Contenido del sitio:** catálogo, precios, etiquetas, biblioteca y deseados consultados en Steam; se procesan y guardan localmente, sin servidor propio.
- **Actividad del usuario:** votos, perfiles, búsquedas guardadas, juegos ocultos y vigilancia; se guardan localmente.
- **No aplica:** salud, datos financieros o de pago, ubicación precisa, comunicaciones personales, historial de navegación.

Marca las declaraciones obligatorias de uso limitado: los datos no se venden, no se usan ni transfieren para fines no relacionados con el propósito único y no se usan para evaluar solvencia o crédito.

Aclara, si hay campo libre, que **no se pide el permiso `cookies`**, pero algunas funciones de sesión usan la sesión de Steam abierta en el navegador para consultar cuenta, biblioteca y deseados; las lecturas públicas del catálogo se hacen sin cookies.

## 6. Capturas, icono y publicación

1. Sube las tres capturas en el orden indicado y el mosaico promocional de 440 × 280.
2. Sube `icons/icon128.png` como icono de tienda.
3. Revisa la vista previa en español y que la URL de privacidad abra en una ventana no registrada.
4. Envía a revisión.
5. Cuando se apruebe, instala desde la ficha en un perfil limpio de Chrome, prueba una búsqueda pública, abre y cierra la extensión y confirma que no hay errores.
6. Si todo va bien, cambia la visibilidad a pública. Si la rechazan, no reenvíes sin cambios: revisa el motivo y ajusta justificaciones o privacidad.

## Después de publicar

- Prueba una actualización de versión desde un ZIP nuevo sobre la instalación existente sin perder datos.
- Guarda el enlace de la ficha y el enlace de privacidad para la ficha de Edge Add-ons.
- El mismo ZIP y los mismos textos sirven para Edge Add-ons, cambiando solo la URL de la ficha.
