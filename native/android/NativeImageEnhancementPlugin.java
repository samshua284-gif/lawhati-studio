package com.lawhati.studio.plugins;

import android.content.Intent;
import android.os.Build;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.UUID;

@CapacitorPlugin(name = "NativeImageEnhancement")
public class NativeImageEnhancementPlugin extends Plugin {
    @PluginMethod
    public void setPaused(PluginCall call) {
        ImageEnhancementService.setCurrentPaused(Boolean.TRUE.equals(call.getBoolean("paused", false)));
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        ImageEnhancementService.cancelCurrent();
        call.resolve();
    }

    @PluginMethod
    public void enhance(PluginCall call) {
        try {
            String encoded = call.getString("rgbaBase64");
            int width = call.getInt("width", 0), height = call.getInt("height", 0);
            int outputWidth = call.getInt("outputWidth", 0), outputHeight = call.getInt("outputHeight", 0);
            if (encoded == null || width < 1 || height < 1 || (outputWidth + 3) / 4 != width || (outputHeight + 3) / 4 != height) {
                call.reject("أبعاد أو بيانات الصورة غير صالحة."); return;
            }
            byte[] rgba = Base64.decode(encoded, Base64.DEFAULT);
            if ((long) width * height * 4L != rgba.length) { call.reject("حجم بيانات الصورة لا يطابق أبعادها."); return; }
            String taskId = UUID.randomUUID().toString();
            call.setKeepAlive(true);
            ImageEnhancementService.registerTask(taskId, new ImageEnhancementService.Task(
                rgba, width, height, outputWidth, outputHeight, new ImageEnhancementService.Callback() {
                    @Override public void onProgress(int done, int total) {
                        JSObject event = new JSObject(); event.put("done", done); event.put("total", total);
                        notifyListeners("progress", event);
                    }
                    @Override public void onSuccess(byte[] result) {
                        JSObject response = new JSObject();
                        response.put("rgbaBase64", Base64.encodeToString(result, Base64.NO_WRAP));
                        call.setKeepAlive(false);
                        call.resolve(response);
                    }
                    @Override public void onError(String message) { call.setKeepAlive(false);
                        call.reject("تعذر التحسين الأصلي: " + message); }
                }));
            Intent intent = new Intent(getContext(), ImageEnhancementService.class);
            intent.setAction(ImageEnhancementService.ACTION_ENHANCE);
            intent.putExtra("taskId", taskId);
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(intent);
            else getContext().startService(intent);
        } catch (Exception error) {
            call.reject("تعذر بدء خدمة تحسين الصور في الخلفية.", error);
        }
    }
}
