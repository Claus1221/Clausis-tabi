#Requires -Version 7
<#
Synchronisiert die Arbeitskopie zwischen den Rechnern.

Dieselbe Datei liegt in jedem Projekt unter C:\privat (clan-app, trainings-app,
clausis-tabi). Was projektspezifisch ist, steht in .sync-files.

  -Target GitHub  (Standard) das Remote 'origin', ein Repo bei GitHub.
                  Die nicht versionierten Dateien aus .sync-files wandern
                  AES-256-GCM-verschluesselt als local.enc im Repo mit.
  -Target Stick   Notloesung ueber den USB-Stick: Remote 'stick' (Bare-Repo
                  auf dem Stick) plus Klartext-Kopie der Dateien in
                  <Projekt>-local\ daneben.

Benutzung:
  .\sync.ps1 status   # nur anzeigen, was abweicht (Standard)
  .\sync.ps1 pull     # Stand holen, local.enc auspacken
  .\sync.ps1 push     # local.enc aktualisieren, Stand hochladen

Laeuft unter Windows und Linux (PowerShell 7, unter CachyOS: paru -S powershell-bin).

.sync-files: ein Pfad je Zeile, relativ zum Projekt, mit '/' als Trenner (ein
'\' wird ebenso verstanden), Blattname mit Platzhaltern erlaubt, '#' leitet
Kommentare ein. Fehlt die Datei oder ist sie leer, gibt es
kein local.enc - so bei oeffentlichen Repos (clausis-tabi), deren Geheimnisse
nur in Bitwarden liegen.

Passwort fuer local.enc: Umgebungsvariable CLAN_SYNC_PASSWORD, sonst Abfrage.
Es steht in Bitwarden. Abgefragt wird nur, wenn sich local.enc oder eine der
Dateien seit dem letzten Lauf auf diesem Rechner geaendert hat.

Fehlt eine Datei lokal (etwa in einem Worktree), bleibt ihre Fassung in
local.enc erhalten: push legt die lokalen Dateien UEBER den alten Inhalt,
loescht aber nie. Eine Datei aus local.enc zu entfernen geht nur von Hand.
#>
param(
  [Parameter(Position = 0)][ValidateSet('status', 'pull', 'push')][string]$Mode = 'status',
  [ValidateSet('GitHub', 'Stick')][string]$Target = 'GitHub',
  [string]$VolumeLabel = 'ClausisUSB'
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$project = Split-Path (git -C $root rev-parse --path-format=absolute --git-common-dir) -Parent | Split-Path -Leaf
$encName = 'local.enc'
$encPath = Join-Path $root $encName
$stateFile = git -C $root rev-parse --path-format=absolute --git-path clan-sync-state

# ---------- Liste der nicht versionierten Dateien ----------
$localFiles = @()
$listFile = Join-Path $root '.sync-files'
$sep = [System.IO.Path]::DirectorySeparatorChar
if (Test-Path $listFile) {
  # In .sync-files gilt '/' als Trenner (auf Windows auch '\'); hier auf das Zeichen des Systems umstellen.
  $localFiles = @(Get-Content $listFile | ForEach-Object { ($_ -replace '#.*$', '').Trim() } | Where-Object { $_ } |
      ForEach-Object { $_ -replace '[\\/]', $sep })
}

# ---------- Helfer ----------
# Relative Pfade aller vorhandenen Dateien aus .sync-files unterhalb von $base.
function Get-LocalFileList([string]$base) {
  $found = [System.Collections.Generic.List[string]]::new()
  foreach ($rel in $localFiles) {
    $dir = Split-Path $rel -Parent
    $leaf = Split-Path $rel -Leaf
    $searchDir = if ($dir) { Join-Path $base $dir } else { $base }
    if (-not (Test-Path $searchDir)) { continue }
    foreach ($file in Get-ChildItem $searchDir -Filter $leaf -File -Force -ErrorAction SilentlyContinue) {
      $found.Add($(if ($dir) { Join-Path $dir $file.Name } else { $file.Name }))
    }
  }
  return @($found | Sort-Object -Unique)
}

function Copy-LocalFiles([string]$from, [string]$to, [switch]$Quiet) {
  $list = Get-LocalFileList $from
  foreach ($rel in $list) {
    $target = Join-Path $to $rel
    $targetDir = Split-Path $target -Parent
    if (-not (Test-Path $targetDir)) { New-Item -ItemType Directory $targetDir -Force | Out-Null }
    Copy-Item (Join-Path $from $rel) $target -Force
    if (-not $Quiet) { Write-Host "   $rel" }
  }
  return $list.Count
}

# Fingerabdruck ueber Namen und Inhalte - um zu merken, ob sich etwas geaendert hat.
function Get-Manifest([string]$base) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $lines = foreach ($rel in (Get-LocalFileList $base)) {
    $h = [Convert]::ToHexString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Join-Path $base $rel))))
    "$($rel.ToLowerInvariant())|$h"
  }
  return [Convert]::ToHexString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))))
}

function Get-State {
  if (Test-Path $stateFile) {
    $l = @(Get-Content $stateFile)
    return @{ Blob = $l[0]; Manifest = $l[1] }
  }
  return @{ Blob = ''; Manifest = '' }
}
function Set-State([string]$blob, [string]$manifest) {
  Set-Content $stateFile @($blob, $manifest)
}
function Get-EncBlob {
  $b = git -C $root rev-parse --verify --quiet "HEAD:$encName" 2>$null
  if ($LASTEXITCODE -ne 0) { return '' }
  return $b
}

function Assert-CleanTree {
  $dirty = git -C $root status --porcelain
  if ($dirty) {
    Write-Host 'Arbeitskopie hat uncommittete Aenderungen:' -ForegroundColor Yellow
    $dirty | ForEach-Object { Write-Host "   $_" }
    throw 'Erst committen oder stashen.'
  }
}

function Get-CurrentBranch {
  $b = git -C $root rev-parse --abbrev-ref HEAD
  if ($b -eq 'HEAD') { throw 'Detached HEAD - erst einen Branch auschecken.' }
  return $b
}

$script:password = $null
function Get-SyncPassword([bool]$confirm) {
  if ($script:password) { return $script:password }
  if ($env:CLAN_SYNC_PASSWORD) { $script:password = $env:CLAN_SYNC_PASSWORD; return $script:password }
  $p1 = Read-Host "Passwort fuer $encName ($project, steht in Bitwarden)" -AsSecureString
  $plain = [System.Net.NetworkCredential]::new('', $p1).Password
  if (-not $plain) { throw 'Leeres Passwort.' }
  if ($confirm) {
    $p2 = Read-Host 'Passwort wiederholen' -AsSecureString
    if ([System.Net.NetworkCredential]::new('', $p2).Password -ne $plain) { throw 'Passwoerter stimmen nicht ueberein.' }
  }
  $script:password = $plain
  return $plain
}

# Format: "CLANSYNC1" | Salt(16) | Nonce(12) | Tag(16) | Chiffrat (ZIP). Schluessel per PBKDF2-SHA256.
$encMagic = [System.Text.Encoding]::ASCII.GetBytes('CLANSYNC1')

function Protect-Bytes([byte[]]$plain, [string]$password) {
  $salt = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(16)
  $nonce = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(12)
  $key = [System.Security.Cryptography.Rfc2898DeriveBytes]::Pbkdf2($password, $salt, 200000, [System.Security.Cryptography.HashAlgorithmName]::SHA256, 32)
  $cipher = New-Object byte[] $plain.Length
  $tag = New-Object byte[] 16
  $aes = [System.Security.Cryptography.AesGcm]::new($key, 16)
  try { $aes.Encrypt($nonce, $plain, $cipher, $tag) } finally { $aes.Dispose() }
  $out = [System.IO.MemoryStream]::new()
  foreach ($part in @($encMagic, $salt, $nonce, $tag, $cipher)) { $out.Write($part, 0, $part.Length) }
  return $out.ToArray()
}

function Unprotect-Bytes([byte[]]$data, [string]$password) {
  $m = $encMagic.Length
  if ($data.Length -lt ($m + 44)) { throw "$encName ist zu kurz oder beschaedigt." }
  for ($i = 0; $i -lt $m; $i++) {
    if ($data[$i] -ne $encMagic[$i]) { throw "$encName hat ein unbekanntes Format." }
  }
  $salt = [byte[]]$data[$m..($m + 15)]
  $nonce = [byte[]]$data[($m + 16)..($m + 27)]
  $tag = [byte[]]$data[($m + 28)..($m + 43)]
  $cipher = if ($data.Length -gt $m + 44) { [byte[]]$data[($m + 44)..($data.Length - 1)] } else { [byte[]]@() }
  $key = [System.Security.Cryptography.Rfc2898DeriveBytes]::Pbkdf2($password, $salt, 200000, [System.Security.Cryptography.HashAlgorithmName]::SHA256, 32)
  $plain = New-Object byte[] $cipher.Length
  $aes = [System.Security.Cryptography.AesGcm]::new($key, 16)
  try {
    try { $aes.Decrypt($nonce, $cipher, $tag, $plain) }
    catch { throw "Entschluesseln von $encName fehlgeschlagen: falsches Passwort oder Datei beschaedigt." }
  } finally { $aes.Dispose() }
  return $plain
}

function New-TempDir {
  $d = Join-Path ([System.IO.Path]::GetTempPath()) ("clan-sync-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory $d | Out-Null
  return $d
}

# local.enc nach $dir auspacken.
function Expand-Enc([string]$dir) {
  $zip = Join-Path (Split-Path $dir -Parent) 'in.zip'
  [System.IO.File]::WriteAllBytes($zip, (Unprotect-Bytes ([System.IO.File]::ReadAllBytes($encPath)) (Get-SyncPassword $false)))
  [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $dir)
}

# Nach pull: local.enc auspacken, wenn sie neu ist.
function Import-Enc {
  if ($localFiles.Count -eq 0) { return }
  $blob = Get-EncBlob
  if (-not $blob) { Write-Host "   (kein $encName im Repo)" -ForegroundColor DarkGray; return }
  $state = Get-State
  if ($state.Blob -eq $blob) { Write-Host "   $encName unveraendert" -ForegroundColor DarkGray; return }
  $tmp = New-TempDir
  try {
    $stage = Join-Path $tmp 'stage'
    Expand-Enc $stage
    # Hier geaendert, aber nie gepusht? Dann vor dem Ueberschreiben wegsichern.
    if ($state.Manifest -and $state.Manifest -ne (Get-Manifest $root)) {
      $backup = Join-Path (git -C $root rev-parse --path-format=absolute --git-common-dir) 'clan-sync-backup' (Get-Date -Format 'yyyy-MM-dd_HHmmss')
      foreach ($rel in (Get-LocalFileList $stage)) {
        $mine = Join-Path $root $rel
        if ((Test-Path $mine) -and ((Get-FileHash $mine).Hash -ne (Get-FileHash (Join-Path $stage $rel)).Hash)) {
          $dest = Join-Path $backup $rel
          New-Item -ItemType Directory (Split-Path $dest -Parent) -Force | Out-Null
          Copy-Item $mine $dest -Force
          Write-Host "   $rel war hier geaendert - alte Fassung gesichert in $dest" -ForegroundColor Yellow
        }
      }
    }
    $n = Copy-LocalFiles $stage $root
    if ($n -eq 0) { Write-Host '   (leer)' -ForegroundColor DarkGray }
    # Unter Linux/macOS: Geheimnisse nur fuer den eigenen Benutzer lesbar (600).
    if (-not $IsWindows) {
      foreach ($rel in (Get-LocalFileList $stage)) {
        [System.IO.File]::SetUnixFileMode((Join-Path $root $rel), [System.IO.UnixFileMode]'UserRead, UserWrite')
      }
    }
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  Set-State $blob (Get-Manifest $root)
}

# Vor push: local.enc neu schreiben und committen, wenn sich etwas geaendert hat.
function Export-Enc {
  if ($localFiles.Count -eq 0) { return }
  $blob = Get-EncBlob
  $state = Get-State
  $current = Get-Manifest $root
  if ($blob -and $state.Blob -eq $blob -and $state.Manifest -eq $current) {
    Write-Host "   unveraendert" -ForegroundColor DarkGray
    return
  }
  if ($blob -and $state.Blob -ne $blob) {
    # local.enc kam von einem anderen Rechner und wurde hier nie ausgepackt.
    throw "$encName ist neuer als der Stand dieses Rechners. Erst 'sync.ps1 pull' (packt sie aus), dann push."
  }
  if ((Get-LocalFileList $root).Count -eq 0 -and -not $blob) {
    Write-Host '   (keine der Dateien vorhanden)' -ForegroundColor DarkGray
    return
  }
  $tmp = New-TempDir
  try {
    $stage = Join-Path $tmp 'stage'
    New-Item -ItemType Directory $stage | Out-Null
    $before = ''
    if ($blob) {
      Expand-Enc $stage
      $before = Get-Manifest $stage
    }
    Copy-LocalFiles $root $stage -Quiet | Out-Null
    $after = Get-Manifest $stage
    if ($blob -and $before -eq $after) {
      Write-Host "   unveraendert" -ForegroundColor DarkGray
      Set-State $blob $current
      return
    }
    Get-LocalFileList $stage | ForEach-Object { Write-Host "   $_" }
    $zip = Join-Path $tmp 'out.zip'
    [System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip)
    $bytes = Protect-Bytes ([System.IO.File]::ReadAllBytes($zip)) (Get-SyncPassword (-not $blob))
    [System.IO.File]::WriteAllBytes($encPath, $bytes)
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  git -C $root add -- $encName
  git -C $root commit --quiet -m "Sync: verschluesselte lokale Dateien ($encName)" -- $encName
  if ($LASTEXITCODE -ne 0) { throw "Commit von $encName fehlgeschlagen." }
  Set-State (Get-EncBlob) $current
}

function Show-Dirty {
  $dirty = git -C $root status --porcelain
  if ($dirty) {
    Write-Host '==> Uncommittete Aenderungen:' -ForegroundColor Yellow
    $dirty | ForEach-Object { Write-Host "   $_" }
  } else {
    Write-Host '==> Arbeitskopie sauber' -ForegroundColor Green
  }
}

function Show-Counts([string]$remoteRef, [string]$where) {
  $counts = git -C $root rev-list --left-right --count "$remoteRef...HEAD" 2>$null
  if ($LASTEXITCODE -eq 0 -and $counts) {
    $behind, $ahead = $counts -split '\s+'
    Write-Host "   $ahead Commit(s) voraus, $behind hinterher gegenueber $where"
  } else {
    Write-Host "   Branch liegt noch nicht auf $where - 'sync.ps1 push' legt ihn an"
  }
}

# ---------- GitHub ----------
function Invoke-GitHub {
  $url = git -C $root remote get-url origin 2>$null
  if (-not $url) { throw "Kein Remote 'origin'. Einmalig: git remote add origin https://github.com/<Konto>/$project.git" }
  Write-Host "Remote: $url" -ForegroundColor DarkGray
  $branch = Get-CurrentBranch
  switch ($Mode) {
    'status' {
      git -C $root fetch --quiet origin
      Write-Host "==> Branch $branch" -ForegroundColor Cyan
      Show-Counts "origin/$branch" 'GitHub'
      if ($localFiles.Count -gt 0) {
        $state = Get-State
        if ($state.Manifest -and $state.Manifest -ne (Get-Manifest $root)) {
          Write-Host "   Lokale Dateien aus .sync-files geaendert - 'sync.ps1 push' nimmt sie mit" -ForegroundColor Yellow
        }
      }
      Show-Dirty
    }
    'pull' {
      Assert-CleanTree
      Write-Host '==> git pull' -ForegroundColor Cyan
      git -C $root pull --ff-only origin $branch
      if ($LASTEXITCODE -ne 0) { throw 'git pull fehlgeschlagen (Historien auseinander? dann von Hand mergen).' }
      Write-Host "==> Nicht versionierte Dateien aus $encName" -ForegroundColor Cyan
      Import-Enc
      Write-Host '==> Fertig. Bei geaenderter package-lock.json: npm ci' -ForegroundColor Green
    }
    'push' {
      Assert-CleanTree
      git -C $root fetch --quiet origin 2>$null
      git -C $root rev-parse --verify --quiet "origin/$branch" | Out-Null
      if ($LASTEXITCODE -eq 0) {
        git -C $root merge-base --is-ancestor "origin/$branch" HEAD
        if ($LASTEXITCODE -ne 0) { throw "GitHub hat Commits auf '$branch', die hier fehlen. Erst 'sync.ps1 pull', dann push." }
      }
      Write-Host "==> Nicht versionierte Dateien nach $encName" -ForegroundColor Cyan
      Export-Enc
      Write-Host '==> git push' -ForegroundColor Cyan
      git -C $root push -u origin HEAD
      if ($LASTEXITCODE -ne 0) { throw 'git push fehlgeschlagen.' }
      Write-Host '==> Fertig.' -ForegroundColor Green
    }
  }
}

# ---------- Stick ----------
# Einhaengepunkt des Sticks: unter Windows ueber die Datentraegerbezeichnung
# (der Laufwerksbuchstabe wechselt je Rechner), unter Linux dort, wo udisks
# bzw. der Desktop ihn unter seiner Bezeichnung einhaengt.
function Find-StickRoot {
  if ($IsWindows) {
    $vol = Get-Volume | Where-Object { $_.FileSystemLabel -eq $VolumeLabel -and $_.DriveLetter } | Select-Object -First 1
    if ($vol) { return "$($vol.DriveLetter):\" }
    return $null
  }
  $user = if ($env:USER) { $env:USER } else { [Environment]::UserName }
  $candidates = @("/run/media/$user/$VolumeLabel", "/media/$user/$VolumeLabel", "/media/$VolumeLabel", "/mnt/$VolumeLabel")
  return $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

function Invoke-Stick {
  $mount = Find-StickRoot
  if (-not $mount) { throw "Kein Datentraeger mit der Bezeichnung '$VolumeLabel' gefunden. Stick eingesteckt (unter Linux: eingehaengt)? Sonst -VolumeLabel angeben." }
  $stickBase = Join-Path $mount 'Claude_Projekte' 'Webseiten'
  $bare = Join-Path $stickBase "$project.git"
  $stickLocal = Join-Path $stickBase "$project-local"
  if (-not (Test-Path $bare)) { throw "Bare-Repo nicht gefunden: $bare" }
  Write-Host "Stick: $bare" -ForegroundColor DarkGray
  # Laufwerksbuchstabe aendert sich je Rechner - Remote nachziehen
  $current = git -C $root remote get-url stick 2>$null
  if (-not $current) { git -C $root remote add stick $bare }
  elseif ($current -ne $bare) { git -C $root remote set-url stick $bare }
  $branch = Get-CurrentBranch
  switch ($Mode) {
    'status' {
      git -C $root fetch --quiet stick
      Write-Host "==> Branch $branch" -ForegroundColor Cyan
      Show-Counts "stick/$branch" 'dem Stick'
      Show-Dirty
    }
    'pull' {
      Assert-CleanTree
      Write-Host '==> git pull vom Stick' -ForegroundColor Cyan
      git -C $root pull --ff-only stick $branch
      if ($LASTEXITCODE -ne 0) { throw 'git pull fehlgeschlagen (Historien auseinander? dann von Hand mergen).' }
      Write-Host '==> Nicht versionierte Dateien vom Stick' -ForegroundColor Cyan
      $n = if (Test-Path $stickLocal) { Copy-LocalFiles $stickLocal $root } else { 0 }
      if ($n -eq 0) { Write-Host '   (nichts vorhanden)' -ForegroundColor DarkGray }
      Write-Host '==> Fertig.' -ForegroundColor Green
    }
    'push' {
      Assert-CleanTree
      Write-Host '==> git push auf den Stick' -ForegroundColor Cyan
      git -C $root push stick HEAD
      if ($LASTEXITCODE -ne 0) { throw 'git push fehlgeschlagen.' }
      Write-Host '==> Nicht versionierte Dateien auf den Stick' -ForegroundColor Cyan
      $n = Copy-LocalFiles $root $stickLocal
      if ($n -eq 0) { Write-Host '   (nichts vorhanden)' -ForegroundColor DarkGray }
      # START.md offen auf den Stick: auf einem frischen Rechner ist das Repo noch nicht geklont.
      if (Test-Path (Join-Path $root 'START.md')) {
        Copy-Item (Join-Path $root 'START.md') (Join-Path $stickBase 'START.md') -Force
      }
      Write-Host '==> Fertig.' -ForegroundColor Green
    }
  }
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
Write-Host "Projekt: $project ($root)" -ForegroundColor DarkGray
if ($Target -eq 'Stick') { Invoke-Stick } else { Invoke-GitHub }
