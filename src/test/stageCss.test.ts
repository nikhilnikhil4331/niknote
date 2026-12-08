// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const study = readFileSync('src/components/study/study.css', 'utf8');
const views = readFileSync('src/components/study/StudyViews.tsx', 'utf8');

/**
 * The rewrite of VideoStage traded a static card for a camera, and a camera is
 * only worth having if the CSS actually exists. These assertions keep the two
 * halves of that change together: every class the component renders must be
 * styled somewhere, and the motion must degrade to stillness for people who
 * asked their machine for less of it.
 */
describe('the stage camera has real styling behind it', () => {
  it('styles the camera and the grid it moves across', () => {
    expect(study).toMatch(/\.nn-stage-camera\s*\{/);
    expect(study).toMatch(/\.nn-stage-grid\s*\{/);
    // a camera without a transform origin zooms from the corner, which reads as
    // a layout bug rather than a push-in
    const cam = study.slice(study.indexOf('.nn-stage-camera'));
    expect(cam.slice(0, cam.indexOf('\n}'))).toMatch(/transform-origin/);
  });

  it('styles the spoken word differently from the unspoken ones', () => {
    expect(study).toMatch(/\.nn-word\b/);
    expect(study).toMatch(/\.nn-word\.is-spoken/);
  });

  it('renders exactly the classes it styles', () => {
    for (const cls of ['nn-stage-camera', 'nn-stage-grid', 'nn-word', 'is-spoken']) {
      expect(views).toContain(cls);
      expect(study).toContain(cls);
    }
  });

  it('drives the camera from the shot, not from a CSS animation', () => {
    // A keyframe animation would play once on mount and be wrong from the
    // second scene onward; the transform has to come from shotAt(scene, time).
    expect(views).toContain('shotAt(');
    expect(views).toMatch(/scale\(/);
    expect(views).toMatch(/translate3d\(/);
  });

  it('stops moving for prefers-reduced-motion', () => {
    const reduced = study.slice(study.indexOf('prefers-reduced-motion'));
    expect(reduced).toContain('nn-stage-camera');
  });
});
