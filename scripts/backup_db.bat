@echo off
REM Database Backup Script for Windows environments
setlocal

set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%.."

python "%SCRIPT_DIR%backup_db.py"
