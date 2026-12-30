import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, AlertTriangle, Users, MessageSquareQuote, Presentation, Dice5, CheckCircle2 } from 'lucide-react';
import { computePresentationMinutes, computeQaMinutes, clockStatus, formatTime, type GroupItem, type TimingMode } from '../types';
import { playTick, playFanfare } from '../utils/audio';
import confetti from 'canvas-confetti';

interface DualTimerProps {
  currentGroup: GroupItem | null;
  isDrawingGroup: boolean;
  // Presentation Timer State
  presSecondsRemaining: number;
  presIsRunning: boolean;
  presTimingMode: TimingMode;
  presMinutesPerMember: number;
  presentationMinutes: number;
  onTogglePresTimer: () => void;
  onResetPresTimer: () => void;
  onAdjustPresSeconds: (delta: number) => void;
  onSetPresPerMember: (minutesPerMember: number) => void;

  // Q&A Timer State
  qaSecondsRemaining: number;
  qaIsRunning: boolean;
  qaTimingMode: TimingMode;
  qaMinutes: number;
  qaMinutesPerMember: number;
  onToggleQaTimer: () => void;
  onResetQaTimer: () => void;
  onAdjustQaSeconds: (delta: number) => void;
  onSetQaDuration: (qaMin: number) => void;

  // Q&A Random Respondent Draw
  currentRespondent: string | null;
  answeredMembers: string[];
  soundEnabled: boolean;
  onSelectRespondent: (name: string) => void;
  onResetRespondents: () => void;
}

export const DualTimer: React.FC<DualTimerProps> = ({
  currentGroup,
  isDrawingGroup,
  presSecondsRemaining,
  presIsRunning,
  presTimingMode,
  presMinutesPerMember,
  presentationMinutes,
  onTogglePresTimer,
  onResetPresTimer,
  onAdjustPresSeconds,
  onSetPresPerMember,

  qaSecondsRemaining,
  qaIsRunning,
  qaTimingMode,
  qaMinutes,
  qaMinutesPerMember,
  onToggleQaTimer,
  onResetQaTimer,
  onAdjustQaSeconds,
  onSetQaDuration,

  currentRespondent,
  answeredMembers,
  soundEnabled,
  onSelectRespondent,
  onResetRespondents,
}) => {
  const [isShufflingRespondent, setIsShufflingRespondent] = useState(false);
  const [candidateName, setCandidateName] = useState<string>('');
  const drawGenerationRef = useRef(0);
  const drawTimeoutRef = useRef<number | null>(null);
  const groupRef = useRef(currentGroup);
  groupRef.current = currentGroup;

  const cancelRespondentDraw = () => {
    drawGenerationRef.current++;
    if (drawTimeoutRef.current !== null) window.clearTimeout(drawTimeoutRef.current);
    drawTimeoutRef.current = null;
    setIsShufflingRespondent(false);
    setCandidateName('');
  };

  useEffect(() => {
    cancelRespondentDraw();
    return () => {
      drawGenerationRef.current++;
      if (drawTimeoutRef.current !== null) window.clearTimeout(drawTimeoutRef.current);
    };
  }, [currentGroup, currentRespondent, isDrawingGroup]);

  const membersList = currentGroup?.members ?? [];
  const memberCount = membersList.length || 7;
  const activePresTotalMin = computePresentationMinutes(currentGroup, presTimingMode, presMinutesPerMember, presentationMinutes);
  const activeQaTotalMin = computeQaMinutes(currentGroup, qaTimingMode, qaMinutes, qaMinutesPerMember);

  const isPresOvertime = presSecondsRemaining < 0;
  const isPresWarning = presSecondsRemaining <= 60 && presSecondsRemaining > 0;

  const isQaOvertime = qaSecondsRemaining < 0;
  const isQaWarning = qaSecondsRemaining <= 60 && qaSecondsRemaining > 0;

  // Random draw member to answer for Q&A
  const handleDrawRespondent = () => {
    if (isShufflingRespondent || isDrawingGroup) return;
    if (!membersList.length) {
      alert('Please load or select a group with members first.');
      return;
    }

    // Prefer members who haven't answered yet in this group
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
      setCandidateName(temp);
      if (soundEnabled) playTick(0.4);
      iterations++;

      if (iterations < maxIterations) {
        speed += 14;
        drawTimeoutRef.current = window.setTimeout(step, speed);
      } else {
        drawTimeoutRef.current = null;
        const picked = pool[randIdx];
        setIsShufflingRespondent(false);
        setCandidateName('');
        onSelectRespondent(picked);

        if (soundEnabled) playFanfare(0.6);
        try {
          confetti({
            disableForReducedMotion: true,
            particleCount: 40,
            spread: 50,
            origin: { y: 0.5 },
            colors: ['#10b981', '#6366f1', '#f59e0b'],
          });
        } catch {
          // ignore
        }
      }
    };
    step();
  };

  return (
    <section id="timers" tabIndex={-1} aria-labelledby="timers-heading" className="flex min-w-0 flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-6 shadow-xl">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">Class timers</span>
          <h2 id="timers-heading" className="text-xl font-bold text-white">Presentation &amp; Q&amp;A</h2>
        </div>
        {currentGroup && <a href="#class-draw" className="inline-flex min-h-9 items-center text-xs font-semibold text-indigo-300 lg:hidden">Back to group ↑</a>}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`px-2.5 py-1 rounded-lg font-semibold border ${
            presIsRunning
              ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-300 animate-pulse'
              : 'bg-slate-950 border-slate-800 text-slate-400'
          }`}>
            Presentation {clockStatus(presSecondsRemaining, presIsRunning, activePresTotalMin)}
          </span>
          <span className={`px-2.5 py-1 rounded-lg font-semibold border ${
            qaIsRunning
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 animate-pulse'
              : 'bg-slate-950 border-slate-800 text-slate-400'
          }`}>
            Q&amp;A {clockStatus(qaSecondsRemaining, qaIsRunning, activeQaTotalMin)}
          </span>
        </div>
      </div>

      {/* Two Dedicated Separated Timer Cards Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* TIMER 1: Presentation Clock */}
        <div className={`relative flex flex-col justify-between rounded-2xl border p-5 transition-all duration-300 shadow-md ${
          presIsRunning
            ? 'border-indigo-500/80 bg-gradient-to-b from-indigo-950/40 via-slate-950 to-slate-950 ring-2 ring-indigo-500/30'
            : 'border-slate-800 bg-slate-950/90'
        }`}>
          <div>
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5 mb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Presentation className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Presentation Time</h3>
                  <div className="flex items-center gap-1 text-[11px] text-indigo-300">
                    <Users className="h-3 w-3" />
                    <span>
                      {presTimingMode === 'per_member'
                        ? membersList.length > 0
                          ? `${memberCount} students × ${presMinutesPerMember}m = ${activePresTotalMin}m`
                          : `${activePresTotalMin} min · 7 students assumed`
                        : `Fixed ${activePresTotalMin}m`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Presentation Digits Display */}
            <div className="my-3 text-center">
              <div role="timer" aria-label="Presentation time"
                className={`font-mono text-5xl lg:text-6xl font-black tracking-tight transition-colors ${
                  isPresOvertime
                    ? 'text-rose-500 animate-pulse'
                    : isPresWarning
                    ? 'text-amber-400'
                    : presIsRunning
                    ? 'text-indigo-200'
                    : 'text-white'
                }`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatTime(presSecondsRemaining)}
              </div>

              {isPresOvertime && (
                <div className="mt-1 flex items-center justify-center gap-1 text-xs font-black text-rose-400 uppercase">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Presentation Overtime</span>
                </div>
              )}
              {isPresWarning && (
                <div className="mt-1 text-xs font-bold text-amber-400">
                  ⚠️ Final 60 Seconds
                </div>
              )}
            </div>
          </div>

          {/* Presentation Controls */}
          <div className="mt-3 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={onTogglePresTimer}
                className={`col-span-2 flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 font-bold text-xs text-white shadow-md transition active:scale-[0.99] ${
                  presIsRunning
                    ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
                    : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
                }`}
              >
                {presIsRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                <span>{presIsRunning ? 'Pause Pres (Space)' : 'Start Pres (Space)'}</span>
              </button>

              <button
                onClick={() => onResetPresTimer()}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition"
                aria-label="Reset presentation timer" title="Reset presentation timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <span className="text-[11px]">Adjust presentation</span>
              <div className="flex gap-1">
                <button
                  aria-label="Add one presentation minute" title="Add one presentation minute" onClick={() => onAdjustPresSeconds(60)}
                  className="min-h-8 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold"
                >
                  +1m
                </button>
                <button
                  aria-label="Subtract one presentation minute" title="Subtract one presentation minute" onClick={() => onAdjustPresSeconds(-60)}
                  className="min-h-8 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold"
                >
                  -1m
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* TIMER 2: Q&A Clock + Random Respondent Draw */}
        <div className={`relative flex flex-col justify-between rounded-2xl border p-5 transition-all duration-300 shadow-md ${
          qaIsRunning
            ? 'border-emerald-500/80 bg-gradient-to-b from-emerald-950/40 via-slate-950 to-slate-950 ring-2 ring-emerald-500/30'
            : 'border-slate-800 bg-slate-950/90'
        }`}>
          <div>
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5 mb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <MessageSquareQuote className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Q&amp;A discussion</h3>
                  <div className="text-[11px] text-emerald-400 font-medium">
                    {qaTimingMode === 'fixed'
                      ? `Fixed ${activeQaTotalMin}m`
                      : membersList.length > 0
                        ? `${memberCount} students × ${qaMinutesPerMember}m = ${activeQaTotalMin}m`
                        : `${activeQaTotalMin} min · 7 students assumed`}
                  </div>
                </div>
              </div>
            </div>

            {/* Q&A Digits Display */}
            <div className="my-3 text-center">
              <div role="timer" aria-label="Q&A time"
                className={`font-mono text-5xl lg:text-6xl font-black tracking-tight transition-colors ${
                  isQaOvertime
                    ? 'text-rose-500 animate-pulse'
                    : isQaWarning
                    ? 'text-amber-400'
                    : qaIsRunning
                    ? 'text-emerald-300'
                    : 'text-white'
                }`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatTime(qaSecondsRemaining)}
              </div>

              {isQaOvertime && (
                <div className="mt-0.5 flex items-center justify-center gap-1 text-xs font-black text-rose-400 uppercase">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Q&A Overtime</span>
                </div>
              )}
              {isQaWarning && (
                <div className="mt-0.5 text-xs font-bold text-amber-400">
                  ⚠️ Final 60 Seconds of Q&A
                </div>
              )}
            </div>

          </div>

          {/* Q&A Controls */}
          <div className="mt-3 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={onToggleQaTimer}
                className={`col-span-2 flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 font-bold text-xs text-white shadow-md transition active:scale-[0.99] ${
                  qaIsRunning
                    ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
                    : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
                }`}
              >
                {qaIsRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                <span>{qaIsRunning ? 'Pause Q&A (Q)' : 'Start Q&A (Q)'}</span>
              </button>

              <button
                onClick={() => onResetQaTimer()}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition"
                aria-label="Reset Q&A timer" title="Reset Q&A timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <span className="text-[11px]">Adjust Q&amp;A</span>
              <div className="flex gap-1">
                <button
                  aria-label="Add one Q&A minute" title="Add one Q&A minute" onClick={() => onAdjustQaSeconds(60)}
                  className="min-h-8 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold"
                >
                  +1m
                </button>
                <button
                  aria-label="Subtract one Q&A minute" title="Subtract one Q&A minute" onClick={() => onAdjustQaSeconds(-60)}
                  className="min-h-8 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold"
                >
                  -1m
                </button>
              </div>
            </div>
          </div>
        </div>

      </div>

      <section aria-label="Q&A respondent" className="rounded-xl border border-emerald-900/50 bg-slate-950/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-44">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-300">
              Q&amp;A respondent
              {!!answeredMembers.length && (
                <>
                  <span className="font-medium text-slate-400">{answeredMembers.length} picked</span>
                  <button type="button" onClick={() => { cancelRespondentDraw(); onResetRespondents(); }}
                    className="font-medium text-slate-300 underline underline-offset-2">Reset picks</button>
                </>
              )}
            </div>
            <p aria-live={isShufflingRespondent ? 'off' : 'polite'}
              className={'mt-1 [overflow-wrap:anywhere] ' + (currentRespondent || isShufflingRespondent
                ? 'text-xl font-bold text-white' : 'text-xs text-slate-400')}>
              {isShufflingRespondent ? candidateName : currentRespondent ||
                (!currentGroup ? 'Draw a group to pick a student.' : membersList.length ? 'Pick a name or press A for a random draw.' : 'No students listed for this group.')}
            </p>
          </div>
          <button type="button" onClick={handleDrawRespondent} disabled={isDrawingGroup || isShufflingRespondent || !membersList.length}
            className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50">
            <Dice5 className={'h-4 w-4 ' + (isShufflingRespondent ? 'animate-spin' : '')} />
            {currentRespondent ? 'Draw Another Member (A)' : 'Draw Member to Answer (A)'}
          </button>
        </div>
        {!!membersList.length && (
          <div className="mt-3 flex max-h-32 flex-wrap gap-1.5 overflow-auto p-1">
            {membersList.map((member, i) => {
              const alreadyPicked = answeredMembers.includes(member);
              return (
                <button key={i} type="button" disabled={isDrawingGroup} aria-pressed={currentRespondent === member}
                  onClick={() => { cancelRespondentDraw(); onSelectRespondent(member); }}
                  className={'flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium [overflow-wrap:anywhere] ' +
                    (currentRespondent === member ? 'border-emerald-500 bg-emerald-600 text-white' :
                    alreadyPicked ? 'border-emerald-800 bg-emerald-950 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-400')}>
                  {alreadyPicked && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />}{member}
                </button>
              );
            })}
          </div>
        )}
      </section>
      {/* Quick rate selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-semibold">Presentation</span>
          <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800">
            <button
              onClick={() => onSetPresPerMember(2)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                presMinutesPerMember === 2 && presTimingMode === 'per_member'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              2m / student
            </button>
            <button
              onClick={() => onSetPresPerMember(1)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                presMinutesPerMember === 1 && presTimingMode === 'per_member'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              1m / student
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400 font-semibold">Q&amp;A</span>
          <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800">
            <button
              onClick={() => onSetQaDuration(5)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                qaMinutes === 5 && qaTimingMode === 'fixed'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              5m Fixed
            </button>
            <button
              onClick={() => onSetQaDuration(3)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                qaMinutes === 3 && qaTimingMode === 'fixed'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              3m Fixed
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
