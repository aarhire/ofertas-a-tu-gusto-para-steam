'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function readPayload() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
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

function changedSources(root) {
  const status = git(root, ['status', '--porcelain', '--untracked-files=all']);
  if (status.status !== 0) return true;
  return status.stdout.split(/\r?\n/).some(line => {
    if (!line.trim()) return false;
    const file = line.slice(3).replace(/^"|"$/g, '').replace(/\\/g, '/');
    return /\.js$/.test(file) || /^tests\/.*\.cjs$/.test(file);
  });
}

function run(args, root) {
  return spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: 45000,
    maxBuffer: 20 * 1024 * 1024
  });
}

function tail(text, limit = 5000) {
  const value = String(text || '').trim();
  return value.length > limit ? '…' + value.slice(-limit) : value;
}

function main() {
  const payload = readPayload();
  if (payload.stop_hook_active) return;
  const root = payload.cwd || process.env.COMMANDCODE_PROJECT_DIR || process.cwd();
  if (!changedSources(root)) return;

  const errors = [];

  const jsFiles = fs.readdirSync(root)
    .filter(name => name.endsWith('.js') && fs.statSync(path.join(root, name)).isFile())
    .sort();
  for (const file of jsFiles) {
    const result = run(['--check', file], root);
    if (result.status !== 0) errors.push(`node --check ${file}\n${tail(result.stderr || result.stdout, 1500)}`);
  }

  const testsDir = path.join(root, 'tests');
  if (fs.existsSync(testsDir)) {
    const testFiles = fs.readdirSync(testsDir)
      .filter(name => name.endsWith('.test.cjs'))
      .sort()
      .map(name => `tests/${name}`);
    if (testFiles.length) {
      const result = run([
        '--permission',
        '--allow-fs-read=.',
        '--test',
        '--test-isolation=none',
        ...testFiles
      ], root);
      if (result.status !== 0) {
        errors.push(`Suite de pruebas\n${tail([result.stdout, result.stderr].filter(Boolean).join('\n'), 4000)}`);
      }
    }
  }

  if (errors.length) {
    process.stderr.write(
      'La verificación local falló. Corrige esto antes de terminar:\n\n' + errors.join('\n\n') + '\n'
    );
    process.exit(2);
  }
}

try {
  main();
} catch (error) {
  process.stderr.write('No se pudo ejecutar la verificación local: ' + (error && error.message ? error.message : error) + '\n');
  process.exit(2);
}
