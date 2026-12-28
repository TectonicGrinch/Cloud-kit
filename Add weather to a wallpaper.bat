@echo off
rem Drop the folder of a wallpaper onto this file, or just start it and pick one from the list
setlocal
set "PY="
for /d %%d in ("%ProgramFiles(x86)%\Steam\steamapps\common\Blender\*") do if exist "%%d\python\bin\python.exe" set "PY=%%d\python\bin\python.exe"
if not defined PY for /d %%d in ("%ProgramFiles%\Blender Foundation\Blender *") do for /d %%e in ("%%d\*") do if exist "%%e\python\bin\python.exe" set "PY=%%e\python\bin\python.exe"
if not defined PY for %%p in (py.exe) do if not "%%~$PATH:p"=="" set "PY=%%~$PATH:p"
if not defined PY for %%p in (python.exe) do if not "%%~$PATH:p"=="" set "PY=%%~$PATH:p"
if not defined PY (
	echo This needs Python. Blender brings its own, or get it from python.org
	pause
	exit /b 1
)
"%PY%" -B "%~dp0scripts\add_to_project.py" %*
echo.
if not defined NOPAUSE pause
