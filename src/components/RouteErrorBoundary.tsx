// ============================================================
// RouteErrorBoundary — per-route crash recovery
//
// The whole app sits inside one big ErrorBoundary, so a crash in ANY lazy
// page (most commonly a failed chunk download on flaky mobile data) used to
// nuke the entire app to the "Kuch gadbad ho gayi" screen — users experienced
// this as "click Habit/Money and the app dies/stuck".
//
// This boundary sits right around <Routes>:
//  - Chunk/import load failure → shows "app update ho raha hai" and does a
//    fresh reload of the SAME page (bypassing stale HTML/cache) after a beat.
//  - Any other route crash → friendly retry UI for that page only; the rest
//    of the app (nav, other routes) is untouched.
//
// The chunk path used to be a dead end. It reloads at most twice per tab
// session (see the note below), but once that ceiling was hit it rendered the
// same "fresh copy load ho rahi hai — ek second do" panel with no button on
// it and no reload in flight. The spinner turned forever and the copy told the
// reader to wait for something that was never going to happen. That is the
// worst possible screen: it looks like progress, so nobody thinks to reload.
//
// Now the panel knows which case it is in. While a reload is actually queued it
// says so; once we have stopped trying, it says that too and offers the two
// things that work — try again, or reload hard.
// ============================================================

import React, { Component, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';

const CHUNK_RE = /loading chunk|chunkload|failed to fetch (dynamically )?imported module|importing a module script failed|unable to preload/i;

const isChunkError = (e: Error | null) => !!e && CHUNK_RE.test(e.message || '');

/** How many automatic reloads a tab gets before we stop and ask the reader. */
const MAX_AUTO_RELOADS = 2;
const RELOAD_KEY = 'niknote:chunk-reloads';

/**
 * True when this tab has already spent its automatic reloads. Also true when
 * sessionStorage is unavailable — better to show the buttons immediately than
 * to guess and loop.
 */
function reloadsExhausted(): boolean {
  try {
    return Number(window.sessionStorage.getItem(RELOAD_KEY) || '0') >= MAX_AUTO_RELOADS;
  } catch {
    return true;
  }
}

class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; retry: number; reloading: boolean }
> {
  state = { error: null as Error | null, retry: 0, reloading: false };

  static getDerivedStateFromError(error: Error) {
    return { error, retry: 0 };
  }

  componentDidCatch(error: Error) {
    console.error('[RouteErrorBoundary] route crash:', error);
    if (!isChunkError(error)) return;

    // Stale deploy / cache mismatch: a fresh load of the same URL picks up
    // the current HTML + chunk names.
    //
    // This used to reload on every chunk error with no ceiling. If the CDN
    // is serving an HTML document that names chunks the current deploy no
    // longer has, every reload fetches the same stale HTML and fails the
    // same way, so the page reloads forever and never renders the retry UI.
    // /payment was doing exactly this in production. Reload at most twice
    // per tab session; after that, show the user the error and let them act.
    let attempts = 0;
    try {
      attempts = Number(window.sessionStorage.getItem(RELOAD_KEY) || '0');
    } catch {
      return; // storage blocked: never loop, the static panel renders instead
    }
    if (attempts >= MAX_AUTO_RELOADS) return;

    try {
      window.sessionStorage.setItem(RELOAD_KEY, String(attempts + 1));
    } catch {
      return;
    }

    this.setState({ reloading: true });
    window.setTimeout(() => {
      window.location.replace(window.location.pathname + '?fresh=' + Date.now());
    }, 900);
  }

  private handleRetry = () => this.setState(s => ({ error: null, retry: s.retry + 1 }));
  private handleReload = () => window.location.reload();

  /**
   * Reloads the current path with a cache-busting query, which is the same
   * thing the automatic path does — but this one is safe to press after the
   * automatic budget is gone, because a person is choosing it.
   */
  private handleFresh = () => window.location.replace(window.location.pathname + '?fresh=' + Date.now());

  /**
   * The only bullet that reliably clears a poisoned cache.
   *
   * A stale service worker can serve a chunk cached under the wrong content
   * type (see public/sw.js — that was a real bug), and no amount of ordinary
   * reloading fixes it because the bad bytes are what get served again. So this
   * unregisters the workers and drops their caches first, then reloads. It
   * deliberately leaves localStorage alone: habits, notes and settings live
   * there, and wiping a reader's data to fix a cache is not a trade worth
   * making.
   */
  private handleResetAndReload = async () => {
    try {
      window.sessionStorage.removeItem(RELOAD_KEY);
    } catch {
      /* storage blocked — cleanup below still helps */
    }
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map(name => caches.delete(name)));
      }
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map(reg => reg.unregister()));
      }
    } catch {
      /* best effort — the reload below is still worth trying */
    }
    window.location.reload();
  };

  render() {
    const { error, retry, reloading } = this.state;
    if (error) {
      const chunk = isChunkError(error);
      // A reload is queued only when componentDidCatch actually set one up.
      // If the ceiling was already spent, nothing is in flight.
      const stuck = chunk && !reloading && reloadsExhausted();

      return (
        <div className="min-h-screen grid place-items-center bg-background p-6">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-center max-w-sm space-y-4">
            {chunk && !stuck ? (
              <>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-primary/10 grid place-items-center">
                  <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                </div>
                <h1 className="text-lg font-semibold">App update ho raha hai…</h1>
                <p className="text-sm text-muted-foreground">
                  Ye page nahi khul paaya (internet/cache issue). Fresh copy load ho rahi hai — ek second do.
                </p>
              </>
            ) : chunk ? (
              <>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-primary/10 grid place-items-center">
                  <RefreshCw className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-lg font-semibold">Purani copy atak gayi hai</h1>
                <p className="text-sm text-muted-foreground">
                  Is page ka naya version aa gaya hai, par browser purana file maang raha hai. Ek reload se theek ho jaata hai — tumhara data safe hai.
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button onClick={this.handleFresh}
                    className="h-11 px-5 rounded-2xl bg-primary text-primary-foreground text-sm font-semibold flex items-center gap-2 active:scale-95 transition">
                    <RefreshCw className="w-4 h-4" /> Fresh copy lo
                  </button>
                  <button onClick={this.handleResetAndReload}
                    className="h-11 px-5 rounded-2xl border border-border bg-card text-sm font-semibold active:scale-95 transition">
                    Hard reload
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-destructive/10 grid place-items-center text-2xl">😅</div>
                <h1 className="text-lg font-semibold">Ye page atak gaya</h1>
                <p className="text-sm text-muted-foreground">
                  Kuch samajh nahi aaya is screen ko. Don't worry — baaki app aur tumhara data theek hai.
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button onClick={this.handleRetry}
                    className="h-11 px-5 rounded-2xl border border-border bg-card text-sm font-semibold active:scale-95 transition">
                    Dobara try karo
                  </button>
                  <button onClick={this.handleReload}
                    className="h-11 px-5 rounded-2xl bg-primary text-primary-foreground text-sm font-semibold flex items-center gap-2 active:scale-95 transition">
                    <RefreshCw className="w-4 h-4" /> Reload
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      );
    }
    return <React.Fragment key={retry}>{this.props.children}</React.Fragment>;
  }
}

export { RouteErrorBoundary };
