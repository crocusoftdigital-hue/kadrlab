#!/bin/zsh
# KadrLab-ı lokal şəbəkədə işə salır (iki klik). Dayandırmaq: Ctrl + C və ya pəncərəni bağla.
cd "$(dirname "$0")"
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh" >/dev/null 2>&1
[ -f "$HOME/.zshrc" ] && source "$HOME/.zshrc" >/dev/null 2>&1
PORT=${PORT:-8080}
( sleep 1.5; open "http://localhost:$PORT" ) &
if command -v node >/dev/null 2>&1; then
  node server.mjs
else
  echo "Node tapılmadı, python3 ilə işə salıram..."
  echo "Telefonda: http://$(ipconfig getifaddr en0):$PORT"
  python3 -m http.server $PORT --bind 0.0.0.0
fi
