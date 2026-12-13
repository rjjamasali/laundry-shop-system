Continue = "Stop"
 = Split-Path -Parent System.Management.Automation.InvocationInfo.MyCommand.Path
 = Start-Process -FilePath "cmd.exe" -ArgumentList "/c","\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000" -WorkingDirectory  -PassThru
 = Start-Process -FilePath "cmd.exe" -ArgumentList "/c","npm run dev" -WorkingDirectory "\frontend" -PassThru
Write-Host "Backend PID , Frontend PID . Press Enter to stop..."
Read-Host
Stop-Process -Id .Id,.Id -Force -ErrorAction SilentlyContinue
