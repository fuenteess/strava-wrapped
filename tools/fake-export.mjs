/* Fabrica exports de Strava ficticios con resultados conocidos, para probar la skill sin datos de nadie.
   uso: node fake-export.mjs <carpeta de salida> [variante]   variantes: ver VARIANTS */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const VARIANTS = {
  completo: { sports: ['swim', 'bike', 'run'], years: [2024, 2025, 2026], photo: true, lang: 'es', races: true },
  ingles: { sports: ['swim', 'bike', 'run'], years: [2025, 2026], photo: true, lang: 'en', races: true },
  corredora: { sports: ['run'], years: [2025, 2026], photo: false, lang: 'es', gpx: true },
  gimnasio: { sports: ['gym', 'swim'], years: [2025, 2026], photo: false, lang: 'es', noFiles: true },
  primero: { sports: ['bike', 'run', 'walk', 'gym'], years: [2026], photo: true, lang: 'es', from: 200 },
};
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FIT0 = 631065600, SEMI = 2147483648 / 180, HOME = [37.18, -3.60]; // Granada

/* hora de Madrid -> segundos UTC */
const TZ = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
function utc(y, doy, h, mi) { const want = Date.UTC(y, 0, doy, h, mi), p = {}; TZ.formatToParts(want).forEach(x => p[x.type] = +x.value); return (want - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - want)) / 1000; }

function fit({ start, pool, rec }) {
  const def = (l, num, f) => { const b = Buffer.alloc(6 + f.length * 3); b[0] = 0x40 | l; b.writeUInt16LE(num, 3); b[5] = f.length; f.forEach((x, i) => b.set(x, 6 + i * 3)); return b; };
  const parts = [def(0, 18, [[253, 4, 0x86], [2, 4, 0x86], [44, 2, 0x84]]), def(1, 20, [[253, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85], [5, 4, 0x86], [7, 2, 0x84]])];
  for (const [t, la, lo, d, w] of rec) { const b = Buffer.alloc(19); b[0] = 1; b.writeUInt32LE(t - FIT0, 1); b.writeInt32LE(la == null ? 0x7fffffff : Math.round(la * SEMI), 5); b.writeInt32LE(lo == null ? 0x7fffffff : Math.round(lo * SEMI), 9); b.writeUInt32LE(d == null ? 0xffffffff : Math.round(d * 100), 13); b.writeUInt16LE(w == null ? 0xffff : Math.round(w), 17); parts.push(b); }
  const s = Buffer.alloc(11); s.writeUInt32LE(start - FIT0, 1); s.writeUInt32LE(start - FIT0, 5); s.writeUInt16LE(pool ? pool * 100 : 0xffff, 9); parts.push(s);
  const body = Buffer.concat(parts), h = Buffer.alloc(14); h[0] = 14; h[1] = 0x20; h.writeUInt32LE(body.length, 4); h.write('.FIT', 8, 'latin1'); return Buffer.concat([h, body, Buffer.alloc(2)]);
}
const gpx = ({ rec }) => `<?xml version="1.0"?><gpx><trk><trkseg>${rec.map(([t, la, lo]) => `<trkpt lat="${la.toFixed(7)}" lon="${lo.toFixed(7)}"><ele>700</ele><time>${new Date(t * 1000).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
/* vuelta con forma de lazo; speed(s) en m/s, watts(s) o null */
function track(r, start, secs, speed, watts, step) { let a = r() * 6.28, la = HOME[0], lo = HOME[1], d = 0, turn = 0; const rec = [], dir = r() < .5 ? -1 : 1, total = secs; for (let s = 0; s <= secs; s += step) { rec.push([start + s, la, lo, d, watts ? watts(s) : null]); const v = speed(s) * step; turn = turn * .9 + (r() - .5) * .04 * step; a += turn * .2 + dir * 6.28 * step / total; la += Math.cos(a) * v / 111195; lo += Math.sin(a) * v / 111195 / Math.cos(la * Math.PI / 180); d += v; } return rec; }

export function make(dir, name) {
  const V = VARIANTS[name]; if (!V) throw new Error('variante desconocida: ' + name);
  const r = rng(name.length * 977 + 11), es = V.lang === 'es', rows = [], truth = { named: 0 }; fs.mkdirSync(path.join(dir, 'activities'), { recursive: true });
  const TYPE = es ? { swim: 'Natación', bike: 'Bicicleta', run: 'Carrera', gym: 'Entrenamiento con pesas', walk: 'Caminata', virtual: 'Bicicleta virtual' } : { swim: 'Swim', bike: 'Ride', run: 'Run', gym: 'Weight Training', walk: 'Walk', virtual: 'Virtual Ride' };
  const auto = (s, h) => es ? `${{ swim: 'Natación', bike: 'Bicicleta', run: 'Carrera', gym: 'Entrenamiento con pesas', walk: 'Caminata', virtual: 'Bicicleta' }[s]} ${h < 12 ? 'por la mañana' : h < 20 ? 'por la tarde' : 'por la noche'}` : `${h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening'} ${{ swim: 'Swim', bike: 'Ride', run: 'Run', gym: 'Weight Training', walk: 'Walk', virtual: 'Ride' }[s]}`;
  let id = 1000; const today = Date.now() / 1000;
  function push(s, start, { secs, dist, elev = 0, title, tag = '', watts, pool, speed, idle = 60, hour = 12, step = 2, spike, corrupt, elapsed }) {
    const n = ++id, ty = s === 'virtual' ? 'bike' : s; let file = '';
    if (!V.noFiles && s !== 'gym') { const pw = watts || (ty === 'bike' ? () => 150 : null), sp = speed || (() => dist / secs); let rec = s === 'swim' ? [[start, null, null, 0, null], [start + secs, null, null, dist, null]] : track(r, start, secs, sp, pw, step);
      if (s === 'virtual') rec = rec.map(x => [x[0], null, null, x[3], x[4]]); if (spike) rec.forEach((x, i) => { if (i > rec.length / 2) x[3] += 3000; }); if (s !== 'swim') dist = rec[rec.length - 1][3] - (spike ? 3000 : 0);
      file = `activities/${n}.${V.gpx ? 'gpx' : 'fit'}.gz`; fs.writeFileSync(path.join(dir, file), corrupt ? Buffer.from('roto') : zlib.gzipSync(V.gpx ? gpx({ rec }) : fit({ start, pool, rec }))); }
    if (title) truth.named += new Date(start * 1000).getUTCFullYear() === 2026 ? 1 : 0;
    rows.push({ n, start, s, title: title ?? auto(s, hour), el: elapsed || secs + idle, mv: secs, dist, elev, kcal: Math.round(secs / 3600 * 540), file, watts: ty === 'bike' ? 150 : '', pool: pool && es ? pool : '', tag });
  }
  for (const y of V.years) {
    const prob = { 2024: .42, 2025: .46, 2026: .56 }[y], last = V.years.at(-1) === y;
    for (let d = y === 2026 && V.from ? V.from : 2; d <= 365; d++) {
      const dow = new Date(Date.UTC(y, 0, d)).getUTCDay(), we = dow === 0 || dow === 6, rest = last && d >= 210 && d <= 223; // dos semanas largas en blanco en verano
      const streak = last && d >= 62 && d <= 80; // racha: 19 días, del 3 al 21 de marzo
      if (rest || (last && (d === 61 || d === 81)) || (!streak && r() > prob)) continue;
      for (let k = 0; k < (r() < .15 ? 2 : 1); k++) { const s = V.sports[Math.floor(r() * V.sports.length)], h = k ? 19 : r() < .5 ? 7 : 18, start = utc(y, d, h, Math.floor(r() * 50)); if (start + 9000 > today) continue;
        if (s === 'swim') push(s, start, { secs: 2100 + Math.round(r() * 1200), dist: 50 * Math.round(28 + r() * 24), pool: 25, hour: h });
        if (s === 'bike') { const indoor = r() < .12; push(indoor ? 'virtual' : s, start, { secs: Math.round((we ? 9000 : 4200) * (.8 + r() * .5)), dist: 0, speed: () => 7.4, elev: indoor ? 0 : 500, hour: h, idle: 420, step: 4 }); }
        if (s === 'run') push(s, start, { secs: 2400 + Math.round(r() * 1500), dist: 0, speed: () => 2.9, elev: 70, hour: h, title: r() < .1 ? ['Series que duelen', 'Con la abuela en bici 🚲', 'Lluvia y barro'][Math.floor(r() * 3)] : undefined, spike: r() < .04, corrupt: V.races && last && d > 300 && !truth.bad && (truth.bad = true) });
        if (s === 'gym') push(s, start, { secs: 3000, dist: 0, hour: h }); if (s === 'walk') push(s, start, { secs: 4000, dist: 0, speed: () => 1.3, elev: 90, hour: h, step: 6 }); }
    }
  }
  /* marcas plantadas: 1 km exacto a un ritmo conocido y 20 min a vatios conocidos */
  const has = s => V.sports.includes(s), km = (y, doy, t) => push('run', utc(y, doy, 7, 5), { secs: 1800, dist: 0, step: 1, elev: 20, hour: 7, speed: s => s >= 600 && s < 600 + t ? 1000 / t : 2.8 });
  if (has('run') && !V.noFiles) { if (V.years.length > 1) km(2025, 100, 226); km(2026, 211 + 30, 221); truth.km1 = '3:41'; }
  if (has('bike')) { const pw = (y, doy, w) => push('bike', utc(y, doy, 9, 0), { secs: 5400, dist: 0, step: 1, elev: 400, hour: 9, speed: () => 8, watts: s => s >= 1200 && s < 2400 ? w : 150 }); if (V.years.length > 1) pw(2025, 120, 236); pw(2026, 250, 247); truth.w20 = '247 W'; }
  /* la más larga del año, y una actividad de madrugada el 1 de enero: en UTC es todavía el año anterior */
  if (has('bike')) { push('bike', utc(2026, 260, 8, 0), { secs: 18000, dist: 0, speed: () => 7.9, elev: 1900, hour: 8, title: 'Vuelta larga con Marta', idle: 1500, step: 5 }); truth.longest = 142.2; }
  if (V.years.length > 1) { push(V.sports.includes('run') ? 'run' : 'gym', utc(2026, 1, 0, 20), { secs: 1500, dist: 0, speed: () => 2.7, hour: 0, title: 'Primera del año' }); truth.jan1 = true; }
  if (V.races) { const R = (doy, h) => utc(2026, doy, h, 0);
    push('run', R(18, 10), { secs: 1900, dist: 0, speed: () => 4.3, title: es ? 'Cto. Provincial de Cross' : 'Cto. Provincial de Cross', step: 1 }); push('run', R(53, 9), { secs: 5538, dist: 0, speed: () => 3.81, title: 'Media Maratón de Sevilla', tag: es ? 'Carrera' : 'Race', step: 1, idle: 0 });
    push('swim', R(158, 9), { secs: 1600, dist: 1500, title: 'Triatlón Olímpico de Gijón', elapsed: 1660 }); push('bike', R(158, 9) + 1800, { secs: 4300, dist: 0, speed: () => 9.35, title: 'Triatlón Olímpico de Gijón', step: 2, elapsed: 4300 }); push('run', R(158, 9) + 6200, { secs: 2700, dist: 0, speed: () => 3.72, title: 'Triatlón Olímpico de Gijón', step: 1, elapsed: 2700 });
    push('run', R(200, 20), { secs: 2400, dist: 0, speed: () => 2.9, title: 'Series para la media' }); truth.races = 3; }
  /* CSV */
  const HE = ['ID de actividad', 'Fecha de la actividad', 'Nombre de la actividad', 'Tipo de actividad', 'Descripción de la actividad', 'Tiempo transcurrido', 'Distancia', 'Frecuencia cardiaca máxima', 'Esfuerzo Relativo', 'Desplazamiento', 'Nota privada de actividad', 'Equipamiento de la actividad', 'Nombre del archivo', 'Peso del deportista', 'Peso de la bicicleta', 'Tiempo transcurrido', 'Tiempo en movimiento', 'Distancia', 'Desnivel positivo', 'Frecuencia cardiaca promedio', 'Vatios promedio', 'Calorías', 'Largo de la piscina', 'Competición', 'Etiqueta'];
  const EN = ['Activity ID', 'Activity Date', 'Activity Name', 'Activity Type', 'Activity Description', 'Elapsed Time', 'Distance', 'Max Heart Rate', 'Relative Effort', 'Commute', 'Activity Private Note', 'Activity Gear', 'Filename', 'Athlete Weight', 'Bike Weight', 'Elapsed Time', 'Moving Time', 'Distance', 'Elevation Gain', 'Average Heart Rate', 'Average Watts', 'Calories', 'Pool Length', 'Competition', 'Tags'];
  const ME = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], z = v => String(v).padStart(2, '0');
  const date = s => { const d = new Date(s * 1000), H = d.getUTCHours(), t = `${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`; return es ? `${d.getUTCDate()} ${ME[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${H}:${t}` : `${MN[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}, ${H % 12 || 12}:${t} ${H < 12 ? 'AM' : 'PM'}`; };
  const q = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v, csv = L => L.map(x => x.map(q).join(',')).join('\n') + '\n';
  rows.sort((a, b) => a.start - b.start);
  fs.writeFileSync(path.join(dir, 'activities.csv'), csv([es ? HE : EN, ...rows.map(a => [a.n, date(a.start), a.title, TYPE[a.s], 'Texto con "comillas", comas\ny saltos', a.el, (a.dist / 1000).toFixed(2), '', '', 'false', '', '', a.file, '', '', a.el.toFixed(1), a.mv.toFixed(1), a.dist.toFixed(1), a.elev.toFixed(1), '', a.watts, a.kcal, a.pool, '', a.tag])]));
  fs.writeFileSync(path.join(dir, 'profile.csv'), csv([es ? ['ID de deportista', 'Dirección de correo', 'Nombre', 'Apellidos'] : ['Athlete ID', 'Email Address', 'First Name', 'Last Name'], ['1', 'alex@example.com', 'Alex', 'Ficticio']]));
  const kud = name === 'gimnasio' ? [] : Array.from({ length: 900 }, (_, i) => [date(utc(2026, 1 + Math.floor((i / 900) ** 1.1 * 340), i % 3 ? 21 : 9, i % 60)), 'Kudos', es ? 'Actividad' : 'Activity', i]); truth.kudos = kud.length;
  fs.writeFileSync(path.join(dir, 'reactions.csv'), csv([['Fecha de la reacción', 'Tipo de reacción', 'Tipo primario', 'ID principal'], ...kud]));
  if (V.photo) fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'foto-ficticia.png'), path.join(dir, 'profile.png'));
  const Y = rows.filter(a => { const p = {}; TZ.formatToParts(a.start * 1000).forEach(x => p[x.type] = +x.value); return p.year === 2026; });
  Object.assign(truth, { acts: Y.length, km: Math.round(Y.reduce((s, a) => s + a.dist, 0) / 1000), hours: Math.round(Y.reduce((s, a) => s + a.mv, 0) / 3600), laps: V.sports.includes('swim') ? Math.round(Y.filter(a => a.pool || (a.s === 'swim' && a.title !== 'Triatlón Olímpico de Gijón')).reduce((s, a) => s + a.dist / 25, 0)) : 0 });
  return truth;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const [out, v = 'completo'] = process.argv.slice(2); if (!out) { console.error('uso: node fake-export.mjs <carpeta> [' + Object.keys(VARIANTS).join(' | ') + ']'); process.exit(1); } console.log(make(path.resolve(out), v)); }
