Write-Host "Starting the Resume Builder application locally..." -ForegroundColor Green
Start-Process "http://localhost:5173"
Set-Location (Join-Path $PSScriptRoot "frontend")
npm run dev

Write-Host "Press Enter to continue..."
Read-Host
