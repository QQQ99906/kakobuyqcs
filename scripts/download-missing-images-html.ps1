param(
  [string]$CsvPath = "e:\kakobuyhunt\.tmp-missing-images.csv",
  [string]$OutDir = "e:\kakobuyhunt\img\products",
  [string]$LogPath = "e:\kakobuyhunt\.tmp-image-download-html.log",
  [int]$Throttle = 4,
  [int]$Limit = 0
)
$ErrorActionPreference = "Continue"
$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
$curl = "$env:SystemRoot\System32\curl.exe"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$tmpRoot = "e:\kakobuyhunt\.tmp-html-dl"
New-Item -ItemType Directory -Force -Path $tmpRoot | Out-Null
"START $(Get-Date -Format o) throttle=$Throttle" | Set-Content -LiteralPath $LogPath -Encoding UTF8
$rows = @(Import-Csv -LiteralPath $CsvPath)
if ($Limit -gt 0) { $rows = @($rows | Select-Object -First $Limit) }
$pending = @($rows | Where-Object { -not (Test-Path -LiteralPath (Join-Path $OutDir ($_.id + ".webp"))) })
"pending=$($pending.Count)" | Tee-Object -FilePath $LogPath -Append
if ($pending.Count -eq 0) { "DONE nothing"; exit 0 }
$sessionState = [System.Management.Automation.Runspaces.InitialSessionState]::CreateDefault()
$pool = [RunspaceFactory]::CreateRunspacePool(1, $Throttle, $sessionState, $Host)
$pool.Open()
$script = {
  param($id, $OutDir, $ua, $curl, $tmpRoot)
  $dest = Join-Path $OutDir ($id + ".webp")
  if (Test-Path -LiteralPath $dest) { return "skip|$id" }
  $htmlFile = Join-Path $tmpRoot ($id + ".html")
  $imgTmp = Join-Path $tmpRoot ($id + ".part")
  try {
    $page = "https://weidian.com/item.html?itemID=$id"
    & $curl -sS -L --max-time 25 -A $ua -H "Referer: https://weidian.com/" -o $htmlFile $page | Out-Null
    if (-not (Test-Path $htmlFile) -or ((Get-Item $htmlFile).Length -lt 500)) { return "nopage|$id" }
    $html = [IO.File]::ReadAllText($htmlFile)
    $cands = [regex]::Matches($html, 'https://si\.geilicdn\.com/[^\"\s>]+\.(?:jpg|jpeg|png|webp)(?:\.webp)?') | ForEach-Object { $_.Value } | Select-Object -Unique
    $main = $cands | Where-Object { $_ -match 'open\d+|item|_800_|_750_|pcitem|wd-item' -and $_ -notmatch 'hz_img|poseidon|unadjust_74|unadjust_42|unadjust_96|550_200' } | Select-Object -First 1
    if (-not $main) { $main = $cands | Where-Object { $_ -match '800_800|750_750|1000_1000' } | Select-Object -First 1 }
    if (-not $main) { $main = $cands | Select-Object -First 1 }
    if (-not $main) { return "noimg|$id" }
    Remove-Item -LiteralPath $imgTmp -Force -ErrorAction SilentlyContinue
    & $curl -sS -L --max-time 25 -A $ua -e "https://weidian.com/" -o $imgTmp $main | Out-Null
    if ((Test-Path $imgTmp) -and ((Get-Item $imgTmp).Length -ge 1000)) {
      Move-Item -LiteralPath $imgTmp -Destination $dest -Force
      return "ok|$id"
    }
    return "imgfail|$id"
  } catch {
    return "err|$id"
  } finally {
    Remove-Item -LiteralPath $htmlFile, $imgTmp -Force -ErrorAction SilentlyContinue
  }
}
$workers = New-Object System.Collections.ArrayList
foreach ($item in $pending) {
  $ps = [PowerShell]::Create()
  $ps.RunspacePool = $pool
  [void]$ps.AddScript($script).AddArgument([string]$item.id).AddArgument($OutDir).AddArgument($ua).AddArgument($curl).AddArgument($tmpRoot)
  [void]$workers.Add([pscustomobject]@{ Pipe = $ps; Handle = $ps.BeginInvoke() })
}
$ok=0;$fail=0;$skip=0;$done=0;$total=$workers.Count
while ($done -lt $total) {
  Start-Sleep -Milliseconds 800
  for ($i = $workers.Count - 1; $i -ge 0; $i--) {
    $w = $workers[$i]
    if ($w.Handle.IsCompleted) {
      $res = $w.Pipe.EndInvoke($w.Handle)
      $w.Pipe.Dispose()
      $workers.RemoveAt($i)
      $done++
      $line = [string]$res
      if ($line -like 'ok|*') { $ok++ } elseif ($line -like 'skip|*') { $skip++ } else { $fail++ }
      if (($done % 25) -eq 0 -or $done -eq $total) {
        $msg = "$(Get-Date -Format 'HH:mm:ss') done=$done/$total ok=$ok fail=$fail skip=$skip"
        $msg | Tee-Object -FilePath $LogPath -Append
      }
    }
  }
}
$pool.Close(); $pool.Dispose()
"DONE $(Get-Date -Format o) ok=$ok fail=$fail skip=$skip" | Tee-Object -FilePath $LogPath -Append
