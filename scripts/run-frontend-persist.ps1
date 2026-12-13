$logFile = "d:/YEC_SOLD/front/frontend.log"

$maxRestarts = 5

$restartCount = 0
function IsPortInUse($port) {
  try {
    $conn = Get-NetTCPConnection -LocalPort $port -ErrorAction Stop
    return $true
  }
  catch {
    return $false
  }
}
while ($true) {
  if (IsPortInUse 3002) {
    "[$(Get-Date -Format o)] Port 3002 already in use – assuming frontend is already running. Exiting persistence script." | Out-File -Append $logFile
    break
  }
  "[$(Get-Date -Format o)] Starting frontend dev server" | Out-File -Append $logFile
  # Run npm dev, redirect stdout and stderr to temporary files then append to main log
  $tempOut = "d:/YEC_SOLD/front/frontend.out.log"
  $tempErr = "d:/YEC_SOLD/front/frontend.err.log"
  $proc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "npm", "--prefix", "d:/YEC_SOLD/front", "run", "dev" -NoNewWindow -PassThru -RedirectStandardOutput $tempOut -RedirectStandardError $tempErr
  $proc.WaitForExit()
  Get-Content $tempOut | Out-File -Append $logFile
  Get-Content $tempErr | Out-File -Append $logFile
  $exitCode = $proc.ExitCode
  "[$(Get-Date -Format o)] Frontend process exited with code $exitCode" | Out-File -Append $logFile
  if ($exitCode -eq 0) { break }
  $restartCount++
  if ($restartCount -ge $maxRestarts) {
    "[$(Get-Date -Format o)] Max restart attempts ($maxRestarts) reached. Giving up." | Out-File -Append $logFile
    break
  }
  Start-Sleep -Seconds 5
}