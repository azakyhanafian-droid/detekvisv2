@echo off
cd /d %~dp0

echo ==========================
echo  STARTING NEXTJS SERVER
echo ==========================

start cmd /k "npm run dev"

timeout /t 5

echo ==========================
echo  STARTING NGROK
echo ==========================

start cmd /k "npx ngrok http 3000"

echo ==========================
echo  DONE!
echo ==========================
pause