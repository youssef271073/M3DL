# Scan every DB mutation in src and list file:line.
Get-ChildItem -Recurse -File -Path 'src' -Filter '*.js' | ForEach-Object {
  $lineNo = 0
  $text = Get-Content $_.FullName
  foreach ($line in $text) {
    $lineNo++
    $trimmed = $line.Trim()
    if ($trimmed -match 'prisma\.[A-Za-z]+\.(create|update|updateMany|upsert|delete|deleteMany|createMany)\(' -or
        $trimmed -match '(tx|txn)\.[A-Za-z]+\.(create|update|updateMany|upsert|delete|deleteMany|createMany)\(') {
      $f = $_.FullName -replace '.*src\\',''
      "${f}:${lineNo}: $trimmed"
    }
  }
}