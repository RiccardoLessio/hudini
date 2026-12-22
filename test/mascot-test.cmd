@echo off
setlocal
set "SRC=%~dp0..\src\mascot"
set "OUT=%TEMP%\cc-hud-test"
if exist "%OUT%" rmdir /s /q "%OUT%"
mkdir "%OUT%"
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /nowarn:649 /main:T /r:System.Web.Extensions.dll /out:"%OUT%\test.exe" "%~dp0ActivityLogTest.cs" "%SRC%\Mascot.cs" "%SRC%\ActivityLog.cs" || exit /b 1
"%OUT%\test.exe" "%OUT%"
