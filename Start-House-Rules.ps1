param([ValidateSet('Local', 'Tunnel')][string]$Mode = 'Local', [switch]$Music)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' }
if (-not (Test-Path -LiteralPath $nodePath)) { throw 'Install Node.js 22 or newer from https://nodejs.org, then run this launcher again.' }

function Get-GamePort {
  # Same order as the server: the environment first, then .env, then 3000.
  $value = $env:PORT
  if (-not $value -and (Test-Path -LiteralPath '.env')) {
    $line = Select-String -LiteralPath '.env' -Pattern '^\s*PORT\s*=\s*["'']?(\d+)' | Select-Object -Last 1
    if ($line) { $value = $line.Matches[0].Groups[1].Value }
  }
  if ($value) { return [int]$value }
  return 3000
}
function Get-PortOwner([int]$Port) {
  Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId = $_" -ErrorAction SilentlyContinue }
}
function Clear-GamePort([int]$Port) {
  $owners = @(Get-PortOwner $Port)
  if (-not $owners) { return }
  $isGame = -not ($owners | Where-Object { $_.CommandLine -notmatch 'dist-server[\\/]server[\\/]index\.js' })
  Write-Host ''
  Write-Host "Port $Port is already in use by:" -ForegroundColor Yellow
  foreach ($owner in $owners) { Write-Host "  $($owner.Name) (process $($owner.ProcessId))  $($owner.CommandLine)" }
  if ($isGame) { Write-Host 'That is House Rules itself. Stopping it ends any game being played there.' }
  else { Write-Host 'That is not House Rules. Stop it only if you know what it is: unsaved work in it is lost.' -ForegroundColor Yellow }
  if ((Read-Host 'Stop it and start House Rules here? (y/N)').Trim() -notmatch '^(y|yes)$') {
    if ($isGame) { throw "Nothing was stopped. House Rules is still running at http://localhost:$Port" }
    throw "Nothing was stopped. Free port $Port, or set another PORT in .env, then start again."
  }
  foreach ($owner in $owners) {
    # Windows reuses process numbers, so make sure this is still the program that was shown.
    $now = Get-CimInstance Win32_Process -Filter "ProcessId = $($owner.ProcessId)" -ErrorAction SilentlyContinue
    if (-not $now -or $now.CreationDate -ne $owner.CreationDate) { continue }
    try { Stop-Process -Id $owner.ProcessId -Force -ErrorAction Stop }
    catch { throw "Windows would not stop $($owner.Name) (process $($owner.ProcessId)): $($_.Exception.Message)" }
  }
  for ($attempt = 0; $attempt -lt 20; $attempt++) {
    if (-not (Get-PortOwner $Port)) { Write-Host "Port $Port is free." -ForegroundColor Green; return }
    Start-Sleep -Milliseconds 500
  }
  throw "Port $Port is still in use. Something may be restarting that program."
}

try { Clear-GamePort (Get-GamePort) }
catch { Write-Host ''; Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }

$sourceCheckout = Test-Path -LiteralPath 'scripts\build.mjs'
$missingRuntime = -not (Test-Path -LiteralPath 'node_modules\ws\package.json')
if ($missingRuntime -and -not $sourceCheckout) { throw 'The packaged runtime is missing. Extract the entire House Rules ZIP and try again.' }
if ($missingRuntime -or ($sourceCheckout -and (-not (Test-Path -LiteralPath 'node_modules\typescript\bin\tsc') -or -not (Test-Path -LiteralPath 'node_modules\vite\bin\vite.js')))) {
  $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($npmCommand) { & $npmCommand.Source install }
  else {
    $pnpmPath = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\bin\fallback\pnpm.cmd'
    if (-not (Test-Path -LiteralPath $pnpmPath)) { throw 'Dependencies are missing. Install Node.js, then run npm install in this folder.' }
    $env:PATH = (Split-Path -Parent $nodePath) + ';' + $env:PATH
    & $pnpmPath install --ignore-scripts
  }
  if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed. Check the terminal output above.' }
}
$launchArgs = @('scripts\launch.mjs')
if ($Mode -eq 'Tunnel') {
  $cloudflared = Get-Command cloudflared.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $cloudflared) { throw 'Install cloudflared.exe on PATH before sharing. For local play run Start-House-Rules.ps1 -Mode Local.' }
  $launchArgs += $cloudflared.Source
}
if ($sourceCheckout) {
  Write-Host 'Building House Rules...' -ForegroundColor Yellow
  & $nodePath scripts\build.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Build failed. Check the terminal output above.' }
}
if (!(Test-Path 'dist\index.html') -or !(Test-Path 'dist-server\server\index.js')) { throw 'Game build missing. Extract the entire ZIP or rebuild from source.' }
if ($Music) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'scripts\Start-Music-Service.ps1')
  if ($LASTEXITCODE -ne 0) { throw 'Music setup failed. Check Docker Desktop or use Start House Rules.cmd for game only.' }
}
& $nodePath @launchArgs
exit $LASTEXITCODE
