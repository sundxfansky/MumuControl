// Run with Playwright available in NODE_PATH; UI_ENGINE=webkit tests WebKit. All API traffic is mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const root = path.resolve(__dirname, '../..');
const web = path.join(root, 'src/MumuControl/wwwroot');
const chrome = process.env.UI_BROWSER || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(fs.existsSync);
const now = Date.now();
const later = new Date(now + 3600000).toISOString();
const auth = { authenticated: true, initialized: true, local: true, token: 'ui-test', username: 'tester' };
const state = {
  version: 'test', connection: { connected: true, lastUpdatedAt: new Date().toISOString() },
  settings: { pollIntervalSeconds: 3, previewIntervalSeconds: 10, port: 17830, closeToTray: true },
  emulators: [
    { index: 0, name: 'Running device', status: 'running', uptimeSeconds: 120, autoStopAt: later },
    { index: 1, name: 'Stopped device with a long name', status: 'stopped' },
    { index: 2, name: 'Starting device', status: 'starting' },
    { index: 3, name: 'Stopping device', status: 'stopping' },
    { index: 4, name: 'Second running device', status: 'running', uptimeSeconds: 300 },
    { index: 5, name: 'Unknown device', status: 'unknown' },
  ],
  tasks: [
    { id: 'pending', vmIndex: 0, action: 'stop', trigger: 'once', at: later, nextRunAt: later, enabled: true },
    { id: 'paused', vmIndex: 1, action: 'start', trigger: 'daily', at: '20:00', enabled: false },
    { id: 'failed', vmIndex: 2, action: 'start', trigger: 'once', at: later, lastRunAt: new Date().toISOString(), lastResult: '执行失败', enabled: false },
  ],
  quickStart: [], quickStartPresets: [], quickStartPresetId: null,
};
const requests = [];
const errors = [];
const checks = [];
let slowOperation = false;
let stateFailure = false;
// Small RGBA PNG fixture supported by both Chromium and WebKit.
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWN49vrDfxBmgDEAhnIPAcMUdngAAAAASUVORK5CYII=', 'base64');

(async () => {
  const useWebKit = process.env.UI_ENGINE === 'webkit';
  const browser = await (useWebKit ? webkit : chromium).launch({ headless: true, ...(!useWebKit && chrome ? { executablePath: chrome } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), name = url.pathname;
      if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
      if (name.startsWith('/api/')) {
        requests.push({ name, method: request.method(), body: request.postDataJSON() });
        const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
        if (name === '/api/bootstrap') return json(auth);
        if (name === '/api/state') return stateFailure ? json({ error: 'Disconnected' }, 503) : json(state);
        if (name === '/api/quick-start/presets') {
          const input = request.postDataJSON(), id = input.id || `preset-${state.quickStartPresets.length + 1}`;
          const preset = { id, name: input.name, items: input.items };
          state.quickStartPresets = [...state.quickStartPresets.filter(item => item.id !== id), preset];
          state.quickStartPresetId = id; state.quickStart = input.items; return json({ preset });
        }
        if (name === '/api/quick-start/select') {
          state.quickStartPresetId = request.postDataJSON().id;
          state.quickStart = state.quickStartPresets.find(item => item.id === state.quickStartPresetId)?.items || [];
          return json({ ok: true });
        }
        if (name.startsWith('/api/quick-start/presets/')) {
          const id = decodeURIComponent(name.split('/').at(-1)); state.quickStartPresets = state.quickStartPresets.filter(item => item.id !== id);
          state.quickStartPresetId = state.quickStartPresets[0]?.id || null; state.quickStart = state.quickStartPresets[0]?.items || [];
          return json({ ok: true });
        }
        if (name === '/api/quick-start/run') {
          await new Promise(resolve => setTimeout(resolve, 350));
          const id = request.postDataJSON().id;
          return json({ results: (state.quickStartPresets.find(item => item.id === id)?.items || []).map(item => ({ vmIndex: item.vmIndex, status: item.vmIndex === 0 ? 'skipped' : 'started', message: item.hideWindow ? '已发送启动指令，已隐藏窗口。' : '已发送启动指令。' })) });
        }
        if (name === '/api/logs') return json({ entries: [{ level: 'info', message: 'Operation completed', at: later }, { level: 'error', message: 'Operation failed', at: later }] });
        if (name === '/api/startup') return json({ supported: true, enabled: false });
        if (name === '/api/users') return json({ users: [{ id: 'admin', username: 'tester', isAdmin: true, simulatorIndexes: [] }, { id: 'member', username: 'member', isAdmin: false, simulatorIndexes: [0] }] });
        if (name === '/api/apk/jobs') return json({ jobs: [], active: false });
        if (/thumbnail|screenshot|capture/.test(name)) return route.fulfill({ contentType: 'image/png', body: image });
        if (slowOperation && /\/(start|stop)$/.test(name)) { await new Promise(resolve => setTimeout(resolve, 450)); return json({ error: 'Test operation failed' }, 503); }
        return json({ ok: true });
      }
      const file = name === '/' ? 'index.html' : name.slice(1);
      if (!['index.html', 'app.css', 'app.js', 'favicon.svg'].includes(file)) return route.abort();
      const type = { 'index.html': 'text/html', 'app.css': 'text/css', 'app.js': 'application/javascript', 'favicon.svg': 'image/svg+xml' }[file];
      return route.fulfill({ path: path.join(web, file), contentType: type });
    });
    const check = async (name, run) => {
      try { await run(); checks.push(name); console.log('PASS', name); }
      catch (error) {
        console.error('FAILED', name, 'page errors:', errors, 'preview:', await page.locator('#preview-message').textContent());
        throw error;
      }
    };
    const nav = name => page.locator(`.nav-item[data-nav="${name}"]`).click();
    const noOverflow = async () => {
      const result = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, bad: [...document.querySelectorAll('.button,.filter,.quick-action,.modal[open]')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 2).map(e => e.id || e.className) }));
      assert.ok(result.scroll <= result.width, JSON.stringify(result));
      assert.deepEqual(result.bad, [], JSON.stringify(result));
    };
    const visibleIcons = async () => {
      const icons = await page.locator('.app-icon').evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const style = getComputedStyle(node);
        const bounds = node instanceof SVGGraphicsElement ? node.getBBox() : { width: 0, height: 0 };
        return { name: node.dataset.iconName, svg: node.namespaceURI === 'http://www.w3.org/2000/svg', width: Number.parseFloat(style.width), height: Number.parseFloat(style.height), geometry: bounds.width + bounds.height, text: node.textContent, hidden: node.getAttribute('aria-hidden'), focusable: node.getAttribute('focusable') };
      }).filter(Boolean));
      assert.ok(icons.length > 0, 'expected visible icons');
      for (const icon of icons) {
        assert.ok(icon.svg && icon.geometry > 0 && icon.width > 0 && icon.height > 0, JSON.stringify(icon));
        assert.equal(icon.text, '', `icon ${icon.name} must not depend on a font glyph`);
        assert.equal(icon.hidden, 'true');
        assert.equal(icon.focusable, 'false');
      }
      return icons;
    };
    await page.goto('http://ui.test/');
    await page.waitForSelector('.device-card');
    await check('named quick-start presets save and switch independently with individual hide settings', async () => {
      assert.equal(await page.locator('#run-quick-start').isDisabled(), true);
      await page.locator('#configure-quick-start').click();
      const first = page.locator('.quick-start-target[data-index="0"]'), second = page.locator('.quick-start-target[data-index="1"]');
      await page.locator('#quick-start-name').fill('工作日');
      await first.locator('.quick-start-selected').check();
      await first.locator('.quick-start-auto').check();
      await first.locator('input[type="number"]').fill('45');
      await first.locator('.quick-start-hide-window').check();
      await second.locator('.quick-start-selected').check();
      assert.equal(await second.locator('input[type="number"]').isDisabled(), true);
      await page.locator('#save-quick-start').click();
      await page.waitForSelector('#quick-start-dialog', { state: 'hidden' });
      assert.equal(state.quickStartPresets[0].name, '工作日');
      assert.deepEqual(state.quickStartPresets[0].items, [{ vmIndex: 0, durationMinutes: 45, hideWindow: true }, { vmIndex: 1, durationMinutes: null, hideWindow: false }]);
      const workId = state.quickStartPresets[0].id;
      await page.locator('#configure-quick-start').click();
      await page.locator('#new-quick-start-preset').click();
      await page.locator('#quick-start-name').fill('夜间');
      await page.locator('.quick-start-target[data-index="4"] .quick-start-selected').check();
      await page.locator('#save-quick-start').click();
      await page.waitForSelector('#quick-start-dialog', { state: 'hidden' });
      assert.equal(state.quickStartPresets.length, 2);
      const nightId = state.quickStartPresetId;
      await page.locator('#quick-start-preset-select').selectOption(workId);
      await page.waitForFunction(id => window.document.querySelector('#quick-start-preset-select').value === id && window.document.querySelector('#quick-start-summary').textContent.includes('工作日'), workId);
      assert.equal(state.quickStartPresetId, workId);
      await page.locator('#configure-quick-start').click();
      assert.equal(await first.locator('input[type="number"]').inputValue(), '45');
      assert.equal(await first.locator('.quick-start-hide-window').isChecked(), true);
      await first.locator('input[type="number"]').fill('0');
      const saves = requests.filter(r => r.name === '/api/quick-start/presets').length;
      await page.locator('#save-quick-start').click();
      assert.equal(requests.filter(r => r.name === '/api/quick-start/presets').length, saves);
      await first.locator('input[type="number"]').fill('75');
      await page.waitForTimeout(3300);
      assert.equal(await first.locator('input[type="number"]').inputValue(), '75', 'polling must not reset an unsaved draft');
      const output = path.join(root, '.testdata-quick-start'); fs.mkdirSync(output, { recursive: true });
      await page.screenshot({ path: path.join(output, 'desktop-config.png') });
      await page.setViewportSize({ width: 390, height: 844 }); await noOverflow();
      await page.screenshot({ path: path.join(output, 'mobile-config.png') });
      await page.keyboard.press('Escape');
      await page.locator('#run-quick-start').click();
      assert.equal(await page.locator('#run-quick-start').isDisabled(), true);
      await page.locator('#run-quick-start').evaluate(e => e.click());
      await page.waitForFunction(() => document.querySelector('#quick-start-results').children.length === 2);
      assert.equal(requests.filter(r => r.name === '/api/quick-start/run').length, 1);
      assert.equal(requests.find(r => r.name === '/api/quick-start/run').body.id, workId);
      await page.locator('#configure-quick-start').click();
      assert.equal(await first.locator('input[type="number"]').inputValue(), '45', 'cancel must discard draft');
      await page.keyboard.press('Escape');
      page.once('dialog', dialog => dialog.accept());
      await page.locator('#quick-start-preset-select').selectOption(nightId);
      await page.waitForFunction(id => window.document.querySelector('#quick-start-preset-select').value === id, nightId);
      await page.locator('#configure-quick-start').click();
      await page.locator('#delete-quick-start-preset').click();
      assert.equal(state.quickStartPresets.length, 1);
      await page.locator('#quick-start-preset-select').selectOption(workId);
      page.once('dialog', dialog => dialog.accept());
      await page.locator('#configure-quick-start').click(); await page.locator('#delete-quick-start-preset').click();
      assert.equal(state.quickStartPresets.length, 0);
      await page.waitForFunction(() => document.querySelector('#quick-start-preset-select').options.length === 1 && !document.querySelector('#quick-start-preset-select').value);
      assert.equal(await page.locator('#run-quick-start').isDisabled(), true);
      await page.setViewportSize({ width: 1280, height: 840 });
    });
    await check('font-independent icons and accessible dialogs', async () => {
      assert.equal(await page.locator('.system-icon').count(), 0);
      assert.ok(await page.locator('svg.app-icon').count() > 30);
      assert.equal(await page.locator('dialog:not([aria-labelledby])').count(), 0);
      assert.equal(await page.locator('#preview-save svg.app-icon').count(), 1);
      const before = await visibleIcons();
      await page.addStyleTag({ content: '* { font-family: sans-serif !important; }' });
      const after = await visibleIcons();
      assert.deepEqual(after.map(i => [i.name, i.width, i.height, i.geometry]), before.map(i => [i.name, i.width, i.height, i.geometry]));
      const spinner = await page.locator('.spinning svg.app-icon').first().evaluate(node => {
        const style = getComputedStyle(node);
        return { origin: style.transformOrigin.split(' ').map(Number.parseFloat), width: Number.parseFloat(style.width), height: Number.parseFloat(style.height), animation: style.animationName };
      });
      assert.deepEqual(spinner.origin.slice(0, 2), [spinner.width / 2, spinner.height / 2]);
      assert.equal(spinner.animation, 'spin');
    });
    await check('search, empty state and reset', async () => {
      await page.locator('#device-search').fill('not found');
      assert.equal(await page.locator('.device-card').count(), 0);
      await page.locator('#emulator-grid .button').click();
      assert.equal(await page.locator('.device-card').count(), 6);
      await page.locator('#device-search').fill('Stopped');
      assert.equal(await page.locator('.device-card').count(), 1);
      await page.locator('#device-search').fill('');
    });
    await check('filters and view selection', async () => {
      await page.locator('[data-filter="running"]').click();
      assert.equal(await page.locator('.device-card').count(), 2);
      assert.equal(await page.locator('[data-filter="running"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-view="list"]').click();
      assert.equal(await page.locator('[data-view="list"]').getAttribute('aria-pressed'), 'true');
      await page.locator('[data-view="grid"]').click();
      await page.locator('[data-filter="all"]').click();
    });
    await check('device busy state and recovery', async () => {
      slowOperation = true;
      await page.locator('[data-device-index="1"] .start').click();
      assert.equal(await page.locator('[data-device-index="1"] .start').isDisabled(), true);
      assert.equal(await page.locator('[data-device-index="1"] .start').getAttribute('class').then(c => c.includes('spinning')), true);
      await page.waitForFunction(() => !document.querySelector('[data-device-index="1"] .start').disabled);
      assert.equal(requests.filter(r => r.name === '/api/emulators/1/start').length, 1);
      assert.ok(await page.locator('.toast.error').count());
      slowOperation = false;
    });
    await check('immediate restart is available only for running devices', async () => {
      assert.equal(await page.locator('[data-device-index="1"] .restart-now').count(), 0);
      await page.locator('[data-device-index="0"] .restart-now').click();
      await page.waitForFunction(() => !document.querySelector('[data-device-index="0"] .restart-now').disabled);
      assert.equal(requests.filter(r => r.name === '/api/emulators/0/restart' && r.method === 'POST').length, 1);
    });
    await check('stable focus when polled devices reorder', async () => {
      await page.locator('[data-device-index="1"] .schedule').focus();
      await page.locator('#device-sort').selectOption('frequency');
      state.emulators.find(d => d.index === 5).startCount = 10;
      await page.locator('[data-device-index="1"] .schedule').focus();
      await page.waitForFunction(() => document.querySelector('.device-card').dataset.deviceIndex === '5');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.focusKey), 'device-1-schedule');
      await page.locator('#device-sort').selectOption('index');
    });
    await check('schedule modes, custom validation and submit', async () => {
      await page.locator('[data-action="open-task"]').first().click();
      await page.locator('#task-duration').selectOption('custom');
      await page.locator('#task-custom-duration').fill('0');
      assert.equal(await page.locator('#task-form').evaluate(f => f.checkValidity()), false);
      await page.locator('input[name="action"][value="stop"]').check();
      assert.equal(await page.locator('#task-custom-duration').isDisabled(), true);
      assert.equal(await page.locator('#task-form').evaluate(f => f.checkValidity()), true);
      await page.locator('#task-trigger').selectOption('daily');
      assert.equal(await page.locator('#task-time').getAttribute('type'), 'time');
      await page.locator('#task-form [type="submit"]').click();
      await page.waitForFunction(() => !document.querySelector('#task-dialog').open);
      const task = requests.find(r => r.name === '/api/tasks');
      assert.equal(task.body.action, 'stop'); assert.equal(task.body.trigger, 'daily'); assert.equal(task.body.durationMinutes, null);
    });
    await check('compact shortcuts, no thumbnails, and interval restart', async () => {
      await page.locator('[data-view="list"]').click();
      assert.equal(await page.locator('.device-visual:visible').count(), 0);
      assert.equal(await page.locator('#emulator-grid img').count(), 0);
      await page.locator('[data-device-index="1"] .quick60').click();
      await page.waitForFunction(() => !document.querySelector('[data-device-index="1"] .quick60').disabled);
      assert.equal(requests.filter(r => r.name === '/api/emulators/1/start').at(-1).body.durationMinutes, 60);
      await page.locator('[data-device-index="1"] .restart60').click();
      await page.waitForFunction(() => !document.querySelector('[data-device-index="1"] .restart60').disabled);
      const task = requests.filter(r => r.name === '/api/tasks').at(-1).body;
      assert.equal(task.action, 'restart'); assert.equal(task.repeatMinutes, 60); assert.equal(task.trigger, 'interval');
      await page.locator('[data-device-index="1"] .schedule').click();
      await page.locator('input[name="action"][value="restart"]').check();
      await page.locator('#task-trigger').selectOption('interval');
      await page.locator('#task-repeat').selectOption('custom');
      await page.locator('#task-custom-repeat').fill('45');
      await page.locator('#task-form [type="submit"]').click();
      await page.waitForFunction(() => !document.querySelector('#task-dialog').open);
      assert.equal(requests.filter(r => r.name === '/api/tasks').at(-1).body.repeatMinutes, 45);
      await page.locator('[data-view="grid"]').click();
    });
    await check('list density toggles previews and keeps every row full width', async () => {
      await page.locator('[data-view="list"]').click();
      assert.equal(await page.locator('#list-density-control').isVisible(), true);
      for (const compact of [false, true]) {
        await page.locator('#list-compact').setChecked(compact);
        assert.equal(await page.locator('[data-device-index="0"] .device-visual').isVisible(), !compact);
        assert.equal(await page.evaluate(() => localStorage.getItem('mumu-list-compact')), String(compact));
        const widths = await page.locator('#emulator-grid').evaluate(grid => ({ parent: grid.getBoundingClientRect().width, rows: [...grid.querySelectorAll('.device-card')].map(row => row.getBoundingClientRect().width) }));
        assert.ok(widths.rows.every(width => Math.abs(width - widths.parent) < 2));
        await noOverflow();
        fs.mkdirSync(path.join(root, '.testdata-ui-validation'), { recursive: true });
        await page.screenshot({ path: path.join(root, '.testdata-ui-validation', compact ? 'list-compact.png' : 'list-comfortable.png'), fullPage: true });
      }
      await page.locator('[data-view="grid"]').click();
      assert.equal(await page.locator('#list-density-control').isVisible(), false);
    });
    await check('dialog escape, background click and stopped controls', async () => {
      await page.locator('[data-device-index="1"] .device-more').click();
      assert.equal(await page.locator('#device-set-timer').isDisabled(), true);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#device-dialog').evaluate(d => d.open), false);
      await page.locator('[data-action="open-task"]').first().click();
      await page.mouse.click(5, 5);
      assert.equal(await page.locator('#task-dialog').evaluate(d => d.open), false);
    });
    await check('APK selection, source switch and modal feedback', async () => {
      await page.locator('[data-action="open-apk"]').click();
      await page.waitForFunction(() => !document.querySelector('#apk-submit').disabled);
      await page.locator('#apk-targets input').first().check();
      assert.equal(await page.locator('#apk-select-all').evaluate(i => i.indeterminate), true);
      await page.locator('#apk-select-all').check();
      assert.equal(await page.locator('#apk-targets input:checked').count(), 2);
      await page.locator('input[name="apk-source"][value="url"]').check();
      assert.equal(await page.locator('[data-apk-source="url"]').isVisible(), true);
      await page.locator('#apk-submit').click();
      assert.equal(await page.locator('#apk-dialog #toast-region .toast.error').count() > 0, true);
      await page.keyboard.press('Escape');
      await page.waitForSelector('body > #toast-region');
      assert.equal(await page.locator('body > #toast-region').count(), 1);
    });
    await check('preview image and refresh cleanup', async () => {
      await page.locator('[data-device-index="0"] .preview-launch').click();
      await page.waitForFunction(() => document.querySelector('#preview-image').naturalWidth > 0);
      await page.locator('#preview-refresh').click();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#preview-image').hasAttribute('src'));
    });
    await check('task, log and settings states', async () => {
      await nav('tasks'); assert.equal(await page.locator('.task-state.failed').count(), 1); assert.equal(await page.locator('.task-state.paused').count(), 1);
      await nav('logs'); await page.waitForSelector('.log-indicator.error'); assert.equal(await page.locator('.log-indicator.error').count(), 1);
      await nav('settings'); await page.locator('#setting-poll').selectOption('10');
      assert.ok((await page.locator('#settings-feedback').textContent()).includes('未保存'));
      await page.locator('#refresh-button').click();
      assert.equal(await page.locator('#setting-poll').inputValue(), '10');
    });
    await check('iPhone-width navigation and dynamic icons without Windows fonts', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await nav('overview');
      await visibleIcons(); await noOverflow();
      assert.equal(await page.locator('.nav-item.active svg.app-icon').isVisible(), true);
      for (const selector of ['[data-device-index="0"] .device-more', '[data-device-index="0"] .preview-launch']) {
        await page.locator(selector).click(); await visibleIcons(); await noOverflow(); await page.keyboard.press('Escape');
      }
      await nav('users'); await page.waitForSelector('.user-row');
      await visibleIcons(); await noOverflow();
      await page.locator('.user-actions .button.secondary').click();
      await visibleIcons(); await noOverflow();
      assert.equal(await page.locator('#save-user svg.app-icon').isVisible(), true);
      await page.keyboard.press('Escape');
      await nav('overview');
      const output = path.join(root, '.testdata-icons'); fs.mkdirSync(output, { recursive: true });
      await page.screenshot({ path: path.join(output, `${useWebKit ? 'webkit' : 'chromium'}-390.png`), fullPage: true, animations: 'disabled' });
    });
    for (const width of [360, 390, 620, 860, 1280, 1920]) {
      await check(`responsive pages and dialogs at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 900 });
        for (const section of ['overview', 'tasks', 'logs', 'settings']) { await nav(section); await noOverflow(); }
        await nav('overview');
        for (const view of ['list', 'grid']) { await page.locator(`[data-view="${view}"]`).click(); await noOverflow(); if (view === 'list') { await page.locator('#list-compact').uncheck(); await noOverflow(); await page.locator('#list-compact').check(); } }
        await page.locator('#configure-quick-start').click(); await noOverflow(); await page.keyboard.press('Escape');
        for (const dialog of ['task', 'apk']) {
          await page.locator(`[data-action="open-${dialog}"]`).first().click(); await noOverflow(); await page.keyboard.press('Escape');
        }
      });
    }
    await check('reduced motion', async () => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await nav('tasks');
      assert.equal(await page.locator('#page-tasks').evaluate(e => getComputedStyle(e).animationName), 'none');
    });
    await check('connection error and recovery', async () => {
      await nav('overview'); stateFailure = true; await page.locator('#refresh-button').click();
      await page.waitForSelector('#service-alert:not(.hidden)');
      assert.equal(await page.locator('#service-alert').isVisible(), true);
      stateFailure = false; await page.locator('#refresh-button').click();
      await page.waitForSelector('#service-alert.hidden', { state: 'attached' });
      assert.equal(await page.locator('#service-alert').isVisible(), false);
    });
    assert.deepEqual(errors, []);
    console.log(`${checks.length} ${useWebKit ? 'WebKit' : 'Chromium'} browser checks passed; zero JavaScript errors. All API requests were intercepted.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
