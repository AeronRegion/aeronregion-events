// Screenshots of the running site (wrangler dev) for review: desktop + phone, light + dark.
// Usage (with `npm run preview` running): node scripts/shots.mjs http://localhost:8787 <session cookie or ""> /path1 /path2 ...
// Saves .cache/shots/<name>-<desktop|phone>-<light|dark>.png and fails if a phone page scrolls sideways.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
const [base, cookie, ...paths] = process.argv.slice(2);
const DBG = 9411;
const proc = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${DBG}`, '--user-data-dir=.cache/shot-profile', ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : []), 'about:blank'], { stdio: 'ignore' });
let tab; for (let i = 0; i < 50 && !tab; i++) { await new Promise((r) => setTimeout(r, 200)); try { tab = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable'); await send('Network.enable');
// no scroll-in animations in screenshots (aeronregion.net fades blocks in)
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const host = new URL(base).hostname;
if (cookie) await send('Network.setCookie', { name: 'ev_session', value: cookie, domain: host, path: '/' });
// COOKIEJAR=<curl cookie file>: also load those cookies (e.g. a sheet room's access/player cookies)
if (process.env.COOKIEJAR) {
  const { readFileSync } = await import('node:fs');
  for (const line of readFileSync(process.env.COOKIEJAR, 'utf8').split('\n')) {
    const f = line.replace(/^#HttpOnly_/, '').split('\t');
    if (f.length >= 7 && !line.startsWith('# ')) await send('Network.setCookie', { name: f[5], value: f[6].trim(), domain: host, path: f[2] || '/' });
  }
}
await mkdir('.cache/shots', { recursive: true });
let bad = 0;
for (const path of paths) {
  for (const [dev, w, h, zoomNote] of [['desktop', 1440, 900], ['phone', Number(process.env.PHONE_W || 402), 874]]) {
    for (const theme of ['light', 'dark']) {
      await send('Network.setCookie', { name: 'theme', value: theme, domain: host, path: '/' });
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: dev === 'phone' });
      await send('Page.navigate', { url: base + path });
      await new Promise((r) => setTimeout(r, Number(process.env.WAIT || 1800)));
      // EVAL="js" runs on the page before the shot (e.g. focus a box to open its list)
      if (process.env.EVAL) { await send('Runtime.evaluate', { expression: process.env.EVAL }); await new Promise((r) => setTimeout(r, 900)); }
      const { result } = await send('Runtime.evaluate', { expression: 'JSON.stringify({sw: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight})', returnByValue: true }).then((m) => m.result);
      const { sw, h: full } = JSON.parse(result.value);
      if (dev === 'phone' && sw > w + 1) { bad++; console.log(`WIDE ${path} phone: ${sw}px`); }
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: Math.min(full, 4000), deviceScaleFactor: 1, mobile: dev === 'phone' });
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const name = (path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home');
      await writeFile(`.cache/shots/${name}-${dev}-${theme}.png`, Buffer.from(shot.result.data, 'base64'));
    }
  }
}
ws.close(); proc.kill();
console.log(bad ? `${bad} phone page(s) scroll sideways` : 'All phone pages fit.');
process.exit(bad ? 1 : 0);
