package online.niknote.app;

import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        dispatchWidgetAction(getIntent(), 16);
    }

    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchWidgetAction(intent, 16);
    }

    private void dispatchWidgetAction(android.content.Intent intent, int attemptsLeft) {
        if (intent == null) return;
        String action = intent.getStringExtra("niknote.widget.action");
        if (!("new-note".equals(action) || "focus".equals(action))) return;

        getWindow().getDecorView().postDelayed(() -> {
            Bridge bridge = getBridge();
            WebView webView = bridge == null ? null : bridge.getWebView();
            if (webView == null) {
                if (attemptsLeft > 0) dispatchWidgetAction(intent, attemptsLeft - 1);
                return;
            }
            String safeAction = JSONObject.quote(action);
            String script = "window.__NIKNOTE_PENDING_WIDGET_ACTION=" + safeAction + ";"
                + "window.dispatchEvent(new CustomEvent('niknote:widget-action',{detail:{action:" + safeAction + "}}));";
            webView.evaluateJavascript(script, null);
            intent.removeExtra("niknote.widget.action");
        }, 350);
    }
}
