/* Prueba la skill de punta a punta con exports ficticios. uso: node test.mjs <carpeta temporal> */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { make, VARIANTS } from './fake-export.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(process.argv[2] || ''); if (!process.argv[2]) { console.error('uso: node test.mjs <carpeta temporal>'); process.exit(1); }
let bad = 0; const is = (v, what, got, want) => { const ok = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.log(`  FALLO ${v}: ${what} = ${JSON.stringify(got)}${typeof want === 'function' ? '' : `, debía ser ${JSON.stringify(want)}`}`); } };
for (const v of Object.keys(VARIANTS)) {
  const exp = path.join(out, v, 'export'), dst = path.join(out, v, 'out'); fs.rmSync(path.join(out, v), { recursive: true, force: true }); fs.mkdirSync(exp, { recursive: true });
  const t = make(exp, v); let input = exp;
  if (v === 'ingles') { input = path.join(out, v, 'export.zip'); execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1][:-4], "zip", sys.argv[2])', input, exp]); }
  const log = execFileSync('node', [path.join(HERE, '../scripts/wrapped.mjs'), input, '--user', '@alexruns', '--out', dst], { encoding: 'utf8' }), D = JSON.parse(fs.readFileSync(path.join(dst, 'datos.json'), 'utf8')), d = D.data;
  console.log(`${v}: ${d.totals.acts} actividades, ${d.totals.hours} h, personalidad ${d.personality} + ${d.traits.join('')}, reloj ${d.clock.k}`); console.log(log.split('\n').filter(l => /^(Aviso|Pantallas|Zona)/.test(l)).map(l => '  ' + l).join('\n'));
  is(v, 'usuario', d.user, 'alexruns'); is(v, 'nombre', d.name, 'Alex'); is(v, 'año', d.year, 2026); is(v, 'actividades', d.totals.acts, t.acts); is(v, 'km', d.totals.km, t.km); is(v, 'horas', d.totals.hours, t.hours);
  is(v, 'días del calendario', d.calendar.days.filter(x => x[1]).length, d.totals.days); is(v, 'horas del calendario', Math.round(d.calendar.days.reduce((s, x) => s + x[0], 0)), x => Math.abs(x - d.totals.hours) <= 1);
  is(v, 'foto', !!d.photo, !!VARIANTS[v].photo); is(v, 'sin NaN ni undefined', /NaN|undefined|Infinity/.test(JSON.stringify(D)), false); is(v, 'sin coordenadas', /37\.1[78]|-3\.6/.test(JSON.stringify(D)), false); is(v, 'quiz', d.quiz.options[d.quiz.answer], d.totals.hours); is(v, 'tres rasgos como máximo', d.traits.length <= 3 && !d.traits.includes(d.personality), true);
  if (!VARIANTS[v].from) { is(v, 'racha', d.streak, { days: 19, label: 'del 3 al 21 de marzo' }); is(v, '1 de enero a las 0:20', d.calendar.days[0][1], 1); is(v, 'semanas en blanco', d.weeks.total - d.weeks.active, n => n >= 1 && n <= 3); }
  if (t.km1) is(v, '1 km', d.records.run[0][1], x => Math.abs(+x.split(':')[0] * 60 + +x.split(':')[1] - 221) <= 2);
  if (t.w20) is(v, '20 min', d.records.power[2][1], t.w20); if (t.longest) is(v, 'la más larga', d.routes.longestKm, x => Math.abs(x - t.longest) < .2);
  if (VARIANTS[v].years.length > 1 && t.km1) is(v, '1 km es récord', d.records.run[0][4], true); if (v === 'primero') { is(v, 'sin récords el primer año', d.records.run.some(x => x[4]), false); is(v, 'sin comparación', [d.prev, d.vs], [null, null]); is(v, 'deportes', d.sports.map(s => s.k), ['bike', 'run', 'walk', 'gym']); }
  if (t.races) { is(v, 'dorsales', d.raceCount, t.races); is(v, 'distancias', d.races.map(x => x.kind), ['8,2 km', '21,1 km', '1,5 + 40 + 10 km']); is(v, 'archivo roto avisado', /1 de \d+ recorridos/.test(log), true); }
  if (t.laps) is(v, 'largos', d.pool?.laps, x => VARIANTS[v].noFiles || Math.abs(x - t.laps) <= 1); is(v, 'kudos', d.kudos?.given ?? 0, t.kudos);
  is(v, 'top estimado', !!d.top?.official, false);
  if (v === 'completo') { const f = path.join(dst, 'datos.json'), before = fs.readFileSync(f), run = top => execFileSync('node', [path.join(HERE, '../scripts/wrapped.mjs'), '--data', f, '--top', top], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    run('0,4'); is(v, 'puesto oficial', (({ pct, official }) => [pct, official])(JSON.parse(fs.readFileSync(f, 'utf8')).data.top), [0.4, true]); run('12,5'); is(v, 'sin decimales desde el 1 %', JSON.parse(fs.readFileSync(f, 'utf8')).data.top.pct, 13); let no = false; try { run('80'); } catch { no = true; } is(v, 'puesto imposible rechazado', no, true); fs.writeFileSync(f, before); execFileSync('node', [path.join(HERE, '../scripts/wrapped.mjs'), '--data', f]); }
  if (v === 'gimnasio') is(v, 'pantallas de GPS fuera', [d.routes, d.records], [null, null]); if (v === 'corredora') is(v, 'sin piscina ni potencia', [d.pool, d.records.power], [null, []]);
}
console.log(bad ? `\n${bad} fallos` : '\nTodo correcto'); process.exit(bad ? 1 : 0);
