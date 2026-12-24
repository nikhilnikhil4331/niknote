import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DesktopQuickWidget from '@/pages/DesktopQuickWidget';
import type { NikNoteTauriGlobal } from '@/lib/nativeDesktop';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const NOTE_KEY = 'niknote.desktop.quick-widget.note.v1';
const originalTauri = window.__TAURI__;

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.__TAURI__ = originalTauri;
});

describe('NikNote desktop quick-note widget', () => {
  it('autosaves the sticky note locally on the PC', async () => {
    render(<DesktopQuickWidget />);
    fireEvent.change(screen.getByRole('textbox', { name: /keep a thought in sight/i }), {
      target: { value: 'Review tomorrow’s plan' },
    });

    await waitFor(() => expect(window.localStorage.getItem(NOTE_KEY)).toBe('Review tomorrow’s plan'));
    expect(screen.getByText(/saved on this pc/i)).toBeInTheDocument();
  });

  it('closes the floating window through the native desktop bridge', () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    window.__TAURI__ = { core: { invoke } } as NikNoteTauriGlobal;
    render(<DesktopQuickWidget />);
    fireEvent.click(screen.getByRole('button', { name: /close desktop widget/i }));
    expect(invoke).toHaveBeenCalledWith('close_desktop_widget');
  });

  it('ships the widget as an always-on-top window and installs a branded desktop shortcut', () => {
    const main = fs.readFileSync(path.join(ROOT, 'src-tauri/src/main.rs'), 'utf8');
    const tauri = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri/tauri.conf.json'), 'utf8'));
    const installer = fs.readFileSync(path.join(ROOT, 'src-tauri/nsis-hooks.nsh'), 'utf8');
    const shell = fs.readFileSync(path.join(ROOT, 'src/components/desktop/DesktopShell.tsx'), 'utf8');

    expect(main).toContain('.always_on_top(true)');
    expect(main).toContain('.skip_taskbar(true)');
    expect(main).toContain('open_desktop_widget');
    expect(tauri.app.withGlobalTauri).toBe(true);
    expect(tauri.app.windows[0].label).toBe('main');
    expect(tauri.bundle.windows.nsis.installerHooks).toBe('nsis-hooks.nsh');
    expect(installer).toContain('$DESKTOP\\NikNote.lnk');
    expect(shell).toContain('Open always-on-top desktop quick note');
  });

  it('keeps the published Android APK link until a safe newer release exists', () => {
    const page = fs.readFileSync(path.join(ROOT, 'src/pages/Download.tsx'), 'utf8');
    const gradle = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/android-release.yml'), 'utf8');
    expect(page).toContain('niknote-v1.2.0.apk');
    expect(gradle).toContain('?: "1.2.1"');
    expect(gradle).toContain('?: "10201"');
    expect(workflow).toContain('Require a stable signing key for published releases');
    expect(workflow).toContain('Verify update signer matches the currently published APK');
    expect(workflow).toContain('currently released v1.2.0 APK');
  });
});
