param(
  [string]$Dir = "e:\kakobuyhunt\img\products",
  [string]$LogPath = "e:\kakobuyhunt\.tmp-compress.log",
  [int]$Throttle = 20,
  [int]$Quality = 42,
  [int]$Width = 600,
  [int]$Limit = 0
)

$ErrorActionPreference = "Continue"
$cwebp = "E:\kakobuyhunt\.tools\libwebp\libwebp-1.5.0-windows-x64\bin\cwebp.exe"
$tmpRoot = "e:\kakobuyhunt\.tmp-compress-work"
if (Test-Path $tmpRoot) { Remove-Item $tmpRoot -Recurse -Force }
New-Item -ItemType Directory -Force -Path $tmpRoot | Out-Null
"START $(Get-Date -Format o) q=$Quality w=$Width throttle=$Throttle" | Set-Content $LogPath -Encoding UTF8

$files = @(Get-ChildItem -LiteralPath $Dir -Filter "*.webp" -File)
if ($Limit -gt 0) { $files = @($files | Select-Object -First $Limit) }
$before = ($files | Measure-Object Length -Sum).Sum
"files=$($files.Count) beforeMB=$([math]::Round($before/1MB,1))" | Tee-Object $LogPath -Append

$pool = [RunspaceFactory]::CreateRunspacePool(1, $Throttle)
$pool.Open()
$script = {
  param($path, $cwebp, $tmpRoot, $Quality, $Width)
  $name = [IO.Path]::GetFileName($path)
  $tmp = Join-Path $tmpRoot ($name + "." + [guid]::NewGuid().ToString("n") + ".webp")
  try {
    $p = Start-Process -FilePath $cwebp -ArgumentList @("-quiet","-q","$Quality","-resize","$Width","0","-mt", $path, "-o", $tmp) -Wait -PassThru -WindowStyle Hidden
    if ($p.ExitCode -ne 0 -or -not (Test-Path $tmp)) { return "fail|$name|0|0" }
    $old = (Get-Item -LiteralPath $path).Length
    $new = (Get-Item -LiteralPath $tmp).Length
    if ($new -gt 0 -and $new -lt $old) {
      Move-Item -LiteralPath $tmp -Destination $path -Force
      return "ok|$name|$old|$new"
    } else {
      Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
      return "keep|$name|$old|$old"
    }
  } catch {
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
    return "err|$name|0|0"
  }
}

$workers = New-Object System.Collections.ArrayList
foreach ($f in $files) {
  $ps = [PowerShell]::Create()
  $ps.RunspacePool = $pool
  [void]$ps.AddScript($script).AddArgument($f.FullName).AddArgument($cwebp).AddArgument($tmpRoot).AddArgument($Quality).AddArgument($Width)
  [void]$workers.Add([pscustomobject]@{ Pipe=$ps; Handle=$ps.BeginInvoke() })
}

$done=0; $ok=0; $keep=0; $fail=0; $saved=0
$total = $workers.Count
while ($done -lt $total) {
  Start-Sleep -Milliseconds 500
  for ($i=$workers.Count-1; $i -ge 0; $i--) {
    $w = $workers[$i]
    if (-not $w.Handle.IsCompleted) { continue }
    $r = [string]($w.Pipe.EndInvoke($w.Handle))
    $w.Pipe.Dispose(); $workers.RemoveAt($i); $done++
    $parts = $r.Split("|")
    switch ($parts[0]) {
      "ok" { $ok++; $saved += ([int64]$parts[2] - [int64]$parts[3]) }
      "keep" { $keep++ }
      default { $fail++ }
    }
    if (($done % 200) -eq 0 -or $done -eq $total) {
      $line = "{0} done={1}/{2} ok={3} keep={4} fail={5} savedMB={6:N1}" -f (Get-Date -Format HH:mm:ss), $done, $total, $ok, $keep, $fail, ($saved/1MB)
      Add-Content $LogPath $line
      Write-Output $line
    }
  }
}
$pool.Close(); $pool.Dispose()
$after = (Get-ChildItem -LiteralPath $Dir -Filter "*.webp" -File | Measure-Object Length -Sum).Sum
"DONE $(Get-Date -Format o) beforeMB=$([math]::Round($before/1MB,1)) afterMB=$([math]::Round($after/1MB,1)) ok=$ok keep=$keep fail=$fail" | Tee-Object $LogPath -Append
Remove-Item $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
