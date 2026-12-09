#!/usr/bin/env bash
# Arma la app de Android (desde la versión 1.2.3) con Capacitor: genera el proyecto, pone los iconos y la
# pantalla de inicio de NOXARA, la versión de package.json, y compila el APK.
# Uso (en GitHub Actions, con Java y el SDK de Android): bash scripts/android.sh
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(node -p "require('./package.json').version")
IFS=. read -r MAJOR MINOR PATCH <<< "$VERSION"
CODE=$((MAJOR * 10000 + MINOR * 100 + PATCH))

# Versión 1.2.4: marca en el navegador de la app con su versión y su «cascarón» (ANDROID_SHELL de
# src/config/android.ts), para que la web sepa si hace falta descargar una APK nueva.
SHELL_NUMBER=$(sed -nE 's/^export const ANDROID_SHELL = ([0-9]+);/\1/p' src/config/android.ts)
[ -n "$SHELL_NUMBER" ] || { echo "No se encontró ANDROID_SHELL"; exit 1; }
node -e "
const fs = require('fs');
const config = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
config.android = { ...config.android, appendUserAgent: 'NoxaraAndroid/$VERSION NoxaraShell/$SHELL_NUMBER' };
fs.writeFileSync('capacitor.config.json', JSON.stringify(config, null, 2));
"

rm -rf android
npx cap add android
RES=android/app/src/main/res

# Iconos: el icono «maskable» de la web en cada densidad (ic_launcher y ic_launcher_round).
rm -rf "$RES/mipmap-anydpi-v26"
for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  DENSITY=${pair%%:*}
  SIZE=${pair##*:}
  convert public/marca/icono-maskable-512.png -resize "${SIZE}x${SIZE}" "$RES/mipmap-$DENSITY/ic_launcher.png"
  cp "$RES/mipmap-$DENSITY/ic_launcher.png" "$RES/mipmap-$DENSITY/ic_launcher_round.png"
  rm -f "$RES/mipmap-$DENSITY/ic_launcher_foreground.png"
done

# Pantalla de inicio: el logo sobre negro.
convert -size 1080x1920 xc:black \( public/marca/icono-512.png -resize 360x360 \) -gravity center -composite /tmp/splash.png
for file in $(find "$RES" -name 'splash.png'); do
  SIZE=$(identify -format '%wx%h' "$file")
  convert /tmp/splash.png -resize "$SIZE^" -gravity center -extent "$SIZE" "$file"
done

# Versión visible en Android.
sed -i -E "s/versionCode [0-9]+/versionCode $CODE/; s/versionName \"[^\"]+\"/versionName \"$VERSION\"/" android/app/build.gradle

npx cap sync android
cd android
chmod +x gradlew
./gradlew assembleDebug --no-daemon
cp app/build/outputs/apk/debug/app-debug.apk ../NOXARA-STUDIO.apk
echo "APK listo: NOXARA-STUDIO.apk ($VERSION, código $CODE)"
