package com.lawhati.studio.plugins;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 0.2.61: Hilal pressed the phone back button in the print window
// and the app exited to the phone. Without the Capacitor App
// plugin nothing intercepts Android back, so the activity simply
// finishes and the WebView popstate handler never fires. This
// plugin registers an OnBackPressedCallback and forwards the
// press to JS, which closes the open window/notice first and
// only calls exitApp() when nothing is open.
@CapacitorPlugin(name = "LawhatiBack")
public class LawhatiBackPlugin extends Plugin {
    @Override
    public void load() {
        getActivity().getOnBackPressedDispatcher().addCallback(
            getActivity(),
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    notifyListeners("backButton", new JSObject());
                }
            }
        );
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        getActivity().finish();
        call.resolve();
    }
}
