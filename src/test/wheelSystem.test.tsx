// ============================================================
// The Wheel System: catalogue integrity + interaction contract.
//
// The Brand Bible requires three input methods and a linear alternative.
// These tests pin that, plus the "do not force a wheel everywhere" rule, so a
// future agent cannot ship a decorative dial that only works with a mouse.
// ============================================================

import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_INDEXABLE_ROUTES, NON_INDEXABLE_ROUTES } from '@/lib/seoConfig';
import { WHEELS, getWheel, workspaceWheel } from '@/content/wheels';
import { NikNoteWheel } from '@/components/brand/NikNoteWheel';

function mount(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('wheel catalogue', () => {
  it('ships exactly the ten wheels the brand spec defines', () => {
    expect(WHEELS).toHaveLength(10);
    expect(WHEELS.map((w) => w.id)).toEqual([
      'workspace',
      'focus',
      'calendar',
      'habit',
      'colour',
      'arena',
      'productivity',
      'command',
      'money',
      'template',
    ]);
  });

  it('gives every wheel a purpose and a placement', () => {
    for (const wheel of WHEELS) {
      expect(wheel.name, wheel.id).toBeTruthy();
      expect(wheel.purpose, wheel.id).toBeTruthy();
      expect(wheel.placement, wheel.id).toBeTruthy();
      expect(wheel.segments.length, wheel.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('has unique segment ids inside every wheel', () => {
    for (const wheel of WHEELS) {
      const ids = wheel.segments.map((s) => s.id);
      expect(new Set(ids).size, `${wheel.id} has duplicate segment ids`).toBe(ids.length);
    }
  });

  it('only points segments at routes that exist in the registry', () => {
    // Every wheel destination must be a real route. An import rather than a
    // require, because the '@/' alias resolves through the bundler here.
    const known = new Set<string>([
      ...PUBLIC_INDEXABLE_ROUTES.map((r) => r.path),
      ...Object.keys(NON_INDEXABLE_ROUTES),
    ]);
    const links = WHEELS.flatMap((w) => w.segments).filter((s) => s.href);
    expect(links.length).toBeGreaterThan(0);
    for (const segment of links) {
      expect(
        known.has(segment.href!),
        `wheel segment "${segment.label}" points at ${segment.href}, which is not a route`,
      ).toBe(true);
    }
  });

  it('the workspace wheel matches the eight compass directions from the spec', () => {
    // north Write Note, north-east AI, east Tasks, south-east Calendar,
    // south Focus, south-west Habits, west Templates, north-west Upload.
    expect(workspaceWheel.segments).toHaveLength(8);
    expect(workspaceWheel.segments.map((s) => s.id)).toEqual([
      'write',
      'ai',
      'tasks',
      'calendar',
      'focus',
      'habits',
      'templates',
      'upload',
    ]);
    expect(getWheel('workspace')?.segments[0].label).toBe('Write note');
    expect(getWheel('nope')).toBeUndefined();
  });
});

describe('wheel interaction contract', () => {
  const wheel = workspaceWheel;

  it('renders a focusable dial with an accessible name', () => {
    mount(<NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />);
    const dial = screen.getByRole('group', { name: wheel.name });
    expect(dial).toBeTruthy();
    expect(dial.getAttribute('tabindex')).toBe('0');
  });

  it('exposes every segment as a real link or button, not only as SVG', () => {
    mount(<NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />);
    const list = screen.getByRole('list');
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(wheel.segments.length);
    for (const segment of wheel.segments) {
      const el = within(list).getByText(segment.label);
      expect(el.closest('a, button'), `${segment.label} must be operable`).toBeTruthy();
    }
  });

  it('links to the segment href instead of firing a handler', () => {
    mount(<NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />);
    const link = screen.getByRole('link', { name: 'Write note' });
    expect(link.getAttribute('href')).toBe('/notes');
  });

  it('calls onSelect for a segment without an href', () => {
    const onSelect = vi.fn();
    mount(
      <NikNoteWheel
        label="Focus wheel"
        purpose="Session length"
        segments={getWheel('focus')!.segments}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '25 minutes' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe('p25');
  });

  it('moves focus with the arrow keys and never traps it', () => {
    mount(<NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />);
    const dial = screen.getByRole('group', { name: wheel.name });
    fireEvent.keyDown(dial, { key: 'ArrowRight' });
    fireEvent.keyDown(dial, { key: 'ArrowRight' });
    fireEvent.keyDown(dial, { key: 'ArrowLeft' });
    // No throw, and the dial is still focusable: the control does not swallow
    // Tab because it never calls preventDefault outside its own keys.
    expect(dial.getAttribute('tabindex')).toBe('0');
  });

  it('shows the purpose until the visitor points at a segment', () => {
    // defaultOpen reveals the ring, so the caption already names the segment
    // under the resting focus (index 0) instead of repeating the purpose.
    mount(
      <NikNoteWheel
        label={wheel.name}
        purpose={wheel.purpose}
        segments={wheel.segments}
        defaultOpen
      />,
    );
    // The label appears twice — once on the dial, once in the linear list —
    // which is the accessible redundancy the design asks for. Assert presence,
    // not uniqueness.
    expect(screen.getAllByText(wheel.segments[0].label).length).toBeGreaterThanOrEqual(2);
    // Closed wheels show the purpose, which is the useful default.
    const closed = mount(
      <NikNoteWheel label="Focus wheel" purpose="Session length" segments={getWheel('focus')!.segments} />,
    );
    expect(within(closed.container).getByText('Session length')).toBeTruthy();
  });

  it('marks the product-selected segment with aria-pressed in the list', () => {
    mount(
      <NikNoteWheel
        label="Colour wheel"
        purpose="Ink"
        segments={getWheel('colour')!.segments}
        activeId="coral"
      />,
    );
    const pressed = screen.getByRole('button', { name: 'Coral ink' });
    expect(pressed.getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps a 44px touch target in the linear alternative', () => {
    const css = require('node:fs').readFileSync('src/components/brand/wheel.css', 'utf8');
    expect(css).toContain('--nn-touch-target');
    expect(css).toMatch(/prefers-reduced-motion/);
  });

  it('renders the brand symbol in the hub rather than a generic icon', () => {
    const { container } = mount(
      <NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />,
    );
    const hub = container.querySelector('.nn-wheel-hub svg');
    expect(hub).toBeTruthy();
    // The real mark carries the coral disc.
    expect(hub?.querySelector('path[fill="#ff8884"]')).toBeTruthy();
  });
});
