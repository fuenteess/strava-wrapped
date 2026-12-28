/* Convierte el export en el objeto DATA que pinta la plantilla. Sin red y sin dependencias. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCSV, parseDate } from './source.mjs';
import { readTrack, bestRun, bestPower, cells, sample, shape } from './tracks.mjs';
import { loadPlaces, reach } from './geo.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const num = s => { s = String(s ?? '').trim(); if (!s) return NaN; if (s.includes(',')) s = s.includes('.') ? s.replace(/,/g, '') : s.replace(',', '.'); return +s; };
const n0 = v => v === v ? v : 0;
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const median = a => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const fmt = (n, d = 0) => { const s = Math.abs(n).toFixed(d).split('.'); s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (n < 0 ? '−' : '') + s.join(','); };
const dec = v => fmt(v, 1).replace(/,0$/, ''); // un decimal, sin ,0
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const cap = s => s[0].toUpperCase() + s.slice(1);
const mss = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };

/* ------------------------------------------------ activities.csv
   [campo, posición en el export, aparición, nombres en español e inglés]. Hay cabeceras repetidas:
   la primera «Distancia» depende de las unidades del usuario y la segunda va siempre en metros. */
const COLS = [
  ['id', 0, 0, 'id de actividad', 'activity id'], ['date', 1, 0, 'fecha de la actividad', 'activity date'], ['name', 2, 0, 'nombre de la actividad', 'activity name'], ['type', 3, 0, 'tipo de actividad', 'activity type'],
  ['file', 12, 0, 'nombre del archivo', 'filename'], ['elapsed', 15, 1, 'tiempo transcurrido', 'elapsed time'], ['moving', 16, 0, 'tiempo en movimiento', 'moving time'], ['dist', 17, 1, 'distancia', 'distance'],
  ['elev', 20, 0, 'desnivel positivo', 'elevation gain'], ['hr', 31, 0, 'frecuencia cardiaca promedio', 'average heart rate'], ['watts', 33, 0, 'vatios promedio', 'average watts'], ['np', 46, 0, 'potencia promedio ponderada', 'weighted average power'],
  ['kcal', 34, 0, 'calorias', 'calories'], ['pool', 87, 0, 'largo de la piscina', 'pool length'], ['race', 95, 0, 'competicion', 'competition'], ['tag', 103, 0, 'etiqueta', 'tag', 'tags'],
];
function columns(head, warn) {
  const h = head.map(norm), out = {}, known = COLS.filter(c => c.slice(3).some(n => h.includes(n))).length;
  if (known < 6 && h.length < 80) throw new Error('No reconozco las columnas de activities.csv. La skill entiende exports en español y en inglés: cambia el idioma en Strava y pide otro.');
  if (known < 6) warn('activities.csv no está ni en español ni en inglés: se lee por la posición de las columnas');
  for (const [k, pos, nth, ...names] of COLS) {
    const at = h.flatMap((x, i) => names.includes(x) ? [i] : []);
    out[k] = known < 6 ? pos : at.length ? at[Math.min(nth, at.length - 1)] : -1;
    if (k === 'dist') out.distKm = known >= 6 && at.length === 1; // exports antiguos: una sola columna, en km
  }
  return out;
}
const SPORT = t => { const s = norm(t);
  if (/\bswim|\bnata[cd]|\bnadar|\bnage|\bnatation|schwimm|nuoto|zwem|open water/.test(s)) return 'swim';
  if (/ride|bici|cicl|velo|radfahr|bike|pedal|handcycle/.test(s)) return 'bike';
  if (/\brun|carrera|correr|course a pied|lauf|corsa|corrida/.test(s)) return 'run';
  if (/walk|hike|camina|senderis|excurs|marcha|wander|randonn/.test(s)) return 'walk';
  if (/weight|pesas|fuerza|crossfit|workout|entrenamiento|yoga|pilates|hiit|gym|strength/.test(s)) return 'gym';
  return 'other'; };
/* títulos que pone Strava solo: «Carrera de mañana», «Bicicleta por la tarde», «Morning Run», «Zwift - ...» */
const AUTO = t => { const s = norm(t); if (!s) return true; if (/^(zwift|rouvy|mywhoosh|trainerroad|wahoo|garmin|peloton)\b/.test(s)) return true;
  if (s.split(/\s+/).length <= 9 && SPORT(s) !== 'other' && /\b(manana|mediodia|tarde|noche|almuerzo|comer|comida|madrugada)$|(matutin|vespertin|nocturn)[ao]$/.test(s)) return true;
  return /^(early )?(morning|lunch|afternoon|evening|night|midday)\b/.test(s) && s.split(/\s+/).length <= 5; };

/* ------------------------------------------------ carreras con dorsal */
const RACE_TAG = /\brace\b|carrera|competici|competition/i;
const RACE_STRONG = /\bcto\b|campeonato|championship|carrera popular|\btriat|\bduatl|\bacuatl|\baquatl|media marat|\bmarat[o]n|\bmarathon|san silvestre|gran fondo|\bironman\b|\bhyrox\b|\bcross de\b|\btrofeo\b|\btravesia\b|\blegua\b/;
const RACE_WEAK = /\bprueba\b|\bcarrera\b|\brace\b|\bmedia\b|\bcross\b|\b(5|10|15|21|42)\s?k\b/;
const RACE_NOT = /entren|series|\btest\b|previa|rodaje|calent|warm|\bcool|recon|suave|activaci|vuelta a la calma|ritmo|tecnica|simulacro|\bz2\b|training|easy|tirada|prepar|post\b/;

/* el top % solo lleva decimales por debajo del 1 % */
export const roundTop = p => p < 1 ? Math.max(.1, Math.round(p * 10) / 10) : Math.round(p);

export function analyze(src, opt = {}) {
  const warnings = [], warn = m => warnings.push(m), log = opt.log || (() => {});
  const rows = parseCSV(src.read('activities.csv')); if (rows.length < 2) throw new Error('activities.csv está vacío: no hay actividades.');
  const c = columns(rows[0], warn), cell = (r, k) => c[k] >= 0 ? r[c[k]] : '';
  let acts = rows.slice(1).map(r => { const elapsed = n0(num(cell(r, 'elapsed'))), mv = n0(num(cell(r, 'moving'))), type = cell(r, 'type') || '';
    return { utc: parseDate(cell(r, 'date')), name: (cell(r, 'name') || '').trim(), type, sport: SPORT(type), virtual: /virtual|indoor|rodillo/i.test(type), file: cell(r, 'file') || '', elapsed, moving: mv > 0 ? mv : elapsed, dist: n0(num(cell(r, 'dist'))) * (c.distKm ? 1000 : 1), elev: Math.max(0, n0(num(cell(r, 'elev')))), kcal: n0(num(cell(r, 'kcal'))),
      hr: num(cell(r, 'hr')) > 0, watts: num(cell(r, 'np')) > 0 || num(cell(r, 'watts')) > 0, pool: num(cell(r, 'pool')), tag: RACE_TAG.test(cell(r, 'tag') || '') || /^(1|1\.0|true|si|sí|yes)$/i.test((cell(r, 'race') || '').trim()) }; });
  const bad = acts.filter(a => a.utc !== a.utc).length; if (bad) warn(`${bad} actividades con la fecha ilegible, descartadas`);
  acts = acts.filter(a => a.utc === a.utc).sort((a, b) => a.utc - b.utc); if (!acts.length) throw new Error('No he podido leer ninguna fecha de activities.csv.');

  /* --------- recorridos: todos los de carrera y bici (historial de marcas) y los de piscina de los últimos años */
  const places = loadPlaces(path.join(HERE, '../assets/lugares.bin.gz')); let broken = 0, done = 0; const seen = new Set(), withFile = acts.filter(a => a.file && (a.sport === 'run' || a.sport === 'bike' || (a.sport === 'swim' && !(a.pool > 0))));
  for (const a of withFile) {
    if (++done % 100 === 0) log(`  ${done} de ${withFile.length} recorridos`);
    const buf = src.read(a.file); if (!buf) { broken++; continue; }
    let tr; try { tr = readTrack(a.file, buf); } catch { broken++; continue; }
    if (tr.start === tr.start && Math.abs(tr.start * 1000 - a.utc) < 26 * 36e5) a.start = tr.start * 1000;
    if (a.sport === 'swim') { if (tr.pool > 0) a.pool = tr.pool; continue; }
    if (a.sport === 'bike') a.power = bestPower(tr, [300, 600, 1200]);
    if (!tr.gps || a.virtual) continue;
    const i = tr.lat.findIndex(v => v === v); a.at = [tr.lat[i], tr.lon[i]]; a.zone = places.zone(...a.at);
    // más de 21 km/h de media: es una bici guardada como carrera
    if (a.sport === 'run' && a.dist / Math.max(1, a.moving) < 5.9) a.runs = bestRun(tr, [1000, 2000, 5000, 10000, 21097.5]);
    const cs = cells(tr); let fresh = 0; for (const k of cs) if (!seen.has(k)) fresh++; for (const k of cs) seen.add(k); a.fresh = cs.size ? fresh / cs.size : 0;
    a.shape = shape(tr); a.towns = new Set(sample(tr, 700).map(p => places.town(...p)).filter(k => k !== null));
  }
  if (broken) warn(`${broken} de ${withFile.length} recorridos no se han podido leer (faltan o están dañados)`);

  /* --------- hora local. El CSV va en UTC; si no coincide con los archivos, se corrige */
  const off = median(acts.filter(a => a.start).map(a => Math.round((a.utc - a.start) / 9e5) * 9e5)) || 0; if (off) warn('Las fechas del CSV no están en UTC: se usa la hora de los archivos');
  const count = {}; acts.forEach(a => { if (a.zone) count[a.zone] = (count[a.zone] || 0) + 1; });
  const home = opt.tz || Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!opt.tz && !Object.keys(count).length) warn(`Sin GPS para saber la zona horaria: se usa la de este equipo (${home}). Cámbiala con --tz`);
  const dtf = {}; const local = (ms, z) => { const f = dtf[z] ||= new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric' }), p = {}; f.formatToParts(ms).forEach(x => p[x.type] = +x.value); return { y: p.year, m: p.month - 1, d: p.day, h: p.hour }; };
  const known = acts.filter(a => a.zone); let j = 0; // sin GPS: la zona de la salida con GPS más próxima, si es de esa misma semana
  acts.forEach(a => { a.start ??= a.utc - off; while (j < known.length - 1 && Math.abs(known[j + 1].utc - a.utc) <= Math.abs(known[j].utc - a.utc)) j++; const z = a.zone || (known[j] && Math.abs(known[j].utc - a.utc) < 4 * 864e5 && !opt.tz ? known[j].zone : home); Object.assign(a, local(a.start, z)); a.day = Date.UTC(a.y, a.m, a.d) / 864e5; });

  const last = acts[acts.length - 1], years = [...new Set(acts.map(a => a.y))].sort();
  const Y = opt.year || (last.m === 0 && years.includes(last.y - 1) ? last.y - 1 : last.y), A = acts.filter(a => a.y === Y);
  if (A.length < 5) throw new Error(`Solo hay ${A.length} actividades en ${Y}. Años con datos: ${years.join(', ')}. Elige otro con --year.`);
  const d0 = Date.UTC(Y, 0, 1) / 864e5, nDays = Date.UTC(Y + 1, 0, 1) / 864e5 - d0;
  // último día con datos posibles: el del export, si es de ese mismo año
  const mt = src.mtime('activities.csv'), made = Math.min(Date.now(), mt ? +mt : Date.now()) / 864e5, end = Math.min(nDays - 1, Math.max(Math.floor(made) - d0, Math.max(...A.map(a => a.day)) - d0));
  if (end < nDays - 32) warn(`El export solo llega hasta el ${new Date((d0 + end) * 864e5).toISOString().slice(0, 10)}: el año está a medias y las comparaciones salen perjudicadas`);
  const of = (L, s) => L.filter(a => a.sport === s), km = L => sum(L, a => a.dist) / 1000, hrs = L => sum(L, a => a.moving) / 3600;
  const totals = L => ({ days: new Set(L.map(a => a.day)).size, km: Math.round(km(L)), hours: Math.round(hrs(L)), elev: Math.round(sum(L, a => a.elev)), acts: L.length, kcal: Math.round(sum(L, a => a.kcal)) });
  const T = totals(A), H = hrs(A), P = acts.filter(a => a.y === Y - 1), swim = of(A, 'swim'), bk = of(A, 'bike'), run = of(A, 'run');

  /* --------- calendario, semanas (de lunes a domingo, según ISO) y racha */
  const days = Array.from({ length: nDays }, () => [0, 0]); A.forEach(a => { const q = days[a.day - d0]; q[0] += a.moving / 3600; q[1]++; });
  const week = i => Math.floor((d0 + i + 3) / 7), wk = {}; // el 1-1-1970 fue jueves
  for (let i = 0; i <= end; i++) { const w = week(i), th = w * 7 - d0; if (th < 0 || th >= nDays) continue; wk[w] ||= [0, 0]; wk[w][0]++; if (days[i][1]) wk[w][1] = 1; }
  let W = Object.values(wk).map(w => w[1]); const lastW = Object.values(wk).at(-1); if (lastW && lastW[0] < 7 && !lastW[1] && end < nDays - 1) W = W.slice(0, -1); // semana en curso, aún sin entrenar
  let best = [0, 0], s0 = -1; days.forEach((d, i) => { if (!d[1]) { s0 = -1; return; } if (s0 < 0) s0 = i; if (i - s0 + 1 > best[1] - best[0]) best = [s0, i + 1]; });
  const dm = i => { const d = new Date((d0 + i) * 864e5); return [d.getUTCDate(), d.getUTCMonth()]; }, [a1, m1] = dm(best[0]), [a2, m2] = dm(best[1] - 1);
  const calendar = { days: days.map(d => [+d[0].toFixed(2), d[1]]), end, streak: [best[0], best[1] - 1], blank: W.flatMap((w, i) => w ? [] : [i]) };
  const weeks = { active: sum(W), total: W.length }, streak = { days: best[1] - best[0], label: a1 === a2 && m1 === m2 ? `el ${a1} de ${MESES[m1]}` : m1 === m2 ? `del ${a1} al ${a2} de ${MESES[m1]}` : `del ${a1} de ${MESES[m1]} al ${a2} de ${MESES[m2]}` };

  /* --------- quiz */
  const h = Math.max(1, T.hours), pick = (Y * 7 + T.acts) % 3, step = Math.max(3, h * .24), opts = [0, 1, 2].map(i => Math.max(1, Math.round(h + (i - pick) * step * (i > pick ? 1.2 : .95)))); opts[pick] = h;
  const hd = Math.round(h / 12) / 2, quiz = { options: opts, answer: pick, msg: h < 30 ? 'Más de lo que dura cualquier serie.' : `Son ${hd === 1 ? 'un día seguido' : hd === 1.5 ? 'un día y medio seguidos' : `${Math.floor(hd)} días${hd % 1 ? ' y medio' : ''} seguidos`}, noches incluidas.` };
  if (new Set(opts).size < 3) quiz.options = [h, h + 4, h + 9], quiz.answer = 0;

  /* --------- rutas */
  const R = A.filter(a => a.shape); let routes = null;
  if (R.length >= 5) { const big = Math.max(...R.map(a => a.shape.ext)), li = R.reduce((b, a, i) => a.dist > R[b].dist ? i : b, 0), tw = new Set(R.flatMap(a => [...a.towns]));
    routes = { n: R.length, longest: li, longestKm: +(R[li].dist / 1000).toFixed(1), km: Math.round(km(R)), towns: tw.size, newPct: pct(R.filter(a => a.fresh >= .5).length, R.length), shapes: R.map(a => ({ s: +Math.max(.12, (a.shape.ext / big) ** .6).toFixed(2), p: a.shape.p })) }; }

  /* --------- deportes: hasta cuatro franjas; km si los hay, si no, horas */
  const NAMES = { swim: ['Natación', 'sesión', 'sesiones'], bike: ['Bici', 'salida', 'salidas'], run: ['Carrera', 'rodaje', 'rodajes'], walk: ['Caminar', 'caminata', 'caminatas'], gym: ['Fuerza y gimnasio', 'sesión', 'sesiones'], other: ['Otros deportes', 'sesión', 'sesiones'] };
  const all = Object.keys(NAMES).map(k => ({ k, L: of(A, k) })).filter(s => s.L.length && hrs(s.L) > 0), show = [...all].sort((a, b) => hrs(b.L) - hrs(a.L)).filter((s, i) => i < 1 || hrs(s.L) / H >= .015).slice(0, 4);
  const sports = all.filter(s => show.includes(s)).map(({ k, L }) => { const d = Math.round(km(L)), t = hrs(L), byKm = k !== 'gym' && d > 0, [name, one, many] = NAMES[k]; return { k, name, km: d, v: byKm ? d : Math.round(t), u: byKm ? 'km' : 'h', sub: `${byKm ? fmt(t) + ' h · ' : ''}${fmt(L.length)} ${L.length === 1 ? one : many}`, share: +(t / H).toFixed(3) }; });
  const kS = km(swim), kB = km(bk), kR = km(run), iron = Math.floor(Math.min(kS / 3.8, kB / 180, kR / 42.195)); let sums;
  if (iron >= 1) { const [who, x] = [['nadando', kS / 3.8], ['en bici', kB / 180], ['corriendo', kR / 42.195]].sort((a, b) => b[1] - a[1])[0], extra = Math.floor(x) - iron; sums = { big: iron === 1 ? 'Es 1 Ironman' : `Son ${iron} Ironman`, note: extra > 0 ? `Y ${who} te sobra para ${extra === 1 ? 'otro' : `otros ${extra}`}.` : 'Repartidos en todo el año, eso sí.' }; }
  else { const main = show[0].k, q = (n, one, many, note) => ({ big: n === 1 ? `Es 1 ${one}` : `Son ${fmt(n)} ${many}`, note });
    sums = main === 'bike' && kB >= 160 ? q(Math.floor(kB / 160), 'etapa del Tour', 'etapas del Tour', 'Contando unos 160 km por etapa.') : main === 'run' && kR >= 42.195 ? q(Math.floor(kR / 42.195), 'maratón', 'maratones', 'Uno detrás de otro.') : main === 'swim' && kS >= 5 ? q(Math.floor(kS / 5), 'travesía', 'travesías', 'De 5 km cada una.') : q(Math.max(1, Math.floor(H / 1.5)), 'partido', 'partidos', 'De fútbol, sin contar el descanso.'); }

  /* --------- desnivel y equivalencias */
  const mt0 = [['EVEREST', 'Everest', 8848.86], ['TEIDE', 'Teides', 3715], ['TORRE EIFFEL', 'Eiffel', 330]].find(m => T.elev >= m[2]), climb = mt0 ? { v: +(T.elev / mt0[2]).toFixed(1), name: mt0[0], short: mt0[1] } : null;
  const homeAt = R.length ? [median(R.map(a => a.at[0])), median(R.map(a => a.at[1]))] : null, wheels = kB >= kR ? [kB, 'en bici'] : [kR, 'corriendo'], city = homeAt && reach(homeAt, wheels[0]), equiv = [], mar = kR / 42.195;
  if (T.kcal > 2000) equiv.push({ icon: 'pizza', v: `${fmt(T.kcal / 920)} pizzas`, k: 'quemadas' });
  if (city) equiv.push({ icon: 'city', v: `Hasta ${city}`, k: `con tus ${fmt(wheels[0])} km ${wheels[1]}` });
  if (kS >= 14.4) equiv.push({ icon: 'swim', v: Math.floor(kS / 14.4) === 1 ? '1 vez' : `${Math.floor(kS / 14.4)} veces`, k: 'el Estrecho de Gibraltar' });
  if (mar >= 1 && !/marat/.test(sums.big)) equiv.push({ icon: 'run', v: mar < 1.05 ? '1 maratón' : `${dec(mar)} maratones`, k: 'corriendo' });
  if (equiv.length < 4 && T.km >= 390) equiv.push({ icon: 'walk', v: `${dec(T.km / 780)} ${T.km / 780 >= .95 && T.km / 780 < 1.05 ? 'Camino' : 'Caminos'}`, k: 'de Santiago enteros' });
  if (equiv.length < 4 && H >= 3 && !/partido/.test(sums.big)) equiv.push({ icon: 'other', v: `${fmt(H / 1.5)} partidos`, k: 'de fútbol, en tiempo' });

  /* --------- piscina */
  const PL = swim.filter(a => a.pool >= 10 && a.pool <= 100 && a.dist > 0), laps = Math.round(sum(PL, a => a.dist / a.pool)); let pool = null;
  if (laps >= 40) { const len = {}; PL.forEach(a => { const k = Math.round(a.pool * 10) / 10; len[k] = (len[k] || 0) + 1; }); const d = sum(PL, a => a.dist);
    pool = { laps, km: Math.round(d / 1000), hours: Math.round(hrs(PL)), len: dec(+Object.entries(len).sort((a, b) => b[1] - a[1])[0][0]), sessions: PL.length, avg: `${dec(d / PL.length / 1000)} km`, pace: mss(sum(PL, a => a.moving) / d * 100) }; }

  /* --------- marcas: la mejor del año frente a todo el historial anterior */
  const effort = (get, k, up, label) => { let L = acts.flatMap(a => { const v = get(a)?.[k]; return v ? [{ v, y: a.y, a }] : []; }).sort((a, b) => up ? b.v - a.v : a.v - b.v);
    const jump = () => up ? L[1].v / L[0].v : L[0].v / L[1].v; // 1 = igual que la segunda
    while (L.length >= 5 && jump() < .56) { warn(`${label}: descartada una marca imposible del ${L[0].a.d}/${L[0].a.m + 1}/${L[0].y}`); L.shift(); }
    if (L.length >= 5 && jump() < .8 && L[0].y === Y) warn(`${label}: la marca del ${L[0].a.d}/${L[0].a.m + 1} es mucho mejor que todas las demás. Puede ser buena o un fallo del aparato: conviene preguntar`);
    L = L.filter(e => e.y <= Y); const now = L.find(e => e.y === Y), old = L.find(e => e.y < Y); if (!now) return null; const rank = L.indexOf(now) + 1; return { v: now.v, old, rank, pr: !!old && rank === 1 }; };
  const gap = s => { s = Math.max(1, Math.round(s)); return s < 60 ? `${s} s` : mss(s); };
  const runRow = (m, label) => { const e = effort(a => a.runs, m, false, label); return e && [label, mss(e.v), !e.old ? 'la primera que guardas' : e.pr ? `−${gap(e.old.v - e.v)} vs. ${e.old.y}` : `a ${gap(e.v - e.old.v)} de tu récord`, !e.old ? 'marca del año' : e.pr ? 'tu mejor marca' : `tu ${e.rank}.ª mejor marca`, e.pr]; };
  const powRow = (s, label) => { const e = effort(a => a.power, s, true, label); return e && [label, `${Math.round(e.v)} W`, !e.old ? 'la primera que guardas' : e.pr ? `+${Math.max(1, Math.round(e.v - e.old.v))} W vs. ${e.old.y}` : `a ${Math.max(1, Math.round(e.old.v - e.v))} W de tu récord`, !e.old ? 'marca del año' : e.pr ? 'tu mejor marca' : `tu ${e.rank}.ª mejor marca`, e.pr]; };
  const runRows = [[1000, '1 KM'], [2000, '2 KM'], [5000, '5 KM']].map(x => runRow(...x)).filter(Boolean), power = [[300, '5 MIN'], [600, '10 MIN'], [1200, '20 MIN']].map(x => powRow(...x)).filter(Boolean), long = power.length ? [] : [[10000, '10 KM'], [21097.5, '21 KM']].map(x => runRow(...x)).filter(Boolean);
  const records = runRows.length || power.length ? { run: runRows, power, long } : null;

  /* --------- reloj */
  const hrsN = Array(24).fill(0), wd = Array(7).fill(0); A.forEach(a => { hrsN[a.h]++; wd[(a.day + 3) % 7]++; });
  const span = (a, b) => pct(sum(hrsN.slice(a, b + 1)), A.length), win = { a: span(4, 8), b: span(12, 14), c: span(16, 19), d: span(20, 23) + span(0, 3) }, need = { a: 35, b: 30, c: 38, d: 35 };
  const ck = Object.keys(win).filter(k => win[k] >= need[k]).sort((a, b) => win[b] / need[b] - win[a] / need[a])[0] || 'e', hot = { a: [4, 8], b: [12, 14], c: [16, 19], d: [20, 23], e: [-1, -1] }[ck];
  const clock = { k: ck, hrs: hrsN, wd, hot, day: ck === 'e' ? -1 : wd.indexOf(Math.max(...wd)) };
  if (ck !== 'e') { let p = hot[0]; for (let i = hot[0]; i <= hot[1]; i++) if (hrsN[i] > hrsN[p]) p = i; clock.peak = `${p}:00`; }
  if (ck === 'a') clock.desc = `Dios le ayuda. El ${win.a} % de tus entrenos empieza antes de las 9:00.`;
  if (ck === 'd') clock.desc = `El ${win.d} % de tus entrenos empieza cuando otros ya están cenando.`;

  /* --------- race days: un dorsal por día */
  const paceOf = L => median(L.filter(a => a.dist > 0).map(a => a.dist / a.moving)), pace = { run: paceOf(run), bike: paceOf(bk.filter(a => !a.virtual)), swim: paceOf(swim) }, NEAR = { swim: [.4, .75, 1.5, 1.9, 3.8, 10], bike: [20, 40, 90, 180], run: [5, 10, 21.1, 42.2] };
  const isRace = a => { if (a.tag) return true; const s = norm(a.name); if (AUTO(a.name) || RACE_NOT.test(s) || a.virtual || !['run', 'bike', 'swim'].includes(a.sport)) return false; const v = a.dist / Math.max(1, a.moving) / pace[a.sport]; return RACE_STRONG.test(s) ? v >= 1 : RACE_WEAK.test(s) && v >= 1.08; };
  const byDay = {}; A.filter(isRace).forEach(a => (byDay[a.day] ||= []).push(a));
  const legKm = (a, tri) => { const d = a.dist / 1000, near = NEAR[a.sport]?.find(x => Math.abs(d - x) / x <= (tri ? .08 : .025)); return near ? dec(near) : dec(d); };
  const raceList = Object.values(byDay).map(L => { L.sort((a, b) => a.start - b.start); const kinds = new Set(L.map(a => a.sport)), tri = kinds.size > 1 && L.length <= 6, main = [...L].sort((a, b) => b.elapsed - a.elapsed)[0], titled = [...L].filter(a => !AUTO(a.name)).sort((a, b) => b.elapsed - a.elapsed)[0], z = L[L.length - 1], whole = (z.start - L[0].start) / 1000 + z.elapsed, parts = sum(L, a => a.elapsed);
    const name = (titled?.name || (tri ? 'Triatlón' : main.name)).replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '').replace(/\s+/g, ' ').trim() || 'Día de carrera';
    return { date: `${main.d} ${MESES[main.m].slice(0, 3)}`, name, kind: tri ? `${L.map(a => legKm(a, true)).join(' + ')} km` : main.dist > 0 ? `${legKm(main)} km` : NAMES[main.sport][0], time: mss(tri ? (whole < parts * 1.25 ? whole : parts) : main.elapsed), w: (titled ? 1e6 : 0) + (tri ? parts : main.elapsed), day: main.day }; });
  const races = [...raceList].sort((a, b) => b.w - a.w).slice(0, 3).sort((a, b) => a.day - b.day).map(({ w, day, ...r }) => r);

  /* --------- títulos */
  const auto = A.filter(a => AUTO(a.name)), named = A.filter(a => !AUTO(a.name)), group = L => { const m = new Map(); L.forEach(a => { const k = norm(a.name), e = m.get(k) || [a.name || 'Sin título', 0]; e[1]++; m.set(k, e); }); return [...m.values()].sort((a, b) => b[1] - a[1]); };
  const cands = group(named).map(x => x[0]).filter(t => t.length >= 4 && t.length <= 32), nice = [...cands].sort((a, b) => Math.abs(a.length - 16) - Math.abs(b.length - 16)).slice(0, 3);
  const titles = A.length >= 10 ? { auto: auto.length, total: A.length, named: named.length, top: group(auto).slice(0, 5), examples: nice } : null;

  /* --------- kudos dados (el export no trae los recibidos) */
  let kudos = null; const re = parseCSV(src.read('reactions.csv')).slice(1).filter(r => /kudo/i.test(r[1] || '')).map(r => parseDate(r[0])).filter(t => t === t).map(t => local(t, home)).filter(d => d.y === Y);
  if (re.length >= 12) { const mo = Array(12).fill(0), ho = Array(24).fill(0); re.forEach(d => { mo[d.m]++; ho[d.h]++; }); const m = mo.indexOf(Math.max(...mo)), per = re.length / (end + 1), every = Math.round(1 / per);
    kudos = { given: re.length, perDay: per > 1 ? `kudos repartidos, más de ${Math.floor(per)} al día` : every <= 1 ? 'kudos repartidos, casi uno al día' : `kudos repartidos, uno cada ${every} días`, month: cap(MESES[m]), monthN: mo[m], hour: `${ho.indexOf(Math.max(...ho))}:00` }; }

  /* --------- este año contra los anteriores */
  const yr = y => { const L = acts.filter(a => a.y === y), t = totals(L); return { year: y, km: t.km, hours: t.hours, elev: t.elev, swim: Math.round(km(of(L, 'swim'))), bike: Math.round(km(of(L, 'bike'))), run: Math.round(km(of(L, 'run'))), days: t.days }; };
  const olds = years.filter(y => y < Y).map(yr).filter(o => o.hours >= 5), vs = olds.length ? { best: olds.reduce((a, b) => b.hours > a.hours ? b : a), prev: olds.find(o => o.year === Y - 1) || null } : null;

  /* --------- top %: ver references/calculos.md */
  const cdf = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const share = (1 - cdf((Math.log(Math.max(1, H)) - 3.72) / 1.15)) * 100, perW = H / Math.max(1, (end + 1) / 7), top = share <= 50 ? { pct: roundTop(share), text: perW >= 1 ? `Te salen ${dec(perW)} horas a la semana de media.` : 'Y sin entrenar ni una hora a la semana de media.' } : null;

  /* --------- personalidad: puntos de 0 a 1 y pico; gana la más alta y las tres siguientes son rasgos */
  const out = [...run, ...bk].filter(a => !a.virtual && a.dist > 0), mkm = sum(out, a => a.elev) / Math.max(1, km(out)), lg3 = A.filter(a => a.moving >= 10800), we = pct(sum(A.filter(a => (a.day + 3) % 7 >= 5), a => a.moving), sum(A, a => a.moving)), rb = [...run, ...bk], wp = pct(bk.filter(a => a.watts).length, bk.length), hp = pct(rb.filter(a => a.hr).length, rb.length), medM = Math.round(median(A.map(a => a.moving)) / 60), idle = Math.round(sum(out, a => Math.min(6 * 3600, Math.max(0, a.elapsed - a.moving))) / 3600), vk = Math.round(km(bk.filter(a => a.virtual))), sh = L => hrs(L) / H, tri3 = Math.min(sh(swim), sh(bk), sh(run)), bigKm = Math.round(Math.max(0, ...lg3.map(a => a.dist)) / 1000), nr = raceList.length;
  const reg = weeks.active / Math.max(1, weeks.total), useW = wp >= 50 && bk.length >= 10, S = {
    a: [tri3 >= .08 ? Math.min(1.3, tri3 / .17) : 0, { badge: '3 de 3', why: 'Repartes entre agua, bici y carrera' }],
    b: [sh(swim) >= .4 ? sh(swim) / .55 : 0, { badge: `${Math.round(sh(swim) * 100)} % agua`, why: `El ${Math.round(sh(swim) * 100)} % de tus horas, en el agua` }],
    c: [km(out) >= 150 ? mkm / 13 : 0, { badge: `${Math.round(mkm)} m/km`, why: `${Math.round(mkm)} m de desnivel por cada km`, desc: `Ves un llano y te aburres. Te salen ${Math.round(mkm)} metros de desnivel por kilómetro.` }],
    d: [lg3.length >= 3 && bigKm >= 15 ? lg3.length / 14 : 0, { badge: `${lg3.length} × 3 h`, why: `${lg3.length} salidas de más de 3 horas`, desc: `Saliste a por el pan y volviste con ${bigKm} km.` }],
    e: [weeks.total >= 12 && T.days >= 60 ? reg ** 5 * .92 : 0, { badge: `${weeks.active}/${weeks.total}`, why: `${weeks.active} de ${weeks.total} semanas entrenando`, desc: `${weeks.active} semanas de ${weeks.total}. Tu entrenador está orgulloso.` }],
    f: [we >= 36 ? (we - 30) / 22 : 0, { badge: 'S + D', why: `El ${we} % de tus horas, en finde` }],
    g: [nr >= 2 ? nr / 8 : 0, { badge: `${nr} dorsales`, why: `${nr} dorsales este año` }],
    h: [useW ? wp / 100 * .72 : rb.length >= 15 && hp >= 50 ? hp / 100 * .5 : 0, { badge: useW ? `${wp} % con W` : `${hp} % con pulso`, why: useW ? `El ${wp} % de tus salidas en bici, con vatios` : `El ${hp} % de tus salidas, con pulsómetro` }],
    i: [routes && routes.n >= 15 && routes.newPct >= 15 ? routes.newPct / 45 : 0, { badge: `${routes?.newPct} % nuevas`, why: `El ${routes?.newPct} % de tus rutas, nuevas` }],
    j: [medM <= 42 && A.length >= 20 ? (50 - medM) / 20 : 0, { badge: `${medM} min`, why: `${medM} minutos, tu sesión típica`, desc: medM <= 32 ? null : 'Sesiones cortas y a tope. Antes de que te echen de menos ya estás en la ducha.' }],
    k: [idle >= 8 ? idle / 45 : 0, { badge: `+${idle} h`, why: `${idle} h parado sin pausar el reloj` }],
    l: [vk >= 100 ? vk / 1000 : 0, { badge: `${fmt(vk)} km`, why: `${fmt(vk)} km de rodillo`, desc: vk >= 1000 ? 'Más de mil kilómetros sin salir del salón.' : `${fmt(vk)} kilómetros sin salir del salón.` }] };
  const order = Object.keys(S).filter(k => S[k][0] > 0).sort((a, b) => S[b][0] - S[a][0]); if (!order.length) order.push('f');
  const personality = order[0], traits = order.slice(1, 4), pers = {}; order.forEach(k => { pers[k] = Object.fromEntries(Object.entries(S[k][1]).filter(([, v]) => v)); });

  /* --------- carta final: una marca de carrera y otra de potencia, mejor si son récord; si no hay, otros hitos */
  const star = L => L.findLast(r => r[4]) || L[L.length - 1], fav = [star([...runRows, ...long]), star(power)].filter(Boolean).map(r => [r[0], r[1]]), extra = [routes && ['MÁS LARGA', `${dec(routes.longestKm)} km`], ['SEGUIDOS', `${streak.days} ${streak.days === 1 ? 'día' : 'días'}`], Math.max(...A.map(a => a.moving)) >= 7200 && ['DE UNA SENTADA', `${dec(Math.max(...A.map(a => a.moving)) / 3600)} h`]].filter(Boolean), bestOf = [...fav, ...extra].slice(0, 2);

  /* --------- perfil */
  const pr = parseCSV(src.read('profile.csv')), ph = (pr[0] || []).map(norm), nm = pr[1]?.[['nombre', 'first name'].map(n => ph.indexOf(n)).find(i => i >= 0) ?? 2]?.trim(), name = opt.name || nm || 'Deportista', user = opt.user || name;
  if (!opt.user) warn('Sin --user: la cinta y la carta usan el nombre del perfil. El export no trae el nombre de usuario');
  const pf = src.names.find(n => /^profile\.(jpe?g|png|webp)$/i.test(n)), pb = pf && src.read(pf), photo = pb && pb.length > 200 ? `data:image/${pb[0] === 0x89 ? 'png' : pb[0] === 0x52 ? 'webp' : 'jpeg'};base64,${pb.toString('base64')}` : null;

  const data = { year: Y, prevYear: Y - 1, name, user, initial: [...user][0].toUpperCase(), photo, totals: T, prev: P.length >= 5 ? totals(P) : null, calendar, weeks, streak, quiz, routes, sports, sums, climb, equiv, pool, records, clock, raceCount: nr, races, titles, kudos, vs, top, personality, traits, pers, best: bestOf, theme: 'atardecer' };
  return { data, warnings, zone: home, titleOptions: cands.slice(0, 60), raceOptions: raceList.map(({ w, day, ...r }) => r), scores: Object.fromEntries(order.map(k => [k, +S[k][0].toFixed(2)])) };
}
