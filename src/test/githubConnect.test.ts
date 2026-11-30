import { describe, it, expect, vi } from 'vitest';
import {
  looksLikeGitHubToken,
  mapStatus,
  getGitHubUser,
  listGitHubRepos,
  searchGitHubCode,
  readGitHubFile,
  createGitHubIssue,
  githubAdapter,
  type FetchLike,
} from '@/lib/connect/github';
import { INTEGRATION_PROVIDERS, AVAILABLE_PROVIDERS, COMING_SOON_PROVIDERS } from '@/lib/connect/registry';
import { isUsable } from '@/lib/connect/types';

function respond(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('token shape', () => {
  it('accepts the documented token formats', () => {
    expect(looksLikeGitHubToken('ghp_' + 'a'.repeat(36))).toBe(true);
    expect(looksLikeGitHubToken('github_pat_' + 'A'.repeat(30))).toBe(true);
  });

  it('rejects anything else', () => {
    expect(looksLikeGitHubToken('ghp_short')).toBe(false);
    expect(looksLikeGitHubToken('token')).toBe(false);
    expect(looksLikeGitHubToken('')).toBe(false);
  });

  it('never echoes the token', () => {
    // Guards against a regression where a validation message includes the input.
    const token = 'ghp_' + 'z'.repeat(40);
    expect(looksLikeGitHubToken(token).toString()).not.toContain('zzzz');
  });
});

describe('status mapping', () => {
  it('maps the four failure classes the UI acts on', () => {
    expect(mapStatus(401)).toBe('unauthorised');
    expect(mapStatus(403)).toBe('rate_limited');
    expect(mapStatus(429)).toBe('rate_limited');
    expect(mapStatus(404)).toBe('not_found');
    expect(mapStatus(422)).toBe('invalid_input');
    expect(mapStatus(500)).toBe('unknown');
  });
});

describe('error paths (stubbed transport — no network)', () => {
  const fetch401: FetchLike = async () => respond(401, { message: 'Bad credentials' });

  it('refuses to call GitHub without a token', async () => {
    const spy = vi.fn();
    const result = await getGitHubUser('', spy as unknown as FetchLike);
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('unauthorised');
    expect(spy).not.toHaveBeenCalled();
  });

  it('maps 401 to a re-auth instruction', async () => {
    const result = await getGitHubUser('ghp_x', fetch401);
    expect(result.kind).toBe('unauthorised');
    expect(result.error).toMatch(/expired, revoked/);
  });

  it('maps a spent rate limit differently from a missing permission', async () => {
    const spent: FetchLike = async () => respond(403, {}, { 'x-ratelimit-remaining': '0' });
    const forbidden: FetchLike = async () => respond(403, {}, { 'x-ratelimit-remaining': '42' });

    expect((await getGitHubUser('ghp_x', spent)).error).toMatch(/rate limit reached/);
    expect((await getGitHubUser('ghp_x', forbidden)).error).toMatch(/missing the required repository permission/);
  });

  it('maps 404 to a visibility explanation', async () => {
    const result = await searchGitHubCode('ghp_x', 'foo', async () => respond(404, {}));
    expect(result.kind).toBe('not_found');
    expect(result.error).toMatch(/cannot see it/);
  });

  it('reports a network failure without throwing', async () => {
    const boom: FetchLike = async () => {
      throw new Error('offline');
    };
    const result = await getGitHubUser('ghp_x', boom);
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('network');
    expect(result.error).toMatch(/Could not reach GitHub/);
  });

  it('reports an unreadable body instead of crashing', async () => {
    const broken: FetchLike = async () =>
      new Response('not json', { status: 200, headers: { 'content-type': 'application/json' } });
    const result = await getGitHubUser('ghp_x', broken);
    expect(result.ok).toBe(false);
    expect(result.kind).toBe('unknown');
  });

  it('rejects an empty query before spending a request', async () => {
    const spy = vi.fn();
    const result = await searchGitHubCode('ghp_x', '   ', spy as unknown as FetchLike);
    expect(result.kind).toBe('invalid_input');
    expect(spy).not.toHaveBeenCalled();
  });

  it('validates a repository name before sending', async () => {
    const result = await readGitHubFile('ghp_x', 'not-a-repo', 'a.md', async () => respond(200, {}));
    expect(result.kind).toBe('invalid_input');
    expect(result.error).toMatch(/owner\/name/);
  });

  it('requires an issue title', async () => {
    const result = await createGitHubIssue('ghp_x', 'o/r', { title: '  ', body: 'x' }, async () => respond(201, {}));
    expect(result.kind).toBe('invalid_input');
  });
});

describe('success paths (stubbed transport)', () => {
  it('normalises the user payload', async () => {
    const fetchUser: FetchLike = async () =>
      respond(200, { login: 'octocat', name: 'The Octocat', avatar_url: 'https://x/a.png', public_repos: 8 });
    const result = await getGitHubUser('ghp_x', fetchUser);
    expect(result.ok).toBe(true);
    expect(result.data).toEqual({
      login: 'octocat',
      name: 'The Octocat',
      avatarUrl: 'https://x/a.png',
      publicRepos: 8,
    });
  });

  it('sends the documented headers and never a query-string token', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const spy: FetchLike = async (url, init) => {
      calls.push({ url, init });
      return respond(200, []);
    };
    await listGitHubRepos('ghp_secret', spy);

    const [{ url, init }] = calls;
    expect(url).toContain('api.github.com/user/repos');
    expect(url).not.toContain('ghp_secret');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer ghp_secret');
    expect((init?.headers as Record<string, string>)['X-GitHub-Api-Version']).toBe('2022-11-28');
  });

  it('caps per_page so a caller cannot request an unbounded page', async () => {
    let seen = '';
    const spy: FetchLike = async (url) => {
      seen = url;
      return respond(200, []);
    };
    await listGitHubRepos('ghp_x', spy, 5000);
    expect(seen).toContain('per_page=100');
  });

  it('decodes base64 file content', async () => {
    const content = btoa('# Hello\nworld');
    const spy: FetchLike = async () =>
      respond(200, { content, encoding: 'base64', html_url: 'https://github.com/o/r/blob/main/a.md', path: 'a.md', size: 9 });
    const result = await readGitHubFile('ghp_x', 'o/r', 'a.md', spy);
    expect(result.ok).toBe(true);
    expect(result.data?.snippet).toContain('# Hello');
  });

  it('creates an issue and returns its number and url', async () => {
    const spy: FetchLike = async (url, init) => {
      expect(url).toContain('/repos/o/r/issues');
      expect(init?.method).toBe('POST');
      return respond(201, { number: 12, html_url: 'https://github.com/o/r/issues/12', title: 'Note' });
    };
    const result = await createGitHubIssue('ghp_x', 'o/r', { title: 'Note', body: 'Body' }, spy);
    expect(result.data).toEqual({ id: 'issue:12', title: 'Note', url: 'https://github.com/o/r/issues/12' });
  });
});

describe('registry honesty contract', () => {
  it('only GitHub is available', () => {
    expect(AVAILABLE_PROVIDERS.map((p) => p.id)).toEqual(['github']);
  });

  it('every available provider lists test files that exist', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    for (const provider of INTEGRATION_PROVIDERS) {
      if (provider.status === 'coming_soon') continue;
      expect(provider.tests.length, `${provider.id} must list tests`).toBeGreaterThan(0);
      for (const file of provider.tests) {
        expect(fs.existsSync(path.join(process.cwd(), file)), `${provider.id} → ${file}`).toBe(true);
      }
    }
  });

  it('every coming-soon provider states why it is blocked and ships no tests', () => {
    for (const provider of COMING_SOON_PROVIDERS) {
      expect(provider.blockedReason, provider.id).toBeTruthy();
      expect((provider.blockedReason ?? '').length, provider.id).toBeGreaterThan(40);
      expect(provider.tests, provider.id).toEqual([]);
    }
  });

  it('isUsable is false for coming_soon, so no UI can fire an action', () => {
    for (const provider of COMING_SOON_PROVIDERS) expect(isUsable(provider)).toBe(false);
    expect(isUsable(INTEGRATION_PROVIDERS.find((p) => p.id === 'github')!)).toBe(true);
  });

  it('declares no capability it does not implement for the available provider', () => {
    const github = INTEGRATION_PROVIDERS.find((p) => p.id === 'github')!;
    for (const capability of github.capabilities) {
      expect(typeof githubAdapter[capability], `${capability} must be implemented`).toBe('function');
    }
  });

  it('every provider has a unique id and a description a user can act on', () => {
    const ids = INTEGRATION_PROVIDERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const provider of INTEGRATION_PROVIDERS) expect(provider.description.length).toBeGreaterThan(30);
  });
});
