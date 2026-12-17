import { useEffect, useState } from 'react';
import {
  ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, ChevronRight, CircleHelp,
  Globe2, Laptop, ShieldCheck, Smartphone, Sparkles, Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppDock } from '@/components/AppDock';
import { useMobileAppearance } from '@/components/mobile/useMobileAppearance';
import '@/styles/niknote-site.css';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};
type Platform = 'windows' | 'android' | 'ios' | 'other';

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIPad || /iPhone|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows/i.test(ua)) return 'windows';
  return 'other';
}

const platformChoices: { id: Platform; label: string; detail: string; icon: typeof Laptop }[] = [
  { id: 'windows', label: 'Windows', detail: 'Install from Chrome or Edge', icon: Laptop },
  { id: 'android', label: 'Android', detail: 'Official APK available', icon: Smartphone },
  { id: 'ios', label: 'iPhone & iPad', detail: 'Add from Safari', icon: Globe2 },
];

export default function DownloadPage() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<Platform>('windows');
  const { appearance } = useMobileAppearance();

  useEffect(() => {
    const detected = detectPlatform();
    setPlatform(detected === 'other' ? 'windows' : detected);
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
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      // Keep the manual Chrome/Edge install instructions available as a fallback.
    } finally {
      setInstallPrompt(null);
    }
  };

  const selectedPlatform = platform === 'other' ? 'windows' : platform;
  const platformGuidance = {
    windows: {
      eyebrow: 'Windows · Chrome or Edge',
      title: 'Install NikNote on Windows',
      intro: 'Get the app-like experience from your browser. It opens in its own window and lives in your Start menu—no separate .exe download needed.',
      steps: ['Open NikNote in Chrome or Microsoft Edge.', 'Choose the install icon in the address bar, or open the browser menu and select “Install NikNote”.', 'Confirm Install. Launch it later from Start or your taskbar.'],
    },
    android: {
      eyebrow: 'Android · Official APK',
      title: 'Download the Android app',
      intro: 'Install the official NikNote APK from our GitHub release. The browser version is also available if you prefer not to install an APK.',
      steps: ['Download the APK using the button below.', 'Open the downloaded file and approve your browser as an install source if Android asks.', 'Tap Install, then open NikNote from your app list.'],
    },
    ios: {
      eyebrow: 'iPhone & iPad · Safari',
      title: 'Add NikNote to your Home Screen',
      intro: 'On iPhone and iPad, use Safari’s built-in Add to Home Screen option for a clean, app-like experience.',
      steps: ['Open NikNote in Safari.', 'Tap Share, then choose “Add to Home Screen”.', 'Tap Add. Find NikNote on your Home Screen.'],
    },
    other: {
      eyebrow: 'Web · Any device',
      title: 'Use NikNote in your browser',
      intro: 'NikNote works in a modern browser. On desktop, Chrome and Edge can install it as an app; on mobile, add it to your Home Screen.',
      steps: ['Open NikNote in a supported browser.', 'Use the browser’s Install app or Add to Home Screen option.', 'Sign in and pick up where you left off.'],
    },
  }[selectedPlatform];

  return (
    <div className="nks-site min-h-[100dvh]" data-nks-theme={appearance.theme === 'dark' ? 'dark' : 'light'} style={{ background: 'var(--nks-bg)', color: 'var(--nks-text)' }}>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-7 sm:pb-20 sm:pt-7">
        <header className="mb-5 flex items-center justify-between gap-3 sm:mb-7">
          <Link to="/home" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: 'var(--nks-text-muted)' }}>
            <ArrowLeft size={17} aria-hidden="true" /> Back to NikNote
          </Link>
          <Link to="/home" className="text-sm font-extrabold tracking-tight" style={{ color: 'var(--nks-text)' }}>NikNote<span style={{ color: 'var(--nks-text-coral)' }}>.</span></Link>
        </header>

        <section aria-labelledby="download-title" className="relative isolate overflow-hidden rounded-[30px] border shadow-xl" style={{ borderColor: 'var(--nks-border)', boxShadow: 'var(--nks-shadow-lg)' }}>
          <div className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(ellipse at 88% 0%, rgba(88, 146, 255, .35), transparent 38%), linear-gradient(125deg, #101923 0%, #172638 55%, #1d3150 100%)' }} />
          <div className="grid items-center gap-8 px-5 py-8 text-white sm:px-9 sm:py-10 lg:grid-cols-[1.1fr_.9fr] lg:gap-10 lg:px-14 lg:py-14">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-extrabold tracking-[.15em] text-blue-100">
                <Sparkles size={14} aria-hidden="true" /> GET NIKNOTE
              </div>
              <h1 id="download-title" className="max-w-xl text-[2.55rem] font-black leading-[1.02] tracking-tight sm:text-5xl lg:text-[3.65rem]" style={{ fontFamily: 'var(--nks-font-display)' }}>
                Your notes. Your device. Your flow.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-blue-50/85 sm:text-lg">
                Install NikNote where you work and study. Choose your device for the right download or setup steps.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href="#platform-install" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-extrabold text-slate-950 transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  <ArrowDownToLine size={17} aria-hidden="true" /> Choose your device
                </a>
                <Link to="/home" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 text-sm font-bold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Open NikNote <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-blue-100/90">
                <span className="inline-flex items-center gap-1.5"><Check size={14} /> Secure official links</span>
                <span className="inline-flex items-center gap-1.5"><Zap size={14} /> Fast setup</span>
                <span className="inline-flex items-center gap-1.5"><Globe2 size={14} /> Works across devices</span>
              </div>
            </div>

            <div className="mx-auto w-full max-w-md rounded-[24px] border border-white/15 bg-slate-950/35 p-4 shadow-2xl backdrop-blur sm:p-5" aria-label="NikNote app preview">
              <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300/90" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-200/90" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-300/90" />
                <span className="ml-auto text-[10px] font-semibold tracking-wide text-blue-100/65">NIKNOTE WORKSPACE</span>
              </div>
              <div className="grid grid-cols-[1fr_1.2fr] gap-3 pt-4">
                <div className="space-y-2 rounded-2xl bg-white/[.07] p-3">
                  <div className="h-2 w-16 rounded-full bg-blue-200/60" />
                  <div className="h-2 w-20 rounded-full bg-white/20" />
                  <div className="h-2 w-14 rounded-full bg-white/20" />
                  <div className="mt-5 rounded-xl border border-white/10 bg-white/[.06] p-2.5">
                    <div className="h-2 w-10 rounded-full bg-amber-200/70" />
                    <div className="mt-2 h-2 w-full rounded-full bg-white/15" />
                    <div className="mt-1.5 h-2 w-3/4 rounded-full bg-white/15" />
                  </div>
                </div>
                <div className="rounded-2xl bg-white p-3.5 text-slate-900">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-extrabold uppercase tracking-[.12em] text-blue-600">Today’s notes</span>
                    <span className="h-5 w-5 rounded-full bg-blue-50" />
                  </div>
                  <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50 p-3">
                    <div className="h-2 w-20 rounded-full bg-slate-800/70" />
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-300" />
                    <div className="mt-1.5 h-1.5 w-4/5 rounded-full bg-slate-200" />
                    <div className="mt-3 inline-flex rounded-full bg-blue-100 px-2 py-1 text-[8px] font-bold text-blue-700">Study plan</div>
                  </div>
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2">
                    <span className="h-5 w-5 rounded-lg bg-emerald-100" />
                    <span className="h-1.5 w-20 rounded-full bg-slate-300" />
                    <Check className="ml-auto text-emerald-600" size={13} />
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/[.06] px-3 py-2.5 text-[10px] text-blue-100/80">
                <span>One calm space for your day</span><span className="font-bold text-emerald-200">READY TO INSTALL</span>
              </div>
            </div>
          </div>
        </section>

        <section id="platform-install" aria-labelledby="platform-title" className="mt-8 scroll-mt-5 sm:mt-10">
          <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[.15em]" style={{ color: 'var(--nks-text-blue)' }}>Pick your platform</p>
              <h2 id="platform-title" className="mt-1 text-2xl font-black tracking-tight sm:text-3xl" style={{ color: 'var(--nks-text)', fontFamily: 'var(--nks-font-display)' }}>Choose how to get NikNote</h2>
            </div>
            <p className="text-sm" style={{ color: 'var(--nks-text-muted)' }}>Selected for you: <strong style={{ color: 'var(--nks-text)' }}>{platformChoices.find((choice) => choice.id === selectedPlatform)?.label ?? 'Web'}</strong></p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Choose your device">
            {platformChoices.map(({ id, label, detail, icon: Icon }) => {
              const active = selectedPlatform === id;
              return (
                <button key={id} type="button" onClick={() => setPlatform(id)} aria-pressed={active}
                  className="flex min-h-[82px] items-center gap-3 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{ borderColor: active ? 'var(--nks-text-blue)' : 'var(--nks-border)', background: active ? 'var(--nks-light-blue)' : 'var(--nks-surface)', color: 'var(--nks-text)' }}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: active ? 'var(--nks-surface)' : 'var(--nks-bg-sunken)', color: 'var(--nks-text-blue)' }}><Icon size={21} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold">{label}</span><span className="mt-0.5 block text-xs" style={{ color: 'var(--nks-text-muted)' }}>{detail}</span></span>
                  {active && <Check size={17} className="shrink-0" style={{ color: 'var(--nks-text-blue)' }} aria-label="Selected" />}
                </button>
              );
            })}
          </div>

          <article className="mt-4 overflow-hidden rounded-[26px] border" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-surface)', boxShadow: 'var(--nks-shadow-md)' }} aria-live="polite">
            <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_.9fr] lg:gap-10 lg:p-9">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[.12em]" style={{ background: 'var(--nks-bg-sunken)', color: 'var(--nks-text-blue)' }}>
                  {selectedPlatform === 'android' ? <Smartphone size={14} /> : selectedPlatform === 'ios' ? <Globe2 size={14} /> : <Laptop size={14} />}
                  {platformGuidance.eyebrow}
                </div>
                <h3 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl" style={{ color: 'var(--nks-text)', fontFamily: 'var(--nks-font-display)' }}>{platformGuidance.title}</h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed sm:text-base" style={{ color: 'var(--nks-text-muted)' }}>{platformGuidance.intro}</p>

                {selectedPlatform === 'windows' && (
                  <div className="mt-5 flex flex-wrap gap-3">
                    {installPrompt ? (
                      <button onClick={install} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}>
                        <ArrowDownToLine size={17} aria-hidden="true" /> Install on Windows
                      </button>
                    ) : installed ? (
                      <span className="inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-sm font-extrabold" style={{ background: 'var(--nks-light-blue)', color: 'var(--nks-text-blue)' }}><Check size={17} /> NikNote is installed</span>
                    ) : (
                      <Link to="/home" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition hover:brightness-95" style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}>
                        <Globe2 size={17} aria-hidden="true" /> Open NikNote to install
                      </Link>
                    )}
                    <a href="https://www.niknote.online/home" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition hover:bg-black/5" style={{ borderColor: 'var(--nks-border-strong)', color: 'var(--nks-text)' }}>
                      Open in browser <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  </div>
                )}
                {selectedPlatform === 'android' && (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <a href="https://github.com/nikhilnikhil4331/niknote/releases/download/v1.2.0/niknote-v1.2.0.apk" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}>
                      <ArrowDownToLine size={17} aria-hidden="true" /> Download Android APK
                    </a>
                    <a href="https://github.com/nikhilnikhil4331/niknote/releases/tag/v1.2.0" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-bold underline underline-offset-4" style={{ color: 'var(--nks-text-blue)' }}>Release details <ArrowUpRight size={14} /></a>
                  </div>
                )}
                {selectedPlatform === 'ios' && (
                  <Link to="/home" className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold" style={{ background: 'var(--nks-action)', color: 'var(--nks-action-ink)' }}>
                    <Globe2 size={17} aria-hidden="true" /> Open NikNote in Safari <ArrowUpRight size={15} />
                  </Link>
                )}
              </div>

              <div className="rounded-2xl p-4 sm:p-5" style={{ background: 'var(--nks-bg-sunken)' }}>
                <div className="flex items-center gap-2 text-sm font-extrabold" style={{ color: 'var(--nks-text)' }}><Zap size={17} style={{ color: 'var(--nks-text-blue)' }} /> Quick setup</div>
                <ol className="mt-4 space-y-3">
                  {platformGuidance.steps.map((step, index) => (
                    <li key={step} className="flex gap-3 text-sm leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold" style={{ background: 'var(--nks-surface)', color: 'var(--nks-text-blue)' }}>{index + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            {selectedPlatform === 'windows' && (
              <div className="flex items-start gap-3 border-t px-5 py-4 sm:px-7" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-bg)' }}>
                <CircleHelp size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--nks-text-blue)' }} aria-hidden="true" />
                <p className="text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--nks-text-muted)' }}>
                  <strong style={{ color: 'var(--nks-text)' }}>Windows download:</strong> A standalone .exe installer is not published yet. The browser install above adds the complete NikNote web app to Windows; use Chrome or Edge and visit this page over the internet to install it.
                </p>
              </div>
            )}
          </article>
        </section>

        <section className="mt-5 grid gap-3 sm:grid-cols-2" aria-label="Download information">
          <div className="flex items-start gap-3 rounded-2xl border p-4" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-surface)' }}>
            <ShieldCheck size={19} className="mt-0.5 shrink-0" style={{ color: 'var(--nks-text-coral)' }} aria-hidden="true" />
            <div><h3 className="text-sm font-extrabold" style={{ color: 'var(--nks-text)' }}>Official downloads only</h3><p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>The Android APK links directly to NikNote’s official GitHub release. Windows installs from niknote.online in your browser.</p></div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border p-4" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-surface)' }}>
            <Globe2 size={19} className="mt-0.5 shrink-0" style={{ color: 'var(--nks-text-blue)' }} aria-hidden="true" />
            <div><h3 className="text-sm font-extrabold" style={{ color: 'var(--nks-text)' }}>Mac, Linux and other devices</h3><p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>Open NikNote in Chrome or Edge on desktop, or use the browser’s Add to Home Screen option on mobile.</p></div>
          </div>
        </section>

        <div className="mt-6 flex justify-center">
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
