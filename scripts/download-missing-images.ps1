param(
  [string]$CsvPath = "e:\kakobuyhunt\.tmp-missing-images.csv",
  [string]$OutDir = "e:\kakobuyhunt\img\products",
  [string]$LogPath = "e:\kakobuyhunt\.tmp-image-download.log",
  [int]$Throttle = 6,
  [int]$Limit = 0
)

$ErrorActionPreference = "Continue"
$ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
if (Test-Path $LogPath) { Remove-Item $LogPath -Force }

$rows = @(Import-Csv -LiteralPath $CsvPath)
if ($Limit -gt 0) { $rows = @($rows | Select-Object -First $Limit) }

$pending = @()
foreach ($r in $rows) {
  $dest = Join-Path $OutDir ($r.id + ".webp")
  if (-not (Test-Path -LiteralPath $dest)) { $pending += $r }
}

"START $(Get-Date -Format o) total=$($rows.Count) pending=$($pending.Count) throttle=$Throttle" | Tee-Object -FilePath $LogPath -Append
if ($pending.Count -eq 0) {
  "DONE nothing to download" | Tee-Object -FilePath $LogPath -Append
  exit 0
}

$chunkDir = "e:\kakobuyhunt\.tmp-img-chunks"
if (Test-Path $chunkDir) { Remove-Item $chunkDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $chunkDir | Out-Null

$chunkSize = [Math]::Max(1, [Math]::Ceiling($pending.Count / $Throttle))
$chunkFiles = @()
for ($i = 0; $i -lt $Throttle; $i++) {
  $slice = @($pending | Select-Object -Skip ($i * $chunkSize) -First $chunkSize)
  if ($slice.Count -eq 0) { continue }
  $cf = Join-Path $chunkDir ("chunk-{0}.csv" -f $i)
  $slice | Export-Csv -LiteralPath $cf -NoTypeInformation -Encoding UTF8
  $chunkFiles += $cf
}

$worker = {
  param($Csv, $OutDir, $LogPath, $ua)
  $ok = 0; $fail = 0
  $items = Import-Csv -LiteralPath $Csv
  foreach ($item in $items) {
    $id = [string]$item.id
    $pageUrl = [string]$item.url
    $dest = Join-Path $OutDir ($id + ".webp")
    $status = "fail"
    try {
      if (Test-Path -LiteralPath $dest) {
        $status = "skip"
        $ok++
      } else {
        $html = (Invoke-WebRequest -Uri $pageUrl -UseBasicParsing -Headers @{ "User-Agent" = $ua } -TimeoutSec 25).Content
        $m = [regex]::Match($html, '&#34;item_head&#34;:&#34;(https:[^&]+)&#34;')
        if (-not $m.Success) { $m = [regex]::Match($html, '"item_head"\s*:\s*"(https:[^"]+)"') }
        if (-not $m.Success) {
          $status = "nohead"
          $fail++
        } else {
          $head = $m.Groups[1].Value
          $cands = @(
            ($head + ".webp?w=750&h=750&cp=1"),
            (($head -replace '\.jpg$', '.jpg.webp') + "?w=750&h=750&cp=1"),
            ($head + "?w=750&h=750&cp=1"),
            $head
          )
          $tmp = $dest + ".part"
          $saved = $false
          foreach ($c in $cands) {
            try {
              Invoke-WebRequest -Uri $c -OutFile $tmp -UseBasicParsing -Headers @{
                "User-Agent" = $ua
                "Referer" = "https://weidian.com/"
              } -TimeoutSec 25
              if ((Get-Item -LiteralPath $tmp).Length -ge 1000) {
                Move-Item -LiteralPath $tmp -Destination $dest -Force
                $saved = $true
                break
              }
              Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
            } catch {
              Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
            }
          }
          if ($saved) { $status = "ok"; $ok++ } else { $status = "imgfail"; $fail++ }
        }
      }
    } catch {
      $status = "err"
      $fail++
    }
    Add-Content -LiteralPath $LogPath -Value ("{0} {1} {2}" -f (Get-Date -Format "HH:mm:ss"), $id, $status)
  }
  [pscustomobject]@{ ok = $ok; fail = $fail }
}

$jobs = @()
foreach ($cf in $chunkFiles) {
  $jobs += Start-Job -ScriptBlock $worker -ArgumentList $cf, $OutDir, $LogPath, $ua
}

while ($jobs | Where-Object { $_.State -eq "Running" }) {
  Start-Sleep -Seconds 8
  $files = (Get-ChildItem -LiteralPath $OutDir -Filter "*.webp" -File | Measure-Object).Count
  $logLines = if (Test-Path $LogPath) { (Get-Content -LiteralPath $LogPath | Measure-Object).Count } else { 0 }
  $running = @($jobs | Where-Object { $_.State -eq "Running" }).Count
  Write-Output ("progress files={0} logLines={1} runningJobs={2}" -f $files, $logLines, $running)
}

$results = $jobs | Receive-Job -Wait -AutoRemoveJob
$sumOk = ($results | Measure-Object -Property ok -Sum).Sum
$sumFail = ($results | Measure-Object -Property fail -Sum).Sum
"DONE $(Get-Date -Format o) ok=$sumOk fail=$sumFail files=$((Get-ChildItem -LiteralPath $OutDir -Filter '*.webp' -File | Measure-Object).Count)" | Tee-Object -FilePath $LogPath -Append
