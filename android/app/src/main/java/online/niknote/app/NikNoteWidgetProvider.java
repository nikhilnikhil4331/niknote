package online.niknote.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public final class NikNoteWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.niknote_widget);
            views.setOnClickPendingIntent(R.id.widget_new_note, actionIntent(context, widgetId, "new-note", 1));
            views.setOnClickPendingIntent(R.id.widget_focus, actionIntent(context, widgetId, "focus", 2));
            manager.updateAppWidget(widgetId, views);
        }
    }

    private PendingIntent actionIntent(Context context, int widgetId, String action, int slot) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(context.getPackageName() + ".WIDGET." + action);
        intent.putExtra("niknote.widget.action", action);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            context,
            widgetId * 10 + slot,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
