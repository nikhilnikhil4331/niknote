// ============================================================
// The study panel, inside the editor.
//
// PDF-to-video used to be a page of its own. That is the wrong shape for the
// job: a reader uploads a chapter, gets a summary, and then wants it IN the
// note they are writing — plus a sketch of the diagram, plus a two-line
// summary they can read at a glance. Making them copy between screens is the
// step where the feature stops being used.
//
// So this panel does three things without leaving the editor:
//
//   read      a PDF (or pasted text) through the same pipeline the Studio uses
//   watch     the narrated walkthrough, with its diagrams
//   keep      insert the summary, the diagrams, or a sketch of one, as blocks
//
// It is deliberately the Studio's engine, not a second implementation: one
// analyse(), one set of frames, one narrator. A second version would drift.
// ============================================================

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Clock3, FileText, Film, Loader2, Network, Pause, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { analyse } from '@/lib/study/analyse';
import { createNarrator, pickVoice, sceneAt, type NarrationState } from '@/lib/study/narrate';
import { VideoStage } from '@/components/study/StudyViews';
import { assemble, openPdfPipeline, validatePdf } from '@/lib/pdfPipeline';
import { requestPaidHandwritingVision } from '@/lib/paidHandwritingVision';
import { supabase } from '@/integrations/supabase/client';
import { usePremiumContext } from '@/contexts/PremiumContext';
import type { Block } from '@/types/block';

export interface StudyPanelProps {
  /**
   * Insert blocks into the open note. The editor owns block ids, so the panel
   * hands over shape and lets the editor mint them.
   */
  onInsert: (blocks: StudyBlock[]) => void;
  className?: string;
}

type Phase = 'idle' | 'reading' | 'ready' | 'error';

/**
 * What the panel hands to the editor: enough to describe the block, with the
 * id left to the editor. `type` and `content` are required because every block
 * has them; everything else is per-kind payload.
 */
export type StudyBlock = Pick<Block, 'type' | 'content'> & Partial<Omit<Block, 'type' | 'content'>>;

async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session?.access_token);
}

export const StudyPanel: React.FC<StudyPanelProps> = ({ onInsert, className }) => {
  // The video quota is the one limit the upgrade page states as a number
  // ("3 free"), so it has to be charged here — at the point the video is
  // actually built — not when the player is opened. Reading a PDF is free;
  // turning it into a narrated walkthrough is what costs a credit.
  const { isPremium, checkFeatureAccess, incrementUsage } = usePremiumContext();
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [result, setResult] = useState<ReturnType<typeof analyse> | null>(null);
  const [pasted, setPasted] = useState('');
  const [dragging, setDragging] = useState(false);

  // player
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [narrState, setNarrState] = useState<NarrationState>('idle');
  const tickRef = useRef<number | null>(null);
  const narratorRef = useRef<ReturnType<typeof createNarrator> | null>(null);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scenes = result?.script.scenes ?? [];
  const activeIndex = useMemo(() => sceneAt(scenes, time), [scenes, time]);
  const activeScene = scenes[activeIndex];
  const activeFrame = result?.script.frames.find((f) => f.sceneId === activeScene?.id);

  const run = useCallback(async (pages: string[], name: string) => {
    if (!pages.some((p) => p.trim().length)) {
      setError('Nothing readable came out of that. Try pasting the text instead.');
      setPhase('error');
      return;
    }
    // Charge the quota before doing the work. Charging after would let a user
    // whose credit just ran out spend minutes reading a 200-page PDF and then
    // be told no.
    if (!isPremium) {
      const access = checkFeatureAccess('study_video');
      if (!access.allowed) {
        setError(
          `You have used all ${access.limit} free study videos this month. ` +
          'Premium makes them unlimited.',
        );
        setQuotaError('used-up');
        setPhase('error');
        return;
      }
      const charged = await incrementUsage('study_video');
      if (!charged) {
        setError('Could not check your video allowance. Try again in a moment.');
        setPhase('error');
        return;
      }
    }
    setQuotaError(null);

    setProgress('Working out what matters…');
    await new Promise((r) => setTimeout(r, 16));
    setResult(analyse(pages, name || 'Document'));
    setTitle(name || 'Document');
    setPhase('ready');
    setProgress('');
    setTime(0);
  }, [isPremium, checkFeatureAccess, incrementUsage]);

  const readFile = useCallback(async (file: File) => {
    setError(null);
    setResult(null);
    setPhase('reading');
    setProgress('Opening the file…');

    const invalid = validatePdf(file);
    if (invalid) { setError(invalid); setPhase('error'); return; }

    try {
      const ocr = async (imageBase64: string): Promise<string[]> => {
        if (!(await hasSession())) {
          throw Object.assign(new Error('This page is a scan, and reading scans needs you to be signed in.'), { status: 422 });
        }
        const data = await requestPaidHandwritingVision('ocr', imageBase64);
        if (!data?.success) throw Object.assign(new Error(data?.error || 'Text unclear on this page'), { status: 422 });
        return data.lines as string[];
      };

      const handle = await openPdfPipeline(file, ocr);
      setProgress(`Reading ${handle.pageCount} page${handle.pageCount === 1 ? '' : 's'}…`);
      const list = await handle.run((page) => {
        if (page.status === 'processing') setProgress(`Scanning page ${page.index + 1} of ${handle.pageCount}…`);
        else if (page.status === 'done' && page.kind === 'scan') setProgress(`Read page ${page.index + 1} of ${handle.pageCount}…`);
      });

      const pages = assemble(list).join('\n').split(/\n{2,}/).filter(Boolean);
      const failed = list.filter((p) => p.status === 'failed').map((p) => p.index + 1);
      if (failed.length && pages.length) setProgress(`Page${failed.length > 1 ? 's' : ''} ${failed.join(', ')} could not be read — the rest is complete.`);
      await run(pages, file.name.replace(/\.pdf$/i, ''));
    } catch (e) {
      const message = (e as Error).message?.toLowerCase().includes('password')
        ? 'This PDF is password-protected. Remove the password and try again.'
        : `Could not read that PDF: ${(e as Error).message || 'unknown error'}`;
      setError(message);
      setPhase('error');
    }
  }, [run]);

  // ------------------------------------------------------------- narration --
  const stop = useCallback(() => {
    if (tickRef.current) { window.clearInterval(tickRef.current); tickRef.current = null; }
    narratorRef.current?.cancel();
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    if (!scenes.length) return;
    if (playing) { stop(); return; }

    if (!narratorRef.current) {
      narratorRef.current = createNarrator(
        {
          onState: setNarrState,
          onSceneEnd: () => {
            setTime((t) => {
              const next = scenes[sceneAt(scenes, t) + 1];
              if (!next) { stop(); return result?.script.durationSeconds ?? t; }
              return next.start;
            });
          },
        },
        { rate: 0.95 },
      );
      voiceRef.current = pickVoice('en');
      if ('speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = () => { voiceRef.current = pickVoice('en'); };
      }
    }

    // Restart from the beginning when the playhead is at the end.
    if (time >= (result?.script.durationSeconds ?? 0) - 0.5) setTime(0);
    setPlaying(true);

    if (voiceOn && activeScene) narratorRef.current.speak(activeIndex, activeScene.narration);

    tickRef.current = window.setInterval(() => {
      setTime((t) => {
        const end = result?.script.durationSeconds ?? 0;
        if (t >= end) { stop(); return end; }
        return t + 0.25;
      });
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, scenes, voiceOn, activeScene, activeIndex, result, stop]);

  const seek = (to: number) => {
    setTime(to);
    if (playing) {
      const at = sceneAt(scenes, to);
      if (voiceOn && scenes[at]) narratorRef.current?.speak(at, scenes[at].narration);
    }
  };

  // ---------------------------------------------------------------- insert --
  const insertSummary = () => {
    if (!result) return;
    const blocks: StudyBlock[] = [
      { type: 'heading2', content: `Summary — ${title}` },
      { type: 'callout', content: result.summary.thesis },
      ...result.summary.keyPoints.slice(0, 5).map((k) => ({ type: 'bullet' as const, content: k.text })),
    ];
    onInsert(blocks);
  };

  const insertShortNote = () => {
    if (!result) return;
    // Five lines: the thesis, the count of ideas, the terms, and the question
    // to keep in mind. This is what someone re-reads a week later.
    const s = result.summary;
    const text = [
      `**${title}** — ${s.wordCount} words, ${result.frames.length} diagram${result.frames.length === 1 ? '' : 's'}`,
      s.thesis,
      s.keyPoints[0] ? `Key: ${s.keyPoints[0].text}` : '',
      s.terms.length ? `Terms: ${s.terms.slice(0, 4).map((t) => t.term).join(', ')}` : '',
      s.questions[0] ? `Ask: ${s.questions[0].text}` : '',
    ].filter(Boolean).join('\n\n');
    onInsert([{ type: 'callout', content: text }]);
  };

  const insertSketch = (kind: 'concept' | 'flow') => {
    if (!result) return;
    const frame = result.frames.find((f) => f.kind === kind) ?? result.frames[0];
    if (!frame) return;
    // A drawing the reader can annotate, seeded from the diagram's own shape:
    // a concept map becomes spokes, a process becomes a chain. Seeding matters
    // — an empty box is a new decision; a rough shape is an invitation.
    const strokes = kind === 'flow' ? seedFlowStrokes(frame.meta.steps?.length ?? 3) : seedRadialStrokes(frame.nodes.filter((n) => n.depth === 1).length);
    onInsert([{ type: 'sketch', content: `${frame.label} — sketch`, sketch: { strokes, ratio: 0.42 } }]);
  };

  return (
    <div className={cn('nn-study-panel', className)}>
      {phase === 'idle' && (
        <>
          <div
            className={cn('nn-study-drop', dragging && 'is-over')}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void readFile(file);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
          >
            <FileText size={20} />
            <strong>Drop a PDF here</strong>
            <span>or tap to choose one. Text pages are read instantly; scans need you signed in.</span>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ''; }}
          />

          <div className="nn-study-or"><span>or paste text</span></div>
          <textarea
            className="nn-study-paste"
            rows={4}
            placeholder="Paste a chapter, an article, your own notes…"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <button
            type="button"
            className="nn-study-go"
            disabled={!pasted.trim()}
            onClick={() => { void run(pasted.split(/\n{2,}/), 'Pasted notes'); }}
          >
            <Sparkles size={14} /> Make the walkthrough
          </button>
        </>
      )}

      {phase === 'reading' && (
        <div className="nn-study-working" role="status">
          <Loader2 size={18} className="nn-spin" />
          <span>{progress || 'Reading…'}</span>
        </div>
      )}

      {phase === 'error' && (
        <div className="nn-study-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
          {quotaError === 'used-up' ? (
            // A limit reached is not a dead end. Say what the way past it is
            // and put the way there on the same line (brand.voice.md).
            <button type="button" onClick={() => { window.location.assign('/upgrade'); }}>
              See Premium
            </button>
          ) : (
            <button type="button" onClick={() => { setPhase('idle'); setError(null); }}>Try again</button>
          )}
        </div>
      )}

      {phase === 'ready' && result && activeScene && (
        <>
          <div className="nn-study-panel-head">
            <div>
              <strong>{title}</strong>
              <span>
                <Clock3 size={11} /> {Math.round(result.script.durationSeconds / 60)} min ·{' '}
                <Film size={11} /> {result.script.scenes.length} scenes ·{' '}
                <Network size={11} /> {result.frames.length} diagrams
              </span>
            </div>
            <button type="button" className="nn-study-reset" onClick={() => { stop(); setPhase('idle'); setResult(null); }}>
              New
            </button>
          </div>

          <VideoStage
            scene={activeScene}
            script={result.script}
            time={time}
            playing={playing}
            diagram={result.diagram}
            frame={activeFrame ? result.frames.find((f) => f.kind === activeFrame.kind) : undefined}
          />

          <div className="nn-study-panel-controls">
            <button type="button" className="nn-study-play" onClick={play} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(1, result.script.durationSeconds)}
              step={0.5}
              value={Math.round(time)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Video position"
            />
            <button
              type="button"
              onClick={() => setVoiceOn((v) => !v)}
              aria-pressed={voiceOn}
              aria-label={voiceOn ? 'Narration on' : 'Narration off'}
              className="nn-study-voice"
            >
              {voiceOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
          </div>
          {narrState === 'unsupported' && (
            <p className="nn-study-hint-text">This browser has no speech voice, so the video plays silently with captions.</p>
          )}

          <div className="nn-study-scenes" aria-label="Chapters">
            {result.script.scenes.map((scene, i) => (
              <button
                key={scene.id}
                type="button"
                className={cn('nn-study-scene', i === activeIndex && 'is-on')}
                onClick={() => seek(scene.start)}
              >
                <span>{scene.title}</span>
                <small>{Math.round(scene.duration)}s</small>
              </button>
            ))}
          </div>

          <div className="nn-study-insert">
            <p>Keep it in this note</p>
            <div>
              <button type="button" onClick={insertSummary}><Sparkles size={13} /> Summary blocks</button>
              <button type="button" onClick={insertShortNote}><FileText size={13} /> Short note</button>
              <button type="button" onClick={() => insertSketch('concept')}><Network size={13} /> Sketch the map</button>
              <button type="button" onClick={() => insertSketch('flow')}><Film size={13} /> Sketch the steps</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

/**
 * Seed a concept-map sketch: a centre and spokes.
 *
 * Coordinates are 0..1 in the sketch box, and the spokes stop short of the
 * centre so the reader has somewhere to write the subject.
 */
export function seedRadialStrokes(branches: number): { color: string; width: number; points: number[] }[] {
  const n = Math.max(2, Math.min(6, branches));
  const cx = 0.5;
  const cy = 0.52;
  const strokes: { color: string; width: number; points: number[] }[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    strokes.push({
      color: '#3285ED',
      width: 0.006,
      points: [cx + Math.cos(a) * 0.13, cy + Math.sin(a) * 0.13, cx + Math.cos(a) * 0.34, cy + Math.sin(a) * 0.34],
    });
  }
  strokes.push({ color: '#171313', width: 0.008, points: [cx - 0.045, cy + 0.012, cx + 0.042, cy + 0.006] });
  return strokes;
}

/** Seed a process sketch: numbered boxes joined by a line. */
export function seedFlowStrokes(steps: number): { color: string; width: number; points: number[] }[] {
  const n = Math.max(2, Math.min(5, steps));
  const strokes: { color: string; width: number; points: number[] }[] = [];
  const y = 0.5;
  const gap = 0.72 / n;
  for (let i = 0; i < n; i++) {
    const x = 0.14 + i * gap;
    // A box, drawn as four points back to the start.
    strokes.push({
      color: '#171313',
      width: 0.005,
      points: [x, y - 0.12, x + gap * 0.62, y - 0.12, x + gap * 0.62, y + 0.12, x, y + 0.12, x, y - 0.12],
    });
    if (i < n - 1) {
      strokes.push({ color: '#3285ED', width: 0.005, points: [x + gap * 0.62, y, x + gap, y] });
    }
  }
  return strokes;
}

export default StudyPanel;
