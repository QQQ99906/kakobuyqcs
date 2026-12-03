param(
  [string]$CsvPath = "e:\kakobuyhunt\.tmp-missing-images.csv",
  [string]$OutDir = "e:\kakobuyhunt\img\products",
  [string]$LogPath = "e:\kakobuyhunt\.tmp-image-download-api.log",
  [int]$Throttle = 20,
  [int]$Limit = 0
)

$ErrorActionPreference = "Continue"
$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
$curl = "$env:SystemRoot\System32\curl.exe"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$tmpRoot = "e:\kakobuyhunt\.tmp-api-dl"
if (Test-Path $tmpRoot) { Remove-Item $tmpRoot -Recurse -Force }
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
  $jsonFile = Join-Path $tmpRoot ($id + ".json")
  $imgTmp = Join-Path $tmpRoot ($id + ".part")
  try {
    $api = "https://thor.weidian.com/detail/getItemSkuInfo/1.0?param=%7B%22itemId%22%3A%22$id%22%7D"
    & $curl -sS -L --max-time 20 -A $ua -H "Referer: https://weidian.com/item.html?itemID=$id" -o $jsonFile $api | Out-Null
    if (-not (Test-Path $jsonFile) -or ((Get-Item $jsonFile).Length -lt 50)) { return "noapi|$id" }
    $json = [IO.File]::ReadAllText($jsonFile)
    if ($json -notmatch '"code"\s*:\s*0') { return "badapi|$id" }
    $imgs = [regex]::Matches($json, '"img"\s*:\s*"(https:[^"]+)"') | ForEach-Object { $_.Groups[1].Value }
    $main = ($imgs | Where-Object { $_ -match 'pcitem|wd-item|/item' } | Select-Object -First 1)
    if (-not $main) { $main = $imgs | Select-Object -First 1 }
    if (-not $main) { return "noimg|$id" }
    $cands = @(
      ($main + ".webp?w=750&h=750&cp=1"),
      (($main -replace '\.jpg$', '.jpg.webp') + "?w=750&h=750&cp=1"),
      ($main + "?w=750&h=750&cp=1"),
      $main
    )
    foreach ($c in $cands) {
      Remove-Item -LiteralPath $imgTmp -Force -ErrorAction SilentlyContinue
      & $curl -sS -L --max-time 20 -A $ua -e "https://weidian.com/" -o $imgTmp $c | Out-Null
      if ((Test-Path $imgTmp) -and ((Get-Item $imgTmp).Length -ge 1000)) {
        Move-Item -LiteralPath $imgTmp -Destination $dest -Force
        return "ok|$id"
      }
    }
    return "imgfail|$id"
  } catch {
    return "err|$id"
  } finally {
    Remove-Item -LiteralPath $jsonFile, $imgTmp -Force -ErrorAction SilentlyContinue
  }
}

$workers = New-Object System.Collections.ArrayList
foreach ($item in $pending) {
  $ps = [PowerShell]::Create()
  $ps.RunspacePool = $pool
  [void]$ps.AddScript($script).AddArgument([string]$item.id).AddArgument($OutDir).AddArgument($ua).AddArgument($curl).AddArgument($tmpRoot)
  [void]$workers.Add([pscustomobject]@{ Pipe = $ps; Handle = $ps.BeginInvoke() })
}

$ok = 0; $fail = 0; $skip = 0; $done = 0
$total = $workers.Count
$started = Get-Date
while ($done -lt $total) {
  Start-Sleep -Milliseconds 600
  for ($i = $workers.Count - 1; $i -ge 0; $i--) {
    $w = $workers[$i]
    if (-not $w.Handle.IsCompleted) { continue }
    $result = [string]($w.Pipe.EndInvoke($w.Handle))
    $w.Pipe.Dispose()
    $workers.RemoveAt($i)
    $done++
    switch ($result.Split("|")[0]) {
      "ok" { $ok++ }
      "skip" { $skip++ }
      default { $fail++ }
    }
    if (($done % 50) -eq 0 -or $done -eq $total) {
      $line = ("{0} done={1}/{2} ok={3} fail={4} skip={5}" -f (Get-Date -Format "HH:mm:ss"), $done, $total, $ok, $fail, $skip)
      Add-Content -LiteralPath $LogPath -Value $line
      Write-Output $line
    }
  }
}
$pool.Close(); $pool.Dispose()
$elapsed = [int]((Get-Date) - $started).TotalSeconds
$files = (Get-ChildItem -LiteralPath $OutDir -Filter "*.webp" -File | Measure-Object).Count
"DONE $(Get-Date -Format o) ok=$ok fail=$fail skip=$skip elapsedSec=$elapsed files=$files" | Tee-Object -FilePath $LogPath -Append
