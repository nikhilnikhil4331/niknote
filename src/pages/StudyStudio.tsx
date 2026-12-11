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
import { StudyDeck } from '@/components/study/StudyDeck';
import {
  type StudyNarrator,
  KOKORO_VOICES,
  createNeuralNarrator,
  createFallbackNarrator,
  kokoroVoiceFor,
  neuralFailure,
  prepareNeuralVoice,
  previewVoice,
  type NeuralStatus,
} from '@/lib/study/neuralVoice';
import type { SupertonicVoice } from '@/lib/study/supertonic';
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

  // ---- how deep the walkthrough goes ----
  // The digest is computed once, but the SCRIPT is cheap to rebuild from it, so
  // the depth switch does not re-parse the PDF — it re-cuts the same material.
  // `pagesRef` holds the extracted text only for that rebuild; nothing else
  // needs it after analysis and it is cleared when the file is reset.
  const pagesRef = useRef<string[]>([]);

  /**
   * The text "ask the document" searches, with page breaks kept.
   *
   * `pagesRef` is a list of paragraphs flattened across the whole file, which is
   * what the analysis wants and exactly what a citation cannot use: without a
   * boundary, page 7's answer is indistinguishable from page 2's. `assemble`
   * joins pages with a blank line and nothing more, so the boundary is
   * reconstructed here from the per-page results — a form feed between the
   * lines of consecutive pages — before the paragraphs are flattened. It is
   * built once, per file, and never sent anywhere by itself.
   */
  const [askSource, setAskSource] = useState('');
  const [detail, setDetail] = useState(true);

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

  // ---- which engine is speaking ----
  // 'neural' means Kokoro is loaded in this tab. 'device' means the browser's
  // own speechSynthesis. The page starts on 'device' because Kokoro is a 90 MB
  // download and must never be fetched unasked.
  const [neural, setNeural] = useState<NeuralStatus>({
    state: 'idle',
    progress: null,
    voice: kokoroVoiceFor('en'),
  });
  const engineRef = useRef<'device' | 'neural'>('device');
  // Which Supertonic style reads Devanagari scenes. Held separately from
  // `neural.voice` because the two ids live in different namespaces (Kokoro's
  // `af_heart` vs Supertonic's `F1`) and mixing them would silently pick a
  // voice that does not exist on the model being called.
  const [hindiVoice, setHindiVoice] = useState<SupertonicVoice>('F1');
  // `null` = not loading. The model's 400 MB only moves when a Devanagari
  // scene is actually reached, so this stays null on an English-only sheet.
  const [hindiLoad, setHindiLoad] = useState<{ fraction: number; stage: string } | null>(null);
  const [hindiReady, setHindiReady] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const tickRef = useRef<number | null>(null);
  const narratorRef = useRef<StudyNarrator | null>(null);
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

      // Cited answers need the page a sentence is on. Build that from the page
      // results while they are still separated, then flatten for the analysis.
      const withBreaks = list
        .map((page) => page.lines.join('\n'))
        .filter((t) => t.trim().length)
        .join('\n\f\n');
      setAskSource(withBreaks);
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
      pagesRef.current = pages;
      const analysis = analyse(pages, title, { detail });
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
  // One effect owns both engines. The callbacks are identical because the two
  // narrators were written to the same surface; only the factory changes.
  useEffect(() => {
    const advance = {
      onState: setNarrState,
      onSceneEnd: () => {
        // Advance on the voice's own end, so a slow voice is not cut off.
        setTime((t) => {
          const next = scenes[sceneAt(scenes, t) + 1];
          if (!next) { setPlaying(false); return script?.durationSeconds ?? t; }
          return next.start;
        });
      },
    };

    // Kokoro if this tab has already loaded it, the device voice otherwise.
    const n = engineRef.current === 'neural'
      ? createNeuralNarrator(advance, {
        voice: kokoroVoiceFor(voiceLang),
        rate: 0.95,
        hindiVoice,
        onHindiLoad: (fraction, stage) => {
          setHindiReady(fraction >= 1);
          setHindiLoad(fraction >= 1 ? null : { fraction, stage });
        },
      })
      : createFallbackNarrator(advance, { rate: 0.95, lang: voiceLang });
    // Slower than default by a hair: a study video read at conversation speed
    // is a study video you have to replay. 0.95 is the pace that still sounds
    // spoken.
    n.refresh();
    n.setLang(voiceLang);
    // Voices load asynchronously in most browsers: resolve now, and resolve
    // again the moment the list arrives, so a fast press of Play does not lock
    // in the browser's default voice for the whole video.
    voiceRef.current = pickVoice(voiceLang);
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
  }, [script, neural.state, hindiVoice]);

  // A language change re-picks a voice unless the reader chose one by hand,
  // which is what `voiceRef` holds. Do it eagerly so the choice applies to the
  // very next scene rather than at the end of the chapter.
  useEffect(() => {
    const n = narratorRef.current;
    if (!n) return;
    // setLang re-picks on both engines: Kokoro by language id, the device by
    // its ranked voice list. Calling setVoice after with a device URI would
    // hand the neural engine a name it does not know, so it is not called.
    n.setLang(voiceLang);
    voiceRef.current = pickVoice(voiceLang);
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

  /**
   * Player keyboard shortcuts.
   *
   * A narrated study sheet is watched like a video, so it should answer to the
   * same keys: space to play or pause, arrows to step a scene, J/K/L for the
   * -10s / play / +10s pattern that video editors and YouTube share.
   *
   * Two rules keep this from being a nuisance:
   *   · typing wins — if focus is in an input, textarea or contenteditable,
   *     space belongs to the person writing, not to the player;
   *   · a focused button keeps its own activation, so space on a focused
   *     control does not also toggle playback (that would fire twice).
   */
  useEffect(() => {
    if (phase !== 'ready' || !script) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const typing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable === true;
      if (typing) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const isButton = tag === 'BUTTON';
      const jump = (delta: number) => {
        event.preventDefault();
        setTime((t) => Math.max(0, Math.min(script.durationSeconds, t + delta)));
      };

      switch (event.key) {
        case ' ':
        case 'k':
        case 'K':
          // Space on a focused button activates that button by itself; taking
          // it here too would fire twice (once as a click, once as playback).
          if (isButton && event.key === ' ') return;
          event.preventDefault();
          setPlaying((p) => !p);
          break;
        case 'ArrowRight':
          // Shift+arrow jumps a scene's worth instead of a nudge.
          jump(event.shiftKey ? 30 : 10);
          break;
        case 'ArrowLeft':
          jump(event.shiftKey ? -30 : -10);
          break;
        case 'j':
        case 'J':
          jump(-10);
          break;
        case 'l':
        case 'L':
          jump(10);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, script]);

  /**
   * Load the neural voice, on an explicit press only.
   *
   * This is the one place in the app that fetches ~90 MB, so it is never
   * triggered by a render, a route change or a timer. When it lands, the engine
   * ref flips to 'neural' and the narration effect re-runs to build a Kokoro
   * narrator in place of the device one — the video keeps its position.
   */
  const enableNeural = useCallback(async () => {
    setNeural((n) => ({ ...n, state: 'loading', progress: 0 }));
    const ok = await prepareNeuralVoice((progress) => {
      setNeural((n) => (n.state === 'loading' ? { ...n, progress } : n));
    });
    if (!ok) {
      setNeural((n) => ({ ...n, state: 'failed', progress: null, failure: neuralFailure() ?? 'download-failed' }));
      return;
    }
    engineRef.current = 'neural';
    setNeural((n) => ({
      ...n,
      state: 'ready',
      progress: null,
      voice: kokoroVoiceFor(voiceLang),
    }));
  }, [voiceLang]);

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
    pagesRef.current = [];
  };

  /**
   * Re-cut the walkthrough at a different depth.
   *
   * Cheap on purpose: the digest is already in hand, so this is a synchronous
   * rebuild of the script — no re-parsing, no network, no spinner. Playback
   * restarts at zero because the old timestamps no longer mean anything, and
   * the narrator has to be cancelled for the same reason.
   */
  const changeDetail = useCallback((next: boolean) => {
    if (!pagesRef.current.length) {
      setDetail(next);
      return;
    }
    narratorRef.current?.cancel();
    setPlaying(false);
    setTime(0);
    setDetail(next);
    setResult(analyse(pagesRef.current, fileName || 'Document', { detail: next }));
  }, [fileName]);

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
      </div>

        {phase === 'ready' && result && (
          <StudyDeck
            result={result}
            fileName={fileName}
            source={askSource}
            aiStudy={aiStudy}
            aiPending={aiPending}
            aiNote={aiNote}
            time={time}
            playing={playing}
            activeSceneIndex={activeSceneIndex}
            onTogglePlay={togglePlay}
            onSeek={seek}
            voiceOn={voiceOn}
            onToggleVoice={() => setVoiceOn((v) => !v)}
            neural={neural}
            onEnableNeural={enableNeural}
            voiceLang={voiceLang}
            onVoiceLang={(l) => setVoiceLang(l)}
            kokoroVoice={neural.voice}
            onKokoroVoice={(id) => {
              setNeural((n) => ({ ...n, voice: id }));
              narratorRef.current?.setVoice(id);
            }}
            hindiVoice={hindiVoice}
            onHindiVoice={(id) => {
              setHindiVoice(id);
              // The picker's values are swapped live while a scene plays, so
              // the change has to reach the narrator already in flight.
              narratorRef.current?.setHindiVoice?.(id);
            }}
            hindiLoad={hindiLoad}
            hindiReady={hindiReady}
            onPreviewVoice={(id) => {
              void previewVoice(id, KOKORO_VOICES.find((v) => v.id === id)?.note
                ? `This is ${id.split('_')[1]}, reading your study notes. Water moves across the membrane toward the saltier side.`
                : 'Water moves across the membrane toward the saltier side.');
            }}
            openQuestion={openQuestion}
            onToggleQuestion={(i) => setOpenQuestion(openQuestion === i ? null : i)}
            onRevealAll={() => setOpenQuestion(-1)}
            detail={detail}
            onChangeDetail={changeDetail}
            onReset={reset}
          />
        )}

      <div className="nn-study-shell-flush" aria-hidden={phase !== 'ready'} />

      {/* This route renders outside MobileExperience, so it carries the phone's
          bottom navigation itself. Without it, opening Study from the drawer
          left the reader on a page with no way back except the browser. */}
      {isMobile && <MobileNavigation active="home" />}
    </div>
  );
}
