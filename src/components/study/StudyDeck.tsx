// ============================================================
// Study Studio — the Deck.
//
// The chosen layout: the walkthrough IS the page. A full-bleed dark stage at
// the top with the chapter line set as a headline, a YouTube-style control bar
// beneath it, and three cards floating over the lower half — the digest, the
// questions, and the two pictures.
//
// Why this shape: a PDF-to-video tool whose video is a 640px box in a column
// reads as a demo, not as a product. Giving the stage the whole width and
// pushing the reading material into cards underneath means the thing you came
// for is the thing that is biggest, and everything else is one glance away.
//
// This file is presentation only. It receives the analysed result, the AI
// sheet, and callbacks; it owns no pipeline, no parser and no timer.
// ============================================================

import React, { useMemo, useState } from 'react';
import {
  Play, Pause, Volume2, VolumeX, ChevronRight, ChevronLeft,
  Sparkles, ShieldCheck, AlertTriangle, FileText, Clock, Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { analyse } from '@/lib/study/analyse';
/** What `analyse` returns; named here so the Deck does not depend on its internals. */
type StudyResult = ReturnType<typeof analyse>;
import type { StudyAI } from '@/lib/study/aiStudy';
import { KOKORO_VOICES, type NeuralStatus } from '@/lib/study/neuralVoice';
import { SUPERTONIC_VOICES, type SupertonicVoice } from '@/lib/study/supertonic';
import { NARRATION_LANGS } from '@/lib/study/narrate';
import { SeriesChart, StudyTableView } from './StudyAIViews';
import { ConceptMap, DiagramView, VideoStage } from './StudyViews';
import { StudyAsk } from './StudyAsk';
import './deck.css';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface StudyDeckProps {
  result: StudyResult;
  fileName: string;
  /**
   * The full extracted text with page breaks, for the "ask the document"
   * section. Optional so the deck still renders if a caller has not built it —
   * the section simply does not appear rather than answering from nothing.
   */
  source?: string;
  aiStudy: StudyAI | null;
  aiPending: boolean;
  aiNote: string;

  time: number;
  playing: boolean;
  activeSceneIndex: number;
  onTogglePlay: () => void;
  onSeek: (s: number) => void;

  voiceOn: boolean;
  onToggleVoice: () => void;
  neural: NeuralStatus;
  onEnableNeural: () => void;
  voiceLang: string;
  onVoiceLang: (lang: string) => void;
  kokoroVoice: string;
  onKokoroVoice: (id: string) => void;
  onPreviewVoice: (id: string) => void;
  hindiVoice: SupertonicVoice;
  onHindiVoice: (id: SupertonicVoice) => void;
  /**
   * Progress of the ~400 MB Hindi model. `null` means it is not loading;
   * `ready` means a scene in Devanagari has already paid the cost.
   */
  hindiLoad: { fraction: number; stage: string } | null;
  hindiReady: boolean;

  openQuestion: number | null;
  onToggleQuestion: (i: number) => void;
  onRevealAll: () => void;

  /** false = revision cut, true = full lesson. */
  detail: boolean;
  onChangeDetail: (next: boolean) => void;

  onReset: () => void;
}

export const StudyDeck: React.FC<StudyDeckProps> = ({
  result, fileName, source, aiStudy, aiPending, aiNote,
  time, playing, activeSceneIndex, onTogglePlay, onSeek,
  voiceOn, onToggleVoice, neural, onEnableNeural,
  voiceLang, onVoiceLang, kokoroVoice, onKokoroVoice, onPreviewVoice,
  hindiVoice, onHindiVoice, hindiLoad, hindiReady,
  openQuestion, onToggleQuestion, onRevealAll,
  detail, onChangeDetail,
  onReset,
}) => {
  const [voicePanel, setVoicePanel] = useState(false);
  const [chapterPanel, setChapterPanel] = useState(false);

  const scenes = result.script.scenes;
  const active = scenes[activeSceneIndex] ?? scenes[0];

  /*
     Which diagram belongs to the scene on screen.
     
     This was `result.script.frames[0]` — a constant. Every diagram scene in the
     walkthrough therefore drew the FIRST frame, so a lesson that had a flow, a
     comparison and a timeline showed the same concept map three times. The
     script already records the pairing in `sceneId`; nothing was reading it.
     That is the whole reason the diagrams looked wrong: the drawing was fine,
     it was simply never the drawing the narration was talking about.
  */
  const activeFrame = useMemo(() => {
    if (!active || active.visual !== 'diagram') return null;
    // The scene knows its own frame id, so this is a lookup rather than a
    // guess. The fallbacks only cover scripts built before frameId existed.
    return (
      result.script.frames.find((f) => f.id === active.frameId) ??
      result.script.frames.find((f) => f.sceneId === active.id) ??
      result.script.frames[
        Math.max(0, scenes.slice(0, activeSceneIndex).filter((s) => s.visual === 'diagram').length - 1)
      ] ??
      result.script.frames[0] ??
      null
    );
  }, [active, activeSceneIndex, result.script.frames, scenes]);
  const duration = Math.max(1, result.script.durationSeconds);
  const pct = Math.min(100, (time / duration) * 100);

  const questions = aiStudy?.questions ?? [];
  const primaryChart = aiStudy?.series[0] ?? null;
  const primaryTable = aiStudy?.tables[0] ?? null;

  // The headline is the thesis. It is the one sentence a reader should be able
  // to repeat, so it earns the largest type on the page.
  const headline = useMemo(() => {
    const t = aiStudy?.thesis || result.summary.thesis || '';
    const [first, ...rest] = t.split(/(?<=[.?!])\s+/);
    return { lead: first ?? '', tail: rest.join(' ') };
  }, [aiStudy, result]);

  const chapters = scenes;

  return (
    <div className="nn-deck">
      {/* ============================ the stage ======================== */}
      <section className="nn-deck-stage" aria-label="Walkthrough">
        <div className="nn-deck-glow" aria-hidden />

        <header className="nn-deck-top">
          <div className="nn-deck-brandline">
            <span className="nn-deck-pill">Study Studio</span>
            <span className="nn-deck-file" title={fileName}>
              <FileText size={11} /> {fileName}
            </span>
          </div>
          <div className="nn-deck-topright">
            <span className="nn-deck-chip">
              <Clock size={11} /> {clock(duration)}
            </span>
            <span className="nn-deck-chip">
              {scenes.length} chapters
            </span>
          </div>
        </header>

        {/* the scene itself, drawn by VideoStage, sitting on the dark plate */}
        <div className="nn-deck-plate">
          {active && (
            <VideoStage
              scene={active}
              script={result.script}
              time={time}
              playing={playing}
              diagram={result.diagram}
              frame={activeFrame?.diagram}
            />
          )}
        </div>

        {/* the chapter line, as a headline rather than a caption */}
        <div className="nn-deck-caption">
          <p className="nn-deck-kicker">
            CHAPTER {String(activeSceneIndex + 1).padStart(2, '0')}
            {active ? ` · ${active.title.toUpperCase()}` : ''}
          </p>
          {headline.lead && (
            <h1 className="nn-deck-headline">
              {headline.lead}
              {headline.tail && <em> {headline.tail}</em>}
            </h1>
          )}
          {!headline.lead && active && <h1 className="nn-deck-headline">{active.title}</h1>}
        </div>

        {/* ======================= the control bar ===================== */}
        <div className="nn-deck-bar">
          <button
            className="nn-deck-play"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            title={playing ? 'Pause' : 'Play with narration'}
          >
            {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />}
          </button>

          <div className="nn-deck-track-wrap">
            <span className="nn-deck-time">{clock(time)}</span>
            {/*
              A native range input already gives arrow-key seeking, Home/End and
              a focus ring for free, which is why this is an input and not a
              div with a click handler. What it does not give is the behaviour
              people expect from a video player: arrows of one second are too
              small to be useful, and the labels were never announced. Both are
              fixed here rather than reimplementing the control.
            */}
            <input
              className="nn-deck-track"
              type="range"
              min={0}
              max={Math.round(duration)}
              step={1}
              value={Math.round(time)}
              onChange={(e) => onSeek(Number(e.target.value))}
              onKeyDown={(e) => {
                // ±5s / ±15s on arrows and PageUp/PageDown, matching the
                // convention of every video scrubber people already use.
                const step = e.shiftKey ? 15 : 5;
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  onSeek(Math.min(duration, time + step));
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  onSeek(Math.max(0, time - step));
                } else if (e.key === 'PageUp') {
                  e.preventDefault();
                  onSeek(Math.min(duration, time + 30));
                } else if (e.key === 'PageDown') {
                  e.preventDefault();
                  onSeek(Math.max(0, time - 30));
                }
              }}
              aria-label="Video position"
              aria-valuetext={`${clock(time)} of ${clock(duration)}`}
              style={{ ['--pct' as string]: `${pct}%` }}
            />
            <span className="nn-deck-time">{clock(duration)}</span>
          </div>

          <div className="nn-deck-bar-right">
            <button
              className={cn('nn-deck-icon', voiceOn && 'is-on')}
              onClick={onToggleVoice}
              aria-pressed={voiceOn}
              title={voiceOn ? 'Narration on' : 'Narration off'}
            >
              {voiceOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <button
              className={cn('nn-deck-icon nn-deck-voicebtn', voicePanel && 'is-on')}
              onClick={() => setVoicePanel((v) => !v)}
              aria-expanded={voicePanel}
              aria-controls="nn-deck-voices"
            >
              <span className={cn('nn-deck-voicedot', neural.state === 'ready' && 'is-neural')} />
              {neural.state === 'ready' ? 'Neural' : neural.state === 'loading' ? 'Loading' : 'Voice'}
            </button>
            <button
              className={cn('nn-deck-icon', chapterPanel && 'is-on')}
              onClick={() => setChapterPanel((v) => !v)}
              aria-expanded={chapterPanel}
              aria-controls="nn-deck-chapters"
            >
              Chapters <ChevronRight size={13} className={cn('nn-deck-chev', chapterPanel && 'is-open')} />
            </button>
          </div>

          {/*
            Depth is a property of the walkthrough, not a settings page, so it
            lives in the player's own toolbar. Two named cuts beat one checkbox:
            "Revision" says what the short version is FOR, "Full lesson" says
            what the long one does, and neither needs a tooltip.
          */}
          <div className="nn-deck-depth" role="group" aria-label="How detailed the walkthrough is">
            <button
              type="button"
              className={cn('nn-deck-depth-btn', !detail && 'is-on')}
              onClick={() => onChangeDetail(false)}
              aria-pressed={!detail}
            >
              Revision
            </button>
            <button
              type="button"
              className={cn('nn-deck-depth-btn', detail && 'is-on')}
              onClick={() => onChangeDetail(true)}
              aria-pressed={detail}
            >
              Full lesson
            </button>
          </div>
        </div>

        {/* the voice panel: the reason the narration sounds like a person */}
        {voicePanel && (
          <div className="nn-deck-panel" id="nn-deck-voices">
            <div className="nn-deck-panel-head">
              <h2>Narration</h2>
              <p>
                {neural.state === 'ready'
                  ? 'Kokoro, running on this device. No audio leaves the page.'
                  : neural.state === 'loading'
                    ? `Downloading the voice model${neural.progress !== null ? ` · ${Math.round(neural.progress * 100)}%` : '…'}`
                    : neural.state === 'failed'
                      ? 'The model could not be downloaded. The device voice is being used.'
                      : 'Neural voice is off. The device voice is being used.'}
              </p>
            </div>

            {neural.state === 'idle' && (
              <button className="nn-deck-primary" onClick={onEnableNeural}>
                <Sparkles size={14} /> Turn on the neural voice
                <span>one-time 90 MB download</span>
              </button>
            )}
            {neural.state === 'loading' && (
              <div className="nn-deck-download">
                <div className="nn-deck-download-bar">
                  <span style={{ width: `${(neural.progress ?? 0) * 100}%` }} />
                </div>
                <span>{neural.progress !== null ? `${Math.round(neural.progress * 100)}%` : 'starting…'}</span>
              </div>
            )}

            <div className="nn-deck-field">
              <span className="nn-deck-label">Language</span>
              <div className="nn-deck-chips">
                {NARRATION_LANGS.map((l) => {
                  const available = l.id === 'en' || l.id === 'hi' || KOKORO_VOICES.some((v) => v.lang.startsWith(l.id.split('-')[0]));
                  return (
                    <button
                      key={l.id}
                      className={cn('nn-deck-chipbtn', voiceLang === l.id && 'is-on')}
                      onClick={() => onVoiceLang(l.id)}
                      disabled={!available}
                      title={available ? l.sample : `No voice installed for ${l.label}`}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="nn-deck-field">
              <span className="nn-deck-label">Voice</span>
              <div className="nn-deck-voices">
                {KOKORO_VOICES.filter((v) => v.lang.startsWith(voiceLang.split('-')[0])).map((v) => (
                  <div key={v.id} className={cn('nn-deck-voice', kokoroVoice === v.id && 'is-on')}>
                    <button className="nn-deck-voice-pick" onClick={() => onKokoroVoice(v.id)}>
                      <span className="nn-deck-voice-name">
                        {v.name}
                        <span className={cn('nn-deck-grade', `g-${v.grade.toLowerCase()}`)}>{v.grade}</span>
                        {v.note && <span className="nn-deck-voice-note">{v.note}</span>}
                      </span>
                    </button>
                    <button
                      className="nn-deck-voice-hear"
                      onClick={() => onPreviewVoice(v.id)}
                      title={`Hear ${v.name}`}
                      aria-label={`Hear ${v.name}`}
                    >
                      <Play size={11} fill="currentColor" />
                    </button>
                  </div>
                ))}
                {KOKORO_VOICES.filter((v) => v.lang.startsWith(voiceLang.split('-')[0])).length === 0 && (
                  <p className="nn-deck-empty">
                    No voice for that language yet. English is used instead.
                  </p>
                )}
              </div>
            </div>

            {/*
              Hindi is a second engine, not a reskin of the first.
              Kokoro's Hindi voices are graded C on its own model card — it is
              strongest in English and thin elsewhere — so a Devanagari scene is
              routed to Supertonic instead. Both live in this panel because from
              the reader's side it is one decision: which voice reads my sheet.
            */}
            <div className="nn-deck-field">
              <span className="nn-deck-label">
                Hindi voice
                <span className="nn-deck-label-note">Devanagari scenes only</span>
              </span>
              <div className="nn-deck-voices">
                {SUPERTONIC_VOICES.map((v) => (
                  <div key={v.id} className={cn('nn-deck-voice', hindiVoice === v.id && 'is-on')}>
                    <button className="nn-deck-voice-pick" onClick={() => onHindiVoice(v.id)}>
                      <span className="nn-deck-voice-name">
                        {v.name}
                        <span className="nn-deck-voice-note">
                          {v.gender === 'female' ? 'female' : 'male'}
                        </span>
                      </span>
                    </button>
                  </div>
                ))}
              </div>
              {hindiLoad ? (
                <div className="nn-deck-download nn-deck-download--hindi">
                  <div className="nn-deck-download-bar">
                    <span style={{ width: `${hindiLoad.fraction * 100}%` }} />
                  </div>
                  <span>
                    {Math.round(hindiLoad.fraction * 100)}% · {hindiLoad.stage}
                  </span>
                </div>
              ) : (
                <p className="nn-deck-hint">
                  {hindiReady
                    ? 'Loaded. Devanagari scenes are read by this voice.'
                    : 'About 400 MB, downloaded only the first time a scene is in Devanagari. English scenes stay on the small model, so a sheet with no Hindi in it never pays for this.'}
                </p>
              )}
            </div>

            <p className="nn-deck-privacy">
              <ShieldCheck size={12} /> The model runs in this browser. Your PDF and its narration never leave the page.
            </p>
          </div>
        )}

        {/* the chapter list, folded out from the bar */}
        {chapterPanel && (
          <div className="nn-deck-panel nn-deck-chapters" id="nn-deck-chapters">
            {chapters.map((s, i) => (
              <button
                key={s.start}
                className={cn('nn-deck-chapter', i === activeSceneIndex && 'is-now', i < activeSceneIndex && 'is-past')}
                onClick={() => {
                  onSeek(s.start);
                  setChapterPanel(false);
                }}
              >
                <span className="nn-deck-chapter-num">{String(i + 1).padStart(2, '0')}</span>
                <span className="nn-deck-chapter-title">{s.title}</span>
                <span className="nn-deck-chapter-time">{clock(s.start)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ============================ the cards ======================== */}
      <section className="nn-deck-cards" aria-label="Study material">
        {/* 1 — the digest */}
        <article className="nn-deck-card is-paper">
          <header className="nn-deck-card-head">
            <h2>The whole idea</h2>
            {aiPending && (
              <span className="nn-deck-working"><Loader2 size={11} /> writing</span>
            )}
            {aiStudy && !aiPending && <span className="nn-deck-badge">NikAI</span>}
          </header>

          <p className="nn-deck-lede">
            {aiStudy?.summary ?? result.summary.thesis}
          </p>

          <ul className="nn-deck-points">
            {(aiStudy?.keyPoints ?? result.summary.keyPoints.slice(0, 4).map((p) => ({ heading: '', explanation: p.text })))
              .slice(0, 4)
              .map((p, i) => (
                <li key={`${p.heading}-${i}`}>
                  <span className={cn('nn-deck-dot', `tone-${i % 4}`)} aria-hidden />
                  <span>{p.heading ? <strong>{p.heading}. </strong> : null}{p.explanation}</span>
                </li>
              ))}
          </ul>

          {(aiStudy?.outcomes.length ?? 0) > 0 && (
            <div className="nn-deck-outcomes">
              <h3>After this chapter</h3>
              {aiStudy!.outcomes.slice(0, 3).map((o, i) => (
                <p key={i}>{o}</p>
              ))}
            </div>
          )}

          {aiNote && <p className="nn-deck-note">{aiNote}</p>}
        </article>

        {/* 2 — the questions */}
        <article className="nn-deck-card is-ink">
          <header className="nn-deck-card-head">
            <h2>Test yourself</h2>
            <span className="nn-deck-badge is-yellow">{questions.length || result.summary.questions.length}</span>
          </header>

          {questions.length > 0 ? (
            <>
              <ol className="nn-deck-questions">
                {questions.map((q, i) => {
                  const open = openQuestion === i;
                  return (
                    <li key={`${q.question}-${i}`} className={cn('nn-deck-question', open && 'is-open')}>
                      <button onClick={() => onToggleQuestion(i)} aria-expanded={open}>
                        <span className={cn('nn-deck-qnum', `tone-${q.type === 'recall' ? 0 : q.type === 'understanding' ? 1 : 3}`)}>
                          {i + 1}
                        </span>
                        <span className="nn-deck-qtext">{q.question}</span>
                        <span className="nn-deck-qtype">{q.type.slice(0, 4)}</span>
                      </button>
                      {open && <p className="nn-deck-answer">{q.answer}</p>}
                    </li>
                  );
                })}
              </ol>
              <button className="nn-deck-ghost" onClick={onRevealAll}>
                Reveal all answers
              </button>
            </>
          ) : (
            <ol className="nn-deck-questions">
              {result.summary.questions.slice(0, 4).map((q, i) => (
                <li key={i} className="nn-deck-question">
                  <button onClick={() => onToggleQuestion(i)} aria-expanded={openQuestion === i}>
                    <span className={cn('nn-deck-qnum', `tone-${i % 4}`)}>{i + 1}</span>
                    <span className="nn-deck-qtext">{q.text}</span>
                  </button>
                  {openQuestion === i && <p className="nn-deck-answer">{q.hint}</p>}
                </li>
              ))}
            </ol>
          )}
        </article>

        {/* 3 — the two pictures */}
        <article className="nn-deck-card is-paper">
          <header className="nn-deck-card-head">
            <h2>The pictures</h2>
            <span className="nn-deck-badge">
              {[primaryChart && 'chart', 'diagram', 'map'].filter(Boolean).join(' + ')}
            </span>
          </header>

          {/* Both render when the document supports both. A chart is a trend;
              a table is a comparison. Substituting one for the other loses the
              thing the model judged worth showing. */}
          {primaryChart && (
            <div className="nn-deck-figure">
              <SeriesChart series={primaryChart} className="nn-deck-chart" />
            </div>
          )}
          {primaryTable && (
            <div className="nn-deck-figure is-table">
              <StudyTableView table={primaryTable} />
            </div>
          )}

          <div className="nn-deck-figure is-diagram">
            <DiagramView diagram={result.diagram} frame={(activeFrame ?? result.script.frames[0])?.diagram} />
          </div>

          {/* The concept map is the one view that shows the document's shape
              rather than its content, so it stays — folded, because a radial
              layout at card width is unreadable until it is opened. */}
          <details className="nn-deck-map">
            <summary>Concept map <span>{result.diagram.nodes.length} ideas</span></summary>
            <ConceptMap diagram={result.diagram} />
          </details>

          {aiStudy && aiStudy.warnings.length > 0 && (
            <p className="nn-deck-warn">
              <AlertTriangle size={12} /> {aiStudy.warnings[0]}
            </p>
          )}
        </article>
      </section>

      {/* Questions come last: a question is what you have after reading. */}
      {source && source.trim().length > 200 && (
        <StudyAsk source={source} title={fileName} aiStudy={aiStudy} />
      )}

      <footer className="nn-deck-foot">
        <button className="nn-deck-ghost is-dark" onClick={onReset}>
          <ChevronLeft size={13} /> Analyse another PDF
        </button>
        <span>
          {result.summary.wordCount.toLocaleString()} words read · {scenes.length} chapters ·{' '}
          {aiStudy ? 'written by NikAI' : 'summarised on this device'}
        </span>
      </footer>
    </div>
  );
};

export default StudyDeck;
