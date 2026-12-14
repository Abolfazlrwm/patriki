package io.github.abolfazlrwm.patriki;

import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Bundled Capacitor window only. Rust implements the same pinned TLS/WebSocket transport as desktop. */
@CapacitorPlugin(name = "PatrikiLan", permissions = {
    @Permission(alias = "lan", strings = {"android.permission.ACCESS_LOCAL_NETWORK"})
})
public final class LanPlugin extends Plugin {
    private final ThreadPoolExecutor worker = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(64));
    private WifiManager.MulticastLock multicast;
    private volatile boolean loaded;
    private volatile boolean destroyed;
    // Accessed only on the activity thread. Never prompt from polling or retry loops.
    private boolean askingPermission;
    private String advertisingOwner;
    private static native String exchange(String request);
    private static native void shutdown();

    @PluginMethod
    public void request(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Uri origin = Uri.parse(String.valueOf(getBridge().getWebView().getUrl()));
            if (!"https".equals(origin.getScheme()) || !"localhost".equals(origin.getHost()) || origin.getPort() != -1) {
                call.reject("lan.unavailable"); return;
            }
            JSObject command = call.getObject("command");
            if (command == null || destroyed) { call.reject("lan.command"); return; }
            String op = command.optString("op");
            // Closing an existing local socket must still work after permission revocation.
            boolean cleanup = op.equals("stop") || op.equals("drop");
            if (!cleanup && Build.VERSION.SDK_INT >= 37 && getPermissionState("lan") != PermissionState.GRANTED) {
                if (!op.equals("interfaces")) { call.reject("lan.permission"); return; }
                if (askingPermission) { call.reject("lan.busy"); return; }
                askingPermission = true;
                requestPermissionForAlias("lan", call, "localNetworkPermission");
                return;
            }
            dispatch(call);
        });
    }

    @PermissionCallback
    private void localNetworkPermission(PluginCall call) {
        askingPermission = false;
        if (getPermissionState("lan") != PermissionState.GRANTED) { call.reject("lan.permission"); return; }
        // Re-check the bundled origin when returning from a permission prompt.
        request(call);
    }

    private synchronized void acquireMulticast() {
        if (destroyed || multicast != null) return;
        WifiManager wifi = (WifiManager)getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifi != null) {
            multicast = wifi.createMulticastLock("patriki-local-discovery");
            multicast.setReferenceCounted(false);
            multicast.acquire();
        }
    }
    private synchronized void releaseMulticast() {
        if (multicast != null && multicast.isHeld()) multicast.release();
        multicast = null;
    }
    private void dispatch(PluginCall call) {
        JSObject command = call.getObject("command");
        if (command == null || destroyed) { call.reject("lan.command"); return; }
        try {
            worker.execute(() -> {
                String op = command.optString("op");
                try {
                    if (destroyed) { call.reject("lan.closed"); return; }
                    if (!loaded) { System.loadLibrary("patriki_lan"); loaded = true; }
                    if (op.equals("host") || op.equals("browse")) {
                        try { acquireMulticast(); }
                        catch (SecurityException | UnsupportedOperationException unavailable) {
                            // A multicast policy must not take down manual TCP admission.
                            releaseMulticast();
                            if (op.equals("browse")) { call.reject("lan.discovery"); return; }
                        }
                    }
                    JSObject reply = new JSObject(exchange(command.toString()));
                    if (destroyed) { shutdown(); call.reject("lan.closed"); return; }
                    if (reply.has("error")) { call.reject(reply.optString("error")); return; }
                    if (op.equals("host")) advertisingOwner = command.optString("owner");
                    if (op.equals("stop") && command.optString("owner").equals(advertisingOwner)) advertisingOwner = null;
                    call.resolve(reply);
                } catch (Exception | LinkageError error) { call.reject("lan.unavailable"); }
                finally { if (advertisingOwner == null || destroyed) releaseMulticast(); }
            });
        } catch (RejectedExecutionException error) { call.reject("lan.busy"); }
    }
    @Override protected void handleOnDestroy() {
        destroyed = true;
        worker.shutdownNow();
        if (loaded) shutdown();
        releaseMulticast();
        super.handleOnDestroy();
    }
}
