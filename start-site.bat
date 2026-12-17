@echo off
REM Starts the store + admin panel locally, with the MongoDB API (needs Node.js and a .env file).
cd /d "%~dp0"
if not exist node_modules (
  echo Installing packages...
  call npm install
)
if not exist .env (
  echo.
  echo No .env file yet: copy .env.example to .env and fill in MONGODB_URI, ADMIN_PASSWORD and ADMIN_SECRET.
  echo.
)
start "" http://localhost:8080
node dev-server.js
