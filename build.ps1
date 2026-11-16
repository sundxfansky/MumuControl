[CmdletBinding()]
param(
    [ValidateSet('Debug', 'Release')]
    [string]$Configuration = 'Release',
    [ValidateSet('win-x64', 'win-arm64')]
    [string]$Runtime = 'win-x64',
    [string]$OutputDirectory = 'dist'
)

$ErrorActionPreference = 'Stop'
$projectDirectory = $PSScriptRoot
$projectFile = Join-Path $projectDirectory 'src\MumuControl\MumuControl.csproj'
$bundledDotnet = Join-Path $projectDirectory '.tools\dotnet\dotnet.exe'

if (Test-Path -LiteralPath $bundledDotnet) {
    $dotnetExecutable = $bundledDotnet
    $env:DOTNET_CLI_HOME = Join-Path $projectDirectory '.tools\dotnet-home'
    $env:NUGET_PACKAGES = Join-Path $projectDirectory '.tools\nuget'
}
else {
    $dotnetCommand = Get-Command dotnet -ErrorAction SilentlyContinue
    if (-not $dotnetCommand) {
        throw '需要 .NET 8 SDK。安装 SDK，或将独立 SDK 解压到 .tools\dotnet。'
    }
    $dotnetExecutable = $dotnetCommand.Source
}

$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'

if ([System.IO.Path]::IsPathRooted($OutputDirectory)) {
    $publishDirectory = [System.IO.Path]::GetFullPath($OutputDirectory)
}
else {
    $publishDirectory = [System.IO.Path]::GetFullPath((Join-Path $projectDirectory $OutputDirectory))
}

$stagingDirectory = Join-Path $publishDirectory ('.build-' + [Guid]::NewGuid().ToString('N'))

Write-Host '发布 MuMu Control（内嵌本地服务、Web 界面及 .NET 运行时）…'
& $dotnetExecutable publish $projectFile --configuration $Configuration --runtime $Runtime --self-contained true --output $stagingDirectory -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:DebugType=embedded
if ($LASTEXITCODE -ne 0) {
    throw "发布失败，退出码：$LASTEXITCODE"
}

$stagedExecutable = Join-Path $stagingDirectory 'MuMuControl.exe'
if (-not (Test-Path -LiteralPath $stagedExecutable)) {
    throw "发布命令已结束，但未找到 $stagedExecutable"
}

# Only stop this checkout's application, after a successful build is available.
$projectPrefix = [System.IO.Path]::GetFullPath($projectDirectory).TrimEnd('\') + '\'
$publishPrefix = $publishDirectory.TrimEnd('\') + '\'
foreach ($instance in @(Get-Process -Name MuMuControl -ErrorAction SilentlyContinue)) {
    $instancePath = $instance.Path
    if (-not $instancePath) { continue }
    if ($instancePath.StartsWith($projectPrefix, [StringComparison]::OrdinalIgnoreCase) -or
        $instancePath.StartsWith($publishPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        Write-Host "关闭运行中的应用：$instancePath（PID $($instance.Id)）"
        if ($instance.CloseMainWindow()) { $null = $instance.WaitForExit(3000) }
        if (-not $instance.HasExited) { Stop-Process -InputObject $instance -Force }
        if (-not $instance.WaitForExit(10000)) { throw "等待应用退出超时：$instancePath" }
    }
}

Get-ChildItem -LiteralPath $stagingDirectory | Copy-Item -Destination $publishDirectory -Recurse -Force
$executable = Join-Path $publishDirectory 'MuMuControl.exe'
if ((Get-FileHash -LiteralPath $executable).Hash -ne (Get-FileHash -LiteralPath $stagedExecutable).Hash) {
    throw '替换后的可执行文件与本次构建不一致。'
}
$resolvedStaging = [System.IO.Path]::GetFullPath($stagingDirectory)
if (-not $resolvedStaging.StartsWith($publishPrefix, [StringComparison]::OrdinalIgnoreCase) -or
    -not ([System.IO.Path]::GetFileName($resolvedStaging)).StartsWith('.build-')) {
    throw '构建临时目录不在预期范围内，拒绝清理。'
}
Remove-Item -LiteralPath $resolvedStaging -Recurse -Force

Write-Host "已生成：$executable"
$launchedApp = Start-Process -FilePath $executable -WorkingDirectory $publishDirectory -WindowStyle Normal -PassThru
if ($launchedApp.WaitForExit(3000)) {
    throw "新构建的程序启动后已退出，退出码：$($launchedApp.ExitCode)。请检查应用日志。"
}
Write-Host "已启动新版本：$executable（PID $($launchedApp.Id)）"
Write-Host '桌面界面使用系统 Microsoft Edge WebView2 运行时；无桌面运行可使用 --headless。'
