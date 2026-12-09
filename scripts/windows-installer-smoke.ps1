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
# Seed a user-selected project, as a real user would do through the project menu.
$project = Join-Path $env:LOCALAPPDATA 'Notarium-CI-Project'
$metadata = Join-Path $project '.notarium'
$appData = Join-Path $env:LOCALAPPDATA 'dev.notarium.desktop'
New-Item -ItemType Directory -Force $metadata, $appData | Out-Null
$note = @{ id='smoke-note'; title='Smoke'; parentId=$null; tags=@(); updated='2026-01-01T00:00:00Z'; content=@{type='doc'; content=@(@{type='paragraph'})} }
$snapshot = @{ version=2; name='CI Project'; notes=@($note); folders=@(); activeId='smoke-note'; tabs=@('smoke-note') }
$workspace = Join-Path $metadata 'workspace.json'
$snapshot | ConvertTo-Json -Depth 20 | Set-Content -Encoding utf8 $workspace
$note | ConvertTo-Json -Depth 20 | Set-Content -Encoding utf8 (Join-Path $project 'Smoke.notarium.json')
@{path=$project} | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $appData 'project-location.json')
$app = Start-Process $menuShortcut -PassThru
try {
  $deadline = (Get-Date).AddSeconds(60)
  do {
    Start-Sleep -Seconds 1
    $native = Get-Process -Name notarium -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
  } while (!$native -and (Get-Date) -lt $deadline)
  if (!$native) { throw 'Native app window did not appear' }
  $backup = Join-Path $metadata 'workspace.backup.json'
  while (!(Test-Path $backup) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 1 }
  if (!(Test-Path $backup)) { throw 'Native app did not save its selected project' }
  $data = Get-Content $workspace -Raw | ConvertFrom-Json
  if ($data.version -ne 2 -or $data.notes.Count -lt 1) { throw 'Invalid workspace snapshot' }
} finally {
  Get-Process -Name notarium -ErrorAction SilentlyContinue | Stop-Process -Force
}
