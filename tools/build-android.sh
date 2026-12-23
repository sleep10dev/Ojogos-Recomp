#!/usr/bin/env bash
# Gera dist/OJogosReborn.apk — app WebView com o site embutido em assets/www.
set -euo pipefail

SDK="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}"
BT="$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1)"
BT="${BT%/}"
[ -x "$BT/aapt2.exe" ] || { echo "Android build-tools não encontrado em $SDK" >&2; exit 1; }
AJ="$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)"
[ -f "$AJ" ] || { echo "android.jar não encontrado em $SDK" >&2; exit 1; }

MIN_SDK=23
TARGET_SDK=36
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HERE="$ROOT/android"
OUT="$ROOT/dist"
APK_NAME="OJogosReborn.apk"

echo "> SDK: build-tools $(basename "$BT") · $(basename "$(dirname "$AJ")") · minSdk $MIN_SDK · targetSdk $TARGET_SDK"

echo "> copiando o site para assets/www"
WWW="$HERE/app/src/main/assets/www"
mkdir -p "$WWW"
# robocopy lida melhor com muitos arquivos no Windows (e não falha em diretórios grandes)
WWW_WIN="$(cygpath -w "$WWW")"
ITEMS="index.html 404.html manifest.webmanifest sw.js robots.txt jogo jogos busca favoritos recentes sobre assets data player"
for item in $ITEMS; do
  if [ -d "$ROOT/$item" ]; then
    robocopy.exe "$(cygpath -w "$ROOT/$item")" "$WWW_WIN\\$item" /MIR /NFL /NDL /NJH /NJS /NP >/dev/null || [ $? -le 7 ] || true
  else
    robocopy.exe "$(cygpath -w "$ROOT")" "$WWW_WIN" "$item" /NFL /NDL /NJH /NJS /NP >/dev/null || [ $? -le 7 ] || true
  fi
done
echo "  $(du -sh "$WWW" | cut -f1) embutidos ($(find "$WWW" -type f | wc -l) arquivos)"

cd "$HERE"
rm -rf build
mkdir -p build/gen build/classes build/dex build/res

echo "> aapt2 compile"
"$BT/aapt2.exe" compile --dir app/src/main/res -o build/res.zip

echo "> aapt2 link"
"$BT/aapt2.exe" link -o build/base.apk \
  -I "$AJ" \
  --manifest app/src/main/AndroidManifest.xml \
  -A app/src/main/assets \
  --java build/gen \
  --auto-add-overlay \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  build/res.zip

echo "> javac"
find app/src/main/java build/gen -name '*.java' > build/sources.txt
javac -nowarn -source 11 -target 11 -classpath "$AJ" -d build/classes @build/sources.txt 2>&1 | grep -v "^Note:" || true

echo "> d8"
"$BT/d8.bat" --lib "$AJ" --min-api "$MIN_SDK" --output build/dex $(find build/classes -name '*.class')

echo "> empacotando"
cp build/base.apk build/unsigned.apk
python - <<'PY'
import zipfile, shutil
shutil.copyfile('build/unsigned.apk', 'build/unsigned2.apk')
with zipfile.ZipFile('build/unsigned2.apk', 'a', zipfile.ZIP_DEFLATED) as z:
    z.write('build/dex/classes.dex', 'classes.dex')
shutil.move('build/unsigned2.apk', 'build/unsigned.apk')
PY

echo "> zipalign"
"$BT/zipalign.exe" -f 4 build/unsigned.apk build/aligned.apk

mkdir -p android-keys
if [ ! -f android-keys/ojogos.keystore ]; then
  keytool -genkeypair -v -keystore android-keys/ojogos.keystore -storepass ojogos -alias ojogos \
    -keypass ojogos -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=O Jogos Reborn, OU=Preservation, O=OJ, L=BR, S=BR, C=BR" >/dev/null 2>&1
fi

echo "> assinando"
mkdir -p "$OUT"
KS="$(cygpath -w "$HERE/android-keys/ojogos.keystore")"
IN="$(cygpath -w "$HERE/build/aligned.apk")"
OUTF="$(cygpath -w "$OUT/$APK_NAME")"
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass pass:ojogos --key-pass pass:ojogos \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUTF" "$IN"

"$BT/apksigner.bat" verify --print-certs "$OUTF" | head -3
ls -lh "$OUT/$APK_NAME"
