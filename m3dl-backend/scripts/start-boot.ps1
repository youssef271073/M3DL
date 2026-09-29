Set-Location 'd:\m3dll\m3dl-backend'
$out = 'd:\m3dll\m3dl-backend\boot-takeover.log'
$err = 'd:\m3dll\m3dl-backend\boot-takeover.err.log'
if (Test-Path $out) { Remove-Item $out }
if (Test-Path $err) { Remove-Item $err }
$proc = Start-Process -FilePath 'node' -ArgumentList 'src/server.js' -WorkingDirectory 'd:\m3dll\m3dl-backend' -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
Write-Output "PID=$($proc.Id)"