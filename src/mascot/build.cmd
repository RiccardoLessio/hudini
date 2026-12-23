@echo off
rem Builds mascot.exe with the C# compiler that ships with Windows (.NET Framework 4)
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ /platform:x64 /r:System.Web.Extensions.dll /out:"%~dp0mascot.exe" "%~dp0Mascot.cs" "%~dp0ActivityLog.cs" "%~dp0Overlay.cs" "%~dp0Resources.cs"
