// ============================================================
// The home hero.
//
// The old dashboard opened with a greeting card, a quick-action strip, a
// spaces grid, note tabs, a rail with a timer, and an analytics block — all
// above the fold at once. It answered every question at the same volume, so
// it answered none.
//
// This hero does one job: say what NikNote is, in the brand's own lettering,
// and offer the two actions that matter. Everything else on the page starts
// below it.
//
// Number handling is deliberate: the compass wheel already owns "go here"
// navigation, so the hero numbers are read-only facts. A number that does
// nothing when tapped is decoration; a number that navigates is a control.
// ============================================================

import React from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { NikNoteWheel } from '@/components/brand/NikNoteWheel';
import { workspaceWheel } from '@/content/wheels';

interface HomeHeroProps {
  name: string;
  noteCount: number;
  doneToday: number;
  streakDays: number;
  onWrite: () => void;
  onAddTask: () => void;
}

export const HomeHero: React.FC<HomeHeroProps> = ({
  name, noteCount, doneToday, streakDays, onWrite, onAddTask,
}) => (
  <section className="nn-hero" aria-labelledby="nn-hero-title">
    <div className="nn-hero-copy">
      <p className="nn-hero-eyebrow">
        {name ? `Welcome back, ${name}` : 'Welcome back'}
      </p>

      {/* The break is presentation, not content. A <br> here made the
          accessible name "Make roomfor ideas"; the spans keep the line
          structure and the real space between the words. */}
      <h1 id="nn-hero-title" className="nn-hero-title">
        <span className="nn-hero-line">Make room</span>{' '}
        <span className="nn-hero-line">
          for <em>ideas</em>
        </span>
      </h1>

      <p className="nn-hero-lede">
        NikNote is your space to capture thoughts, build better ideas and keep
        what matters.
      </p>

      <div className="nn-hero-actions">
        <button type="button" className="nn-hero-btn" onClick={onWrite}>
          Start writing
          <ArrowRight size={17} aria-hidden />
        </button>
        <button
          type="button"
          className="nn-hero-plus"
          onClick={onAddTask}
          aria-label="Add a task"
          title="Add a task"
        >
          <Plus size={22} aria-hidden />
        </button>
      </div>

      {/* Read-only facts. The wheel is the navigable surface. */}
      <dl className="nn-hero-facts">
        <div>
          <dt>Notes</dt>
          <dd>{noteCount}</dd>
        </div>
        <div>
          <dt>Done today</dt>
          <dd>{doneToday}</dd>
        </div>
        <div>
          <dt>Day streak</dt>
          <dd>{streakDays}</dd>
        </div>
      </dl>
    </div>

    <div className="nn-hero-wheel">
      <NikNoteWheel
        label={workspaceWheel.name}
        purpose={workspaceWheel.purpose}
        segments={workspaceWheel.segments}
        size={268}
      />
    </div>
  </section>
);

export default HomeHero;
