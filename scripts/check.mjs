#!/usr/bin/env node
/* Revisa un wrapped ya montado con un navegador Chromium sin ventana: errores, textos que se salen y una captura por pantalla.
   uso: node check.mjs <wrapped.html> [carpeta de capturas] [--png]   (--png guarda además la imagen que exporta el botón de compartir) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2).filter(a => !a.startsWith('--')), png = process.argv.includes('--png'); if (!args[0]) { console.log('uso: node check.mjs <wrapped.html> [carpeta de capturas] [--png]'); process.exit(1); }
const html = path.resolve(args[0]), out = path.resolve(args[1] || path.join(path.dirname(html), 'capturas')); fs.mkdirSync(out, { recursive: true });
const MAC = ['Google Chrome', 'Brave Browser', 'Microsoft Edge', 'Chromium'].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`), WIN = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe'].flatMap(p => [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean).map(r => path.join(r, p)));
const which = n => { try { return execFileSync('which', [n], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
const bin = process.env.CHROME || [...MAC, ...WIN].find(p => fs.existsSync(p)) || (process.platform !== 'win32' && ['chromium', 'google-chrome-stable', 'google-chrome', 'chromium-browser', 'brave', 'brave-browser', 'brave-origin', 'microsoft-edge'].map(which).find(Boolean));
if (!bin) { console.log('No encuentro Chrome, Chromium, Brave ni Edge. Indica uno con CHROME=/ruta. El wrapped está montado igualmente: ábrelo y revísalo a mano.'); process.exit(2); }

const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'wrapped-')), sleep = ms => new Promise(r => setTimeout(r, ms));
const p = spawn(bin, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--user-data-dir=' + prof, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0, bad = 0; const w = {}, c = (method, params = {}) => new Promise(r => { w[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
/* algunos lanzadores dejan vivo el navegador: se cierra por su propio canal, pase lo que pase */
async function close() { try { if (ws) await Promise.race([c('Browser.close'), sleep(2000)]); } catch {} p.kill(); await sleep(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
try {
  let port; for (let i = 0; i < 60 && !port; i++) { await sleep(250); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} } if (!port) throw new Error('el navegador no arranca');
  const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) w[m.id]?.(m); else if (m.method === 'Runtime.exceptionThrown') { bad++; console.log('ERROR', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400)); } };
  const ev = async x => { const r = await c('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || 'fallo').slice(0, 300)); return r.result.result.value; };
  await c('Page.enable'); await c('Runtime.enable'); await c('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 1, mobile: false });
  await c('Page.navigate', { url: pathToFileURL(html).href + '?mute=1&slide=1&static=1' }); await sleep(1500);
  const ids = await ev('SLIDES.map(s=>s.id)'); console.log(`${ids.length} pantallas: ${ids.join(', ')}`);
  for (let i = 0; i < ids.length; i++) {
    const name = `${String(i + 1).padStart(2, '0')}-${ids[i]}`; await ev(`Player.show(${i})`); await sleep(120); await ev('Player.finishAll()'); await sleep(ids[i] === 'cromo' ? 500 : 150);
    fs.writeFileSync(path.join(out, name + '.png'), Buffer.from((await c('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    const issues = await ev(`(()=>{const o=[],S=$('#stage').getBoundingClientRect(),k=1080/S.width;for(const e of SL.el.querySelectorAll('.tx,.bs,.paper div,.paper span')){if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||e.closest('.card3,[data-k="card"]')||getComputedStyle(e).opacity==='0')continue;const r=document.createRange();r.selectNodeContents(e);const b=r.getBoundingClientRect(),L=(b.left-S.left)*k,R=(b.right-S.left)*k,t=e.textContent.trim();if(/NaN|undefined|null|Infinity/.test(t))o.push('dato roto: '+t.slice(0,40));if(R>1062||L<16)o.push('se sale: '+t.slice(0,40)+' ('+Math.round(L)+'-'+Math.round(R)+')');}
      for(const row of SL.el.querySelectorAll('[data-k=eq],[data-k=bt],[data-k=race],[data-k=row],[data-k=tp],[data-k=sp]')){const q=[...row.querySelectorAll('.tx,.bs')].filter(e=>e.textContent.trim()&&!e.querySelector('.tx,.bs')).map(e=>{const r=document.createRange();r.selectNodeContents(e);return[e.textContent.trim(),r.getBoundingClientRect()]});for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const a=q[i][1],b=q[j][1];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>8)o.push('se pisan: '+q[i][0].slice(0,30)+' / '+q[j][0].slice(0,30))}}return o})()`);
    issues.forEach(x => { bad++; console.log(`REVISAR ${name}: ${x}`); });
    if (png && i) { const d = await ev(`(async()=>{const b=await Snap.capture(SL.el,SLIDES[${i}]);return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})})()`); fs.writeFileSync(path.join(out, name + '-compartir.png'), Buffer.from(d.split(',')[1], 'base64')); }
  }
  console.log(bad ? `${bad} avisos. Capturas en ${out}` : `Sin errores. Capturas en ${out}`);
} catch (e) { bad++; console.log('Error: ' + e.message); } finally { await close(); }
process.exit(bad ? 1 : 0);
