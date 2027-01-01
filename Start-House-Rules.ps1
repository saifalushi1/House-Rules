param([ValidateSet('Local', 'Tunnel')][string]$Mode = 'Local', [switch]$Music)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' }
if (-not (Test-Path -LiteralPath $nodePath)) { throw 'Install Node.js 22 or newer from https://nodejs.org, then run this launcher again.' }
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
