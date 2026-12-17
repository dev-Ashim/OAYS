@echo off
REM Starts a local web server so YouTube videos can play (they don't play from file://).
cd /d "%~dp0"
echo Opening http://localhost:8080 ...
echo Admin panel: http://localhost:8080/admin.html
start "" http://localhost:8080
python -m http.server 8080
