import { useState } from 'react';
import { ArrowUp, Check, Clock3, ClipboardList, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { compareRoster, estimateClass, validEstimate, type Timings } from '../utils/classroom';
import {
  emptyEntry, hasEntry, otherMembers, quoteCell, serializeRoster,
  type RosterDraft, type RosterGroup, type RosterPreview,
} from '../utils/roster';

export type EditorState = RosterDraft & { tab: 'guided' | 'paste' };

interface Props {
  value: EditorState;
  preview: RosterPreview;
  saved: RosterGroup[];
  savedText: string;
  originalImport?: string;
  timing: Timings;
  onChange: (next: EditorState) => void;
  onSave: () => void;
  onFix: () => void;
}

export function startEditor(raw: string, tab: EditorState['tab'] = 'guided'): EditorState {
  return { raw, tab, extra: raw.trim() ? '' : null, entry: emptyEntry };
}

export function focusField(id: string) {
  requestAnimationFrame(() => {
    const field = document.getElementById(id);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
  });
}

export function RosterEditor({ value, preview, saved, savedText, originalImport, timing, onChange, onSave, onFix }: Props) {
  const { tab, entry, raw, extra } = value;
  const { groups, error, note, entryIndex } = preview;
  const [missingName, setMissingName] = useState(false);
  const inProgress = hasEntry(entry);
  const editing = entry.editing !== null;
  const guided = tab === 'guided';
  const adding = extra !== null;
  const change = compareRoster(saved, groups);
  const estimate = estimateClass(groups, timing);
  const showTime = validEstimate(timing);
  const edited = inProgress || Boolean(extra?.trim()) || raw !== savedText;
  const count = groups.length;
  const label = count + (count === 1 ? ' group' : ' groups');
  const students = estimate.students + (estimate.students === 1 ? ' student' : ' students');
  const errorText = error || (missingName && guided && !entry.name.trim() ? 'Enter a group name.' : '');
  const patch = (next: Partial<EditorState>) => {
    setMissingName(false);
    onChange({ ...value, ...next });
  };
  const setEntry = (next: Partial<typeof entry>) => patch({ entry: { ...entry, ...next } });

  const stage = () => {
    if (error) return onFix();
    if (!entry.name.trim()) {
      setMissingName(true);
      return focusField('group-name');
    }
    onChange(startEditor(preview.raw));
    focusField('group-name');
  };

  const edit = (group: RosterGroup, index: number) => {
    patch({
      tab: 'guided',
      entry: {
        name: group.name, leader: group.leader ?? '', editing: index,
        students: otherMembers(group).map(quoteCell).join('\n'),
      },
    });
    focusField('group-name');
  };

  const remove = (index: number) => {
    const text = serializeRoster(groups.filter((_, i) => i !== index));
    onChange(startEditor(text, tab));
  };

  const switchScope = () => {
    if (adding) {
      // A new paste can be re-used as a complete roster without pasting twice.
      if (extra.trim() && raw !== savedText && !window.confirm('Use this paste instead of your unsaved roster edits?')) return;
      patch({ raw: extra.trim() ? extra : raw, extra: null });
    } else {
      patch({ extra: '' });
    }
    focusField('group-roster');
  };
  const tabStyle = (selected: boolean) => 'roster-tab ' + (selected ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800');
  const hideErrorField = error && ((preview.field === 'group-roster') === guided);

  return (
    <section id="roster-section" aria-labelledby="roster-heading" tabIndex={-1}
      className="roster min-w-0 rounded-2xl border border-slate-700 bg-slate-950/60 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <h3 id="roster-heading" className="flex items-center gap-2 text-base font-bold text-slate-100">
          <Users className="h-4 w-4 text-indigo-300" aria-hidden /> Student groups &amp; roster
        </h3>
        {edited && (saved.length > 0 || raw.trim()) && (
          <button type="button" className="min-h-8 text-xs font-semibold text-indigo-300 underline underline-offset-2"
            onClick={() => {
              if (!window.confirm('Discard unsaved roster edits? Your saved class and timing settings will stay as they are.')) return;
              setMissingName(false);
              onChange(startEditor(savedText, tab));
              focusField(guided ? 'group-name' : 'group-roster');
            }}>Revert edits</button>
        )}
      </div>
      {originalImport && !edited && (
        <div className="mt-3 rounded-lg border border-amber-800 bg-amber-950/40 p-3 text-xs leading-relaxed text-amber-200">
          Your saved groups differ from the original paste. We’ve kept your class as it was.
          <button type="button" className="mt-1 block min-h-8 font-semibold underline underline-offset-2"
            onClick={() => {
              patch({ raw: originalImport, extra: null, tab: 'paste' });
              focusField('group-roster');
            }}>Review original paste</button>
        </div>
      )}
      <div className="my-3 flex gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1" role="group" aria-label="Roster entry method">
        <button type="button" aria-pressed={guided} className={tabStyle(guided)} onClick={() => patch({ tab: 'guided' })}>
          <Plus aria-hidden /> Add groups
        </button>
        <button type="button" aria-pressed={!guided} className={tabStyle(!guided)} onClick={() => patch({ tab: 'paste' })}>
          <ClipboardList aria-hidden /> Paste spreadsheet
        </button>
      </div>

      {guided ? (
        <div className="space-y-3">
          {editing && <p className="text-sm font-semibold text-indigo-300">Editing {entry.name || 'group'}</p>}
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <label>Group name <span className="text-indigo-300">*</span>
              <input id="group-name" aria-required="true" value={entry.name} onChange={e => setEntry({ name: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); stage(); } }}
                aria-invalid={preview.field === 'group-name' || missingName} aria-describedby={errorText ? 'roster-error' : undefined}
                placeholder="e.g. Blue" autoComplete="off" />
            </label>
            <label>Leader <span>(optional)</span>
              <input value={entry.leader} onChange={e => setEntry({ leader: e.target.value })} placeholder="e.g. Lee" autoComplete="off" />
            </label>
          </div>
          <label>Student names <span>(optional)</span>
            <textarea id="group-members" value={entry.students} onChange={e => setEntry({ students: e.target.value })} rows={2}
              aria-invalid={preview.field === 'group-members'} aria-describedby="student-hint"
              placeholder="One per line, or separated by commas" />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p id="student-hint" className="min-w-32 flex-1 text-xs leading-relaxed text-slate-400">
              The leader counts once. Save includes this entry.
            </p>
            <div className="flex items-center gap-2">
              {inProgress && (
                <button type="button" className="roster-action text-slate-300 hover:bg-slate-800" onClick={() => patch({ entry: emptyEntry })}>
                  {editing ? 'Cancel edit' : 'Clear'}
                </button>
              )}
              <button type="button" className="roster-action border border-indigo-700/60 bg-indigo-950/70 text-indigo-200 hover:bg-indigo-900" onClick={stage}>
                {editing ? <Check aria-hidden /> : <Plus aria-hidden />} {editing ? 'Update group' : 'Add group'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {inProgress && (
            <button type="button" onClick={() => { patch({ tab: 'guided' }); focusField('group-name'); }}
              className="block text-left text-xs font-medium text-indigo-300 underline underline-offset-2">
              {editing ? 'Finish your group edit before changing the spreadsheet.' : 'Your manual entry is included. Return to it.'}
            </button>
          )}
          {(saved.length > 0 || adding) && !editing && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="text-indigo-200">{adding ? 'Add to this class' : 'Edit full roster'}</strong>
              <button type="button" className="py-1 font-medium text-slate-300 underline underline-offset-4"
                disabled={!adding && (!raw.trim() || preview.field === 'group-roster')} onClick={switchScope}>
                {adding ? (extra.trim() ? 'Use as full roster' : 'Edit full roster') : 'Add to this class'}
              </button>
            </div>
          )}
          <label htmlFor="group-roster">{adding ? 'Paste new groups only' : 'Paste groups from a spreadsheet or list'}</label>
          <textarea id="group-roster" rows={5} value={extra ?? raw} spellCheck={false} readOnly={editing}
            aria-invalid={preview.field === 'group-roster'} aria-describedby="paste-hint"
            onChange={e => patch(adding ? { extra: e.target.value } : { raw: e.target.value })}
            placeholder={'Group\tStudent\nBlue\tLee\nBlue\tZoe\nGreen\tAli\nGreen\tMax'} className="font-mono" />
          <p id="paste-hint" className="text-xs leading-relaxed text-slate-400">
            Copy the headings too. Use <strong>Group, Student</strong> for student rows or <strong>Group, Leader, Member 1, Member 2</strong> for group rows. A list of group names needs no headings.
          </p>
        </div>
      )}

      {errorText && (
        <div id="roster-error" role="alert" className="mt-3 rounded-lg border border-rose-800 bg-rose-950 p-3 text-sm font-medium text-rose-200">
          {errorText} {hideErrorField && <button type="button" className="underline" onClick={onFix}>Go to field</button>}
        </div>
      )}

      {!error && count > 0 && (
        <div className="mt-4 space-y-2">
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
            <div role="status" className="flex flex-wrap items-center justify-between gap-1.5 bg-indigo-950/60 px-3 py-3">
              <strong className="text-sm text-indigo-100">{label} · {students}</strong>
              <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums text-emerald-300">
                {showTime ? <><Clock3 className="h-3.5 w-3.5" aria-hidden /> {estimate.total} min total</> : 'Check time settings'}
              </span>
            </div>
            <ul aria-label="Roster preview" className="max-h-60 divide-y divide-slate-800 overflow-y-auto">
              {estimate.rows.map(({ group, pres, qa }, i) => (
                <li key={i} className="flex items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <strong className="text-sm font-bold text-slate-100">{group.name}</strong>
                      {showTime && <span className="text-xs font-medium tabular-nums text-slate-300">{pres} min + {qa} min Q&amp;A</span>}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {group.members?.length ? group.members.map((member, j) => (
                        <span key={j}>{j > 0 && ', '}{member}{group.leader === member && ' (leader)'}</span>
                      )) : 'No students listed'}
                    </p>
                  </div>
                  {inProgress ? (
                    i === entryIndex && <span className="text-xs font-medium text-indigo-300">Draft</span>
                  ) : (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" className="roster-icon text-indigo-300" onClick={() => edit(group, i)} aria-label={'Edit ' + group.name}><Pencil aria-hidden /></button>
                      <button type="button" className="roster-icon text-rose-300" onClick={() => remove(i)} aria-label={'Remove ' + group.name}><Trash2 aria-hidden /></button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            {showTime && 'Estimate excludes changeovers. '}
            {showTime && estimate.usesDefault && 'We allow time for 7 students in groups without names. '}{note}
          </p>
        </div>
      )}
      {!error && change.kind === 'replace' && (
        <p className="mt-3 text-xs font-semibold leading-relaxed text-amber-300">
          {count ? 'Replacing this roster' : 'Clearing the roster'} resets the draw history and both clocks. You’ll confirm before saving.
        </p>
      )}
      {!error && change.kind === 'append' && (
        <p className="mt-3 text-xs font-medium text-emerald-300">
          {change.added.length} new {change.added.length === 1 ? 'group joins' : 'groups join'} the queue. Earlier draws stay in place.
        </p>
      )}
      {!error && count > 0 && (
        <button type="button" onClick={onSave} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-indigo-500">
          <ArrowUp className="h-4 w-4" aria-hidden /> Save {label} &amp; return to class
        </button>
      )}
    </section>
  );
}
