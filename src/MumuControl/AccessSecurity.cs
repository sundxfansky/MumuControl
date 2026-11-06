using System.Net;
using System.Net.NetworkInformation;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MumuControl;

/// <summary>Credentials stay on this Windows account; sessions never leave memory.</summary>
public sealed class AccessSecurity : IDisposable
{
    private const int HashIterations = 600_000;
    // 100 users with 200 six-digit indexes each remain well below this limit,
    // including the indented JSON used by AppJson.
    private const int MaxDocumentBytes = 1024 * 1024;
    private static readonly TimeSpan IdleLifetime = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan AbsoluteLifetime = TimeSpan.FromHours(12);
    private readonly string _directory;
    private readonly string _path;
    private readonly object _sync = new();
    private readonly SemaphoreSlim _credentialGate = new(1, 1);
    private readonly SemaphoreSlim _hashGate = new(2, 2);
    private readonly Dictionary<string, AccessSession> _sessions = new(StringComparer.Ordinal);
    private readonly Dictionary<string, List<DateTimeOffset>> _failures = new(StringComparer.Ordinal);
    private readonly List<DateTimeOffset> _globalFailures = [];
    private readonly byte[] _dummySalt = RandomNumberGenerator.GetBytes(16);
    private readonly byte[] _dummyHash = RandomNumberGenerator.GetBytes(32);
    private AccessDocument _document;
    private long _remoteSessionGeneration;
    /// <summary>
    /// Requests on the loopback management port need no password. They share this one in-memory
    /// session; its token is still required on writes (CSRF) and changes on every restart.
    /// </summary>
    public AccessSession LocalSession { get; } = new(NewToken(), NewToken(), true, "127.0.0.1", DateTimeOffset.UtcNow, DateTimeOffset.MaxValue, null, "", true);
    public bool Initialized { get { lock (_sync) return _document.Users.Count > 0; } }
    public bool RemoteEnabled { get { lock (_sync) return _document.RemoteEnabled && _document.Users.Count > 0; } }
    public int RemotePort { get { lock (_sync) return _document.RemotePort; } }
    public string PublicOrigin { get { lock (_sync) return _document.PublicOrigin; } }

    public AccessSecurity(string dataDirectory, int localPort)
    {
        _directory = Path.Combine(Path.GetFullPath(dataDirectory), "security");
        Directory.CreateDirectory(_directory);
        // Inherited permissions may grant other interactive Windows users access to app data.
        var user = WindowsIdentity.GetCurrent().User ?? throw new InvalidOperationException("无法确认当前 Windows 账户。");
        var permissions = new DirectorySecurity();
        permissions.SetAccessRuleProtection(isProtected: true, preserveInheritance: false);
        permissions.AddAccessRule(new FileSystemAccessRule(user, FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
        permissions.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
        new DirectoryInfo(_directory).SetAccessControl(permissions);
        _path = Path.Combine(_directory, "access.json");
        _document = File.Exists(_path) ? Load() : new AccessDocument { RemotePort = localPort == 65535 ? 65534 : localPort + 1 };
    }

    private AccessDocument Load()
    {
        try
        {
            using var input = new FileStream(_path, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (input.Length is <= 0 or > MaxDocumentBytes) throw new InvalidDataException("安全配置文件大小无效。");
            using var json = JsonDocument.Parse(input);
            if (json.RootElement.ValueKind != JsonValueKind.Object
                || !json.RootElement.TryGetProperty("version", out var versionValue)
                || versionValue.ValueKind != JsonValueKind.Number || !versionValue.TryGetInt32(out var version) || version is not (1 or 2))
                throw new InvalidDataException("不支持的安全配置版本。");

            AccessDocument data;
            if (version == 1)
            {
                var legacy = json.RootElement.Deserialize<LegacyAccessDocument>(Core.AppJson.Options)
                    ?? throw new InvalidDataException("安全配置文件为空。");
                ValidateCredentials(legacy.Username!, "Recovery123456");
                ValidateHash(legacy.Salt, legacy.PasswordHash, legacy.Iterations);
                var admin = new AccessUser
                {
                    Id = NewToken()[..24], Username = legacy.Username!, Salt = legacy.Salt,
                    PasswordHash = legacy.PasswordHash, Iterations = legacy.Iterations, IsAdmin = true
                };
                data = new AccessDocument
                {
                    Users = [admin], RemoteEnabled = legacy.RemoteEnabled, RemotePort = legacy.RemotePort,
                    PublicOrigin = legacy.PublicOrigin
                };
            }
            else data = json.RootElement.Deserialize<AccessDocument>(Core.AppJson.Options)
                ?? throw new InvalidDataException("安全配置文件为空。");

            ValidateDocument(data);
            data = data with { PublicOrigin = NormalizePublicOrigin(data.PublicOrigin) };
            // Close the source before atomically replacing it on Windows.
            input.Dispose();
            if (version == 1) Save(data);
            return data;
        }
        catch (Exception ex) when (ex is JsonException or ArgumentException or FormatException)
        {
            throw new InvalidDataException("安全配置文件无效，请在本机恢复备份。", ex);
        }
    }

    private static void ValidateDocument(AccessDocument data)
    {
        if (data.Version != 2 || data.RemotePort is < 1024 or > 65535 || data.PublicOrigin is null
            || data.Users is null || data.Users.Count is < 1 or > 100)
            throw new InvalidDataException("安全配置文件无效，请在本机恢复备份。");
        foreach (var user in data.Users)
        {
            if (user is null || string.IsNullOrWhiteSpace(user.Id) || user.Id.Length > 64 || user.Id.Any(char.IsControl)
                || user.SimulatorIndexes is null || user.SimulatorIndexes.Length > 200
                || user.SimulatorIndexes.Any(i => i is < 0 or > 100000)
                || user.SimulatorIndexes.Distinct().Count() != user.SimulatorIndexes.Length)
                throw new InvalidDataException("安全配置中的用户无效。");
            ValidateCredentials(user.Username, "Recovery123456");
            ValidateHash(user.Salt, user.PasswordHash, user.Iterations);
        }
        if (!data.Users[0].IsAdmin || data.Users[0].Disabled || data.Users[0].SimulatorIndexes.Length != 0
            || data.Users.Count(u => u.IsAdmin) != 1
            || data.Users.Select(u => u.Username).Distinct(StringComparer.OrdinalIgnoreCase).Count() != data.Users.Count
            || data.Users.Select(u => u.Id).Distinct(StringComparer.Ordinal).Count() != data.Users.Count)
            throw new InvalidDataException("安全配置中的首个用户必须为唯一管理员。");
    }

    private static void ValidateHash(string? salt, string? hash, int iterations)
    {
        if (iterations != HashIterations || salt is null || hash is null
            || Convert.FromBase64String(salt).Length != 16 || Convert.FromBase64String(hash).Length != 32)
            throw new InvalidDataException("账户验证数据无效。");
    }

    /// <summary>The first account is the administrator; local access never needs a password.</summary>
    public async Task InitializeAsync(string username, string password, bool remoteEnabled, string ip)
    {
        ValidateCredentials(username, password);
        if (!await _credentialGate.WaitAsync(0)) throw new AccessLimitException();
        try
        {
            if (Initialized) throw new InvalidOperationException("账户已初始化，请登录后在本机修改。");
            var credentials = await CreateHashAsync(username, password);
            lock (_sync)
            {
                var admin = ToUser(credentials, isAdmin: true);
                var next = _document with { Users = [admin], RemoteEnabled = remoteEnabled };
                Save(next);
                _document = next;
            }
            Audit("管理员账户已在本机创建；远程访问" + (remoteEnabled ? "已启用" : "未启用"), ip);
        }
        finally { _credentialGate.Release(); }
    }

    public async Task<AccessSession?> LoginAsync(string username, string password, bool local, string ip)
    {
        if (!Initialized) return null;
        if (!await _credentialGate.WaitAsync(0)) throw new AccessLimitException();
        try
        {
            if (LoginBlocked(ip, local)) throw new AccessLimitException();
            if (username is null || password is null || username.Length > 128 || password.Length > 128)
            { RegisterFailure(ip, local); return null; }
            AccessUser? user;
            long remoteGeneration;
            lock (_sync) { user = _document.Users.FirstOrDefault(u => string.Equals(u.Username, username, StringComparison.OrdinalIgnoreCase)); remoteGeneration = _remoteSessionGeneration; }
            bool match = await VerifyAsync(user, username, password);
            if (!match || user is null || user.Disabled) { RegisterFailure(ip, local); Audit("登录验证失败", ip); return null; }
            var session = CreateSession(local, ip, remoteGeneration, user);
            lock (_sync) _failures.Remove(FailureKey(ip, local));
            Audit(local ? "本机登录成功" : "远程登录成功", ip);
            return session;
        }
        finally { _credentialGate.Release(); }
    }

    public async Task ChangeCredentialsAsync(string username, string password, string currentPassword, string ip)
    {
        ValidateCredentials(username, password);
        if (currentPassword is null || currentPassword.Length > 128) throw new ArgumentException("当前密码不正确。");
        if (!await _credentialGate.WaitAsync(0)) throw new AccessLimitException();
        try
        {
            if (LoginBlocked(ip, local: true)) throw new AccessLimitException();
            AccessDocument data;
            lock (_sync) data = _document;
            var admin = data.Users.SingleOrDefault(u => u.IsAdmin);
            if (admin is null || !await VerifyAsync(admin, admin.Username, currentPassword))
            { RegisterFailure(ip, local: true); throw new UnauthorizedAccessException("当前密码不正确。"); }
            lock (_sync)
                if (_document.Users.Any(u => !u.IsAdmin && string.Equals(u.Username, username, StringComparison.OrdinalIgnoreCase)))
                    throw new ArgumentException("该账户名已由其他用户使用。");
            var credentials = await CreateHashAsync(username, password);
            lock (_sync)
            {
                var current = _document;
                var existingAdmin = current.Users.Single(u => u.IsAdmin);
                var updatedAdmin = ToUser(credentials, isAdmin: true, id: existingAdmin.Id);
                var users = current.Users.Select(u => u.Id == existingAdmin.Id ? updatedAdmin : u).ToList();
                var next = current with { Users = users };
                Save(next);
                _document = next;
                foreach (var key in _sessions.Where(s => !s.Value.Local).Select(s => s.Key).ToArray()) _sessions.Remove(key);
                _remoteSessionGeneration++;
                _failures.Remove(FailureKey(ip, local: true));
            }
            Audit("账户凭据已在本机修改，所有远程会话失效", ip);
        }
        finally { _credentialGate.Release(); }
    }

    public void SetRemote(bool enabled, int port, string ip, string? publicOrigin = null)
    {
        if (port is < 1024 or > 65535) throw new ArgumentException("远程端口应为 1024～65535。");
        var normalizedOrigin = publicOrigin is null ? null : NormalizePublicOrigin(publicOrigin);
        lock (_sync)
        {
            if (_document.Users.Count == 0) throw new InvalidOperationException("请先在本机初始化账户。");
            var next = _document with { RemoteEnabled = enabled, RemotePort = port, PublicOrigin = normalizedOrigin ?? _document.PublicOrigin };
            Save(next);
            _document = next;
            _remoteSessionGeneration++;
            foreach (var key in _sessions.Where(s => !s.Value.Local).Select(s => s.Key).ToArray()) _sessions.Remove(key);
        }
        Audit($"本机已{(enabled ? "启用" : "关闭")}远程访问，端口 {port}", ip);
    }

    public AccessSession? FindSession(string? token, bool local, string ip)
    {
        if (token is null || token.Length != 64) return null;
        var key = SessionKey(token);
        lock (_sync)
        {
            var now = DateTimeOffset.UtcNow;
            RemoveExpired(now);
            if (!_sessions.TryGetValue(key, out var session) || session.Local != local || session.Ip != ip) return null;
            if (!_document.Users.Any(u => u.Id == session.UserId && !u.Disabled)) { _sessions.Remove(key); return null; }
            session.LastSeenAt = now;
            return session;
        }
    }
    private AccessSession CreateSession(bool local, string ip, long remoteGeneration, AccessUser user)
    {
        var now = DateTimeOffset.UtcNow;
        lock (_sync)
        {
            if (!local && (!_document.RemoteEnabled || remoteGeneration != _remoteSessionGeneration))
                throw new InvalidOperationException("远程访问配置已更改，请刷新页面后重新登录。");
            // Deletion can run while PBKDF2 is being computed. Never resurrect a
            // deleted account or issue a session from credentials that changed.
            var current = _document.Users.FirstOrDefault(u => u.Id == user.Id && !u.Disabled);
            if (current is null || current.Username != user.Username || current.PasswordHash != user.PasswordHash
                || current.Salt != user.Salt || current.IsAdmin != user.IsAdmin)
                throw new InvalidOperationException("账户已更改，请刷新页面后重新登录。");
            var session = new AccessSession(NewToken(), NewToken(), local, ip, now, now + AbsoluteLifetime, current.Id, current.Username, current.IsAdmin);
            RemoveExpired(now);
            if (_sessions.Count >= 32) _sessions.Remove(_sessions.MinBy(s => s.Value.LastSeenAt).Key);
            _sessions.Add(SessionKey(session.Cookie), session);
            return session;
        }
    }
    public void Logout(AccessSession session)
    { lock (_sync) _sessions.Remove(SessionKey(session.Cookie)); Audit("会话已退出", session.Ip); }
    public string? Username { get { lock (_sync) return _document.Users.SingleOrDefault(u => u.IsAdmin)?.Username; } }
    public bool IsAdmin(AccessSession? session)
    {
        lock (_sync) return ReferenceEquals(session, LocalSession) || UserForSessionLocked(session)?.IsAdmin == true;
    }
    private AccessUser? UserForSessionLocked(AccessSession? session)
    {
        if (session is null || !_sessions.TryGetValue(SessionKey(session.Cookie), out var registered) || !ReferenceEquals(registered, session)) return null;
        var now = DateTimeOffset.UtcNow;
        if (session.ExpiresAt <= now || session.LastSeenAt + IdleLifetime <= now) return null;
        return _document.Users.FirstOrDefault(u => u.Id == session.UserId && !u.Disabled);
    }
    public IReadOnlySet<int> VisibleSimulatorIndexes(AccessSession? session)
    {
        lock (_sync)
        {
            var user = UserForSessionLocked(session);
            if (ReferenceEquals(session, LocalSession) || user?.IsAdmin == true) return new HashSet<int>(_document.Users.SelectMany(u => u.SimulatorIndexes));
            return user is null ? new HashSet<int>() : new HashSet<int>(user.SimulatorIndexes);
        }
    }
    public IReadOnlyList<UserSummary> Users()
    {
        lock (_sync) return Array.AsReadOnly(_document.Users.Select(Summary).ToArray());
    }
    private static UserSummary Summary(AccessUser user) => new(user.Id, user.Username, user.IsAdmin, user.SimulatorIndexes.ToArray());
    public async Task<UserSummary> CreateUserAsync(string username, string password, int[] simulatorIndexes, IReadOnlySet<int> knownIndexes, string ip)
    {
        var indexes = CopyUserIndexes(simulatorIndexes, knownIndexes);
        ValidateCredentials(username, password);
        if (!await _credentialGate.WaitAsync(0)) throw new AccessLimitException();
        try
        {
            lock (_sync)
            {
                if (_document.Users.Count == 0) throw new InvalidOperationException("请先创建首个管理员账户。");
                if (_document.Users.Count >= 100) throw new ArgumentException("用户数量最多 100 个。");
                if (_document.Users.Any(u => string.Equals(u.Username, username, StringComparison.OrdinalIgnoreCase))) throw new ArgumentException("该账户名已存在。");
            }
            var credentials = await CreateHashAsync(username, password);
            var user = ToUser(credentials, false) with { SimulatorIndexes = indexes };
            lock (_sync)
            {
                if (_document.Users.Any(u => string.Equals(u.Username, username, StringComparison.OrdinalIgnoreCase))) throw new ArgumentException("该账户名已存在。");
                var next = _document with { Users = _document.Users.Append(user).ToList() };
                Save(next); _document = next;
            }
            Audit("管理员创建了用户 " + username, ip);
            return Summary(user);
        }
        finally { _credentialGate.Release(); }
    }
    public async Task<UserSummary> UpdateUserAsync(string id, int[] simulatorIndexes, IReadOnlySet<int> knownIndexes, string? password, string ip)
    {
        if (!string.IsNullOrEmpty(password)) ValidatePassword(password);
        if (!await _credentialGate.WaitAsync(0)) throw new AccessLimitException();
        try
        {
            AccessUser user;
            lock (_sync) user = _document.Users.FirstOrDefault(u => u.Id == id && !u.IsAdmin) ?? throw new KeyNotFoundException("用户不存在。");
            // An instance may be temporarily absent from discovery. Preserve an
            // existing grant, while requiring new grants to be known instances.
            var indexes = CopyUserIndexes(simulatorIndexes, knownIndexes, user.SimulatorIndexes);
            AccessUser? updatedCredentials = null;
            if (!string.IsNullOrEmpty(password)) updatedCredentials = ToUser(await CreateHashAsync(user.Username, password), false, user.Id);
            lock (_sync)
            {
                var current = _document.Users.FirstOrDefault(u => u.Id == id && !u.IsAdmin) ?? throw new KeyNotFoundException("用户不存在。");
                var updated = (updatedCredentials ?? current) with { SimulatorIndexes = indexes, Disabled = current.Disabled };
                var next = _document with { Users = _document.Users.Select(u => u.Id == id ? updated : u).ToList() };
                Save(next); _document = next;
                if (updatedCredentials is not null)
                    foreach (var key in _sessions.Where(s => s.Value.UserId == id).Select(s => s.Key).ToArray()) _sessions.Remove(key);
                user = updated;
            }
            Audit("管理员更新了用户权限 " + user.Username, ip);
            return Summary(user);
        }
        finally { _credentialGate.Release(); }
    }
    public void DeleteUser(string id, string ip)
    {
        lock (_sync)
        {
            var user = _document.Users.FirstOrDefault(u => u.Id == id && !u.IsAdmin) ?? throw new KeyNotFoundException("用户不存在。");
            var next = _document with { Users = _document.Users.Where(u => u.Id != id).ToList() };
            Save(next); _document = next;
            foreach (var key in _sessions.Where(s => s.Value.UserId == id).Select(s => s.Key).ToArray()) _sessions.Remove(key);
            Audit("管理员删除了用户 " + user.Username, ip);
        }
    }
    private void RemoveExpired(DateTimeOffset now)
    {
        foreach (var key in _sessions.Where(s => s.Value.ExpiresAt <= now || s.Value.LastSeenAt + IdleLifetime <= now).Select(s => s.Key).ToArray()) _sessions.Remove(key);
    }

    private static string FailureKey(string ip, bool local) => (local ? "local:" : "remote:") + ip;
    private bool LoginBlocked(string ip, bool local)
    {
        lock (_sync)
        {
            var now = DateTimeOffset.UtcNow;
            _globalFailures.RemoveAll(x => x + TimeSpan.FromMinutes(5) <= now);
            foreach (var key in _failures.Keys.ToArray())
            {
                _failures[key].RemoveAll(x => x + TimeSpan.FromMinutes(15) <= now);
                if (_failures[key].Count == 0) _failures.Remove(key);
            }
            return !local && _globalFailures.Count >= 30 || _failures.TryGetValue(FailureKey(ip, local), out var list) && list.Count >= 5;
        }
    }
    private void RegisterFailure(string ip, bool local)
    {
        lock (_sync)
        {
            var now = DateTimeOffset.UtcNow;
            var key = FailureKey(ip, local);
            if (!_failures.ContainsKey(key))
            {
                if (_failures.Count >= 256) _failures.Remove(_failures.MinBy(x => x.Value[^1]).Key);
                _failures[key] = [];
            }
            _failures[key].Add(now);
            if (!local) _globalFailures.Add(now);
        }
    }
    private async Task<bool> VerifyAsync(AccessUser? user, string username, string password)
    {
        if (!await _hashGate.WaitAsync(0)) throw new AccessLimitException();
        try
        {
            var salt = user is null ? _dummySalt : Convert.FromBase64String(user.Salt);
            var expected = user is null ? _dummyHash : Convert.FromBase64String(user.PasswordHash);
            var actual = await Task.Run(() => Rfc2898DeriveBytes.Pbkdf2(password, salt, HashIterations, HashAlgorithmName.SHA256, 32));
            try { return CryptographicOperations.FixedTimeEquals(actual, expected) & (user is not null && string.Equals(user.Username, username, StringComparison.OrdinalIgnoreCase)); }
            finally { CryptographicOperations.ZeroMemory(actual); }
        }
        finally { _hashGate.Release(); }
    }
    private async Task<AccessUser> CreateHashAsync(string username, string password)
    {
        await _hashGate.WaitAsync();
        try
        {
            var salt = RandomNumberGenerator.GetBytes(16);
            var hash = await Task.Run(() => Rfc2898DeriveBytes.Pbkdf2(password, salt, HashIterations, HashAlgorithmName.SHA256, 32));
            try { return new AccessUser { Username = username, Salt = Convert.ToBase64String(salt), PasswordHash = Convert.ToBase64String(hash), Iterations = HashIterations }; }
            finally { CryptographicOperations.ZeroMemory(hash); }
        }
        finally { _hashGate.Release(); }
    }
    private static AccessUser ToUser(AccessUser credentials, bool isAdmin, string? id = null) => new()
    {
        Id = id ?? NewToken()[..24], Username = credentials.Username, Salt = credentials.Salt,
        PasswordHash = credentials.PasswordHash, Iterations = credentials.Iterations, IsAdmin = isAdmin
    };
    private static int[] CopyUserIndexes(int[] indexes, IReadOnlySet<int> knownIndexes, int[]? retainedIndexes = null)
    {
        if (indexes is null || knownIndexes is null || indexes.Length > 200)
            throw new ArgumentException("请选择当前存在的模拟器；每位用户最多分配 200 台。");
        var copy = indexes.ToArray();
        if (copy.Any(i => i is < 0 or > 100000 || !knownIndexes.Contains(i) && !(retainedIndexes?.Contains(i) ?? false)))
            throw new ArgumentException("请选择当前存在的模拟器；每位用户最多分配 200 台。");
        return copy.Distinct().Order().ToArray();
    }
    private static void ValidateCredentials(string username, string password)
    {
        if (username is null || !Regex.IsMatch(username, @"\A[A-Za-z0-9][A-Za-z0-9._-]{2,31}\z", RegexOptions.CultureInvariant))
            throw new ArgumentException("账户名应为 3～32 位字母、数字或 . _ -，并以字母或数字开头。");
        ValidatePassword(password);
    }
    private static void ValidatePassword(string password)
    {
        if (password is null || password.Length is < 12 or > 128 || !password.Any(char.IsLetter) || !password.Any(char.IsDigit) || password.Any(char.IsControl))
            throw new ArgumentException("密码应为 12～128 个字符，至少包含字母和数字，不可包含控制字符。");
    }

    public static string NormalizePublicOrigin(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        value = value.Trim();
        if (value.Length > 2048 || value.Any(c => char.IsControl(c) || c > 127) || value.Contains('\\') || !Uri.TryCreate(value, UriKind.Absolute, out var uri)
            || uri.Scheme is not ("http" or "https") || string.IsNullOrEmpty(uri.Host) || uri.UserInfo.Length != 0
            || uri.AbsolutePath != "/" || uri.Query.Length != 0 || uri.Fragment.Length != 0
            || uri.HostNameType is not (UriHostNameType.Dns or UriHostNameType.IPv4 or UriHostNameType.IPv6))
            throw new ArgumentException("公开访问地址应为完整的 HTTP 或 HTTPS origin，例如 https://mumu.example.com，不包含路径、参数或账户信息；国际域名请使用 Punycode。");
        return uri.GetLeftPart(UriPartial.Authority);
    }
    public static IReadOnlyList<IPAddress> LocalAddresses() => NetworkInterface.GetAllNetworkInterfaces()
        .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
        .SelectMany(n => n.GetIPProperties().UnicastAddresses).Select(a => a.Address)
        .Where(a => !IPAddress.IsLoopback(a) && !a.IsIPv6LinkLocal && a.AddressFamily is System.Net.Sockets.AddressFamily.InterNetwork or System.Net.Sockets.AddressFamily.InterNetworkV6)
        .Distinct().Take(32).ToArray();
    private void Save(AccessDocument data)
    {
        ValidateDocument(data);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(data, Core.AppJson.Options);
        if (bytes.Length > MaxDocumentBytes) throw new InvalidDataException("安全配置文件过大，无法保存。");
        AtomicWrite(_path, bytes);
    }
    private static void AtomicWrite(string path, byte[] bytes)
    {
        var temporary = path + ".tmp-" + Guid.NewGuid().ToString("N");
        try
        {
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
            { stream.Write(bytes); stream.Flush(true); }
            File.Move(temporary, path, true);
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }
    public void Audit(string message, string ip)
    {
        lock (_sync)
        {
            try
            {
                var path = Path.Combine(_directory, "security.log");
                if (File.Exists(path) && new FileInfo(path).Length > 256 * 1024) File.Move(path, path + ".1", true);
                File.AppendAllText(path, $"{DateTimeOffset.UtcNow:O} [{ip.Replace('\r', ' ').Replace('\n', ' ')}] {message.Replace('\r', ' ').Replace('\n', ' ')}{Environment.NewLine}");
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
    public static bool TokenMatches(string? actual, string expected) => actual is not null && actual.Length == expected.Length && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(actual), Encoding.UTF8.GetBytes(expected));
    private static string NewToken() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    private static string SessionKey(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    public void Dispose() { lock (_sync) _sessions.Clear(); _credentialGate.Dispose(); _hashGate.Dispose(); }
    private sealed record AccessDocument
    {
        public int Version { get; init; } = 2;
        public List<AccessUser> Users { get; init; } = [];
        public bool RemoteEnabled { get; init; }
        public int RemotePort { get; init; }
        public string PublicOrigin { get; init; } = "";
    }
    private sealed record LegacyAccessDocument
    {
        public int Version { get; init; }
        public string? Username { get; init; }
        public string Salt { get; init; } = "";
        public string PasswordHash { get; init; } = "";
        public int Iterations { get; init; } = HashIterations;
        public bool RemoteEnabled { get; init; }
        public int RemotePort { get; init; }
        public string PublicOrigin { get; init; } = "";
    }
    private sealed record AccessUser
    {
        public string Id { get; init; } = "";
        public string Username { get; init; } = "";
        public string Salt { get; init; } = "";
        public string PasswordHash { get; init; } = "";
        public int Iterations { get; init; } = HashIterations;
        public bool IsAdmin { get; init; }
        public bool Disabled { get; init; }
        public int[] SimulatorIndexes { get; init; } = [];
    }
}

public sealed record UserSummary(string Id, string Username, bool IsAdmin, int[] SimulatorIndexes);

public sealed class AccessSession(string cookie, string token, bool local, string ip, DateTimeOffset createdAt, DateTimeOffset expiresAt, string? userId, string username, bool isAdmin)
{
    public string Cookie { get; } = cookie;
    public string Token { get; } = token;
    public bool Local { get; } = local;
    public string Ip { get; } = ip;
    public string? UserId { get; } = userId;
    public string Username { get; } = username;
    public bool IsAdmin { get; } = isAdmin;
    public DateTimeOffset LastSeenAt { get; set; } = createdAt;
    public DateTimeOffset ExpiresAt { get; } = expiresAt;
}
public sealed class AccessLimitException : Exception { public AccessLimitException() : base("登录尝试过于频繁，请稍后重试。") { } }
