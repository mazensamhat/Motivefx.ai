param(
  [Parameter(Mandatory=$true)][string]$RunRoot,
  [Parameter(Mandatory=$true)][string]$PythonWindowless,
  [string]$TaskName = 'MotiveFX-ForwardResearch-2027Q1'
)
$ErrorActionPreference = 'Stop'
$forwardRoot = (Resolve-Path -LiteralPath $RunRoot).Path
$forwardEntry = Join-Path $forwardRoot 'forward.py'
if (-not (Test-Path -LiteralPath $forwardEntry -PathType Leaf)) { throw 'Frozen forward entry point is missing.' }
if (-not (Test-Path -LiteralPath $PythonWindowless -PathType Leaf)) { throw 'Use an existing official pythonw.exe installation.' }
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) { throw 'Existing task preserved. Use a new approved run name instead of overwriting.' }
$forwardUser = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$forwardPrincipal = New-ScheduledTaskPrincipal -UserId $forwardUser -LogonType Interactive -RunLevel Limited
$forwardAction = New-ScheduledTaskAction -Execute $PythonWindowless -Argument ('"' + $forwardEntry + '" --root "' + $forwardRoot + '"') -WorkingDirectory $forwardRoot
$forwardTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Days 125)
$forwardSettings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$forwardTask = New-ScheduledTask -Action $forwardAction -Principal $forwardPrincipal -Trigger $forwardTrigger -Settings $forwardSettings -Description 'MotiveFX internal future research only. Hourly eligibility check, bounded free public-data capture at most twice per UTC date. Current-user login only; no passwords, wake-up, customer score changes, billing, devices or notification testing.'
Register-ScheduledTask -TaskName $TaskName -InputObject $forwardTask | Select-Object TaskName,State
