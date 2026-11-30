import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MARKETPLACE_LISTINGS, LISTING_KINDS } from '@/lib/marketplace/registry';
import { INTEGRATION_PROVIDERS, getProvider } from '@/lib/connect/registry';
import { BUILTIN_SKILLS } from '@/lib/skills/builtin';
import { WORKFLOW_TEMPLATES } from '@/services/workflow/WorkflowEngine';
import { statusLabel } from '@/lib/connect/types';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('marketplace never invents social proof', () => {
  it('has no rating, install, download or review fields in any listing', () => {
    // Check the data, not the file: the header comment legitimately names the
    // fields that are prohibited while explaining why they are absent.
    for (const listing of MARKETPLACE_LISTINGS) {
      const keys = Object.keys(listing).map((key) => key.toLowerCase());
      for (const banned of ['rating', 'stars', 'installs', 'downloads', 'reviews', 'verified', 'users']) {
        expect(keys, `${listing.id} must not carry a "${banned}" field`).not.toContain(banned);
      }
    }
  });

  it('never states a user count or install number in a listing description', () => {
    for (const listing of MARKETPLACE_LISTINGS) {
      expect(listing.description).not.toMatch(/\d[\d,.]*\s*(k|m|million|thousand)?\s*(users|installs|downloads|reviews)/i);
    }
  });

  it('exposes exactly the four documented kinds', () => {
    expect(LISTING_KINDS.map((k) => k.id)).toEqual(['skill', 'plugin', 'agent', 'workflow']);
  });
});

describe('marketplace listings point at things that exist', () => {
  it('every skill listing maps to a real built-in skill', () => {
    const ids = new Set(BUILTIN_SKILLS.map((skill) => skill.manifest.id));
    for (const listing of MARKETPLACE_LISTINGS.filter((l) => l.kind === 'skill')) {
      expect(ids.has(listing.ref), `${listing.id} → ${listing.ref}`).toBe(true);
    }
  });

  it('every plugin listing maps to a real connect provider', () => {
    for (const listing of MARKETPLACE_LISTINGS.filter((l) => l.kind === 'plugin')) {
      expect(getProvider(listing.ref), `${listing.id} → ${listing.ref}`).toBeDefined();
    }
  });

  it('every workflow listing maps to a real workflow template', () => {
    const templateIds = new Set(WORKFLOW_TEMPLATES.map((template) => template.id));
    // The builder listing has no template by design; everything else must resolve.
    for (const listing of MARKETPLACE_LISTINGS.filter((l) => l.kind === 'workflow' && l.ref !== 'builder')) {
      expect(templateIds.has(listing.ref), `${listing.id} → ${listing.ref}`).toBe(true);
    }
  });

  it('a plugin listing cannot be available while its provider is not', () => {
    for (const listing of MARKETPLACE_LISTINGS.filter((l) => l.kind === 'plugin')) {
      const provider = INTEGRATION_PROVIDERS.find((p) => p.id === listing.ref)!;
      if (listing.status === 'available') expect(provider.status).toBe('available');
      else expect(provider.status).not.toBe('available');
    }
  });

  it('every coming-soon listing explains itself', () => {
    for (const listing of MARKETPLACE_LISTINGS.filter((l) => l.status === 'coming_soon')) {
      expect(listing.blockedReason, listing.id).toBeTruthy();
      expect((listing.blockedReason ?? '').length, listing.id).toBeGreaterThan(30);
    }
  });

  it('every listing has a unique id and a surface route', () => {
    const ids = MARKETPLACE_LISTINGS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const listing of MARKETPLACE_LISTINGS) {
      expect(listing.surface.startsWith('/'), listing.id).toBe(true);
      expect(listing.tags.length, listing.id).toBeGreaterThan(0);
    }
  });

  it('the status vocabulary is the only one used', () => {
    for (const listing of MARKETPLACE_LISTINGS) {
      expect(['available', 'beta', 'coming_soon']).toContain(listing.status);
      expect(statusLabel(listing.status)).toBeTruthy();
    }
  });
});

describe('connect provider test references resolve', () => {
  it('every test file named by a provider exists on disk', () => {
    for (const provider of INTEGRATION_PROVIDERS) {
      for (const file of provider.tests) {
        expect(fs.existsSync(path.join(process.cwd(), file)), `${provider.id} → ${file}`).toBe(true);
      }
    }
  });
});
