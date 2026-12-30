#!/usr/bin/env bash
# Erzeugt das Android-Projekt und passt es an (Icon, Mindest-Android-Version, Signatur).
# Aufruf: bash scripts/prepare-android.sh
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d android ] || npx cap add android

# App-Icon übernehmen
if [ -d android-res ]; then
  cp -r android-res/. android/app/src/main/res/
fi

# Mindestens Android 8 (API 26)
sed -i -E 's/minSdkVersion = [0-9]+/minSdkVersion = 26/' android/variables.gradle

# Planer im Teilen-Menü anbieten (Text aus WhatsApp und anderen Apps)
python3 - <<'PY'
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
if 'android.intent.action.SEND' not in s:
    i = s.index('</activity>')
    s = s[:i] + '''<intent-filter android:label="Termin im Planer">
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
            <intent-filter android:label="Ausgaben im Planer">
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
        ''' + s[i:]
    open(p, 'w', encoding='utf-8').write(s)
PY

# Versionsnummer aus package.json in die App schreiben
VERSION=$(node -p "require('./package.json').version")
CODE=$(node -p "const [a,b,c]=require('./package.json').version.split('.').map(Number);a*10000+b*100+c")
sed -i -E "s/versionCode [0-9]+/versionCode $CODE/; s/versionName \"[^\"]*\"/versionName \"$VERSION\"/" android/app/build.gradle

# Fester Signaturschlüssel (in der CI aus dem Secret, Pfad in PL_KEYSTORE).
# Ohne ihn erzeugt Gradle bei jedem Bau einen neuen Debug-Schlüssel, und Updates scheitern mit „Konflikt“.
if [ -n "${PL_KEYSTORE:-}" ] && [ -f "$PL_KEYSTORE" ] && ! grep -q "signingConfigs.planer" android/app/build.gradle; then
  cat >> android/app/build.gradle <<'GRADLE'

android {
    signingConfigs {
        planer {
            storeFile file(System.getenv("PL_KEYSTORE"))
            storePassword System.getenv("PL_STOREPASS") ?: "android"
            keyAlias System.getenv("PL_KEYALIAS") ?: "androiddebugkey"
            keyPassword System.getenv("PL_KEYPASS") ?: "android"
        }
    }
    buildTypes {
        debug { signingConfig signingConfigs.planer }
        release { signingConfig signingConfigs.planer }
    }
}
GRADLE
  echo "Signatur: fester Schlüssel aus $PL_KEYSTORE"
fi

npx cap sync android
