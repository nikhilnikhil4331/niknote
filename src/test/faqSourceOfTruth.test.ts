// ============================================================
// The FAQ copy has exactly one source.
//
// src/content/faq.ts holds the plain strings. SiteFaq.tsx renders them and
// the homepage's FAQPage JSON-LD is generated from them. If either side grows
// its own copy of the text, the structured data stops describing the visible
// page — which is a policy violation, not a cosmetic drift.
// ============================================================

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAQ_ENTRIES, faqPageJsonLd } from '@/content/faq';

const read = (p: string) => readFileSync(p, 'utf8');

describe('FAQ copy has a single source', () => {
  it('SiteFaq derives its items from the shared module', () => {
    const src = read('src/components/site/SiteFaq.tsx');
    expect(src).toContain("from '@/content/faq'");
    expect(src).toContain('FAQ_ENTRIES.map');
    // No hand-written question strings left behind.
    expect(src).not.toMatch(/question:\s*['"][A-Z]/);
  });

  it('every entry has a question, an answer, and no placeholder text', () => {
    expect(FAQ_ENTRIES.length).toBeGreaterThanOrEqual(5);
    for (const entry of FAQ_ENTRIES) {
      expect(entry.question.trim().length, entry.id).toBeGreaterThan(12);
      expect(entry.answer.trim().length, entry.id).toBeGreaterThan(60);
      expect(entry.question).not.toMatch(/lorem|TODO|TBD|xxx/i);
      expect(entry.answer).not.toMatch(/lorem|TODO|TBD|xxx/i);
    }
  });

  it('ids are unique', () => {
    const ids = FAQ_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('the generated JSON-LD covers every visible entry', () => {
    const ld = faqPageJsonLd('https://www.niknote.online/');
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(FAQ_ENTRIES.length);
    ld.mainEntity.forEach((q, i) => {
      expect(q.name).toBe(FAQ_ENTRIES[i].question);
      expect(q.acceptedAnswer.text).toBe(FAQ_ENTRIES[i].answer);
    });
  });

  it('makes no rating, review or ranking claim', () => {
    // These would have to be invented, and they are on the prohibited list.
    const all = FAQ_ENTRIES.map((e) => `${e.question} ${e.answer}`).join(' ');
    const banned = [/\b\d+(\.\d+)?\s*stars?\b/i, /\b#1\b/, /\bbest in\b/i, /\bguarantee/i];
    const hits = banned.filter((re) => re.test(all)).map((re) => re.source);
    expect(hits, `unverifiable claims: ${hits.join(', ')}`).toEqual([]);
  });

  it('quotes only the two prices that are actually published', () => {
    const all = FAQ_ENTRIES.map((e) => e.answer).join(' ');
    const rupees = [...all.matchAll(/₹(\d+)/g)].map((m) => m[1]);
    // ₹49 / 7 days and ₹99 / 30 days are the only plans in the product.
    expect([...new Set(rupees)].sort()).toEqual(['49', '99']);
  });
});
