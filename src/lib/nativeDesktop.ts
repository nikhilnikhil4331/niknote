export interface NikNoteTauriGlobal {
  core?: {
    invoke<T = void>(command: string, args?: Record<string, unknown>): Promise<T>;
  };
}

declare global {
  interface Window {
    __TAURI__?: NikNoteTauriGlobal;
    __NIKNOTE_WIDGET_WINDOW__?: boolean;
  }
}

export function isNikNoteDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI__?.core);
}

export function isDesktopWidgetWindow(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__NIKNOTE_WIDGET_WINDOW__);
}

export async function openDesktopQuickWidget(): Promise<void> {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) throw new Error('The desktop widget is available in the NikNote desktop app.');
  await invoke('open_desktop_widget');
}

export async function closeDesktopQuickWidget(): Promise<void> {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return;
  await invoke('close_desktop_widget');
}

export async function focusNikNoteMainWindow(): Promise<void> {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return;
  await invoke('focus_main_window');
}
