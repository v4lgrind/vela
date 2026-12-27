package cloud.valgrind.vela;

import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "SafeArea";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeVideoPlugin.class);
        registerPlugin(DownloadPlugin.class);
        registerPlugin(CastPlugin.class);
        registerPlugin(NativeAudioPlugin.class);
        registerPlugin(CastAudioPlugin.class);
        registerPlugin(AirPlayPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(AppLocalePlugin.class);
        registerPlugin(DeviceKindPlugin.class);
        registerPlugin(ServerDiscoveryPlugin.class);
        super.onCreate(savedInstanceState);
        makeRoomForKeyboard();
        // The page sets its own width on a television (see usePlatform.ts); a WebView ignores it otherwise.
        if (DeviceKindPluginKt.isTelevision(this)) {
            getBridge().getWebView().getSettings().setUseWideViewPort(true);
            getBridge().getWebView().getSettings().setLoadWithOverviewMode(true);
        }
    }

    /** Android 15+ draws the app behind the keyboard; a WebView before 140 does not move its page for it. */
    private void makeRoomForKeyboard() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        PackageInfo webView = WebView.getCurrentWebViewPackage();
        if (webView == null || Integer.parseInt(webView.versionName.split("\\.")[0]) >= 140) return;
        View page = (View) getBridge().getWebView().getParent();
        ViewCompat.setOnApplyWindowInsetsListener(page, (view, insets) -> {
            view.setPadding(0, 0, 0, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        Log.d(TAG, "onWindowFocusChanged hasFocus=" + hasFocus);
        if (hasFocus) {
            // Post with a small delay so the window has fully settled after
            // returning from NativePlayerActivity and any orientation change.
            getWindow().getDecorView().postDelayed(this::injectSafeAreaInsets, 100);
        }
    }

    /** Turning the screen moves the camera cutout and the bars, without any change of focus. */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        getWindow().getDecorView().postDelayed(this::injectSafeAreaInsets, 100);
    }

    private void injectSafeAreaInsets() {
        View decorView = getWindow().getDecorView();
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(decorView);
        if (insets == null) {
            Log.w(TAG, "injectSafeAreaInsets: insets null, retrying...");
            decorView.postDelayed(this::injectSafeAreaInsets, 100);
            return;
        }

        Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
        Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());

        float density = getResources().getDisplayMetrics().density;
        int top    = Math.max(bars.top,    cutout.top);
        int bottom = Math.max(bars.bottom, cutout.bottom);
        int left   = Math.max(bars.left,   cutout.left);
        int right  = Math.max(bars.right,  cutout.right);

        // Convert px → rounded dp (CSS px == dp on Android WebView)
        int topDp    = Math.round(top    / density);
        int bottomDp = Math.round(bottom / density);
        int leftDp   = Math.round(left   / density);
        int rightDp  = Math.round(right  / density);

        Log.d(TAG, "injectSafeAreaInsets px top=" + top + " bot=" + bottom +
            " left=" + left + " right=" + right +
            " | dp top=" + topDp + " bot=" + bottomDp +
            " left=" + leftDp + " right=" + rightDp);

        String js =
            "document.documentElement.style.setProperty('--sat','" + topDp + "px');" +
            "document.documentElement.style.setProperty('--sab','" + bottomDp + "px');" +
            "document.documentElement.style.setProperty('--sal','" + leftDp + "px');" +
            "document.documentElement.style.setProperty('--sar','" + rightDp + "px');" +
            "console.log('[SafeArea][native] sat=" + topDp + "px sab=" + bottomDp + "px sal=" + leftDp + "px sar=" + rightDp + "px');";

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(js, null)
            );
        } else {
            Log.w(TAG, "injectSafeAreaInsets: bridge/webview null");
        }
    }
}
