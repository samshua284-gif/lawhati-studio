package com.lawhati.studio.plugins;

import android.content.Context;
import android.os.PowerManager;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "EnhancementWakeLock")
public class EnhancementWakeLockPlugin extends Plugin {
    private static final long MAX_HOLD_MILLIS = 2L * 60L * 60L * 1000L;
    private PowerManager.WakeLock wakeLock;

    @PluginMethod
    public synchronized void acquire(PluginCall call) {
        try {
            PowerManager manager = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            if (manager == null) {
                call.reject("خدمة إدارة طاقة Android غير متاحة.");
                return;
            }
            if (wakeLock == null) {
                wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LawhatiStudio:ImageEnhancement");
                wakeLock.setReferenceCounted(false);
            }
            if (!wakeLock.isHeld()) {
                // Keep the CPU running while the display is off; timeout is a safety net.
                wakeLock.acquire(MAX_HOLD_MILLIS);
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("تعذر إبقاء المعالج نشطاً أثناء التحسين.", error);
        }
    }

    @PluginMethod
    public synchronized void release(PluginCall call) {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("تعذر تحرير قفل الطاقة.", error);
        }
    }
}
