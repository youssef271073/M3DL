# Captures /api/metrics snapshots (super_owner) every $Interval seconds.
# Used to record cache hit rate + process memory + Prisma pool gauges during
# k6 load runs.
param(
  [int]$DurationSeconds = 600,
  [int]$IntervalSeconds = 20,
  [string]$OutFile = "$PSScriptRoot\k6-output\server-metrics.log"
)

$fixtures = Get-Content "$PSScriptRoot\load-test-fixtures.json" -Raw | ConvertFrom-Json
$token = $fixtures.superOwner.token
$url = "$($fixtures.baseUrl)/api/metrics"
New-Item -ItemType Directory -Force -Path (Split-Path $OutFile) | Out-Null

$deadline = (Get-Date).AddSeconds($DurationSeconds)
while ((Get-Date) -lt $deadline) {
  try {
    $r = Invoke-RestMethod -Uri $url -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 10
    $pool = $r.database.pool
    $snap = [PSCustomObject]@{
      ts = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssZ')
      cacheDriver = $r.cache.effectiveDriver
      hits = $r.cache.stats.hits
      misses = $r.cache.stats.misses
      errors = $r.cache.stats.errors
      hitRate = $r.cache.stats.hitRate
      rssMb = $r.process.memory.rssMb
      heapUsedMb = $r.process.memory.heapUsedMb
      poolLimit = $pool.limit
      poolActive = $pool.activeQueries
      poolWaiting = $pool.waitingApprox
      poolWaitingPeak = $pool.waitingPeak
      poolMaxActive = $pool.maxActiveQueries
      poolQueryErrors = $pool.queryErrors
      poolLastQueryMs = $pool.lastQueryMs
    }
    $snap | ConvertTo-Json -Compress | Add-Content $OutFile
  } catch {
    "ERROR $($_.Exception.Message)" | Add-Content $OutFile
  }
  Start-Sleep -Seconds $IntervalSeconds
}
"done" | Add-Content $OutFile