$ErrorActionPreference = "Stop"
$root = "e:\kakobuyhunt"
$cdn = "https://cdn.jsdelivr.net/gh/QQQ99906/kakobuyqcs@main/img/products/"
$files = Get-ChildItem -Path $root -Recurse -Filter *.html |
  Where-Object { $_.FullName -notmatch '\\(\.git|\.tools|node_modules)\\' }

$count = 0
foreach ($f in $files) {
  $t = [IO.File]::ReadAllText($f.FullName)
  $orig = $t
  # Prefer same-origin product images (Workers now hosts them); keep item.html links.
  $t = $t.Replace(('src="' + $cdn), 'src="/img/products/')
  $t = [regex]::Replace($t, 'src="(?:\.\./)+img/products/', 'src="/img/products/')
  $t = $t.Replace('src="img/products/', 'src="/img/products/')
  $t = [regex]::Replace($t, 'href="/item/[^"]+/"(\s+data-id="(p-\d+)")', 'href="/item.html?id=$2"$1')
  $t = [regex]::Replace($t, '(data-id="(p-\d+)")(\s+)href="/item/[^"]+/"', '$1$2href="/item.html?id=$2"')
  if ($t -ne $orig) {
    [IO.File]::WriteAllText($f.FullName, $t)
    $count++
  }
}
Write-Output "updated $count html files"
