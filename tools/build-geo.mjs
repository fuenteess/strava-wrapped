/* Genera assets/lugares.bin.gz a partir de GeoNames (CC BY 4.0). Solo hace falta para actualizar los datos.
   uso: node build-geo.mjs cities500.txt ES.txt
   Cada punto lleva latitud, longitud, una clave de municipio y su zona horaria. No guarda nombres. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const [world, spain] = process.argv.slice(2);
if (!spain) { console.error('uso: node build-geo.mjs cities500.txt ES.txt'); process.exit(1); }
/* nivel administrativo que equivale al municipio en cada país; en el resto, cada localidad cuenta por sí misma */
const LEVEL = { ES: 12, IT: 12, FR: 13, PT: 11, BE: 13, CH: 12, DE: 13, AT: 12, NL: 11, AD: 10 };
const SKIP = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH']);
const keys = new Map(), zones = new Map(), pts = [];
const idx = (m, k) => { if (!m.has(k)) m.set(k, m.size); return m.get(k); };
function load(file, onlySpain) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const f = line.split('\t'); if (f.length < 18 || f[6] !== 'P' || SKIP.has(f[7]) || !f[17]) continue;
    if ((f[8] === 'ES') !== onlySpain) continue;
    const lv = LEVEL[f[8]], adm = lv && f[lv] ? `${f[8]}.${f[10]}.${f[11]}.${f[lv]}` : `id${f[0]}`;
    pts.push([Math.round(+f[4] * 1e4), Math.round(+f[5] * 1e4), idx(keys, adm), idx(zones, f[17])]);
  }
}
load(world, false); load(spain, true);
pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const n = pts.length, lat = new Int32Array(n), lon = new Int32Array(n), key = new Uint32Array(n), tz = new Uint16Array(n);
pts.forEach((p, i) => { lat[i] = i ? p[0] - pts[i - 1][0] : p[0]; lon[i] = p[1]; key[i] = p[2]; tz[i] = p[3]; }); // latitud en diferencias: comprime mejor
const head = Buffer.from(JSON.stringify({ n, zones: [...zones.keys()] }) + '\n');
const pad = Buffer.alloc((4 - head.length % 4) % 4, 32);
const body = Buffer.concat([pad, head, ...[lat, lon, key, tz].map(a => Buffer.from(a.buffer))]);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/lugares.bin.gz');
fs.writeFileSync(out, zlib.gzipSync(body, { level: 9 }));
console.log(`${n} localidades, ${keys.size} municipios, ${zones.size} zonas, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
