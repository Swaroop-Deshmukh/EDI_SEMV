@echo off
REM Database Restore Script for Windows environments
setlocal

set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%.."

python "%SCRIPT_DIR%restore_db.py" %*
