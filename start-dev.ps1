Continue = "Stop"
 = Split-Path -Parent System.Management.Automation.InvocationInfo.MyCommand.Path
 = Start-Process -FilePath "\.venv\Scripts\python.exe" -ArgumentList "manage.py","runserver","127.0.0.1:8000" -WorkingDirectory  -PassThru
 = Start-Process -FilePath "npm" -ArgumentList "run","dev" -WorkingDirectory "\frontend" -PassThru
Write-Host "Backend PID , Frontend PID . Press Enter to stop..."
Read-Host
Stop-Process -Id .Id,.Id -Force -ErrorAction SilentlyContinue
