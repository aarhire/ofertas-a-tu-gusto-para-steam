'use strict';

const { spawnSync } = require('node:child_process');

function input() {
  try {
    return JSON.parse(require('node:fs').readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

function git(root, args) {
  return spawnSync('git', ['-c', `safe.directory=${root}`, ...args], {
    cwd: root,
    encoding: 'utf8'
  });
}

function main() {
  const payload = input();
  const root = payload.cwd || process.env.COMMANDCODE_PROJECT_DIR || process.cwd();
  const branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const status = git(root, ['status', '--short']);
  const current = branch.status === 0 ? branch.stdout.trim() : 'desconocida';
  const lines = status.status === 0
    ? status.stdout.split(/\r?\n/).filter(Boolean)
    : [];
  const changes = lines.length
    ? lines.slice(0, 20).join('\n') + (lines.length > 20 ? `\n… y ${lines.length - 20} más` : '')
    : 'árbol de trabajo limpio';
  const context = [
    `Estado de Git al iniciar la sesión: rama ${current}.`,
    `Cambios sin confirmar: ${changes}`,
    'Recuerda: no hagas commits, merges, publicaciones ni cambies versión o permisos sin autorización expresa.'
  ].join('\n');
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: context
    }
  }));
}

try {
  main();
} catch {
  // Un fallo del hook nunca debe impedir iniciar la sesión.
}
