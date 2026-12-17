$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$VbsPath = Join-Path $PSScriptRoot "start-oficina.vbs"
$DesktopPath = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $DesktopPath "Oficina Mecanica.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "wscript.exe"
$Shortcut.Arguments = "`"$VbsPath`""
$Shortcut.WorkingDirectory = $ProjectRoot
$Shortcut.Description = "Sistema de Gestao Offline da Oficina Mecanica"
$Shortcut.IconLocation = "shell32.dll,21"
$Shortcut.Save()

Write-Host "Atalho criado com sucesso na Area de Trabalho: $ShortcutPath" -ForegroundColor Green