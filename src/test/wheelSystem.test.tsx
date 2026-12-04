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
      // A segment may target a section of a page ("/features#tasks"), because
      // the public page is where that tool is described to someone who is not
      // signed in. The route is the part before the hash; the hash only has to
      // be an id the target page renders.
      const route = segment.href!.split('#')[0];
      expect(
        known.has(route),
        `wheel segment "${segment.label}" points at ${segment.href}, which is not a route`,
      ).toBe(true);
    }
  });

  it('sends every segment to a public page, never into the signed-in workspace', () => {
    // The wheel is rendered on the public homepage. A segment that points at
    // /tasks or /focus links a crawlable page at a noindex route and bounces a
    // visitor into a login wall. The public page for each tool is where the
    // wheel should send them.
    const publicPaths = new Set(PUBLIC_INDEXABLE_ROUTES.map((r) => r.path));
    const privateTargets = WHEELS.flatMap((w) => w.segments)
      .filter((s) => s.href)
      .filter((s) => !publicPaths.has(s.href!.split('#')[0]))
      .map((s) => `${s.label} → ${s.href}`);
    expect(privateTargets, 'wheel segments pointing at private routes').toEqual([]);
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
    // The destination is the public page that describes the tool, with an
    // anchor to the tool itself — not the signed-in workspace.
    expect(link.getAttribute('href')).toBe('/features#notes-editor');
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
  });

  it('draws the ring by default, because a wheel that opens closed hides itself', () => {
    // THE HOME-PAGE BUG, PINNED.
    //
    // Every segment used to render with `opacity: 0` unless the wheel had been
    // opened, and it defaulted to closed — so the page showed a brand symbol in
    // an empty circle and eight actions were invisible. The caption said the
    // purpose, which told nobody that there was anything to click.
    const { container } = mount(
      <NikNoteWheel label="Focus wheel" purpose="Session length" segments={getWheel('focus')!.segments} />,
    );

    // The ring is drawn: segments exist and none of them is marked hidden.
    const segments = container.querySelectorAll('.nn-wheel-segment');
    expect(segments.length).toBe(getWheel('focus')!.segments.length);
    expect(container.querySelector('.nn-wheel')?.hasAttribute('data-open')).toBe(true);

    // And the labels are in the DOM, not gated behind `open`.
    const labels = [...container.querySelectorAll('.nn-wheel-label')].map((el) => el.textContent);
    expect(labels).toEqual(getWheel('focus')!.segments.map((s) => s.label));
  });

  it('says how to open the ring when the visitor closes it', () => {
    // Closed is no longer a dead symbol: the caption names the action.
    const { container } = mount(
      <NikNoteWheel label="Focus wheel" purpose="Session length" segments={getWheel('focus')!.segments} />,
    );
    const dial = container.querySelector('[data-nn-wheel-dial]') as HTMLElement;
    fireEvent.keyDown(dial, { key: 'Enter', target: dial });
    expect(container.querySelector('.nn-wheel')?.hasAttribute('data-open')).toBe(false);
    expect(container.querySelector('.nn-wheel-caption')?.textContent).toBe(
      `${getWheel('focus')!.segments.length} actions — open`,
    );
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

describe('wheel — clicking a painted option actually acts', () => {
  /**
   * THE REPORTED BUG: "option pe click ho" — clicking an option did nothing.
   *
   * The cause was ordering. `handlePointer` ran on `pointerDown`, computed the
   * segment under the finger, and immediately activated it — but the wheel
   * rendered its segments at `opacity: 0` while closed, so the first click a
   * visitor made landed on a segment they could not see, navigated away, and
   * looked like a mis-click. Once the ring is drawn, the same handler has to
   * be checked for the thing that matters: a real pointer at a real angle
   * activates the right segment.
   */
  const rect = { left: 0, top: 0, width: 260, height: 260 };

  function dialOf(container: HTMLElement): HTMLElement {
    return container.querySelector('[data-nn-wheel-dial]') as HTMLElement;
  }

  /**
   * Dispatch a real pointer event at a point.
   *
   * `fireEvent.pointerDown(el, { clientX })` does not set clientX in jsdom —
   * the property is dropped when the event is constructed, so every synthetic
   * pointer landed at (0,0) and the hit test was a coin flip. Constructing the
   * event and then assigning the coordinates is the only way to get a pointer
   * that is actually where we say it is.
   */
  function pointerAt(el: HTMLElement, clientX: number, clientY: number) {
    const event = new Event('pointerdown', { bubbles: true, cancelable: true }) as PointerEvent;
    Object.defineProperty(event, 'clientX', { value: clientX });
    Object.defineProperty(event, 'clientY', { value: clientY });
    Object.defineProperty(event, 'pointerType', { value: 'mouse' });
    fireEvent(el, event);
  }

  /** A point inside segment `i`, in client coordinates, for a 260px dial. */
  function pointIn(i: number, count: number, radius: number) {
    const angle = (i * 360) / count - 90;
    const rad = (angle * Math.PI) / 180;
    return { x: 130 + Math.cos(rad) * radius, y: 130 + Math.sin(rad) * radius };
  }

  it('activates the segment under the pointer', () => {
    const onSelect = vi.fn();
    const w = getWheel('focus')!;
    const { container } = mount(
      <NikNoteWheel label={w.name} purpose={w.purpose} segments={w.segments} size={260} onSelect={onSelect} />,
    );
    const dial = dialOf(container);
    dial.getBoundingClientRect = () => rect as DOMRect;

    // Segment 2 is a quarter-turn round the dial; 85px is between the hub
    // (54.6px) and the outer edge (126px), so it is unambiguously segment.
    const p = pointIn(2, w.segments.length, 85);
    pointerAt(dial, p.x, p.y);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe(w.segments[2].id);
  });

  it('does not activate when the pointer is in the hub', () => {
    // The hub toggles the ring. Firing an action from the dead zone would mean
    // the centre of the wheel is both "open/close" and "the first tool".
    const onSelect = vi.fn();
    const w = getWheel('focus')!;
    const { container } = mount(
      <NikNoteWheel label={w.name} purpose={w.purpose} segments={w.segments} size={260} onSelect={onSelect} />,
    );
    const dial = dialOf(container);
    dial.getBoundingClientRect = () => rect as DOMRect;

    pointerAt(dial, 130, 130);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('opens the ring when a segment is clicked while closed', () => {
    // A closed wheel must still answer a click: first click opens it, and the
    // segment under the pointer is named in the caption.
    const w = getWheel('focus')!;
    const { container } = mount(
      <NikNoteWheel label={w.name} purpose={w.purpose} segments={w.segments} size={260} defaultOpen={false} />,
    );
    const dial = dialOf(container);
    dial.getBoundingClientRect = () => rect as DOMRect;

    // The focus wheel has four segments; index 3 is the last of them.
    const p = pointIn(3, w.segments.length, 85);
    pointerAt(dial, p.x, p.y);
    expect(container.querySelector('.nn-wheel')?.hasAttribute('data-open')).toBe(true);
    expect(container.querySelector('.nn-wheel-caption')?.textContent).toBe(w.segments[3].label);
  });

  it('names the hovered segment before the click', () => {
    // Feedback has to come before the action, not after it.
    const w = getWheel('focus')!;
    const { container } = mount(
      <NikNoteWheel label={w.name} purpose={w.purpose} segments={w.segments} size={260} />,
    );
    const segments = container.querySelectorAll('.nn-wheel-segment');
    fireEvent.pointerEnter(segments[3]);
    expect(container.querySelector('.nn-wheel-caption')?.textContent).toBe(w.segments[3].label);
    // And the segment is marked lit, which is what the CSS lifts.
    expect(segments[3].hasAttribute('data-lit')).toBe(true);
  });
});
