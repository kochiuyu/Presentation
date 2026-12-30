import React, { useState } from 'react';
import { Settings, Check, ListChecks, Calculator } from 'lucide-react';
import { hasEntry, previewRoster } from '../utils/roster';
import { keepHiddenDurations, timingLimits, type ClassSetup, type Timings } from '../utils/classroom';
import { isFormLink } from '../utils/backup';
import type { GroupItem, TimingMode } from '../types';
import { RosterEditor, focusField, startEditor } from './RosterEditor';

interface SetupPanelProps extends Timings {
  courseTitle: string;
  rawGroupInput: string;
  savedGroups: GroupItem[];
  originalImport?: string;
  peerEvalFormUrl: string;
  onUpdateCourseTitle?: (title: string) => void;
  onInitialize: (params: ClassSetup) => boolean;
  onDirtyChange: (dirty: boolean) => void;
}

export const SetupPanel = React.memo(function SetupPanel({
  courseTitle: initialCourse,
  rawGroupInput: initialRaw,
  presTimingMode: initialPresMode,
  presMinutesPerMember: initialPresRate,
  presentationMinutes: initialPresMin,
  qaTimingMode: initialQaMode,
  qaMinutes: initialQaMin,
  qaMinutesPerMember: initialQaRate,
  savedGroups, originalImport, onDirtyChange,
  peerEvalFormUrl: initialPeerUrl,
  onUpdateCourseTitle,
  onInitialize,
}: SetupPanelProps) {
  const [courseTitle, setCourseTitle] = useState(initialCourse);
  const [roster, setRoster] = useState(() => startEditor(initialRaw));

  // Sync courseTitle if initialCourse changes externally
  React.useEffect(() => {
    setCourseTitle(initialCourse);
  }, [initialCourse]);

  // Presentation timing state
  const [presTimingMode, setPresTimingMode] = useState<TimingMode>(initialPresMode);
  const [presRate, setPresRate] = useState<number>(initialPresRate);
  const [presFixed, setPresFixed] = useState<number>(initialPresMin);

  // QA timing state
  const [qaTimingMode, setQaTimingMode] = useState<TimingMode>(initialQaMode);
  const [qaFixed, setQaFixed] = useState<number>(initialQaMin);
  const [qaRate, setQaRate] = useState<number>(initialQaRate);

  // Keep the setup controls aligned with changes made by the timer quick controls.
  React.useEffect(() => setPresTimingMode(initialPresMode), [initialPresMode]);
  React.useEffect(() => setPresRate(initialPresRate), [initialPresRate]);
  React.useEffect(() => setQaTimingMode(initialQaMode), [initialQaMode]);
  React.useEffect(() => setQaFixed(initialQaMin), [initialQaMin]);

  const [peerUrl, setPeerUrl] = useState(initialPeerUrl);
  const [justSaved, setJustSaved] = useState(false);
  const [titleSaved, setTitleSaved] = useState(false);
  const preview = React.useMemo(() =>
    previewRoster(roster, { raw: initialRaw, groups: savedGroups }), [roster, initialRaw, savedGroups]);
  const timing = {
    presTimingMode, presMinutesPerMember: presRate, presentationMinutes: presFixed,
    qaTimingMode, qaMinutes: qaFixed, qaMinutesPerMember: qaRate,
  };

  const dirty = hasEntry(roster.entry) || Boolean(roster.extra?.trim()) || roster.raw !== initialRaw ||
    peerUrl !== initialPeerUrl || presTimingMode !== initialPresMode || presRate !== initialPresRate ||
    presFixed !== initialPresMin || qaTimingMode !== initialQaMode || qaFixed !== initialQaMin || qaRate !== initialQaRate;
  React.useEffect(() => {
    onDirtyChange(dirty);
    if (dirty) setJustSaved(false);
  }, [dirty, onDirtyChange]);

  const fixRoster = () => {
    const field = preview.field ?? 'group-name';
    setRoster(previous => ({ ...previous, tab: field === 'group-roster' ? 'paste' : 'guided' }));
    focusField(field);
  };

  const handleInit = (returnToClass = false) => {
    if (preview.error) return fixRoster();
    const invalid = Array.from(document.querySelectorAll<HTMLInputElement>('#setup-section input[type="number"]'))
      .find(input => !input.checkValidity());
    if (invalid) {
      invalid.scrollIntoView({ block: 'center' });
      invalid.reportValidity();
      return;
    }

    const formUrl = peerUrl.trim();
    if (formUrl && !isFormLink(formUrl)) {
      alert('Enter a full http:// or https:// form link.');
      focusField('peer-form-url');
      return;
    }
    const durations = keepHiddenDurations(timing, {
      presTimingMode: initialPresMode, presMinutesPerMember: initialPresRate, presentationMinutes: initialPresMin,
      qaTimingMode: initialQaMode, qaMinutes: initialQaMin, qaMinutesPerMember: initialQaRate,
    });
    const saved = onInitialize({
      ...durations,
      courseTitle: courseTitle.trim() || 'Presentation Session',
      rawGroupInput: preview.raw,
      groups: preview.groups,
      peerEvalFormUrl: formUrl,
    });
    if (!saved) return;

    setPresFixed(durations.presentationMinutes);
    setPresRate(durations.presMinutesPerMember);
    setQaFixed(durations.qaMinutes);
    setQaRate(durations.qaMinutesPerMember);
    setRoster(startEditor(preview.raw, roster.tab));
    setPeerUrl(formUrl);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2500);
    if (returnToClass) requestAnimationFrame(() => {
      const target = document.getElementById('class-draw');
      if (location.hash && /^https?:$/.test(location.protocol)) history.replaceState(history.state, '', '#class-draw');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start' });
    });
  };

  const handleQuickSaveTitle = () => {
    if (onUpdateCourseTitle) {
      onUpdateCourseTitle(courseTitle.trim() || 'Presentation Session');
      setTitleSaved(true);
      setTimeout(() => setTitleSaved(false), 2000);
    }
  };

  return (
    <section id="setup-section" tabIndex={-1} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-6 shadow-xl scroll-mt-36 sm:scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
            <Settings className="h-4 w-4" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">Classroom setup</span>
            <h2 className="text-lg font-bold text-white">Course, timing &amp; groups</h2>
          </div>
        </div>

      </div>

      <div className="mt-4 space-y-4">
        {/* Course title (Allow changes at the bottom) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="course-title" className="block text-xs font-semibold text-slate-300">
              Course or session title
            </label>
            <span className="text-[11px] text-indigo-300 font-medium">
              Editable for any course
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="course-title"
              type="text" maxLength={500}
              value={courseTitle}
              onChange={(e) => {
                setCourseTitle(e.target.value);
                if (onUpdateCourseTitle) {
                  onUpdateCourseTitle(e.target.value);
                }
              }}
              placeholder="Course or session name"
              className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none"
            />
            {onUpdateCourseTitle && (
              <button
                type="button"
                onClick={handleQuickSaveTitle}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  titleSaved
                    ? 'border-emerald-500 bg-emerald-950 text-emerald-300'
                    : 'border-indigo-700/60 bg-indigo-950/60 hover:bg-indigo-900/80 text-indigo-300'
                }`}
              >
                {titleSaved ? '✓ Saved' : 'Save Title'}
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Timing Configuration Box */}
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 p-3.5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-300 border-b border-slate-800/80 pb-2">
            <Calculator className="h-4 w-4" />
            <span>Time per group</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Presentation Rule */}
            <div className="space-y-2">
              <span className="block font-semibold text-slate-200">
                Presentation
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={presTimingMode === 'per_member'}
                  onClick={() => setPresTimingMode('per_member')}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-xs font-medium transition ${
                    presTimingMode === 'per_member'
                      ? 'border-indigo-500 bg-indigo-950/70 text-indigo-200 font-bold'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  Per student
                </button>
                <button
                  type="button"
                  aria-pressed={presTimingMode === 'fixed'}
                  onClick={() => setPresTimingMode('fixed')}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-xs font-medium transition ${
                    presTimingMode === 'fixed'
                      ? 'border-indigo-500 bg-indigo-950/70 text-indigo-200 font-bold'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  Fixed time
                </button>
              </div>

              {presTimingMode === 'per_member' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-slate-400">Minutes per student</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 1.5, 2].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPresRate(val)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                          presRate === val
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {val} min
                      </button>
                    ))}
                    <input
                      aria-label="Presentation minutes per member"
                      type="number" required
                      {...timingLimits.presMinutesPerMember}
                      value={presRate || ''}
                      onChange={(e) => setPresRate(Number(e.target.value))}
                      className="w-16 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-white font-mono focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-slate-400">Presentation minutes</span>
                  <input
                    aria-label="Fixed presentation minutes"
                    type="number" required
                    {...timingLimits.presentationMinutes}
                    value={presFixed || ''}
                    onChange={(e) => setPresFixed(Number(e.target.value))}
                    className="w-20 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-white font-mono focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Q&A Rule */}
            <div className="space-y-2">
              <span className="block font-semibold text-slate-200">
                Q&amp;A
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={qaTimingMode === 'fixed'}
                  onClick={() => setQaTimingMode('fixed')}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-xs font-medium transition ${
                    qaTimingMode === 'fixed'
                      ? 'border-emerald-500 bg-emerald-950/70 text-emerald-200 font-bold'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  Fixed time
                </button>
                <button
                  type="button"
                  aria-pressed={qaTimingMode === 'per_member'}
                  onClick={() => setQaTimingMode('per_member')}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-xs font-medium transition ${
                    qaTimingMode === 'per_member'
                      ? 'border-emerald-500 bg-emerald-950/70 text-emerald-200 font-bold'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  Per student
                </button>
              </div>

              {qaTimingMode === 'fixed' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-slate-400">Q&amp;A minutes</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[5, 3, 2].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setQaFixed(val)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                          qaFixed === val
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {val} min
                      </button>
                    ))}
                    <input
                      aria-label="Fixed Q&A minutes"
                      type="number" required
                      {...timingLimits.qaMinutes}
                      value={qaFixed || ''}
                      onChange={(e) => setQaFixed(Number(e.target.value))}
                      className="w-16 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-slate-400">Minutes per student</span>
                  <input
                    aria-label="Q&A minutes per member"
                    type="number" required
                    {...timingLimits.qaMinutesPerMember}
                    value={qaRate || ''}
                    onChange={(e) => setQaRate(Number(e.target.value))}
                    className="w-20 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        <RosterEditor
          value={roster} onChange={setRoster} preview={preview} timing={timing} saved={savedGroups} savedText={initialRaw}
          originalImport={originalImport}
          onSave={() => handleInit(true)} onFix={fixRoster}
        />

        {/* Evaluation form link */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="peer-form-url" className="block text-xs font-semibold text-slate-300">
              Evaluation form link
            </label>
            <span className="text-[11px] text-indigo-400 font-medium">
              Optional
            </span>
          </div>
          <input
            id="peer-form-url"
            type="url"
            value={peerUrl}
            onChange={(e) => setPeerUrl(e.target.value)}
            placeholder="https://forms.gle/your-form"
            className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none font-mono"
          />
          <p className="mt-1 text-[11px] text-slate-500 flex items-center gap-1.5">
            <span>Saved link</span>
            <span className="min-w-0 text-slate-400 font-mono truncate">{initialPeerUrl || 'None'}</span>
          </p>
        </div>

        {/* Save button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-xs text-slate-500">
            Saving applies all setup fields. Changing a time rule resets that clock.
          </p>

          <button
            onClick={() => handleInit()}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/30 transition active:scale-95"
          >
            {justSaved ? <Check className="h-4 w-4 text-emerald-300" /> : <ListChecks className="h-4 w-4" />}
            <span>{justSaved ? 'Changes applied' : 'Apply Changes & Save'}</span>
          </button>
        </div>
      </div>
    </section>
  );
});

