#!/bin/sh
# Render every frame to out/<name>.png. Usage: ./render.sh [file.html ...]
cd "$(dirname "$0")" && mkdir -p out
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for f in ${@:-*.html}; do
  h=1350; grep -q 'frame story' "$f" && h=1920
  "$CHROME" --headless=new --hide-scrollbars --force-device-scale-factor=1 \
    --allow-file-access-from-files --virtual-time-budget=8000 \
    --window-size=1080,$h --screenshot="out/${f%.html}.png" "file://$PWD/$f" 2>/dev/null
  echo "out/${f%.html}.png"
done
