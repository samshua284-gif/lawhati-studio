// 0.5.4: Android WebView navigator.onLine can stay true in airplane
// mode, so the native LawhatiNetwork status wins when present.
// The web fallback remains for browsers without the plugin.
export function resolveOnline({ nativeStatus = null, navigatorOnline = true } = {}) {
  if (nativeStatus && typeof nativeStatus.connected === 'boolean') {
    return nativeStatus.connected && !nativeStatus.airplaneMode;
  }
  return !!navigatorOnline;
}

