// Run from the repository root with Playwright installed or available in NODE_PATH:
//   node docs/capture-screenshots.cjs
// Optional: UI_BROWSER=/path/to/chrome. Every request is fulfilled locally or aborted.
// These are screenshots of the shipped interface with fictional demonstration data.
// The emulator display is an explicitly labelled placeholder, not a device capture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const web = path.join(root, 'src/MumuControl/wwwroot');
const output = path.join(__dirname, 'images');
const browserPath = process.env.UI_BROWSER || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(fs.existsSync);
const now = new Date('2026-12-02T02:30:00.000Z').getTime();
const after = minutes => new Date(now + minutes * 60000).toISOString();
const preset = {
  id: 'daily-demo', name: '日常运行', items: [
    { vmIndex: 0, durationMinutes: 60, hideWindow: true },
    { vmIndex: 1, durationMinutes: 30, hideWindow: false },
    { vmIndex: 2, durationMinutes: null, hideWindow: true },
  ],
};
const auth = {
  authenticated: true, initialized: true, local: true, token: 'documentation-only',
  username: 'admin', isAdmin: true, remoteEnabled: true, remotePort: 17831,
  publicOrigin: 'https://mumu.example.com', remoteUrls: ['https://mumu.example.com'],
};
const fixture = {
  version: '1.1.1', connection: { connected: true, lastUpdatedAt: new Date(now).toISOString() },
  settings: { managerPath: 'C:\\Program Files\\Netease\\MuMuPlayer-12.0\\shell\\MuMuManager.exe', pollIntervalSeconds: 5, previewIntervalSeconds: 3, port: 17830, closeToTray: true },
  emulators: [
    { index: 0, name: '日常运行', status: 'running', adbPort: 16384, uptimeSeconds: 2527, autoStopAt: after(25) },
    { index: 1, name: '应用测试', status: 'running', adbPort: 16416, uptimeSeconds: 1092 },
    { index: 2, name: '备用实例', status: 'stopped', adbPort: 16448 },
    { index: 3, name: '夜间任务', status: 'stopped', adbPort: 16480 },
  ],
  tasks: [
    { id: 'stop-demo', vmIndex: 0, action: 'stop', trigger: 'once', at: after(25), nextRunAt: after(25), enabled: true },
    { id: 'restart-demo', vmIndex: 1, action: 'restart', trigger: 'interval', repeatMinutes: 60, at: after(60), nextRunAt: after(60), enabled: true },
    { id: 'night-demo', vmIndex: 3, action: 'start', trigger: 'daily', at: '20:00', nextRunAt: after(570), durationMinutes: 120, hideWindow: true, enabled: true },
  ],
  quickStart: preset.items, quickStartPresets: [preset, { id: 'night-preset', name: '夜间任务', items: [{ vmIndex: 3, durationMinutes: 120, hideWindow: true }] }], quickStartPresetId: preset.id,
};
const users = [
  { id: 'admin-demo', username: 'admin', isAdmin: true, simulatorIndexes: [] },
  { id: 'tester-demo', username: 'demo', isAdmin: false, simulatorIndexes: [1, 2] },
  { id: 'night-user', username: 'night', isAdmin: false, simulatorIndexes: [3] },
];
const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#233968"/><stop offset="1" stop-color="#466bb0"/></linearGradient></defs>
  <rect width="1280" height="720" fill="url(#bg)"/>
  <circle cx="1080" cy="130" r="290" fill="#7298dc" opacity=".16"/><circle cx="150" cy="690" r="340" fill="#7995e6" opacity=".13"/>
  <rect x="88" y="80" width="1104" height="560" rx="32" fill="#ffffff" fill-opacity=".04" stroke="#ffffff" stroke-opacity=".13"/>
  <g fill="none" stroke="#c3d3f5" stroke-width="8"><rect x="580" y="172" width="120" height="88" rx="12"/><path d="M640 260v26m-36 0h72"/></g>
  <g font-family="Microsoft YaHei, sans-serif" text-anchor="middle"><text x="640" y="373" fill="white" font-size="52">示例画面</text>
  <text x="640" y="432" fill="#c6d6f5" font-size="25">连接模拟器后显示实际内容</text>
  <text x="640" y="568" fill="#afc5ef" font-size="22">MuMu Control · 功能演示</text></g>
</svg>`;

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(browserPath ? { executablePath: browserPath } : {}) });
  const errors = [], unexpected = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 2, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.clock.setFixedTime(now);
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), name = url.pathname;
      const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      // Never connect to a live service, including localhost. All writes fail closed.
      if (url.origin !== 'http://mumu-docs.test' || request.method() !== 'GET') { unexpected.push(`${request.method()} ${request.url()}`); return route.abort(); }
      if (name === '/api/bootstrap') return json(auth);
      if (name === '/api/state') return json(fixture);
      if (name === '/api/users') return json({ users });
      if (name === '/api/startup') return json({ supported: true, enabled: true });
      if (name === '/api/apk/jobs') return json({ jobs: [], active: false });
      if (name === '/api/logs') return json({ entries: [
        { at: after(-2), level: 'info', message: '快捷启动「日常运行」已完成：启动 2 个，跳过 1 个。' },
        { at: after(-5), level: 'info', message: '应用测试：已创建每 60 分钟重启任务。' },
        { at: after(-18), level: 'info', message: '应用测试：启动成功。' },
        { at: after(-42), level: 'info', message: '日常运行：启动成功，60 分钟后自动停止。' },
      ] });
      if (/^\/api\/emulators\/\d+\/(thumbnail|screenshot)$/.test(name)) return route.fulfill({ contentType: 'image/svg+xml', body: picture });
      if (/^\/api\/emulators\/\d+\/apps$/.test(name)) return json({ apps: [
        { packageName: 'com.example.demo', label: 'com.example.demo', running: true },
        { packageName: 'com.example.viewer', label: 'com.example.viewer', running: false },
      ] });
      const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'application/javascript'], '/app.css': ['app.css', 'text/css'], '/favicon.svg': ['favicon.svg', 'image/svg+xml'] };
      if (files[name]) return route.fulfill({ path: path.join(web, files[name][0]), contentType: files[name][1] });
      unexpected.push(`${request.method()} ${request.url()}`); return route.abort();
    });
    const capture = async (name, fullPage = false) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      assert.deepEqual(errors, [], 'Screenshot page has JavaScript errors');
      assert.deepEqual(unexpected, [], 'Screenshot attempted an unmocked request');
      const layout = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, dialogs: [...document.querySelectorAll('dialog[open]')].map(d => ({ height: d.clientHeight, scroll: d.scrollHeight })) }));
      assert.ok(layout.scroll <= layout.width, `Horizontal overflow: ${JSON.stringify(layout)}`);
      assert.ok(layout.dialogs.every(d => d.scroll <= d.height + 2), `Cropped dialog: ${JSON.stringify(layout)}`);
      const dialog = page.locator('dialog[open]');
      let clip;
      if (await dialog.count()) {
        const box = await dialog.boundingBox(), viewport = page.viewportSize(), margin = 32;
        const x = Math.max(0, box.x - margin), y = Math.max(0, box.y - margin);
        clip = { x, y, width: Math.min(viewport.width - x, box.width + margin * 2), height: Math.min(viewport.height - y, box.height + margin * 2) };
      }
      await page.screenshot({ path: path.join(output, `${name}.png`), fullPage, clip, animations: 'disabled' });
      console.log(`Captured ${name}.png`);
    };
    const nav = name => page.locator(`.nav-item[data-nav="${name}"]`).click();
    const close = id => page.locator(`[data-close="${id}"]`).first().click();
    await page.goto('http://mumu-docs.test/');
    await page.waitForSelector('.device-card');
    await page.waitForFunction(() => [...document.querySelectorAll('.device-thumb')].every(img => img.complete && img.naturalWidth > 0));
    await capture('overview', true);
    await page.locator('[data-view="list"]').click();
    await capture('compact-list', true);
    await page.locator('[data-view="grid"]').click();
    await page.setViewportSize({ width: 1440, height: 1400 });
    await page.locator('#configure-quick-start').click();
    assert.ok(await page.locator('#quick-start-targets').evaluate(e => e.scrollHeight <= e.clientHeight + 2), 'Quick-start rows must all fit');
    await capture('quick-start');
    await close('quick-start-dialog');
    await page.setViewportSize({ width: 1440, height: 1050 });
    await nav('tasks');
    await capture('tasks');
    await page.locator('#page-tasks [data-action="open-task"]').click();
    await page.locator('#task-device').selectOption('1');
    await page.locator('input[name="action"][value="restart"]').check();
    await page.locator('#task-trigger').selectOption('interval');
    await page.locator('#task-repeat').selectOption('60');
    await capture('schedules');
    await close('task-dialog');
    await nav('overview');
    await page.locator('.preview-launch').first().click();
    await page.waitForSelector('#preview-image:not(.hidden)');
    await page.locator('#preview-control').check();
    await page.waitForSelector('.preview-app-row');
    await capture('screen-control');
    await close('preview-dialog');
    await page.locator('[data-action="open-apk"]').click();
    await page.locator('#apk-select-all').check();
    await page.locator('input[name="apk-source"][value="url"]').check();
    await page.locator('#apk-url').fill('https://example.com/demo.apk');
    await capture('apk-install');
    await close('apk-dialog');
    await nav('users');
    await page.waitForSelector('.user-row');
    await capture('users');
    await page.getByRole('button', { name: '编辑权限', exact: true }).first().click();
    await capture('user-permissions');
    await close('user-dialog');
    await nav('settings');
    await capture('settings', true);
    await nav('logs');
    await page.waitForSelector('#log-list > *');
    await capture('logs');
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    console.log('All screenshots use isolated fixtures; no live services were contacted.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
