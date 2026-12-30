'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { filesForPackage } = require('../scripts/empaquetar.cjs');

test('8.0.1 · el paquete limpio solo incluye los archivos de la extensión y sus recursos', () => {
  const files = filesForPackage();
  for (const required of ['manifest.json', 'app.html', 'app.js', 'background.js', 'red.js',
    'gustos.js', 'ofertas.js', 'optimizador.js', 'filtros.js', 'LEEME.md', 'PRIVACIDAD.md',
    'icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png',
    'sprites/caballero.svg', 'sprites/criatura.svg', 'sprites/exploradora.svg', 'sprites/robot.svg']) {
    assert.ok(files.includes(required), `Falta ${required} en el paquete limpio`);
  }
  assert.equal(files.length, 18);
  assert.ok(files.every(file => !/^(?:tests|scripts|\.private|\.git|\.commandcode)\//.test(file)));
  assert.ok(files.every(file => !file.endsWith('.zip')));
});
