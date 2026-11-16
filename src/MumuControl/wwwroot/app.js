/* MuMu Control: no framework, no external assets, no background image polling. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // Inline vector paths work on iOS, Android and Windows without an installed icon font.
  const iconPaths = {
    grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M7 3v4 M17 3v4 M3 11h18 M7 15h2 M15 15h2',
    activity: 'M3 12h4l3-8 4 16 3-8h4',
    settings: 'M10 3h4l.6 2.5 2 .9 2.3-.8 2 3.4-1.8 1.7v2.6L21 15l-2 3.4-2.3-.8-2 .9L14 21h-4l-.6-2.5-2-.9-2.3.8L3 15l1.9-1.7v-2.6L3 9l2.1-3.4 2.3.8 2-.9z M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
    leaf: 'M20 3C10 2 4 6 4 12a7 7 0 0 0 7 7c6 0 9-6 9-16z M3 21 15 9',
    refresh: 'M20 7a9 9 0 0 0-15-1L3 9 M3 4v5h5 M4 17a9 9 0 0 0 15 1l2-3 M16 15h5v5',
    plus: 'M12 5v14 M5 12h14',
    layers: 'm12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
    play: 'm7 4 14 8-14 8z',
    clock: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0 M12 7v5l3 2',
    search: 'M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0 M15 15l6 6',
    list: 'M4 6h1 M9 6h11 M4 12h1 M9 12h11 M4 18h1 M9 18h11',
    zap: 'm13 2-9 12h7l-1 8 10-13h-7z',
    'arrow-up-right': 'M6 18 18 6 M6 6h12v12',
    info: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0 M12 11v6 M12 7v.1',
    'chevron-right': 'm9 5 7 7-7 7',
    shield: 'm12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z M8 12l3 3 5-6',
    link: 'm10 7 3-3a5 5 0 0 1 7 7l-3 3 M14 17l-3 3a5 5 0 0 1-7-7l3-3 M8 16l8-8',
    check: 'm4 12 5 5L20 6',
    x: 'm6 6 12 12 M18 6 6 18',
    square: 'M5 5h14v14H5z',
    monitor: 'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M12 17v4 M8 21h8',
    power: 'M12 3v9 M6 6a8 8 0 1 0 12 0',
    more: 'M5 12h.1 M12 12h.1 M19 12h.1',
    trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
    minimize: 'M5 12h14',
    home: 'm3 10 9-7 9 7 M5 9v12h5v-7h4v7h5V9',
    'arrow-left': 'M20 12H4 M11 5l-7 7 7 7',
    pause: 'M6 4h4v16H6z M14 4h4v16h-4z',
    download: 'M12 3v12 M7 10l5 5 5-5 M4 15v6h16v-6',
    upload: 'M12 15V3 M7 8l5-5 5 5 M4 15v6h16v-6',
    package: 'm12 3 9 5v9l-9 5-9-5V8z M3 8l9 5 9-5 M12 13v9 M7.5 5.5l9 5V15',
    folder: 'M3 7V4h6l3 3h9v13H3z',
  };
  function icon(name) {
    const namespace = 'http://www.w3.org/2000/svg';
    const node = document.createElementNS(namespace, 'svg');
    node.setAttribute('class', 'app-icon'); node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('width', '24'); node.setAttribute('height', '24');
    node.setAttribute('aria-hidden', 'true'); node.setAttribute('focusable', 'false');
    node.setAttribute('fill', 'none'); node.setAttribute('stroke', 'currentColor');
    node.setAttribute('stroke-width', '1.8'); node.setAttribute('stroke-linecap', 'round'); node.setAttribute('stroke-linejoin', 'round');
    const resolved = Object.prototype.hasOwnProperty.call(iconPaths, name) ? name : 'info';
    node.setAttribute('data-icon-name', resolved);
    const path = document.createElementNS(namespace, 'path'); path.setAttribute('d', iconPaths[resolved]); node.append(path);
    return node;
  }
  document.querySelectorAll('[data-icon]').forEach((el) => el.replaceChildren(icon(el.dataset.icon)));
  function el(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
  function button(label, className, iconName, onClick) { const b = el('button', className); b.type = 'button'; if (iconName) b.append(icon(iconName)); if (label) b.append(document.createTextNode(label)); b.addEventListener('click', onClick); return b; }
  const demo = new URLSearchParams(location.search).get('demo') === '1';
  let state = { emulators: [], tasks: [], settings: {}, connection: {}, metrics: {} };
  let token = '', auth = { initialized: false, authenticated: false, local: false, username: '' }, pollTimer = 0, polling = false, page = 'overview', filter = 'all', view = 'grid', logs = [];
  let deviceSort = 'index', compactList = true;
  try { compactList = localStorage.getItem('mumu-list-compact') !== 'false'; view = localStorage.getItem('mumu-view') === 'list' ? 'list' : 'grid'; deviceSort = localStorage.getItem('mumu-sort') === 'frequency' ? 'frequency' : 'index'; } catch {}
  let selectedDevice = null, previewDevice = null, previewTimer = 0, previewRequest = null, previewObjectUrl = null, previewGeneration = 0;
  let previewControl = false, previewFrameReady = false, previewGesture = null, previewInputRequest = null;
  let previewApps = [], previewAppsBusy = false;
  const previewPointers = new Set();
  const thumbs = new Map(); let thumbTimer = 0;
  let settingsDirty = false, firstSettings = true, accessDirty = false, startup = { supported: false, enabled: false };
  let users = [], editingUser = null, deletingUser = null, loadingUsers = false, authGeneration = 0;
  function canManageUsers() { return auth.authenticated && (auth.local || auth.isAdmin || auth.role === 'admin'); }
  const pending = new Map(), pendingTasks = new Set();
  let quickStartBusy = false;
  const statusLabels = { running: '运行中', stopped: '已停止', starting: '启动中', stopping: '停止中', error: '运行异常', unknown: '状态未知' };
  const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  function safeDate(value) { if (value === null || value === undefined || value === '') return null; const d = new Date(value); return Number.isFinite(d.getTime()) ? d : null; }
  function dateText(value) { const d = safeDate(value); return d ? dateFormat.format(d) : '时间待定'; }
  function taskDate(task) { if (task.nextRunAt) return safeDate(task.nextRunAt); if (task.trigger === 'once') return safeDate(task.at); return null; }
  function nextTasks() { return state.tasks.filter((t) => t.enabled && (!t.lastRunAt || t.trigger !== 'once') && taskDate(t)).sort((a, b) => taskDate(a) - taskDate(b)); }
  function deviceName(index) { return state.emulators.find((d) => String(d.index) === String(index))?.name || `模拟器 #${index}`; }
  function runtime(seconds) { seconds = Math.max(0, Math.floor(Number(seconds) || 0)); const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60; return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':'); }
  function uptime(device) {
    const reported = Number(device.uptimeSeconds);
    if (device.uptimeSeconds !== null && device.uptimeSeconds !== undefined && Number.isFinite(reported)) return Math.max(0, reported);
    const started = safeDate(device.startedAt);
    return device.status === 'running' && started ? Math.max(0, (Date.now() - started.getTime()) / 1000) : null;
  }
  function toast(message, error = false) {
    const node = el('div', `toast${error ? ' error' : ''}`), region = $('toast-region');
    // A modal's top layer otherwise hides feedback rendered on the document body.
    (document.querySelector('dialog[open]') || document.body).append(region);
    node.append(icon(error ? 'info' : 'check'), el('span', '', message)); region.append(node);
    while (region.children.length > 3) region.firstElementChild.remove();
    setTimeout(() => node.remove(), 5500);
  }
  function setBusy(control, busy, spinning = false) { control.disabled = busy; control.setAttribute('aria-busy', String(busy)); control.classList.toggle('busy', busy); control.classList.toggle('spinning', busy && spinning); }
  function focusKey(container) { return container.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null; }
  function restoreFocus(container, key) { if (key) [...container.querySelectorAll('[data-focus-key]')].find((node) => node.dataset.focusKey === key && !node.disabled)?.focus({ preventScroll: true }); }
  async function api(path, options = {}) {
    const generation = authGeneration;
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), options.timeout || 25000);
    try {
      const mutation = options.method && options.method !== 'GET';
      const headers = { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(mutation && token && !options.skipToken ? { 'X-Mumu-Token': token } : {}) };
      const response = await fetch(path, { ...options, headers, signal: controller.signal, cache: 'no-store', body: options.body === undefined ? undefined : JSON.stringify(options.body) });
      const data = await response.json().catch(() => ({}));
      if (generation !== authGeneration) throw new Error('会话已更换，请重试。');
      if (!response.ok) { if (response.status === 401 && !path.startsWith('/api/auth/') && path !== '/api/bootstrap') { auth.authenticated = false; token = ''; setAuthGate('login', '会话已结束，请重新登录。'); } const error = new Error(data.error || `请求失败（${response.status}）`); error.status = response.status; throw error; }
      return data;
    } catch (error) { if (error.name === 'AbortError') throw new Error('本地服务响应超时，请稍后重试。'); throw error; }
    finally { clearTimeout(timeout); }
  }
  function setAuthGate(mode, message = '') {
    const gate = $('auth-gate'); if (!gate) return;
    clearTimeout(pollTimer); stopPreview(); stopThumbs(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelector('.app-shell').inert = true; document.body.classList.add('auth-pending');
    clearSessionView();
    gate.classList.remove('hidden'); $('login-form').classList.toggle('hidden', mode !== 'login'); $('setup-form').classList.toggle('hidden', mode !== 'setup');
    $('auth-title').textContent = mode === 'setup' ? '初始化控制台' : mode === 'blocked' ? '等待本机初始化' : '登录控制台'; $('auth-subtitle').textContent = mode === 'setup' ? '创建本机账户后即可开始使用。' : mode === 'blocked' ? '请在运行 MuMu Control 的电脑上创建账户。' : '请输入账户密码继续。';
    $('auth-error').textContent = message; $('auth-error').classList.toggle('hidden', !message);
    if (mode !== 'blocked') setTimeout(() => (mode === 'setup' ? $('setup-username') : $('login-username'))?.focus(), 30);
  }
  function hideAuthGate() { $('auth-gate')?.classList.add('hidden'); document.querySelector('.app-shell').inert = false; document.body.classList.remove('auth-pending'); }
  function clearSessionView() {
    authGeneration++; clearTimeout(apkTimer); apkJobId = null; apkBusy = false; apkOpening = false;
    state = { emulators: [], tasks: [], settings: {}, connection: {}, metrics: {} }; logs = []; users = []; selectedDevice = null; editingUser = null; deletingUser = null;
    pending.clear(); pendingTasks.clear(); settingsDirty = false; accessDirty = false; firstSettings = true;
    quickStartBusy = false; $('quick-start-results').replaceChildren(); $('quick-start-targets').replaceChildren();
    $('device-search').value = ''; filter = 'all'; $('credential-username').value = ''; $('credential-current').value = ''; $('credential-password').value = ''; $('user-form').reset();
    ['emulator-grid', 'task-list', 'upcoming-tasks', 'log-list', 'user-list', 'apk-results', 'apk-targets', 'user-targets'].forEach((id) => $(id).replaceChildren());
    $('toast-region').replaceChildren(); $('users-nav').classList.add('hidden');
    document.querySelectorAll('[data-filter]').forEach((b) => { const active = b.dataset.filter === 'all'; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
    render(); navigate('overview');
  }
  function applyAuth(data) {
    auth = { ...auth, ...(data || {}), local: data?.local ?? data?.isLocal ?? auth.local }; if (data?.token) token = data.token; if (auth.authenticated) hideAuthGate();
    $('access-label').textContent = auth.local ? '本机管理 · 免登录' : `${auth.username || '远程账户'} · ${canManageUsers() ? '管理员' : '普通用户'}`;
    $('access-label').title = $('access-label').textContent;
    $('users-nav').classList.toggle('hidden', !canManageUsers());
    if (page === 'users' && !canManageUsers()) navigate('overview');
    // Local access has no login, so there is nothing to log out of.
    $('logout-button').classList.toggle('hidden', auth.local); $('logout-settings').classList.toggle('hidden', auth.local);
    renderAccess();
  }
  function renderAccess() {
    const enabled = Boolean(auth.remoteEnabled); const details = $('access-details'); if (!details) return;
    if (!accessDirty) { $('access-enabled').checked = enabled; $('access-port').value = auth.remotePort || 17831; $('access-origin').value = auth.publicOrigin || ''; } details.classList.toggle('hidden', !auth.local); $('access-status').textContent = enabled ? '远程 HTTP 服务已启用，使用账户密码登录；可通过自己的反向代理提供 HTTPS。' : '默认关闭。启用后使用下方访问地址登录。';
    $('setup-remote-label').textContent = `同时启用远程 HTTP 访问（端口 ${auth.remotePort || 17831}）`;
    const urls = Array.isArray(auth.remoteUrls) ? auth.remoteUrls : auth.remoteUrls ? [auth.remoteUrls] : []; $('access-url').textContent = urls.join('  ·  ') || (enabled ? `http://${location.hostname || 'localhost'}:${auth.remotePort || 17831}` : '—');
    $('proxy-port').textContent = auth.remotePort || 17831; $('proxy-local-port').textContent = state.settings.port || 17830;
    if ($('credential-username') && !$('credential-username').value) $('credential-username').value = auth.username || '';
    document.querySelectorAll('#settings-form input, #settings-form select, #settings-form button').forEach((field) => {
      if (!auth.local && !demo && !field.id.startsWith('logout') && !field.disabled) { field.disabled = true; field.dataset.accessLocked = '1'; }
      else if ((auth.local || demo) && field.dataset.accessLocked) { field.disabled = false; delete field.dataset.accessLocked; }
    });
    $('access-status').textContent = auth.local ? $('access-status').textContent : canManageUsers() ? '服务设置仅可在本机修改；可在「用户管理」中分配模拟器。' : '服务设置由管理员在运行本程序的电脑上管理。';
    if (auth.local && auth.remoteError) $('access-status').textContent = auth.remoteError;
    // The remote account is optional; until it exists the credential panel creates it and remote access stays off.
    const hasAccount = Boolean(auth.initialized);
    if (auth.local && !hasAccount) $('access-status').textContent = '本机访问无需登录。启用远程访问前，请先在下方创建管理员账户。';
    $('access-enabled').disabled = auth.local && !hasAccount && !demo;
    $('credential-title').textContent = hasAccount ? '修改管理员账户' : '创建管理员账户';
    $('credential-description').textContent = hasAccount ? '管理员可访问全部模拟器，并在「用户管理」中创建其他用户。修改管理员凭据后，所有远程会话立即失效。' : '首个账户为管理员，可访问全部模拟器并管理用户。创建后可在上方启用远程访问。';
    $('credential-current-field').classList.toggle('hidden', !hasAccount);
    $('save-credentials').textContent = hasAccount ? '更新账户密码' : '创建账户';
    document.querySelector('.credential-panel').classList.toggle('hidden', !auth.local && !demo); document.querySelector('.startup-panel').classList.toggle('hidden', !auth.local && !demo); $('save-access').classList.toggle('hidden', !auth.local && !demo); document.querySelector('.local-proxy-note').classList.toggle('hidden', !auth.local && !demo);
  }
  async function mutation(path, body = {}, method = 'POST', timeout) {
    if (demo) { toast('当前是界面演示模式，操作不会控制真实模拟器。'); return null; }
    if (!token) token = (await api('/api/bootstrap')).token;
    return api(path, { method, body, timeout });
  }
  function setConnection(connected, message) {
    $('connection-dot').className = connected ? 'connected' : 'error';
    $('connection-label').textContent = demo ? '界面演示 · 无设备控制' : connected ? '已连接本地服务' : '连接需要配置';
    $('service-alert').classList.toggle('hidden', connected && !demo);
    $('service-alert').textContent = demo ? '界面演示模式 · 以下设备与任务仅用于预览界面，不会执行任何真实操作。删除地址中的 ?demo=1 可返回真实控制台。' : message || '尚未连接 MuMu。请在「偏好设置」中填写 MuMuManager.exe 路径，然后刷新状态。';
  }
  function normalize(data) {
    if (data?.authenticated !== undefined || data?.initialized !== undefined) applyAuth(data);
    state = { ...state, ...data, emulators: Array.isArray(data.emulators) ? data.emulators : [], tasks: Array.isArray(data.tasks) ? data.tasks : [], settings: data.settings || {}, connection: data.connection || {}, metrics: data.metrics || {} };
    if (previewDevice) {
      const current = state.emulators.find((vm) => vm.index === previewDevice.index);
      if (!current) { $('preview-dialog').close(); stopPreview(); }
      else {
        const wasRunning = previewDevice.status === 'running'; previewDevice = current;
        if (!state.connection.connected || current.status !== 'running') {
          cancelPreview(); previewMessage('模拟器未运行或连接已断开，操控已停止。');
        } else if (!wasRunning) refreshPreview();
        syncPreviewControls();
      }
    }
    if ($('task-dialog').open) fillDeviceSelect('task-device');
  }
  function fillDeviceSelect(id) {
    const select = $(id), previous = select.value;
    const signature = JSON.stringify(state.emulators.map((d) => [d.index, d.name]));
    if (select.dataset.optionsSignature === signature) return;
    select.dataset.optionsSignature = signature;
    select.replaceChildren();
    if (!state.emulators.length) { const o = el('option', '', '暂无可用模拟器'); o.value = ''; select.append(o); }
    for (const d of state.emulators) { const option = el('option', '', `${d.name} · #${d.index}`); option.value = d.index; select.append(option); }
    if ([...select.options].some((o) => o.value === previous)) select.value = previous;
  }
  function render() {
    const running = state.emulators.filter((d) => d.status === 'running').length;
    const stopped = state.emulators.filter((d) => d.status === 'stopped').length;
    const next = nextTasks();
    $('stat-total').textContent = state.emulators.length; $('stat-running').textContent = running;
    $('stat-tasks').textContent = next.length; $('nav-task-count').textContent = next.length;
    $('stat-next').textContent = next.length ? `${dateText(taskDate(next[0]))} 执行` : '暂无任务';
    const total = state.emulators.reduce((sum, d) => sum + (uptime(d) ?? 0), 0);
    $('stat-uptime').replaceChildren(document.createTextNode(Math.floor(total / 60)), el('small', '', ' 分钟'));
    ['device-count', 'filter-all'].forEach((id) => $(id).textContent = state.emulators.length);
    $('filter-running').textContent = running; $('filter-stopped').textContent = stopped;
    $('version').textContent = `MuMu Control ${state.version ? 'v' + state.version : ''}`;
    $('local-url').textContent = `${location.hostname || 'localhost'}:${location.port || state.settings.port || 17830}`;
    const last = safeDate(state.connection.lastUpdatedAt);
    $('sync-note').textContent = last ? `同步于 ${timeFormat.format(last)}` : '状态已同步';
    setConnection(Boolean(state.connection.connected), state.connection.error);
    fillDeviceSelect('quick-device');
    if (!$('task-dialog').open) fillDeviceSelect('task-device');
    if ($('apk-dialog').open && !$('apk-setup').classList.contains('hidden')) fillApkTargets();
    updateQuickActions();
    renderQuickStart();
    renderDevices(); renderUpcoming(); renderTasks();
    if ($('device-dialog').open) renderDeviceDialog();
    if (firstSettings || !settingsDirty) populateSettings(); renderAccess();
  }
  function renderQuickStart() {
    const items = state.quickStart || [], busy = quickStartBusy || state.quickStartRunning;
    renderQuickStartPresets();
    const preset = (state.quickStartPresets || []).find((item) => item.id === state.quickStartPresetId);
    $('quick-start-summary').textContent = items.length ? `${preset?.name || '快捷启动'} · ${items.length} 个模拟器，${items.filter((item) => item.durationMinutes != null).length} 个设置自动关闭，${items.filter((item) => item.hideWindow).length} 个启动后隐藏。` : '选择常用模拟器，保存后即可一键启动。';
    $('run-quick-start').disabled = busy || !items.length || !state.connection.connected;
    $('run-quick-start').setAttribute('aria-busy', String(Boolean(busy)));
    $('quick-start-label').textContent = busy ? '正在启动…' : `一键启动${items.length ? `（${items.length}）` : ''}`;
  }
  function renderQuickStartPresets() {
    const select = $('quick-start-preset-select'), presets = state.quickStartPresets || [];
    const signature = JSON.stringify(presets.map((preset) => [preset.id, preset.name]));
    if (select.dataset.optionsSignature !== signature) {
      select.dataset.optionsSignature = signature; select.replaceChildren();
      if (!presets.length) { const option = el('option', '', '暂无预设配置'); option.value = ''; select.append(option); }
      for (const preset of presets) { const option = el('option', '', preset.name); option.value = preset.id; select.append(option); }
    }
    select.value = presets.some((preset) => preset.id === state.quickStartPresetId) ? state.quickStartPresetId : presets[0]?.id || '';
    select.disabled = !presets.length || quickStartBusy || state.quickStartRunning;
    $('configure-quick-start').disabled = Boolean(quickStartBusy || state.quickStartRunning);
  }
  function openQuickStart() {
    renderQuickStartPresets();
    const preset = (state.quickStartPresets || []).find((item) => item.id === state.quickStartPresetId);
    editingQuickStartPresetId = preset?.id || null;
    $('quick-start-name').value = preset?.name || '';
    $('delete-quick-start-preset').classList.toggle('hidden', !preset);
    const container = $('quick-start-targets'); container.replaceChildren();
    const saved = new Map((preset?.items || []).map((item) => [item.vmIndex, item]));
    if (!state.emulators.length) container.append(el('p', 'muted-empty', '暂无可用模拟器，请连接 MuMu 或联系管理员分配权限。'));
    for (const vm of state.emulators) {
      const item = saved.get(vm.index), row = el('div', 'quick-start-target'); row.dataset.index = String(vm.index);
      const label = el('label', 'quick-start-select'), selected = el('input'); selected.type = 'checkbox'; selected.className = 'quick-start-selected'; selected.checked = Boolean(item);
      label.append(selected, el('span', '', `${vm.name} · #${vm.index}`));
      const timing = el('div', 'quick-start-timing'), autoLabel = el('label'), auto = el('input'); auto.type = 'checkbox'; auto.className = 'quick-start-auto'; auto.checked = item?.durationMinutes != null;
      autoLabel.append(auto, document.createTextNode('自动关闭'));
      const minutes = el('input', 'text-input'); minutes.type = 'number'; minutes.min = '1'; minutes.max = '10080'; minutes.step = '1'; minutes.required = true; minutes.value = String(item?.durationMinutes ?? 60); minutes.setAttribute('aria-label', `${vm.name} 自动关闭分钟数`);
      const sync = () => { auto.disabled = !selected.checked; minutes.disabled = !selected.checked || !auto.checked; };
      selected.addEventListener('change', sync); auto.addEventListener('change', sync); sync();
      timing.append(autoLabel, minutes, el('span', '', '分钟后'));
      const hideLabel = el('label', 'quick-start-hide'), hide = el('input'); hide.type = 'checkbox'; hide.className = 'quick-start-hide-window'; hide.checked = Boolean(item?.hideWindow); hideLabel.append(hide, document.createTextNode('启动后隐藏窗口'));
      row.append(label, timing, hideLabel); container.append(row);
    }
    $('quick-start-dialog').showModal();
  }
  let editingQuickStartPresetId = null;
  $('configure-quick-start').addEventListener('click', openQuickStart);
  $('new-quick-start-preset').addEventListener('click', () => {
    editingQuickStartPresetId = null; $('quick-start-name').value = '';
    $('delete-quick-start-preset').classList.add('hidden');
    $('quick-start-targets').querySelectorAll('.quick-start-selected').forEach((input) => { input.checked = false; input.dispatchEvent(new Event('change')); });
    $('quick-start-targets').querySelectorAll('.quick-start-auto,.quick-start-hide-window').forEach((input) => { input.checked = false; input.dispatchEvent(new Event('change')); });
    $('quick-start-name').focus();
  });
  $('quick-start-preset-select').addEventListener('change', async (event) => {
    const id = event.target.value; if (!id || id === state.quickStartPresetId || demo) return;
    try { await mutation('/api/quick-start/select', { id }, 'PUT'); state.quickStartPresetId = id; renderQuickStart(); }
    catch (error) { toast(error.message, true); renderQuickStartPresets(); }
  });
  $('delete-quick-start-preset').addEventListener('click', async () => {
    const preset = (state.quickStartPresets || []).find((item) => item.id === editingQuickStartPresetId);
    if (!preset || !window.confirm(`删除快捷启动预设“${preset.name}”？`)) return;
    try { await mutation(`/api/quick-start/presets/${encodeURIComponent(preset.id)}`, {}, 'DELETE'); $('quick-start-dialog').close(); await refreshState(); toast('预设已删除'); }
    catch (error) { toast(error.message, true); }
  });
  $('quick-start-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const generation = authGeneration;
    const items = [...$('quick-start-targets').children].filter((row) => row.querySelector('.quick-start-selected')?.checked).map((row) => ({ vmIndex: Number(row.dataset.index), durationMinutes: row.querySelector('.quick-start-auto').checked ? Number(row.querySelector('input[type="number"]').value) : null, hideWindow: row.querySelector('.quick-start-hide-window').checked }));
    const name = $('quick-start-name').value.trim();
    if (!name || name.length > 64) { toast('请输入 1～64 个字符的预设名称。', true); return; }
    if (!items.length) { toast('至少选择一个模拟器。', true); return; }
    if (items.some((item) => item.durationMinutes !== null && (!Number.isInteger(item.durationMinutes) || item.durationMinutes < 1 || item.durationMinutes > 10080))) { toast('自动关闭时长应为 1～10080 的整数分钟。', true); return; }
    if (demo) { toast('演示模式不会保存配置。'); return; }
    const save = $('save-quick-start'); setBusy(save, true);
    try {
      await mutation('/api/quick-start/presets', { id: editingQuickStartPresetId, name, items }, 'PUT');
      if (generation !== authGeneration) return;
      $('quick-start-results').replaceChildren(); $('quick-start-dialog').close(); toast('快捷启动预设已保存');
      await refreshState();
    } catch (error) { if (generation === authGeneration) toast(error.message, true); }
    finally { setBusy(save, false); }
  });
  $('run-quick-start').addEventListener('click', async () => {
    if (quickStartBusy || state.quickStartRunning) return;
    if (demo) { toast('演示模式不会启动模拟器。'); return; }
    const generation = authGeneration; quickStartBusy = true; renderQuickStart(); $('quick-start-results').replaceChildren();
    try {
      const data = await api('/api/quick-start/run', { method: 'POST', body: { id: state.quickStartPresetId }, timeout: 600000 });
      if (generation !== authGeneration) return;
      for (const result of data.results || []) {
        const row = el('p', result.status === 'failed' || result.status === 'warning' ? 'quick-start-failed' : '', `${deviceName(result.vmIndex)} · ${result.message}`);
        $('quick-start-results').append(row);
      }
      const results = data.results || [], failed = results.filter((item) => item.status === 'failed').length, warnings = results.filter((item) => item.status === 'warning').length;
      toast(`快捷启动完成：启动 ${results.filter((item) => ['started', 'warning'].includes(item.status)).length} 个，跳过 ${results.filter((item) => item.status === 'skipped').length} 个，失败 ${failed} 个，窗口操作异常 ${warnings} 个。`, failed > 0 || warnings > 0);
    } catch (error) { if (generation === authGeneration) toast(`${error.message} 已接受的操作会继续执行，请刷新状态确认。`, true); }
    finally { if (generation === authGeneration) { quickStartBusy = false; await refreshState(); renderQuickStart(); } }
  });
  function emptyState(title, message, actionLabel, action) {
    const n = el('div', 'empty-state'); const visual = el('span', 'empty-icon'); visual.append(icon('layers'));
    n.append(visual, el('h3', '', title), el('p', '', message));
    if (action) n.append(button(actionLabel, 'button secondary', 'settings', action)); return n;
  }
  function renderDevices() {
    const search = $('device-search').value.trim().toLocaleLowerCase();
    const devices = state.emulators.filter((d) => (filter === 'all' || d.status === filter) && (!search || String(d.name).toLocaleLowerCase().includes(search) || String(d.index).includes(search)));
    devices.sort((a, b) => (deviceSort === 'frequency' ? (b.startCount || 0) - (a.startCount || 0) : 0) || a.index - b.index);
    if (view === 'list' && compactList) stopThumbs();
    $('list-density-control').classList.toggle('hidden', view !== 'list');
    $('list-compact').checked = compactList;
    const container = $('emulator-grid'), activeKey = focusKey(container); container.classList.toggle('list-view', view === 'list'); container.classList.toggle('compact-list', view === 'list' && compactList); updateQuickActions();
    if (!devices.length) {
      const restricted = !canManageUsers();
      container.replaceChildren(emptyState(state.emulators.length ? '没有找到符合条件的模拟器' : restricted ? '尚未分配模拟器' : '准备好连接你的 MuMu', state.emulators.length ? '尝试其他名称、编号，或切换状态筛选。' : restricted ? '请联系管理员分配可见模拟器，分配后会自动显示在这里。' : '安装并配置 MuMu 模拟器后，你的设备会出现在这里。', state.emulators.length ? '清除筛选' : '配置 MuMu 连接', state.emulators.length ? resetDeviceFilters : restricted ? null : () => navigate('settings'))); pruneThumbs(); return;
    }
    const fragment = document.createDocumentFragment();
    for (const d of devices) {
      const running = d.status === 'running', busy = pending.has(String(d.index)) || d.status === 'starting' || d.status === 'stopping';
      const status = pending.has(String(d.index)) ? pending.get(String(d.index)) === 'stop' ? 'stopping' : 'starting' : d.status;
      const card = el('article', `device-card${busy ? ' is-busy' : ''}`); card.dataset.deviceIndex = String(d.index); card.setAttribute('aria-label', `${d.name}，${statusLabels[status] || '状态未知'}`); card.setAttribute('aria-busy', String(busy));
      const visual = el('div', `device-visual${running ? ' running' : ''}`);
      visual.append(el('span', `status-badge ${status}`, statusLabels[status] || '状态未知'));
      if (running && (view !== 'list' || !compactList)) { const monogram = el('span', 'device-monogram'); monogram.append(icon('monitor')); visual.append(monogram, thumbFor(d)); }
      else { const off = el('div', 'device-visual-stopped'); off.append(icon('power'), el('span', '', busy ? '正在处理' : '设备已停止')); visual.append(off); }
      if (running) {
        visual.append(button('画面与操控', 'preview-launch', 'monitor', () => openPreview(d)));
        const save = button('', 'thumb-save', 'download', () => saveCapture(d, save)); save.title = '保存当前画面（原始分辨率 PNG）'; save.setAttribute('aria-label', `保存 ${d.name} 的当前画面`); visual.append(save);
      }
      const body = el('div', 'device-body'), info = el('div', 'device-info'), name = el('div');
      const heading = el('h3', 'device-name', d.name || `MuMu 模拟器 ${d.index}`); heading.title = d.name || '';
      name.append(heading);
      if (view === 'list') { const details = el('div', 'list-device-meta'); details.append(el('span', `status-badge ${status}`, statusLabels[status] || '状态未知'), el('span', 'list-device-number', `#${String(d.index).padStart(2, '0')}`)); name.append(details); }
      name.append(el('span', 'device-id', d.adbPort ? `ADB · 127.0.0.1:${d.adbPort}` : `MuMu Player · 实例 ${d.index}`));
      info.append(name, el('span', 'device-index', '#' + String(d.index).padStart(2, '0')));
      const runtimeRow = el('div', 'device-runtime'), runtimeLabel = el('span', 'runtime-label'); runtimeLabel.append(icon('clock'), document.createTextNode('本次运行'));
      const elapsed = uptime(d);
      runtimeRow.append(runtimeLabel, el('span', 'runtime-value', running ? elapsed === null ? '未知' : runtime(elapsed) : '— — : — — : — —'));
      body.append(info, runtimeRow);
      if (d.autoStopAt && running) { const stopAt = el('p', 'auto-stop'); stopAt.append(icon('clock'), document.createTextNode(`${dateText(d.autoStopAt)} 自动停止`)); body.append(stopAt); }
      const actions = el('div', 'device-actions');
      const main = button(busy ? statusLabels[status] || '处理中…' : running ? '停止运行' : '启动模拟器', `button ${running ? 'stop' : 'start'}${busy ? ' busy' : ''}`, busy ? 'refresh' : running ? 'square' : 'play', () => runDevice(d, running ? 'stop' : 'start'));
      if (busy) main.classList.add('spinning');
      main.disabled = busy; actions.append(main);
      if (running || pending.get(String(d.index)) === 'restart') {
        const restartNow = button(pending.get(String(d.index)) === 'restart' ? '重启中…' : '立即重启', 'button subtle restart-now', 'refresh', () => runDevice(d, 'restart'));
        restartNow.disabled = busy; restartNow.title = '关闭当前实例，等待退出后重新启动（清除当前自动停止倒计时）';
        actions.append(restartNow);
      }
      const quick = button(view === 'list' ? '30' : '30 分钟', 'button subtle quick30', 'clock', () => runDevice(d, 'start', 30)); quick.title = '启动并在 30 分钟后自动停止'; quick.disabled = busy; actions.append(quick);
      if (view === 'list') {
        main.replaceChildren(document.createTextNode(busy ? statusLabels[status] : running ? '停止' : '启动'));
        quick.replaceChildren(document.createTextNode('30'));
        const sixty = button('60', 'button subtle quick60', null, () => runDevice(d, 'start', 60));
        sixty.title = '启动并在 60 分钟后自动停止'; sixty.disabled = busy;
        const repeating = state.tasks.find((t) => t.vmIndex === d.index && t.action === 'restart' && t.trigger === 'interval' && t.repeatMinutes === 60 && t.enabled);
        const restart = button(repeating ? '取消60重启' : '60重启', 'button subtle restart60', null, () => toggleRestart(d, repeating));
        restart.title = repeating ? '取消每 60 分钟重启' : '启动并每隔 60 分钟重启一次，需保持本程序运行'; restart.disabled = busy;
        actions.append(sixty, restart);
      }
      const schedule = button('', 'button subtle schedule', 'calendar', () => openTask(d.index)); schedule.title = '新建定时任务'; schedule.setAttribute('aria-label', `为 ${d.name} 创建定时任务`); actions.append(schedule);
      const more = button('', 'device-more', 'more', () => openDevice(d)); more.title = '更多操作'; more.setAttribute('aria-label', `${d.name} 的更多操作`); actions.append(more);
      body.append(actions); card.append(visual, body);
      card.querySelectorAll('button').forEach((control) => { control.dataset.focusKey = `device-${d.index}-${control.classList.contains('preview-launch') ? 'preview' : control.classList.contains('thumb-save') ? 'save' : control === main ? 'main' : control === quick ? 'quick' : control.classList.contains('restart-now') ? 'restart-now' : control.classList.contains('quick60') ? 'quick60' : control.classList.contains('restart60') ? 'restart60' : control === schedule ? 'schedule' : 'more'}`; });
      fragment.append(card);
    }
    container.replaceChildren(fragment);
    pruneThumbs(); if (view !== 'list' || !compactList) scheduleThumbs(0);
    restoreFocus(container, activeKey);
  }
  function updateQuickActions() { const d = state.emulators.find((vm) => String(vm.index) === $('quick-device').value); document.querySelectorAll('[data-quick]').forEach((b) => { const busy = Boolean(d && (pending.has(String(d.index)) || ['starting', 'stopping'].includes(d.status))); b.disabled = !d || busy; b.setAttribute('aria-busy', String(busy)); }); }
  function resetDeviceFilters() { $('device-search').value = ''; filter = 'all'; document.querySelectorAll('[data-filter]').forEach((b) => { const active = b.dataset.filter === filter; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); }); renderDevices(); $('device-search').focus(); }
  // Live card thumbnails. Image elements persist across re-renders so the state poll does not blank them.
  function thumbFor(d) {
    const key = String(d.index); let thumb = thumbs.get(key);
    if (!thumb) {
      const img = el('img', 'device-thumb'); img.alt = ''; img.decoding = 'async'; img.draggable = false;
      img.addEventListener('click', () => { const device = state.emulators.find((vm) => String(vm.index) === key); if (device) openPreview(device); });
      thumb = { img, url: null, busy: false, failures: 0 }; thumbs.set(key, thumb);
    }
    thumb.img.title = `${d.name} · 点击查看大图`; return thumb.img;
  }
  function dropThumb(key) { const thumb = thumbs.get(key); if (!thumb) return; thumb.img.remove(); if (thumb.url) URL.revokeObjectURL(thumb.url); thumbs.delete(key); }
  function pruneThumbs() { for (const key of [...thumbs.keys()]) if (!state.emulators.some((d) => String(d.index) === key && d.status === 'running')) dropThumb(key); }
  function thumbSeconds() { return Math.max(1, Number(state.settings.previewIntervalSeconds) || 3); }
  function scheduleThumbs(delay) { clearTimeout(thumbTimer); if (demo || !auth.authenticated || (view === 'list' && compactList)) return; thumbTimer = setTimeout(refreshThumbs, delay ?? thumbSeconds() * 1000); }
  function thumbVisible(img) {
    if (!img.isConnected || page !== 'overview' || document.hidden) return false;
    const r = img.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  }
  async function loadThumb(key, thumb) {
    thumb.busy = true;
    try {
      const response = await fetch(`/api/emulators/${encodeURIComponent(key)}/thumbnail?size=320&t=${Date.now()}`, { cache: 'no-store' });
      if (response.status === 401) { auth.authenticated = false; token = ''; setAuthGate('login', '会话已结束，请重新登录。'); return; }
      if (!response.ok) throw new Error();
      const blob = await response.blob(); if (thumbs.get(key) !== thumb) return;
      const url = URL.createObjectURL(blob), old = thumb.url; thumb.url = url;
      thumb.img.onload = () => { thumb.img.classList.add('ready'); if (old) URL.revokeObjectURL(old); };
      thumb.img.src = url; thumb.failures = 0;
    } catch { thumb.failures++; if (thumb.failures > 2) thumb.img.classList.remove('ready'); }
    finally { thumb.busy = false; }
  }
  async function refreshThumbs() {
    if (document.hidden || page !== 'overview') return;
    // Back off on instances that keep failing (e.g. Android still booting) without stalling others.
    const work = [...thumbs].filter(([, t]) => !t.busy && thumbVisible(t.img) && (t.failures < 3 || Math.random() < 0.25)).map(([k, t]) => loadThumb(k, t));
    await Promise.allSettled(work); scheduleThumbs();
  }
  function stopThumbs() { clearTimeout(thumbTimer); thumbTimer = 0; for (const key of [...thumbs.keys()]) dropThumb(key); }
  function captureFileName(d) {
    const now = new Date(), pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const name = String(d.name || 'MuMu').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 60) || 'MuMu';
    return `${name}-#${d.index}-${stamp}.png`;
  }
  // Saves a fresh full-resolution frame, not the downscaled thumbnail on screen.
  async function saveCapture(d, trigger) {
    if (demo) { toast('演示模式不能保存模拟器画面。'); return; }
    if (trigger) trigger.disabled = true;
    try {
      const response = await fetch(`/api/emulators/${encodeURIComponent(d.index)}/capture?t=${Date.now()}`, { cache: 'no-store' });
      if (response.status === 401) { auth.authenticated = false; token = ''; setAuthGate('login', '会话已结束，请重新登录。'); return; }
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || '无法获取画面，请确认模拟器已完成启动。'); }
      const blob = await response.blob(); if (!blob.type.startsWith('image/')) throw new Error('画面接口未返回图片。');
      const url = URL.createObjectURL(blob), link = el('a'); link.href = url; link.download = captureFileName(d);
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast(`已保存画面：${link.download}`);
    } catch (error) { toast(error.message, true); }
    finally { if (trigger) trigger.disabled = false; }
  }
  async function toggleRestart(d, existing) {
    const key = String(d.index); if (pending.has(key)) return;
    pending.set(key, 'start'); renderDevices();
    try {
      if (existing) await mutation(`/api/tasks/${encodeURIComponent(existing.id)}`, undefined, 'DELETE');
      else {
        await mutation(`/api/emulators/${encodeURIComponent(d.index)}/start`, {});
        await mutation('/api/tasks', { vmIndex: d.index, action: 'restart', trigger: 'interval', repeatMinutes: 60, at: new Date(Date.now() + 3600000).toISOString(), enabled: true });
      }
      if (!demo) toast(existing ? '已取消每 60 分钟重启' : '已启动并设置每 60 分钟重启；可再次点击取消，或在定时任务中删除。');
    } catch (error) { toast(error.message, true); }
    finally { pending.delete(key); await refreshState(); renderDevices(); }
  }
  async function runDevice(d, action, durationMinutes) {
    const key = String(d.index); if (pending.has(key)) return;
    pending.set(key, action); renderDevices();
    try {
      const body = durationMinutes ? { durationMinutes } : {};
      await mutation(`/api/emulators/${encodeURIComponent(d.index)}/${action}`, body, 'POST', action === 'restart' ? 180000 : undefined);
      if (!demo) toast(action === 'restart' ? `已重新启动：${d.name}` : action === 'stop' ? `已发送停止指令：${d.name}` : durationMinutes ? `${d.name} 已启动，将在 ${durationMinutes} 分钟后停止。` : `已发送启动指令：${d.name}`);
      await refreshState();
    } catch (error) { toast(error.message, true); }
    finally { pending.delete(key); renderDevices(); }
  }
  function renderUpcoming() {
    const container = $('upcoming-tasks'), tasks = nextTasks().slice(0, 3); container.replaceChildren();
    if (!tasks.length) { container.append(el('p', 'muted-empty', '还没有定时任务')); return; }
    for (const task of tasks) {
      const row = el('div', 'upcoming-item'), visual = el('span', `task-time-icon ${task.action === 'stop' ? 'stop' : ''}`);
      visual.append(icon(task.action === 'stop' ? 'square' : 'play'));
      const detail = el('div', 'upcoming-detail'); detail.append(el('div', 'upcoming-name', `${task.action === 'stop' ? '停止' : task.action === 'restart' ? '重启' : '启动'} · ${deviceName(task.vmIndex)}`), el('div', 'upcoming-time', `${dateText(taskDate(task))}${task.trigger === 'daily' ? ' · 每天' : ''}`));
      row.append(visual, detail); if (task.durationMinutes) row.append(el('span', 'upcoming-duration', `${task.durationMinutes} 分钟`)); container.append(row);
    }
  }
  function renderTasks() {
    $('task-summary').textContent = `${state.tasks.length} 项任务`;
    const container = $('task-list'), activeKey = focusKey(container); container.replaceChildren();
    if (!state.tasks.length) { container.append(emptyState('把下一次运行安排好', '创建定时启动或停止任务，支持每天重复，以及启动后按时停止。', '新建任务', () => openTask())); return; }
    for (const task of [...state.tasks].sort((a, b) => (taskDate(a)?.getTime() || Infinity) - (taskDate(b)?.getTime() || Infinity))) {
      const row = el('div', 'task-row'); const visual = el('span', `task-time-icon ${task.action === 'stop' ? 'stop' : ''}`); visual.append(icon(task.action === 'stop' ? 'square' : 'play'));
      const name = el('div', 'task-row-name', `${task.action === 'stop' ? '停止' : task.action === 'restart' ? '重启' : '启动'} · ${deviceName(task.vmIndex)}`);
      name.append(el('small', '', task.durationMinutes ? `${task.durationMinutes} 分钟后自动停止` : task.trigger === 'daily' ? '每天重复执行' : task.trigger === 'interval' ? `每 ${task.repeatMinutes} 分钟重复` : '仅执行一次'));
      const when = el('div', 'task-row-time', task.trigger === 'daily' ? `每天 ${task.at}` : dateText(task.nextRunAt || task.at));
      if (task.lastRunAt) when.append(el('small', '', `上次 ${dateText(task.lastRunAt)}`));
      let status = task.lastRunAt && task.trigger === 'once' ? '已执行' : !task.enabled ? '已暂停' : '待执行';
      if (task.lastResult?.includes('已跳过')) status = '已跳过';
      const failed = task.lastResult && /失败|error|fail/i.test(task.lastResult); if (failed) status = '执行失败';
      const badge = el('span', `task-state${failed ? ' failed' : status === '已执行' ? ' completed' : status === '已暂停' ? ' paused' : status === '已跳过' ? ' skipped' : ''}`, status); if (task.lastResult) badge.title = task.lastResult;
      const remove = button('', 'icon-button', 'trash', async () => { if (pendingTasks.has(task.id)) return; pendingTasks.add(task.id); setBusy(remove, true); try { await mutation(`/api/tasks/${encodeURIComponent(task.id)}`, undefined, 'DELETE'); if (!demo) toast('任务已删除'); await refreshState(); } catch (error) { toast(error.message, true); } finally { pendingTasks.delete(task.id); renderTasks(); } });
      remove.dataset.focusKey = `task-${task.id}-delete`; setBusy(remove, pendingTasks.has(task.id));
      remove.title = '删除任务'; remove.setAttribute('aria-label', `删除${deviceName(task.vmIndex)}的定时任务`);
      row.append(visual, name, when, badge, remove); container.append(row);
    }
    restoreFocus(container, activeKey);
  }
  function populateSettings() {
    const s = state.settings; $('setting-path').value = s.managerPath || '';
    $('setting-poll').value = String(s.pollIntervalSeconds || 5); $('setting-preview').value = String(s.previewIntervalSeconds || 3);
    if (!$('setting-preview').value) $('setting-preview').value = '2';
    $('setting-port').value = s.port || 17830; $('setting-tray').checked = s.closeToTray !== false;
    firstSettings = false;
  }
  async function refreshState() {
    if (polling || demo || !auth.authenticated) return;
    const generation = authGeneration; polling = true;
    try { const data = await api('/api/state', { timeout: 15000 }); const previous = state.emulators.map((vm) => vm.index).join(','); normalize(data); render(); if (previous !== state.emulators.map((vm) => vm.index).join(',')) { logs = []; $('log-list').replaceChildren(); if (page === 'logs') loadLogs(); } }
    catch (error) { if (generation === authGeneration) { setConnection(false, `无法连接本地服务：${error.message} 请确认 MuMu Control 正在运行。`); $('sync-note').textContent = '同步失败'; } }
    finally { polling = false; }
  }
  function schedulePoll() { clearTimeout(pollTimer); if (!auth.authenticated || demo) return; const seconds = Math.max(3, Number(state.settings.pollIntervalSeconds) || 5); pollTimer = setTimeout(async () => { if (!document.hidden) await refreshState(); schedulePoll(); }, (document.hidden ? Math.max(seconds, 30) : seconds) * 1000); }
  function navigate(target) {
    if (target === 'users' && !canManageUsers()) target = 'overview';
    page = target; document.querySelectorAll('.page').forEach((n) => n.classList.toggle('active', n.id === 'page-' + target));
    document.querySelectorAll('.nav-item').forEach((b) => { const active = b.dataset.nav === target; b.classList.toggle('active', active); if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('page-name').textContent = { overview: '控制台', tasks: '定时任务', logs: '运行记录', settings: '偏好设置', users: '用户管理' }[target];
    if (target === 'overview') scheduleThumbs(0); if (target === 'logs') loadLogs(); if (target === 'settings') loadStartup(); if (target === 'users') loadUsers(); window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function localInputDate(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
  function openTask(index) {
    $('task-form').reset(); syncTaskDuration();
    fillDeviceSelect('task-device'); if (index !== undefined) $('task-device').value = index;
    $('task-trigger').value = 'once'; $('task-repeat-field').classList.add('hidden'); $('task-hide-window').checked = false; $('task-time').type = 'datetime-local'; $('task-time').value = localInputDate(new Date(Date.now() + 5 * 60000));
    $('task-time').min = localInputDate(new Date()); $('task-dialog').showModal();
  }
  function syncTaskDuration() {
    const starting = document.querySelector('input[name="action"]:checked')?.value === 'start', custom = $('task-duration').value === 'custom';
    $('task-duration-field').classList.toggle('hidden', !starting); $('task-duration').disabled = !starting;
    $('custom-duration-wrap').classList.toggle('hidden', !custom); $('task-custom-duration').disabled = !starting || !custom; $('task-custom-duration').required = starting && custom;
  }
  function renderDeviceDialog() {
    const d = state.emulators.find((device) => String(device.index) === String(selectedDevice?.index));
    selectedDevice = d || null;
    $('device-dialog-name').textContent = d ? `${d.name} · #${d.index}` : '模拟器已不可用';
    const running = d?.status === 'running' && !pending.has(String(d.index));
    document.querySelectorAll('[data-vm-action], #device-install-apk, #device-set-timer, #device-cancel-timer').forEach((b) => { b.disabled = !running || b.getAttribute('aria-busy') === 'true' || (b.id === 'device-cancel-timer' && !d?.autoStopAt); });
  }
  function openDevice(d) { selectedDevice = d; renderDeviceDialog(); $('device-dialog').showModal(); }
  async function updateTimer(cancel) {
    if (!selectedDevice) return; const duration = Number($('device-stop-duration').value);
    if (!cancel && (!Number.isInteger(duration) || duration < 1 || duration > 10080)) { toast('请输入 1 至 10080 之间的整数分钟数。', true); return; }
    const b = cancel ? $('device-cancel-timer') : $('device-set-timer'); setBusy(b, true);
    try { await mutation(`/api/emulators/${encodeURIComponent(selectedDevice.index)}/auto-stop`, { durationMinutes: cancel ? null : duration }); if (!demo) toast(cancel ? '自动停止已取消' : `将在 ${duration} 分钟后自动停止`); $('device-dialog').close(); await refreshState(); }
    catch (error) { toast(error.message, true); } finally { setBusy(b, false); renderDeviceDialog(); }
  }
  async function loadLogs() {
    const generation = authGeneration, refresh = $('refresh-logs'); if (refresh.disabled) return; setBusy(refresh, true, true); $('log-list').setAttribute('aria-busy', 'true');
    try { if (!demo) logs = (await api('/api/logs')).entries || []; if (generation !== authGeneration) return; const container = $('log-list'); container.replaceChildren();
      if (!logs.length) { container.append(emptyState('这里会记录每一次操作', '启动、停止以及定时任务的执行结果将显示在这里。')); return; }
      for (const log of [...logs].sort((a, b) => (safeDate(b.at)?.getTime() || 0) - (safeDate(a.at)?.getTime() || 0))) { const row = el('div', 'log-row'), visual = el('span', `log-indicator${log.level === 'error' ? ' error' : ''}`); visual.append(icon(log.level === 'error' ? 'info' : 'check')); row.append(visual, el('div', 'log-message', log.message), el('time', 'log-time', dateText(log.at))); container.append(row); }
    } catch (error) { if (generation === authGeneration) $('log-list').replaceChildren(emptyState('暂时无法读取记录', error.message)); }
    finally { setBusy(refresh, false); $('log-list').setAttribute('aria-busy', 'false'); }
  }
  // Batch APK install: the job runs on the server, the dialog only follows it.
  let apkJobId = null, apkTimer = 0, apkBusy = false, apkOpening = false, apkPolling = false;
  const apkItemLabels = { pending: '等待中', installing: '安装中…', success: '安装成功', failed: '失败' };
  function sizeText(bytes) { return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(0, Math.round((bytes || 0) / 1024))} KB`; }
  function apkSource() { return document.querySelector('input[name="apk-source"]:checked')?.value || 'upload'; }
  function showApkSource() { const source = apkSource(); document.querySelectorAll('[data-apk-source]').forEach((p) => p.classList.toggle('hidden', p.dataset.apkSource !== source)); }
  function fillApkTargets(preselect) {
    const container = $('apk-targets'), activeKey = focusKey(container), checked = new Set([...container.querySelectorAll('input:checked')].map((i) => i.value));
    if (preselect !== undefined) { checked.clear(); checked.add(String(preselect)); }
    container.replaceChildren();
    const running = state.emulators.filter((d) => d.status === 'running');
    if (!running.length) container.append(el('p', 'muted-empty', '没有运行中的模拟器。请先启动并等待 Android 完成启动。'));
    for (const d of running) {
      const label = el('label', 'apk-target'), input = el('input'); input.type = 'checkbox'; input.value = d.index; input.checked = checked.has(String(d.index)); input.dataset.focusKey = `apk-${d.index}`;
      input.addEventListener('change', syncApkAll); label.append(input, el('span', '', `${d.name} · #${d.index}`)); container.append(label);
    }
    syncApkAll(); restoreFocus(container, activeKey);
  }
  function syncApkAll() { const boxes = [...$('apk-targets').querySelectorAll('input')], checked = boxes.filter((b) => b.checked).length; $('apk-select-all').checked = boxes.length > 0 && checked === boxes.length; $('apk-select-all').indeterminate = checked > 0 && checked < boxes.length; $('apk-select-all').disabled = !boxes.length; }
  function apkView(progress) {
    $('apk-setup').classList.toggle('hidden', progress); $('apk-progress').classList.toggle('hidden', !progress);
    $('apk-submit').classList.toggle('hidden', progress); $('apk-again').classList.toggle('hidden', !progress);
  }
  function apkProgress(name, phase, fraction, error = '') {
    $('apk-progress-name').textContent = name; $('apk-progress-phase').textContent = phase;
    $('apk-bar-fill').style.width = `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
    $('apk-progress-error').textContent = error; $('apk-progress-error').classList.toggle('hidden', !error);
  }
  function renderApkJob(job) {
    const items = job.items || [], finished = items.filter((i) => i.status === 'success' || i.status === 'failed').length, ok = items.filter((i) => i.status === 'success').length;
    let phase, fraction;
    if (job.phase === 'preparing') {
      const received = job.receivedBytes || 0, total = job.totalBytes;
      phase = job.source === 'url' ? (total ? `下载中 ${sizeText(received)} / ${sizeText(total)}` : `下载中 ${sizeText(received)}`) : '准备文件…';
      fraction = total ? received / total : 0;
    } else if (job.phase === 'installing') { phase = `安装中 ${finished}/${items.length}`; fraction = items.length ? finished / items.length : 0; }
    else { phase = job.error ? '未完成' : `完成：成功 ${ok} 个，失败 ${items.length - ok} 个`; fraction = 1; }
    apkProgress(job.fileName, phase, fraction, job.error || '');
    $('apk-again').disabled = job.phase !== 'done';
    $('apk-bar-fill').classList.toggle('failed', job.phase === 'done' && (Boolean(job.error) || ok < items.length));
    const list = $('apk-results'); list.replaceChildren();
    for (const item of items) {
      const row = el('li', `apk-result ${item.status}`); row.append(el('span', 'apk-result-name', `${item.name} · #${item.index}`), el('span', 'apk-result-state', apkItemLabels[item.status] || item.status));
      if (item.message) row.append(el('small', '', item.message)); list.append(row);
    }
  }
  async function pollApk() {
    clearTimeout(apkTimer); apkTimer = 0;
    if (!apkJobId || demo || !auth.authenticated || apkPolling) return;
    apkPolling = true;
    try {
      const data = await api('/api/apk/jobs', { timeout: 10000 }), job = (data.jobs || []).find((j) => j.id === apkJobId);
      if (!job) { apkJobId = null; apkBusy = false; setBusy($('apk-submit'), false); $('apk-again').disabled = false; return; }
      if ($('apk-dialog').open) renderApkJob(job);
      if (job.phase === 'done') {
        const ok = job.items.filter((i) => i.status === 'success').length;
        if (!$('apk-dialog').open) toast(job.error ? `APK 安装未完成：${job.error}` : `${job.fileName} 安装完成：成功 ${ok}/${job.items.length}`, Boolean(job.error) || ok < job.items.length);
        apkJobId = null; apkBusy = false; setBusy($('apk-submit'), false); $('apk-again').disabled = false; return;
      }
    } catch { /* transient; keep following the job */ }
    finally { apkPolling = false; }
    if (auth.authenticated) apkTimer = setTimeout(pollApk, 1000);
  }
  async function openApk(preselect) {
    if (apkOpening) return;
    apkOpening = true;
    $('apk-source-path-option').classList.toggle('hidden', !auth.local && !demo);
    if (!auth.local && apkSource() === 'path') document.querySelector('input[name="apk-source"][value="upload"]').checked = true;
    showApkSource(); fillApkTargets(preselect);
    apkView(Boolean(apkJobId || apkBusy)); if (!$('apk-dialog').open) $('apk-dialog').showModal();
    try {
      if (!apkJobId && !demo) {
        // Re-attach to a batch started earlier while the dialog is already visible.
        setBusy($('apk-submit'), true);
        try { const data = await api('/api/apk/jobs', { timeout: 10000 }); const active = data.active && (data.jobs || []).find((j) => j.phase !== 'done'); if (active) { apkJobId = active.id; apkBusy = true; renderApkJob(active); } } catch { }
      }
      apkView(Boolean(apkJobId || apkBusy));
      if (apkJobId) pollApk();
    } finally {
      apkOpening = false; setBusy($('apk-submit'), apkBusy);
    }
  }
  function uploadApk(file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest(); xhr.open('POST', '/api/apk/upload');
      xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive'); xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('X-Mumu-Token', token); xhr.setRequestHeader('X-Apk-Name', encodeURIComponent(file.name));
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
      xhr.onload = () => { let data = {}; try { data = JSON.parse(xhr.responseText); } catch { } if (xhr.status === 401) { auth.authenticated = false; token = ''; setAuthGate('login', '会话已结束，请重新登录。'); } if (xhr.status >= 200 && xhr.status < 300) resolve(data); else reject(new Error(data.error || `上传失败（${xhr.status}）`)); };
      xhr.onerror = () => reject(new Error('上传中断，请检查网络后重试。')); xhr.send(file);
    });
  }
  $('apk-form').addEventListener('submit', async (event) => {
    event.preventDefault(); if (apkBusy || apkOpening) return;
    const indexes = [...$('apk-targets').querySelectorAll('input:checked')].map((i) => Number(i.value));
    if (!indexes.length) { toast('请至少选择一个运行中的模拟器。', true); return; }
    const source = apkSource(), body = { indexes, source };
    let file = null;
    if (source === 'upload') { file = $('apk-file').files[0]; if (!file) { toast('请选择 APK 文件。', true); return; } if (!/\.apk$/i.test(file.name)) { toast('请选择 .apk 文件。', true); return; } }
    if (source === 'url') { body.url = $('apk-url').value.trim(); try { if (!['http:', 'https:'].includes(new URL(body.url).protocol)) throw new Error(); } catch { toast('请输入有效的 HTTP 或 HTTPS 下载地址。', true); return; } }
    if (source === 'path') { body.path = $('apk-path').value.trim().replace(/^"|"$/g, ''); if (!body.path) { toast('请填写 APK 文件路径。', true); return; } }
    if (demo) { toast('当前是界面演示模式，不会安装 APK。'); return; }
    const generation = authGeneration; apkBusy = true; $('apk-submit').disabled = true;
    try {
      if (!token) token = (await api('/api/bootstrap')).token;
      if (file) {
        apkView(true); $('apk-results').replaceChildren(); $('apk-bar-fill').classList.remove('failed'); apkProgress(file.name, '上传中 0%', 0);
        const uploaded = await uploadApk(file, (loaded, total) => apkProgress(file.name, `上传中 ${Math.round(loaded / total * 100)}%`, loaded / total));
        if (generation !== authGeneration) return;
        body.uploadId = uploaded.uploadId;
      }
      const job = await api('/api/apk/install', { method: 'POST', body, timeout: 30000 });
      apkJobId = job.id; apkView(true); renderApkJob(job); pollApk();
    } catch (error) { if (generation === authGeneration) { apkBusy = false; apkView(false); toast(error.message, true); } }
    finally { $('apk-submit').disabled = false; }
  });
  document.querySelectorAll('input[name="apk-source"]').forEach((input) => input.addEventListener('change', showApkSource));
  $('apk-select-all').addEventListener('change', () => { $('apk-targets').querySelectorAll('input').forEach((b) => { b.checked = $('apk-select-all').checked; }); syncApkAll(); });
  $('apk-again').addEventListener('click', () => { if (apkBusy) { toast('当前安装尚未完成。', true); return; } $('apk-file').value = ''; apkView(false); setBusy($('apk-submit'), false); fillApkTargets(); });
  $('apk-browse').addEventListener('click', async () => {
    if (demo) { toast('当前是界面演示模式，不会打开本机文件。'); return; }
    const b = $('apk-browse'); b.disabled = true;
    try { if (!token) token = (await api('/api/bootstrap')).token; const picked = await api('/api/apk/browse', { method: 'POST', body: {}, timeout: 600000 }); if (picked.path) $('apk-path').value = picked.path; }
    catch (error) { toast(error.message, true); } finally { b.disabled = false; }
  });
  document.querySelectorAll('[data-action="open-apk"]').forEach((b) => b.addEventListener('click', () => openApk()));
  $('device-install-apk').addEventListener('click', () => { const d = selectedDevice; $('device-dialog').close(); if (d) openApk(d.index); });
  function previewMessage(message) { const n = $('preview-message'); n.replaceChildren(icon('monitor'), el('p', '', message)); n.classList.remove('hidden'); previewFrameReady = false; cancelPreviewGesture(); syncPreviewControls(); }
  function previewRunning() { return Boolean(previewDevice && state.connection.connected && previewDevice.status === 'running' && auth.authenticated && !demo && !document.hidden && $('preview-dialog').open); }
  function previewCanInput() { return previewRunning() && previewControl && previewFrameReady && !previewInputRequest; }
  function previewInterval() { return previewControl ? 700 : Math.max(1, Number(state.settings.previewIntervalSeconds) || 3) * 1000; }
  function syncPreviewControls() {
    const running = previewRunning(), ready = previewCanInput();
    $('preview-control').checked = previewControl;
    $('preview-control').disabled = !running;
    $('preview-canvas').classList.toggle('control-enabled', previewControl);
    $('preview-canvas').classList.toggle('input-busy', Boolean(previewInputRequest));
    $('preview-canvas').setAttribute('aria-busy', String(Boolean(previewInputRequest)));
    document.querySelectorAll('[data-preview-key]').forEach((b) => { b.disabled = !ready; });
    $('preview-status').textContent = statusLabels[previewDevice?.status] || '状态未知';
    $('preview-status').className = `status-badge ${previewDevice?.status || 'unknown'}`;
    $('preview-mode').textContent = previewControl ? '操控已启用' : '仅查看';
    $('preview-input-status').textContent = demo ? '演示模式不发送操作。' : previewInputRequest ? '正在执行操作，请稍候…' : !previewControl ? '启用后可点击、滑动，按住至少半秒再松开可长按。' : !previewFrameReady ? '等待有效画面后可操作。' : '点击或拖动操控；每次操作完成后更新画面。';
    $('preview-apps-refresh').disabled = !running || !previewControl || previewAppsBusy;
    document.querySelectorAll('[data-preview-app-action]').forEach((b) => { b.disabled = !ready || previewAppsBusy; });
  }
  function renderPreviewApps(message = '') {
    for (const [running, id] of [[true, 'preview-apps-running'], [false, 'preview-apps-stopped']]) {
      const container = $(id); container.replaceChildren();
      const apps = previewApps.filter((app) => app.running === running);
      if (!apps.length) { container.append(el('p', 'muted-empty', message || '没有应用')); continue; }
      for (const app of apps) {
        const row = el('div', 'preview-app-row'), name = el('span', 'preview-app-name', app.label || app.packageName);
        name.append(el('small', '', app.packageName));
        const action = button(running ? '关闭' : '开启', 'button secondary', running ? 'x' : 'play', () => changePreviewApp(app, running ? 'stop' : 'start'));
        action.dataset.previewAppAction = app.packageName; row.append(name, action); container.append(row);
      }
    }
    syncPreviewControls();
  }
  async function refreshPreviewApps() {
    if (!previewRunning() || !previewControl || previewAppsBusy) return;
    previewAppsBusy = true; renderPreviewApps('正在读取应用…');
    const index = previewDevice.index, generation = previewGeneration;
    try {
      const result = await api(`/api/emulators/${encodeURIComponent(index)}/apps`);
      if (generation !== previewGeneration || previewDevice?.index !== index) return;
      previewApps = result.apps || []; renderPreviewApps();
    } catch (error) { if (generation === previewGeneration) { previewApps = []; renderPreviewApps(error.message); } }
    finally { previewAppsBusy = false; syncPreviewControls(); }
  }
  async function changePreviewApp(app, action) {
    if (!previewCanInput() || previewAppsBusy) return;
    previewAppsBusy = true; syncPreviewControls();
    try {
      await api(`/api/emulators/${encodeURIComponent(previewDevice.index)}/app-action`, { method: 'POST', body: { packageName: app.packageName, action } });
      toast(action === 'stop' ? `已发送关闭「${app.label || app.packageName}」指令` : `已发送启动「${app.label || app.packageName}」指令`);
      await new Promise((resolve) => setTimeout(resolve, 600));
      previewAppsBusy = false; await refreshPreviewApps(); refreshPreview();
    } catch (error) { previewAppsBusy = false; toast(error.message, true); syncPreviewControls(); }
  }
  function cancelPreviewGesture() {
    const gesture = previewGesture; previewGesture = null;
    if (gesture && $('preview-canvas').hasPointerCapture(gesture.id)) $('preview-canvas').releasePointerCapture(gesture.id);
    $('preview-canvas').classList.remove('gesturing');
  }
  function disablePreviewControl() {
    previewControl = false; cancelPreviewGesture(); previewPointers.clear(); previewInputRequest?.controller.abort(); syncPreviewControls();
  }
  function clearPreviewImage() { const img = $('preview-image'); previewFrameReady = false; cancelPreviewGesture(); img.onload = null; img.onerror = null; img.removeAttribute('src'); img.classList.add('hidden'); if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl); previewObjectUrl = null; syncPreviewControls(); }
  function cancelPreview() {
    // Invalidate callbacks before aborting: a previous request may settle after a new preview opens.
    previewGeneration++; disablePreviewControl(); clearTimeout(previewTimer); previewTimer = 0;
    previewRequest?.controller.abort(); previewRequest = null; clearPreviewImage(); setBusy($('preview-refresh'), false);
  }
  function stopPreview() { cancelPreview(); previewDevice = null; previewApps = []; previewAppsBusy = false; renderPreviewApps('启用操控后读取应用'); }
  function openPreview(d) { stopPreview(); previewDevice = d; $('preview-name').textContent = `${d.name} · 画面与操控`; $('preview-update').textContent = '按需获取设备画面'; $('preview-dialog').showModal(); previewMessage('正在获取模拟器实际画面…'); if (demo) { previewMessage('演示模式不显示模拟器画面。连接真实 MuMu 后可在这里查看并操控。'); return; } refreshPreview(); }
  async function refreshPreview() {
    clearTimeout(previewTimer); previewTimer = 0;
    if (!previewRunning() || previewRequest) return;
    if (previewGesture || previewInputRequest) { previewTimer = setTimeout(refreshPreview, previewInterval()); return; }
    const deviceIndex = previewDevice.index, generation = previewGeneration;
    const request = { controller: new AbortController(), timedOut: false }; previewRequest = request;
    setBusy($('preview-refresh'), true, true);
    const isCurrent = () => generation === previewGeneration && previewDevice?.index === deviceIndex && $('preview-dialog').open && !document.hidden;
    const timeout = setTimeout(() => { request.timedOut = true; request.controller.abort(); }, 12000);
    try {
      // Prefer the fast renderer interface; fall back to the ADB screenshot on older MuMu builds.
      let response = await fetch(`/api/emulators/${encodeURIComponent(deviceIndex)}/thumbnail?size=1280&t=${Date.now()}`, { cache: 'no-store', signal: request.controller.signal });
      if (!response.ok && ![401, 403].includes(response.status)) response = await fetch(`/api/emulators/${encodeURIComponent(deviceIndex)}/screenshot?t=${Date.now()}`, { cache: 'no-store', signal: request.controller.signal });
      if (!response.ok) { const data = await response.json().catch(() => ({})); if (response.status === 401) { auth.authenticated = false; token = ''; setAuthGate('login', '会话已结束，请重新登录。'); } if (response.status === 403) disablePreviewControl(); throw new Error(data.error || '无法获取画面，请确认模拟器已完成启动。'); }
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('画面接口未返回图片。');
      if (!isCurrent() || previewGesture || previewInputRequest) return;
      const old = previewObjectUrl, objectUrl = URL.createObjectURL(blob), image = $('preview-image'); previewObjectUrl = objectUrl;
      const previousWidth = image.naturalWidth, previousHeight = image.naturalHeight;
      image.onload = () => {
        if (isCurrent() && previewObjectUrl === objectUrl) {
          if (image.naturalWidth !== previousWidth || image.naturalHeight !== previousHeight) cancelPreviewGesture();
          $('preview-message').classList.add('hidden'); image.classList.remove('hidden'); previewFrameReady = true; syncPreviewControls();
        }
      };
      image.onerror = () => { if (isCurrent() && previewObjectUrl === objectUrl) { clearPreviewImage(); previewMessage('图片加载失败，请重试。'); } };
      image.src = objectUrl; if (old) URL.revokeObjectURL(old);
      $('preview-update').textContent = `${timeFormat.format(new Date())} 更新 · ${previewControl ? '操控中快速刷新' : `${previewInterval() / 1000} 秒刷新`}`;
    } catch (error) { if (isCurrent() && (error.name !== 'AbortError' || request.timedOut)) previewMessage(request.timedOut ? '获取画面超时，请稍后重试。' : error.message); }
    finally {
      clearTimeout(timeout);
      if (previewRequest === request) { previewRequest = null; setBusy($('preview-refresh'), false); if (isCurrent()) previewTimer = setTimeout(refreshPreview, previewInterval()); }
    }
  }
  function previewPoint(event) {
    const image = $('preview-image'), box = image.getBoundingClientRect();
    if (!image.naturalWidth || !image.naturalHeight || !box.width || !box.height) return null;
    // Derive the contained image bounds explicitly: the surrounding empty area is not touchable.
    const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    const left = box.left + (box.width - width) / 2, top = box.top + (box.height - height) / 2;
    const x = (event.clientX - left) / width, y = (event.clientY - top) / height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x, y, left, top, width, height, frameWidth: image.naturalWidth, frameHeight: image.naturalHeight };
  }
  async function sendPreviewInput(body) {
    if (!previewCanInput() || !token) return;
    const index = previewDevice.index, generation = previewGeneration;
    const request = { controller: new AbortController() }; previewInputRequest = request;
    clearTimeout(previewTimer); previewRequest?.controller.abort(); cancelPreviewGesture(); syncPreviewControls();
    const isCurrent = () => generation === previewGeneration && previewDevice?.index === index && previewRunning();
    const timeout = setTimeout(() => request.controller.abort(), 15000);
    try {
      const response = await fetch(`/api/emulators/${encodeURIComponent(index)}/input`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mumu-Token': token }, body: JSON.stringify(body), signal: request.controller.signal, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!isCurrent()) return;
      if (!response.ok) {
        if (response.status === 401) { auth.authenticated = false; token = ''; setAuthGate('login', '会话已结束，请重新登录。'); }
        if (response.status === 403) disablePreviewControl();
        throw new Error(data.error || `操作失败（${response.status}）`);
      }
    } catch (error) {
      if (isCurrent()) {
        toast(error.name === 'AbortError' ? '操作等待已结束，结果可能已生效；请查看画面后再操作。' : error.message, true);
        // A failed or timed-out input must not encourage another click against a stale frame.
        previewFrameReady = false;
      }
    } finally {
      clearTimeout(timeout);
      if (previewInputRequest === request) previewInputRequest = null;
      if (isCurrent()) { previewFrameReady = false; syncPreviewControls(); refreshPreview(); }
      else syncPreviewControls();
    }
  }
  document.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.nav)));
  document.querySelector('.brand').addEventListener('click', (event) => { event.preventDefault(); navigate('overview'); });
  document.querySelectorAll('[data-action="open-task"]').forEach((b) => b.addEventListener('click', () => openTask()));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).close()));
  document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => { if (event.target !== dialog) return; const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); }));
  document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('close', () => { if (dialog.contains($('toast-region'))) (document.querySelector('dialog[open]') || document.body).append($('toast-region')); }));
  document.querySelectorAll('[data-view]').forEach((b) => { b.classList.toggle('active', b.dataset.view === view); b.setAttribute('aria-pressed', String(b.dataset.view === view)); b.addEventListener('click', () => { view = b.dataset.view; try { localStorage.setItem('mumu-view', view); } catch {} document.querySelectorAll('[data-view]').forEach((n) => { n.classList.toggle('active', n === b); n.setAttribute('aria-pressed', String(n === b)); }); renderDevices(); }); });
  document.querySelectorAll('[data-filter]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.filter === filter)); b.addEventListener('click', () => { filter = b.dataset.filter; document.querySelectorAll('[data-filter]').forEach((n) => { n.classList.toggle('active', n === b); n.setAttribute('aria-pressed', String(n === b)); }); renderDevices(); }); });
  $('list-compact').addEventListener('change', () => { compactList = $('list-compact').checked; try { localStorage.setItem('mumu-list-compact', String(compactList)); } catch {} renderDevices(); });
  $('device-sort').value = deviceSort;
  $('device-sort').addEventListener('change', () => { deviceSort = $('device-sort').value; try { localStorage.setItem('mumu-sort', deviceSort); } catch {} renderDevices(); });
  $('device-search').addEventListener('input', renderDevices);
  $('quick-device').addEventListener('change', updateQuickActions);
  document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => { const d = state.emulators.find((vm) => String(vm.index) === $('quick-device').value); if (d) runDevice(d, 'start', Number(b.dataset.quick)); }));
  $('refresh-button').addEventListener('click', async () => { const b = $('refresh-button'); setBusy(b, true, true); try { if (!demo) await mutation('/api/refresh'); await refreshState(); if (demo) toast('演示数据已就绪'); } catch (error) { toast(error.message, true); } finally { setBusy(b, false); } });
  $('refresh-logs').addEventListener('click', loadLogs);
  $('task-duration').addEventListener('change', syncTaskDuration);
  document.querySelectorAll('input[name="action"]').forEach((input) => input.addEventListener('change', syncTaskDuration));
  $('task-trigger').addEventListener('change', () => { const trigger = $('task-trigger').value, daily = trigger === 'daily', interval = trigger === 'interval', custom = $('task-repeat').value === 'custom', next = localInputDate(new Date(Date.now() + 5 * 60000)); $('task-repeat-field').classList.toggle('hidden', !interval); $('task-custom-repeat-wrap').classList.toggle('hidden', !interval || !custom); $('task-time').type = daily ? 'time' : 'datetime-local'; if (daily) $('task-time').removeAttribute('min'); else $('task-time').min = localInputDate(new Date()); $('task-time').value = daily ? next.slice(-5) : next; });
  $('task-repeat').addEventListener('change', () => $('task-custom-repeat-wrap').classList.toggle('hidden', $('task-repeat').value !== 'custom'));
  $('task-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget, submit = form.querySelector('[type="submit"]');
    if ($('task-device').value === '') { toast('请先连接 MuMu 并选择模拟器。', true); return; }
    const action = new FormData(form).get('action'), trigger = $('task-trigger').value;
    const date = trigger === 'once' ? safeDate($('task-time').value) : null;
    if (trigger === 'once' && (!date || date.getTime() <= Date.now())) { toast('请选择未来的执行时间。', true); return; }
    const duration = $('task-duration').value === 'custom' ? Number($('task-custom-duration').value) : Number($('task-duration').value);
    if (action === 'start' && (!Number.isInteger(duration) || duration < 0 || duration > 10080)) { toast('运行时长须为 1 至 10080 分钟。', true); return; }
    const repeatMinutes = $('task-repeat').value === 'custom' ? Number($('task-custom-repeat').value) : Number($('task-repeat').value);
    if (trigger === 'interval' && (!Number.isInteger(repeatMinutes) || repeatMinutes < 1 || repeatMinutes > 10080)) { toast('重复间隔应为 1～10080 分钟。', true); return; }
    if (submit.disabled) return; setBusy(submit, true);
    try { await mutation('/api/tasks', { vmIndex: Number($('task-device').value), action, trigger, at: trigger === 'once' ? date.toISOString() : trigger === 'interval' ? new Date(Date.now() + repeatMinutes * 60000).toISOString() : $('task-time').value, repeatMinutes: trigger === 'interval' ? repeatMinutes : null, hideWindow: action === 'start' && $('task-hide-window').checked, durationMinutes: action === 'start' && duration ? duration : null, enabled: true }); if (!demo) toast('定时任务已创建'); $('task-dialog').close(); await refreshState(); }
    catch (error) { toast(error.message, true); } finally { setBusy(submit, false); }
  });
  $('settings-form').addEventListener('input', (event) => { if (!event.target.id.startsWith('setting-')) return; settingsDirty = true; $('settings-feedback').textContent = '有未保存的更改'; });
  $('settings-form').addEventListener('keydown', (event) => { if (event.key !== 'Enter' || event.target.tagName !== 'INPUT') return; if (event.target.closest('.credential-panel')) { event.preventDefault(); $('save-credentials').click(); } else if (event.target.closest('.access-panel')) { event.preventDefault(); $('save-access').click(); } });
  $('hide-all-windows').addEventListener('click', async () => {
    const button = $('hide-all-windows');
    const targets = state.emulators.filter((vm) => vm && Number.isInteger(Number(vm.index)));
    if (!targets.length) { toast('当前没有可隐藏的模拟器窗口', true); return; }
    setBusy(button, true, true);
    try {
      if (demo) { toast('当前是界面演示模式，不会执行真实操作。'); return; }
      const results = await Promise.allSettled(targets.map((vm) => mutation(`/api/emulators/${encodeURIComponent(vm.index)}/action`, { action: 'hide' })));
      const failed = results.filter((result) => result.status === 'rejected').length;
      const succeeded = results.length - failed;
      toast(failed ? `已隐藏 ${succeeded} 个窗口，${failed} 个操作失败。` : `已隐藏 ${succeeded} 个模拟器窗口。`, failed > 0);
    } finally { setBusy(button, false, true); }
  });
  $('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const submit = event.currentTarget.querySelector('[type="submit"]'); if (submit.disabled) return; setBusy(submit, true);
    try {
      const saved = await mutation('/api/settings', { ...state.settings, managerPath: $('setting-path').value.trim(), port: Number($('setting-port').value), pollIntervalSeconds: Number($('setting-poll').value), previewIntervalSeconds: Number($('setting-preview').value), closeToTray: $('setting-tray').checked }, 'PUT');
      if (!demo) { settingsDirty = false; $('settings-feedback').textContent = saved?.restartRequired ? '已保存，端口更改将在重启后生效。' : '设置已保存'; toast('设置已保存'); await refreshState(); schedulePoll(); }
    } catch (error) { toast(error.message, true); } finally { setBusy(submit, false); }
  });
  $('save-access').addEventListener('click', async () => {
    if (demo) { toast('当前是界面演示模式，不会更改远程访问设置。'); return; }
    const remotePort = Number($('access-port').value); if (!Number.isInteger(remotePort) || remotePort < 1024 || remotePort > 65535) { toast('远程端口须为 1024 至 65535 之间的整数。', true); return; }
    const publicOrigin = $('access-origin').value.trim();
    if (publicOrigin) {
      try { const origin = new URL(publicOrigin); if (!/^https?:\/\//i.test(publicOrigin) || !['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error(); }
      catch { toast('公开地址须为完整 HTTP 或 HTTPS 地址，且不能包含路径、查询或账户信息。', true); return; }
    }
    const b = $('save-access'); b.disabled = true;
    try { const saved = await api('/api/access', { method: 'PUT', body: { remoteEnabled: $('access-enabled').checked, remotePort, publicOrigin } }); accessDirty = false; applyAuth(saved); toast(saved.remoteEnabled ? '远程 HTTP 设置已保存' : '远程访问已关闭'); }
    catch (error) { toast(error.message, true); } finally { b.disabled = false; }
  });
  $('access-enabled').addEventListener('change', () => { accessDirty = true; });
  $('access-port').addEventListener('input', () => { accessDirty = true; });
  $('access-origin').addEventListener('input', () => { accessDirty = true; });
  async function loadUsers() {
    if (!canManageUsers() || loadingUsers) return;
    const generation = authGeneration; loadingUsers = true; setBusy($('refresh-users'), true);
    $('create-user').disabled = !auth.initialized;
    try {
      if (!auth.initialized) { $('user-list').replaceChildren(emptyState('先创建管理员账户', '在偏好设置中创建首个管理员账户后，即可添加用户并分配模拟器。', '创建管理员', () => navigate('settings'))); return; }
      users = demo ? [{ id: 'demo-admin', username: 'admin', isAdmin: true, simulatorIndexes: [] }] : (await api('/api/users')).users || [];
      if (generation !== authGeneration || !canManageUsers()) return;
      renderUsers();
    } catch (error) { if (generation === authGeneration && canManageUsers()) $('user-list').replaceChildren(emptyState('无法读取用户列表', error.message, '重试', loadUsers)); }
    finally { loadingUsers = false; setBusy($('refresh-users'), false); }
  }
  function renderUsers() {
    const container = $('user-list'); container.replaceChildren();
    for (const user of users) {
      const row = el('div', 'user-row'), info = el('div', 'user-info'), heading = el('div', 'user-name');
      heading.append(el('strong', '', user.username), el('span', `user-role${user.isAdmin ? ' admin' : ''}`, user.isAdmin ? '管理员' : '普通用户'));
      const assigned = user.simulatorIndexes || [];
      const description = user.isAdmin ? '全部模拟器 · 包含新发现的设备' : assigned.length ? assigned.map((index) => `${deviceName(index)} · #${index}`).join('、') : '未分配模拟器';
      info.append(heading, el('p', 'user-permissions', description)); row.append(info);
      if (!user.isAdmin) {
        const actions = el('div', 'user-actions');
        actions.append(button('编辑权限', 'button secondary', 'settings', () => openUser(user)), button('删除', 'button danger', 'trash', () => {
          deletingUser = user; $('delete-user-message').textContent = `确定删除账户「${user.username}」？`;
          $('delete-user-dialog').showModal();
        })); row.append(actions);
      } else row.append(el('span', 'user-admin-note', '管理员凭据在本机偏好设置中修改'));
      container.append(row);
    }
    if (!users.length) container.append(el('p', 'muted-empty', '暂无用户'));
  }
  function fillUserTargets(indexes) {
    const selected = new Set(indexes || []), container = $('user-targets'); container.replaceChildren();
    const devices = [...state.emulators];
    for (const index of selected) if (!devices.some((vm) => vm.index === index)) devices.push({ index, name: '当前未发现的模拟器' });
    devices.sort((a, b) => a.index - b.index);
    for (const device of devices) {
      const label = el('label', 'user-target'), input = document.createElement('input'); input.type = 'checkbox'; input.value = device.index; input.checked = selected.has(device.index);
      label.append(input, el('span', '', `${device.name} · #${device.index}`)); container.append(label);
    }
    if (!devices.length) container.append(el('p', 'muted-empty', '暂无可分配的模拟器。连接 MuMu 后可再次编辑权限。'));
  }
  function openUser(user = null) {
    if (!canManageUsers() || !auth.initialized) return;
    editingUser = user; $('user-form').reset(); $('user-form-error').classList.add('hidden');
    $('user-dialog-title').textContent = user ? `编辑用户 · ${user.username}` : '创建用户';
    $('user-username').value = user?.username || ''; $('user-username').readOnly = Boolean(user);
    $('user-password').required = !user; $('user-password-label').textContent = user ? '重置密码（选填）' : '登录密码';
    $('user-password-help').textContent = user ? '留空保留原密码；设置新密码后，该用户需重新登录。' : '密码至少 12 位，包含字母和数字。请将账户名与密码交给对应用户。';
    $('save-user').replaceChildren(icon('check'), document.createTextNode(user ? '保存权限' : '创建用户'));
    fillUserTargets(user?.simulatorIndexes || []); $('user-dialog').showModal();
  }
  $('create-user').addEventListener('click', () => openUser()); $('refresh-users').addEventListener('click', loadUsers);
  $('user-select-all').addEventListener('click', () => $('user-targets').querySelectorAll('input').forEach((input) => input.checked = true));
  $('user-select-none').addEventListener('click', () => $('user-targets').querySelectorAll('input').forEach((input) => input.checked = false));
  $('user-dialog').addEventListener('close', () => { $('user-password').value = ''; });
  $('user-form').addEventListener('submit', async (event) => {
    event.preventDefault(); if (!canManageUsers() || $('save-user').disabled) return;
    if (demo) { toast('当前是界面演示模式，不会修改用户。'); return; }
    const selected = editingUser, simulatorIndexes = [...$('user-targets').querySelectorAll('input:checked')].map((input) => Number(input.value));
    const username = $('user-username').value.trim(), password = $('user-password').value;
    $('user-form-error').classList.add('hidden'); setBusy($('save-user'), true);
    try {
      await api(selected ? `/api/users/${encodeURIComponent(selected.id)}` : '/api/users', { method: selected ? 'PUT' : 'POST', body: { ...(selected ? {} : { username }), ...(password ? { password } : {}), simulatorIndexes } });
      $('user-dialog').close(); await loadUsers(); toast(selected ? '用户权限已保存' : '用户已创建');
    } catch (error) { $('user-form-error').textContent = error.message; $('user-form-error').classList.remove('hidden'); }
    finally { setBusy($('save-user'), false); }
  });
  $('delete-user-form').addEventListener('submit', async (event) => {
    event.preventDefault(); if (!canManageUsers() || !deletingUser || $('confirm-delete-user').disabled) return;
    if (demo) { toast('当前是界面演示模式，不会删除用户。'); return; }
    const selected = deletingUser; setBusy($('confirm-delete-user'), true);
    try { await api(`/api/users/${encodeURIComponent(selected.id)}`, { method: 'DELETE' }); $('delete-user-dialog').close(); deletingUser = null; await loadUsers(); toast('用户已删除'); }
    catch (error) { toast(error.message, true); } finally { setBusy($('confirm-delete-user'), false); }
  });
  async function loadStartup() {
    if (!auth.local || demo) return;
    try { startup = await api('/api/startup'); $('startup-enabled').checked = Boolean(startup.enabled); $('startup-enabled').disabled = !startup.supported; $('save-startup').disabled = !startup.supported; $('startup-status').textContent = startup.reason || (startup.enabled ? '已启用。登录 Windows 后驻留托盘，自动执行已保存的任务。' : '登录 Windows 后驻留托盘，继续执行定时任务。'); }
    catch (error) { $('startup-status').textContent = error.message; }
  }
  $('save-startup').addEventListener('click', async () => {
    if (demo) { toast('当前是界面演示模式，不会更改 Windows 启动设置。'); return; }
    const b = $('save-startup'); b.disabled = true;
    try { startup = await api('/api/startup', { method: 'PUT', body: { enabled: $('startup-enabled').checked } }); await loadStartup(); toast(startup.enabled ? '开机启动已启用' : '开机启动已关闭'); }
    catch (error) { toast(error.message, true); } finally { b.disabled = !startup.supported; }
  });
  $('save-credentials').addEventListener('click', async () => {
    if (demo) { toast('当前是界面演示模式，不会修改账户。'); return; }
    const creating = !auth.initialized;
    const currentPassword = $('credential-current').value, password = $('credential-password').value, username = $('credential-username').value.trim();
    if ((!creating && !currentPassword) || !password || !username) { toast(creating ? '请填写账户名和密码。' : '请填写当前密码、账户名和新密码。', true); return; }
    const b = $('save-credentials'); b.disabled = true;
    try {
      // Creating the remote account reuses the one-time setup endpoint; it never enables remote access by itself.
      const saved = creating
        ? await api('/api/auth/setup', { method: 'POST', body: { username, password, remoteEnabled: false } })
        : await api('/api/auth/credentials', { method: 'PUT', body: { username, password, currentPassword } });
      applyAuth(saved); $('credential-username').value = saved.username || username; $('credential-current').value = ''; $('credential-password').value = '';
      toast(creating ? '管理员账户已创建，现在可以启用远程访问并添加用户。' : '账户凭据已更新，远程会话需重新登录。');
    }
    catch (error) { toast(error.message, true); } finally { b.disabled = false; }
  });
  async function logout() { if (demo) { toast('当前是界面演示模式，无需退出登录。'); return; } try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (error) { if (error.status !== 401) { toast(`退出登录失败：${error.message}`, true); return; } } token = ''; auth = { ...auth, authenticated: false }; setAuthGate('login', '已退出登录。'); }
  $('logout-button').addEventListener('click', logout); $('logout-settings').addEventListener('click', logout);
  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const b = event.currentTarget.querySelector('[type="submit"]'); b.disabled = true; $('auth-error').classList.add('hidden');
    try { const data = await api('/api/auth/login', { method: 'POST', skipToken: true, body: { username: $('login-username').value.trim(), password: $('login-password').value } }); applyAuth(data); $('login-password').value = ''; await refreshState(); schedulePoll(); }
    catch (error) { $('auth-error').textContent = error.message; $('auth-error').classList.remove('hidden'); } finally { b.disabled = false; }
  });
  $('setup-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const password = $('setup-password').value, confirmation = $('setup-password-confirm').value;
    if (password !== confirmation) { $('auth-error').textContent = '两次输入的密码不一致。'; $('auth-error').classList.remove('hidden'); return; }
    const b = event.currentTarget.querySelector('[type="submit"]'); b.disabled = true; $('auth-error').classList.add('hidden');
    try { const data = await api('/api/auth/setup', { method: 'POST', body: { username: $('setup-username').value.trim(), password, remoteEnabled: $('setup-remote').checked } }); applyAuth(data); $('setup-password').value = ''; $('setup-password-confirm').value = ''; await refreshState(); schedulePoll(); }
    catch (error) { $('auth-error').textContent = error.message; $('auth-error').classList.remove('hidden'); } finally { b.disabled = false; }
  });
  $('device-set-timer').addEventListener('click', () => updateTimer(false)); $('device-cancel-timer').addEventListener('click', () => updateTimer(true));
  document.querySelectorAll('[data-vm-action]').forEach((b) => b.addEventListener('click', async () => { if (!selectedDevice || b.disabled) return; setBusy(b, true); try { await mutation(`/api/emulators/${encodeURIComponent(selectedDevice.index)}/action`, { action: b.dataset.vmAction }); if (!demo) toast('操作指令已发送'); } catch (error) { toast(error.message, true); } finally { setBusy(b, false); renderDeviceDialog(); } }));
  $('preview-dialog').addEventListener('close', () => { if (!$('preview-dialog').open) stopPreview(); }); $('preview-refresh').addEventListener('click', refreshPreview);
  $('preview-save').addEventListener('click', () => { if (previewDevice) saveCapture(previewDevice, $('preview-save')); });
  $('preview-control').addEventListener('change', () => {
    if ($('preview-control').checked && previewRunning()) { previewControl = true; syncPreviewControls(); refreshPreview(); refreshPreviewApps(); }
    else { disablePreviewControl(); refreshPreview(); }
  });
  $('preview-apps-refresh').addEventListener('click', refreshPreviewApps);
  document.querySelectorAll('[data-preview-key]').forEach((b) => b.addEventListener('click', () => sendPreviewInput({ type: 'key', key: b.dataset.previewKey })));
  $('preview-canvas').addEventListener('pointerdown', (event) => {
    if (!previewControl) return;
    previewPointers.add(event.pointerId);
    if (previewPointers.size !== 1 || !event.isPrimary) { cancelPreviewGesture(); return; }
    if (event.button !== 0 || !previewCanInput()) return;
    const point = previewPoint(event); if (!point) return;
    event.preventDefault();
    previewGesture = { ...point, id: event.pointerId, clientX: event.clientX, clientY: event.clientY, at: performance.now(), moved: false };
    $('preview-canvas').setPointerCapture(event.pointerId); $('preview-canvas').classList.add('gesturing');
  });
  $('preview-canvas').addEventListener('pointermove', (event) => {
    if (!previewGesture || previewGesture.id !== event.pointerId) return;
    event.preventDefault();
    if (Math.hypot(event.clientX - previewGesture.clientX, event.clientY - previewGesture.clientY) > 6) previewGesture.moved = true;
  });
  $('preview-canvas').addEventListener('pointerup', (event) => {
    previewPointers.delete(event.pointerId);
    const gesture = previewGesture;
    if (!gesture || gesture.id !== event.pointerId) return;
    event.preventDefault(); const end = previewPoint(event); cancelPreviewGesture();
    if (!end || !previewCanInput() || previewPointers.size || ['frameWidth', 'frameHeight', 'left', 'top', 'width', 'height'].some((key) => Math.abs(end[key] - gesture[key]) > 0.5)) return;
    const duration = Math.round(performance.now() - gesture.at), moved = gesture.moved || Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) > 6;
    const body = { type: moved || duration >= 500 ? 'swipe' : 'tap', x: gesture.x, y: gesture.y, frameWidth: gesture.frameWidth, frameHeight: gesture.frameHeight };
    if (body.type === 'swipe') Object.assign(body, { endX: moved ? end.x : gesture.x, endY: moved ? end.y : gesture.y, durationMs: Math.min(2000, Math.max(moved ? 100 : 500, duration)) });
    sendPreviewInput(body);
  });
  $('preview-canvas').addEventListener('pointercancel', (event) => { previewPointers.delete(event.pointerId); cancelPreviewGesture(); });
  $('preview-canvas').addEventListener('lostpointercapture', () => cancelPreviewGesture());
  $('preview-canvas').addEventListener('contextmenu', (event) => { if (previewControl) event.preventDefault(); });
  $('preview-image').addEventListener('dragstart', (event) => event.preventDefault());
  document.addEventListener('pointerup', (event) => previewPointers.delete(event.pointerId));
  document.addEventListener('pointercancel', (event) => previewPointers.delete(event.pointerId));
  window.addEventListener('resize', cancelPreviewGesture);
  window.addEventListener('blur', cancelPreviewGesture);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelPreview(); clearTimeout(thumbTimer); } else { refreshState(); if (previewDevice) refreshPreview(); scheduleThumbs(0); } schedulePoll(); });
  window.addEventListener('pagehide', () => { clearTimeout(pollTimer); stopPreview(); stopThumbs(); });
  async function init() {
    if (demo) {
      applyAuth({ authenticated: true, initialized: true, local: true });
      const now = Date.now(); normalize({ version: '1.0.0', connection: { connected: true, lastUpdatedAt: new Date().toISOString() }, settings: { pollIntervalSeconds: 5, previewIntervalSeconds: 3, port: 17830, closeToTray: true }, emulators: [
        { index: 0, name: 'MuMu 模拟器 12', status: 'running', adbPort: 16384, uptimeSeconds: 2527, startedAt: new Date(now - 2527000).toISOString(), autoStopAt: new Date(now + 1500000).toISOString() },
        { index: 1, name: '日常挂机', status: 'running', adbPort: 16416, uptimeSeconds: 1092, startedAt: new Date(now - 1092000).toISOString() },
        { index: 2, name: '测试专用', status: 'stopped', adbPort: 16448 },
        { index: 3, name: '备用模拟器', status: 'stopped', adbPort: 16480 },
      ], tasks: [{ id: 'demo-1', vmIndex: 0, action: 'stop', trigger: 'once', at: new Date(now + 1500000).toISOString(), nextRunAt: new Date(now + 1500000).toISOString(), enabled: true }, { id: 'demo-2', vmIndex: 2, action: 'start', trigger: 'daily', at: '20:00', durationMinutes: 60, nextRunAt: new Date(now + 3600000).toISOString(), enabled: true }] });
      logs = [{ at: new Date(now - 2527000).toISOString(), level: 'info', message: '演示记录 · MuMu 模拟器 12 启动成功' }, { at: new Date(now - 1092000).toISOString(), level: 'info', message: '演示记录 · 日常挂机启动成功' }]; render(); return;
    }
    try {
      const bootstrap = await api('/api/bootstrap', { timeout: 15000 }); applyAuth(bootstrap);
      // Local access is always authenticated; only remote visitors see the login or "not set up" gate.
      if (!bootstrap.authenticated) { setAuthGate(bootstrap.initialized ? 'login' : 'blocked'); return; }
    } catch (error) { setAuthGate('login', `无法连接认证服务：${error.message}`); return; }
    await refreshState(); schedulePoll();
  }
  init();
})();
