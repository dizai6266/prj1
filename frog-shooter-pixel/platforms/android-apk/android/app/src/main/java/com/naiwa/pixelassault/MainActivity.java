package com.naiwa.pixelassault;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final long EXIT_DOUBLE_BACK_WINDOW_MS = 2000L;
    private long lastBackPressedMs = 0L;
    private Toast exitToast = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        if (window != null) {
            int darkBg = Color.parseColor("#0E0C16");
            window.setStatusBarColor(darkBg);
            window.setNavigationBarColor(darkBg);
        }

        // Attach native amplitude-controlled haptics bridge for crisp graded tactile feedback
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.addJavascriptInterface(new NativeHapticsBridge(this), "NaiwaNative");
        }

        // Smart Back handling: first ask GameApp to close modals or pause battle;
        // ONLY on root Lobby require two consecutive back swipes / presses within 2 seconds to exit!
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = (MainActivity.this.bridge != null) ? MainActivity.this.bridge.getWebView() : null;
                if (webView != null) {
                    webView.evaluateJavascript(
                        "(function(){return window.__naiwaHandleBack ? window.__naiwaHandleBack() : false;})()",
                        value -> {
                            if ("true".equals(value)) {
                                triggerNativeOneShot(10, 58);
                                return;
                            }
                            handleRootLobbyDoubleBackExit();
                        }
                    );
                } else {
                    handleRootLobbyDoubleBackExit();
                }
            }
        });
    }

    private void handleRootLobbyDoubleBackExit() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressedMs < EXIT_DOUBLE_BACK_WINDOW_MS) {
            if (exitToast != null) {
                exitToast.cancel();
            }
            finish();
        } else {
            lastBackPressedMs = now;
            triggerNativeOneShot(14, 72);
            if (exitToast != null) {
                exitToast.cancel();
            }
            exitToast = Toast.makeText(
                MainActivity.this,
                "再滑一次退出《鼠鼠开炮》",
                Toast.LENGTH_SHORT
            );
            exitToast.show();
        }
    }

    private Vibrator resolveVibrator() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                return vm != null ? vm.getDefaultVibrator() : null;
            }
            return (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void triggerNativeOneShot(int durationMs, int amplitude) {
        try {
            Vibrator v = resolveVibrator();
            if (v == null || !v.hasVibrator()) return;
            int safeMs = Math.max(4, Math.min(180, durationMs));
            int safeAmp = Math.max(1, Math.min(255, amplitude));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(safeMs, safeAmp));
            } else {
                v.vibrate(safeMs);
            }
        } catch (Exception ignored) {
        }
    }

    private void triggerNativeHeavyBurst() {
        try {
            Vibrator v = resolveVibrator();
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                long[] timings = new long[] { 0L, 28L, 22L, 52L };
                int[] amps = new int[] { 0, 215, 0, 255 };
                v.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
            } else {
                v.vibrate(new long[] { 0L, 28L, 22L, 52L }, -1);
            }
        } catch (Exception ignored) {
        }
    }

    private final class NativeHapticsBridge {
        private final MainActivity host;

        NativeHapticsBridge(MainActivity host) {
            this.host = host;
        }

        @JavascriptInterface
        public void haptic(int durationMs, int amplitude) {
            host.triggerNativeOneShot(durationMs, amplitude);
        }

        @JavascriptInterface
        public void hapticHeavy() {
            host.triggerNativeHeavyBurst();
        }

        @JavascriptInterface
        public boolean copyText(String text) {
            try {
                ClipboardManager cm = (ClipboardManager) host.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) return false;
                cm.setPrimaryClip(ClipData.newPlainText("shushu_save", text != null ? text : ""));
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String readClipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) host.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null || !cm.hasPrimaryClip()) return "";
                ClipData clip = cm.getPrimaryClip();
                if (clip == null || clip.getItemCount() <= 0) return "";
                CharSequence cs = clip.getItemAt(0).coerceToText(host);
                return cs != null ? cs.toString() : "";
            } catch (Exception ignored) {
                return "";
            }
        }
    }
}
