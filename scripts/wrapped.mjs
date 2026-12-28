#!/usr/bin/env node
/* Crea el wrapped a partir del export de Strava.
   node wrapped.mjs <export.zip | carpeta> --user <usuario> [--year 2026] [--name Alex] [--tz Europe/Madrid] [--top 6] [--theme atardecer] [--out carpeta]
   node wrapped.mjs --data <carpeta>/datos.json [--top 6]   vuelve a montar el HTML tras editar los datos */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openExport } from './source.mjs';
import { analyze, roundTop } from './analyze.mjs';

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets');
const THEMES = ['atardecer', 'sol', 'papel', 'piscina', 'violeta', 'tinta', 'cromo'];
const args = {}, rest = []; for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) { const [k, v] = a.slice(2).split(/=(.*)/s); args[k] = v ?? (process.argv[i + 1]?.startsWith('--') ? true : process.argv[++i] ?? true); } else rest.push(a); }

const save = (file, r) => fs.writeFileSync(file, JSON.stringify(r, null, 1).replace(/"p": \[[^\]]*\]/g, m => m.replace(/\s+/g, '')).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1,$2]'));
/* --top: el puesto oficial por horas que enseña Strava sustituye a la estimación */
const official = args.top === undefined ? null : Number(String(args.top).replace(/\s*%$/, '').replace(',', '.'));
function setTop(data) { if (official !== null) data.top = { pct: roundTop(official), text: data.top?.text || 'Lo dice Strava, no nosotros.', official: true }; }

function build(data, file) {
  const font = f => `url(data:font/woff2;base64,${fs.readFileSync(path.join(ASSETS, 'fonts', f)).toString('base64')}) format('woff2')`;
  const fonts = `@font-face{font-family:"Big Shoulders Display";font-weight:900;src:${font('big-shoulders-900.woff2')}}@font-face{font-family:Inter;font-weight:500 700;src:${font('inter-500-700.woff2')}}@font-face{font-family:"DM Mono";font-weight:500;src:${font('dm-mono-500.woff2')}}`;
  const put = (h, mark, v) => { if (h.split(mark).length !== 2) throw new Error('Plantilla dañada: falta ' + mark); return h.replace(mark, () => v); };
  let html = fs.readFileSync(path.join(ASSETS, 'template.html'), 'utf8');
  html = put(html, '/*__FONTS__*/', fonts); html = put(html, '__TITLE__', `Wrapped ${data.year} · ${data.user.replace(/[<>&]/g, '')}`);
  html = put(html, '/*__DATA__*/null', JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'));
  fs.writeFileSync(file, html);
}
try {
  if (official !== null && !(official > 0 && official <= 50)) throw new Error('--top va de 0,1 a 50. Ejemplo: --top 6');
  if (args.data) {
    const f = path.resolve(args.data), all = JSON.parse(fs.readFileSync(f, 'utf8')), { data } = all; if (THEMES.includes(args.theme)) data.theme = args.theme;
    if (official !== null) { setTop(data); save(f, all); }
    const out = path.join(path.dirname(f), `wrapped-${data.year}.html`); build(data, out); console.log(`Montado: ${out}`); process.exit(0);
  }
  if (!rest[0]) { console.log('uso: node wrapped.mjs <export.zip | carpeta> --user <usuario> [--year AAAA] [--name N] [--tz Zona/Horaria] [--top N] [--theme T] [--out carpeta]\n     node wrapped.mjs --data datos.json [--top N]'); process.exit(1); }
  if (args.theme && !THEMES.includes(args.theme)) throw new Error(`Tema desconocido. Hay: ${THEMES.join(', ')}`);
  if (args.tz) try { new Intl.DateTimeFormat('es', { timeZone: args.tz }); } catch { throw new Error('Zona horaria desconocida. Ejemplo: Europe/Madrid'); }
  const s = v => typeof v === 'string' ? v : undefined;
  console.log('Leyendo el export...');
  const r = analyze(openExport(path.resolve(rest[0])), { year: args.year ? +args.year : undefined, user: s(args.user)?.replace(/^@/, ''), name: s(args.name), tz: s(args.tz), log: m => console.log(m) });
  if (args.theme) r.data.theme = args.theme;
  setTop(r.data);
  const dir = path.resolve(s(args.out) || `wrapped-${r.data.year}`), html = path.join(dir, `wrapped-${r.data.year}.html`); fs.mkdirSync(dir, { recursive: true });
  save(path.join(dir, 'datos.json'), r);
  build(r.data, html);
  const d = r.data, none = Object.entries({ rutas: d.routes, everest: d.climb, piscina: d.pool, records: d.records, dorsales: d.raceCount, titulos: d.titles, kudos: d.kudos, vs: d.vs, top: d.top }).filter(([, v]) => !v).map(([k]) => k);
  console.log(`\nWrapped: ${html}\nDatos:   ${path.join(dir, 'datos.json')}\nZona horaria: ${r.zone}`);
  if (none.length) console.log(`Pantallas omitidas por falta de datos: ${none.join(', ')}`);
  r.warnings.forEach(w => console.log('Aviso: ' + w));
} catch (e) { console.error('Error: ' + e.message); if (process.env.DEBUG) console.error(e.stack); process.exit(1); }
