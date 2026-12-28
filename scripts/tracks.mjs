/* Lee los recorridos (.fit, .gpx, .tcx, con o sin .gz) y saca de ellos marcas, silueta y zonas pisadas. */
import zlib from 'node:zlib';

/* { start, pool, t[], lat[], lon[], dist[], pow[] }: t en segundos UTC, dist en metros; NaN donde no hay dato */
export function readTrack(name, buf) {
  if (/\.gz$/i.test(name)) { buf = zlib.gunzipSync(buf); name = name.slice(0, -3); }
  const tr = /\.fit$/i.test(name) ? fit(buf) : /\.gpx$/i.test(name) ? gpx(buf.toString('utf8')) : /\.tcx$/i.test(name) ? tcx(buf.toString('utf8')) : null;
  if (!tr) throw new Error('formato no admitido');
  tr.gps = tr.lat.some(v => v === v);
  // sin distancia del aparato, se calcula con el GPS
  if (!tr.dist.some(v => v > 0) && tr.gps) { let d = 0, a = NaN, o = NaN; for (let i = 0; i < tr.t.length; i++) { const la = tr.lat[i], lo = tr.lon[i]; if (la === la) { if (a === a) d += meters(a, o, la, lo); a = la; o = lo; } tr.dist[i] = d; } }
  return tr;
}
const empty = () => ({ start: NaN, pool: NaN, t: [], lat: [], lon: [], dist: [], pow: [] });
const R = Math.PI / 180;
export function meters(a, b, c, d) { const x = (d - b) * R * Math.cos((a + c) / 2 * R), y = (c - a) * R; return Math.sqrt(x * x + y * y) * 6371008; }

/* FIT: solo los mensajes de sesión (18) y de registro (20) */
const FIT0 = 631065600; // 31-12-1989 en segundos Unix
function fit(b) {
  const o = empty(); let base = 0;
  while (base + 12 <= b.length && b.toString('latin1', base + 8, base + 12) === '.FIT') { // puede haber varios FIT seguidos
    const hs = b[base], end = Math.min(b.length, base + hs + b.readUInt32LE(base + 4)), defs = []; let p = base + hs, last = 0;
    while (p < end) {
      const h = b[p++]; let local, ts = 0;
      if (h & 0x80) { local = (h >> 5) & 3; const off = h & 31; last += (off - (last & 31)) & 31; ts = last; }
      else if (h & 0x40) { // definición
        local = h & 15; const be = b[p + 1] === 1, num = be ? b.readUInt16BE(p + 2) : b.readUInt16LE(p + 2), n = b[p + 4], f = []; p += 5; let size = 0;
        for (let i = 0; i < n; i++, p += 3) { f.push([b[p], b[p + 1], b[p + 2] & 31, size]); size += b[p + 1]; }
        if (h & 0x20) { const dn = b[p++]; for (let i = 0; i < dn; i++, p += 3) size += b[p + 1]; }
        defs[local] = { be, num, f, size, want: num === 20 || num === 18 }; continue;
      } else local = h & 15;
      const d = defs[local]; if (!d) throw new Error('FIT dañado');
      if (p + d.size > end) break;
      if (d.want || !ts) { let la = NaN, lo = NaN, di = NaN, w = NaN;
        for (const [id, sz, ty, off] of d.f) {
          if (id === 253 && sz === 4) { ts = d.be ? b.readUInt32BE(p + off) : b.readUInt32LE(p + off); last = ts; }
          else if (d.num === 20) {
            if (id === 0 && sz === 4) { const v = d.be ? b.readInt32BE(p + off) : b.readInt32LE(p + off); if (v !== 0x7fffffff) la = v * 180 / 2147483648; }
            else if (id === 1 && sz === 4) { const v = d.be ? b.readInt32BE(p + off) : b.readInt32LE(p + off); if (v !== 0x7fffffff) lo = v * 180 / 2147483648; }
            else if (id === 5 && sz === 4) { const v = d.be ? b.readUInt32BE(p + off) : b.readUInt32LE(p + off); if (v !== 0xffffffff) di = v / 100; }
            else if (id === 7 && sz === 2) { const v = d.be ? b.readUInt16BE(p + off) : b.readUInt16LE(p + off); if (v !== 0xffff) w = v; }
          } else if (d.num === 18 && sz >= 2) {
            if (id === 44 && sz === 2) { const v = d.be ? b.readUInt16BE(p + off) : b.readUInt16LE(p + off); if (v !== 0xffff && v) o.pool = v / 100; }
            else if (id === 2 && sz === 4) { const v = d.be ? b.readUInt32BE(p + off) : b.readUInt32LE(p + off); if (v !== 0xffffffff) o.start = Math.min(o.start === o.start ? o.start : Infinity, v + FIT0); }
          }
        }
        if (d.num === 20 && ts) { if (Math.abs(la) < .01 && Math.abs(lo) < .01) la = lo = NaN; o.t.push(ts + FIT0); o.lat.push(lo === lo ? la : NaN); o.lon.push(la === la ? lo : NaN); o.dist.push(di); o.pow.push(w); }
      }
      p += d.size;
    }
    base = end + 2;
  }
  if (!base) throw new Error('no es un FIT');
  if (o.start !== o.start && o.t.length) o.start = o.t[0];
  return o;
}
function gpx(s) {
  const o = empty();
  for (const m of s.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
    const la = +(m[1].match(/lat="([^"]+)"/) || [])[1], lo = +(m[1].match(/lon="([^"]+)"/) || [])[1], t = Date.parse((m[2].match(/<time>([^<]+)/) || [])[1]) / 1000, w = m[2].match(/<(?:\w+:)?(?:power|PowerInWatts|Watts)>([\d.]+)/);
    if (t !== t) continue; o.t.push(t); o.lat.push(la); o.lon.push(lo); o.dist.push(NaN); o.pow.push(w ? +w[1] : NaN);
  }
  if (o.t.length) o.start = o.t[0]; return o;
}
function tcx(s) {
  const o = empty();
  for (const m of s.matchAll(/<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/g)) {
    const g = r => { const x = m[1].match(r); return x ? +x[1] : NaN; }, t = Date.parse((m[1].match(/<Time>([^<]+)/) || [])[1]) / 1000; if (t !== t) continue;
    o.t.push(t); o.lat.push(g(/<LatitudeDegrees>([-\d.]+)/)); o.lon.push(g(/<LongitudeDegrees>([-\d.]+)/)); o.dist.push(g(/<DistanceMeters>([\d.]+)/)); o.pow.push(g(/<(?:\w+:)?Watts>([\d.]+)/));
  }
  if (o.t.length) o.start = o.t[0]; return o;
}

/* Récords mundiales redondeados a la baja: por debajo, es un error del GPS */
const FLOOR = { 1000: 131, 2000: 283, 5000: 755, 10000: 1571, 21097.5: 3440 };
/* mejor tiempo en segundos para cada distancia; se corta la serie en los saltos imposibles del GPS */
export function bestRun(tr, dists) {
  const T = [], D = [], out = {}; let seg = 0; const cuts = [0];
  for (let i = 0; i < tr.t.length; i++) { const d = tr.dist[i], t = tr.t[i]; if (d !== d) continue; const n = T.length;
    if (n && t <= T[n - 1]) continue;
    if (n) { const v = (d - D[n - 1]) / (t - T[n - 1]); if (d < D[n - 1] || v > 9.5) { cuts.push(n); seg++; } }
    T.push(t); D.push(d); }
  cuts.push(T.length);
  for (const dist of dists) { let best = Infinity;
    for (let c = 0; c < cuts.length - 1; c++) { let a = cuts[c]; const z = cuts[c + 1];
      for (let b = a; b < z; b++) { while (a + 1 < b && D[b] - D[a + 1] >= dist) a++;
        if (D[b] - D[a] < dist) continue;
        // inicio exacto, interpolado entre dos registros
        const over = D[b] - D[a] - dist, st = D[a + 1] - D[a], t0 = T[a] + (st > 0 ? Math.min(1, over / st) * (T[a + 1] - T[a]) : 0), s = T[b] - t0;
        if (s < best && s >= FLOOR[dist]) best = s; } }
    if (best < Infinity) out[dist] = best; }
  return out;
}
/* mejor potencia media en vatios para cada duración, segundo a segundo; las pausas cuentan como cero */
export function bestPower(tr, secs) {
  if (tr.pow.filter(w => w > 0).length < 60) return {};
  const t0 = tr.t[0], n = Math.min(200000, tr.t[tr.t.length - 1] - t0 + 1), P = new Float64Array(n + 1), W = new Float32Array(n), out = {};
  for (let i = 0; i < tr.t.length; i++) { const s = tr.t[i] - t0; if (s < 0 || s >= n) continue; let w = tr.pow[i]; if (!(w >= 0) || w > 2200) w = 0; const next = i + 1 < tr.t.length ? Math.min(tr.t[i + 1] - tr.t[i], 5) : 1; for (let k = 0; k < next && s + k < n; k++) W[s + k] = w; }
  for (let i = 0; i < n; i++) P[i + 1] = P[i] + W[i];
  for (const s of secs) { if (n < s) continue; let b = 0; for (let i = s; i <= n; i++) { const v = P[i] - P[i - s]; if (v > b) b = v; } if (b / s >= 30) out[s] = b / s; }
  return out;
}

/* casillas de unos 250 m por las que pasa: sirven para saber si una ruta es nueva */
export function cells(tr) {
  const s = new Set(); let a = NaN, o = NaN;
  for (let i = 0; i < tr.t.length; i++) { const la = tr.lat[i], lo = tr.lon[i]; if (la !== la) continue; if (a === a && meters(a, o, la, lo) < 60) continue; a = la; o = lo;
    s.add(Math.floor(la / .00225) * 1e6 + Math.floor(lo * Math.cos(Math.round(la) * R) / .00225)); }
  return s;
}
/* un punto cada `step` metros */
export function sample(tr, step) { const p = []; for (let i = 0; i < tr.t.length; i++) { const la = tr.lat[i], lo = tr.lon[i]; if (la === la && (!p.length || meters(...p[p.length - 1], la, lo) >= step)) p.push([la, lo]); } return p; }

/* silueta de unos 70 puntos: { p: [x0, y0, x1, y1...] en milésimas con el lado mayor en 2000, ext: tamaño en metros } */
export function shape(tr, N = 70) {
  let pts = []; for (let i = 0; i < tr.t.length; i++) if (tr.lat[i] === tr.lat[i]) pts.push([tr.lat[i], tr.lon[i]]);
  if (pts.length < 8) return null;
  const [la0, lo0] = pts[0], c = Math.cos(la0 * R); pts = pts.map(([a, b]) => [(b - lo0) * R * 6371008 * c, -(a - la0) * R * 6371008]);
  // fuera saltos sueltos
  pts = pts.filter((p, i) => !i || i === pts.length - 1 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) < 2000 || Math.hypot(p[0] - pts[i + 1][0], p[1] - pts[i + 1][1]) < 2000);
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1]; if (L < 200) return null;
  const q = []; for (let k = 0, i = 0; k <= N; k++) { const s = L * k / N; while (i < cum.length - 2 && cum[i + 1] < s) i++; const f = cum[i + 1] > cum[i] ? (s - cum[i]) / (cum[i + 1] - cum[i]) : 0; q.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]); }
  const X = q.map(p => p[0]), Y = q.map(p => p[1]), w = Math.max(...X) - Math.min(...X), h = Math.max(...Y) - Math.min(...Y), ext = Math.max(w, h); if (ext < 60) return null;
  return { p: q.flatMap(p => [Math.round(p[0] / ext * 2000), Math.round(p[1] / ext * 2000)]), ext };
}
