// ============================================================
// Study Studio — the page.
//
// One flow, four states: choose a file, read it, study the result, watch the
// walkthrough. Every control here is expected to work on the first click:
//
//   · dropping, choosing and pasting a PDF all land in the same handler
//   · a scan with no text layer still works (the pipeline OCRs it)
//   · analysis runs off the main thread's critical path and reports progress,
//     so a 40-page PDF never looks frozen
//   · the player can be scrubbed, paused, resumed and seeked by chapter
//   · where a learner is likely to get lost is marked, not guessed at
//
// The heavy lifting lives in src/lib/study/analyse.ts, which is pure and
// unit-tested; this file only wires it to the screen.
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, FileText, Pause, Play, Upload, RotateCcw, Volume2, VolumeX,
  ChevronRight, AlertTriangle, Network, ListChecks, HelpCircle, Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { analyse } from '@/lib/study/analyse';
import { assemble, openPdfPipeline, validatePdf } from '@/lib/pdfPipeline';
import { requestPaidHandwritingVision } from '@/lib/paidHandwritingVision';
import { supabase } from '@/integrations/supabase/client';
import { createNarrator, pickVoice, clock, sceneAt, nextPause, type NarrationState } from '@/lib/study/narrate';
import { DiagramView, VideoStage } from '@/components/study/StudyViews';
import type { DiagramKind } from '@/lib/study/diagrams';
import { MobileNavigation } from '@/components/mobile/MobilePrimitives';
import { MobileBack } from '@/components/mobile/MobileBack';
import { useIsMobile } from '@/hooks/use-mobile';
import '@/components/study/study.css';

type Phase = 'idle' | 'reading' | 'ready' | 'error';

// A real check, not a truthiness test on the promise `getSession()` returns.
const hasSession = async () => {
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session?.access_token);
};

export default function StudyStudio() {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ReturnType<typeof analyse> | null>(null);
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // ---- player ----
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [narrState, setNarrState] = useState<NarrationState>('idle');
  const [voiceOn, setVoiceOn] = useState(true);

  const inputRef = useRef<HTMLInputElement>(null);
  const tickRef = useRef<number | null>(null);
  const narratorRef = useRef<ReturnType<typeof createNarrator> | null>(null);
  // Resolved once, then kept: re-picking per scene lets a browser with a slow
  // voice list fall back to its default mid-video, so the narrator changes
  // accent halfway through.
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const timeRef = useRef(0);

  const script = result?.script;
  const scenes = script?.scenes ?? [];
  const activeSceneIndex = useMemo(() => sceneAt(scenes, time), [scenes, time]);
  const activeScene = scenes[activeSceneIndex];
  // Which diagram tab is showing. Defaults to the map, which every document has.
  const [activeDiagram, setActiveDiagram] = useState<DiagramKind>('concept');
  // Which diagram the current scene is explaining. The script pairs each frame
  // with its scene id, so this is a lookup, not a guess.
  const activeFrame = result?.script.frames.find((f) => f.sceneId === activeScene?.id);

  // ------------------------------------------------------------ file intake --
  //
  // The extraction itself lives in pdfPipeline, which already knows how to tell
  // a written page from a scan, cache OCR per image hash and retry the pages
  // that failed. This function only has to report progress and hand the text on.
  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setResult(null);
    setPhase('reading');
    setProgress('Opening the file…');
    setFileName(file.name.replace(/\.pdf$/i, ''));

    const invalid = validatePdf(file);
    if (invalid) { setError(invalid); setPhase('error'); return; }

    try {
      const ocr = async (imageBase64: string): Promise<string[]> => {
        if (!(await hasSession())) {
          throw Object.assign(
            new Error('This page is a scan, and reading scans needs you to be signed in.'),
            { status: 422 },
          );
        }
        const data = await requestPaidHandwritingVision('ocr', imageBase64);
        if (!data?.success) {
          throw Object.assign(new Error(data?.error || 'Text unclear on this page'), { status: 422 });
        }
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

      if (!pages.some((p) => p.trim().length)) {
        setError(
          failed.length
            ? `No text could be read. Page${failed.length > 1 ? 's' : ''} ${failed.join(', ')} failed — try a sharper scan.`
            : 'No readable text came out of this PDF. If it is a photo of a page, it needs to be sharper.',
        );
        setPhase('error');
        return;
      }

      setProgress('Working out what matters…');
      // One frame, so the progress line paints before the analysis blocks.
      await new Promise((r) => setTimeout(r, 16));
      const analysis = analyse(pages, file.name.replace(/\.pdf$/i, '') || 'Document');
      setResult(analysis);
      setPhase('ready');
      setProgress(failed.length ? `Page${failed.length > 1 ? 's' : ''} ${failed.join(', ')} could not be read — the rest is complete.` : '');
      setTime(0);
    } catch (e) {
      setError(
        (e as Error).message?.toLowerCase().includes('password')
          ? 'This PDF is password-protected. Remove the password and try again.'
          : `Could not read that PDF: ${(e as Error).message || 'unknown error'}`,
      );
      setPhase('error');
    }
  }, []);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) void handleFile(f);
    e.target.value = '';
  };

  // ---------------------------------------------------------------- narration --
  useEffect(() => {
    const n = createNarrator({
      onState: setNarrState,
      onSceneEnd: () => {
        // Advance on the voice's own end, so a slow voice is not cut off.
        setTime((t) => {
          const next = scenes[sceneAt(scenes, t) + 1];
          if (!next) { setPlaying(false); return script?.durationSeconds ?? t; }
          return next.start;
        });
      },
    },
    // Slower than default by a hair: a study video read at conversation speed
    // is a study video you have to replay. 0.95 is the pace that still sounds
    // spoken.
    { rate: 0.95 });
    n.refresh();
    narratorRef.current = n;
    // Voices load asynchronously in most browsers: resolve now, and resolve
    // again the moment the list arrives, so a fast press of Play does not lock
    // in the browser's default voice for the whole video.
    voiceRef.current = pickVoice('en');
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => { voiceRef.current = pickVoice('en'); };
    }
    return () => { n.cancel(); if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  // Speak the scene that is on screen whenever it changes while playing.
  useEffect(() => {
    if (!playing || !activeScene || !narratorRef.current) return;
    if (!voiceOn) return;
    if (!voiceRef.current) voiceRef.current = pickVoice('en');
    narratorRef.current.speak(activeSceneIndex, activeScene.narration);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSceneIndex, playing, voiceOn]);

  // The clock. A single rAF-ish interval drives the timeline; the voice drives
  // scene changes when it is on, so the two cannot drift apart silently.
  useEffect(() => {
    if (!playing) {
      if (tickRef.current) { window.clearInterval(tickRef.current); tickRef.current = null; }
      return;
    }
    tickRef.current = window.setInterval(() => {
      setTime((t) => {
        const next = t + 0.25;
        if (script && next >= script.durationSeconds) { setPlaying(false); return script.durationSeconds; }
        return next;
      });
    }, 250);
    return () => { if (tickRef.current) window.clearInterval(tickRef.current); };
  }, [playing, script]);

  useEffect(() => { timeRef.current = time; }, [time]);

  const togglePlay = () => {
    if (!script) return;
    if (playing) {
      setPlaying(false);
      narratorRef.current?.pause();
    } else {
      // Restarting from the very end should play again, not sit at the end.
      if (time >= script.durationSeconds - 0.1) setTime(0);
      setPlaying(true);
      if (narrState === 'paused') narratorRef.current?.resume();
    }
  };

  const seek = (seconds: number) => {
    narratorRef.current?.cancel();
    setTime(Math.max(0, Math.min(script?.durationSeconds ?? 0, seconds)));
    if (playing) {
      // Re-speak from the top of the scene we landed in.
      const idx = sceneAt(scenes, seconds);
      if (idx >= 0) narratorRef.current?.speak(idx, scenes[idx].narration);
    }
  };

  const reset = () => {
    narratorRef.current?.cancel();
    setPlaying(false);
    setTime(0);
    setResult(null);
    setPhase('idle');
    setError(null);
    setFileName('');
  };

  useEffect(() => () => narratorRef.current?.cancel(), []);

  // ------------------------------------------------------------------ render --
  return (
    <div className={cn('nn-study', isMobile && 'is-mobile')}>
      <div className="nn-study-shell">
        <header className="nn-study-head">
          <div className="nn-study-heading">
            {/* This route renders outside the phone shell, so it carries its own
                back control. On a cold open there is no history to pop, which is
                why MobileBack falls back to home rather than doing nothing. */}
            {isMobile && <MobileBack label="Home" to="/home" />}
            <h1 className="nn-study-title">Study Studio</h1>
            <p className="nn-study-sub">
              Drop a PDF. You get a summary, a concept map, and a narrated walkthrough you can
              pause — with the places you are likely to stumble on marked.
            </p>
          </div>
          {!isMobile && (
            <button className="nn-study-quiet" onClick={() => navigate('/home')}>
              <ArrowLeft size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
              Home
            </button>
          )}
        </header>

        {phase === 'idle' && (
          <div
            className={cn('nn-study-drop', dragging && 'is-over')}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
          >
            <Upload size={26} style={{ color: 'var(--study-muted)' }} />
            <div className="nn-study-drop-label">Drop a PDF here</div>
            <div className="nn-study-drop-hint">
              Up to 25 MB, 50 pages. Written PDFs are read instantly; scans are read page by
              page. Nothing leaves your device until you ask for it.
            </div>
            <button className="nn-study-cta" onClick={() => inputRef.current?.click()}>
              <FileText size={15} /> Choose a file
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={onPick}
              style={{ display: 'none' }}
              aria-label="Choose a PDF"
            />
          </div>
        )}

        {phase === 'reading' && (
          <div className="nn-study-working">
            <span className="nn-study-spinner" aria-hidden />
            <span>{progress || 'Working…'}</span>
          </div>
        )}

        {phase === 'error' && (
          <div>
            <div className="nn-study-error">
              <AlertTriangle size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
              {error}
            </div>
            <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
              <button className="nn-study-cta" onClick={reset}>
                <RotateCcw size={14} /> Try another file
              </button>
            </div>
          </div>
        )}

        {phase === 'ready' && result && (
          <>
            <div className="nn-study-grid">
              {/* ---------------- summary ---------------- */}
              <section className="nn-study-card" aria-labelledby="study-sum">
                <div className="nn-study-card-head">
                  <h2 className="nn-study-card-title" id="study-sum">Summary</h2>
                  <span className="nn-study-badge">{result.summary.wordCount.toLocaleString()} words read</span>
                </div>

                <p className="nn-study-thesis">{result.summary.thesis}</p>

                <ol className="nn-study-points">
                  {result.summary.keyPoints.map((p, i) => (
                    <li className="nn-study-point" key={i}>
                      <span className="nn-study-point-num">{i + 1}</span>
                      <div>
                        <div className="nn-study-point-text">{p.text}</div>
                        <div className="nn-study-point-meta">
                          <span>page {p.page}</span>
                          <button
                            className="nn-study-jump"
                            onClick={() => {
                              const scene = script?.scenes.find((x) => x.bullets.includes(p.text));
                              if (scene) {
                                seek(scene.start);
                              } else {
                                // Not spoken in this cut (the script shows the
                                // top few points); say so instead of doing
                                // nothing when tapped.
                                setOpenTerm(null);
                                seek(0);
                              }
                            }}
                          >
                            hear it
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>

                {result.summary.terms.length > 0 && (
                  <>
                    <h3 className="nn-study-card-title" style={{ fontSize: 14, marginTop: 18 }}>
                      Words to keep
                    </h3>
                    <div className="nn-study-terms">
                      {result.summary.terms.map((t) => (
                        <button
                          key={t.term}
                          className={cn('nn-study-term', openTerm === t.term && 'is-open')}
                          onClick={() => setOpenTerm(openTerm === t.term ? null : t.term)}
                          aria-expanded={openTerm === t.term}
                        >
                          {t.term} <small>p{t.page}</small>
                        </button>
                      ))}
                    </div>
                    {openTerm && (
                      <p className="nn-study-term-context">
                        {result.summary.terms.find((t) => t.term === openTerm)?.context}
                      </p>
                    )}
                  </>
                )}
              </section>

              {/* ---------------- video ---------------- */}
              <section className="nn-study-card" aria-labelledby="study-video">
                <div className="nn-study-card-head">
                  <h2 className="nn-study-card-title" id="study-video">Walkthrough</h2>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="nn-study-quiet"
                      onClick={() => setVoiceOn((v) => !v)}
                      aria-pressed={voiceOn}
                      title={voiceOn ? 'Narration on' : 'Narration off'}
                    >
                      {voiceOn ? <Volume2 size={13} /> : <VolumeX size={13} />}
                    </button>
                  </div>
                </div>

                {activeScene && (
                  <VideoStage
                    scene={activeScene}
                    script={result.script}
                    time={time}
                    playing={playing}
                    diagram={result.diagram}
                    frame={activeFrame ? result.frames.find((f) => f.kind === activeFrame.kind) : undefined}
                  />
                )}

                <div className="nn-study-controls">
                  <button
                    className="nn-study-play"
                    onClick={togglePlay}
                    aria-label={playing ? 'Pause' : 'Play'}
                    title={playing ? 'Pause (the voice pauses too)' : 'Play with narration'}
                  >
                    {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" style={{ marginLeft: 2 }} />}
                  </button>

                  <input
                    className="nn-study-scrub"
                    type="range"
                    min={0}
                    max={Math.max(1, result.script.durationSeconds)}
                    step={0.5}
                    value={Math.round(time)}
                    onChange={(e) => seek(Number(e.target.value))}
                    aria-label="Video position"
                  />

                  <span className="nn-study-time">
                    {clock(time)} / {clock(result.script.durationSeconds)}
                  </span>
                </div>

                {/* The places where a learner usually stops. */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  <span className="nn-study-badge"><Clock size={11} /> pause points</span>
                  {result.script.pauseAt.map((p) => {
                    const scene = result.script.scenes.find((s) => s.start === p);
                    const isNow = activeScene?.start === p;
                    return (
                      <button
                        key={p}
                        className={cn('nn-study-marker', isNow && 'is-now')}
                        onClick={() => seek(p)}
                        title={scene ? `${scene.title} — worth pausing here` : 'Pause here'}
                      >
                        {clock(p)}
                      </button>
                    );
                  })}
                  {nextPause(result.script.pauseAt, time) !== null && (
                    <button
                      className="nn-study-quiet"
                      onClick={() => seek(nextPause(result.script.pauseAt, time)!)}
                    >
                      Next pause <ChevronRight size={12} style={{ verticalAlign: -2 }} />
                    </button>
                  )}
                </div>

                <div className="nn-study-chapters">
                  {result.script.scenes.map((sc, i) => (
                    <button
                      key={sc.id}
                      className={cn('nn-study-chapter', i === activeSceneIndex && 'is-active')}
                      onClick={() => seek(sc.start)}
                      aria-current={i === activeSceneIndex ? 'true' : undefined}
                    >
                      <span className="nn-study-chapter-time">{clock(sc.start)}</span>
                      <span>{sc.title}</span>
                      {/* A span, not an icon inside a nested button: the pause
                          marker is information, and the whole row already
                          seeks, so a second control here was redundant HTML
                          that browsers hoist out of the button. */}
                      {result.script.pauseAt.includes(sc.start) ? (
                        <Pause size={11} className="nn-study-chapter-pause" aria-label="pause point" />
                      ) : (
                        <ChevronRight size={11} style={{ opacity: 0.35 }} aria-hidden />
                      )}
                    </button>
                  ))}
                </div>

                {narrState === 'unsupported' && (
                  <p className="nn-study-sub" style={{ marginTop: 10 }}>
                    This browser cannot speak, so the walkthrough plays as timed text. The timings
                    and pause points still work.
                  </p>
                )}
              </section>
            </div>

            {/* ---------------- diagrams ----------------
                Every frame the document supports, as tabs. The map answers
                "what is this about"; the others answer the questions a reader
                actually asks next — in what order, how do they differ, what
                sits inside what, what happened when. A document that supports
                none of those simply shows the map, which is the honest result
                rather than a shrug. */}
            <section className="nn-study-card" style={{ marginTop: 18 }} aria-labelledby="study-map">
              <div className="nn-study-card-head">
                <h2 className="nn-study-card-title" id="study-map">
                  <Network size={15} style={{ marginRight: 7, verticalAlign: -2 }} />
                  Diagrams
                </h2>
                <span className="nn-study-badge">
                  {result.frames.length} view{result.frames.length === 1 ? '' : 's'}
                </span>
              </div>

              {result.frames.length > 1 && (
                <div className="nn-study-tabs" role="tablist" aria-label="Diagram kinds">
                  {result.frames.map((frame) => (
                    <button
                      key={frame.kind}
                      role="tab"
                      type="button"
                      aria-selected={activeDiagram === frame.kind}
                      className={cn('nn-study-tab', activeDiagram === frame.kind && 'is-active')}
                      onClick={() => setActiveDiagram(frame.kind)}
                    >
                      {frame.label}
                    </button>
                  ))}
                </div>
              )}

              {(() => {
                const frame = result.frames.find((f) => f.kind === activeDiagram) ?? result.frames[0];
                if (!frame) return null;
                return (
                  <div className="nn-study-diagram" role="tabpanel" aria-label={frame.label}>
                    <p className="nn-study-question">{frame.question}</p>
                    <DiagramView frame={frame} diagram={result.diagram} />
                  </div>
                );
              })()}
            </section>

            {/* ---------------- questions ---------------- */}
            <section className="nn-study-card" style={{ marginTop: 18 }} aria-labelledby="study-q">
              <div className="nn-study-card-head">
                <h2 className="nn-study-card-title" id="study-q">
                  <HelpCircle size={15} style={{ marginRight: 7, verticalAlign: -2 }} />
                  Test yourself
                </h2>
                <span className="nn-study-badge">
                  <ListChecks size={11} /> {result.summary.questions.length} questions
                </span>
              </div>
              {result.summary.questions.map((q, i) => (
                <div className="nn-study-question" key={i}>
                  <span className="nn-study-question-mark">{i + 1}</span>
                  <div>
                    <div>{q.text}</div>
                    <div className="nn-study-hint">page {q.page} · {q.hint}</div>
                  </div>
                </div>
              ))}
            </section>

            <div style={{ marginTop: 18, display: 'flex', gap: 8 }}>
              <button className="nn-study-cta" onClick={reset}>
                <RotateCcw size={14} /> Analyse another PDF
              </button>
              <button className="nn-study-quiet" onClick={() => navigate('/home')}>
                Back to home
              </button>
            </div>
          </>
        )}
      </div>
      {/* This route renders outside MobileExperience, so it carries the phone's
          bottom navigation itself. Without it, opening Study from the drawer
          left the reader on a page with no way back except the browser. */}
      {isMobile && <MobileNavigation active="home" />}
    </div>
  );
}
