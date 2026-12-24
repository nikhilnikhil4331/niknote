import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Globe2,
  Laptop,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AppDock } from '@/components/AppDock';
import { BrandLockup } from '@/components/brand/BrandMark';
import { canGoBack } from '@/components/mobile/MobileBack';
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
  { id: 'ios', label: 'iPhone & iPad', detail: 'Add to Home Screen', icon: Globe2 },
];

const androidApk = 'https://github.com/nikhilnikhil4331/niknote/releases/download/v1.2.0/niknote-v1.2.0.apk';
const androidRelease = 'https://github.com/nikhilnikhil4331/niknote/releases/tag/v1.2.0';

export default function DownloadPage() {
  const navigate = useNavigate();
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

  const goBack = () => {
    if (canGoBack()) navigate(-1);
    else navigate('/home');
  };

  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      // Manual Chrome/Edge steps remain available if the browser prompt fails.
    } finally {
      setInstallPrompt(null);
    }
  };

  const selectedPlatform = platform === 'other' ? 'windows' : platform;
  const platformGuidance = {
    windows: {
      eyebrow: 'Windows · Chrome or Edge',
      title: 'Install NikNote on Windows',
      intro: 'Install NikNote from Chrome or Edge as its own app window. The browser install adds a Start-menu app; you can also create a desktop shortcut.',
      steps: [
        { title: 'Open the app', detail: 'Launch NikNote in Chrome or Microsoft Edge.' },
        { title: 'Install NikNote', detail: 'Use the install icon in the address bar or choose Install from the browser menu.' },
        { title: 'Add a desktop shortcut', detail: 'Pin NikNote from Start or use Chrome Apps → Create shortcuts → Desktop.' },
      ],
    },
    android: {
      eyebrow: 'Android · Official APK',
      title: 'Download the Android app',
      intro: 'Get the official NikNote APK from our GitHub release. You can also use NikNote in your browser.',
      steps: [
        { title: 'Download the APK', detail: 'Use the official release button on this page.' },
        { title: 'Open the file', detail: 'Allow your browser as an install source if Android asks.' },
        { title: 'Finish setup', detail: 'Tap Install, then open NikNote from your app list.' },
      ],
    },
    ios: {
      eyebrow: 'iPhone & iPad · Safari',
      title: 'Add NikNote to your Home Screen',
      intro: 'Use Safari’s built-in Add to Home Screen option for a clean, app-like NikNote experience.',
      steps: [
        { title: 'Open Safari', detail: 'Visit NikNote in Safari on your iPhone or iPad.' },
        { title: 'Tap Share', detail: 'Choose “Add to Home Screen” from the Share menu.' },
        { title: 'Add NikNote', detail: 'Tap Add, then launch it from your Home Screen.' },
      ],
    },
    other: {
      eyebrow: 'Web · Any device',
      title: 'Use NikNote in your browser',
      intro: 'NikNote works in a modern browser. Choose your device for the right install steps.',
      steps: [
        { title: 'Open NikNote', detail: 'Use a current version of Chrome, Edge, or Safari.' },
        { title: 'Install or add it', detail: 'Use Install app or Add to Home Screen in your browser.' },
        { title: 'Pick up where you left off', detail: 'Sign in and continue on any of your devices.' },
      ],
    },
  }[selectedPlatform];

  const choosePlatform = (nextPlatform: Platform) => setPlatform(nextPlatform);

  return (
    <div className="nks-site min-h-[100dvh]" data-nks-theme={appearance.theme === 'dark' ? 'dark' : 'light'} style={{ background: 'var(--nks-bg)', color: 'var(--nks-text)' }}>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-3 sm:px-7 sm:pb-20 sm:pt-5">
        <header className="flex min-h-[58px] items-center justify-between gap-3 border-b pb-3 sm:pb-4" style={{ borderColor: 'var(--nks-border-strong)' }}>
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back to NikNote"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm font-bold transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ color: 'var(--nks-text)' }}
          >
            <ArrowLeft size={19} strokeWidth={2.4} aria-hidden="true" />
            <span>Back to NikNote</span>
          </button>
          <div className="flex items-center gap-4 sm:gap-6">
            <Link to="/home" aria-label="NikNote home" className="inline-flex items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              <BrandLockup size={28} />
            </Link>
            <Link to="/home" className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-extrabold transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: 'var(--nks-text)' }}>
              Home <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </header>

        <section aria-labelledby="download-title" className="grid items-center gap-5 pb-7 pt-7 sm:gap-7 sm:pb-9 sm:pt-10 lg:grid-cols-[1.18fr_.82fr] lg:gap-10 lg:pt-12">
          <div>
            <div className="inline-flex -rotate-1 items-center gap-2 rounded-full border-2 px-3 py-1.5 text-[11px] font-black uppercase tracking-[.12em]" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-marker)', color: 'var(--nks-text)' }}>
              <Sparkles size={14} aria-hidden="true" /> Download NikNote
            </div>
            <h1 id="download-title" className="mt-4 max-w-2xl text-[2.8rem] font-black leading-[.98] tracking-[-.045em] sm:text-6xl lg:text-[4.35rem]" style={{ color: 'var(--nks-text)', fontFamily: 'var(--nks-font-display)' }}>
              Take NikNote<br /><span style={{ color: 'var(--nks-text-blue)' }}>with you.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base font-medium leading-relaxed sm:text-lg" style={{ color: 'var(--nks-text-body)' }}>
              Install NikNote Paper Studio on the device you use every day. Choose a platform below and follow the quick setup steps.
            </p>
          </div>
          <div className="relative mx-auto flex w-full max-w-[330px] items-center justify-center lg:max-w-[390px]" aria-label="NikNote brand artwork">
            <span aria-hidden="true" className="absolute right-4 top-4 h-16 w-16 rotate-6 rounded-full" style={{ background: 'var(--nks-light-yellow)' }} />
            <img src="/brand/niknote-mark.svg" alt="" className="relative z-10 aspect-square w-full object-contain drop-shadow-[5px_7px_0_rgba(16,12,10,0.12)]" width="512" height="512" />
            <span aria-hidden="true" className="absolute bottom-7 left-5 h-7 w-7 -rotate-12 rounded-md" style={{ background: 'var(--nks-light-coral)' }} />
          </div>
        </section>

        <section id="platform-install" aria-labelledby="platform-title" className="scroll-mt-5">
          <div className="mb-4 sm:mb-5">
            <h2 id="platform-title" className="text-2xl font-black tracking-tight sm:text-3xl" style={{ color: 'var(--nks-text)', fontFamily: 'var(--nks-font-display)' }}>Choose your platform</h2>
            <p className="mt-1 text-sm font-medium" style={{ color: 'var(--nks-text-muted)' }}>Pick a device to see the right download and setup steps.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Choose your device">
            {platformChoices.map(({ id, label, detail, icon: Icon }) => {
              const active = selectedPlatform === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => choosePlatform(id)}
                  aria-pressed={active}
                  className="group flex min-h-[90px] items-center gap-3 rounded-[18px] border-2 p-3.5 text-left transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-4"
                  style={{ borderColor: active ? 'var(--nks-text-blue)' : 'var(--nks-border-strong)', background: active ? 'var(--nks-light-blue)' : 'var(--nks-surface)', color: 'var(--nks-text)', boxShadow: active ? '0 3px 0 var(--nks-text-blue)' : 'var(--nks-shadow-sm)' }}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border-2" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-bg)', color: 'var(--nks-text-blue)' }}><Icon size={24} strokeWidth={2.2} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-black">{label}</span>
                    <span className="mt-0.5 block text-xs font-semibold" style={{ color: 'var(--nks-text-muted)' }}>{detail}</span>
                  </span>
                  {active ? <Check size={18} className="shrink-0" style={{ color: 'var(--nks-text-blue)' }} aria-label="Selected" /> : <ChevronRight size={17} className="shrink-0 opacity-60" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <article className="mt-4 overflow-hidden rounded-[22px] border-2" style={{ borderColor: 'var(--nks-border-strong)', background: 'var(--nks-surface)', boxShadow: 'var(--nks-shadow-md)' }} aria-live="polite">
            <div className="grid gap-5 p-4 sm:p-5 md:grid-cols-[.95fr_1.05fr] md:gap-6 md:p-6 lg:gap-8 lg:p-7">
              <div className="flex min-w-0 flex-col">
                <div className="inline-flex w-fit items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-black uppercase tracking-[.1em]" style={{ borderColor: 'var(--nks-border-strong)', background: 'var(--nks-bg-sunken)', color: 'var(--nks-text)' }}>
                  {selectedPlatform === 'android' ? <Smartphone size={14} /> : selectedPlatform === 'ios' ? <Globe2 size={14} /> : <Laptop size={14} />}
                  {platformGuidance.eyebrow}
                </div>
                <h3 className="mt-3 text-2xl font-black leading-tight tracking-tight sm:text-[1.75rem]" style={{ color: 'var(--nks-text)', fontFamily: 'var(--nks-font-display)' }}>{platformGuidance.title}</h3>
                <p className="mt-2 text-sm font-medium leading-relaxed" style={{ color: 'var(--nks-text-body)' }}>{platformGuidance.intro}</p>

                {selectedPlatform === 'windows' && (
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {installPrompt ? (
                      <button onClick={install} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 px-4 text-sm font-black transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-none" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-action)', color: 'var(--nks-action-ink)', boxShadow: '0 3px 0 var(--nks-text)' }}>
                        <ArrowDownToLine size={17} aria-hidden="true" /> Install NikNote
                      </button>
                    ) : installed ? (
                      <span className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 px-4 text-sm font-black" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-light-blue)', color: 'var(--nks-text-blue)' }}><Check size={17} /> NikNote is installed</span>
                    ) : (
                      <Link to="/home" className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 px-4 text-sm font-black transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-none" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-action)', color: 'var(--nks-action-ink)', boxShadow: '0 3px 0 var(--nks-text)' }}>
                        <Globe2 size={17} aria-hidden="true" /> Open NikNote in Chrome
                      </Link>
                    )}
                  </div>
                )}
                {selectedPlatform === 'android' && (
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <a href={androidApk} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 px-4 text-sm font-black transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-none" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-action)', color: 'var(--nks-action-ink)', boxShadow: '0 3px 0 var(--nks-text)' }}>
                      <ArrowDownToLine size={17} aria-hidden="true" /> Download Android APK
                    </a>
                    <a href={androidRelease} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-bold underline underline-offset-4" style={{ color: 'var(--nks-text-blue)' }}>Release details <ArrowUpRight size={14} /></a>
                  </div>
                )}
                {selectedPlatform === 'ios' && (
                  <Link to="/home" className="mt-4 inline-flex min-h-12 w-fit items-center justify-center gap-2 rounded-xl border-2 px-4 text-sm font-black" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-action)', color: 'var(--nks-action-ink)', boxShadow: '0 3px 0 var(--nks-text)' }}>
                    <Globe2 size={17} aria-hidden="true" /> Open NikNote in Safari <ArrowUpRight size={15} />
                  </Link>
                )}
                {selectedPlatform === 'windows' && (
                  <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--nks-text-muted)' }}>Opens NikNote in Chrome or Edge. No download file needed.</p>
                )}
                {selectedPlatform === 'android' && (
                  <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--nks-text-muted)' }}>Official release · Android APK · 1.2.0</p>
                )}
              </div>

              <div className="rounded-[16px] border-2 p-4 sm:p-5" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-bg-sunken)' }}>
                <div className="flex items-center gap-2 text-base font-black" style={{ color: 'var(--nks-text)' }}><Zap size={18} style={{ color: 'var(--nks-text-blue)' }} /> Quick steps</div>
                <ol className="mt-3 divide-y" style={{ borderColor: 'var(--nks-border)' }}>
                  {platformGuidance.steps.map((step, index) => (
                    <li key={step.title} className="flex gap-3 py-3 first:pt-1 last:pb-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border-2 text-sm font-black" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-surface)', color: 'var(--nks-text-blue)' }}>{index + 1}</span>
                      <span className="min-w-0"><span className="block text-sm font-extrabold" style={{ color: 'var(--nks-text)' }}>{step.title}</span><span className="mt-0.5 block text-xs font-medium leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>{step.detail}</span></span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            {selectedPlatform === 'windows' && (
              <div className="flex items-start gap-3 border-t-2 px-4 py-3 sm:px-6" style={{ borderColor: 'var(--nks-border)', background: 'var(--nks-light-yellow)' }}>
                <CircleHelp size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--nks-text)' }} aria-hidden="true" />
                <p className="text-xs font-medium leading-relaxed sm:text-sm" style={{ color: 'var(--nks-text-body)' }}>
                  <strong style={{ color: 'var(--nks-text)' }}>Windows:</strong> A standalone .exe installer is not published yet. Chrome/Edge can install NikNote as an app and create a desktop shortcut. The always-on-top quick-note widget requires the separate native desktop installer, which is not published yet.
                </p>
              </div>
            )}
          </article>
        </section>

        <section className="mt-4 grid gap-3 md:grid-cols-2" aria-label="More install options">
          <div className="flex items-start gap-3 rounded-[18px] border-2 p-4" style={{ borderColor: 'var(--nks-border-strong)', background: 'var(--nks-surface)' }}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-light-blue)', color: 'var(--nks-text-blue)' }}><Laptop size={21} aria-hidden="true" /></span>
            <div className="min-w-0"><h3 className="text-sm font-black" style={{ color: 'var(--nks-text)' }}>Windows browser install</h3><p className="mt-1 text-xs font-medium leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>No .exe available. Install NikNote from Chrome or Edge using the address-bar icon or browser menu.</p><button type="button" onClick={() => choosePlatform('windows')} className="mt-1 inline-flex items-center gap-1 text-xs font-extrabold underline underline-offset-2" style={{ color: 'var(--nks-text-blue)' }}>View Windows steps <ArrowRight size={13} aria-hidden="true" /></button></div>
          </div>
          <div className="flex items-start gap-3 rounded-[18px] border-2 p-4" style={{ borderColor: 'var(--nks-border-strong)', background: 'var(--nks-surface)' }}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2" style={{ borderColor: 'var(--nks-text)', background: 'var(--nks-light-coral)', color: 'var(--nks-text-coral)' }}><Globe2 size={21} aria-hidden="true" /></span>
            <div className="min-w-0"><h3 className="text-sm font-black" style={{ color: 'var(--nks-text)' }}>Safari on iPhone & iPad</h3><p className="mt-1 text-xs font-medium leading-relaxed" style={{ color: 'var(--nks-text-muted)' }}>Open NikNote in Safari, tap Share, then choose “Add to Home Screen”.</p><button type="button" onClick={() => choosePlatform('ios')} className="mt-1 inline-flex items-center gap-1 text-xs font-extrabold underline underline-offset-2" style={{ color: 'var(--nks-text-blue)' }}>View Safari steps <ArrowRight size={13} aria-hidden="true" /></button></div>
          </div>
        </section>

        <div className="mt-5 flex items-center justify-center gap-2 border-t pt-4 text-xs font-semibold" style={{ borderColor: 'var(--nks-border-strong)', color: 'var(--nks-text-muted)' }}>
          <ShieldCheck size={15} style={{ color: 'var(--nks-text-coral)' }} aria-hidden="true" /> Official links only <span aria-hidden="true">·</span> Made for clear thinking
        </div>
        <div className="mt-2 flex justify-center md:hidden">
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
