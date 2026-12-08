@echo off
rem Builds run\EngineRoom.exe with the C# compiler included in Windows (.NET Framework 4).
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
if not exist "%CSC%" (
  echo C# compiler not found. Install the .NET Framework 4.x.
  exit /b 1
)
pushd "%~dp0"
"%CSC%" /nologo /target:winexe /optimize+ /out:EngineRoom.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll src\Launcher.cs
set ERR=%ERRORLEVEL%
popd
if %ERR%==0 echo Built %~dp0EngineRoom.exe
exit /b %ERR%
