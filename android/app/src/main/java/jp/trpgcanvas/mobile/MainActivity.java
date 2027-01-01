package jp.trpgcanvas.mobile;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(ScenarioFilesPlugin.class);
        super.onCreate(state);
        getWindow().setStatusBarColor(android.graphics.Color.WHITE);
        getWindow().setNavigationBarColor(android.graphics.Color.WHITE);
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        androidx.core.view.WindowInsetsControllerCompat bars = new androidx.core.view.WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(true);
        bars.setAppearanceLightNavigationBars(true);
        // Back closes the screen's topmost sheet first; the page says whether it had one.
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                androidx.activity.OnBackPressedCallback callback = this;
                getBridge().getWebView().evaluateJavascript("!!(window.trpgBack && window.trpgBack())", handled -> {
                    if ("true".equals(handled)) return;
                    callback.setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    callback.setEnabled(true);
                });
            }
        });
    }
}
