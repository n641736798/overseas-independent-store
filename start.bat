@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Starting Overseas Independent Store...
if not exist node_modules call npm install
call npm start
pause
