using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using MumuControl;
using MumuControl.Core;

internal static class MultiUserTests
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        var root = Path.GetFullPath(Path.Combine(Path.GetTempPath(), "MumuControl.MultiUserTests"));
        Directory.CreateDirectory(root);
        var directory = Path.Combine(root, Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        try
        {
            await VerifyHttpAsync(directory, check);
            await VerifyMigrationAsync(Path.Combine(directory, "legacy"), check);
        }
        finally
        {
            var cleanup = Path.GetFullPath(directory);
            if (!cleanup.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Unsafe cleanup path.");
            Directory.Delete(cleanup, recursive: true);
        }
    }

    private static async Task VerifyHttpAsync(string directory, Action<bool, string> check)
    {
        int port = FreePort(), remotePort = FreePort();
        while (remotePort == port) remotePort = FreePort();
        const string adminName = "first_admin", adminPassword = "Admin-Test-123456", alicePassword = "Alice-Test-123456", bobPassword = "Bob-Test-123456", resetPassword = "Alice-Reset-123456";
        var store = new StateStore(directory);
        await store.SaveAsync(new StateDocument { Settings = new AppSettings { Port = port, ManagerPath = Path.Combine(directory, "Fake-MuMuManager.exe") } });
        var fake = new FakeMultiUserEmulators();
        await using var engine = new AppEngine(fake, store);
        await engine.RefreshAsync();
        engine.LogWarning("#0 Visible-device-only");
        engine.LogWarning("#1 Hidden-device-only");
        engine.LogWarning("System-only-hidden-log");
        string bobId;
        await using (var server = new LocalServer(engine, port, directory))
        {
            await server.StartAsync();
            using var local = Client(port);
            var localStatus = await Json(await local.GetAsync("/api/bootstrap"));
            string localToken = Text(localStatus, "token");
            check(localStatus["isAdmin"]!.GetValue<bool>(), "multiuser: local management is administrator before setup");
            check(!(await Write(local, "POST", "/api/users", new { username = "premature", password = alicePassword, simulatorIndexes = Array.Empty<int>() }, localToken)).IsSuccessStatusCode, "multiuser: ordinary users cannot be created before first administrator");
            var setup = await Json(await Write(local, "POST", "/api/auth/setup", new { username = adminName, password = adminPassword }, localToken));
            check(setup["isAdmin"]!.GetValue<bool>(), "multiuser: first account is administrator");
            var initialUsers = (await Json(await local.GetAsync("/api/users")))["users"]!.AsArray();
            string adminId = Text(initialUsers.Single()!, "id");
            check(initialUsers.Single()!["isAdmin"]!.GetValue<bool>(), "multiuser: persisted first user has administrator role");
            await Json(await Write(local, "PUT", "/api/access", new { remoteEnabled = true, remotePort }, localToken));

            using var admin = Client(remotePort);
            var adminStatus = await Login(admin, adminName, adminPassword);
            string adminToken = Text(adminStatus, "token");
            check(adminStatus["isAdmin"]!.GetValue<bool>() && Text(adminStatus, "role") == "admin" && Text(adminStatus, "username") == adminName, "multiuser: remote administrator identity returned");
            check((await admin.GetAsync("/api/users")).IsSuccessStatusCode, "multiuser: remote administrator can list users");
            var alice = await Json(await Write(admin, "POST", "/api/users", new { username = "alice", password = alicePassword, simulatorIndexes = new[] { 0 }, isAdmin = true, role = "admin" }, adminToken));
            string aliceId = Text(alice, "id");
            var bob = await Json(await Write(admin, "POST", "/api/users", new { username = "bob", password = bobPassword, simulatorIndexes = new[] { 1 } }, adminToken));
            bobId = Text(bob, "id");
            check(!alice["isAdmin"]!.GetValue<bool>() && alice["simulatorIndexes"]!.AsArray().Single()!.GetValue<int>() == 0, "multiuser: administrator creates user with explicit simulator grant");
            check((await Write(admin, "POST", "/api/users", new { username = "ALICE", password = bobPassword, simulatorIndexes = new[] { 1 } }, adminToken)).StatusCode == HttpStatusCode.BadRequest, "multiuser: duplicate usernames rejected case-insensitively");
            check((await Write(admin, "POST", "/api/users", new { username = "invalid", password = bobPassword, simulatorIndexes = new[] { 999 } }, adminToken)).StatusCode == HttpStatusCode.BadRequest, "multiuser: nonexistent simulator grant rejected");
            check(!(await Write(admin, "DELETE", "/api/users/" + adminId, new { }, adminToken)).IsSuccessStatusCode, "multiuser: administrator cannot be deleted");
            check(!(await Write(admin, "PUT", "/api/users/" + adminId, new { simulatorIndexes = Array.Empty<int>(), password = resetPassword }, adminToken)).IsSuccessStatusCode, "multiuser: user editor cannot demote or reset administrator");
            var userJson = await (await admin.GetAsync("/api/users")).Content.ReadAsStringAsync();
            check(!userJson.Contains("password", StringComparison.OrdinalIgnoreCase) && !userJson.Contains("salt", StringComparison.OrdinalIgnoreCase) && !userJson.Contains("hash", StringComparison.OrdinalIgnoreCase), "multiuser: user listing contains no credential material");
            var savedJson = File.ReadAllText(Path.Combine(directory, "security", "access.json"));
            check(!savedJson.Contains(adminPassword) && !savedJson.Contains(alicePassword) && !savedJson.Contains(bobPassword), "multiuser: every user's password is hashed on disk");

            using var aliceClient = Client(remotePort);
            using var bobClient = Client(remotePort);
            var aliceStatus = await Login(aliceClient, "alice", alicePassword);
            string aliceToken = Text(aliceStatus, "token");
            string bobToken = Text(await Login(bobClient, "bob", bobPassword), "token");
            check(!aliceStatus["isAdmin"]!.GetValue<bool>() && Text(aliceStatus, "role") == "user" && Text(aliceStatus, "username") == "alice", "multiuser: restricted session retains own identity");
            check(Indexes(await Json(await aliceClient.GetAsync("/api/state"))).SequenceEqual([0]), "multiuser: state returns only assigned simulator");
            check(Indexes(await Json(await Write(aliceClient, "POST", "/api/refresh", new { }, aliceToken))).SequenceEqual([0]), "multiuser: refresh cannot reveal hidden simulator");
            check(Indexes(await Json(await bobClient.GetAsync("/api/state"))).SequenceEqual([1]), "multiuser: second user has independent simulator scope");
            check(Indexes(await Json(await admin.GetAsync("/api/state"))).SequenceEqual([0, 1]), "multiuser: administrator sees all simulators");
            foreach (var path in new[] { "/api/users", "/api/settings", "/api/access", "/api/startup" })
                check((await aliceClient.GetAsync(path)).StatusCode == HttpStatusCode.Forbidden, "multiuser: restricted user denied management " + path);
            foreach (var method in new[] { "PUT", "DELETE" })
                check((await Write(aliceClient, method, "/api/users/" + bobId, new { simulatorIndexes = new[] { 0 } }, aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: restricted user cannot " + method + " another user");
            check((await Write(aliceClient, "POST", "/api/users", new { username = "escape", password = bobPassword, simulatorIndexes = new[] { 1 } }, aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: restricted user cannot create privileged account");

            int controlCount = fake.ControlCalls, captureCount = fake.CaptureCalls;
            check((await Write(aliceClient, "PUT", "/api/quick-start", new[] { new { vmIndex = 0, durationMinutes = 30 } }, aliceToken)).IsSuccessStatusCode, "quick start: ordinary user can save own configuration");
            check((await Write(aliceClient, "PUT", "/api/quick-start", new[] { new { vmIndex = 1, durationMinutes = 60 } }, aliceToken)).StatusCode == HttpStatusCode.Forbidden, "quick start: hidden simulator cannot be saved");
            check((await Write(aliceClient, "PUT", "/api/quick-start", new[] { new { vmIndex = 0, durationMinutes = 0 } }, aliceToken)).StatusCode == HttpStatusCode.BadRequest, "quick start: invalid duration rejected over HTTP");
            check((await Write(aliceClient, "POST", "/api/quick-start/run", new { })).StatusCode == HttpStatusCode.Forbidden, "quick start: execution requires CSRF token");
            check((await Json(await aliceClient.GetAsync("/api/state")))["quickStart"]!.AsArray().Single()!["durationMinutes"]!.GetValue<int>() == 30, "quick start: rejected save preserves valid settings");
            check((await Write(aliceClient, "PUT", "/api/quick-start/presets", new { name = "工作日", items = new[] { new { vmIndex = 0, durationMinutes = 30, hideWindow = true } } }, aliceToken)).IsSuccessStatusCode, "quick start: scoped user can create a named profile with hide-window action");
            var aliceProfiles = (await Json(await aliceClient.GetAsync("/api/state")))["quickStartPresets"]!.AsArray();
            string workPresetId = Text(aliceProfiles.Single(profile => Text(profile!, "name") == "工作日")!, "id");
            var workProfile = aliceProfiles.Single(profile => Text(profile!, "name") == "工作日");
            check(workProfile!["items"]!.AsArray().Single()!["hideWindow"]!.GetValue<bool>(), "quick start: name and hide-window preference persist");
            check((await Json(await bobClient.GetAsync("/api/state")))["quickStartPresets"]!.AsArray().Count == 0, "quick start: named profiles remain private to their owner");
            check((await Write(aliceClient, "PUT", "/api/quick-start/select", new { id = workPresetId }, aliceToken)).IsSuccessStatusCode, "quick start: owner can select active profile");
            check((await Write(aliceClient, "PUT", "/api/quick-start/presets", new { id = workPresetId, name = " ", items = new[] { new { vmIndex = 0 } } }, aliceToken)).StatusCode == HttpStatusCode.BadRequest, "quick start: blank preset name rejected");
            check((await Write(aliceClient, "POST", "/api/quick-start/run", new { id = "another-users-preset" }, aliceToken)).StatusCode == HttpStatusCode.BadRequest, "quick start: unknown preset cannot be executed");
            check((await Json(await bobClient.GetAsync("/api/state")))["quickStart"]!.AsArray().Count == 0, "quick start: configurations are private to each account");
            check((await Json(await Write(aliceClient, "POST", "/api/quick-start/run", new { }, aliceToken)))["results"]!.AsArray().Single()!["status"]!.GetValue<string>() == "skipped", "quick start: active instance is skipped");
            foreach (var operation in new[] { "start", "stop", "auto-stop", "action" })
                check((await Write(aliceClient, "POST", "/api/emulators/1/" + operation, new { action = "home", durationMinutes = 30 }, aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: hidden simulator operation denied " + operation);
            foreach (var operation in new[] { "thumbnail", "screenshot", "capture" })
                check((await aliceClient.GetAsync("/api/emulators/1/" + operation)).StatusCode == HttpStatusCode.Forbidden, "multiuser: hidden simulator image denied " + operation);
            check(fake.ControlCalls == controlCount && fake.CaptureCalls == captureCount, "multiuser: forbidden requests never reach emulator adapter");
            check((await Write(aliceClient, "POST", "/api/emulators/0/action", new { action = "home" }, aliceToken)).IsSuccessStatusCode && fake.ControlCalls == controlCount + 1, "multiuser: assigned simulator control permitted");
            check((await aliceClient.GetAsync("/api/emulators/0/screenshot")).IsSuccessStatusCode && fake.CaptureCalls == captureCount + 1, "multiuser: assigned simulator capture permitted");
            check((await aliceClient.GetAsync("/api/emulators/1/apps")).StatusCode == HttpStatusCode.Forbidden, "apps: hidden simulator application list denied");
            check((await Write(aliceClient, "POST", "/api/emulators/1/app-action", new { packageName = "com.example.app", action = "stop" }, aliceToken)).StatusCode == HttpStatusCode.Forbidden && fake.AppActions.Count == 0, "apps: hidden simulator application control denied before dispatch");
            var appList = await Json(await aliceClient.GetAsync("/api/emulators/0/apps"));
            check(appList["apps"]!.AsArray().Count == 2 && fake.AppListCalls == 1, "apps: assigned user can list running and stopped apps");
            check((await Write(aliceClient, "POST", "/api/emulators/0/app-action", new { packageName = "com.example.app", action = "stop" }, aliceToken)).IsSuccessStatusCode && fake.AppActions.Single() == (0, "com.example.app", "stop"), "apps: assigned user can stop a named app");
            int actionCount = fake.AppActions.Count;
            check((await Write(aliceClient, "POST", "/api/emulators/0/app-action", new { packageName = "com.example.app; reboot", action = "stop" }, aliceToken)).StatusCode == HttpStatusCode.BadRequest && fake.AppActions.Count == actionCount, "apps: shell-like package names rejected before dispatch");
            check((await Write(aliceClient, "POST", "/api/emulators/0/app-action", new { packageName = "com.android.settings", action = "stop" }, aliceToken)).StatusCode == HttpStatusCode.BadRequest && fake.AppActions.Count == actionCount, "apps: app control is restricted to listed user apps");
            await Json(await Write(admin, "POST", "/api/emulators/1/action", new { action = "home" }, adminToken));
            await VerifyRemoteInputAsync(aliceClient, aliceToken, local, localToken, remotePort, fake, engine, check);

            var visibleTask = await Json(await Write(aliceClient, "POST", "/api/tasks", TaskFor(0), aliceToken));
            var hiddenTask = await Json(await Write(admin, "POST", "/api/tasks", TaskFor(1), adminToken));
            string visibleTaskId = Text(visibleTask, "id"), hiddenTaskId = Text(hiddenTask, "id");
            var tasks = (await Json(await aliceClient.GetAsync("/api/state")))["tasks"]!.AsArray();
            check(tasks.Count == 1 && Text(tasks[0]!, "id") == visibleTaskId, "multiuser: hidden-device tasks omitted from state");
            check((await Write(aliceClient, "POST", "/api/tasks", TaskFor(1), aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: cannot create task for hidden device");
            check((await Write(aliceClient, "DELETE", "/api/tasks/" + hiddenTaskId, new { }, aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: cannot delete hidden-device task by ID");
            check((await Write(aliceClient, "PUT", "/api/tasks/" + hiddenTaskId, TaskFor(0), aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: cannot steal hidden-device task by changing its target");
            check((await Write(aliceClient, "PUT", "/api/tasks/" + visibleTaskId, TaskFor(1), aliceToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: cannot retarget visible task to hidden device");
            check((await Write(aliceClient, "PUT", "/api/tasks/" + visibleTaskId, TaskFor(0), aliceToken)).IsSuccessStatusCode, "multiuser: allowed task can be edited");
            var logJson = await (await aliceClient.GetAsync("/api/logs")).Content.ReadAsStringAsync();
            check(logJson.Contains("Visible Device") && !logJson.Contains("Hidden Device") && !logJson.Contains("Hidden-device-only") && !logJson.Contains("Visible-device-only") && !logJson.Contains("System-only-hidden-log"), "multiuser: activity logs use simulator metadata, excluding hidden devices and global records even with index-like text");

            string uploadId = await Upload(aliceClient, aliceToken);
            check((await Write(aliceClient, "POST", "/api/apk/install", new { source = "upload", uploadId, indexes = new[] { 0, 1 } }, aliceToken)).StatusCode == HttpStatusCode.Forbidden && fake.InstallCalls == 0, "multiuser: entire mixed-permission APK batch rejected before work");
            check((await Write(bobClient, "POST", "/api/apk/install", new { source = "upload", uploadId, indexes = new[] { 1 } }, bobToken)).StatusCode == HttpStatusCode.Forbidden, "multiuser: upload cannot be claimed by another user");
            var job = await Json(await Write(aliceClient, "POST", "/api/apk/install", new { source = "upload", uploadId, indexes = new[] { 0 } }, aliceToken));
            await WaitForJob(engine, Text(job, "id"));
            check(fake.InstallCalls == 1 && fake.InstalledIndexes.SequenceEqual([0]), "multiuser: denied batch leaves upload usable for authorized install");
            var aliceJobs = (await Json(await aliceClient.GetAsync("/api/apk/jobs")))["jobs"]!.AsArray();
            check(aliceJobs.Count == 1 && aliceJobs[0]!["items"]!.AsArray().Single()!["index"]!.GetValue<int>() == 0, "multiuser: user can follow their authorized APK installation");
            check((await Json(await bobClient.GetAsync("/api/apk/jobs")))["jobs"]!.AsArray().Count == 0, "multiuser: other user's APK jobs hidden");

            await Json(await Write(admin, "PUT", "/api/users/" + aliceId, new { simulatorIndexes = new[] { 1 } }, adminToken));
            check((await Json(await aliceClient.GetAsync("/api/state")))["quickStart"]!.AsArray().Count == 0, "quick start: revoked targets disappear from state");
            check((await Json(await aliceClient.GetAsync("/api/state")))["quickStartPresets"]!.AsArray().Single(profile => Text(profile!, "name") == "工作日")!["items"]!.AsArray().Count == 0, "quick start: revoked profile targets are hidden");
            var beforeQuickStart = fake.ControlCalls;
            check((await Write(aliceClient, "POST", "/api/quick-start/run", new { }, aliceToken)).StatusCode == HttpStatusCode.Forbidden && fake.ControlCalls == beforeQuickStart, "quick start: saved configuration cannot bypass revoked access");
            check(Indexes(await Json(await aliceClient.GetAsync("/api/state"))).SequenceEqual([1]), "multiuser: permission edits apply to existing session immediately");
            check((await aliceClient.GetAsync("/api/emulators/0/screenshot")).StatusCode == HttpStatusCode.Forbidden, "multiuser: removed grant blocks next capture without logout");
            int inputsBeforeRevocation = fake.Inputs.Count;
            check((await Write(aliceClient, "POST", "/api/emulators/0/input", new { type = "key", key = "home" }, aliceToken)).StatusCode == HttpStatusCode.Forbidden && fake.Inputs.Count == inputsBeforeRevocation, "remote input: removed grant blocks next input without logout or adapter dispatch");
            check((await Write(aliceClient, "POST", "/api/emulators/1/input", new { type = "key", key = "back" }, aliceToken)).IsSuccessStatusCode && fake.Inputs.Last().Index == 1, "remote input: newly assigned simulator is immediately controllable");
            check((await Json(await aliceClient.GetAsync("/api/apk/jobs")))["jobs"]!.AsArray().Count == 0, "multiuser: removed grant also hides previous installation target");
            check((await Json(await aliceClient.GetAsync("/api/state")))["tasks"]!.AsArray().All(t => t!["vmIndex"]!.GetValue<int>() == 1), "multiuser: permission edits change visible tasks");
            await Json(await Write(admin, "PUT", "/api/users/" + aliceId, new { simulatorIndexes = Array.Empty<int>() }, adminToken));
            check(!Indexes(await Json(await aliceClient.GetAsync("/api/state"))).Any(), "multiuser: empty assignment reveals no devices");
            await Json(await Write(admin, "PUT", "/api/users/" + aliceId, new { simulatorIndexes = new[] { 0 }, password = resetPassword }, adminToken));
            check((await aliceClient.GetAsync("/api/state")).StatusCode == HttpStatusCode.Unauthorized, "multiuser: password reset revokes affected sessions");
            int inputsBeforeReset = fake.Inputs.Count;
            check((await Write(aliceClient, "POST", "/api/emulators/0/input", new { type = "key", key = "home" }, aliceToken)).StatusCode == HttpStatusCode.Unauthorized && fake.Inputs.Count == inputsBeforeReset, "remote input: revoked session cannot send input with its former token");
            check((await bobClient.GetAsync("/api/state")).IsSuccessStatusCode && (await admin.GetAsync("/api/state")).IsSuccessStatusCode, "multiuser: other sessions survive a user's password reset");
            using var stalePassword = Client(remotePort);
            check((await Write(stalePassword, "POST", "/api/auth/login", new { username = "alice", password = alicePassword })).StatusCode == HttpStatusCode.Unauthorized, "multiuser: reset invalidates old password");
            await Login(aliceClient, "alice", resetPassword);
            check((await Write(admin, "DELETE", "/api/users/" + aliceId, new { }, adminToken)).IsSuccessStatusCode && (await aliceClient.GetAsync("/api/state")).StatusCode == HttpStatusCode.Unauthorized, "multiuser: deletion revokes existing user sessions");
            check((await Write(aliceClient, "POST", "/api/auth/login", new { username = "alice", password = resetPassword })).StatusCode == HttpStatusCode.Unauthorized, "multiuser: deleted user cannot log in again");
            check((await Write(local, "PUT", "/api/auth/credentials", new { username = "BOB", password = resetPassword, currentPassword = adminPassword }, localToken)).StatusCode == HttpStatusCode.BadRequest, "multiuser: administrator rename cannot collide with existing user");
        }

        await using (var restarted = new LocalServer(engine, port, directory))
        {
            await restarted.StartAsync();
            using var local = Client(port);
            var users = (await Json(await local.GetAsync("/api/users")))["users"]!.AsArray();
            check(users.Count == 2 && users.Single(u => Text(u!, "id") == bobId)!["simulatorIndexes"]!.AsArray().Single()!.GetValue<int>() == 1, "multiuser: restart preserves users and grants while retaining deletions");
            using var bob = Client(remotePort);
            await Login(bob, "bob", bobPassword);
            check(Indexes(await Json(await bob.GetAsync("/api/state"))).SequenceEqual([1]), "multiuser: persisted user can log in with original scoped permissions");
            using var admin = Client(remotePort);
            check((await Login(admin, adminName, adminPassword))["isAdmin"]!.GetValue<bool>(), "multiuser: administrator role and password survive restart");
        }
    }

    private static async Task VerifyRemoteInputAsync(HttpClient user, string token, HttpClient local, string localToken,
        int remotePort, FakeMultiUserEmulators fake, AppEngine engine, Action<bool, string> check)
    {
        const string endpoint = "/api/emulators/0/input";
        var key = new { type = "key", key = "home" };
        int initial = fake.Inputs.Count;
        using (var anonymous = Client(remotePort))
            check((await Write(anonymous, "POST", endpoint, key, token)).StatusCode == HttpStatusCode.Unauthorized, "remote input: CSRF token alone cannot authenticate an anonymous caller");
        check((await Write(user, "POST", endpoint, key)).StatusCode == HttpStatusCode.Forbidden, "remote input: authenticated caller must include CSRF token");
        check((await Write(user, "POST", endpoint, key, localToken)).StatusCode == HttpStatusCode.Forbidden, "remote input: local token cannot authorize a remote session");
        check((await Write(user, "POST", endpoint, key, token, "https://evil.example")).StatusCode == HttpStatusCode.Forbidden, "remote input: cross-origin input rejected");
        check((await Write(local, "POST", endpoint, key)).StatusCode == HttpStatusCode.Forbidden, "remote input: local input also requires CSRF token");
        check((await Write(user, "POST", "/api/emulators/1/input", key, token)).StatusCode == HttpStatusCode.Forbidden, "remote input: hidden simulator cannot receive input");
        check(fake.Inputs.Count == initial, "remote input: authentication and permission failures never dispatch to adapter");

        foreach (string name in new[] { "back", "home", "recent" })
        {
            var response = await Write(user, "POST", endpoint, new { type = "key", key = name }, token);
            check(response.IsSuccessStatusCode && fake.Inputs.Count == ++initial && fake.Inputs.Last().Index == 0 && fake.Inputs.Last().Input.Key == name,
                "remote input: authorized navigation reaches only assigned simulator: " + name);
        }
        var tap = new { type = "tap", x = 0.25, y = 0.75, frameWidth = 720, frameHeight = 1280 };
        check((await Write(user, "POST", endpoint, tap, token)).IsSuccessStatusCode && fake.Inputs.Count == ++initial &&
            fake.Inputs.Last().Input.Type == "tap" && fake.Inputs.Last().Input.X == 0.25 && fake.Inputs.Last().Input.Y == 0.75 &&
            fake.Inputs.Last().Input.FrameWidth == 720 && fake.Inputs.Last().Input.FrameHeight == 1280, "remote input: normalized tap and displayed-frame dimensions reach adapter intact");
        var swipe = new { type = "swipe", x = 0.1, y = 0.9, endX = 0.8, endY = 0.2, durationMs = 450, frameWidth = 1280, frameHeight = 720 };
        check((await Write(user, "POST", endpoint, swipe, token)).IsSuccessStatusCode && fake.Inputs.Count == ++initial &&
            fake.Inputs.Last().Input.EndX == 0.8 && fake.Inputs.Last().Input.EndY == 0.2 && fake.Inputs.Last().Input.DurationMs == 450,
            "remote input: swipe endpoints and duration reach adapter intact");
        check((await Write(user, "POST", endpoint, new { type = "swipe", x = 0.5, y = 0.5, endX = 0.5, endY = 0.5, durationMs = 650, frameWidth = 720, frameHeight = 1280 }, token)).IsSuccessStatusCode && fake.Inputs.Count == ++initial,
            "remote input: stationary swipe supports long press");
        check((await Write(user, "POST", endpoint, new { type = "tap", x = 0, y = 1, frameWidth = 720, frameHeight = 1280 }, token)).IsSuccessStatusCode && fake.Inputs.Count == ++initial,
            "remote input: normalized display edges remain valid coordinates");
        check((await Write(local, "POST", endpoint, key, localToken)).IsSuccessStatusCode && fake.Inputs.Count == ++initial,
            "remote input: local manager can navigate with its own CSRF token");

        var malformed = new (string Name, object Body)[]
        {
            ("missing type", new { key = "home" }),
            ("unknown operation", new { type = "shell", command = "id" }),
            ("arbitrary key code", new { type = "key", key = "26" }),
            ("shell-like key", new { type = "key", key = "home;id" }),
            ("missing key", new { type = "key" }),
            ("missing coordinates", new { type = "tap", frameWidth = 720, frameHeight = 1280 }),
            ("missing second coordinate", new { type = "tap", x = 0.5, frameWidth = 720, frameHeight = 1280 }),
            ("null coordinate", new { type = "tap", x = (double?)null, y = 0.5, frameWidth = 720, frameHeight = 1280 }),
            ("negative coordinate", new { type = "tap", x = -0.01, y = 0.5, frameWidth = 720, frameHeight = 1280 }),
            ("coordinate above one", new { type = "tap", x = 0.5, y = 1.01, frameWidth = 720, frameHeight = 1280 }),
            ("non-finite coordinate", new { type = "tap", x = "NaN", y = 0.5, frameWidth = 720, frameHeight = 1280 }),
            ("missing dimensions", new { type = "tap", x = 0.5, y = 0.5 }),
            ("zero frame width", new { type = "tap", x = 0.5, y = 0.5, frameWidth = 0, frameHeight = 1280 }),
            ("negative frame height", new { type = "tap", x = 0.5, y = 0.5, frameWidth = 720, frameHeight = -1 }),
            ("oversized frame", new { type = "tap", x = 0.5, y = 0.5, frameWidth = 720, frameHeight = 8193 }),
            ("missing swipe endpoint", new { type = "swipe", x = 0.5, y = 0.5, durationMs = 450, frameWidth = 720, frameHeight = 1280 }),
            ("invalid swipe endpoint", new { type = "swipe", x = 0.5, y = 0.5, endX = 2, endY = 0.2, durationMs = 450, frameWidth = 720, frameHeight = 1280 }),
            ("missing swipe duration", new { type = "swipe", x = 0.5, y = 0.5, endX = 0.8, endY = 0.2, frameWidth = 720, frameHeight = 1280 }),
            ("too-short swipe", new { type = "swipe", x = 0.5, y = 0.5, endX = 0.8, endY = 0.2, durationMs = 99, frameWidth = 720, frameHeight = 1280 }),
            ("too-long swipe", new { type = "swipe", x = 0.5, y = 0.5, endX = 0.8, endY = 0.2, durationMs = 2001, frameWidth = 720, frameHeight = 1280 })
        };
        foreach (var item in malformed)
            check((await Write(user, "POST", endpoint, item.Body, token)).StatusCode == HttpStatusCode.BadRequest,
                "remote input: rejects " + item.Name);
        using (var nonFinite = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = new StringContent("{\"type\":\"tap\",\"x\":1e309,\"y\":0.5,\"frameWidth\":720,\"frameHeight\":1280}", System.Text.Encoding.UTF8, "application/json")
        })
        {
            nonFinite.Headers.Add("X-Mumu-Token", token);
            check((await user.SendAsync(nonFinite)).StatusCode == HttpStatusCode.BadRequest, "remote input: overflowing JSON number cannot bypass finite coordinate validation");
        }
        check(fake.Inputs.Count == initial, "remote input: malformed commands never reach adapter");

        fake.DeviceZeroStatus = "stopped";
        await engine.RefreshAsync();
        try
        {
            check((await Write(user, "POST", endpoint, key, token)).StatusCode == HttpStatusCode.Conflict && fake.Inputs.Count == initial,
                "remote input: stopped simulator rejects input without adapter dispatch");
        }
        finally { fake.DeviceZeroStatus = "running"; await engine.RefreshAsync(); }
    }

    private static async Task VerifyMigrationAsync(string directory, Action<bool, string> check)
    {
        Directory.CreateDirectory(Path.Combine(directory, "security"));
        const string password = "Legacy-Admin-123456";
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 600_000, HashAlgorithmName.SHA256, 32);
        string path = Path.Combine(directory, "security", "access.json");
        File.WriteAllText(path, JsonSerializer.Serialize(new { version = 1, username = "legacy", salt = Convert.ToBase64String(salt), passwordHash = Convert.ToBase64String(hash), iterations = 600_000, remoteEnabled = true, remotePort = 17841, publicOrigin = "" }));
        using (var security = new AccessSecurity(directory, 17840))
        {
            var users = security.Users();
            check(users.Count == 1 && users[0].IsAdmin && users[0].Username == "legacy", "multiuser: v1 account migrates to administrator");
            var session = await security.LoginAsync("legacy", password, false, "127.0.0.1");
            check(session is not null && security.IsAdmin(session), "multiuser: migrated administrator retains existing password");
        }
        using (var reopened = new AccessSecurity(directory, 17840))
            check(reopened.Users().Single().IsAdmin && reopened.RemoteEnabled, "multiuser: migrated account can be loaded again with remote configuration intact");
        check(JsonNode.Parse(File.ReadAllText(path))!["version"]!.GetValue<int>() == 2, "multiuser: migration persists v2 format");
    }

    private static object TaskFor(int index) => new { vmIndex = index, action = "start", trigger = "daily", at = "23:59", enabled = true };
    private static IEnumerable<int> Indexes(JsonNode data) => data["emulators"]!.AsArray().Select(e => e!["index"]!.GetValue<int>()).Order();
    private static string Text(JsonNode data, string name) => data[name]!.GetValue<string>();
    private static int FreePort() { using var listener = new TcpListener(IPAddress.Loopback, 0); listener.Start(); return ((IPEndPoint)listener.LocalEndpoint).Port; }
    private static HttpClient Client(int port) => new(new HttpClientHandler { CookieContainer = new CookieContainer(), UseProxy = false }) { BaseAddress = new Uri($"http://127.0.0.1:{port}"), Timeout = TimeSpan.FromSeconds(15) };
    private static async Task<JsonObject> Json(HttpResponseMessage response)
    {
        string body = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode) throw new InvalidOperationException($"Unexpected HTTP {(int)response.StatusCode}: {body}");
        return JsonNode.Parse(body) as JsonObject ?? throw new InvalidDataException("Expected JSON object");
    }
    private static Task<HttpResponseMessage> Write(HttpClient client, string method, string path, object body, string? token = null, string? origin = null)
    {
        var request = new HttpRequestMessage(new HttpMethod(method), path) { Content = JsonContent.Create(body) };
        if (token is not null) request.Headers.Add("X-Mumu-Token", token);
        if (origin is not null) request.Headers.Add("Origin", origin);
        return client.SendAsync(request);
    }
    private static async Task<JsonObject> Login(HttpClient client, string username, string password) => await Json(await Write(client, "POST", "/api/auth/login", new { username, password }));
    private static async Task<string> Upload(HttpClient client, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/apk/upload") { Content = new ByteArrayContent([0x50, 0x4B, 0x03, 0x04]) };
        request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/vnd.android.package-archive");
        request.Headers.Add("X-Mumu-Token", token);
        request.Headers.Add("X-Apk-Name", "fake-test.apk");
        return Text(await Json(await client.SendAsync(request)), "uploadId");
    }
    private static async Task WaitForJob(AppEngine engine, string id)
    {
        for (int attempt = 0; attempt < 100; attempt++)
        {
            if (engine.GetApkJob(id).Phase == "done") return;
            await Task.Delay(20);
        }
        throw new TimeoutException("Fake APK installation did not complete.");
    }

    private sealed class FakeMultiUserEmulators : IMuMuClient
    {
        public int ControlCalls { get; private set; }
        public int CaptureCalls { get; private set; }
        public int InstallCalls { get; private set; }
        public int AppListCalls { get; private set; }
        public List<(int Index, string PackageName, string Action)> AppActions { get; } = [];
        public string DeviceZeroStatus { get; set; } = "running";
        public List<(int Index, RemoteInput Input)> Inputs { get; } = [];
        public List<int> InstalledIndexes { get; } = [];
        public Task<IReadOnlyList<VmInfo>> ListAsync(string managerPath, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<VmInfo>>([
            new(0, "Visible Device", DeviceZeroStatus, 1, 0, "127.0.0.1", DateTimeOffset.UtcNow.AddMinutes(-2)),
            new(1, "Hidden Device", "running", 2, 0, "127.0.0.1", DateTimeOffset.UtcNow.AddMinutes(-1))]);
        public Task ControlAsync(string managerPath, int index, string action, CancellationToken ct = default) { ControlCalls++; return Task.CompletedTask; }
        public Task InputAsync(string managerPath, VmInfo vm, RemoteInput input, CancellationToken ct = default) { Inputs.Add((vm.Index, input)); return Task.CompletedTask; }
        public Task<IReadOnlyList<EmulatorApp>> ListAppsAsync(string managerPath, VmInfo vm, CancellationToken ct = default) { AppListCalls++; return Task.FromResult<IReadOnlyList<EmulatorApp>>([new("com.example.app", "Example", true), new("org.example.other", "Other", false)]); }
        public Task AppActionAsync(string managerPath, VmInfo vm, EmulatorAppAction action, CancellationToken ct = default) { AppActions.Add((vm.Index, action.PackageName, action.Action)); return Task.CompletedTask; }
        public Task<byte[]> ScreenshotAsync(string managerPath, VmInfo vm, CancellationToken ct = default) { CaptureCalls++; return Task.FromResult<byte[]>([0x89, 0x50, 0x4e, 0x47]); }
        public Task InstallApkAsync(string managerPath, VmInfo vm, string apkPath, CancellationToken ct = default) { InstallCalls++; InstalledIndexes.Add(vm.Index); return Task.CompletedTask; }
        public void Dispose() { }
    }
}
