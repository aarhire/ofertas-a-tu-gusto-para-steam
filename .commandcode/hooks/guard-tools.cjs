'use strict';

const path = require('node:path');

const DESTRUCTIVE = [
  { pattern: /\bgit\b[^;&|]*\bpush\b[^;&|]*(?:--force(?:-with-lease)?|-f\b)/i, reason: 'Envío forzado de Git bloqueado por la política del proyecto.' },
  { pattern: /\bgit\b[^;&|]*\breset\b[^;&|]*--hard\b/i, reason: 'git reset --hard es destructivo; requiere hacerlo manualmente o con autorización explícita.' },
  { pattern: /\bgit\b[^;&|]*\bclean\b[^;&|]*\s-[a-z]*f/i, reason: 'git clean con borrado forzado está bloqueado.' },
  { pattern: /\bgit\b[^;&|]*\bbranch\b[^;&|]*\s-D\b/i, reason: 'Borrado forzado de ramas bloqueado.' },
  { pattern: /\brm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)\b/i, reason: 'Borrado recursivo forzado bloqueado.' },
  { pattern: /\b(?:del|rd|rmdir)\s+\/s\b/i, reason: 'Borrado recursivo de Windows bloqueado.' },
  { pattern: /\bRemove-Item\b[^;&|]*-Recurse\b[^;&|]*-Force\b|\bRemove-Item\b[^;&|]*-Force\b[^;&|]*-Recurse\b/i, reason: 'Remove-Item recursivo forzado bloqueado.' },
  { pattern: /\bFormat-Volume\b|\bClear-Disk\b/i, reason: 'Operación de disco destructiva bloqueada.' }
];

const REMINDERS = [
  { pattern: /\bgit\b[^;&|]*\bpush\b/i, text: 'Recuerda: publicar requiere autorización expresa y remoto verificado.' },
  { pattern: /\bgit\b[^;&|]*\b(?:merge|rebase|commit\s+--amend)\b/i, text: 'Recuerda: fusiones y reescritura requieren autorización expresa.' },
  { pattern: /\b(?:npm|pnpm|yarn)\s+(?:install|add|i)\b|\bpip\s+install\b/i, text: 'Recuerda: no instales dependencias sin autorización.' }
];

const PROTECTED_WRITES = [
  { pattern: /(?:^|[\\/])\.private(?:[\\/]|$)/i, reason: 'La carpeta .private contiene herramientas y evidencias locales; no debe editarse desde el agente.' },
  { pattern: /(?:^|[\\/])\.git(?:[\\/]|$)/i, reason: 'No se escriben archivos dentro de .git.' },
  { pattern: /(?:^|[\\/])\.env(?:\.|$)/i, reason: 'Los archivos .env pueden contener credenciales y están fuera del alcance del proyecto.' },
  { pattern: /\.(?:pem|key)$/i, reason: 'No se escriben claves privadas.' },
  { pattern: /(?:^|[\\/])(?:credentials|secrets)[^\\/]*\.json$/i, reason: 'No se escriben archivos de credenciales o secretos.' }
];

function readPayload() {
  try {
    return JSON.parse(require('node:fs').readFileSync(0, 'utf8') || '{}');
  } catch {
    return null;
  }
}

function emit(result) {
  process.stdout.write(JSON.stringify(result));
}

function deny(reason) {
  emit({
    continue: true,
    systemMessage: 'Acción bloqueada por la política local del proyecto.',
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason
    }
  });
}

function allow(additionalContext) {
  emit({
    continue: true,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
      additionalContext
    }
  });
}

function checkShell(command) {
  for (const { pattern, reason } of DESTRUCTIVE) {
    if (pattern.test(command)) return deny(reason);
  }
  const notes = REMINDERS.filter(({ pattern }) => pattern.test(command)).map(({ text }) => text);
  if (notes.length) return allow([...new Set(notes)].join(' '));
}

function checkWrite(filePath) {
  if (!filePath) return;
  for (const { pattern, reason } of PROTECTED_WRITES) {
    if (pattern.test(filePath)) return deny(reason);
  }
  if (path.basename(filePath) === 'manifest.json') {
    return allow('Recuerda: no cambies versión, permisos, iconos ni servicio de fondo sin autorización expresa.');
  }
}

const payload = readPayload();
if (!payload) process.exit(0);

try {
  const tool = String(payload.tool_display_name || payload.tool_name || '').toUpperCase();
  const data = payload.tool_input || {};
  if (tool === 'SHELL') checkShell(String(data.command || ''));
  else if (tool === 'WRITE' || tool === 'EDIT') checkWrite(String(data.file_path || data.absolute_path || ''));
} catch {
  // Ante un error inesperado del hook, no bloquear la herramienta.
}
