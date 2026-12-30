# Hoja de ruta

Los números identifican hitos internos. El manifiesto declara 8.0. La aprobación de la hoja de ruta no autoriza ejecutar todos los hitos ni publicar.

| Hito | Estado | Alcance y condición de cierre |
|---|---|---|
| 7.4 | Implementación completada, validación externa pendiente | Filtros avanzados y juegos en común. Recuperación en `v7.4-baseline`. |
| 7.5 | Validado | Identidad, sincronización, almacenamiento y copias. Pruebas del propietario satisfactorias. Las modificaciones de deseados se realizan en Steam. |
| 7.6 | Validado | Moneda y caché regional, fallos de red y datos parciales, recuperación de alarmas, objetivos de vigilancia y avisos. Ver PRUEBAS_MANUALES.md. |
| 7.7 | Validado | Cobertura de etiquetas y packs, bibliotecas parciales, duración compartida y comparación de la mejor opción individual con la combinación. Ver PRUEBAS_MANUALES.md. |
| 7.8 | Aprobado por el propietario en rama | Primera búsqueda guiada, métricas de rendimiento, teclado, lector de pantalla, zoom y ventanas estrechas. Ver PRUEBAS_MANUALES.md. |
| 7.9 | En validación integral | Chrome y Edge, instalación y migración, divisas, cuentas y servicios reales autorizados, alarmas y revisión final. Automatizado completado; manual pendiente. Ver PRUEBAS_MANUALES.md. |
| 7.10 | Aprobado por el propietario en rama | Buscador de juegos parecidos por etiquetas de Steam, con presupuesto por juego y explicación de coincidencias. Ver PRUEBAS_MANUALES.md. |
| 8.0.1 | Sesión de Steam sin token y publicación inicial en Chrome Web Store | Manifiesto 8.0.1; detecta la cuenta con `userdata` y `/account/` cuando Steam no entrega `webapi_token`; mantiene API key opcional para horas/historial. Paquete limpio verificado en Chrome y Edge. Ver PRUEBAS_MANUALES.md. |

## P3 · Propuestas futuras pendientes de aprobación

Descubrir juegos poco conocidos, analizar compras sin jugar, recomendar a grupos, explorar presupuestos con 5 € de diferencia, comparar combinaciones, planificar rebajas, visualizar precios y gustos, considerar tiempo disponible y comparar tiendas oficiales. La viabilidad de cada propuesta depende de la disponibilidad y calidad de los datos.
