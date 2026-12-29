# Guía de trabajo

Extensión Chromium MV3 en español. Ayuda a decidir qué comprar en Steam con un presupuesto limitado. Conserva el procesamiento local, la gratuidad, la privacidad, las explicaciones y el funcionamiento sin servidores propios ni IA de pago.

## Antes de editar

Lee CONTEXTO_PROYECTO.md, README.md, ROADMAP.md y CHANGELOG.md. Confirma el hito autorizado en la solicitud vigente. Inspecciona rama, estado y diferencias de Git. Respeta cambios ajenos. No instales dependencias, amplíes permisos, cambies la versión, fusiones ni publiques sin autorización.

## Arquitectura

- app.html carga scripts clásicos. app.js coordina red, estado, caché, cuenta e interfaz.
- gustos.js calcula afinidad y votos y también lo importa background.js para los avisos. El servicio de fondo coordina alarmas y vigilancia.
- ofertas.js valida y compara precios por región y moneda. red.js comparte las consultas públicas del catálogo y la confirmación de dólares por aplicación entre interfaz y servicio. Carga ambos en ese orden. optimizador.js selecciona por presupuesto en céntimos. filtros.js normaliza características y cruza bibliotecas.
- manifest.json declara permisos, recursos y servicio de fondo. Mantén los iconos necesarios y excluye herramientas locales del paquete.

Usa JavaScript compatible con Chromium, sangría de dos espacios y mensajes en español. Mantén explícita la diferencia entre cero y dato desconocido. Evita mezclar monedas o inventar datos. Revisa todos los consumidores de módulos compartidos.

## Comprobaciones en PowerShell con Node.js 26

```powershell
node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs
Get-ChildItem -File -Filter *.js | ForEach-Object {
  node --check $_.FullName
  if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

Reproduce cada defecto, añade regresiones deterministas y ejecuta la suite antes y después. No rebajes las pruebas. Registra por separado simulaciones, inspección y verificaciones reales en PRUEBAS_MANUALES.md. Revisa también PRUEBAS.md y LEEME.md.

## Automatización local

- `.commandcode/settings.json` enlaza hooks: estado de Git al iniciar, bloqueo de comandos destructivos y verificación automática al terminar si cambian JS o pruebas.
- `.commandcode/agents/` define los revisores `seguridad-revisor`, `calidad-revisor` y el agente de `regresiones`.
- Los skills `/verificar` y `/preparar-pr` resumen las comprobaciones y la revisión previa a una PR.

## Seguridad y revisión

Usa datos ficticios. Evita credenciales, cookies, bibliotecas reales, rutas personales y copias privadas en Git, mensajes y registros. No escribas en cuentas reales sin autorización específica. Revisa archivos preparados e historial antes de enviar a un remoto privado verificado.

Trabaja en una rama feature por hito, conserva main y usa commits pequeños en español. Evita operaciones destructivas, reescritura y envíos forzados. Revisa las diferencias, las regresiones, los permisos y los riesgos pendientes antes de proponer una PR.

Cuando se pida trabajo multiagente, asigna responsabilidades y zonas de edición exclusivas. Coordina app.js de forma secuencial cuando haya solapamientos. Centraliza Git e integración, contrasta evidencias y espera las revisiones independientes de seguridad y calidad antes del informe.
