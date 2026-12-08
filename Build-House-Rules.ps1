param([string]$OutputDirectory = (Join-Path $PSScriptRoot 'releases'))

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' }
if (-not (Test-Path -LiteralPath $nodePath)) { throw 'Install Node.js 22.12 or newer before building.' }
if (-not (Test-Path -LiteralPath 'node_modules/typescript/bin/tsc')) {
  $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npm) { throw 'Run npm install from the project folder before building.' }
  & $npm.Source install
  if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
}

$stage = Join-Path ([System.IO.Path]::GetTempPath()) ('house-rules-build-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
  & $nodePath scripts/package-windows.mjs $stage
  if ($LASTEXITCODE -ne 0) { throw 'House Rules build or packaging failed.' }
  $version = (Get-Content -Raw -LiteralPath 'package.json' | ConvertFrom-Json).version
  New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
  $name = 'House-Rules-' + $version + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '.zip'
  $archive = Join-Path $OutputDirectory $name
  Compress-Archive -LiteralPath (Join-Path $stage 'House Rules') -DestinationPath $archive
  Write-Host ('Share this ZIP: ' + (Resolve-Path -LiteralPath $archive).Path) -ForegroundColor Yellow
} finally {
  $resolved = (Resolve-Path -LiteralPath $stage).Path
  $tempRoot = (Resolve-Path -LiteralPath ([System.IO.Path]::GetTempPath())).Path.TrimEnd([char]92,[char]47)
  if ((Split-Path -Parent $resolved) -eq $tempRoot -and (Split-Path -Leaf $resolved) -match '^house-rules-build-[0-9a-f-]{36}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
