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

  it('explains the manual home-screen install path when no browser prompt is available', async () => {
    render(<MemoryRouter><DownloadPage /></MemoryRouter>);
    expect((await screen.findAllByText(/Chrome or Edge/i)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Android APK\/AAB and Windows\/macOS\/Linux desktop installer build pipelines are configured/i)).toBeInTheDocument();
    expect(screen.getByText(/native binaries are not publicly released yet/i)).toBeInTheDocument();
  });
});
