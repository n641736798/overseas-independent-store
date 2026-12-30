@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist backups mkdir backups
for /f "usebackq tokens=1,2 delims==" %%A in (".env") do (
  if "%%A"=="DB_HOST" set DB_HOST=%%B
  if "%%A"=="DB_PORT" set DB_PORT=%%B
  if "%%A"=="DB_USER" set DB_USER=%%B
  if "%%A"=="DB_PASSWORD" set DB_PASSWORD=%%B
  if "%%A"=="DB_NAME" set DB_NAME=%%B
)
set STAMP=%DATE:~0,4%%DATE:~5,2%%DATE:~8,2%-%TIME:~0,2%%TIME:~3,2%%TIME:~6,2%
set STAMP=%STAMP: =0%
mysqldump --single-transaction --quick --routines --triggers -h "%DB_HOST%" -P "%DB_PORT%" -u "%DB_USER%" -p"%DB_PASSWORD%" "%DB_NAME%" | gzip > "backups\%DB_NAME%-%STAMP%.sql.gz"
echo Backup created: backups\%DB_NAME%-%STAMP%.sql.gz
