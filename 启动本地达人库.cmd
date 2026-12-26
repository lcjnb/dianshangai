@echo off
cd /d "%~dp0"
python -B database\viewer.py --open
if errorlevel 1 pause
