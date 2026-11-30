// ============================================================
// GitHub integration — the only provider that is `available` in this phase.
//
// Design notes
// ------------
// * Uses the plain public REST API with a user-supplied **fine-grained** token.
//   Nothing is proxied through a NikNote server, so there is no place for a
//   credential to leak and no privileged key in the bundle.
// * The token is supplied per request; it is never read from an env var, never
//   logged, and never stored by this module. Persistence (if the user opts in)
//   is the caller's decision, surfaced explicitly in the UI.
// * Every failure is mapped onto a `kind` so the UI can offer the correct next
//   step (re-auth vs wait vs fix the query) instead of a generic toast.
// * `fetch` is injectable so the error paths are tested deterministically
//   without network access.
// ============================================================

import type { ConnectResult, IntegrationAdapter, RemoteItem } from './types';

export interface GitHubUser {
  login: string;
  name: string | null;
  avatarUrl: string;
  publicRepos: number;
}

export interface GitHubRepo {
  fullName: string;
  description: string | null;
  url: string;
  private: boolean;
  stars: number;
  updatedAt: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.github.com';

/** Validates the token's *shape* only. A well-formed token can still be revoked. */
export function looksLikeGitHubToken(raw: string): boolean {
  const token = raw.trim();
  return /^(ghp_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}|gho_[A-Za-z0-9]{36,})$/.test(token);
}

export function mapStatus(status: number): ConnectResult<never>['kind'] {
  if (status === 401) return 'unauthorised';
  if (status === 403 || status === 429) return 'rate_limited';
  if (status === 404) return 'not_found';
  if (status === 422 || status === 400) return 'invalid_input';
  return 'unknown';
}

async function requestRaw<T>(
  path: string,
  token: string,
  fetchImpl: FetchLike,
  init: RequestInit = {},
): Promise<ConnectResult<T>> {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, kind: 'unauthorised', error: 'Add a GitHub token first.' };
  }

  let response: Response;
  try {
    response = await fetchImpl(`${API}${path}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        Authorization: `Bearer ${trimmed}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    return { ok: false, kind: 'network', error: 'Could not reach GitHub. Check your connection and try again.' };
  }

  if (!response.ok) {
    const kind = mapStatus(response.status);
    const remaining = response.headers.get('x-ratelimit-remaining');
    const messages: Record<string, string> = {
      unauthorised: 'GitHub rejected this token. It may be expired, revoked, or missing the required permission.',
      rate_limited:
        remaining === '0'
          ? 'GitHub rate limit reached for this token. Wait for the window to reset.'
          : 'GitHub refused the request. A fine-grained token may be missing the required repository permission.',
      not_found: 'GitHub could not find that resource, or the token cannot see it.',
      invalid_input: 'GitHub rejected the request as invalid.',
      unknown: `GitHub returned ${response.status}.`,
    };
    return { ok: false, kind, error: messages[kind ?? 'unknown'] };
  }

  try {
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, kind: 'unknown', error: 'GitHub returned a response that could not be read.' };
  }
}

interface RawUser {
  login: string;
  name: string | null;
  avatar_url: string;
  public_repos: number;
}

interface RawRepo {
  full_name: string;
  description: string | null;
  html_url: string;
  private: boolean;
  stargazers_count: number;
  updated_at: string;
}

interface RawSearch {
  items: Array<RawRepo & { path?: string; repository?: { full_name: string; html_url: string } }>;
}

export async function getGitHubUser(token: string, fetchImpl: FetchLike = fetch): Promise<ConnectResult<GitHubUser>> {
  const result = await requestRaw<RawUser>('/user', token, fetchImpl);
  if (!result.ok) return { ok: false, error: result.error, kind: result.kind };
  const user = result.data!;
  return {
    ok: true,
    data: {
      login: user.login,
      name: user.name,
      avatarUrl: user.avatar_url,
      publicRepos: user.public_repos,
    },
  };
}

export async function listGitHubRepos(
  token: string,
  fetchImpl: FetchLike = fetch,
  perPage = 20,
): Promise<ConnectResult<GitHubRepo[]>> {
  const result = await requestRaw<RawRepo[]>(
    `/user/repos?sort=updated&per_page=${Math.min(Math.max(perPage, 1), 100)}`,
    token,
    fetchImpl,
  );
  if (!result.ok) return { ok: false, error: result.error, kind: result.kind };
  return {
    ok: true,
    data: (result.data ?? []).map((repo) => ({
      fullName: repo.full_name,
      description: repo.description,
      url: repo.html_url,
      private: repo.private,
      stars: repo.stargazers_count,
      updatedAt: repo.updated_at,
    })),
  };
}

export async function searchGitHubCode(
  token: string,
  query: string,
  fetchImpl: FetchLike = fetch,
): Promise<ConnectResult<RemoteItem[]>> {
  const trimmed = query.trim();
  if (!trimmed) return { ok: false, kind: 'invalid_input', error: 'Type something to search for.' };

  const result = await requestRaw<RawSearch>(
    `/search/code?q=${encodeURIComponent(trimmed)}&per_page=20`,
    token,
    fetchImpl,
  );
  if (!result.ok) return { ok: false, error: result.error, kind: result.kind };

  return {
    ok: true,
    data: (result.data?.items ?? []).map((item) => ({
      id: `${item.full_name}:${item.path ?? ''}`,
      title: `${item.full_name}${item.path ? ` · ${item.path}` : ''}`,
      url: item.html_url,
      snippet: item.description ?? undefined,
    })),
  };
}

export async function readGitHubFile(
  token: string,
  repoFullName: string,
  path: string,
  fetchImpl: FetchLike = fetch,
): Promise<ConnectResult<RemoteItem>> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
    return { ok: false, kind: 'invalid_input', error: 'Repository must look like owner/name.' };
  }
  const result = await requestRaw<{ content?: string; encoding?: string; html_url: string; path: string; size: number }>(
    `/repos/${repoFullName}/contents/${encodeURIComponent(path)}`,
    token,
    fetchImpl,
  );
  if (!result.ok) return { ok: false, error: result.error, kind: result.kind };

  const body = result.data;
  let snippet = '';
  if (body?.content && body.encoding === 'base64') {
    try {
      snippet = atob(body.content.replace(/\s/g, '')).slice(0, 600);
    } catch {
      snippet = '';
    }
  }
  return {
    ok: true,
    data: { id: `${repoFullName}:${path}`, title: `${repoFullName}/${path}`, url: body?.html_url, snippet },
  };
}

/** Creates an issue — the least destructive write, and useful as "send a note". */
export async function createGitHubIssue(
  token: string,
  repoFullName: string,
  input: { title: string; body: string },
  fetchImpl: FetchLike = fetch,
): Promise<ConnectResult<RemoteItem>> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
    return { ok: false, kind: 'invalid_input', error: 'Repository must look like owner/name.' };
  }
  if (!input.title.trim()) {
    return { ok: false, kind: 'invalid_input', error: 'An issue needs a title.' };
  }

  const result = await requestRaw<{ number: number; html_url: string; title: string }>(
    `/repos/${repoFullName}/issues`,
    token,
    fetchImpl,
    { method: 'POST', body: JSON.stringify({ title: input.title, body: input.body }) },
  );
  if (!result.ok) return { ok: false, error: result.error, kind: result.kind };

  return {
    ok: true,
    data: {
      id: `issue:${result.data!.number}`,
      title: result.data!.title,
      url: result.data!.html_url,
    },
  };
}

export const githubAdapter: IntegrationAdapter = {
  providerId: 'github',
  search: (token, query) => searchGitHubCode(token, query),
  read: (token, id) => {
    const [repo, ...rest] = id.split(':');
    return readGitHubFile(token, repo, rest.join(':'));
  },
  create: (token, input) => {
    const repo = input.title.trim();
    return createGitHubIssue(token, repo, { title: input.title, body: input.body });
  },
};
