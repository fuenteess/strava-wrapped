/* Abre el export de Strava, sea el .zip o la carpeta descomprimida, sin instalar nada. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/* Devuelve { read(nombre) -> Buffer | null, names, mtime(nombre) } con rutas relativas a activities.csv */
export function openExport(p) {
  const st = fs.statSync(p, { throwIfNoEntry: false });
  if (!st) throw new Error(`No existe: ${p}`);
  const src = st.isDirectory() ? folder(p) : zip(p);
  const csv = src.names.filter(n => /(^|\/)activities\.csv$/.test(n)).sort((a, b) => a.length - b.length)[0];
  if (!csv) throw new Error('No encuentro activities.csv. ¿Es el archivo completo que manda Strava (Descargar tu cuenta), y no una sola actividad?');
  const root = csv.slice(0, -'activities.csv'.length);
  const names = src.names.filter(n => n.startsWith(root)).map(n => n.slice(root.length)), has = new Set(names);
  return { names, read: n => has.has(n) ? src.read(root + n) : null, mtime: n => has.has(n) ? src.mtime(root + n) : null };
}

function folder(dir) {
  const names = [];
  (function walk(d, rel, depth) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === '__MACOSX' || e.name === 'node_modules') continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (depth < 3) walk(path.join(d, e.name), r, depth + 1); } else names.push(r);
    }
  })(dir, '', 0);
  return { names, read: n => fs.readFileSync(path.join(dir, n)), mtime: n => fs.statSync(path.join(dir, n)).mtime };
}

function zip(file) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
  const at = (pos, len) => { const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, pos); return b; };
  const tail = at(Math.max(0, size - 65557), Math.min(size, 65557));
  let e = tail.length - 22; while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('El archivo no es un .zip válido o la descarga está incompleta.');
  let count = tail.readUInt16LE(e + 10), len = tail.readUInt32LE(e + 12), off = tail.readUInt32LE(e + 16);
  if (off === 0xffffffff || count === 0xffff) { // zip64: exports de más de 4 GB
    const loc = e - 20; if (loc >= 0 && tail.readUInt32LE(loc) === 0x07064b50) { const r = at(Number(tail.readBigUInt64LE(loc + 8)), 56); count = Number(r.readBigUInt64LE(32)); len = Number(r.readBigUInt64LE(40)); off = Number(r.readBigUInt64LE(48)); }
  }
  const dir = at(off, len), files = new Map();
  for (let p = 0, i = 0; i < count && p + 46 <= dir.length; i++) {
    const method = dir.readUInt16LE(p + 10), time = dir.readUInt16LE(p + 12), date = dir.readUInt16LE(p + 14), nl = dir.readUInt16LE(p + 28), xl = dir.readUInt16LE(p + 30), cl = dir.readUInt16LE(p + 32);
    let csize = dir.readUInt32LE(p + 20), usize = dir.readUInt32LE(p + 24), pos = dir.readUInt32LE(p + 42);
    const name = dir.toString('utf8', p + 46, p + 46 + nl).replace(/\\/g, '/');
    for (let x = p + 46 + nl, end = x + xl; x + 4 <= end;) { const id = dir.readUInt16LE(x), l = dir.readUInt16LE(x + 2); if (id === 1) { let q = x + 4; const big = () => { const v = Number(dir.readBigUInt64LE(q)); q += 8; return v; }; if (usize === 0xffffffff) usize = big(); if (csize === 0xffffffff) csize = big(); if (pos === 0xffffffff) pos = big(); } x += 4 + l; }
    if (!name.endsWith('/') && !name.startsWith('__MACOSX')) files.set(name, { method, csize, pos, mtime: new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63) });
    p += 46 + nl + xl + cl;
  }
  return { names: [...files.keys()], mtime: n => files.get(n).mtime,
    read: n => { const f = files.get(n), h = at(f.pos, 30), raw = at(f.pos + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), f.csize); if (f.method === 0) return raw; if (f.method === 8) return zlib.inflateRawSync(raw); throw new Error('Compresión del zip no admitida. Descomprímelo y pasa la carpeta.'); } };
}

/* CSV con comillas, comas y saltos de línea dentro de los campos */
export function parseCSV(buf) {
  if (!buf) return [];
  const s = buf.toString('utf8').replace(/^\uFEFF/, ''), rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0]);
}

const MONTHS = [['jan', 'ene', 'gen'], ['feb', 'fev', 'fév'], ['mar', 'mär', 'mrz', 'maa'], ['apr', 'abr', 'avr'], ['may', 'mai', 'mag', 'mei', 'maj'], ['jun', 'giu'], ['jul', 'lug'], ['aug', 'ago', 'aoû', 'aou'], ['sep', 'set'], ['oct', 'okt', 'ott', 'out'], ['nov'], ['dec', 'dic', 'déc', 'dez']];
/* fecha del CSV en milisegundos UTC. Admite «13 dic 2026, 17:20:11», «Dec 13, 2026, 5:20:11 PM», «13.12.2026, 17:20» e ISO */
export function parseDate(s) {
  if (!s) return NaN;
  const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?/i); let h = 0, mi = 0, se = 0;
  if (t) { h = +t[1]; mi = +t[2]; se = +(t[3] || 0); if (t[4]) h = h % 12 + (/p/i.test(t[4]) ? 12 : 0); }
  const d = t ? s.slice(0, t.index) : s; let m;
  if ((m = d.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) return Date.UTC(+m[1], +m[2] - 1, +m[3], h, mi, se);
  if ((m = d.match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/))) return Date.UTC(+m[3], +m[2] - 1, +m[1], h, mi, se);
  const y = d.match(/\b(\d{4})\b/), day = d.replace(/\b\d{4}\b/, '').match(/\d{1,2}/), w = d.toLowerCase().match(/\p{L}{3,}/gu);
  if (!y || !day || !w) return NaN;
  for (const x of w) { const k = /^jui[nl]/.test(x) ? (x[3] === 'n' ? 5 : 6) : MONTHS.findIndex(l => l.includes(x.slice(0, 3))); if (k >= 0) return Date.UTC(+y[1], k, +day[0], h, mi, se); }
  return NaN;
}
