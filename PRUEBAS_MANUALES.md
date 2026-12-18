# Validación manual del hito 7.5

## Evidencia automatizada en navegador, separada del recorrido manual

El 18 de diciembre de 2026 se ejecutó Edge 159.0.4402.55 sin interfaz, con un perfil temporal vacío, región inicial ES y sin sesión de Steam. Se cargó la extensión 6.9 desde la carpeta de desarrollo. Se abrieron dos pestañas, se introdujo una clave ficticia, se borró y se modificó el máximo en la segunda. Ambas y una tercera recién abierta mostraron 19,90 y la clave vacía. Se verificó el almacenamiento local. Un borrador sobrevivió al guardado de otro perfil. El manejador de importación rechazó un archivo ficticio con vigilancia inválida sin cambiar el importe. Un segundo archivo cambió el máximo a 12 y su clave se ignoró.

Chrome 159.0.8154.59 arrancó, pero el método automatizado no detectó el servicio de fondo de la extensión. Queda pendiente cargarla manualmente. Las comprobaciones anteriores no cubren el selector de archivos, la experiencia visual, un reinicio completo, los servicios externos ni las cuentas reales.

Repite cada caso en Chrome y Edge de escritorio. Usa perfiles de navegador desechables y datos ficticios. Guarda las copias fuera del repositorio. Registra fecha, versión del navegador, commit, región y resultado observado, sin identificadores, cookies ni claves. La tabla define criterios para la candidata a 7.5.

No realices escrituras en Steam. Los casos de cambio de wishlist deben probarse con los dobles automatizados. Una prueba real de escritura requiere autorización independiente incluso con una cuenta de prueba.

## Casos imprescindibles antes de aprobar

| Objetivo | Preparación | Pasos | Resultado esperado y señal de fallo | Chrome | Edge |
|---|---|---|---|---|---|
| Arranque | Perfil nuevo | Abre chrome://extensions o edge://extensions, activa modo desarrollador, carga la carpeta descomprimida, pulsa el icono y revisa Errores. | Se abre la página sin excepciones. Falla si queda en blanco o hay errores. | Pendiente | Pendiente |
| Conservar ajustes | Perfil de prueba con la referencia 7.4 en otra carpeta | Carga la referencia, guarda una búsqueda, configura 19,90 y exporta ajustes. Actualiza los archivos de esa misma instalación de prueba a la candidata, recarga la extensión y vuelve a abrirla. | Mismo ID de extensión, búsqueda e importe. Si cambia el ID, la prueba no es válida. Si faltan datos, falla. | Pendiente | Pendiente |
| Borrado de claves | Sin sesión, dos campos con marcadores ficticios, sin buscar | Abre una segunda pestaña mediante el icono. Borra ambos marcadores en la primera. Cambia el máximo a 20 en la segunda. Cierra ambas y vuelve a abrir. | Ambos campos vacíos y máximo 20. Si reaparece algún marcador, falla. | Pendiente | Pendiente |
| Preferencias concurrentes | Dos pestañas | Cambia el tamaño de página en una y el máximo en otra. Comprueba ambas, espera diez segundos y recarga. | Persisten ambos cambios. Oscilaciones o pérdidas indican fallo. | Pendiente | Pendiente |
| Vigilancia y votos | Dos pestañas con resultados de la misma región | Pulsa Vigilar en dos juegos distintos, uno por pestaña. Vota en juegos distintos. Reabre y repite la búsqueda. | Aparecen ambos vigilados una sola vez y se conservan ambos votos. Falla ante pérdidas o duplicados. | Pendiente | Pendiente |
| Exportación | Perfil desechable con marcadores ficticios y búsqueda guardada | Sin iniciar consultas con los marcadores, abre Avisos y copia de seguridad, pulsa Exportar ajustes e inspecciona el JSON localmente. | Incluye la búsqueda y excluye ambos marcadores. Cualquier credencial es fallo. | Pendiente | Pendiente |
| Recuperación | Copia válida anterior | Cambia el máximo, pulsa Importar ajustes, elige la copia y vuelve a abrir la extensión. | Se recuperan los campos de la copia sin reintroducir claves. Un campo perdido o clave restaurada es fallo. | Pendiente | Pendiente |
| Rechazo íntegro | Máximo 20 y región ES | Crea dos archivos locales, uno con solo una llave de apertura y otro con `{"cc":"US","wish":false}`. Importa cada uno por separado y recarga tras cada intento. | Mensaje de error sin contenido privado. Falla si cambia la región, el máximo o la vigilancia. | Pendiente | Pendiente |
| Sesión cerrada | Navegador sin sesión Steam | Abre la extensión sin credenciales, busca ofertas y revisa el aviso de cuenta. No pulses acciones de wishlist. | El estado no da por verificada una biblioteca ausente. Falla si presenta una identidad confirmada. | Pendiente | Pendiente |
| Presupuesto | País ES, sin marcadores | Busca con 20 €, abre el combinador y elige cantidad. Suma precios, compara saldo y cambia el límite a 15 €. | Sin duplicados ni exceso. Si no hay candidatos, repetir con datos disponibles. | Pendiente | Pendiente |

Para errores de cuota, fallos de lectura y carreras de sesión usa las pruebas simuladas. No llenes el almacenamiento de un perfil personal ni intentes provocar una escritura real. Para una migración desde la versión histórica 6.9 registra por separado el origen exacto y verifica que se mantenga el ID. Consulta también PRUEBAS.md.
