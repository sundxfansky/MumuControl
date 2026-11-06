/* Run with Playwright available on NODE_PATH. All API requests use isolated fixtures. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'src/MumuControl/wwwroot');
const output = path.join(root, '.testdata-ui-validation');
const results = [];
const errors = [];
const writes = [];
let apkJob = null;
const now = Date.now();
const auth = { authenticated: true, initialized: true, local: true, token: 'ui-fixture-token', username: 'tester', remoteEnabled: false, remotePort: 17831 };
const fixture = {
  version: '1.1.1', connection: { connected: true, lastUpdatedAt: new Date(now).toISOString() },
  settings: { pollIntervalSeconds: 30, previewIntervalSeconds: 10, port: 17830, closeToTray: true },
  emulators: [
    { index: 0, name: 'MuMu Player 12', status: 'running', adbPort: 16384, uptimeSeconds: 2527, autoStopAt: new Date(now + 1500000).toISOString() },
    { index: 1, name: 'Daily Work', status: 'running', adbPort: 16416, uptimeSeconds: 1092 },
    { index: 2, name: 'Android Test', status: 'stopped', adbPort: 16448 },
    { index: 3, name: 'Backup', status: 'stopped', adbPort: 16480 },
    { index: 4, name: 'Starting Device', status: 'starting', adbPort: 16512 },
    { index: 5, name: 'Stopping Device', status: 'stopping', adbPort: 16544 },
    { index: 6, name: 'Unknown Device', status: 'unknown', error: 'Status unavailable' },
  ],
  tasks: [
    { id: 'once', vmIndex: 0, action: 'stop', trigger: 'once', at: new Date(now + 1500000).toISOString(), nextRunAt: new Date(now + 1500000).toISOString(), enabled: true },
    { id: 'daily', vmIndex: 2, action: 'start', trigger: 'daily', at: '20:00', durationMinutes: 60, nextRunAt: new Date(now + 3600000).toISOString(), enabled: true },
    { id: 'paused', vmIndex: 3, action: 'start', trigger: 'daily', at: '10:00', enabled: false },
    { id: 'failed', vmIndex: 1, action: 'start', trigger: 'once', at: new Date(now - 3600000).toISOString(), enabled: false, lastResult: 'Failed to start', lastRunAt: new Date(now - 3600000).toISOString() },
  ],
};

async function check(name, run) {
  try { await run(); results.push({ name, passed: true }); console.log('PASS ' + name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log('FAIL ' + name + ': ' + error.message); }
}

async function mockApi(route) {
  const request = route.request();
  const url = new URL(request.url());
  let body = {};
  try { body = request.postDataJSON() || {}; } catch {}
  if (!['GET', 'HEAD'].includes(request.method())) writes.push({ path: url.pathname, method: request.method(), body });
  const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  if (/\/(thumbnail|screenshot|capture)$/.test(url.pathname)) {
    return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
  }
  if (url.pathname === '/api/bootstrap') return json(auth);
  if (url.pathname === '/api/state') { await new Promise((resolve) => setTimeout(resolve, 100)); return json(fixture); }
  if (url.pathname === '/api/logs') return json({ entries: [{ at: new Date(now).toISOString(), level: 'info', message: 'Device started' }, { at: new Date(now - 60000).toISOString(), level: 'error', message: 'Device connection failed' }] });
  if (url.pathname === '/api/startup') return json({ supported: true, enabled: Boolean(body.enabled) });
  if (url.pathname === '/api/access') return json({ ...auth, ...body });
  if (url.pathname.startsWith('/api/auth/')) return json(auth);
  if (url.pathname === '/api/settings') { fixture.settings = { ...fixture.settings, ...body }; return json(fixture.settings); }
  if (url.pathname === '/api/tasks' && request.method() === 'POST') { fixture.tasks.push({ ...body, id: 'created-' + fixture.tasks.length, nextRunAt: body.at }); return json(fixture.tasks.at(-1)); }
  if (url.pathname.startsWith('/api/tasks/') && request.method() === 'DELETE') { fixture.tasks = fixture.tasks.filter((t) => t.id !== decodeURIComponent(url.pathname.split('/').at(-1))); return json({}); }
  if (/\/api\/emulators\/\d+\/(start|stop|action|auto-stop)$/.test(url.pathname)) { await new Promise((resolve) => setTimeout(resolve, 450)); return json({}); }
  if (url.pathname === '/api/apk/jobs') {
    if (apkJob) apkJob = { ...apkJob, phase: 'done', items: apkJob.items.map((item) => ({ ...item, status: 'success' })) };
    return json({ active: false, jobs: apkJob ? [apkJob] : [] });
  }
  if (url.pathname === '/api/apk/upload') return json({ uploadId: 'fixture-upload' });
  if (url.pathname === '/api/apk/install') {
    apkJob = { id: 'fixture-job', fileName: 'fixture.apk', phase: 'installing', source: body.source, items: body.indexes.map((index) => ({ index, name: fixture.emulators.find((vm) => vm.index === index)?.name, status: 'pending' })) };
    return json(apkJob);
  }
  if (url.pathname === '/api/apk/browse') return json({ path: 'C:\\Fixtures\\app.apk' });
  return json({});
}

async function layoutOverflow(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('body *')].filter((node) => {
      const style = getComputedStyle(node), r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && !node.closest('.hidden') && (r.right > width + 1 || r.left < -1) && !['SCRIPT', 'STYLE'].includes(node.tagName);
    }).slice(0, 12).map((node) => ({ tag: node.tagName, id: node.id, class: node.className, right: Math.round(node.getBoundingClientRect().right) }));
  });
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = path.resolve(assets, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(assets + path.sep)) { res.writeHead(403).end(); return; }
    try { const data = await fs.readFile(file); res.writeHead(200, { 'Content-Type': ({ '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' })[path.extname(file)] || 'application/octet-stream' }).end(data); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/**', mockApi);
    await page.goto(base);
    await page.waitForSelector('.device-card');
    await check('all device states render', async () => assert.equal(await page.locator('.device-card').count(), 7));
    await check('search filters by name', async () => { await page.locator('#device-search').fill('Android'); assert.equal(await page.locator('.device-card').count(), 1); await page.locator('#device-search').fill(''); });
    await check('running/stopped filters', async () => { await page.locator('[data-filter="running"]').click(); assert.equal(await page.locator('.device-card').count(), 2); await page.locator('[data-filter="stopped"]').click(); assert.equal(await page.locator('.device-card').count(), 2); await page.locator('[data-filter="all"]').click(); });
    await check('view switch has selection semantics', async () => { await page.locator('[data-view="list"]').click(); assert.equal(await page.locator('#emulator-grid').evaluate((n) => n.classList.contains('list-view')), true); assert.equal(await page.locator('[data-view="list"]').getAttribute('aria-pressed'), 'true'); await page.locator('[data-view="grid"]').click(); });
    await page.locator('[data-view="grid"]').click();
    await check('preview opens, renders, and closes with Escape', async () => { await page.locator('.preview-launch').first().click(); await page.waitForSelector('#preview-image:not(.hidden)'); assert.equal(await page.locator('#preview-save [data-icon], #preview-save .system-icon, #preview-save svg').count() > 0, true); await page.keyboard.press('Escape'); assert.equal(await page.locator('#preview-dialog').evaluate((n) => n.open), false); });
    await page.locator('body').press('Escape');
    await check('stopped device disables unavailable controls', async () => { await page.locator('[data-filter="stopped"]').click(); await page.locator('.device-more').first().click(); assert.equal(await page.locator('#device-set-timer').isDisabled(), true); assert.equal(await page.locator('#device-install-apk').isDisabled(), true); await page.keyboard.press('Escape'); await page.locator('[data-filter="all"]').click(); });
    await check('device action exposes busy state and recovers', async () => {
      const card = page.locator('.device-card[data-device-index="2"]');
      await card.locator('.button.start').click();
      assert.equal(await card.getAttribute('aria-busy'), 'true');
      assert.equal(await card.locator('.button.start').isDisabled(), true);
      await page.waitForFunction(() => document.querySelector('.device-card[data-device-index="2"]').getAttribute('aria-busy') === 'false');
      assert.equal(await card.locator('.button.start').isEnabled(), true);
    });
    await check('device shortcuts and timer submit expected commands', async () => {
      await page.locator('.device-card[data-device-index="0"] .device-more').click();
      for (const action of ['show', 'hide', 'home', 'back']) {
        await page.locator(`[data-vm-action="${action}"]`).click();
        await page.waitForFunction((name) => !document.querySelector(`[data-vm-action="${name}"]`).disabled, action);
        assert.equal(writes.some((w) => w.path === '/api/emulators/0/action' && w.body.action === action), true);
      }
      await page.locator('#device-stop-duration').fill('45');
      await page.locator('#device-set-timer').click();
      await page.waitForFunction(() => !document.querySelector('#device-dialog').open);
      assert.equal(writes.some((w) => w.path === '/api/emulators/0/auto-stop' && w.body.durationMinutes === 45), true);
    });
    await check('task action and daily/custom inputs', async () => {
      await page.locator('[data-action="open-task"]').first().click();
      await page.locator('label:has(input[name="action"][value="stop"])').click();
      assert.equal(await page.locator('#task-duration-field').isVisible(), false);
      await page.locator('label:has(input[name="action"][value="start"])').click();
      await page.locator('#task-duration').selectOption('custom');
      assert.equal(await page.locator('#custom-duration-wrap').isVisible(), true);
      await page.locator('#task-trigger').selectOption('daily');
      assert.equal(await page.locator('#task-time').getAttribute('type'), 'time');
      await page.locator('#task-time').fill('20:00');
      await page.locator('#task-form [type="submit"]').click();
      await page.waitForFunction(() => !document.querySelector('#task-dialog').open);
      assert.equal(writes.some((w) => w.path === '/api/tasks' && w.body.trigger === 'daily' && w.body.durationMinutes === 90), true);
    });
    await page.keyboard.press('Escape');
    await check('APK sources and target selection', async () => {
      await page.locator('[data-action="open-apk"]').click();
      assert.equal(await page.locator('#apk-targets input').count(), 2);
      await page.locator('#apk-select-all').check();
      assert.equal(await page.locator('#apk-targets input:checked').count(), 2);
      for (const source of ['path', 'url', 'upload']) { await page.locator(`label:has(input[name="apk-source"][value="${source}"])`).click(); assert.equal(await page.locator(`[data-apk-source="${source}"]`).isVisible(), true); }
      await page.keyboard.press('Escape');
    });
    await page.keyboard.press('Escape');
    await check('APK upload and installation progress complete', async () => {
      await page.locator('[data-action="open-apk"]').click();
      await page.locator('#apk-select-all').check();
      await page.locator('label:has(input[name="apk-source"][value="upload"])').click();
      await page.locator('#apk-file').setInputFiles({ name: 'fixture.apk', mimeType: 'application/vnd.android.package-archive', buffer: Buffer.from('isolated-ui-fixture') });
      await page.locator('#apk-submit').click();
      await page.waitForSelector('.apk-result.success');
      assert.equal(await page.locator('.apk-result.success').count(), 2);
      assert.equal(writes.some((w) => w.path === '/api/apk/install' && w.body.source === 'upload' && w.body.uploadId === 'fixture-upload'), true);
      await page.locator('#apk-again').click();
      assert.equal(await page.locator('#apk-setup').isVisible(), true);
      await page.keyboard.press('Escape');
    });
    await page.keyboard.press('Escape');
    await check('settings save passes values', async () => { await page.locator('.nav-item[data-nav="settings"]').click(); await page.locator('#setting-poll').selectOption('10'); await page.locator('#settings-form [type="submit"]').click(); await page.waitForFunction(() => document.querySelector('#settings-feedback').textContent.length > 0); assert.equal(writes.some((w) => w.path === '/api/settings' && w.body.pollIntervalSeconds === 10), true); });
    await check('task keyboard focus survives state refresh', async () => {
      await page.locator('.nav-item[data-nav="tasks"]').click();
      const response = page.waitForResponse((item) => new URL(item.url()).pathname === '/api/state');
      await page.locator('#refresh-button').click();
      const control = page.locator('.task-row .icon-button').first();
      await control.focus(); const key = await control.getAttribute('data-focus-key');
      await response;
      await page.waitForFunction((expected) => document.activeElement?.dataset.focusKey === expected, key);
      assert.equal(await page.locator(':focus').getAttribute('data-focus-key'), key);
    });
    await check('brand returns to overview', async () => { await page.locator('.brand').click(); assert.equal(await page.locator('#page-overview').isVisible(), true); });
    await page.waitForTimeout(5600);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      for (const name of ['overview', 'tasks', 'logs', 'settings']) {
        await page.locator(`.nav-item[data-nav="${name}"]`).click();
        await check(`${name} fits ${width}px`, async () => assert.deepEqual(await layoutOverflow(page), []));
        if ([1440, 390].includes(width)) await page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true, animations: 'disabled' });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.nav-item[data-nav="overview"]').click();
    await check('hover and focus preserve button dimensions', async () => {
      const control = page.locator('[data-view="list"]');
      const before = await control.boundingBox(); await control.hover(); await page.keyboard.press('Tab'); await control.focus(); await page.waitForTimeout(250);
      const after = await control.boundingBox();
      assert.equal(Math.abs(before.width - after.width) < 1 && Math.abs(before.height - after.height) < 1, true);
      assert.notEqual(await control.evaluate((node) => getComputedStyle(node).outlineStyle), 'none');
    });
    for (const [name, trigger] of [['task', '[data-action="open-task"]'], ['device', '.device-more'], ['preview', '.preview-launch'], ['apk', '[data-action="open-apk"]']]) {
      await page.locator(trigger).first().click();
      await check(`${name} dialog fits mobile viewport`, async () => assert.deepEqual(await layoutOverflow(page), []));
      await page.screenshot({ path: path.join(output, `${name}-dialog-390.png`), animations: 'disabled' });
      await page.keyboard.press('Escape');
    }
    await check('modal validation feedback appears above backdrop', async () => {
      await page.locator('.device-card[data-device-index="0"] .device-more').click();
      await page.locator('#device-stop-duration').fill('0');
      await page.locator('#device-set-timer').click();
      await page.waitForSelector('.toast.error');
      assert.equal(await page.locator('.toast.error').last().evaluate((node) => Boolean(node.closest('dialog[open], :popover-open'))), true);
      await page.screenshot({ path: path.join(output, 'modal-validation-390.png'), animations: 'disabled' });
      await page.keyboard.press('Escape');
    });
    await page.keyboard.press('Escape');
    await check('reduced motion includes toggle pseudo-element', async () => { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.locator('.nav-item[data-nav="settings"]').click(); const values = await page.locator('#setting-tray').evaluate((node) => ({ transition: getComputedStyle(node, '::before').transitionDuration, animation: getComputedStyle(node, '::before').animationDuration })); assert.equal(values.transition.split(',').every((v) => parseFloat(v) === 0), true, JSON.stringify(values)); });
    await check('no uncaught browser errors', async () => assert.deepEqual(errors, []));
    await page.goto(base + '/?demo=1');
    await page.waitForSelector('.device-card');
    await check('demo task deletion recovers control', async () => { await page.locator('.nav-item[data-nav="tasks"]').click(); await page.locator('.task-row .icon-button').first().click(); assert.equal(await page.locator('.task-row .icon-button').first().isDisabled(), false); });
    await check('demo settings never mutate backend', async () => { const before = writes.length; await page.locator('.nav-item[data-nav="settings"]').click(); await page.locator('#save-access').click(); await page.locator('#save-startup').click(); await page.locator('#save-credentials').click(); await page.waitForTimeout(150); assert.deepEqual(writes.slice(before), []); });
    await check('demo file picker never calls backend', async () => { const before = writes.length; await page.locator('.nav-item[data-nav="overview"]').click(); await page.locator('[data-action="open-apk"]').click(); await page.locator('label:has(input[name="apk-source"][value="path"])').click(); await page.locator('#apk-browse').click(); await page.waitForTimeout(150); assert.deepEqual(writes.slice(before), []); await page.keyboard.press('Escape'); });
    await check('empty, disconnected, and long-name states fit mobile', async () => {
      const previous = fixture.emulators, connection = { ...fixture.connection };
      try {
        fixture.emulators = []; fixture.connection.connected = false; fixture.connection.error = 'MuMu service is unavailable';
        await page.goto(base); await page.waitForSelector('#service-alert:not(.hidden)');
        assert.equal(await page.locator('#service-alert').isVisible(), true);
        assert.equal(await page.locator('[data-quick]').first().isDisabled(), true);
        assert.deepEqual(await layoutOverflow(page), []);
        fixture.emulators = [{ ...previous[0], name: 'A very long emulator instance name used to validate text truncation and flexible layout' }];
        fixture.connection.connected = true;
        await page.reload(); await page.waitForSelector('.device-card');
        assert.deepEqual(await layoutOverflow(page), []);
      } finally { fixture.emulators = previous; fixture.connection = connection; }
    });
    await check('remote login errors, success, and protected settings', async () => {
      let loggedIn = false, attempts = 0;
      const remotePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
      remotePage.on('pageerror', (error) => errors.push(error.message));
      try {
        await remotePage.route('**/api/**', async (route) => {
          const url = new URL(route.request().url());
          if (url.pathname === '/api/bootstrap') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...auth, local: false, authenticated: loggedIn }) });
          if (url.pathname === '/api/auth/login') {
            attempts++;
            if (attempts === 1) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Invalid account or password' }) });
            loggedIn = true;
            return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...auth, local: false }) });
          }
          return mockApi(route);
        });
        await remotePage.goto(base); await remotePage.waitForSelector('#login-form:not(.hidden)');
        assert.equal(await remotePage.locator('.app-shell').evaluate((n) => n.inert), true);
        assert.deepEqual(await layoutOverflow(remotePage), []);
        await remotePage.locator('#login-username').fill('tester'); await remotePage.locator('#login-password').fill('test-password-123');
        await remotePage.locator('#login-form [type="submit"]').click(); await remotePage.waitForSelector('#auth-error:not(.hidden)');
        assert.equal(await remotePage.locator('#login-form [type="submit"]').isEnabled(), true);
        await remotePage.screenshot({ path: path.join(output, 'login-error-390.png'), animations: 'disabled' });
        await remotePage.locator('#login-form [type="submit"]').click(); await remotePage.waitForSelector('.device-card');
        await remotePage.locator('.nav-item[data-nav="settings"]').click();
        assert.equal(await remotePage.locator('#setting-poll').isDisabled(), true);
        assert.equal(await remotePage.locator('#access-enabled').isDisabled(), true);
        assert.equal(await remotePage.locator('.credential-panel').isVisible(), false);
        assert.deepEqual(await layoutOverflow(remotePage), []);
      } finally { await remotePage.close(); }
    });
    await check('no uncaught browser errors after all states', async () => assert.deepEqual(errors, []));
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ results, errors, writes }, null, 2));
  } finally { await browser?.close(); await new Promise((resolve) => server.close(resolve)); }
  const failed = results.filter((result) => !result.passed);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed. Artifacts: ${output}`);
  if (failed.length) process.exitCode = 1;
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
