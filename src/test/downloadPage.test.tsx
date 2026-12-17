import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DownloadPage from '@/pages/Download';

afterEach(() => cleanup());

describe('NikNote install page', () => {
  it('uses the browser install flow when the platform offers it', async () => {
    render(<MemoryRouter><DownloadPage /></MemoryRouter>);
    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: typeof prompt;
      userChoice: Promise<{ outcome: 'accepted'; platform: string }>;
    };
    event.prompt = prompt;
    event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    fireEvent(window, event);

    const installButton = await screen.findByRole('button', { name: /install niknote/i });
    fireEvent.click(installButton);
    await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
    expect(await screen.findByText(/niknote is installed/i)).toBeInTheDocument();
  });

  it('offers the official Android APK and accurately labels platforms without native installers', async () => {
    render(<MemoryRouter><DownloadPage /></MemoryRouter>);
    expect((await screen.findAllByText(/Chrome or Edge/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /download android apk/i })).toHaveAttribute(
      'href',
      'https://github.com/nikhilnikhil4331/niknote/releases/download/v1.2.0/niknote-v1.2.0.apk',
    );
    expect(screen.getByText(/Windows, macOS and Linux native installer packages are not publicly released yet/i)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Track' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /official v1\.2\.0 release/i })).toHaveAttribute(
      'href',
      'https://github.com/nikhilnikhil4331/niknote/releases/tag/v1.2.0',
    );
  });
});
