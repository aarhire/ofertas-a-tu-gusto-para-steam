'use strict';
// Crea un ZIP limpio con la extensión y sus recursos, sin tests, scripts locales ni copias privadas.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const root = path.join(__dirname, '..');
const runtime = ['manifest.json', 'app.html', 'app.js', 'background.js', 'filtros.js', 'gustos.js',
  'ofertas.js', 'optimizador.js', 'red.js'];
const icons = ['icons/icon16.png', 'icons/icon48.png', 'icons/icon128.png'];
const sprites = ['sprites/caballero.svg', 'sprites/criatura.svg', 'sprites/exploradora.svg', 'sprites/robot.svg'];
const docs = ['LEEME.md', 'PRIVACIDAD.md'];

function filesForPackage() {
  const files = [...runtime, ...icons, ...sprites, ...docs].sort();
  for (const file of files) {
    if (!fs.existsSync(path.join(root, file))) throw new Error('Falta un archivo para el paquete: ' + file);
  }
  return files;
}

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[i] = c >>> 0;
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function dosDate() {
  return { time: 0, date: ((2026 - 1980) << 9) | (12 << 5) | 23 };
}

function createPackage(output = null) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const files = filesForPackage();
  const out = path.resolve(root, output || `steam-ofertas-${manifest.version}.zip`);
  const chunks = [], central = [];
  let offset = 0;
  const { time, date } = dosDate();
  for (const file of files) {
    const name = Buffer.from(file, 'utf8');
    const raw = fs.readFileSync(path.join(root, file));
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = compressed.length < raw.length;
    const data = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt16LE(time, 12);
    entry.writeUInt16LE(date, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt16LE(0, 30);
    entry.writeUInt16LE(0, 32);
    entry.writeUInt16LE(0, 34);
    entry.writeUInt16LE(0, 36);
    entry.writeUInt32LE(0, 38);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += local.length + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  const zip = Buffer.concat([...chunks, directory, end]);
  fs.writeFileSync(out, zip);
  return { file: out, version: manifest.version, files,
    bytes: zip.length, sha256: createHash('sha256').update(zip).digest('hex') };
}

if (require.main === module) {
  const result = createPackage();
  console.log(`Paquete ${result.version}: ${path.basename(result.file)} · ${result.files.length} archivos · ${result.bytes} bytes`);
  console.log('SHA-256:', result.sha256);
}

module.exports = { filesForPackage, createPackage };
