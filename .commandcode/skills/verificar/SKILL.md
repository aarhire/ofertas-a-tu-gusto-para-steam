---
name: verificar
description: Ejecuta las comprobaciones locales del proyecto antes de dar un cambio por terminado: suite de pruebas de Node y sintaxis JavaScript, sin modificar código ni hacer commits. Úsalo cuando se pida verificar, comprobar la suite o validar un cambio.
argument-hint: "[prueba concreta]"
---

# Verificación local

Comprueba el estado del proyecto sin modificar archivos ni hacer operaciones de Git que cambien el estado.

1. Revisa el contexto mínimo: rama y cambios actuales con `git status --short --branch` y `git diff --stat`. Si Git avisa de propietario distinto, añade `-c safe.directory=<raíz>` a las órdenes de Git.
2. Si se indicó una prueba concreta o un módulo, ejecuta primero esa prueba con `node --permission --allow-fs-read=. --test --test-isolation=none tests/<archivo>.test.cjs`.
3. Ejecuta la suite completa desde PowerShell con Node.js 26:

```powershell
node --permission --allow-fs-read=. --test --test-isolation=none tests/*.test.cjs
```

4. Comprueba la sintaxis de todos los archivos JavaScript principales:

```powershell
Get-ChildItem -File -Filter *.js | ForEach-Object {
  node --check $_.FullName
  if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

5. Informa del resultado real: pruebas superadas y fallidas (con su nombre y el error), archivos comprobados y fallos de sintaxis. No ocultes fallos ni los resumas como «todo bien» si hubo errores.

No añadas pruebas ni corrijas código en este flujo salvo que se pida además. Distingue siempre entre pruebas locales simuladas y validación real en navegador, que este comando no cubre.
