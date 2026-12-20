// selftest.mjs — headless proof: autopilot completes contract 1, and the
// four ?shot= scenes render without console errors into screenshots/.
import puppeteer from '/home/hatch/workspace/makefun/arcade-work/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  const file = join(root, 'game', path === '/' ? 'index.html' : path);
  if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}/`;

const browser = await puppeteer.launch({
  headless: true,
  executablePath: '/home/hatch/.cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(base, { waitUntil: 'networkidle0' });
await page.waitForFunction(() => window.SKYHAUL !== undefined);

// --- autopilot contract 1, stepped fast -----------------------------------
const result = await page.evaluate(() => {
  const S = window.SKYHAUL;
  S.startContract(0);
  S.beginFlight();
  S.setAutopilot(true);
  let steps = 0;
  const dt = 1 / 30;
  while (steps < 30 * 400) {
    S.step(dt);
    steps++;
    const run = S.state.run;
    if (run.phase === 'complete' || run.phase === 'failed') break;
    if (S.state.plane.crashed) break;
  }
  const p = S.state.plane, run = S.state.run;
  return {
    phase: run.phase, rating: run.rating, earned: run.earned,
    elapsed: Math.round(run.elapsed), hull: Math.round(p.hull),
    fuel: Math.round(p.fuel), impact: Number(run.touchImpact.toFixed(2)),
    steps, crashed: p.crashed, message: run.message,
  };
});
console.log('AUTOPILOT CONTRACT 1:', JSON.stringify(result));

// --- screenshots ------------------------------------------------------------
mkdirSync(join(root, 'screenshots'), { recursive: true });
const names = ['1-cover.jpg', '2-cockpit.jpg', '3-rings.jpg', '4-flare.jpg'];
for (let i = 1; i <= 4; i++) {
  await page.goto(base + '?shot=' + i, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => window.__shotReady === true);
  await new Promise((r) => setTimeout(r, 350));
  await page.screenshot({ path: join(root, 'screenshots', names[i - 1]), type: 'jpeg', quality: 82 });
  console.log('SHOT', names[i - 1], 'done');
}

console.log('CONSOLE ERRORS:', errors.length ? errors.join(' | ') : 'none');
await browser.close();
server.close();

const pass = result.phase === 'complete' && !result.crashed && errors.length === 0;
console.log(pass ? 'SELFTEST PASS' : 'SELFTEST FAIL');
process.exit(pass ? 0 : 1);
