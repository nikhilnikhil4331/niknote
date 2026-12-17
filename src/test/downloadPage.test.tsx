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

  it('offers a real Windows browser install path and the official Android APK', async () => {
    render(<MemoryRouter><DownloadPage /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: /install niknote on windows/i })).toBeInTheDocument();
    expect(screen.getByText(/A standalone \.exe installer is not published yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open niknote in chrome/i })).toHaveAttribute('href', '/home');
    expect(screen.getByRole('button', { name: /go back to niknote/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Home/ })).toHaveAttribute('href', '/home');

    fireEvent.click(screen.getByRole('button', { name: /android official apk available/i }));
    expect(screen.getByRole('heading', { name: /download the android app/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /download android apk/i })).toHaveAttribute(
      'href',
      'https://github.com/nikhilnikhil4331/niknote/releases/download/v1.2.0/niknote-v1.2.0.apk',
    );
    expect(screen.getByRole('link', { name: /release details/i })).toHaveAttribute(
      'href',
      'https://github.com/nikhilnikhil4331/niknote/releases/tag/v1.2.0',
    );
    expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Track' })).toBeInTheDocument();
  });
});
