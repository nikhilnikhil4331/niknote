import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, Check, Laptop, Smartphone, Globe2, ExternalLink, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> };

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export default function DownloadPage() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<'ios' | 'desktop' | 'android'>('desktop');

  useEffect(() => {
    const ua = navigator.userAgent;
    setPlatform(/iPad|iPhone|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop');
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

  const canInstallHere = Boolean(installPrompt);
  const instruction = platform === 'ios'
    ? 'In Safari, tap Share, then Add to Home Screen.'
    : platform === 'android'
      ? 'In Chrome, open the browser menu and choose Install app or Add to Home screen.'
      : 'In Chrome or Edge, use the install icon in the address bar, or choose Install NikNote from the browser menu.';

  return (
    <main className="min-h-[100dvh] bg-background px-4 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link to="/home" className="mb-10 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft size={16} /> Back to NikNote
        </Link>

        <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
          <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.1fr_.9fr] lg:items-center lg:p-14">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary">
                <ArrowDownToLine size={14} /> NikNote for every screen
              </div>
              <h1 className="max-w-xl text-4xl font-black tracking-tight sm:text-5xl">Your day, notes, and goals — together.</h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
                Install NikNote as a fast, app-like workspace for notes, routines, focus, and money. Your browser installs the same secure NikNote app you use on the web; sign in to keep supported data in sync across devices.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                {canInstallHere ? (
                  <button onClick={install} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-bold text-primary-foreground shadow-sm hover:opacity-90">
                    <ArrowDownToLine size={18} /> Install NikNote
                  </button>
                ) : installed ? (
                  <span className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-500/10 px-5 font-bold text-emerald-700"><Check size={18} /> NikNote is installed</span>
                ) : (
                  <a href="/home" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-bold text-primary-foreground shadow-sm hover:opacity-90">
                    <Globe2 size={18} /> Open NikNote
                  </a>
                )}
                <a href="/manifest.json" target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-border px-4 font-semibold hover:bg-muted">
                  App details <ExternalLink size={15} />
                </a>
              </div>
              {!canInstallHere && !installed && <p className="mt-3 max-w-lg text-sm text-muted-foreground">{instruction}</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: Laptop, title: 'Desktop workspace', text: 'Install from Chrome or Edge on Windows, macOS, or Linux. Runs in its own window and can be pinned to your taskbar or dock.' },
                { icon: Smartphone, title: 'Phone & tablet', text: 'Install from your browser on Android. On iPhone and iPad, use Safari’s Add to Home Screen action.' },
                { icon: WifiOff, title: 'Works offline', text: 'The app shell and saved local workspace remain available when you are offline; cloud features sync again when connectivity returns.' },
                { icon: Check, title: 'Always current', text: 'The installable web app updates securely from NikNote, without separate installers or a second account.' },
              ].map(({ icon: Icon, title, text }) => (
                <article key={title} className="rounded-2xl border border-border bg-background p-4 sm:p-5">
                  <Icon className="mb-3 text-primary" size={20} aria-hidden="true" />
                  <h2 className="font-bold">{title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </article>
              ))}
            </div>
          </div>
          <div className="border-t border-border bg-muted/30 px-6 py-5 text-sm text-muted-foreground sm:px-10">
            Install the PWA today. Android APK/AAB and Windows/macOS/Linux desktop installer build pipelines are configured, but native binaries are not publicly released yet. Signed releases require the project owner’s platform certificates; no third-party download mirrors are used.
          </div>
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
          <span>Windows</span><span>macOS</span><span>Linux</span><span>Android</span><span>iPhone & iPad</span>
        </div>
      </div>
    </main>
  );
}
