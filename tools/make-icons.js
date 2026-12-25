import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)); // repo root
const SOURCE = 'icons/favicon.svg'; // the emoji every icon is drawn from
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'; // headless renderer
const DEBUG_PORT = 9341; // Edge remote debugging port
const PAPER = '#f2f0eb'; // page background, behind opaque icons
const ICO_SIZES = [16, 32, 48]; // sizes packed into favicon.ico
// [file, size, background or null, share of the square the emoji fills]
export const ICONS = [
  ['icons/favicon-16.png', 16, null, 1],
  ['icons/favicon.png', 32, null, 1],
  ['icons/apple-touch-icon.png', 180, PAPER, 0.74],
  ['icons/icon-192.png', 192, null, 0.92],
  ['icons/icon-512.png', 512, null, 0.92],
  ['icons/icon-maskable-192.png', 192, PAPER, 0.6],
  ['icons/icon-maskable-512.png', 512, PAPER, 0.6],
];

// An .ico file holding PNG images, smallest first
export function icoOf(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, data }, index) => {
    const at = 6 + 16 * index;
    header.writeUInt8(size >= 256 ? 0 : size, at);
    header.writeUInt8(size >= 256 ? 0 : size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(data.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pngs.map((png) => png.data)]);
}

// One icon page: the emoji centred on its background
const pageOf = (svg, size, background, share) => `<!doctype html><html><body style="margin:0;background:${background || 'transparent'}">
<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
<img style="width:${size * share}px;height:${size * share}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></div></body></html>`;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function run() {
  const svg = readFileSync(ROOT + SOURCE, 'utf8');
  const profile = mkdtempSync(join(tmpdir(), 'edgeprof-icons-'));
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let target = null;
    for (let tries = 0; tries < 60 && !target; tries++) {
      await sleep(250);
      try { target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json()).find((entry) => entry.type === 'page'); } catch { target = null; }
    }
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done) => socket.addEventListener('open', done));
    let next = 1;
    const waiting = new Map();
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (waiting.has(message.id)) waiting.get(message.id)(message.result);
    });
    const send = (method, params = {}) => new Promise((done) => { const id = next++; waiting.set(id, done); socket.send(JSON.stringify({ id, method, params })); });
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const render = async (size, background, share) => {
      await send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
      const { frameTree } = await send('Page.getFrameTree');
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: pageOf(svg, size, background, share) });
      await sleep(300);
      const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
      return Buffer.from(shot.data, 'base64');
    };
    for (const [file, size, background, share] of ICONS) {
      writeFileSync(ROOT + file, await render(size, background, share));
      console.log(`${file} ${size}px`);
    }
    const pngs = [];
    for (const size of ICO_SIZES) pngs.push({ size, data: await render(size, null, 1) });
    writeFileSync(ROOT + 'favicon.ico', icoOf(pngs));
    console.log(`favicon.ico ${ICO_SIZES.join(', ')}px`);
    socket.close();
  } finally {
    edge.kill();
    await sleep(1000);
    rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await run();
