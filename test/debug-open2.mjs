// CI diagnostic v2: why does navigation abort in headless Chromium on Windows CI?
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { findPlaywrightChromium } from './browsers.js';

const bin = findPlaywrightChromium();
const site = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<html><body><h1>ok</h1></body></html>'); });
await new Promise((r) => site.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${site.address().port}`;
console.log('node fetch:', (await (await fetch(`${base}/login`)).text()).slice(0, 40));

async function launch(dir, extra = []) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const proc = spawn(bin, ['--user-data-dir=' + dir, '--headless=new', '--remote-debugging-port=0', '--no-first-run', ...extra, 'about:blank'], { stdio: 'ignore' });
  const f = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 300 && !fs.existsSync(f); i++) await new Promise((r) => setTimeout(r, 100));
  return { proc, endpoint: `http://127.0.0.1:${fs.readFileSync(f, 'utf8').split('\n')[0]}` };
}

function cdpClient(wsUrl) {
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    ws.onopen = () => {
      let seq = 0;
      const pending = new Map();
      ws.onmessage = (e) => { const m = JSON.parse(e.data); const p = m.id && pending.get(m.id); if (p) { pending.delete(m.id); p(m); } };
      resolve({
        send: (m, p = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method: m, params: p })); }),
        close: () => ws.close(),
      });
    };
  });
}

async function tryPageNavigate(label, dir, extra = [], enablePage = false) {
  const b = await launch(dir, extra);
  try {
    const t = await (await fetch(`${b.endpoint}/json/new?about:blank`, { method: 'PUT' })).json();
    const c = await cdpClient(t.webSocketDebuggerUrl);
    if (enablePage) await c.send('Page.enable');
    const nav = await c.send('Page.navigate', { url: `${base}/login?${label}` });
    console.log(label, 'navigate:', JSON.stringify(nav.result || nav).slice(0, 220));
    let href = '';
    for (let i = 0; i < 8; i++) {
      href = (await c.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true })).result?.result?.value || '';
      if (href.includes(`/login?${label}`)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    console.log(label, 'href:', JSON.stringify(href));
    c.close();
  } catch (e) {
    console.log(label, 'error:', e.message);
  } finally {
    b.proc.kill();
  }
}

// A: plain page WS navigation (current openPage)
await tryPageNavigate('plain-nonexistent-dir', path.join(os.tmpdir(), 'dbg-a-' + Date.now()), []);
// B: Page.enable before navigate
await tryPageNavigate('with-page-enable', path.join(os.tmpdir(), 'dbg-b-' + Date.now()), [], true);
// C: --disable-gpu --no-sandbox
await tryPageNavigate('disable-gpu-no-sandbox', path.join(os.tmpdir(), 'dbg-c-' + Date.now()), ['--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage']);

// D: browser-level WS Target.createTarget
{
  const b = await launch(path.join(os.tmpdir(), 'dbg-d-' + Date.now()), []);
  try {
    const version = await (await fetch(`${b.endpoint}/json/version`)).json();
    const browser = await cdpClient(version.webSocketDebuggerUrl);
    const created = await browser.send('Target.createTarget', { url: `${base}/login?target-create` });
    console.log('target-create:', JSON.stringify(created).slice(0, 200));
    let href = '';
    for (let i = 0; i < 10; i++) {
      const list = await (await fetch(`${b.endpoint}/json/list`)).json();
      const t = list.find((x) => x.id === created.result?.targetId);
      if (t?.webSocketDebuggerUrl) {
        const c = await cdpClient(t.webSocketDebuggerUrl);
        href = (await c.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true })).result?.result?.value || '';
        c.close();
        if (href.includes('/login?target-create')) break;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    console.log('target-create href:', JSON.stringify(href));
    browser.close();
  } catch (e) {
    console.log('target-create error:', e.message);
  } finally {
    b.proc.kill();
  }
}

site.close();
