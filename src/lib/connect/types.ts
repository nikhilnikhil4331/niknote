// ============================================================
// NikNote Connect — integration contracts.
//
// The `status` field is the honesty mechanism required by the spec: a provider
// may only be `available` when a real implementation exists *and* its registry
// entry lists test files that actually run in CI. `coming_soon` providers are
// rendered as disabled with a stated reason. There is no pathway in the UI to
// fire an action on a non-available provider.
// ============================================================

export type IntegrationStatus = 'available' | 'beta' | 'coming_soon';

export type IntegrationTransport = 'rest' | 'oauth' | 'mcp';

export type IntegrationCapability = 'search' | 'read' | 'create' | 'comment';

export interface IntegrationProvider {
  id: string;
  name: string;
  /** Short description of what the connection does, in user terms. */
  description: string;
  status: IntegrationStatus;
  transport: IntegrationTransport;
  capabilities: IntegrationCapability[];
  /** Where the credential comes from, e.g. "fine-grained personal access token". */
  credential: string;
  /**
   * Why this provider is not available yet. Required (non-empty) when status is
   * not `available`, and enforced by the registry contract test.
   */
  blockedReason?: string;
  /** Scopes the user must grant. Only meaningful when a real credential is used. */
  scopes?: string[];
  /** Repo-relative test files that exercise this provider. Required when available. */
  tests: string[];
  /** Documentation the user can read before granting anything. */
  docsUrl?: string;
  /** Where to obtain the credential, shown before the token field. */
  tokenUrl?: string;
}

export interface ConnectResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  /** Machine-readable failure kind so the UI can offer the right next step. */
  kind?: 'unauthorised' | 'not_found' | 'rate_limited' | 'network' | 'invalid_input' | 'unknown';
}

export interface RemoteItem {
  id: string;
  title: string;
  url?: string;
  snippet?: string;
  updatedAt?: string;
}

/** Every provider implements only what it declares in `capabilities`. */
export interface IntegrationAdapter {
  providerId: string;
  search?: (token: string, query: string) => Promise<ConnectResult<RemoteItem[]>>;
  read?: (token: string, id: string) => Promise<ConnectResult<RemoteItem>>;
  create?: (token: string, input: { title: string; body: string }) => Promise<ConnectResult<RemoteItem>>;
  comment?: (token: string, id: string, body: string) => Promise<ConnectResult<RemoteItem>>;
}

export function isUsable(provider: IntegrationProvider): boolean {
  return provider.status === 'available' || provider.status === 'beta';
}

/** Human-facing label. Kept next to the type so it cannot drift. */
export function statusLabel(status: IntegrationStatus): string {
  switch (status) {
    case 'available':
      return 'Available';
    case 'beta':
      return 'Beta';
    case 'coming_soon':
      return 'Coming soon';
  }
}
