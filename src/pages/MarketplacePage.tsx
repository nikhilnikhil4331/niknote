import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Blocks, Bot, Search, Sparkles, TriangleAlert, Workflow } from 'lucide-react';
import { MARKETPLACE_LISTINGS, LISTING_KINDS, type ListingKind } from '@/lib/marketplace/registry';
import { statusLabel } from '@/lib/connect/types';
import { cn } from '@/lib/utils';

const KIND_ICON: Record<ListingKind, typeof Bot> = {
  skill: Sparkles,
  plugin: Blocks,
  agent: Bot,
  workflow: Workflow,
};

export default function MarketplacePage() {
  const navigate = useNavigate();
  const [kind, setKind] = useState<ListingKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const listings = useMemo(() => {
    const term = query.trim().toLowerCase();
    return MARKETPLACE_LISTINGS.filter((listing) => {
      if (kind !== 'all' && listing.kind !== kind) return false;
      if (availableOnly && listing.status !== 'available') return false;
      if (!term) return true;
      return (
        listing.name.toLowerCase().includes(term) ||
        listing.description.toLowerCase().includes(term) ||
        listing.tags.some((tag) => tag.includes(term))
      );
    });
  }, [kind, query, availableOnly]);

  const counts = useMemo(
    () => ({
      all: MARKETPLACE_LISTINGS.length,
      available: MARKETPLACE_LISTINGS.filter((l) => l.status === 'available').length,
    }),
    [],
  );

  return (
    <div className="nik-desktop min-h-screen" style={{ background: 'var(--nd-bg)', color: 'var(--nd-ink)' }}>
      <header className="sticky top-0 z-30 border-b" style={{ background: 'var(--nd-panel)', borderColor: 'var(--nd-line)' }}>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => navigate('/home')}
            aria-label="Go back"
            className="grid h-9 w-9 place-items-center rounded-xl hover:bg-black/5"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold">Marketplace</h1>
            <p className="truncate text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
              {counts.available} available of {counts.all} listed. No ratings or install counts are shown because none exist.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setKind('all')}
            className={cn('rounded-xl px-2.5 py-1.5 text-[12px] font-semibold', kind === 'all' ? '' : 'hover:bg-black/5')}
            style={kind === 'all' ? { background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' } : { border: '1px solid var(--nd-line)' }}
          >
            All
          </button>
          {LISTING_KINDS.map((entry) => {
            const Icon = KIND_ICON[entry.id];
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setKind(entry.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-semibold',
                  kind === entry.id ? '' : 'hover:bg-black/5',
                )}
                style={kind === entry.id ? { background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' } : { border: '1px solid var(--nd-line)' }}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {entry.label}
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
              <input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} />
              Available only
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" aria-hidden="true" style={{ color: 'var(--nd-ink-2)' }} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                aria-label="Search listings"
                className="w-40 rounded-xl border py-1.5 pl-7 pr-2 text-[12px]"
                style={{ borderColor: 'var(--nd-line)', background: 'var(--nd-panel)' }}
              />
            </div>
          </div>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => {
            const Icon = KIND_ICON[listing.kind];
            const inert = listing.status === 'coming_soon';
            return (
              <li
                key={listing.id}
                className="nd-card flex flex-col p-3.5"
                style={inert ? { opacity: 0.86 } : undefined}
              >
                <div className="flex items-start gap-2">
                  <div className="grid h-8 w-8 flex-none place-items-center rounded-lg" style={{ background: 'var(--nd-soft)' }}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-[13.5px] font-bold">{listing.name}</h2>
                      <span
                        className={cn(
                          'flex-none rounded px-1.5 py-0.5 text-[10px] font-semibold',
                          listing.status === 'available'
                            ? 'bg-emerald-100 text-emerald-800'
                            : listing.status === 'beta'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-black/5',
                        )}
                        style={inert ? { color: 'var(--nd-ink-2)' } : undefined}
                      >
                        {statusLabel(listing.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-snug" style={{ color: 'var(--nd-ink-2)' }}>
                      {listing.description}
                    </p>
                  </div>
                </div>

                {listing.blockedReason && (
                  <p className="mt-2 flex gap-1.5 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900">
                    <TriangleAlert className="mt-0.5 h-3 w-3 flex-none" aria-hidden="true" />
                    {listing.blockedReason}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap gap-1">
                  {listing.tags.map((tag) => (
                    <span key={tag} className="rounded px-1.5 py-0.5 text-[10px]" style={{ background: 'var(--nd-soft)', color: 'var(--nd-ink-2)' }}>
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between border-t pt-2.5" style={{ borderColor: 'var(--nd-line)' }}>
                  <span className="text-[10.5px]" style={{ color: 'var(--nd-ink-2)' }}>
                    {listing.author}
                  </span>
                  {inert ? (
                    <span className="text-[10.5px] font-semibold" style={{ color: 'var(--nd-ink-2)' }}>
                      Not available
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate(listing.surface)}
                      className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
                      style={{ background: 'var(--nd-primary)', color: 'var(--nd-primary-fg)' }}
                    >
                      Open
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {listings.length === 0 && (
          <p className="py-14 text-center text-[13px]" style={{ color: 'var(--nd-ink-2)' }}>
            Nothing matches that filter.
          </p>
        )}

        <p className="mt-5 px-1 pb-4 text-[11px]" style={{ color: 'var(--nd-ink-2)' }}>
          Every listing here points at a surface that exists in this build. Community publishing is not open yet, so all
          entries are authored by NikNote.
        </p>
      </main>
    </div>
  );
}
