---
name: preparar-pr
description: Prepara la revisión previa a una pull request del proyecto: comprueba alcance autorizado, diferencias, pruebas, permisos, privacidad y documentación. No hace commits, merges ni envíos sin autorización.
argument-hint: "[alcance o número de hito]"
---

# Preparación de una PR

Revisa y prepara un informe previo a PR para «Ofertas a tu gusto para Steam». No hagas commits, merges, envíos, cambios de versión ni ampliaciones de permisos salvo que la solicitud lo autorice expresamente.

1. **Alcance**: confirma el hito autorizado en la solicitud vigente y contrástalo con `ROADMAP.md` y `CONTEXTO_PROYECTO.md`. Verifica la rama actual y que `main` no se ha modificado sin autorización.
2. **Diferencias e historial**: revisa `git -c safe.directory=<raíz> diff`, `git -c safe.directory=<raíz> diff --staged` y los commits de la rama. Detecta archivos o artefactos ajenos al hito.
3. **Privacidad y seguridad**: confirma que no entran `.private/`, `.env`, credenciales, cookies, claves API, SteamID o bibliotecas reales, rutas personales, copias privadas ni ZIP. Comprueba que los diagnósticos y copias mantienen la ocultación de claves.
4. **Verificación**: ejecuta el flujo `/verificar` o los mismos comandos (suite de Node 26 y `node --check`). Reporta pruebas añadidas para cada defecto corregido y que no se han rebajado pruebas existentes.
5. **Manifiesto**: confirma que `manifest.json` mantiene versión y permisos salvo autorización expresa; no debe haber permisos nuevos sin justificación.
6. **Documentación**: comprueba que se actualizan `CHANGELOG.md`, `ROADMAP.md`, `CONTEXTO_PROYECTO.md`, `PRUEBAS.md`, `PRUEBAS_MANUALES.md` o guías solo cuando corresponde, separando simulación, inspección y verificación real. No declares verificaciones reales que no consten.
7. **Informe final**: resume cambios, pruebas ejecutadas y resultado, riesgos pendientes, validación real aún no cubierta (Chrome/Edge, cuentas y servicios reales, alarmas) y pregunta antes de commitear, publicar o abrir la PR.

Si detectas un problema de seguridad o de integridad de datos, márcalo como bloqueante antes de proponer la PR.
