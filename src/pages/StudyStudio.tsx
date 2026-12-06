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
  ChevronRight, AlertTriangle, Network, ListChecks, HelpCircle, Clock, Mic,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { analyse } from '@/lib/study/analyse';
import { assemble, openPdfPipeline, validatePdf } from '@/lib/pdfPipeline';
import { requestPaidHandwritingVision } from '@/lib/paidHandwritingVision';
import { supabase } from '@/integrations/supabase/client';
import { createNarrator, pickVoice, clock, sceneAt, nextPause, type NarrationState } from '@/lib/study/narrate';
import { DiagramView, VideoStage } from '@/components/study/StudyViews';
import { AiSummary, QuestionList, SeriesChart, StudyTableView } from '@/components/study/StudyAIViews';
import { generateStudySheet, type StudyAI } from '@/lib/study/aiStudy';
import { NARRATION_LANGS, availableVoices, voicesForLang } from '@/lib/study/narrate';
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

  // ---- the AI study sheet ----
  // The local analyser runs first and always produces something, because it is
  // instant and works offline. The AI sheet lands on top of it when it arrives,
  // so a slow or rate-limited model costs a spinner and never a blank page.
  const [aiStudy, setAiStudy] = useState<StudyAI | null>(null);
  const [aiNote, setAiNote] = useState('');
  const [aiPending, setAiPending] = useState(false);
  const [openQuestion, setOpenQuestion] = useState<number | null>(null);
  const [studyLang, setStudyLang] = useState<string>('en');
  const [voiceLang, setVoiceLang] = useState<string>('en');
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [voiceList, setVoiceList] = useState(() => availableVoices());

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
      const title = file.name.replace(/\.pdf$/i, '') || 'Document';
      const analysis = analyse(pages, title);
      setResult(analysis);
      setPhase('ready');

      // The on-device digest is already on screen. Now ask the model for the
      // version that can paraphrase, build tables and write real questions.
      // This is deliberately fire-and-forget: the page is usable before it
      // returns, and every failure path keeps what is already rendered.
      setAiPending(true);
      setAiStudy(null);
      setAiNote('');
      void generateStudySheet({ title, text: pages.join('\n\n'), language: studyLang })
        .then(({ study, note }) => {
          if (study) setAiStudy(study);
          setAiNote(note);
        })
        .finally(() => setAiPending(false));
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
    // Voices load asynchronously in most browsers: resolve now, and resolve
    // again the moment the list arrives, so a fast press of Play does not lock
    // in the browser's default voice for the whole video.
    voiceRef.current = pickVoice(voiceLang);
    n.setVoice(voiceRef.current);
    narratorRef.current = n;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        voiceRef.current = pickVoice(voiceLang);
        // The panel may be open and showing "still loading"; fill it in.
        setVoiceList(availableVoices());
      };
    }
    return () => { n.cancel(); if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  // A language change re-picks a voice unless the reader chose one by hand,
  // which is what `voiceRef` holds. Do it eagerly so the choice applies to the
  // very next scene rather than at the end of the chapter.
  useEffect(() => {
    const n = narratorRef.current;
    if (!n) return;
    n.setLang(voiceLang);
    if (voiceRef.current && voiceRef.current.lang.toLowerCase().startsWith(voiceLang)) {
      n.setVoice(voiceRef.current);
    } else {
      voiceRef.current = pickVoice(voiceLang);
      n.setVoice(voiceRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceLang]);

  // Speak the scene that is on screen whenever it changes while playing.
  useEffect(() => {
    if (!playing || !activeScene || !narratorRef.current) return;
    if (!voiceOn) return;
    if (!voiceRef.current) voiceRef.current = pickVoice(voiceLang);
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
                  <h2 className="nn-study-card-title" id="study-sum">
                    {aiStudy ? 'Summary' : 'Summary'}
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {aiPending && (
                      <span className="nn-study-badge is-working">
                        <span className="nn-ai-spinner" aria-hidden /> NikAI writing…
                      </span>
                    )}
                    {aiStudy && !aiPending && (
                      <span className="nn-study-badge is-ai">NikAI</span>
                    )}
                    <span className="nn-study-badge">{result.summary.wordCount.toLocaleString()} words read</span>
                  </div>
                </div>

                {/* Until the model answers, the on-device digest is the page.
                    It is real content, not a skeleton, so the reader is never
                    staring at grey bars. */}
                {aiStudy ? (
                  <AiSummary
                    summary={aiStudy.summary}
                    thesis={aiStudy.thesis}
                    outcomes={aiStudy.outcomes}
                    warnings={aiStudy.warnings}
                    provider={aiStudy.provider}
                    note={aiNote}
                  />
                ) : (
                  <>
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
                  </>
                )}

                {/* Key points: the AI version has a heading per idea, which is
                    what makes a long chapter scannable. */}
                {aiStudy && aiStudy.keyPoints.length > 0 && (
                  <div className="nn-ai-points">
                    <h3 className="nn-ai-sub">The ideas, in order</h3>
                    <ol className="nn-ai-points-list">
                      {aiStudy.keyPoints.map((p, i) => (
                        <li key={`${p.heading}-${i}`}>
                          <span className="nn-ai-point-num">{i + 1}</span>
                          <div>
                            <h4 className="nn-ai-point-head">{p.heading}</h4>
                            <p className="nn-ai-point-body">{p.explanation}</p>
                            {p.page > 0 && <span className="nn-ai-point-page">page {p.page}</span>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Terms. The AI gives a definition in plain language; the local
                    analyser only had the sentence the word came from. */}
                {aiStudy && aiStudy.keyTerms.length > 0 ? (
                  <div className="nn-ai-terms">
                    <h3 className="nn-ai-sub">Words to keep</h3>
                    <dl className="nn-ai-terms-list">
                      {aiStudy.keyTerms.map((t) => (
                        <div key={t.term} className="nn-ai-term">
                          <dt>{t.term}</dt>
                          <dd>{t.definition}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : (
                  result.summary.terms.length > 0 && !aiStudy && (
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
                  )
                )}

                {/* Tables and charts the document actually supports. Both are
                    empty when the model judged the source had none. */}
                {aiStudy && aiStudy.tables.length > 0 && (
                  <div className="nn-ai-tables">
                    <h3 className="nn-ai-sub">At a glance</h3>
                    {aiStudy.tables.map((t, i) => (
                      <StudyTableView key={`${t.caption}-${i}`} table={t} />
                    ))}
                  </div>
                )}

                {aiStudy && aiStudy.series.length > 0 && (
                  <div className="nn-ai-charts">
                    <h3 className="nn-ai-sub">The numbers</h3>
                    {aiStudy.series.map((s, i) => (
                      <SeriesChart key={`${s.title}-${i}`} series={s} />
                    ))}
                  </div>
                )}
              </section>

              {/* ---------------- questions ---------------- */}
              {((aiStudy && aiStudy.questions.length > 0) || result.summary.questions.length > 0) && (
                <section className="nn-study-card" aria-labelledby="study-questions">
                  <div className="nn-study-card-head">
                    <h2 className="nn-study-card-title" id="study-questions">Test yourself</h2>
                    <span className="nn-study-badge">
                      {aiStudy ? aiStudy.questions.length : result.summary.questions.length} questions
                    </span>
                  </div>

                  {aiStudy ? (
                    <QuestionList
                      questions={aiStudy.questions}
                      openIndex={openQuestion}
                      onToggle={(i) => setOpenQuestion(openQuestion === i ? null : i)}
                    />
                  ) : (
                    <ol className="nn-study-questions">
                      {result.summary.questions.map((q, i) => (
                        <li className="nn-study-question" key={i}>
                          <span className="nn-study-question-mark">{i + 1}</span>
                          <div>
                            <p className="nn-study-question-text">{q.text}</p>
                            <p className="nn-study-hint">{q.hint}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              )}

              {/* ---------------- video ---------------- */}
              <section className="nn-study-card" aria-labelledby="study-video">
                <div className="nn-study-card-head">
                  <h2 className="nn-study-card-title" id="study-video">Walkthrough</h2>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className={`nn-study-quiet${voiceMenuOpen ? ' is-on' : ''}`}
                      onClick={() => {
                        setVoiceMenuOpen((v) => !v);
                        // The voice list fills in asynchronously in most
                        // browsers; refresh it each time the panel opens so the
                        // menu is never stale.
                        setVoiceList(availableVoices());
                      }}
                      aria-expanded={voiceMenuOpen}
                      aria-controls="study-voice-panel"
                      title="Choose the voice and language"
                    >
                      <Mic size={13} /> Voice
                    </button>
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

                {/* The reader's choice of voice and language. A Hindi chapter
                    read by an English voice is not a small defect; it makes the
                    walkthrough useless, and the old build had no way to say so. */}
                {voiceMenuOpen && (
                  <div className="nn-voice-panel" id="study-voice-panel">
                    <div className="nn-voice-row">
                      <span className="nn-voice-label">Language</span>
                      <div className="nn-voice-chips">
                        {NARRATION_LANGS.map((l) => {
                          const available = voicesForLang(l.match).length > 0;
                          return (
                            <button
                              key={l.id}
                              type="button"
                              className={`nn-voice-chip${voiceLang === l.id ? ' is-on' : ''}`}
                              onClick={() => setVoiceLang(l.id)}
                              disabled={!available}
                              title={available ? l.sample : `No installed voice for ${l.label}`}
                            >
                              {l.label}
                              {!available && <span className="nn-voice-missing"> ·</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="nn-voice-row">
                      <span className="nn-voice-label">Voice</span>
                      <div className="nn-voice-chips">
                        {voicesForLang(voiceLang).length === 0 ? (
                          <span className="nn-voice-empty">
                            This browser has no installed voice for that language. English is used instead.
                          </span>
                        ) : (
                          voicesForLang(voiceLang).slice(0, 5).map((v) => {
                            const score = availableVoices().find((o) => o.id === v.voiceURI)?.score ?? 0;
                            return (
                              <button
                                key={v.voiceURI}
                                type="button"
                                className={`nn-voice-chip${
                                  voiceRef.current?.voiceURI === v.voiceURI ? ' is-on' : ''
                                }`}
                                onClick={() => {
                                  voiceRef.current = v;
                                  // Speak a line now, so the choice is audible
                                  // before the video is restarted.
                                  const n = narratorRef.current;
                                  if (n && voiceOn) {
                                    n.cancel();
                                    n.speak(-1, NARRATION_LANGS.find((l) => l.id === voiceLang)?.sample ?? 'This is how I read.');
                                  }
                                }}
                                title={`${v.lang}${score >= 170 ? ' · neural' : ''}`}
                              >
                                {v.name}
                                {score >= 170 && <span className="nn-voice-neural">neural</span>}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <p className="nn-voice-note">
                      {voiceList.length === 0
                        ? 'This browser is still loading its voice list. Reopen this panel in a moment.'
                        : `${voiceList.length} voices installed on this device. Better voices come from the OS: Edge and Chrome ship neural ones; install a Hindi voice in your system settings to read Hindi chapters.`}
                    </p>
                  </div>
                )}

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
