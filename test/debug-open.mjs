// CI diagnostic: how long does a cold Chromium take to commit navigation on Windows?
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { findPlaywrightChromium } from './browsers.js';

const bin = findPlaywrightChromium();
console.log('chromium:', bin);
const t0 = Date.now();
const site = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<html><body><h1>ok</h1></body></html>'); });
await new Promise((r) => site.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${site.address().port}/login`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'debug-cdp-'));
const proc = spawn(bin, ['--user-data-dir=' + dir, '--headless=new', '--remote-debugging-port=0', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const f = path.join(dir, 'DevToolsActivePort');
for (let i = 0; i < 300 && !fs.existsSync(f); i++) await new Promise((r) => setTimeout(r, 100));
console.log('port file after', Date.now() - t0, 'ms');
const port = fs.readFileSync(f, 'utf8').split('\n')[0];
const endpoint = `http://127.0.0.1:${port}`;
const t1 = Date.now();
const target = await (await fetch(`${endpoint}/json/new?${encodeURI(url)}`, { method: 'PUT' })).json();
console.log('json/new after', Date.now() - t1, 'ms →', JSON.stringify({ url: target.url, ws: Boolean(target.webSocketDebuggerUrl) }));
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
console.log('ws open after', Date.now() - t1, 'ms');
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); const p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); p(m); } };
const send = (m, p = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method: m, params: p })); });
const nav = await send('Page.navigate', { url });
console.log('navigate after', Date.now() - t1, 'ms →', JSON.stringify(nav).slice(0, 200));
for (let i = 0; i < 40; i++) {
  const v = await send('Runtime.evaluate', { expression: 'location.href + "|" + document.readyState', returnByValue: true });
  console.log('poll', i, Date.now() - t1, 'ms →', JSON.stringify(v).slice(0, 300));
  const value = v.result?.result?.value || '';
  if (value.startsWith(url) && value.endsWith('complete')) break;
  if (i === 5) {
    const info = await (await fetch(`${endpoint}/json/list`)).json();
    console.log('list:', JSON.stringify(info.filter((x) => x.type === 'page').map((x) => ({ url: x.url, id: x.id }))));
  }
  await new Promise((r) => setTimeout(r, 500));
}
ws.close();
proc.kill();
site.close();
