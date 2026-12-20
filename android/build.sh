#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
export PATH="${ANDROID_HOME:?}/build-tools/34.0.0:$PATH"
A="$ANDROID_HOME/platforms/android-34/android.jar"
D=$(mktemp -d)
mkdir "$D/classes"
javac --release 8 -classpath "$A" -d "$D/classes" android/Main.java
d8 --min-api 24 --lib "$A" --output "$D" "$D"/classes/io/github/levenhagem/rkapp/*.class
aapt package -f -M android/AndroidManifest.xml -S android/res -A site -I "$A" -F "$D/app.apk"
(cd "$D" && zip -q app.apk classes.dex)
zipalign -f 4 "$D/app.apk" "$D/aligned.apk"
apksigner sign --ks "${RK_KEYSTORE:?}" --out "$D/RK.apk" "$D/aligned.apk"
apksigner verify "$D/RK.apk"
echo "$D/RK.apk"
