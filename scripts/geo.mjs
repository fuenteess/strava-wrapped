/* Localidades (GeoNames, CC BY 4.0) y ciudades conocidas. Todo se consulta en local: ninguna coordenada sale del equipo. */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { meters } from './tracks.mjs';

export function loadPlaces(file) {
  const raw = zlib.gunzipSync(fs.readFileSync(file)), nl = raw.indexOf(10), head = JSON.parse(raw.toString('utf8', 0, nl)), n = head.n;
  const buf = raw.buffer.slice(raw.byteOffset + nl + 1, raw.byteOffset + raw.length); // copia alineada
  const lat = new Int32Array(buf, 0, n), lon = new Int32Array(buf, n * 4, n), key = new Uint32Array(buf, n * 8, n), tz = new Uint16Array(buf, n * 12, n);
  for (let i = 1; i < n; i++) lat[i] += lat[i - 1];
  const lower = v => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (lat[m] < v) a = m + 1; else b = m; } return a; };
  /* localidad más cercana a menos de `max` metros */
  function nearest(la, lo, max) {
    const dl = max / 111195 * 1e4, y = la * 1e4, x = lo * 1e4, dx = dl / Math.max(.05, Math.cos(la * Math.PI / 180)); let best = max, at = -1;
    for (let i = lower(y - dl); i < n && lat[i] <= y + dl; i++) { if (Math.abs(lon[i] - x) > dx) continue; const d = meters(la, lo, lat[i] / 1e4, lon[i] / 1e4); if (d < best) { best = d; at = i; } }
    return at;
  }
  return {
    town: (la, lo) => { const i = nearest(la, lo, 2500); return i < 0 ? null : key[i]; },
    zone: (la, lo) => { for (const r of [8000, 60000, 500000]) { const i = nearest(la, lo, r); if (i >= 0) return head.zones[tz[i]]; } return null; },
  };
}

/* ciudades a las que se llega por tierra, por continente */
const CITIES = {
  eurasia: [['Lisboa', 38.72, -9.14], ['Oporto', 41.15, -8.61], ['Madrid', 40.42, -3.70], ['Barcelona', 41.39, 2.17], ['Sevilla', 37.39, -5.99], ['Valencia', 39.47, -.38], ['Bilbao', 43.26, -2.93], ['Santiago', 42.88, -8.54], ['Burdeos', 44.84, -.58], ['Marsella', 43.30, 5.37], ['Lyon', 45.76, 4.84], ['París', 48.86, 2.35], ['Ginebra', 46.20, 6.15], ['Milán', 45.46, 9.19], ['Venecia', 45.44, 12.32], ['Florencia', 43.77, 11.26], ['Roma', 41.90, 12.50], ['Nápoles', 40.85, 14.27], ['Bruselas', 50.85, 4.35], ['Ámsterdam', 52.37, 4.90], ['Múnich', 48.14, 11.58], ['Berlín', 52.52, 13.40], ['Praga', 50.08, 14.44], ['Viena', 48.21, 16.37], ['Budapest', 47.50, 19.04], ['Varsovia', 52.23, 21.01], ['Copenhague', 55.68, 12.57], ['Estocolmo', 59.33, 18.07], ['Oslo', 59.91, 10.75], ['Atenas', 37.98, 23.73], ['Estambul', 41.01, 28.98], ['Cabo Norte', 71.17, 25.78], ['Tiflis', 41.72, 44.79], ['Dubái', 25.20, 55.27], ['Samarcanda', 39.65, 66.96], ['Nueva Delhi', 28.61, 77.21], ['Katmandú', 27.72, 85.32], ['Bangkok', 13.76, 100.50], ['Pekín', 39.90, 116.41], ['Singapur', 1.35, 103.82]],
  america: [['Nueva York', 40.71, -74.01], ['Boston', 42.36, -71.06], ['Toronto', 43.65, -79.38], ['Chicago', 41.88, -87.63], ['Miami', 25.76, -80.19], ['Nueva Orleans', 29.95, -90.07], ['Denver', 39.74, -104.99], ['Las Vegas', 36.17, -115.14], ['Los Ángeles', 34.05, -118.24], ['San Francisco', 37.77, -122.42], ['Seattle', 47.61, -122.33], ['Vancouver', 49.28, -123.12], ['Ciudad de México', 19.43, -99.13], ['Cancún', 21.16, -86.85]],
  sudamerica: [['Bogotá', 4.71, -74.07], ['Cartagena de Indias', 10.39, -75.51], ['Quito', -.18, -78.47], ['Lima', -12.05, -77.04], ['Cuzco', -13.53, -71.97], ['La Paz', -16.49, -68.12], ['Santiago de Chile', -33.45, -70.67], ['Buenos Aires', -34.60, -58.38], ['Montevideo', -34.90, -56.16], ['Río de Janeiro', -22.91, -43.17], ['São Paulo', -23.55, -46.63], ['Ushuaia', -54.80, -68.30]],
};
/* la ciudad más lejana a la que llegan esos kilómetros por carretera (línea recta + 25 %), o null */
export function reach([la, lo], km) {
  let group = null, near = Infinity; const dist = c => meters(la, lo, c[1], c[2]) / 1000 * 1.25;
  // meters() vale para distancias cortas; aquí, círculo máximo
  const gc = c => { const r = Math.PI / 180, a = Math.sin((c[1] - la) * r / 2) ** 2 + Math.cos(la * r) * Math.cos(c[1] * r) * Math.sin((c[2] - lo) * r / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(a)) * 1.25; };
  for (const list of Object.values(CITIES)) for (const c of list) if (dist(c) < near) { near = dist(c); group = list; }
  if (near > 2500) return null;
  const ok = group.map(c => [c[0], gc(c)]).filter(c => c[1] >= 180 && c[1] <= km).sort((a, b) => b[1] - a[1]);
  return ok.length ? ok[0][0] : null;
}
