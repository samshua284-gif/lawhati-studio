#!/usr/bin/env bash
set -euo pipefail

APP_JAVA_DIR="android/app/src/main/java/com/lawhati/studio"
PLUGIN_DIR="$APP_JAVA_DIR/plugins"
mkdir -p "$PLUGIN_DIR"
cp native/android/PublicMediaPlugin.java "$PLUGIN_DIR/PublicMediaPlugin.java"
cp native/android/EnhancementWakeLockPlugin.java "$PLUGIN_DIR/EnhancementWakeLockPlugin.java"

MANIFEST="android/app/src/main/AndroidManifest.xml"
grep -q 'android.permission.WAKE_LOCK' "$MANIFEST" || sed -i '/<manifest/a\    <uses-permission android:name="android.permission.WAKE_LOCK" />' "$MANIFEST"

cat > "$APP_JAVA_DIR/MainActivity.java" <<'JAVA'
package com.lawhati.studio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.lawhati.studio.plugins.PublicMediaPlugin;
import com.lawhati.studio.plugins.EnhancementWakeLockPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PublicMediaPlugin.class);
        registerPlugin(EnhancementWakeLockPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
JAVA

test -s "$PLUGIN_DIR/PublicMediaPlugin.java"
test -s "$PLUGIN_DIR/EnhancementWakeLockPlugin.java"
grep -q 'android.permission.WAKE_LOCK' "$MANIFEST"
grep -q 'registerPlugin(PublicMediaPlugin.class)' "$APP_JAVA_DIR/MainActivity.java"
echo "Shared MediaStore photo saving and enhancement wake-lock plugins installed."
