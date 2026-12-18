@echo off
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 goto run
if exist "C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe" set "PATH=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin;%PATH%"\r\nfor /d %%D in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime*") do if exist "%%D\dependencies\node\bin\node.exe" set "PATH=%%D\dependencies\node\bin;%PATH%"
:run
echo http://127.0.0.1:3020/
node server.js
pause

