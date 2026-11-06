/* NODE_PATH must contain Playwright. All device and account APIs are isolated mocks. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const web = path.join(root, 'src/MumuControl/wwwroot');
const output = path.join(root, 'artifacts/remote-control');
const chrome = process.env.UI_BROWSER || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(fs.existsSync);
const auth = { authenticated: true, initialized: true, local: true, token: 'remote-control-test', username: 'tester', isAdmin: true };
const fixture = {
  connection: { connected: true }, settings: { previewIntervalSeconds: 10, pollIntervalSeconds: 30 },
  emulators: [{ index: 0, name: '远程操控测试', status: 'running', adbPort: 16384 }], tasks: [],
};
const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect width="720" height="1280" fill="#223f6b"/><circle cx="360" cy="510" r="150" fill="#4b8cc8"/><text x="360" y="770" fill="white" font-family="sans-serif" font-size="50" text-anchor="middle">MuMu Control</text><text x="360" y="840" fill="#bccfe3" font-family="sans-serif" font-size="24" text-anchor="middle">Isolated interaction fixture</text></svg>';
const writes = [], checks = [], errors = [];
let frameStatus = 200, inputStatus = 200, inputDelay = 0;

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const request = route.request(), name = new URL(request.url()).pathname;
      const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (name.startsWith('/api/')) {
        if (name === '/api/bootstrap') return json(auth);
        if (name === '/api/state' || name === '/api/refresh') return json(fixture);
        if (name === '/api/logs') return json({ entries: [] });
        if (name === '/api/startup') return json({ supported: false });
        if (name === '/api/apk/jobs') return json({ jobs: [] });
        if (/\/(thumbnail|screenshot)$/.test(name)) return frameStatus === 200
          ? route.fulfill({ contentType: 'image/svg+xml', body: picture }) : json({ error: 'Fixture frame unavailable' }, frameStatus);
        if (name.endsWith('/input')) {
          writes.push({ body: request.postDataJSON(), token: request.headers()['x-mumu-token'] });
          const responseStatus = inputStatus;
          if (inputDelay) await new Promise(resolve => setTimeout(resolve, inputDelay));
          return json(responseStatus === 200 ? { ok: true } : { error: 'Fixture input denied' }, responseStatus);
        }
        return json({});
      }
      const file = name === '/' ? 'index.html' : name.slice(1);
      if (!['index.html', 'app.css', 'app.js', 'favicon.svg'].includes(file)) return route.abort();
      return route.fulfill({ path: path.join(web, file), contentType: { 'index.html': 'text/html', 'app.css': 'text/css', 'app.js': 'application/javascript', 'favicon.svg': 'image/svg+xml' }[file] });
    });
    const check = async (name, run) => { await run(); checks.push(name); console.log('PASS', name); };
    const ready = () => page.waitForFunction(() => !document.querySelector('[data-preview-key="back"]').disabled);
    const imageBox = () => page.locator('#preview-image').boundingBox();
    const open = async () => {
      await page.locator('.preview-launch').click();
      await page.waitForSelector('#preview-image:not(.hidden)');
    };
    const enable = async () => { await page.locator('#preview-control').check(); await ready(); };
    const tap = async (x = 0.5, y = 0.5) => { const box = await imageBox(); await page.mouse.click(box.x + box.width * x, box.y + box.height * y); };
    const waitWrites = count => page.waitForFunction(() => !document.querySelector('#preview-canvas').getAttribute('aria-busy') || document.querySelector('#preview-canvas').getAttribute('aria-busy') === 'false').then(() => assert.equal(writes.length, count));
    await page.goto('http://mumu-remote-control.test/');
    await page.waitForSelector('.preview-launch'); await open();
    await check('preview starts in view mode and does not send input', async () => {
      assert.equal(await page.locator('#preview-control').isChecked(), false);
      await tap(); assert.equal(writes.length, 0);
      assert.equal(await page.locator('[data-preview-key="back"]').isDisabled(), true);
    });
    await enable();
    await check('tap maps image pixels to normalized coordinates and carries CSRF', async () => {
      await tap(); await ready(); assert.equal(writes.length, 1);
      const actual = writes[0]; assert.equal(actual.body.type, 'tap'); assert.equal(actual.body.frameWidth, 720); assert.equal(actual.body.frameHeight, 1280);
      assert.ok(Math.abs(actual.body.x - 0.5) < 0.01 && Math.abs(actual.body.y - 0.5) < 0.01); assert.equal(actual.token, auth.token);
    });
    await check('letterboxing never sends a tap', async () => {
      const canvas = await page.locator('#preview-canvas').boundingBox(), box = await imageBox();
      assert.ok(box.x > canvas.x + 10);
      await page.mouse.click(canvas.x + 5, canvas.y + canvas.height / 2); assert.equal(writes.length, 1);
    });
    await check('drag emits one bounded swipe', async () => {
      const box = await imageBox(); await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25);
      await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.75, { steps: 6 }); await page.mouse.up();
      await ready(); assert.equal(writes.length, 2); const body = writes.at(-1).body;
      assert.equal(body.type, 'swipe'); assert.ok(Math.abs(body.x - 0.25) < 0.01 && Math.abs(body.endX - 0.75) < 0.01); assert.ok(body.durationMs >= 100 && body.durationMs <= 2000);
    });
    await check('long press emits stationary swipe', async () => {
      const box = await imageBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
      await page.waitForTimeout(550); await page.mouse.up(); await ready();
      assert.equal(writes.length, 3); const body = writes.at(-1).body; assert.equal(body.type, 'swipe'); assert.equal(body.x, body.endX); assert.equal(body.y, body.endY); assert.ok(body.durationMs >= 500);
    });
    await check('Android navigation uses the narrow key API', async () => {
      for (const key of ['back', 'home', 'recent']) { await page.locator(`[data-preview-key="${key}"]`).click(); await ready(); assert.deepEqual(writes.at(-1).body, { type: 'key', key }); }
    });
    await check('in-flight input rejects repeated clicks', async () => {
      inputDelay = 600; const before = writes.length; await tap();
      await page.waitForFunction(() => document.querySelector('#preview-canvas').getAttribute('aria-busy') === 'true');
      assert.equal(await page.locator('[data-preview-key="home"]').isDisabled(), true); await tap(); await tap(); await ready(); inputDelay = 0; assert.equal(writes.length, before + 1);
    });
    await check('pointer cancellation and a second pointer do not send commands', async () => {
      const before = writes.length, box = await imageBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
      await page.locator('#preview-canvas').dispatchEvent('pointercancel', { pointerId: 1 }); await page.mouse.up(); assert.equal(writes.length, before);
      await page.mouse.down(); await page.locator('#preview-canvas').dispatchEvent('pointerdown', { pointerId: 8, pointerType: 'touch', isPrimary: false, button: 0 });
      await page.mouse.up(); await page.locator('#preview-canvas').dispatchEvent('pointerup', { pointerId: 8 }); assert.equal(writes.length, before);
    });
    await check('hidden page stops input and requires opt-in again', async () => {
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
      assert.equal(await page.locator('#preview-control').isChecked(), false); const before = writes.length;
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
      await page.waitForSelector('#preview-image:not(.hidden)'); await tap(); assert.equal(writes.length, before); await enable();
    });
    await check('frame failure disables input until a fresh image loads', async () => {
      frameStatus = 409; await page.locator('#preview-refresh').click(); await page.waitForSelector('#preview-message:not(.hidden)');
      const before = writes.length; await tap(); assert.equal(writes.length, before); assert.equal(await page.locator('[data-preview-key="home"]').isDisabled(), true);
      frameStatus = 200; await page.locator('#preview-refresh').click(); await ready();
    });
    await check('permission failure turns off control without retrying input', async () => {
      inputStatus = 403; const before = writes.length; await page.locator('[data-preview-key="home"]').click();
      await page.waitForFunction(() => !document.querySelector('#preview-control').checked); inputStatus = 200;
      await waitWrites(before + 1); await enable();
    });
    await check('close and reopen always return to view mode', async () => {
      await page.keyboard.press('Escape'); await open(); assert.equal(await page.locator('#preview-control').isChecked(), false); await enable();
    });
    await check('panel fits desktop and narrow mobile layouts', async () => {
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: width > 600 ? 1000 : 844 });
        const dimensions = await page.locator('#preview-dialog').evaluate(node => ({ width: node.clientWidth, scroll: node.scrollWidth, left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right, viewport: innerWidth }));
        assert.ok(dimensions.scroll <= dimensions.width + 1 && dimensions.left >= 0 && dimensions.right <= dimensions.viewport, JSON.stringify(dimensions));
        await page.screenshot({ path: path.join(output, `panel-${width}.png`) });
      }
    });
    await check('stopped emulator switches control off', async () => {
      fixture.emulators[0].status = 'stopped';
      await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
      await page.waitForFunction(() => !document.querySelector('#preview-control').checked); assert.equal(await page.locator('[data-preview-key="home"]').isDisabled(), true);
      fixture.emulators[0].status = 'running'; await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await page.waitForSelector('#preview-image:not(.hidden)'); await enable();
    });
    await check('expired login closes control and opens the login gate', async () => {
      inputStatus = 401; await page.locator('[data-preview-key="home"]').click(); await page.waitForSelector('#login-form:not(.hidden)');
      assert.equal(await page.locator('#preview-dialog').evaluate(node => node.open), false); assert.equal(await page.locator('#preview-control').isChecked(), false);
    });
    await check('no uncaught page errors', async () => assert.deepEqual(errors, []));
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ checks, writes, errors }, null, 2));
    console.log(`${checks.length}/${checks.length} remote control checks passed. Artifacts: ${output}`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
