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

  it('gives assistive tech one list of actions, not two', () => {
    // The dial is a *picture* of the control and the launcher is the control.
    // Without this the same eight actions were exposed twice — once from the
    // <a>/<button> tucked inside the SVG and once from the launcher — so a
    // screen reader read "Write note, Write note, AI assistant, AI assistant".
    // The petals stay pressable for the pointer; they leave the tab order and
    // the accessibility tree.
    const { container } = mount(
      <NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />,
    );
    const dial = screen.getByRole('group', { name: wheel.name });
    expect(dial).toBeTruthy();
    expect(dial.getAttribute('tabindex')).toBeNull();

    const svg = container.querySelector('.nn-wheel-svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    for (const petal of svg.querySelectorAll('a, button')) {
      expect(petal.getAttribute('tabindex'), 'petals must not be a second tab stop').toBe('-1');
    }

    // The launcher is the real one: eight named, focusable controls.
    const launches = [...container.querySelectorAll('.nn-wheel-launch')];
    expect(launches.length).toBe(wheel.segments.length);
    for (const el of launches) {
      expect(el.getAttribute('tabindex')).not.toBe('-1');
      expect(el.textContent?.trim()).toBeTruthy();
    }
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

  it('does not trap the keyboard: every action is in the normal tab order', () => {
    // A radial control is allowed to listen for arrows, but it must never
    // preventDefault Tab or swallow keys that belong to the browser. The new
    // wheel has no key handler at all — native anchor/button behaviour is the
    // specification — so the only thing worth pinning is that the stops exist
    // and the dial itself is not a focus trap.
    const { container } = mount(
      <NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />,
    );
    const dial = screen.getByRole('group', { name: wheel.name });
    fireEvent.keyDown(dial, { key: 'Tab' });
    // The launcher is the tab order. The petals inside the aria-hidden SVG are
    // pointer-only on purpose (tabIndex -1), so walking Tab does not traverse
    // the same eight actions twice.
    const reaches = container.querySelectorAll('.nn-wheel-launch');
    expect(reaches.length).toBe(wheel.segments.length);
    for (const el of reaches) expect(el.getAttribute('tabindex')).not.toBe('-1');
  });

  it('shows the purpose, and every action name, without needing a hover', () => {
    // The names left the petals because 11px text on a brand fill could not be
    // read at 158px. They live in the launcher now, which means every name is
    // present at rest — not revealed on hover, not announced only after a
    // pointer arrives.
    const { container } = mount(
      <NikNoteWheel label={wheel.name} purpose={wheel.purpose} segments={wheel.segments} />,
    );
    expect(screen.getByText(wheel.purpose)).toBeTruthy();
    const names = [...container.querySelectorAll('.nn-wheel-launch')].map((el) => el.textContent?.trim());
    expect(names).toEqual(wheel.segments.map((s) => s.label));
  });

  it('draws every petal and every name on mount, with no open/close state', () => {
    // THE HOME-PAGE BUG, PINNED.
    //
    // Every segment used to render at `opacity: 0` unless the wheel had been
    // opened, and it defaulted to closed — so the page showed a brand symbol in
    // an empty circle and eight actions were invisible. Then, once drawn, the
    // only affordance that looked pressable was the hub, which toggled that
    // state and fired nothing.
    //
    // There is no state to get wrong now: the bloom is always drawn and every
    // name is always in the launcher.
    const focus = getWheel('focus')!;
    const { container } = mount(
      <NikNoteWheel label="Focus wheel" purpose="Session length" segments={focus.segments} />,
    );

    const petals = container.querySelectorAll('.nn-wheel-segment');
    expect(petals.length).toBe(focus.segments.length);
    // No collapsed mode exists to hide them behind.
    expect(container.querySelector('.nn-wheel')?.hasAttribute('data-open')).toBe(false);
    expect(container.querySelector('.nn-wheel-caption')).toBeNull();

    const names = [...container.querySelectorAll('.nn-wheel-launch')].map((el) => el.textContent?.trim());
    expect(names).toEqual(focus.segments.map((s) => s.label));
  });

  it('keeps the hub decorative — the logo is not a button', () => {
    // Clicking the hub used to collapse the ring. Because the hub was the only
    // painted thing that changed on hover, it read as "the button", so people
    // pressed it, the ring collapsed, and nothing opened. It is a picture now.
    const { container } = mount(
      <NikNoteWheel label="Focus wheel" purpose="Session length" segments={getWheel('focus')!.segments} />,
    );
    const hub = container.querySelector('.nn-wheel-hub');
    expect(hub).toBeTruthy();
    expect(hub?.getAttribute('aria-hidden')).toBe('true');
    expect(hub?.closest('a, button')).toBeNull();
    // And the mark inside it is upright: no rotate transform on the hub.
    const css = require('node:fs').readFileSync('src/components/brand/wheel.css', 'utf8');
    const hubRule = css.slice(css.indexOf('.nn-wheel-hub {'), css.indexOf('.nn-wheel[data-entered] .nn-wheel-hub'));
    expect(hubRule).not.toMatch(/rotate\(180deg\)/);
    expect(hubRule).not.toContain('padding: 10% 0 0');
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
   * THE REPORTED BUG: "select karne pe kuch open nahi ho rha".
   *
   * The old component did its own hit test on `pointerDown`, found the segment
   * under the finger, and then returned without doing anything for anything
   * with an `href` — on the assumption that an <a> wrapped the petal. It never
   * did. The links only existed in a collapsed <details> further down the page,
   * so the wheel that looked like eight buttons was eight pictures.
   *
   * These tests assert the thing that failed: pressing a petal performs the
   * action. Not that a handler exists somewhere — that a click on the element
   * the visitor sees has an effect.
   */
  it('every petal is a real link or button inside the SVG', () => {
    // Not a <g> with a pointer handler: a real element, so the browser does
    // the hit testing and the painted shape is what you press.
    const { container } = mount(
      <NikNoteWheel label={workspaceWheel.name} purpose={workspaceWheel.purpose} segments={workspaceWheel.segments} />,
    );
    const svg = container.querySelector('.nn-wheel-svg')!;
    const petals = svg.querySelectorAll('a, button');
    expect(petals.length).toBe(workspaceWheel.segments.length);
    // Each carries its label as a title, for the pointer's tooltip; the
    // accessible name lives on the launcher so it is announced only once.
    for (const p of petals) expect(p.querySelector('title')?.textContent).toBeTruthy();
  });

  it('a link petal points at its route, so clicking it navigates', () => {
    const { container } = mount(
      <NikNoteWheel label={workspaceWheel.name} purpose={workspaceWheel.purpose} segments={workspaceWheel.segments} />,
    );
    const svg = container.querySelector('.nn-wheel-svg')!;
    const first = svg.querySelector('a')!;
    expect(first.getAttribute('href')).toBe(workspaceWheel.segments[0].href);
  });

  it('a button petal fires onSelect, which is what the old wheel swallowed', () => {
    const onSelect = vi.fn();
    const w = getWheel('focus')!;
    const { container } = mount(
      <NikNoteWheel label={w.name} purpose={w.purpose} segments={w.segments} onSelect={onSelect} />,
    );
    const svg = container.querySelector('.nn-wheel-svg')!;
    const buttons = svg.querySelectorAll('button');
    expect(buttons.length).toBe(w.segments.length);
    fireEvent.click(buttons[2]);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe(w.segments[2].id);
  });

  it('a chosen segment lights in the wheel and in the launcher together', () => {
    // The two views are one control. Hovering the petal must light the name,
    // and hovering the name must light the petal, or the wheel reads as a
    // picture sitting next to a list.
    const { container } = mount(
      <NikNoteWheel label={workspaceWheel.name} purpose={workspaceWheel.purpose} segments={workspaceWheel.segments} />,
    );
    const petals = container.querySelectorAll('.nn-wheel-segment');
    const launches = container.querySelectorAll('.nn-wheel-launch');

    fireEvent.pointerEnter(petals[3]);
    expect(petals[3].hasAttribute('data-lit')).toBe(true);
    expect(launches[3].classList.contains('is-lit')).toBe(true);

    fireEvent.pointerLeave(petals[3]);
    expect(petals[3].hasAttribute('data-lit')).toBe(false);

    fireEvent.pointerEnter(launches[5]);
    expect(petals[5].hasAttribute('data-lit')).toBe(true);
    expect(launches[5].classList.contains('is-lit')).toBe(true);
  });

  it('draws one icon per petal instead of a text label', () => {
    // THE OTHER REPORTED BUG: "text katne ka lag raha".
    // 11px words sat on brand fills; "AI assistant" wrapped to three lines and
    // "Focus timer" ran past the rim on the 158px home dial.
    const { container } = mount(
      <NikNoteWheel label={workspaceWheel.name} purpose={workspaceWheel.purpose} segments={workspaceWheel.segments} />,
    );
    const glyphs = container.querySelectorAll('.nn-wheel-glyph');
    expect(glyphs.length).toBe(workspaceWheel.segments.length);
    // No SVG <text> anywhere in the dial: text belongs in the launcher, where
    // it can wrap, scale and be read by a screen reader.
    expect(container.querySelector('.nn-wheel-svg text')).toBeNull();
  });
});
