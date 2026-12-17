import { useEffect, useState } from 'react';
import {
  ArrowDownToLine, ArrowLeft, Check, ChevronRight, CircleHelp, Globe2,
  Laptop, ShieldCheck, Smartphone, WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppDock } from '@/components/AppDock';
import { useMobileAppearance } from '@/components/mobile/useMobileAppearance';
import '@/styles/niknote-site.css';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type Platform = 'ios' | 'desktop' | 'android';

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export default function DownloadPage() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<Platform>('desktop');
  const { appearance } = useMobileAppearance();

  useEffect(() => {
    const ua = navigator.userAgent;
    const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setPlatform(isIPad || /iPhone|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop');
    setInstalled(isStandalone());
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallPrompt(null);
  };

  const installGuidance = platform === 'ios'
    ? 'Open this page in Safari, tap Share, then choose Add to Home Screen.'
    : platform === 'android'
      ? 'For the app-like web version, open the browser menu and choose Install app. Or download the Android APK below.'
      : 'In Chrome or Edge, select the install icon in the address bar, or choose Install NikNote from the browser menu.';

  return (
    <div className="nks-site min-h-[100dvh]" data-nks-theme={appearance.theme === 'dark' ? 'dark' : 'light'} style={{ background: 'var(--nks-bg)', color: 'var(--nks-text)' }}>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-7 sm:pb-20 sm:pt-8">
        <header className="mb-8 flex items-center justify-between gap-3 sm:mb-12">
          <Link to="/home" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: 'var(--nks-text-muted)' }}>
            <ArrowLeft size={17} aria-hidden="true" /> Back to NikNote
          </Link>
          <Link to="/home" className="text-sm font-extrabold tracking-tight" style={{ color: 'var(--nks-text)' }}>NikNote<span style={{ color: 'var(--nks-text-coral)' }}>.</span></Link>
        </header>

        <section aria-labelledby="download-title" className="overflow-hidden rounded-[28px] border shadow-sm" style={{ background: 'var(--nks-surface)', borderColor: 'var(--nks-border)', boxShadow: 'var(--nks-shadow-md)' }}>
          <div className="grid gap-9 p-5 sm:p-9 lg:grid-cols-[1.05fr_.95fr] lg:gap-12 lg:p-14">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-bg-sunken)', color: 'var(--nks-text-blue)' }}>
                <ArrowDownToLine size={14} aria-hidden="true" /> DOWNLOAD & INSTALL
              </div>
              <h1 id="download-title" className="max-w-xl text-4xl font-black leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl" style={{ color: 'var(--nks-text)', fontFamily: 'var(--nks-font-display)' }}>
                NikNote, ready when you are.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg" style={{ color: 'var(--nks-text-body)' }}>
                Pick the version that fits your device. Get the official Android installer, or add NikNote to your home screen from a supported browser.
              </p>

              <div className="mt-7 flex flex-wrap gap-2" aria-label="Supported devices">
                {['Android', 'iPhone & iPad', 'Windows', 'Mac', 'Linux'].map((device) => (
                  <span key={device} className="rounded-full border px-3 py-1 text-xs font-semibold" style={{ borderColor: 'var(--nks-border)', color: 'var(--nks-text-muted)', background: 'var(--nks-bg)' }}>{device}</span>
                ))}
              </div>

              <article className="mt-8 rounded-3xl border p-5 sm:p-6" style={{ borderColor: 'var(--nks-border-strong)', background: 'linear-gradient(135deg, var(--nks-bg-sunken), var(--nks-surface-raised))' }} aria-labelledby="android-title">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'var(--nks-light-coral)', color: 'var(--nks-text-coral)' }}>
                    <Smartphone size={23} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[.14em]" style={{ color: 'var(--nks-text-coral)' }}>Official Android app · v1.2.0</p>
                    <h2 id="android-title" className="mt-1 text-xl font-extrabold" style={{ color: 'var(--nks-text)' }}>Download the APK</h2>
                    <p className="mt-1 text-sm" style={{ color: 'var(--nks-text-muted)' }}>Android installer · approximately 10.4 MB</p>
                  </div>
                </div>
                <a
                  href="https://github.com/nikhilnikhil4331/niknote/releases/download/v1.2.0/niknote-v1.2.0.apk"
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:w-auto"
                  style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}
                >
                  <ArrowDownToLine size={18} aria-hidden="true" /> Download Android APK
                </a>
                <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>
                  Android may ask you to allow installation from your browser. Get release details and the AAB from the <a className="font-bold underline underline-offset-2" style={{ color: 'var(--nks-text-blue)' }} href="https://github.com/nikhilnikhil4331/niknote/releases/tag/v1.2.0" target="_blank" rel="noreferrer">official v1.2.0 release</a>.
                </p>
              </article>
            </div>

            <div className="space-y-4">
              <article className="rounded-3xl border p-5 sm:p-6" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-bg)' }} aria-labelledby="web-install-title">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: 'var(--nks-light-blue)', color: 'var(--nks-text-blue)' }}><Globe2 size={21} aria-hidden="true" /></div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[.12em]" style={{ color: 'var(--nks-text-blue)' }}>Web app</p>
                    <h2 id="web-install-title" className="text-lg font-extrabold" style={{ color: 'var(--nks-text)' }}>Install from your browser</h2>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>{installGuidance}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {installPrompt ? (
                    <button onClick={install} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold" style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}><ArrowDownToLine size={17} /> Install NikNote</button>
                  ) : installed ? (
                    <span className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold" style={{ background: 'rgba(78,122,46,.12)', color: 'var(--nks-success)' }}><Check size={17} /> NikNote is installed</span>
                  ) : (
                    <Link to="/home" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold" style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}><Globe2 size={17} /> Open NikNote</Link>
                  )}
                  <a href="/manifest.json" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold" style={{ borderColor: 'var(--nks-border-strong)', color: 'var(--nks-text)' }}>App details <ChevronRight size={16} /></a>
                </div>
              </article>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { icon: Laptop, title: 'Desktop', text: 'Use Chrome or Edge to install the web app in its own window.' },
                  { icon: Smartphone, title: 'iPhone & iPad', text: 'Open NikNote in Safari, then use Share → Add to Home Screen.' },
                  { icon: WifiOff, title: 'Offline access', text: 'The app shell and locally saved work can remain available offline; cloud sync needs a connection.' },
                  { icon: ShieldCheck, title: 'Official downloads', text: 'The Android APK links directly to NikNote’s official GitHub release.' },
                ].map(({ icon: Icon, title, text }) => (
                  <article key={title} className="rounded-2xl border p-4" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-surface)' }}>
                    <Icon size={19} aria-hidden="true" style={{ color: 'var(--nks-text-coral)' }} />
                    <h3 className="mt-2 text-sm font-extrabold" style={{ color: 'var(--nks-text)' }}>{title}</h3>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>{text}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t px-5 py-5 sm:flex-row sm:items-start sm:px-9 lg:px-14" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-bg-sunken)' }}>
            <CircleHelp size={18} className="mt-0.5 shrink-0" aria-hidden="true" style={{ color: 'var(--nks-text-blue)' }} />
            <p className="text-sm leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>
              <strong style={{ color: 'var(--nks-text)' }}>About desktop downloads:</strong> Windows, macOS and Linux native installer packages are not publicly released yet. On those devices, install the web app from Chrome or Edge; no separate desktop installer is offered at this time.
            </p>
          </div>
        </section>

        <div className="mt-7 flex justify-center">
          <Link to="/home" className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold" style={{ color: 'var(--nks-text-blue)' }}>
            Open NikNote <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </main>
      <div className="h-20 md:hidden" aria-hidden="true" />
      <AppDock activeOverride="" />
    </div>
  );
}
