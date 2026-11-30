import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, ExternalLink, Github, Loader2, Lock, Search, ShieldCheck, TriangleAlert, X,
} from 'lucide-react';
import { INTEGRATION_PROVIDERS, AVAILABLE_PROVIDERS, COMING_SOON_PROVIDERS } from '@/lib/connect/registry';
import { statusLabel, type IntegrationProvider } from '@/lib/connect/types';
import {
  createGitHubIssue, getGitHubUser, listGitHubRepos, looksLikeGitHubToken, searchGitHubCode,
  type GitHubRepo, type GitHubUser,
} from '@/lib/connect/github';
import type { RemoteItem } from '@/lib/connect/types';
import { cn } from '@/lib/utils';

type Probe =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ok'; user: GitHubUser }
  | { state: 'error'; message: string };

export default function IntegrationsHub() {
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [remember, setRemember] = useState(false);
  const [probe, setProbe] = useState<Probe>({ state: 'idle' });
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RemoteItem[]>([]);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const tokenReady = looksLikeGitHubToken(token);

  async function handleConnect() {
    if (!token.trim()) return;
    setProbe({ state: 'loading' });
    setNotice(null);
    const result = await getGitHubUser(token);
    if (result.ok && result.data) {
      setProbe({ state: 'ok', user: result.data });
      if (remember) {
        try {
          sessionStorage.setItem('niknote.connect.github.token', token.trim());
        } catch {
          setNotice({ tone: 'warn', text: 'This browser blocks session storage, so the token will not be remembered.' });
        }
      }
      const repoResult = await listGitHubRepos(token);
      if (repoResult.ok) setRepos(repoResult.data ?? []);
    } else {
      setProbe({ state: 'error', message: result.error ?? 'Could not validate this token.' });
    }
  }

  async function handleSearch() {
    if (!query.trim()) return;
    setBusy('search');
    setNotice(null);
    const result = await searchGitHubCode(token, query);
    setBusy('');
    if (result.ok) {
      setResults(result.data ?? []);
      if ((result.data ?? []).length === 0) setNotice({ tone: 'warn', text: 'No code matched that query.' });
    } else {
      setNotice({ tone: 'warn', text: result.error ?? 'Search failed.' });
    }
  }

  async function handleOpenIssue(repo: GitHubRepo) {
    const title = window.prompt(`Issue title for ${repo.fullName}`);
    if (!title) return;
    setBusy(`issue:${repo.fullName}`);
    const result = await createGitHubIssue(token, repo.fullName, {
      title,
      body: 'Created from NikNote Connect.',
    });
    setBusy('');
    if (result.ok) setNotice({ tone: 'ok', text: `Opened issue #${result.data?.id.replace('issue:', '')} in ${repo.fullName}.` });
    else setNotice({ tone: 'warn', text: result.error ?? 'Could not open the issue.' });
  }

  function disconnect() {
    try {
      sessionStorage.removeItem('niknote.connect.github.token');
    } catch {
      /* storage unavailable — nothing to clear */
    }
    setToken('');
    setProbe({ state: 'idle' });
    setRepos([]);
    setResults([]);
  }

  return (
    <div className="nik-desktop min-h-screen" style={{ background: 'var(--nd-bg)', color: 'var(--nd-ink)' }}>
      <header className="sticky top-0 z-30 border-b" style={{ background: 'var(--nd-panel)', borderColor: 'var(--nd-line)' }}>
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => navigate('/home')}
            aria-label="Go back"
            className="grid h-9 w-9 place-items-center rounded-xl hover:bg-black/5"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold">Connect</h1>
            <p className="truncate text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
              Bring outside tools into NikNote. Only integrations that actually work are switched on.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        {/* GitHub — the only available provider */}
        {AVAILABLE_PROVIDERS.map((provider) => (
          <section key={provider.id} className="nd-card p-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="grid h-10 w-10 flex-none place-items-center rounded-xl" style={{ background: 'var(--nd-soft)' }}>
                <Github className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold">{provider.name}</h2>
                  <StatusChip provider={provider} />
                </div>
                <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                  {provider.description}
                </p>
                <p className="mt-1 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                  <Lock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                  {provider.credential}
                </p>
              </div>
              {provider.tokenUrl && (
                <a
                  href={provider.tokenUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold"
                  style={{ borderColor: 'var(--nd-line)' }}
                >
                  Create token <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>

            {probe.state !== 'ok' && (
              <div className="mt-4">
                <label className="text-[11px] font-semibold">
                  Personal access token
                  <input
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                    placeholder="github_pat_… or ghp_…"
                    className="mt-1 w-full rounded-lg border px-2.5 py-2 font-mono text-[12.5px]"
                    style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                  />
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleConnect}
                    disabled={!tokenReady || probe.state === 'loading'}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12px] font-semibold disabled:opacity-50"
                    style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
                  >
                    {probe.state === 'loading' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {probe.state === 'loading' ? 'Checking…' : 'Connect'}
                  </button>
                  <label className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                    <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                    Remember for this tab only
                  </label>
                </div>
                {token && !tokenReady && (
                  <p className="mt-1.5 text-[11px] text-amber-700">
                    That does not look like a GitHub token. Fine-grained tokens start with <code>github_pat_</code>.
                  </p>
                )}
                {probe.state === 'error' && (
                  <p className="mt-2 rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-[12px] text-rose-800">
                    {probe.message}
                  </p>
                )}
                <p className="mt-2 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                  The token is sent straight from your browser to api.github.com. It is never stored on a NikNote server.
                </p>
              </div>
            )}

            {probe.state === 'ok' && (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-xl p-2.5" style={{ background: 'var(--nd-soft)' }}>
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-[12.5px] font-semibold">Connected as {probe.user.login}</span>
                  <span className="text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
                    {probe.user.publicRepos} public repos
                  </span>
                  <button
                    type="button"
                    onClick={disconnect}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold"
                    style={{ borderColor: 'var(--nd-line)' }}
                  >
                    <X className="h-3 w-3" aria-hidden="true" /> Disconnect
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-semibold">
                    Search code
                    <div className="mt-1 flex gap-2">
                      <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') handleSearch();
                        }}
                        placeholder="repo:owner/name term"
                        className="w-full rounded-lg border px-2.5 py-2 text-[12.5px]"
                        style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
                      />
                      <button
                        type="button"
                        onClick={handleSearch}
                        disabled={busy === 'search'}
                        className="inline-flex min-h-9 flex-none items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold disabled:opacity-50"
                        style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
                      >
                        {busy === 'search' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Search
                      </button>
                    </div>
                  </label>
                  {results.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {results.map((item) => (
                        <li key={item.id}>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate rounded-lg px-2 py-1.5 text-[12px] hover:bg-black/5"
                          >
                            {item.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {repos.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold">Your repositories</p>
                    <ul className="mt-1 divide-y" style={{ borderColor: 'var(--nd-line)' }}>
                      {repos.slice(0, 8).map((repo) => (
                        <li key={repo.fullName} className="flex flex-wrap items-center gap-2 py-2">
                          <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{repo.fullName}</span>
                          <span className="text-[10.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                            {repo.private ? 'private' : 'public'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenIssue(repo)}
                            disabled={busy === `issue:${repo.fullName}`}
                            className="inline-flex min-h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold disabled:opacity-50"
                            style={{ borderColor: 'var(--nd-line)' }}
                          >
                            {busy === `issue:${repo.fullName}` && (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            )}
                            Open issue
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-[10.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                      Opening an issue writes to your repository. Nothing is created without the button press above.
                    </p>
                  </div>
                )}
              </div>
            )}

            {notice && (
              <p
                className={cn(
                  'mt-3 rounded-xl border p-2.5 text-[12px]',
                  notice.tone === 'ok'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-amber-900',
                )}
              >
                {notice.text}
              </p>
            )}
          </section>
        ))}

        {/* Coming soon — visible, explained, and inert */}
        <section className="nd-card p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold">Coming soon</h2>
            <span className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ background: 'var(--nd-soft)', color: 'var(--nd-ink-2)' }}>
              {COMING_SOON_PROVIDERS.length} planned
            </span>
          </div>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--nd-ink-2)' }}>
            These are designed but not connected. Each one names exactly what is missing — no placeholder buttons.
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {COMING_SOON_PROVIDERS.map((provider) => (
              <li
                key={provider.id}
                className="rounded-xl border p-3"
                style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold">{provider.name}</span>
                  <StatusChip provider={provider} />
                </div>
                <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                  {provider.description}
                </p>
                <p className="mt-1.5 flex gap-1.5 text-[11px] text-amber-800">
                  <TriangleAlert className="mt-0.5 h-3 w-3 flex-none" aria-hidden="true" />
                  <span>{provider.blockedReason}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <p className="px-1 pb-4 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
          {INTEGRATION_PROVIDERS.length} providers listed · {AVAILABLE_PROVIDERS.length} available. A provider only becomes
          available after its authentication, permissions and error handling ship with tests.
        </p>
      </main>
    </div>
  );
}

function StatusChip({ provider }: { provider: IntegrationProvider }) {
  const tone =
    provider.status === 'available'
      ? 'bg-emerald-100 text-emerald-800'
      : provider.status === 'beta'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-black/5 text-[color:var(--nd-ink-2)]';
  return <span className={cn('rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold', tone)}>{statusLabel(provider.status)}</span>;
}
