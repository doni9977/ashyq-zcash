#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo "Нужен Node.js 24 LTS: https://nodejs.org"; open https://nodejs.org; read -p "Enter для выхода"; exit 1; fi
echo "Node $(node -v)"
if ! node -e 'const [a,b,c]=process.versions.node.split(".").map(Number);process.exit((a===22&&(b>23||b===23&&c>=4))||(a===24&&(b>22||b===22&&c>=1))||a>=26?0:1)'; then
  echo "⚠️  Нужен Node.js 24 LTS (или 22.23.4+) — в старых версиях уязвимость. Скачай: https://nodejs.org"
fi
[ -d node_modules ] || npm install || { read -p "npm install упал. Enter для выхода"; exit 1; }
[ -f private/public.json ] || npm run setup || { read -p "setup упал. Enter для выхода"; exit 1; }
( sleep 4; open http://localhost:3000 ) &
npm start
