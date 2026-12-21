package com.lawhati.studio.plugins;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 0.5.4: Hilal enabled airplane mode and the header still said
// connected, because WebView navigator.onLine stayed true.
// Android's ConnectivityManager plus the airplane-mode setting
// are the honest source; JS falls back to navigator.onLine only
// when this plugin is absent (plain browser).
@CapacitorPlugin(name = "LawhatiNetwork")
public class LawhatiNetworkPlugin extends Plugin {
    private ConnectivityManager.NetworkCallback networkCallback;
    private BroadcastReceiver airplaneReceiver;

    private boolean airplaneMode() {
        try {
            return Settings.Global.getInt(
                getContext().getContentResolver(),
                Settings.Global.AIRPLANE_MODE_ON, 0) != 0;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean connected() {
        if (airplaneMode()) return false;
        try {
            ConnectivityManager cm = (ConnectivityManager)
                getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network network = cm.getActiveNetwork();
            if (network == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            return caps != null
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return false;
        }
    }

    private JSObject status() {
        JSObject result = new JSObject();
        result.put("connected", connected());
        result.put("airplaneMode", airplaneMode());
        return result;
    }

    private void emit() {
        notifyListeners("networkChange", status());
    }

    @Override
    public void load() {
        try {
            ConnectivityManager cm = (ConnectivityManager)
                getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                networkCallback = new ConnectivityManager.NetworkCallback() {
                    @Override public void onAvailable(Network network) { emit(); }
                    @Override public void onLost(Network network) { emit(); }
                    @Override public void onCapabilitiesChanged(
                            Network network, NetworkCapabilities caps) { emit(); }
                };
                cm.registerNetworkCallback(
                    new NetworkRequest.Builder()
                        .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                        .build(),
                    networkCallback);
            }
        } catch (Exception ignored) {
            // getStatus still answers honestly on demand.
        }
        try {
            airplaneReceiver = new BroadcastReceiver() {
                @Override public void onReceive(Context context, Intent intent) {
                    emit();
                }
            };
            getContext().registerReceiver(
                airplaneReceiver,
                new IntentFilter(Intent.ACTION_AIRPLANE_MODE_CHANGED));
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @Override
    protected void handleOnDestroy() {
        try {
            ConnectivityManager cm = (ConnectivityManager)
                getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null && networkCallback != null) {
                cm.unregisterNetworkCallback(networkCallback);
            }
        } catch (Exception ignored) {
        }
        try {
            if (airplaneReceiver != null) {
                getContext().unregisterReceiver(airplaneReceiver);
            }
        } catch (Exception ignored) {
        }
        super.handleOnDestroy();
    }
}
