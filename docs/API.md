# 控制接口

默认本机地址 `http://127.0.0.1:17830`，免登录并具有管理员权限。首个账户为管理员；创建后可以从本机启用独立远程 HTTP，默认端口 `17831`，可由用户反向代理提供 HTTPS。本机或已登录的远程管理员均可管理普通用户。首次初始化、管理员凭据及服务设置仍仅限本机；通过远程端口的回环连接也不享有本机权限。Host、实际连接地址与同源校验不信任 `Forwarded`、`X-Forwarded-*`。

先 `GET /api/bootstrap` 读取认证状态。本机入口始终 `authenticated: true`，返回本次运行有效的 `token`，不使用 Cookie；远程入口通过 `POST /api/auth/login` 登录，服务器写 HttpOnly 会话 Cookie 并返回会话 `token`。写请求（登录除外）都要附带 `X-Mumu-Token` 和 `Content-Type: application/json`；远程读取设备、截图等也必须携带有效 Cookie。错误格式为 `{ "error": "中文说明" }`，远程未登录 401，本机权限或 CSRF 失败 403，登录限速 429（`Retry-After`）。

| 方法 | 路径 | 内容 |
|---|---|---|
| GET | `/api/bootstrap` 或 `/api/auth/status` | initialized、authenticated、local、username、isAdmin、role（admin/user，未登录为 null）、token、远程状态；仅本机返回 publicOrigin、remoteUrls |
| POST | `/api/auth/setup` | 仅本机；创建首个管理员 `{username,password,remoteEnabled:false}`，只允许一次 |
| POST | `/api/auth/login` | 远程入口；`{username,password}`，账户/密码错误统一提示（本机入口直接返回已认证状态） |
| POST | `/api/auth/logout` | 远程入口；`{}`，撤销当前会话 |
| PUT | `/api/auth/credentials` | 仅本机；`{username,password,currentPassword}`，更换凭据使全部远程会话失效 |
| GET/PUT | `/api/access` 或 `/api/auth/settings` | 仅本机；启用前须已创建账户；`{remoteEnabled,remotePort,publicOrigin}`，立即生效；publicOrigin 省略保留，空字符串清除 |
| GET/PUT | `/api/startup` | 仅本机已登录；读取 enabled/supported/reason，保存 `{enabled}` |
| GET | `/api/users` | 仅管理员；返回 `{users:[{id,username,isAdmin,simulatorIndexes}]}`，不返回密码哈希 |
| POST | `/api/users` | 仅管理员；`{username,password,simulatorIndexes:[0,1]}`，创建普通用户；分配缺省为空，账户名不区分大小写且唯一 |
| PUT | `/api/users/{id}` | 仅管理员；`{simulatorIndexes:[0,1],password?}`，调整普通用户权限，可选重置密码；管理员账户使用本机凭据接口 |
| DELETE | `/api/users/{id}` | 仅管理员；删除普通用户并撤销其会话；不能删除管理员 |

| 方法 | 路径 | 内容 |
|---|---|---|
| GET | `/api/state` | 实例、任务、设置、连接状态、进程内存 |
| GET | `/api/health` | 服务健康状态 |
| POST | `/api/refresh` | 立即刷新官方实例状态 |
| PUT | `/api/quick-start/presets` | 创建或更新当前账户预设：`{id?,name,items:[{vmIndex,durationMinutes,hideWindow}]}`；name 为 1～64 字符、每账户最多 20 个预设、每预设 1～200 台。`durationMinutes:null` 表示不自动关闭；`hideWindow:true` 表示启动成功后请求隐藏 MuMu 窗口 |
| PUT | `/api/quick-start` | 旧版客户端兼容接口；保存设备数组并更新“默认配置” |
| PUT | `/api/quick-start/select` | `{id}`；选择当前账户的活动预设，选择会保留到下次启动 |
| DELETE | `/api/quick-start/presets/{id}` | 删除当前账户的预设；删除活动预设时自动选中另一个预设 |
| POST | `/api/quick-start/run` | `{id}`，id 为当前账户预设；返回 `{results:[{vmIndex,status,message}]}`。status 为 started/skipped/failed/warning；启动成功但隐藏窗口失败时返回 warning。已运行实例跳过且保留倒计时，单台启动失败继续其他实例，同账户并发执行被拒绝 |
| POST | `/api/emulators/{index}/start` | `{ "durationMinutes": 30 }`；可省略 durationMinutes |
| POST | `/api/emulators/{index}/stop` | `{}` |
| POST | `/api/emulators/{index}/restart` | `{}`；仅运行中的实例可用，等待关闭完成再启动，清除当前自动停止倒计时。 |
| POST | `/api/emulators/{index}/auto-stop` | `{ "durationMinutes": 60 }`；null 取消倒计时 |
| POST | `/api/emulators/{index}/action` | `{ "action": "show" }`；show/hide/home/back |
| GET | `/api/emulators/{index}/thumbnail?size=320` | 实时画面 JPEG，经 MuMu 渲染器接口读取；size 为长边像素 64–1280，默认 320 |
| GET | `/api/emulators/{index}/capture` | 原始分辨率 PNG，用于保存画面；渲染器接口优先，失败时回退 ADB 截图 |
| GET | `/api/emulators/{index}/screenshot` | 真实 PNG，按需获取；全局最多一个抓取 |
| POST | `/api/emulators/{index}/input` | 预览输入；`{type:"tap",x,y,frameWidth,frameHeight}`、`{type:"swipe",x,y,endX,endY,durationMs,frameWidth,frameHeight}` 或 `{type:"key",key:"back"|"home"|"recent"}`。坐标是去除留白后图像的 0～1 比例；仅当前运行实例有效，校验屏幕方向/比例后通过 ADB `input` 发送。需要有效 CSRF token、会话和模拟器权限。 |
| GET | `/api/emulators/{index}/apps` | 返回 `{apps:[{packageName,label,running}]}`；只列出带桌面启动入口的第三方应用，running 依据 Android 活动进程。需要模拟器权限。 |
| POST | `/api/emulators/{index}/app-action` | `{packageName,action:"start"|"stop"}`；启动桌面入口或对该包执行 `am force-stop`。包名严格校验，需 CSRF token、会话及模拟器权限。 |
| POST | `/api/tasks` | 创建计划 |
| PUT | `/api/tasks/{id}` | 更新计划 |
| DELETE | `/api/tasks/{id}` | 删除计划 |
| GET/PUT | `/api/settings` | 仅本机已登录，端口变更下次启动生效 |
| GET | `/api/logs` | 最多 200 条运行记录 |
| POST | `/api/apk/upload` | 请求体为 APK 原始字节，`Content-Type: application/vnd.android.package-archive` 或 `application/octet-stream`，文件名放在 URL 编码的 `X-Apk-Name`；最大 4 GB，校验 ZIP 头；返回 `{uploadId,fileName,size}`，30 分钟内未使用即失效 |
| POST | `/api/apk/install` | `{indexes:[0,1],source:"upload"|"url"|"path",uploadId?,url?,path?}`；目标须为运行中实例；`path` 仅本机；`url` 由本机下载，拒绝回环、链路本地与本机网卡地址。同一时间只运行一批，返回任务对象 |
| GET | `/api/apk/jobs` | 最近 10 个安装任务：`phase` 为 preparing/installing/done，`items[].status` 为 pending/installing/success/failed，附失败原因 |
| POST | `/api/apk/browse` | 仅本机；在本机弹出文件选择框，返回 `{path}`（取消时为 null） |

计划格式：

```json
{
  "vmIndex": 0,
  "action": "start",
  "trigger": "once",
  "at": "2026-10-21T09:00:00+08:00",
  "durationMinutes": 30,
  "enabled": true
}
```

`trigger: daily` 时 `at: HH:mm`，按运行电脑本地时区执行。单次任务使用带时区的 ISO 时间。运行记录、nextRunAt、autoStopAt 使用 ISO 时间，浏览器按本地时区显示。

设置字段：`managerPath`、`port`、`pollIntervalSeconds`（3–60）、`previewIntervalSeconds`（1–30）、`closeToTray`。

`/api/state` 和 `/api/refresh` 另返回当前账户的 `quickStart` 活动设备列表、`quickStartPresets`、`quickStartPresetId` 和 `quickStartRunning` 执行状态。旧版单一 `quickStarts` 数据在载入时自动迁移成“默认配置”。配置保存在 `state.json`，本机入口与各远程账户分别保存；保存、切换、删除和运行均按当前账户隔离。保存与执行检查设备权限，撤销授权后隐藏相关设备并拒绝执行包含越权目标的预设。启动指令成功后设置自动关闭倒计时，随后执行窗口隐藏指令；启动指令已接受但隐藏失败时保留倒计时并报告 warning。批次按顺序执行，请求断开不取消已接受的操作；权限撤销会中止后续设备操作。

认证文件与普通状态文件分离，不通过设置或状态接口返回。远程状态不返回本机 MuMu 安装路径。会话绑定本机/远程入口和实际 socket 来源 IP；服务重启、退出登录、密码修改都会按范围撤销会话。修改远程设置撤销全部远程会话。

普通用户的 `/api/state`、`/api/refresh` 仅返回分配的模拟器及其任务；`/api/logs` 仅返回有明确设备归属且可见的记录。全部设备控制、画面读取及任务创建/编辑/删除都检查模拟器权限，越权返回 403。编辑任务同时检查原设备与新设备。APK 批量安装必须对全部目标具备权限，上传只能由上传者使用；普通用户只能读取自己发起且仍有可见设备的安装任务。权限修改后后续请求即时采用新分配；密码重置和删除撤销该用户会话，已接受的命令和后台计划继续运行。

`publicOrigin` 接受 HTTP / HTTPS origin，例如 `https://mumu.example.com`，不允许路径、参数、用户信息或片段。非空时只接受该 origin 对应的 Host，存在 Origin 时也必须匹配它；为空时只接受本机 IP/电脑名加远程端口，Origin 必须为 `http://` 加该 Host。不开放 CORS。HTTPS 公开地址的远程会话使用 `__Host-MumuSession` Secure Cookie；HTTP 远程会话使用 `MumuRemoteSession`，本机会话使用 `MumuLocalSession`。代理必须保留外部 Host，连接远程 HTTP 端口。详见 [反向代理说明](REVERSE-PROXY.md)。

官方接口依据：[MuMuManager 文档](https://mumu.163.com/help/20240726/35047_1170006.html)。使用现行 `info -v all`、`control -v N launch/shutdown/show_window/hide_window`、`tool func`。官方 #a14 是可能废弃的旧兼容命令，未作为首选。实时预览使用 MuMu 同目录随附 ADB 对本机端口执行 `exec-out screencap -p`，是定期截图而非视频流。截图连接使用 `127.0.0.1:adb_port` 宿主转发端口；官方 `adb_host_ip` 可能返回 Android 内部地址 `10.0.2.15`，不用于宿主连接。
