#!/usr/bin/env bash
set -euo pipefail

APP_JAVA_DIR="android/app/src/main/java/com/lawhati/studio"
PLUGIN_DIR="$APP_JAVA_DIR/plugins"
mkdir -p "$PLUGIN_DIR"
cp native/android/PublicMediaPlugin.java "$PLUGIN_DIR/PublicMediaPlugin.java"

cat > "$APP_JAVA_DIR/MainActivity.java" <<'JAVA'
package com.lawhati.studio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.lawhati.studio.plugins.PublicMediaPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PublicMediaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
JAVA

test -s "$PLUGIN_DIR/PublicMediaPlugin.java"
grep -q 'registerPlugin(PublicMediaPlugin.class)' "$APP_JAVA_DIR/MainActivity.java"
echo "Shared MediaStore photo saving plugin installed."
