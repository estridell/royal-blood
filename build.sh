#!/bin/sh
# Makes the program, the board and the plugins in build/.
set -eu
cd "$(dirname "$0")"

blood pkg fetch
mkdir -p build/web/ui build/plugins

blood build board --emit cdylib --target wasm32-unknown-unknown -o build/web/board.wasm
cp -r board/web/. assets/icon.svg build/web/

# The JavaScript of `ui.web` needs two changes. The page uses the exports of the module, and
# the font is OpenMono.
cache=${BLOOD_PKG_CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/blood/v1/pkgs}
ui_web=$(grep -A 6 'name: "ui.web"' package.lock | sed -n 's/.*hash: "blake3:\(.*\)"/\1/p')
for name in abi editor host render trap window; do
    install -m 644 "$cache/$ui_web/js/$name.js" build/web/ui/
done
sed -i.bak 's/^    get dead() { return dead },$/    exports: e, handle, get dead() { return dead },/' build/web/ui/window.js
sed -i.bak 's/ui-monospace,/OpenMono,&/' build/web/ui/render.js
rm build/web/ui/*.bak
grep -q 'exports: e, handle' build/web/ui/window.js
grep -q 'OpenMono,ui-monospace' build/web/ui/render.js

blood build app.main -o build/royal-blood
blood build stockfish.main -o build/plugins/stockfish
blood build mcp_player.main -o build/royal-blood-mcp
cp plugins/random build/plugins/
