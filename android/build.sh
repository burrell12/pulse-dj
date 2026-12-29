#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
B=${TOOLS:-$ANDROID_HOME/build-tools/35.0.0}
J=${PLATFORM:-$ANDROID_HOME/platforms/android-35/android.jar}
mkdir -p out/classes
"$B/aapt" package -f -M android/AndroidManifest.xml -S android/res -I "$J" -A dist -F out/app.apk
if [ -n "${ECJ:-}" ]; then
 java -jar "$ECJ" -1.8 -bootclasspath "$J" -d out/classes android/Main.java
else
 javac -source 8 -target 8 -bootclasspath "$J" -d out/classes android/Main.java
fi
"$B/d8" --min-api 28 --lib "$J" --output out out/classes/app/juder/pulsedj/*.class
(cd out && zip -q app.apk classes.dex)
"$B/zipalign" -f 4 out/app.apk out/aligned.apk
"$B/apksigner" sign --ks "$KEYSTORE" --ks-pass env:STOREPASS --out out/PulseDJ.apk out/aligned.apk
"$B/apksigner" verify --verbose out/PulseDJ.apk
