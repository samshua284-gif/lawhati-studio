#!/usr/bin/env bash
set -euo pipefail

APP_JAVA_DIR="android/app/src/main/java/com/lawhati/studio"
PLUGIN_DIR="$APP_JAVA_DIR/plugins"
mkdir -p "$PLUGIN_DIR"
cp native/android/PublicMediaPlugin.java "$PLUGIN_DIR/PublicMediaPlugin.java"
cp native/android/PublicMediaAlphaPlugin.java "$PLUGIN_DIR/PublicMediaAlphaPlugin.java"
cp native/android/PublicDownloadPlugin.java "$PLUGIN_DIR/PublicDownloadPlugin.java"
cp native/android/EnhancementWakeLockPlugin.java "$PLUGIN_DIR/EnhancementWakeLockPlugin.java"
cp native/android/NativeImageEnhancementPlugin.java "$PLUGIN_DIR/NativeImageEnhancementPlugin.java"
cp native/android/ImageEnhancementService.java "$PLUGIN_DIR/ImageEnhancementService.java"
cp native/android/LawhatiBackPlugin.java "$PLUGIN_DIR/LawhatiBackPlugin.java"

# Run ONNX inference in Android rather than in a backgrounded WebView.
grep -q 'onnxruntime-android' android/app/build.gradle || sed -i '/dependencies {/a\    implementation "com.microsoft.onnxruntime:onnxruntime-android:1.18.0"' android/app/build.gradle

MANIFEST="android/app/src/main/AndroidManifest.xml"
for permission in WAKE_LOCK FOREGROUND_SERVICE FOREGROUND_SERVICE_DATA_SYNC POST_NOTIFICATIONS; do
  grep -q "android.permission.$permission" "$MANIFEST" || sed -i "/<manifest/a\\    <uses-permission android:name=\\\"android.permission.$permission\\\" />" "$MANIFEST"
done

if ! grep -q 'ImageEnhancementService' "$MANIFEST"; then
  sed -i '/<\/application>/i\        <service android:name=".plugins.ImageEnhancementService" android:exported="false" android:stopWithTask="false" android:foregroundServiceType="dataSync" />' "$MANIFEST"
fi

cat > "$APP_JAVA_DIR/MainActivity.java" <<'JAVA'
package com.lawhati.studio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.lawhati.studio.plugins.PublicMediaPlugin;
import com.lawhati.studio.plugins.PublicMediaAlphaPlugin;
import com.lawhati.studio.plugins.PublicDownloadPlugin;
import com.lawhati.studio.plugins.EnhancementWakeLockPlugin;
import com.lawhati.studio.plugins.NativeImageEnhancementPlugin;
import com.lawhati.studio.plugins.LawhatiBackPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PublicMediaPlugin.class);
        registerPlugin(PublicMediaAlphaPlugin.class);
        registerPlugin(PublicDownloadPlugin.class);
        registerPlugin(EnhancementWakeLockPlugin.class);
        registerPlugin(NativeImageEnhancementPlugin.class);
        registerPlugin(LawhatiBackPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
JAVA

test -s "$PLUGIN_DIR/PublicMediaPlugin.java"
test -s "$PLUGIN_DIR/PublicMediaAlphaPlugin.java"
test -s "$PLUGIN_DIR/PublicDownloadPlugin.java"
test -s "$PLUGIN_DIR/EnhancementWakeLockPlugin.java"
test -s "$PLUGIN_DIR/NativeImageEnhancementPlugin.java"
test -s "$PLUGIN_DIR/ImageEnhancementService.java"
test -s "$PLUGIN_DIR/LawhatiBackPlugin.java"
grep -q "onnxruntime-android" android/app/build.gradle
grep -q "ImageEnhancementService" "$MANIFEST"
grep -q "registerPlugin(NativeImageEnhancementPlugin.class)" "$APP_JAVA_DIR/MainActivity.java"
grep -q 'android.permission.WAKE_LOCK' "$MANIFEST"
grep -q 'registerPlugin(PublicMediaPlugin.class)' "$APP_JAVA_DIR/MainActivity.java"
grep -q 'registerPlugin(PublicDownloadPlugin.class)' "$APP_JAVA_DIR/MainActivity.java"
echo "Shared MediaStore, native ONNX foreground enhancement, and wake-lock plugins installed."

# Stamp the package version and fixed release-signing config into the
# generated Android project. This runs in CI even before the workflow
# file itself can be updated to assembleRelease with signing secrets.
node scripts/configure-android-release.mjs
