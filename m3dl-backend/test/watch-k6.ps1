# Waits until no k6 process is running, then appends a completion marker.
Add-Type -Path "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\System.dll" -ErrorAction SilentlyContinue
while (Get-Process k6 -ErrorAction SilentlyContinue) {
  Start-Sleep -Seconds 5
}
"k6-finish $(Get-Date -Format 'yyyy-MM-ddTHH:mm:ssZ')" | Add-Content "$PSScriptRoot\k6-output\k6-status.log"