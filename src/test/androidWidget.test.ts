import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('Android home-screen quick actions widget', () => {
  it('is registered as a resizeable home-screen widget in the native manifest', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    const provider = read('android/app/src/main/res/xml/niknote_widget_info.xml');
    expect(manifest).toContain('.NikNoteWidgetProvider');
    expect(manifest).toContain('@xml/niknote_widget_info');
    expect(provider).toContain('android:widgetCategory="home_screen"');
    expect(provider).toContain('android:resizeMode="horizontal|vertical"');
  });

  it('provides accessible note and focus shortcuts that route into the native app', () => {
    const layout = read('android/app/src/main/res/layout/niknote_widget.xml');
    const provider = read('android/app/src/main/java/online/niknote/app/NikNoteWidgetProvider.java');
    const activity = read('android/app/src/main/java/online/niknote/app/MainActivity.java');
    const app = read('src/App.tsx');
    expect(layout).toContain('android:contentDescription="Create a new note"');
    expect(layout).toContain('android:contentDescription="Open the focus timer"');
    expect(provider).toContain('"new-note"');
    expect(provider).toContain('"focus"');
    expect(activity).toContain('niknote.widget.action');
    expect(activity).toContain('niknote:widget-action');
    expect(app).toContain("navigate('/editor/new')");
    expect(app).toContain("navigate('/focus')");
  });
});
