import { SessionState, GroupItem } from '../types';

export const standalone = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-standalone');
export const CLOCK_KEY = standalone ? 'presentation_facilitator_standalone_clocks_v2' : 'presentation_facilitator_clocks_v1';
const STORAGE_KEY = standalone ? 'presentation_facilitator_standalone_session_v2' : 'presentation_facilitator_session_v1';
const LEGACY_ROSTER_HASH = 3562784588;

function rosterHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  }
  return hash >>> 0;
}

export const INITIAL_STATE: SessionState = {
  courseTitle: 'Presentation Session',
  rawGroupInput: '',
  pendingGroups: [],
  presentedGroups: [],
  currentGroup: null,
  currentRespondent: null,
  answeredMembers: [],

  // Presentation: Proportional to group size (default: 2 minutes per member)
  presTimingMode: 'per_member',
  presMinutesPerMember: 2,
  presentationMinutes: 14, // fallback if no members

  // Q&A: Fixed duration (default: 5 minutes)
  qaTimingMode: 'fixed',
  qaMinutes: 5,
  qaMinutesPerMember: 0.5,

  peerEvalFormUrl: '',
  soundEnabled: true,
  volume: 0.8,
  oneMinuteWarning: true,
};

interface OldDownload {
  courseTitle?: string;
  rawGroupInput?: string;
  pendingGroups?: GroupItem[];
  presentedGroups?: GroupItem[];
  currentGroup?: GroupItem | null;
  currentRespondent?: string | null;
  answeredMembers?: string[];
  presRate?: number;
  presFixed?: number;
  qaFixed?: number;
  qaRate?: number;
  isPresProp?: boolean;
  isQaProp?: boolean;
  peerUrl?: string;
  soundEnabled?: boolean;
}

// The earlier HTML file stored groups without IDs and a different set of timing fields.
// Preserve its data under the old keys, so opening an older copy still works.
export function upgradeDownload(old: OldDownload): SessionState {
  let next = 0;
  const identify = (g: GroupItem) => ({ ...g, id: 'offline-' + ++next });
  const pendingGroups = (old.pendingGroups ?? []).map(identify);
  const presentedGroups = (old.presentedGroups ?? []).map(identify).reverse();
  let currentGroup = null;
  if (old.currentGroup) {
    currentGroup = presentedGroups.find(g => g.name === old.currentGroup?.name);
    if (!currentGroup) {
      currentGroup = identify(old.currentGroup);
      presentedGroups.unshift(currentGroup);
    }
  }
  return {
    ...INITIAL_STATE,
    courseTitle: old.courseTitle ?? INITIAL_STATE.courseTitle,
    rawGroupInput: old.rawGroupInput ?? '',
    pendingGroups, presentedGroups, currentGroup,
    currentRespondent: old.currentRespondent ?? null,
    answeredMembers: old.answeredMembers ?? [],
    presTimingMode: old.isPresProp === false ? 'fixed' : 'per_member',
    presMinutesPerMember: old.presRate || INITIAL_STATE.presMinutesPerMember,
    presentationMinutes: old.presFixed || INITIAL_STATE.presentationMinutes,
    qaTimingMode: old.isQaProp ? 'per_member' : 'fixed',
    qaMinutes: old.qaFixed || INITIAL_STATE.qaMinutes,
    qaMinutesPerMember: old.qaRate || INITIAL_STATE.qaMinutesPerMember,
    peerEvalFormUrl: old.peerUrl ?? '',
    soundEnabled: old.soundEnabled ?? INITIAL_STATE.soundEnabled,
  };
}

export function loadSessionState(): SessionState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...INITIAL_STATE, ...JSON.parse(saved) };
    const previous = standalone && localStorage.getItem('presentation_facilitator_data_v1');
    if (previous) return upgradeDownload(JSON.parse(previous));
    const raw = localStorage.getItem(standalone ? 'dote5110_presenter_data_v6' : 'dote5110_presenter_session_v5');
    if (!raw) return INITIAL_STATE;
    const session = standalone ? upgradeDownload(JSON.parse(raw)) : { ...INITIAL_STATE, ...JSON.parse(raw) };
    if (session.courseTitle === 'DOTE5110 Statistical Analysis') session.courseTitle = INITIAL_STATE.courseTitle;
    if (session.peerEvalFormUrl === 'https://forms.gle/bKtEYEEkvUy3F4mt6' || session.peerEvalFormUrl?.includes('peer-eval-demo')) {
      session.peerEvalFormUrl = '';
    }
    if (rosterHash(session.rawGroupInput || '') === LEGACY_ROSTER_HASH) {
      Object.assign(session, {
        rawGroupInput: '', pendingGroups: [], presentedGroups: [],
        currentGroup: null, currentRespondent: null, answeredMembers: [],
      });
    }
    return session;
  } catch {
    return INITIAL_STATE;
  }
}

export function saveSessionState(state: SessionState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadClocks(groupId: string | null) {
  try {
    const upgrading = standalone && !localStorage.getItem(STORAGE_KEY);
    const key = upgrading ? 'presentation_facilitator_standalone_clocks_v1' : CLOCK_KEY;
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    if (value?.groupId !== (upgrading ? null : groupId)) return null;
    if (!Number.isFinite(value.presSeconds) || !Number.isFinite(value.qaSeconds)) return null;
    return {
      presSeconds: value.presSeconds as number,
      qaSeconds: value.qaSeconds as number,
      presDeadline: Number.isFinite(value.presDeadline) ? value.presDeadline as number : null,
      qaDeadline: Number.isFinite(value.qaDeadline) ? value.qaDeadline as number : null,
    };
  } catch {
    return null;
  }
}
