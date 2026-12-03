param(
  [string]$CsvPath = "e:\kakobuyhunt\.tmp-missing-images.csv",
  [string]$OutDir = "e:\kakobuyhunt\img\products",
  [string]$LogPath = "e:\kakobuyhunt\.tmp-image-download-fast.log",
  [int]$Throttle = 24,
  [int]$Limit = 0
)

$ErrorActionPreference = "Continue"
$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
"START $(Get-Date -Format o) throttle=$Throttle" | Set-Content -LiteralPath $LogPath -Encoding UTF8

$rows = @(Import-Csv -LiteralPath $CsvPath)
if ($Limit -gt 0) { $rows = @($rows | Select-Object -First $Limit) }
$pending = @($rows | Where-Object { -not (Test-Path -LiteralPath (Join-Path $OutDir ($_.id + ".webp"))) })
"pending=$($pending.Count)" | Add-Content -LiteralPath $LogPath

if ($pending.Count -eq 0) {
  "DONE nothing" | Tee-Object -FilePath $LogPath -Append
  exit 0
}

$sessionState = [System.Management.Automation.Runspaces.InitialSessionState]::CreateDefault()
$pool = [RunspaceFactory]::CreateRunspacePool(1, $Throttle, $sessionState, $Host)
$pool.Open()

$script = {
  param($id, $pageUrl, $OutDir, $ua)
  $dest = Join-Path $OutDir ($id + ".webp")
  if (Test-Path -LiteralPath $dest) { return "skip|$id" }
  try {
    $wc = New-Object System.Net.WebClient
    $wc.Headers["User-Agent"] = $ua
    $wc.Headers["Referer"] = "https://weidian.com/"
    $html = $wc.DownloadString($pageUrl)
    $m = [regex]::Match($html, '&#34;item_head&#34;:&#34;(https:[^&]+)&#34;')
    if (-not $m.Success) { $m = [regex]::Match($html, '"item_head"\s*:\s*"(https:[^"]+)"') }
    if (-not $m.Success) { return "nohead|$id" }
    $head = $m.Groups[1].Value
    $cands = @(
      ($head + ".webp?w=750&h=750&cp=1"),
      (($head -replace '\.jpg$', '.jpg.webp') + "?w=750&h=750&cp=1"),
      ($head + "?w=750&h=750&cp=1"),
      $head
    )
    $tmp = $dest + ".part"
    foreach ($c in $cands) {
      try {
        $wc.DownloadFile($c, $tmp)
        if ((Get-Item -LiteralPath $tmp).Length -ge 1000) {
          Move-Item -LiteralPath $tmp -Destination $dest -Force
          return "ok|$id"
        }
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
      } catch {
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
      }
    }
    return "imgfail|$id"
  } catch {
    return "err|$id"
  }
}

$workers = New-Object System.Collections.ArrayList
foreach ($item in $pending) {
  $ps = [PowerShell]::Create()
  $ps.RunspacePool = $pool
  [void]$ps.AddScript($script).AddArgument([string]$item.id).AddArgument([string]$item.url).AddArgument($OutDir).AddArgument($ua)
  [void]$workers.Add([pscustomobject]@{
    Pipe = $ps
    Handle = $ps.BeginInvoke()
  })
}

$ok = 0; $fail = 0; $skip = 0; $done = 0
$total = $workers.Count
$started = Get-Date

while ($done -lt $total) {
  Start-Sleep -Milliseconds 800
  for ($i = $workers.Count - 1; $i -ge 0; $i--) {
    $w = $workers[$i]
    if ($w.Handle.IsCompleted) {
      $result = $w.Pipe.EndInvoke($w.Handle)
      $w.Pipe.Dispose()
      $workers.RemoveAt($i)
      $done++
      $status = ([string]$result).Split("|")[0]
      switch ($status) {
        "ok" { $ok++ }
        "skip" { $skip++ }
        default { $fail++ }
      }
      if (($done % 25) -eq 0 -or $done -eq $total) {
        Add-Content -LiteralPath $LogPath -Value ("{0} done={1}/{2} ok={3} fail={4} skip={5}" -f (Get-Date -Format "HH:mm:ss"), $done, $total, $ok, $fail, $skip)
        Write-Output ("progress done={0}/{1} ok={2} fail={3}" -f $done, $total, $ok, $fail)
      }
    }
  }
}

$pool.Close()
$pool.Dispose()
$elapsed = ((Get-Date) - $started).TotalSeconds
$files = (Get-ChildItem -LiteralPath $OutDir -Filter "*.webp" -File | Measure-Object).Count
"DONE $(Get-Date -Format o) ok=$ok fail=$fail skip=$skip elapsedSec=$([int]$elapsed) files=$files" | Tee-Object -FilePath $LogPath -Append
