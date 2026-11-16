using System.Diagnostics;
using System.Globalization;

namespace MumuControl.Core;

public static class ScheduleRules
{
    public static readonly TimeSpan CatchUpWindow = TimeSpan.FromMinutes(5);
    public static DateTimeOffset NextDaily(string at, DateTimeOffset now)
    {
        if (!TimeOnly.TryParseExact(at, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var time))
            throw new ArgumentException("每日时间必须为 HH:mm。");
        var local = TimeZoneInfo.ConvertTime(now, TimeZoneInfo.Local);
        var target = DateTime.SpecifyKind(local.Date.Add(time.ToTimeSpan()), DateTimeKind.Unspecified);
        if (target <= local.DateTime) target = target.AddDays(1);
        // DST 春季不存在的分钟向后推至有效时间；秋季重叠分钟只安排一次。
        while (TimeZoneInfo.Local.IsInvalidTime(target)) target = target.AddMinutes(1);
        return new DateTimeOffset(target, TimeZoneInfo.Local.GetUtcOffset(target)).ToUniversalTime();
    }
    public static ScheduledTask Validate(ScheduledTask task, DateTimeOffset now)
    {
        if (task.VmIndex < 0 || task.VmIndex > 100000) throw new ArgumentException("模拟器编号无效。");
        if (task.Action is not ("start" or "stop" or "restart")) throw new ArgumentException("任务操作必须是启动、停止或重启。");
        if (task.Trigger is not ("once" or "daily" or "interval")) throw new ArgumentException("任务类型必须是单次、每日或按间隔重复。");
        if (task.Trigger == "interval" && task.RepeatMinutes is not (>= 1 and <= 10080)) throw new ArgumentException("重复间隔应为 1～10080 分钟。");
        ValidateDuration(task.DurationMinutes);
        if (task.Action != "start" && task.DurationMinutes is not null)
            throw new ArgumentException("只有启动任务可以附带倒计时。");
        DateTimeOffset next;
        if (task.Trigger == "daily") next = NextDaily(task.At, now);
        else if (task.Trigger == "interval") next = DateTimeOffset.Parse(task.At, CultureInfo.InvariantCulture).ToUniversalTime();
        else if (!DateTimeOffset.TryParse(task.At, CultureInfo.InvariantCulture, DateTimeStyles.None, out next) || next <= now)
            throw new ArgumentException("请选择未来的执行时间。");
        return task with { NextRunAt = next.ToUniversalTime() };
    }
    public static void ValidateDuration(int? minutes)
    {
        if (minutes is < 1 or > 10080) throw new ArgumentException("倒计时应为 1～10080 分钟。");
    }
}

public sealed class AppEngine : IAsyncDisposable
{
    private readonly IMuMuClient _client;
    private readonly StateStore _store;
    private readonly TimeProvider _clock;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly SemaphoreSlim _captureGate = new(1, 1);
    private readonly object _viewLock = new();
    private readonly Queue<LogEntry> _logs = new();
    private readonly Dictionary<int, DateTimeOffset> _unverifiedTimerRetryAt = [];
    private readonly CancellationTokenSource _shutdown = new();
    private readonly DateTimeOffset _createdAt;
    private StateDocument _document;
    private IReadOnlyList<VmInfo> _vms = [];
    private bool _connected;
    private string? _connectionError;
    private DateTimeOffset? _updatedAt;
    private DateTimeOffset _nextPoll = DateTimeOffset.MinValue;
    private Task? _worker;
    private Task? _apkWorker;
    private readonly List<ApkInstallJob> _apkJobs = [];
    private readonly HashSet<string> _quickStartOwners = new(StringComparer.Ordinal);

    public AppEngine(IMuMuClient client, StateStore store, TimeProvider? clock = null)
    {
        _client = client;
        _store = store;
        _clock = clock ?? TimeProvider.System;
        _createdAt = _clock.GetUtcNow();
        _document = store.Load();
        var presets = new Dictionary<string, List<QuickStartPreset>>(_document.QuickStartPresets, StringComparer.Ordinal);
        foreach (var (owner, items) in _document.QuickStarts)
            if (!presets.TryGetValue(owner, out var existing) || existing.All(preset => preset.Id != "default"))
                presets[owner] = (existing ?? []).Append(new("default", "默认配置", items)).ToList();
        var selections = new Dictionary<string, string>(_document.QuickStartSelections, StringComparer.Ordinal);
        foreach (var owner in presets.Keys)
            if (!selections.ContainsKey(owner)) selections[owner] = presets[owner][0].Id;
        _document = _document with { QuickStartPresets = presets, QuickStartSelections = selections, QuickStarts = new(StringComparer.Ordinal) };
        ValidateSettings(_document.Settings);
        if (string.IsNullOrWhiteSpace(_document.Settings.ManagerPath))
            _document = _document with { Settings = _document.Settings with { ManagerPath = MuMuClient.DiscoverManager() ?? "" } };
        foreach (var task in _document.Tasks)
            if (task.Id.Length > 64 || task.Action is not ("start" or "stop" or "restart") || task.Trigger is not ("once" or "daily" or "interval"))
                throw new InvalidDataException("配置中的计划任务格式无效。");
    }

    public AppSettings Settings { get { lock (_viewLock) return _document.Settings; } }
    public void Start()
    {
        if (_worker is not null) throw new InvalidOperationException("服务已启动。");
        Log("info", "本地服务已启动，定时任务将在程序运行期间执行。");
        _worker = Task.Run(WorkerAsync);
    }

    public object GetState(bool includeLocalSettings = true, IReadOnlySet<int>? visibleIndexes = null, string? quickStartOwner = null)
    {
        lock (_viewLock)
        {
            var now = _clock.GetUtcNow();
            using var process = Process.GetCurrentProcess();
            return new
            {
                version = "1.1.1",
                emulators = _vms.Where(vm => visibleIndexes is null || visibleIndexes.Contains(vm.Index)).Select(vm => new
                {
                    vm.Index, vm.Name,
                    startCount = _document.StartCounts.GetValueOrDefault(vm.Index),
                    status = _connected ? vm.Status : "unknown", vm.Pid, vm.AdbPort, vm.StartedAt,
                    uptimeSeconds = _connected && vm.StartedAt is {} since && vm.Status is "running" or "starting" ? (double?)Math.Max(0, (now - since).TotalSeconds) : null,
                    autoStopAt = _document.AutoStops.FirstOrDefault(a => a.VmIndex == vm.Index)?.DueAt
                }).ToArray(),
                tasks = _document.Tasks.Where(task => visibleIndexes is null || visibleIndexes.Contains(task.VmIndex)).ToArray(),
                quickStart = quickStartOwner is null ? [] : GetQuickStart(quickStartOwner, visibleIndexes),
                quickStartPresets = quickStartOwner is null ? [] : GetQuickStartPresets(quickStartOwner, visibleIndexes),
                quickStartPresetId = quickStartOwner is null ? null : GetQuickStartPresetId(quickStartOwner),
                quickStartRunning = quickStartOwner is not null && _quickStartOwners.Contains(quickStartOwner),
                settings = includeLocalSettings ? _document.Settings : _document.Settings with { ManagerPath = "" },
                connection = new { connected = _connected, managerPath = includeLocalSettings ? _document.Settings.ManagerPath : null, error = visibleIndexes is null ? _connectionError : _connectionError is null ? null : "MuMu 连接异常，请联系管理员。", lastUpdatedAt = _updatedAt },
                metrics = new { workingSetMb = Math.Round(process.WorkingSet64 / 1048576d, 1), uptimeSeconds = (now - _createdAt).TotalSeconds }
            };
        }
    }
    public object GetLogs(IReadOnlySet<int>? visibleIndexes = null)
    {
        lock (_viewLock)
        {
            var entries = _logs.Reverse();
            if (visibleIndexes is not null)
                entries = entries.Where(entry => entry.VmIndex is {} index && visibleIndexes.Contains(index));
            return new { entries = entries.ToArray() };
        }
    }
    public IReadOnlySet<int> GetEmulatorIndexes()
    {
        lock (_viewLock) return new HashSet<int>(_vms.Select(vm => vm.Index));
    }

    private async Task WorkerAsync()
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1), _clock);
        try
        {
            do
            {
                try
                {
                    await RefreshIfDueAsync(_shutdown.Token);
                    await TickAsync(_shutdown.Token);
                }
                catch (OperationCanceledException) when (_shutdown.IsCancellationRequested) { break; }
                catch (Exception ex)
                {
                    Log("error", "后台任务：" + ex.Message);
                    DiagnosticLog.Write("error", "后台任务异常", ex);
                }
            } while (await timer.WaitForNextTickAsync(_shutdown.Token));
        }
        catch (OperationCanceledException) when (_shutdown.IsCancellationRequested) { }
    }

    public async Task RefreshAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try { await RefreshLockedAsync(ct); }
        finally { _gate.Release(); }
    }

    private async Task RefreshIfDueAsync(CancellationToken ct)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (_clock.GetUtcNow() >= _nextPoll) await RefreshLockedAsync(ct);
        }
        finally { _gate.Release(); }
    }

    // All calls hold _gate, including the mandatory check immediately before a scheduled action.
    private async Task RefreshLockedAsync(CancellationToken ct)
    {
            var now = _clock.GetUtcNow();
            _nextPoll = now.AddSeconds(Settings.PollIntervalSeconds);
            try
            {
                var path = Settings.ManagerPath;
                if (string.IsNullOrWhiteSpace(path)) throw new InvalidOperationException("未找到 MuMuManager.exe，请在设置中指定安装路径。");
                var list = await _client.ListAsync(path, ct);
                bool wasConnected;
                lock (_viewLock)
                {
                    wasConnected = _connected;
                    _vms = list;
                    _connected = true;
                    _connectionError = null;
                    _updatedAt = now;
                }
                if (!wasConnected) Log("info", $"已连接 MuMu，发现 {list.Count} 个模拟器。");
                // Countdowns are bound to the emulator index only. Polling never cancels them:
                // PID changes, slow launches and app restarts must not drop a scheduled stop.
            }
            catch (OperationCanceledException) { throw; }
            catch (Exception ex)
            {
                bool changed;
                lock (_viewLock)
                {
                    changed = _connected || _connectionError != ex.Message;
                    _connected = false;
                    _connectionError = ex.Message;
                }
                if (changed) Log("error", ex.Message);
                DiagnosticLog.WriteThrottled("refresh-failure", TimeSpan.FromMinutes(5), "error", "读取 MuMu 状态失败", ex);
            }
    }

    public Task InputAsync(int index, RemoteInput input, CancellationToken ct = default, Action<int>? authorize = null)
    {
        input.Validate();
        VmInfo vm;
        string managerPath;
        lock (_viewLock)
        {
            vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("未找到该模拟器，请刷新列表。");
            if (!_connected) throw new InvalidOperationException("MuMu 未连接，请先检查设置并刷新。");
            if (vm.Status != "running") throw new InvalidOperationException("模拟器尚未启动完成，暂时无法操控。");
            managerPath = _document.Settings.ManagerPath;
        }
        // Input does not hold the scheduler lock while ADB executes a gesture.
        authorize?.Invoke(index);
        return _client.InputAsync(managerPath, vm, input, ct);
    }

    public async Task<IReadOnlyList<EmulatorApp>> ListAppsAsync(int index, CancellationToken ct = default, Action<int>? authorize = null)
    {
        VmInfo vm; string managerPath;
        lock (_viewLock)
        {
            vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("未找到该模拟器，请刷新列表。");
            if (!_connected) throw new InvalidOperationException("MuMu 未连接，请先检查设置并刷新。");
            if (vm.Status != "running") throw new InvalidOperationException("请先启动模拟器。");
            managerPath = _document.Settings.ManagerPath;
        }
        authorize?.Invoke(index);
        return await _client.ListAppsAsync(managerPath, vm, ct);
    }

    public async Task AppActionAsync(int index, EmulatorAppAction action, CancellationToken ct = default, Action<int>? authorize = null)
    {
        action.Validate();
        VmInfo vm; string managerPath;
        lock (_viewLock)
        {
            vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("未找到该模拟器，请刷新列表。");
            if (!_connected) throw new InvalidOperationException("MuMu 未连接，请先检查设置并刷新。");
            if (vm.Status != "running") throw new InvalidOperationException("请先启动模拟器。");
            managerPath = _document.Settings.ManagerPath;
        }
        authorize?.Invoke(index);
        var apps = await _client.ListAppsAsync(managerPath, vm, ct);
        if (!apps.Any(app => string.Equals(app.PackageName, action.PackageName, StringComparison.Ordinal)))
            throw new ArgumentException("只能启动或关闭列表中的用户应用，请刷新应用列表后重试。");
        await _client.AppActionAsync(managerPath, vm, action, ct);
    }

    public QuickStartItem[] GetQuickStart(string owner, IReadOnlySet<int>? visibleIndexes = null)
    {
        lock (_viewLock)
            return _document.QuickStartPresets.GetValueOrDefault(owner, [])
                .FirstOrDefault(preset => preset.Id == _document.QuickStartSelections.GetValueOrDefault(owner))?.Items
                ?.Where(item => visibleIndexes is null || visibleIndexes.Contains(item.VmIndex)).ToArray() ?? [];
    }

    public QuickStartPreset[] GetQuickStartPresets(string owner, IReadOnlySet<int>? visibleIndexes = null)
    {
        lock (_viewLock)
            return _document.QuickStartPresets.GetValueOrDefault(owner, []).Select(preset => preset with
            {
                Items = preset.Items.Where(item => visibleIndexes is null || visibleIndexes.Contains(item.VmIndex)).ToArray()
            }).ToArray();
    }

    public string? GetQuickStartPresetId(string owner)
    {
        lock (_viewLock)
        {
            var presets = _document.QuickStartPresets.GetValueOrDefault(owner, []);
            var selected = _document.QuickStartSelections.GetValueOrDefault(owner);
            return presets.Any(preset => preset.Id == selected) ? selected : presets.FirstOrDefault()?.Id;
        }
    }

    public static void ValidateQuickStart(string name, IReadOnlyList<QuickStartItem> items)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 64) throw new ArgumentException("预设名称为 1～64 个字符。");
        if (items is null || items.Count is < 1 or > 200) throw new ArgumentException("快捷启动预设需选择 1～200 个模拟器。");
        ValidateQuickStart(items);
    }

    public async Task<QuickStartPreset> SaveQuickStartPresetAsync(string owner, string? id, string name, IReadOnlyList<QuickStartItem> items, Action<int> authorize, CancellationToken ct = default)
    {
        name = name.Trim();
        ValidateQuickStart(name, items);
        await _gate.WaitAsync(ct);
        try
        {
            foreach (var item in items)
            {
                authorize(item.VmIndex);
                if (!_vms.Any(vm => vm.Index == item.VmIndex)) throw new ArgumentException("请选择存在的模拟器。");
            }
            var all = _document.QuickStartPresets.GetValueOrDefault(owner, []);
            var existing = string.IsNullOrEmpty(id) ? null : all.FirstOrDefault(preset => preset.Id == id)
                ?? throw new KeyNotFoundException("快捷启动预设不存在。");
            if (existing is null && all.Count >= 20) throw new ArgumentException("每个账户最多保存 20 个快捷启动预设。");
            if (all.Any(preset => preset.Id != existing?.Id && string.Equals(preset.Name, name, StringComparison.OrdinalIgnoreCase)))
                throw new ArgumentException("预设名称已存在，请使用其他名称。");
            var preset = new QuickStartPreset(existing?.Id ?? Guid.NewGuid().ToString("N"), name, items.ToArray());
            var profiles = new Dictionary<string, List<QuickStartPreset>>(_document.QuickStartPresets, StringComparer.Ordinal)
            { [owner] = all.Where(item => item.Id != preset.Id).Append(preset).ToList() };
            var selections = new Dictionary<string, string>(_document.QuickStartSelections, StringComparer.Ordinal) { [owner] = preset.Id };
            await CommitAsync(_document with { QuickStartPresets = profiles, QuickStartSelections = selections }, ct);
            return preset;
        }
        finally { _gate.Release(); }
    }

    public async Task SelectQuickStartPresetAsync(string owner, string id, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (!_document.QuickStartPresets.GetValueOrDefault(owner, []).Any(preset => preset.Id == id)) throw new KeyNotFoundException("快捷启动预设不存在。");
            var selections = new Dictionary<string, string>(_document.QuickStartSelections, StringComparer.Ordinal) { [owner] = id };
            await CommitAsync(_document with { QuickStartSelections = selections }, ct);
        }
        finally { _gate.Release(); }
    }

    public async Task DeleteQuickStartPresetAsync(string owner, string id, CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            var all = _document.QuickStartPresets.GetValueOrDefault(owner, []);
            if (!all.Any(preset => preset.Id == id)) throw new KeyNotFoundException("快捷启动预设不存在。");
            var updated = all.Where(preset => preset.Id != id).ToList();
            var profiles = new Dictionary<string, List<QuickStartPreset>>(_document.QuickStartPresets, StringComparer.Ordinal);
            if (updated.Count == 0) profiles.Remove(owner); else profiles[owner] = updated;
            var selections = new Dictionary<string, string>(_document.QuickStartSelections, StringComparer.Ordinal);
            if (selections.GetValueOrDefault(owner) == id)
            {
                if (updated.Count == 0) selections.Remove(owner); else selections[owner] = updated[0].Id;
            }
            await CommitAsync(_document with { QuickStartPresets = profiles, QuickStartSelections = selections }, ct);
        }
        finally { _gate.Release(); }
    }

    public static void ValidateQuickStart(IReadOnlyList<QuickStartItem> items)
    {
        if (items is null || items.Count > 200) throw new ArgumentException("快捷启动最多选择 200 个模拟器。");
        var seen = new HashSet<int>();
        foreach (var item in items)
        {
            if (item is null || item.VmIndex is < 0 or > 100000 || !seen.Add(item.VmIndex))
                throw new ArgumentException("快捷启动的模拟器编号无效或重复。");
            ScheduleRules.ValidateDuration(item.DurationMinutes);
        }
    }

    public async Task SaveQuickStartAsync(string owner, IReadOnlyList<QuickStartItem> items, Action<int> authorize, CancellationToken ct = default)
    {
        ValidateQuickStart(items);
        await _gate.WaitAsync(ct);
        try
        {
            foreach (var item in items)
            {
                authorize(item.VmIndex);
                if (!_vms.Any(vm => vm.Index == item.VmIndex)) throw new ArgumentException("请选择存在的模拟器。");
            }
            var all = _document.QuickStartPresets.GetValueOrDefault(owner, []);
            var profiles = new Dictionary<string, List<QuickStartPreset>>(_document.QuickStartPresets, StringComparer.Ordinal);
            var selections = new Dictionary<string, string>(_document.QuickStartSelections, StringComparer.Ordinal);
            if (items.Count == 0)
            {
                var updated = all.Where(preset => preset.Id != "default").ToList();
                if (updated.Count == 0) profiles.Remove(owner); else profiles[owner] = updated;
                if (selections.GetValueOrDefault(owner) == "default")
                {
                    if (updated.Count == 0) selections.Remove(owner); else selections[owner] = updated[0].Id;
                }
            }
            else
            {
                profiles[owner] = all.Where(preset => preset.Id != "default").Append(new("default", "默认配置", items.ToArray())).ToList();
                selections[owner] = "default";
            }
            await CommitAsync(_document with { QuickStartPresets = profiles, QuickStartSelections = selections }, ct);
        }
        finally { _gate.Release(); }
    }

    public async Task<IReadOnlyList<QuickStartResult>> RunQuickStartAsync(string owner, Action<int> authorize, CancellationToken ct = default)
        => await RunQuickStartAsync(owner, GetQuickStartPresetId(owner), authorize, ct);

    public async Task<IReadOnlyList<QuickStartResult>> RunQuickStartAsync(string owner, string? presetId, Action<int> authorize, CancellationToken ct = default)
    {
        QuickStartItem[] items;
        lock (_viewLock)
        {
            var id = presetId ?? _document.QuickStartSelections.GetValueOrDefault(owner);
            items = _document.QuickStartPresets.GetValueOrDefault(owner, []).FirstOrDefault(preset => preset.Id == id)?.Items.ToArray() ?? [];
            if (items.Length == 0) throw new ArgumentException("请先配置快捷启动预设。");
            if (!_quickStartOwners.Add(owner)) throw new InvalidOperationException("快捷启动正在执行，请勿重复启动。");
        }
        try
        {
            // Reject a stale permission grant before launching any instance.
            foreach (var item in items) authorize(item.VmIndex);
            await RefreshAsync(ct);
            var results = new List<QuickStartResult>();
            foreach (var item in items)
            {
                // Release between instances so countdowns and other users can keep working.
                await _gate.WaitAsync(ct);
                try
                {
                    authorize(item.VmIndex);
                    try
                    {
                        if (!_connected) throw new InvalidOperationException("MuMu 未连接，请检查设置后重试。");
                        var vm = _vms.FirstOrDefault(vm => vm.Index == item.VmIndex);
                        if (vm?.Status is "running" or "starting")
                            results.Add(new(item.VmIndex, "skipped", "已运行或正在启动，保留原有倒计时。"));
                        else
                        {
                            await ControlLockedAsync(item.VmIndex, "start", item.DurationMinutes, ct);
                            var message = item.DurationMinutes is {} minutes ? $"已发送启动指令，{minutes} 分钟后自动关闭。" : "已发送启动指令，不自动关闭。";
                            var resultStatus = "started";
                            if (item.HideWindow)
                            {
                                try { await ControlLockedAsync(item.VmIndex, "hide", null, ct); message += "已隐藏窗口。"; }
                                catch (OperationCanceledException) { throw; }
                                catch (Exception ex) { resultStatus = "warning"; message += "启动成功，但隐藏窗口失败：" + ex.Message; }
                            }
                            results.Add(new(item.VmIndex, resultStatus, message));
                        }
                    }
                    catch (OperationCanceledException) { throw; }
                    catch (Exception ex)
                    {
                        results.Add(new(item.VmIndex, "failed", ex.Message));
                        Log("error", $"#{item.VmIndex} 快捷启动失败：{ex.Message}", item.VmIndex);
                    }
                }
                finally { _gate.Release(); }
            }
            return results;
        }
        finally { lock (_viewLock) _quickStartOwners.Remove(owner); }
    }

    public async Task ControlAsync(int index, string action, int? durationMinutes = null, CancellationToken ct = default)
    {
        ScheduleRules.ValidateDuration(durationMinutes);
        if (action is not ("start" or "stop" or "restart" or "show" or "hide" or "home" or "back")) throw new ArgumentException("不支持的快捷操作。");
        if (durationMinutes is not null && action != "start") throw new ArgumentException("只有启动操作可以附带倒计时。");
        await _gate.WaitAsync(ct);
        try
        {
            if (action == "restart")
            {
                await RefreshLockedAsync(ct);
                if (!_vms.Any(vm => vm.Index == index && vm.Status == "running"))
                    throw new InvalidOperationException("只有运行中的模拟器可以立即重启。");
            }
            await ControlLockedAsync(index, action, durationMinutes, ct);
        }
        finally { _gate.Release(); }
    }
    private async Task ControlLockedAsync(int index, string action, int? durationMinutes, CancellationToken ct)
    {
        var vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("未找到该模拟器，请刷新列表。");
        if (!_connected) throw new InvalidOperationException("MuMu 未连接，请先检查设置并刷新。");
        if (action == "restart")
        {
            // Wait for shutdown to finish before launching; never race the two CLI commands.
            await ControlLockedAsync(index, "stop", null, ct);
            var wait = Stopwatch.StartNew();
            while (true)
            {
                await RefreshLockedAsync(ct);
                if (!_connected) throw new InvalidOperationException("重启期间连接中断，请检查模拟器状态。");
                var current = _vms.FirstOrDefault(v => v.Index == index);
                if (current is null) throw new InvalidOperationException("模拟器已不存在。");
                if (current.Status == "stopped") break;
                if (wait.Elapsed > TimeSpan.FromSeconds(90)) throw new TimeoutException("等待模拟器停止超时，本次重启未启动。");
                await Task.Delay(1000, ct);
            }
            await ControlLockedAsync(index, "start", null, ct);
            return;
        }
        if (action == "start" && vm.Status == "stopping") throw new InvalidOperationException("模拟器正在停止，请稍后再启动。");
        if (action is "show" or "hide" or "home" or "back" && vm.Status is not ("running" or "starting"))
            throw new InvalidOperationException("请先启动该模拟器。");
        var alreadyActive = vm.Status is "running" or "starting";
        if (!(action == "start" && alreadyActive) && !(action == "stop" && vm.Status is "stopped" or "stopping"))
            await _client.ControlAsync(Settings.ManagerPath, index, action, ct);
        var now = _clock.GetUtcNow();
        var timers = _document.AutoStops.ToList();
        if (action is "start" or "stop")
        {
            // An idempotent plain "start" on a running VM must not cancel its existing timer.
            if (action == "stop" || durationMinutes is not null || !alreadyActive)
                timers.RemoveAll(a => a.VmIndex == index);
            if (action == "start" && durationMinutes is {} minutes)
                timers.Add(new(index, now.AddMinutes(minutes), alreadyActive ? vm.Pid : 0, now));
            // Once MuMu accepted the command, a disconnected HTTP caller must not cancel persistence.
            var counts = new Dictionary<int, long>(_document.StartCounts);
            if (action == "start" && !alreadyActive) counts[index] = counts.GetValueOrDefault(index) + 1;
            await CommitAsync(_document with { AutoStops = timers, StartCounts = counts }, CancellationToken.None);
            if (action == "stop" || durationMinutes is not null || !alreadyActive)
                _unverifiedTimerRetryAt.Remove(index);
            lock (_viewLock)
            {
                _vms = _vms.Select(v => v.Index == index ? v with
                {
                    Status = action == "stop" ? v.Status == "stopped" ? "stopped" : "stopping" : v.Status == "running" ? "running" : "starting",
                    Pid = action == "start" && !alreadyActive ? 0 : v.Pid,
                    StartedAt = action == "start" ? alreadyActive ? v.StartedAt ?? now : now : v.StartedAt
                } : v).ToArray();
            }
            _nextPoll = DateTimeOffset.MinValue;
        }
        Log("info", $"#{index} {vm.Name}：{ActionName(action)}" + (durationMinutes is {} m ? $"，{m} 分钟后自动停止" : ""), index);
    }
    private static string ActionName(string action) => action switch { "start" => "启动", "stop" => "停止", "restart" => "重启", "show" => "显示窗口", "hide" => "隐藏窗口", "home" => "返回桌面", "back" => "返回", _ => action };

    public async Task SetAutoStopAsync(int index, int? minutes, CancellationToken ct = default)
    {
        ScheduleRules.ValidateDuration(minutes);
        await _gate.WaitAsync(ct);
        try
        {
            var vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("模拟器不存在。");
            if (!_connected || vm.Status is not ("running" or "starting")) throw new InvalidOperationException("请先启动模拟器。");
            var timers = _document.AutoStops.Where(a => a.VmIndex != index).ToList();
            var now = _clock.GetUtcNow();
            if (minutes is {} m) timers.Add(new(index, now.AddMinutes(m), vm.Pid, now));
            await CommitAsync(_document with { AutoStops = timers }, ct);
            _unverifiedTimerRetryAt.Remove(index);
            Log("info", $"#{index} " + (minutes is {} duration ? $"将在 {duration} 分钟后停止。" : "已取消倒计时。"), index);
        }
        finally { _gate.Release(); }
    }

    public async Task<ScheduledTask> SaveTaskAsync(ScheduledTask input, string? id = null, CancellationToken ct = default, Action<int>? authorize = null)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (_document.Tasks.Count >= 500 && id is null) throw new ArgumentException("计划任务最多 500 条。");
            if (!_vms.Any(v => v.Index == input.VmIndex)) throw new ArgumentException("请选择存在的模拟器。");
            var existing = id is null ? null : _document.Tasks.FirstOrDefault(t => t.Id == id) ?? throw new KeyNotFoundException("任务不存在。");
            if (existing is not null) authorize?.Invoke(existing.VmIndex);
            authorize?.Invoke(input.VmIndex);
            var task = ScheduleRules.Validate(input, _clock.GetUtcNow()) with { Id = existing?.Id ?? Guid.NewGuid().ToString("N"), LastRunAt = existing?.LastRunAt, LastResult = existing?.LastResult };
            var tasks = _document.Tasks.Where(t => t.Id != task.Id).Append(task).ToList();
            await CommitAsync(_document with { Tasks = tasks }, ct);
            Log("info", $"已保存 #{task.VmIndex} {ActionName(task.Action)}计划。", task.VmIndex);
            return task;
        }
        finally { _gate.Release(); }
    }
    public int? FindTaskVmIndex(string id)
    {
        lock (_viewLock) return _document.Tasks.FirstOrDefault(t => t.Id == id)?.VmIndex;
    }
    public async Task DeleteTaskAsync(string id, CancellationToken ct = default, Action<int>? authorize = null)
    {
        await _gate.WaitAsync(ct);
        try
        {
            var task = _document.Tasks.FirstOrDefault(t => t.Id == id) ?? throw new KeyNotFoundException("任务不存在。");
            authorize?.Invoke(task.VmIndex);
            await CommitAsync(_document with { Tasks = _document.Tasks.Where(t => t.Id != id).ToList() }, ct);
            Log("info", "已删除计划任务。", task.VmIndex);
        }
        finally { _gate.Release(); }
    }

    public async Task TickAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            var now = _clock.GetUtcNow();
            var hasDueAction = _document.AutoStops.Any(a => IsAutoStopDue(a, now))
                || _document.Tasks.Any(t => t.Enabled && t.NextRunAt <= now && now - t.NextRunAt.Value <= ScheduleRules.CatchUpWindow);
            // Cached PIDs may have changed since the last poll (for example an external restart).
            // Never issue a scheduled stop against an unverified cached process.
            if (_connected && hasDueAction) await RefreshLockedAsync(ct);
            now = _clock.GetUtcNow();
            foreach (var timer in _document.AutoStops.Where(a => IsAutoStopDue(a, now)).ToArray())
            {
                // While MuMu is unreachable the timer stays due and runs as soon as it reconnects.
                if (!_connected) continue;
                var vm = _vms.FirstOrDefault(v => v.Index == timer.VmIndex);
                if (vm is null || vm.Status == "stopped")
                {
                    await CommitAsync(_document with { AutoStops = _document.AutoStops.Where(a => a.VmIndex != timer.VmIndex).ToList() }, ct);
                    Log("info", vm is null ? $"#{timer.VmIndex} 模拟器已不存在，倒计时结束。" : $"#{timer.VmIndex} {vm.Name} 已处于停止状态，倒计时结束。", timer.VmIndex);
                    continue;
                }
                if (vm.Status == "stopping")
                {
                    // Already shutting down: re-check next poll instead of sending a second stop.
                    _unverifiedTimerRetryAt[timer.VmIndex] = now.AddSeconds(Settings.PollIntervalSeconds);
                    continue;
                }
                _unverifiedTimerRetryAt.Remove(timer.VmIndex);
                Log("info", $"#{timer.VmIndex} {vm.Name} 倒计时到期，执行自动停止。", timer.VmIndex);
                // Any non-stopped state (running, starting, unknown) is stopped by index.
                try { await ControlLockedAsync(timer.VmIndex, "stop", null, ct); }
                catch (OperationCanceledException) { throw; }
                catch (Exception ex)
                {
                    int attempts = timer.Attempts + 1;
                    var retry = timer with { Attempts = attempts, RetryAt = now.AddSeconds(Math.Min(300, 15 * attempts)) };
                    await CommitAsync(_document with { AutoStops = _document.AutoStops.Select(a => a.VmIndex == timer.VmIndex ? retry : a).ToList() }, ct);
                    Log("error", $"#{timer.VmIndex} 自动停止失败，稍后重试：{ex.Message}", timer.VmIndex);
                    DiagnosticLog.Write("error", $"#{timer.VmIndex} 自动停止异常（第 {attempts} 次）", ex);
                }
            }
            foreach (var task in _document.Tasks.Where(t => t.Enabled && t.NextRunAt <= now).ToArray())
            {
                bool missed = now - task.NextRunAt!.Value > ScheduleRules.CatchUpWindow;
                if (!_connected && !missed) continue;
                var claimed = task with
                {
                    Enabled = task.Trigger != "once",
                    NextRunAt = task.Trigger == "daily" ? ScheduleRules.NextDaily(task.At, now) : task.Trigger == "interval" ? now.AddMinutes(task.RepeatMinutes!.Value) : null,
                    LastRunAt = now,
                    LastResult = missed ? "已跳过：错过执行时间超过 5 分钟" : "执行中（若程序意外退出，请检查实例并手动重试）"
                };
                await ReplaceTaskAsync(claimed, ct); // 先持久化认领，防止重启后重复执行启动操作。
                if (missed) { Log("warning", $"#{task.VmIndex} 计划已跳过：错过执行时间超过 5 分钟。", task.VmIndex); continue; }
                try
                {
                    await ControlLockedAsync(task.VmIndex, task.Action, task.DurationMinutes, ct);
                    if (task.HideWindow && task.Action == "start") await ControlLockedAsync(task.VmIndex, "hide", null, ct);
                    await ReplaceTaskAsync(claimed with { LastResult = "执行成功" }, ct);
                }
                catch (OperationCanceledException) { throw; }
                catch (Exception ex)
                {
                    await ReplaceTaskAsync(claimed with { LastResult = "执行失败：" + ex.Message }, ct);
                    Log("error", $"#{task.VmIndex} 计划失败：{ex.Message}", task.VmIndex);
                    DiagnosticLog.Write("error", $"#{task.VmIndex} 计划任务 {task.Id} 异常", ex);
                }
            }
        }
        finally { _gate.Release(); }
    }
    private bool IsAutoStopDue(AutoStop timer, DateTimeOffset now) => timer.DueAt <= now
        && (timer.RetryAt is null || timer.RetryAt <= now)
        && (!_unverifiedTimerRetryAt.TryGetValue(timer.VmIndex, out var retryAt) || retryAt <= now);

    private Task ReplaceTaskAsync(ScheduledTask task, CancellationToken ct) => CommitAsync(_document with { Tasks = _document.Tasks.Select(t => t.Id == task.Id ? task : t).ToList() }, ct);

    public async Task<bool> UpdateSettingsAsync(AppSettings settings, CancellationToken ct = default)
    {
        ValidateSettings(settings);
        settings = settings with { ManagerPath = settings.ManagerPath.Trim().Trim('"') };
        ValidateSettings(settings);
        if (settings.ManagerPath.Length > 0 && (!File.Exists(settings.ManagerPath) || !Path.GetFileName(settings.ManagerPath).Equals("MuMuManager.exe", StringComparison.OrdinalIgnoreCase)))
            throw new ArgumentException("请填写实际存在的 MuMuManager.exe 完整路径。");
        await _gate.WaitAsync(ct);
        try
        {
            var restartRequired = settings.Port != _document.Settings.Port;
            var pathChanged = settings.ManagerPath != _document.Settings.ManagerPath;
            await CommitAsync(_document with { Settings = settings }, ct);
            if (pathChanged) { lock (_viewLock) { _connected = false; _vms = []; } }
            _nextPoll = DateTimeOffset.MinValue;
            Log("info", restartRequired ? "设置已保存，端口将在下次启动时生效。" : "设置已保存。");
            return restartRequired;
        }
        finally { _gate.Release(); }
    }
    public static void ValidateSettings(AppSettings settings)
    {
        if (settings.ManagerPath is null || settings.ManagerPath.Length > 2048) throw new ArgumentException("安装路径无效。");
        if (settings.Port is < 1024 or > 65535) throw new ArgumentException("本地端口应为 1024～65535。");
        if (settings.PollIntervalSeconds is < 3 or > 60) throw new ArgumentException("状态刷新间隔应为 3～60 秒。");
        if (settings.PreviewIntervalSeconds is < 1 or > 30) throw new ArgumentException("画面刷新间隔应为 1～30 秒。");
    }
    public async Task<byte[]> ScreenshotAsync(int index, CancellationToken ct = default)
    {
        if (!await _captureGate.WaitAsync(0, ct)) throw new InvalidOperationException("正在获取画面，请稍后重试。");
        try
        {
            VmInfo vm;
            string path;
            lock (_viewLock)
            {
                if (!_connected) throw new InvalidOperationException("MuMu 未连接。");
                vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("模拟器不存在。");
                path = _document.Settings.ManagerPath;
            }
            if (vm.Status != "running") throw new InvalidOperationException("Android 尚未启动完成，暂时无法获取画面。");
            return await _client.ScreenshotAsync(path, vm, ct);
        }
        finally { _captureGate.Release(); }
    }

    public Task<RawFrame> ThumbnailAsync(int index, int maxSide, CancellationToken ct = default)
    {
        VmInfo vm;
        string path;
        lock (_viewLock)
        {
            if (!_connected) throw new InvalidOperationException("MuMu 未连接。");
            vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException("模拟器不存在。");
            path = _document.Settings.ManagerPath;
        }
        if (vm.Status != "running") throw new InvalidOperationException("Android 尚未启动完成，暂时无法获取画面。");
        return _client.ThumbnailAsync(path, vm, maxSide, ct);
    }

    public object GetApkJobs(IReadOnlySet<int>? visibleIndexes = null, string? ownerId = null)
    {
        lock (_viewLock)
        {
            var jobs = _apkJobs.AsEnumerable().Reverse();
            if (ownerId is not null) jobs = jobs.Where(job => job.OwnerId == ownerId);
            if (visibleIndexes is not null)
                jobs = jobs.Select(job => job with { Items = job.Items.Where(item => visibleIndexes.Contains(item.Index)).ToArray() })
                    .Where(job => job.Items.Count > 0);
            var result = jobs.ToArray();
            return new { active = result.Any(job => job.Phase != "done"), jobs = result };
        }
    }
    public ApkInstallJob GetApkJob(string id)
    {
        lock (_viewLock) return _apkJobs.FirstOrDefault(j => j.Id == id) ?? throw new KeyNotFoundException("安装任务不存在。");
    }

    /// <summary>
    /// Installs one APK on several running instances in the background. Only one batch runs at a time;
    /// installs never hold the scheduler gate, so timers and tasks keep running during long installs.
    /// </summary>
    public ApkInstallJob StartApkInstall(IReadOnlyList<int> indexes, string fileName, string source, ApkPreparer prepare, Action? cleanup = null, string? ownerId = null)
    {
        var distinct = indexes.Distinct().ToArray();
        if (distinct.Length == 0) throw new ArgumentException("请至少选择一个模拟器。");
        if (distinct.Length > 200) throw new ArgumentException("一次最多选择 200 个模拟器。");
        ApkInstallJob job;
        lock (_viewLock)
        {
            if (_shutdown.IsCancellationRequested) throw new InvalidOperationException("程序正在退出。");
            if (_apkWorker is { IsCompleted: false }) throw new InvalidOperationException("已有 APK 安装任务正在进行，请等待完成后再试。");
            if (!_connected) throw new InvalidOperationException("MuMu 未连接，请先检查设置并刷新。");
            var items = new List<ApkInstallItem>();
            foreach (var index in distinct)
            {
                var vm = _vms.FirstOrDefault(v => v.Index == index) ?? throw new ArgumentException($"未找到模拟器 #{index}，请刷新列表。");
                if (vm.Status != "running") throw new InvalidOperationException($"#{index} {vm.Name} 未在运行，请先启动并等待 Android 完成启动。");
                items.Add(new(index, vm.Name, "pending"));
            }
            job = new ApkInstallJob
            {
                Id = Guid.NewGuid().ToString("N"), FileName = fileName, Source = source, OwnerId = ownerId,
                StartedAt = _clock.GetUtcNow(), Items = items
            };
            _apkJobs.Add(job);
            while (_apkJobs.Count > 10) _apkJobs.RemoveAt(0);
            _apkWorker = Task.Run(() => RunApkInstallAsync(job.Id, prepare, cleanup));
        }
        Log("info", $"开始安装 APK「{fileName}」到 {distinct.Length} 个模拟器。");
        return job;
    }

    private async Task RunApkInstallAsync(string id, ApkPreparer prepare, Action? cleanup)
    {
        var ct = _shutdown.Token;
        try
        {
            var path = await prepare((received, total) => UpdateApkJob(id, j => j with { ReceivedBytes = received, TotalBytes = total }), ct);
            UpdateApkJob(id, j => j with { Phase = "installing" });
            var items = GetApkJob(id).Items;
            await Parallel.ForEachAsync(items, new ParallelOptions { MaxDegreeOfParallelism = 3, CancellationToken = ct }, async (item, token) =>
            {
                SetApkItem(id, item.Index, "installing", null);
                try
                {
                    VmInfo vm;
                    string manager;
                    lock (_viewLock)
                    {
                        // The instance may have stopped while the APK was downloading.
                        vm = _vms.FirstOrDefault(v => v.Index == item.Index) ?? throw new InvalidOperationException("模拟器已不存在。");
                        manager = _document.Settings.ManagerPath;
                    }
                    if (vm.Status != "running") throw new InvalidOperationException("模拟器未在运行。");
                    await _client.InstallApkAsync(manager, vm, path, token);
                    SetApkItem(id, item.Index, "success", null);
                }
                catch (OperationCanceledException) when (token.IsCancellationRequested) { throw; }
                catch (Exception ex)
                {
                    SetApkItem(id, item.Index, "failed", ex.Message);
                    DiagnosticLog.Write("warning", $"#{item.Index} 安装 APK 失败：{ex.Message}");
                }
            });
            var done = GetApkJob(id);
            int ok = done.Items.Count(i => i.Status == "success");
            Log(ok == done.Items.Count ? "info" : "error", $"APK「{done.FileName}」安装完成：成功 {ok} 个，失败 {done.Items.Count - ok} 个。");
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            UpdateApkJob(id, j => j with { Error = "程序退出，安装已中止。" });
        }
        catch (Exception ex)
        {
            UpdateApkJob(id, j => j with { Error = ex.Message, Items = j.Items.Select(i => i.Status == "pending" ? i with { Status = "failed", Message = "未执行" } : i).ToArray() });
            Log("error", $"APK 安装失败：{ex.Message}");
            DiagnosticLog.Write("error", "APK 安装任务异常", ex);
        }
        finally
        {
            try { cleanup?.Invoke(); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { DiagnosticLog.Write("warning", "清理 APK 临时文件失败：" + ex.Message); }
            UpdateApkJob(id, j => j with { Phase = "done", FinishedAt = _clock.GetUtcNow() });
        }
    }
    private void UpdateApkJob(string id, Func<ApkInstallJob, ApkInstallJob> change)
    {
        lock (_viewLock)
        {
            var position = _apkJobs.FindIndex(j => j.Id == id);
            if (position >= 0) _apkJobs[position] = change(_apkJobs[position]);
        }
    }
    private void SetApkItem(string id, int index, string status, string? message) =>
        UpdateApkJob(id, j => j with { Items = j.Items.Select(i => i.Index == index ? i with { Status = status, Message = message } : i).ToArray() });

    private async Task CommitAsync(StateDocument document, CancellationToken ct)
    {
        await _store.SaveAsync(document, ct);
        lock (_viewLock) _document = document;
        foreach (var index in _unverifiedTimerRetryAt.Keys.Where(index => !document.AutoStops.Any(a => a.VmIndex == index)).ToArray())
            _unverifiedTimerRetryAt.Remove(index);
    }
    public void LogWarning(string message) => Log("warning", message);
    private void Log(string level, string message, int? vmIndex = null)
    {
        // Every activity entry is mirrored to diagnostics.log so both files share one timeline.
        DiagnosticLog.Write(level, "[活动] " + message);
        var entry = new LogEntry(_clock.GetUtcNow(), level, message, vmIndex);
        lock (_viewLock)
        {
            _logs.Enqueue(entry);
            while (_logs.Count > 200) _logs.Dequeue();
            try
            {
                Directory.CreateDirectory(_store.DirectoryPath);
                var path = Path.Combine(_store.DirectoryPath, "activity.log");
                if (File.Exists(path) && new FileInfo(path).Length > 256 * 1024) File.Move(path, path + ".1", true);
                File.AppendAllText(path, $"{entry.At:O} [{level}] {message.Replace('\r', ' ').Replace('\n', ' ')}{Environment.NewLine}");
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
    public async ValueTask DisposeAsync()
    {
        _shutdown.Cancel();
        if (_worker is not null) await _worker;
        Task? apkWorker;
        lock (_viewLock) apkWorker = _apkWorker;
        if (apkWorker is not null) await apkWorker;
        // HTTP server is stopped before this point, so no new operations can enter.
        await _gate.WaitAsync();
        await _captureGate.WaitAsync();
        _client.Dispose();
        _captureGate.Release();
        _gate.Release();
        _shutdown.Dispose();
        _captureGate.Dispose();
        _gate.Dispose();
    }
}
