#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gradlePath = join(root, 'android/app/build.gradle');
if (!existsSync(gradlePath)) {
  throw new Error('android/app/build.gradle is missing; run `npx cap add android` first.');
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(pkg.version || '');
if (!match) throw new Error(`Unsupported package version: ${pkg.version}`);
const versionCode = Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3]);
if (versionCode < 2) throw new Error(`versionCode must be above the old debug build: ${versionCode}`);

let gradle = readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${pkg.version}"`);

const signingBlock = `
    signingConfigs {
        release {
            if (System.getenv("LAWHATI_KEYSTORE_PATH")) {
                storeFile file(System.getenv("LAWHATI_KEYSTORE_PATH"))
                storePassword System.getenv("LAWHATI_KEYSTORE_PASSWORD")
                keyAlias System.getenv("LAWHATI_KEY_ALIAS")
                keyPassword System.getenv("LAWHATI_KEY_PASSWORD")
            }
        }
    }
`;

if (!gradle.includes('signingConfigs {')) {
  if (!gradle.includes('    buildTypes {')) throw new Error('buildTypes block not found in android/app/build.gradle');
  gradle = gradle.replace('    buildTypes {', `${signingBlock}    buildTypes {`);
}

if (!gradle.includes('LAWHATI_KEYSTORE_PATH') || !gradle.includes('signingConfig signingConfigs.release')) {
  // Attach the fixed release key only when the environment provides it.
  // Without secrets, CI still builds the debug APK exactly as before.
  gradle = gradle.replace(
    /(buildTypes\s*\{\s*release\s*\{)/,
    `$1\n            if (System.getenv("LAWHATI_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }`
  );
}

if (!gradle.includes(`versionCode ${versionCode}`) || !gradle.includes(`versionName "${pkg.version}"`)) {
  throw new Error('Failed to stamp Android version from package.json');
}
if (!gradle.includes('signingConfig signingConfigs.release')) {
  throw new Error('Failed to configure Android release signing');
}

writeFileSync(gradlePath, gradle);
console.log(`Android configured: versionName=${pkg.version} versionCode=${versionCode}; release signing ${process.env.LAWHATI_KEYSTORE_PATH ? 'enabled from environment' : 'not configured in this environment'}.`);
