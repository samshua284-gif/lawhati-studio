package com.lawhati.studio.plugins;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Base64;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.OrtException;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.FloatBuffer;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class ImageEnhancementService extends Service {
    static final String ACTION_ENHANCE = "com.lawhati.studio.ENHANCE_IMAGE";
    static final String CHANNEL_ID = "lawhati_image_enhancement";
    static final int NOTIFICATION_ID = 7301;
    static final int TILE = 128, OVERLAP = 16, STRIDE = TILE - OVERLAP * 2;
    private static final Map<String, Task> TASKS = new HashMap<>();
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static OrtEnvironment environment;
    private static OrtSession session;

    interface Callback {
        void onProgress(int done, int total);
        void onSuccess(byte[] rgba);
        void onError(String message);
    }

    static final class Task {
        final byte[] rgba;
        final int width, height, outputWidth, outputHeight;
        final Callback callback;
        volatile boolean paused;
        volatile boolean cancelled;
        Task(byte[] rgba, int width, int height, int outputWidth, int outputHeight, Callback callback) {
            this.rgba = rgba; this.width = width; this.height = height;
            this.outputWidth = outputWidth; this.outputHeight = outputHeight; this.callback = callback;
        }
    }

    static synchronized void registerTask(String id, Task task) { TASKS.put(id, task); }
    private static volatile Task currentTask;

    // Pause/stop from the UI act on the one running task. The tile already
    // inside ONNX inference cannot be interrupted, but no further tile runs,
    // no progress is reported, and no result is delivered after cancel.
    static void setCurrentPaused(boolean paused) {
        Task task = currentTask;
        if (task == null) return;
        synchronized (task) { task.paused = paused; task.notifyAll(); }
    }
    static void cancelCurrent() {
        Task task = currentTask;
        if (task == null) return;
        synchronized (task) { task.cancelled = true; task.paused = false; task.notifyAll(); }
    }
    private static void awaitControl(Task task) throws Exception {
        synchronized (task) {
            while (task.paused && !task.cancelled) task.wait();
        }
        if (task.cancelled) throw new Exception("ENHANCEMENT_CANCELLED");
    }
    private static synchronized Task takeTask(String id) { return TASKS.remove(id); }

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL_ID, "تحسين الصور", NotificationManager.IMPORTANCE_LOW));
        }
    }

    private Notification buildNotification() {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        builder.setContentTitle("لوحتي – تحسين الصورة")
            .setContentText("جارٍ تحسين الصورة بالذكاء الاصطناعي…")
            .setSmallIcon(getApplicationInfo().icon == 0 ? android.R.drawable.ic_menu_gallery : getApplicationInfo().icon)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setProgress(0, 0, true);
        return builder.build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, buildNotification());
        }
        String id = intent == null ? null : intent.getStringExtra("taskId");
        Task task = id == null ? null : takeTask(id);
        if (task == null) { stopSelf(startId); return START_NOT_STICKY; }
        currentTask = task;
        EXECUTOR.execute(() -> runTask(task, startId));
        return START_NOT_STICKY;
    }

    private void runTask(Task task, int startId) {
        PowerManager.WakeLock lock = null;
        try {
            PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
            if (power != null) {
                lock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LawhatiStudio:NativeEnhancement");
                lock.acquire(2L * 60L * 60L * 1000L);
            }
            byte[] output = upscale(task);
            task.callback.onSuccess(output);
        } catch (Throwable error) {
            task.callback.onError(error.getMessage() == null ? error.toString() : error.getMessage());
        } finally {
            if (currentTask == task) currentTask = null;
            if (lock != null && lock.isHeld()) lock.release();
            stopForeground(true);
            stopSelf(startId);
        }
    }

    private static synchronized OrtSession getSession(ImageEnhancementService service) throws Exception {
        if (session == null) {
            if (environment == null) environment = OrtEnvironment.getEnvironment();
            ByteArrayOutputStream model = new ByteArrayOutputStream();
            try (InputStream input = service.getAssets().open("public/models/Real-ESRGAN-General-x4v3.onnx")) {
                byte[] buffer = new byte[32768]; int count;
                while ((count = input.read(buffer)) != -1) model.write(buffer, 0, count);
            }
            OrtSession.SessionOptions options = new OrtSession.SessionOptions();
            options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
            session = environment.createSession(model.toByteArray(), options);
            options.close();
        }
        return session;
    }

    private byte[] upscale(Task task) throws Exception {
        if (task.rgba.length != task.width * task.height * 4) throw new IllegalArgumentException("بيانات الصورة الواردة غير مكتملة.");
        if ((task.outputWidth + 3) / 4 != task.width || (task.outputHeight + 3) / 4 != task.height) throw new IllegalArgumentException("مقاس الصورة لا يطابق تكبير x4.");
        long outputBytes = (long) task.outputWidth * task.outputHeight * 4L;
        if (outputBytes <= 0 || outputBytes > 300L * 1024L * 1024L) throw new IllegalArgumentException("حجم الصورة الناتجة يتجاوز ذاكرة المعالجة الآمنة.");
        OrtSession activeSession = getSession(this);
        String inputName = activeSession.getInputNames().iterator().next();
        String outputName = activeSession.getOutputNames().iterator().next();
        int[] xs = starts(task.width), ys = starts(task.height);
        int total = xs.length * ys.length, done = 0;
        byte[] output = new byte[(int) outputBytes];
        int plane = TILE * TILE, outputPlane = plane * 16;
        float[] input = new float[plane * 3];

        for (int y0 : ys) for (int x0 : xs) {
            awaitControl(task);
            for (int y = 0; y < TILE; y++) {
                int sy = Math.min(task.height - 1, y0 + y);
                for (int x = 0; x < TILE; x++) {
                    int sx = Math.min(task.width - 1, x0 + x);
                    int src = (sy * task.width + sx) * 4, p = y * TILE + x;
                    input[p] = (task.rgba[src] & 255) / 255f;
                    input[plane + p] = (task.rgba[src + 1] & 255) / 255f;
                    input[2 * plane + p] = (task.rgba[src + 2] & 255) / 255f;
                }
            }
            try (OnnxTensor tensor = OnnxTensor.createTensor(environment, FloatBuffer.wrap(input), new long[]{1, 3, TILE, TILE});
                 OrtSession.Result result = activeSession.run(Collections.singletonMap(inputName, tensor))) {
                OnnxTensor out = (OnnxTensor) result.get(outputName).get();
                FloatBuffer values = out.getFloatBuffer();
                int left = x0 > 0 ? OVERLAP : 0, top = y0 > 0 ? OVERLAP : 0;
                int right = x0 + TILE < task.width ? OVERLAP : 0;
                int bottom = y0 + TILE < task.height ? OVERLAP : 0;
                int cropX = left * 4, cropY = top * 4;
                int copyW = Math.max(0, Math.min((TILE - left - right) * 4, task.outputWidth - (x0 + left) * 4));
                int copyH = Math.max(0, Math.min((TILE - top - bottom) * 4, task.outputHeight - (y0 + top) * 4));
                int dstX = (x0 + left) * 4, dstY = (y0 + top) * 4;
                for (int y = 0; y < copyH; y++) {
                    int outY = cropY + y, dstRow = ((dstY + y) * task.outputWidth + dstX) * 4;
                    for (int x = 0; x < copyW; x++) {
                        int p = outY * TILE * 4 + cropX + x, di = dstRow + x * 4;
                        output[di] = toByte(values.get(p));
                        output[di + 1] = toByte(values.get(outputPlane + p));
                        output[di + 2] = toByte(values.get(2 * outputPlane + p));
                        output[di + 3] = (byte) 255;
                    }
                }
            }
            awaitControl(task);
            done++;
            task.callback.onProgress(done, total);
        }
        return output;
    }

    private static byte toByte(float value) { return (byte) Math.max(0, Math.min(255, Math.round(value * 255f))); }
    private static int[] starts(int length) {
        int count = length <= TILE ? 1 : (int) Math.ceil((double) length / STRIDE);
        int[] values = new int[count];
        for (int i = 0; i < count; i++) values[i] = i * STRIDE;
        return values;
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
