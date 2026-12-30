import { computePresentationMinutes, computeQaMinutes, type GroupItem, type SessionState } from '../types';
import { nameKey, parseRoster, serializeRoster, type RosterGroup } from './roster';

export type Timings = Pick<SessionState,
  'presTimingMode' | 'presMinutesPerMember' | 'presentationMinutes' |
  'qaTimingMode' | 'qaMinutes' | 'qaMinutesPerMember'>;

export const timingLimits = {
  presMinutesPerMember: { min: 0.5, max: 10, step: 0.5 },
  presentationMinutes: { min: 1, max: 60, step: 1 },
  qaMinutes: { min: 1, max: 30, step: 1 },
  qaMinutesPerMember: { min: 0.5, max: 5, step: 0.5 },
};

type Duration = keyof typeof timingLimits;
function validDuration(field: Duration, value: number) {
  const { min, max, step } = timingLimits[field];
  return value >= min && value <= max && Number.isInteger((value - min) / step);
}

export function validEstimate(timing: Timings) {
  const pres = timing.presTimingMode === 'fixed' ? 'presentationMinutes' : 'presMinutesPerMember';
  const qa = timing.qaTimingMode === 'fixed' ? 'qaMinutes' : 'qaMinutesPerMember';
  return validDuration(pres, timing[pres]) && validDuration(qa, timing[qa]);
}

// A rule change can hide an incomplete field before the browser validates the form.
// Keep previously saved values for those fields so backups can always be restored.
export function keepHiddenDurations(timing: Timings, saved: Timings) {
  const result = { ...timing };
  const hidden: Duration[] = [
    timing.presTimingMode === 'fixed' ? 'presMinutesPerMember' : 'presentationMinutes',
    timing.qaTimingMode === 'fixed' ? 'qaMinutesPerMember' : 'qaMinutes',
  ];
  for (const field of hidden) {
    if (!validDuration(field, timing[field])) result[field] = saved[field];
  }
  return result;
}

export type ClassSetup = Timings & Pick<SessionState, 'courseTitle' | 'peerEvalFormUrl' | 'rawGroupInput'> & {
  groups: RosterGroup[];
};

export function estimateClass(groups: RosterGroup[], timing: Timings) {
  const rows = groups.map(group => {
    const pres = computePresentationMinutes(group, timing.presTimingMode, timing.presMinutesPerMember, timing.presentationMinutes);
    const qa = computeQaMinutes(group, timing.qaTimingMode, timing.qaMinutes, timing.qaMinutesPerMember);
    return { group, pres, qa };
  });
  return {
    rows,
    students: groups.reduce((sum, group) => sum + (group.members?.length ?? 0), 0),
    total: Math.round(rows.reduce((sum, { pres, qa }) => sum + pres + qa, 0) * 10) / 10,
    usesDefault: (timing.presTimingMode === 'per_member' || timing.qaTimingMode === 'per_member') &&
      groups.some(group => !group.members?.length),
  };
}

// Presentation order, CSV/TSV formatting and column order are not changes to membership.
function sameGroup(a: RosterGroup, b: RosterGroup) {
  if (a.name !== b.name || (a.leader ?? '') !== (b.leader ?? '')) return false;
  const first = [...(a.members ?? [])].sort();
  const second = [...(b.members ?? [])].sort();
  return first.length === second.length && first.every((member, i) => member === second[i]);
}

export function compareRoster(current: RosterGroup[], proposed: RosterGroup[]) {
  // Older class files could contain two groups with the same display name.
  // Compare each saved group once so editing timing never merges those groups.
  const existing = new Map<string, RosterGroup[]>();
  for (const group of current) {
    const key = nameKey(group.name);
    const bucket = existing.get(key);
    if (bucket) bucket.push(group);
    else existing.set(key, [group]);
  }
  const added: RosterGroup[] = [];
  for (const group of proposed) {
    const previous = existing.get(nameKey(group.name));
    if (!previous) {
      added.push(group);
      continue;
    }
    const match = previous.findIndex(candidate => sameGroup(candidate, group));
    if (match < 0) return { kind: 'replace', added: proposed } as const;
    previous.splice(match, 1);
  }
  if (current.length + added.length !== proposed.length) return { kind: 'replace', added: proposed } as const;
  if (!current.length) return { kind: 'start', added } as const;
  return { kind: added.length ? 'append' : 'same', added } as const;
}

type ClassRoster = Pick<SessionState, 'pendingGroups' | 'presentedGroups' | 'currentGroup' | 'rawGroupInput'>;

// Older saved classes can have text that the original importer read differently.
// The actual groups are authoritative, including after a backup restore or Reset All.
export function savedRoster(session: ClassRoster) {
  const groups = [...session.pendingGroups, ...session.presentedGroups];
  if (session.currentGroup && !groups.some(g => g.id === session.currentGroup?.id)) groups.push(session.currentGroup);
  const parsed = parseRoster(session.rawGroupInput);
  if (!parsed.error && compareRoster(groups, parsed.groups).kind === 'same') {
    const byName = new Map(groups.map(group => [group.name, group]));
    return { raw: session.rawGroupInput, groups: parsed.groups.map(group => byName.get(group.name)!) };
  }
  const raw = serializeRoster(groups);
  return {
    raw, groups,
    originalImport: session.rawGroupInput.trim() && session.rawGroupInput !== raw ? session.rawGroupInput : undefined,
  };
}

function assignIds(groups: RosterGroup[], existing: GroupItem[]) {
  const reserved = new Set(existing.map(group => group.id));
  let next = 1;
  return groups.map(group => {
    let id: string;
    do { id = 'class-group-' + next++; } while (reserved.has(id));
    return { ...group, id };
  });
}

export function prepareSetup(session: SessionState, setup: ClassSetup, editorText = savedRoster(session).raw) {
  const { groups, ...settings } = setup;
  const current = [...session.pendingGroups, ...session.presentedGroups];
  const change = compareRoster(current, groups);
  const replacing = change.kind === 'replace';
  const resetClass = replacing || (change.kind === 'start' && groups.length > 0);
  const added = assignIds(change.added, current);
  const resetPres = resetClass || session.presTimingMode !== settings.presTimingMode ||
    (settings.presTimingMode === 'per_member'
      ? session.presMinutesPerMember !== settings.presMinutesPerMember
      : session.presentationMinutes !== settings.presentationMinutes);
  const resetQa = resetClass || session.qaTimingMode !== settings.qaTimingMode ||
    (settings.qaTimingMode === 'per_member'
      ? session.qaMinutesPerMember !== settings.qaMinutesPerMember
      : session.qaMinutes !== settings.qaMinutes);
  const next: SessionState = {
    ...session,
    ...settings,
    // Keep the original import text when the teacher only edited settings on an older roster.
    rawGroupInput: !resetClass && !added.length && settings.rawGroupInput === editorText
      ? session.rawGroupInput : settings.rawGroupInput,
    pendingGroups: resetClass ? added : added.length ? [...session.pendingGroups, ...added] : session.pendingGroups,
    ...(resetClass && { presentedGroups: [], currentGroup: null, answeredMembers: [], currentRespondent: null }),
  };
  return { next, replacing, resetClass, resetPres, resetQa };
}
