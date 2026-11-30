// ============================================================
// Connect provider registry.
//
// Honesty contract (enforced by src/test/connectRegistry.test.ts):
//   available  → must ship a real adapter AND list test files that exist
//   beta       → must list a blockedReason? no: beta must list tests too
//   coming_soon→ must list a non-empty blockedReason and no tests
//
// That is what stops a provider from being advertised before it works.
// ============================================================

import type { IntegrationProvider } from './types';

export const INTEGRATION_PROVIDERS: readonly IntegrationProvider[] = [
  {
    id: 'github',
    name: 'GitHub',
    description:
      'Search code, read files and open issues in repositories you already have access to, using your own token.',
    status: 'available',
    transport: 'rest',
    capabilities: ['search', 'read', 'create'],
    credential: 'Fine-grained personal access token (repo contents: read, issues: write)',
    scopes: ['Contents: read', 'Issues: write'],
    tests: ['src/test/githubConnect.test.ts', 'src/test/connectRegistry.test.ts'],
    docsUrl: 'https://docs.github.com/en/rest',
    tokenUrl: 'https://github.com/settings/personal-access-tokens/new',
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Import pages from a Notion workspace and push finished notes back as pages.',
    status: 'coming_soon',
    transport: 'oauth',
    capabilities: ['search', 'read', 'create'],
    credential: 'OAuth app + workspace authorisation',
    blockedReason:
      'Needs a registered Notion OAuth application and a server-side token exchange. Neither exists yet, and a token cannot be collected safely in the browser.',
    tests: [],
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Send a summary to a channel or search a workspace for a decision.',
    status: 'coming_soon',
    transport: 'oauth',
    capabilities: ['search', 'create'],
    credential: 'Slack app with bot scopes',
    blockedReason:
      'Needs a Slack app, a bot token and an OAuth redirect that the browser cannot complete alone. Blocked on the same server-side exchange as Notion.',
    tests: [],
  },
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Read a thread or draft a reply from the notes you are working on.',
    status: 'coming_soon',
    transport: 'oauth',
    capabilities: ['search', 'read'],
    credential: 'Google OAuth client with restricted Gmail scopes',
    blockedReason:
      'Gmail scopes are restricted: Google requires app verification and a privacy review before they can be granted. Not something this phase can ship honestly.',
    tests: [],
  },
  {
    id: 'google-drive',
    name: 'Google Drive',
    description: 'Pull a document straight into the editor as source material.',
    status: 'coming_soon',
    transport: 'oauth',
    capabilities: ['search', 'read'],
    credential: 'Google OAuth client with Drive scopes',
    blockedReason: 'Shares the Google verification blocker with Gmail; no client id exists for this project yet.',
    tests: [],
  },
  {
    id: 'mcp',
    name: 'MCP servers',
    description: 'Connect any Model Context Protocol server as a tool source.',
    status: 'coming_soon',
    transport: 'mcp',
    capabilities: ['search', 'read'],
    credential: 'Server URL + transport (stdio or SSE)',
    blockedReason:
      'Browsers cannot speak stdio MCP, and allowing arbitrary remote script origins would break the app CSP. Needs a server-side relay before it can be offered.',
    tests: [],
  },
] as const;

export function getProvider(id: string): IntegrationProvider | undefined {
  return INTEGRATION_PROVIDERS.find((provider) => provider.id === id);
}

export const AVAILABLE_PROVIDERS = INTEGRATION_PROVIDERS.filter((provider) => provider.status === 'available');

export const COMING_SOON_PROVIDERS = INTEGRATION_PROVIDERS.filter((provider) => provider.status === 'coming_soon');
