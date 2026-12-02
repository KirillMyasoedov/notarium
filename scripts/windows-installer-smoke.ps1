$ErrorActionPreference = 'Stop'
$installer = Get-ChildItem 'src-tauri/target/release/bundle/nsis/*-setup.exe' | Select-Object -First 1
if (!$installer) { throw 'Windows installer missing' }
$installDir = Join-Path $env:LOCALAPPDATA 'Notarium-CI'
# /D must be the final NSIS argument. This path contains no spaces on CI.
$p = Start-Process $installer.FullName -ArgumentList @('/S', "/D=$installDir") -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Installer exit code: $($p.ExitCode)" }
$binary = Join-Path $installDir 'notarium.exe'
$menuShortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Notarium.lnk'
$desktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Notarium.lnk'
foreach ($path in @($binary, $menuShortcut, $desktopShortcut)) {
  if (!(Test-Path $path)) { throw "Missing installed file: $path" }
}
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($menuShortcut)
if ($shortcut.TargetPath -ne $binary) { throw 'Start menu shortcut targets the wrong binary' }
$app = Start-Process $menuShortcut -PassThru
try {
  $deadline = (Get-Date).AddSeconds(60)
  do {
    Start-Sleep -Seconds 1
    $native = Get-Process -Name notarium -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
  } while (!$native -and (Get-Date) -lt $deadline)
  if (!$native) { throw 'Native app window did not appear' }
  $workspace = Join-Path $env:LOCALAPPDATA 'dev.notarium.desktop/workspace.json'
  while (!(Test-Path $workspace) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 1 }
  if (!(Test-Path $workspace)) { throw 'Native app did not create its workspace file' }
  $data = Get-Content $workspace -Raw | ConvertFrom-Json
  if ($data.version -ne 1 -or $data.notes.Count -lt 1) { throw 'Invalid workspace snapshot' }
} finally {
  Get-Process -Name notarium -ErrorAction SilentlyContinue | Stop-Process -Force
}
