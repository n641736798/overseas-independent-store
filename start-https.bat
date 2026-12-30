@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist certs\dev-cert.pem (
  echo Generating local self-signed certificate...
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout certs\dev-key.pem -out certs\dev-cert.pem -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
)
set SSL_KEY=%~dp0certs\dev-key.pem
set SSL_CERT=%~dp0certs\dev-cert.pem
echo Starting Overseas Independent Store over HTTPS...
call npm start
pause
