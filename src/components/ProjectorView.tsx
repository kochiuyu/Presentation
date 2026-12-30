import React, { useEffect, useRef, useState } from 'react';
import {
  Minimize2,
  Play,
  Pause,
  Dice5,
  QrCode,
  RotateCcw,
  Presentation,
  MessageSquareQuote,
  Users,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { clockStatus, formatTime, computePresentationMinutes, type GroupItem, type TimingMode } from '../types';
import { playTick, playFanfare } from '../utils/audio';
import confetti from 'canvas-confetti';
import { useDialogFocus } from '../utils/useDialogFocus';

interface ProjectorViewProps {
  isOpen: boolean;
  onClose: () => void;
  courseTitle: string;
  currentGroup: GroupItem | null;
  pendingGroups: GroupItem[];
  presentedGroups: GroupItem[];

  // Group Draw Animation & Triggers
  isDrawingGroup: boolean;
  drawingCandidate: string;
  onDrawNextGroup: () => void;
  onResetAll: () => void;

  // Presentation Timer
  presSecondsRemaining: number;
  presIsRunning: boolean;
  presTimingMode: TimingMode;
  presMinutesPerMember: number;
  presentationMinutes: number;
  onTogglePresTimer: () => void;
  onResetPresTimer: () => void;

  // Q&A Timer
  qaSecondsRemaining: number;
  qaIsRunning: boolean;
  qaMinutes: number;
  onToggleQaTimer: () => void;
  onResetQaTimer: () => void;

  // Q&A Member Draw
  currentRespondent: string | null;
  answeredMembers: string[];
  soundEnabled: boolean;
  onSelectRespondent: (name: string) => void;

  onOpenQr?: () => void;
}

export const ProjectorView: React.FC<ProjectorViewProps> = ({
  isOpen,
  onClose,
  courseTitle,
  currentGroup,
  pendingGroups,
  presentedGroups,
  isDrawingGroup,
  drawingCandidate,
  onDrawNextGroup,
  onResetAll,
  presSecondsRemaining,
  presIsRunning,
  presTimingMode,
  presMinutesPerMember,
  presentationMinutes,
  onTogglePresTimer,
  onResetPresTimer,
  qaSecondsRemaining,
  qaIsRunning,
  qaMinutes,
  onToggleQaTimer,
  onResetQaTimer,
  currentRespondent,
  answeredMembers,
  soundEnabled,
  onSelectRespondent,
  onOpenQr,
}) => {
  const [isShufflingRespondent, setIsShufflingRespondent] = useState(false);
  const [candidateRespondentName, setCandidateRespondentName] = useState<string>('');
  const [showPoolDrawer, setShowPoolDrawer] = useState(false);
  React.useLayoutEffect(() => {
    if (!isOpen) return;
    const roomy = window.matchMedia('(min-height: 865px) and (min-width: 960px)');
    const update = () => setShowPoolDrawer(roomy.matches);
    update();
    roomy.addEventListener('change', update);
    return () => roomy.removeEventListener('change', update);
  }, [isOpen]);
  const dialogRef = useDialogFocus(isOpen);
  const drawGenerationRef = useRef(0);
  const drawTimeoutRef = useRef<number | null>(null);
  const groupRef = useRef(currentGroup);
  groupRef.current = currentGroup;

  useEffect(() => {
    drawGenerationRef.current++;
    if (drawTimeoutRef.current !== null) window.clearTimeout(drawTimeoutRef.current);
    drawTimeoutRef.current = null;
    setIsShufflingRespondent(false);
    setCandidateRespondentName('');
    return () => {
      drawGenerationRef.current++;
      if (drawTimeoutRef.current !== null) window.clearTimeout(drawTimeoutRef.current);
    };
  }, [currentGroup, isOpen, currentRespondent, isDrawingGroup]);

  if (!isOpen) return null;

  const membersList = currentGroup?.members ?? [];
  const handleDrawRespondent = () => {
    if (isShufflingRespondent || !membersList.length) return;
    const uncalled = membersList.filter((m) => !answeredMembers.includes(m));
    const pool = uncalled.length > 0 ? uncalled : membersList;

    setIsShufflingRespondent(true);
    const drawGeneration = ++drawGenerationRef.current;
    const drawnGroup = currentGroup;
    let speed = 40;
    let iterations = 0;
    const maxIterations = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 20;

    const step = () => {
      if (drawGeneration !== drawGenerationRef.current || groupRef.current !== drawnGroup) return;
      const randIdx = Math.floor(Math.random() * pool.length);
      const temp = pool[randIdx];
      setCandidateRespondentName(temp);
      if (soundEnabled) playTick(0.4);
      iterations++;

      if (iterations < maxIterations) {
        speed += 14;
        drawTimeoutRef.current = window.setTimeout(step, speed);
      } else {
        drawTimeoutRef.current = null;
        const picked = pool[randIdx];
        setIsShufflingRespondent(false);
        setCandidateRespondentName('');
        onSelectRespondent(picked);
        if (soundEnabled) playFanfare(0.7);
        try {
          confetti({
            disableForReducedMotion: true,
            particleCount: 50,
            spread: 60,
            origin: { y: 0.5 },
          });
        } catch {
          // ignore
        }
      }
    };
    step();
  };

  const handleConfirmReset = () => {
    if (window.confirm('Reset all groups and timers? This returns all groups to the remaining pool for a new session.')) {
      onResetAll();
    }
  };

  const total = pendingGroups.length + presentedGroups.length;
  const remaining = pendingGroups.length;
  const stageName = isDrawingGroup ? drawingCandidate || 'Drawing…' : currentGroup?.name;
  const presentationTime = computePresentationMinutes(currentGroup, presTimingMode, presMinutesPerMember, presentationMinutes);
  const openRoster = () => {
    onClose();
    requestAnimationFrame(() => {
      const editor = document.getElementById('roster-section');
      editor?.focus({ preventScroll: true });
      editor?.scrollIntoView({ block: 'start' });
    });
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Projector view" data-projector tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 px-3 py-3 text-white sm:px-6 lg:px-8">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex min-w-0 flex-1 basis-72 items-center justify-between gap-3 sm:justify-start">
          <h2 title={courseTitle} className="min-w-0 truncate text-base font-bold tracking-tight md:text-xl">
            {courseTitle || 'Presentation Session'}
          </h2>
          <span className="shrink-0 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-300">
            Groups drawn <strong className="ml-1 text-white">{presentedGroups.length} / {total}</strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button onClick={() => setShowPoolDrawer(value => !value)} aria-expanded={showPoolDrawer}
            aria-controls="projector-pool" className="projection-action bg-slate-900 text-amber-300">
            <Users aria-hidden /> Pool ({remaining}) {showPoolDrawer ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
          </button>
          <button onClick={onOpenQr} disabled={!onOpenQr} title={onOpenQr ? 'Show evaluation QR' : 'Add a form link in Setup first'} className="projection-action bg-slate-900 text-slate-100">
            <QrCode aria-hidden /> Form QR
          </button>
          <button onClick={handleConfirmReset} disabled={!total} title="Reset all groups and clocks" aria-label="Reset All"
            className="projection-action bg-slate-900 text-rose-300">
            <RotateCcw aria-hidden /><span className="hidden md:inline">Reset All</span>
          </button>
          <button onClick={onClose} className="projection-action bg-slate-800 text-white">
            <Minimize2 aria-hidden /> Exit <span className="hidden sm:inline">[Esc]</span>
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <section id="projector-pool" aria-label="Remaining groups" hidden={!showPoolDrawer}
          className="mx-auto mt-2 w-full max-w-6xl rounded-xl border border-slate-800 bg-slate-900/70 p-2">
          <div className="flex max-h-[14dvh] flex-wrap items-center justify-center gap-2 overflow-y-auto text-sm">
            <strong className="px-2 text-amber-300">{remaining} of {total} waiting</strong>
            {pendingGroups.map(group => (
              <span key={group.id} className={'rounded-lg px-3 py-1 font-medium ' +
                (isDrawingGroup && drawingCandidate === group.name ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-100')}>
                {group.name}
                {group.leader && <span className="ml-2 text-xs">· {group.leader}</span>}
                {!!group.members?.length && <span className="ml-2 text-xs">({group.members.length})</span>}
              </span>
            ))}
            {!remaining && <span className="text-slate-300">{total ? 'All groups drawn' : 'No groups yet'}</span>}
          </div>
        </section>

        <div className="projector-stage mx-auto my-auto flex w-full max-w-6xl shrink-0 flex-col items-center text-center">
          <div className="flex w-full flex-col items-center gap-2" aria-live={isDrawingGroup ? 'off' : 'polite'}>
            {stageName ? (
              <>
                <span className={'text-xs font-bold uppercase tracking-[.22em] ' + (isDrawingGroup ? 'text-amber-300' : 'text-indigo-300')}>
                  {isDrawingGroup ? 'Drawing next group' : 'Now on stage'}
                </span>
                <h3 className={'projector-name max-w-full font-black tracking-tight ' +
                  (isDrawingGroup ? 'animate-pulse text-amber-200' : 'text-white')}>{stageName}</h3>
                {!isDrawingGroup && membersList.length > 0 && (
                  <div className="flex max-h-[12dvh] max-w-full flex-wrap items-center justify-center gap-1.5 overflow-y-auto text-sm">
                    {membersList.map((name, index) => (
                      <span key={index} className={'rounded-lg border px-3 py-1 font-medium ' + (
                        name === currentRespondent ? 'border-emerald-400 bg-emerald-900 text-white' :
                        answeredMembers.includes(name) ? 'border-emerald-800 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-200'
                      )}>
                        {answeredMembers.includes(name) && '✓ '}{name}{name === currentGroup?.leader && ' · Leader'}
                      </span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <h3 className="projector-name font-black tracking-tight">{!total ? 'Add groups to begin' : remaining ? 'Ready to draw' : 'All groups drawn'}</h3>
                {!total ? (
                  <button className="projection-action bg-indigo-600 text-white" onClick={openRoster}>
                    <Users aria-hidden /> Add your groups
                  </button>
                ) : (
                  <p className="text-base text-slate-300 sm:text-lg">
                    {remaining ? 'Choose Draw Next Group or press N.' : 'Use Reset All to start a new round.'}
                  </p>
                )}
              </>
            )}
          </div>

          {!isDrawingGroup && (isShufflingRespondent || currentRespondent) && (
            <div className="flex max-w-full flex-wrap items-center justify-center gap-x-4 rounded-2xl border border-emerald-700 bg-emerald-950/60 px-6 py-2">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                {isShufflingRespondent ? 'Drawing respondent' : 'Q&A respondent'}
              </span>
              <strong className="text-xl leading-tight font-extrabold text-white md:text-3xl" aria-live={isShufflingRespondent ? 'off' : 'polite'}>
                {isShufflingRespondent ? candidateRespondentName : currentRespondent}
              </strong>
            </div>
          )}

          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
            <ProjectedClock phase="presentation" minutes={presentationTime} seconds={presSecondsRemaining}
              running={presIsRunning} toggle={onTogglePresTimer} reset={onResetPresTimer} />
            <ProjectedClock phase="qa" minutes={qaMinutes} seconds={qaSecondsRemaining}
              running={qaIsRunning} toggle={onToggleQaTimer} reset={onResetQaTimer} />
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
        <div className="hidden gap-x-4 text-sm text-slate-400 lg:flex">
          <span><kbd>Space</kbd> Presentation</span><span><kbd>Q</kbd> Q&amp;A</span>
          <span><kbd>R</kbd> Reset presentation</span><span><kbd>Shift + R</kbd> Reset Q&amp;A</span>
        </div>
        <div className="flex flex-1 flex-wrap justify-center gap-2 lg:justify-end">
          <button onClick={handleDrawRespondent} disabled={isDrawingGroup || isShufflingRespondent || !membersList.length}
            className="projection-action bg-emerald-900 text-emerald-200">
            <Dice5 aria-hidden /> Draw respondent (A)
          </button>
          <button onClick={onDrawNextGroup} disabled={isDrawingGroup || !remaining} className="projection-action bg-indigo-600 text-white">
            <Dice5 aria-hidden /> {isDrawingGroup ? 'Drawing…' : 'Draw Next Group (N)'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ProjectedClockProps {
  phase: 'presentation' | 'qa';
  minutes: number;
  seconds: number;
  running: boolean;
  toggle: () => void;
  reset: () => void;
}

function ProjectedClock({ phase, minutes, seconds, running, toggle, reset }: ProjectedClockProps) {
  const pres = phase === 'presentation';
  const title = pres ? 'Presentation' : 'Q&A';
  const action = pres ? 'Pres (Space)' : 'Q&A (Q)';
  const time = formatTime(seconds);
  const accent = pres ? 'text-indigo-300' : 'text-emerald-300';
  const border = !running ? 'border-slate-800' : pres ? 'border-indigo-400' : 'border-emerald-400';
  const digits = seconds <= 0 ? 'text-rose-400' : seconds <= 60 ? 'text-amber-300' : running ? accent : 'text-white';

  return (
    <section aria-label={title + ' clock'} className={'projector-clock flex min-w-0 flex-col items-center justify-center rounded-3xl border-2 bg-slate-900/80 ' + border}>
      <div className={'flex flex-wrap items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest sm:text-sm ' + accent}>
        {pres ? <Presentation size={16} aria-hidden /> : <MessageSquareQuote size={16} aria-hidden />}
        <span>{title} · {minutes} min</span>
        <span className={'rounded-md bg-slate-800 px-2 py-1 text-xs tracking-normal ' + digits}>
          {clockStatus(seconds, running, minutes)}
        </span>
      </div>
      <div role="timer" aria-label={title + ' time'} className={'projector-time font-mono font-black tabular-nums ' + digits}
        style={{ fontSize: 'calc(var(--digits) * ' + Math.min(1, 5.5 / time.length) + ')' }}>{time}</div>
      <div className="flex items-center gap-2">
        <button onClick={toggle} className={'projection-action text-white ' +
          (running ? 'bg-amber-700' : pres ? 'bg-indigo-600' : 'bg-emerald-700')}>
          {running ? <Pause aria-hidden /> : <Play aria-hidden />}
          {running ? 'Pause ' : 'Start '}{action}
        </button>
        <button onClick={() => reset()} className="projection-action bg-slate-800 text-slate-100" aria-label={'Reset ' + title + ' clock'} title={'Reset ' + title + ' clock'}>
          <RotateCcw aria-hidden /> Reset
        </button>
      </div>
    </section>
  );
}
