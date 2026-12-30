import type { GroupItem } from '../types';

export type RosterGroup = Pick<GroupItem, 'name' | 'leader' | 'members'>;
export interface RosterResult {
  groups: RosterGroup[];
  error?: string;
  note?: string;
}

interface Row {
  cells: string[];
  line: number;
}

const headingsHint = 'Include headings such as Group and Student, or put one group name on each line.';
const invalid = (error: string): RosterResult => ({ groups: [], error });
export const nameKey = (name: string) => name.trim().normalize('NFC').toLowerCase();

// Keep the original column positions, including a leading empty cell in a TSV row.
// Quoted cells can contain commas, tabs, doubled quotes and physical line breaks.
function readRows(text: string, delimiter: string): { rows: Row[]; error?: string } {
  const rows: Row[] = [];
  let cells: string[] = [];
  let value = '';
  let quoted = false;
  let closed = false;
  let line = 1;
  let start = 1;
  const addCell = () => {
    cells.push(value.trim());
    value = '';
    closed = false;
  };
  const addRow = () => {
    addCell();
    if (cells.some(Boolean)) rows.push({ cells, line: start });
    cells = [];
  };
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        value += char;
        if (char === '\n') line++;
      }
    } else if (char === '\n') {
      addRow();
      start = ++line;
    } else if (delimiter.includes(char)) {
      addCell();
    } else if (closed && !/\s/.test(char)) {
      return { rows, error: 'Row ' + start + ' has text after a closing quote. Check the cell separators.' };
    } else if (char === '"' && !value.trim()) {
      quoted = true;
      value = '';
    } else {
      value += char;
    }
  }
  if (quoted) return { rows, error: 'Row ' + start + ' has an unclosed quote.' };
  addRow();
  return { rows };
}

function heading(value: string) {
  const label = value.normalize('NFKC').toLowerCase().replace(/[\s_#().:-]+/g, '');
  if (/^(group|team)(name|no|number|id)?$|^(組別|组别|組名|组名|小組|小组|組|组)$/.test(label)) return 'group';
  if (/^(group|team)?leader(name)?$|^(組長|组长|隊長|队长)$/.test(label)) return 'leader';
  if (/^((group|team)?member|student|participant)(name)?$|^(name|姓名|學生|学生|學生姓名|学生姓名|組員|组员)$/.test(label)) return 'student';
  if (/^((group|team)?member|student|participant|name|組員|组员|學生|学生)(name)?\d+(name)?$/.test(label)) return 'numbered';
  if (/^((group|team)?members|students|studentnames|membernames|names)$/.test(label)) return 'list';
  if (/^(topic|presentationtopic|title|project|email|studentid|id|notes?|remarks?|主題|主题)$/.test(label)) return 'metadata';
  return 'other';
}

function people(leader: string, names: string[]) {
  const distinct = new Map<string, string>();
  for (const name of [leader, ...names]) {
    if (name && !distinct.has(nameKey(name))) distinct.set(nameKey(name), name);
  }
  return Array.from(distinct.values());
}

export function parseStudentNames(text: string) {
  const result = readRows(text, ',\t');
  return { names: result.rows.flatMap(row => row.cells).filter(Boolean), error: result.error };
}

export function parseRoster(text: string): RosterResult {
  if (!text.trim()) return { groups: [] };
  if (text.length > 500_000) return invalid('This roster is too large. Paste fewer rows at a time or remove unused columns.');
  const first = text.split(/\r\n?|\n/).find(line => line.trim()) ?? '';
  const separator = first.replace(/"(?:[^"]|"")*"/g, '').includes('\t') ? '\t' : ',';
  const { rows, error } = readRows(text, separator);
  if (error) return invalid(error);
  if (!rows.length) return invalid('Enter a group name.');
  const headers = rows[0].cells;
  const labels = headers.map(heading);
  // A copied column can include empty spreadsheet cells on the right.
  const plain = rows.every(row => row.cells.slice(1).every(cell => !cell));
  const isHeader = labels.includes('group') && (!plain || rows.length > 1);
  if (!plain && !isHeader) return invalid(headingsHint);
  const groupIndex = isHeader ? labels.indexOf('group') : 0;
  const leaderIndex = isHeader ? labels.indexOf('leader') : -1;
  const students = isHeader ? labels.flatMap((label, i) =>
    ['student', 'numbered', 'list'].includes(label) ? [i] : []) : [];
  if (isHeader && (labels.lastIndexOf('group') !== groupIndex || labels.lastIndexOf('leader') !== leaderIndex)) {
    return invalid('Use one Group column and at most one Leader column.');
  }
  const ignored = isHeader ? headers.filter((text, i) => text && ['metadata', 'other'].includes(labels[i])) : [];
  if (isHeader && !students.length && leaderIndex < 0 && headers.some((text, i) => text && labels[i] === 'other')) {
    return invalid(headingsHint);
  }
  if (isHeader && rows.length === 1) return invalid('Add a row below the column headings.');
  // "Group, Student" can have several rows per group. Numbered columns are one group per row.
  const byStudent = students.length === 1 && labels[students[0]] === 'student';
  const groups = new Map<string, { name: string; leader: string; members: string[] }>();
  let repeated = false;
  for (const { cells, line } of rows.slice(isHeader ? 1 : 0)) {
    const name = cells[groupIndex];
    if (!name) return invalid('Row ' + line + ' needs a group name. Fill the blank group cell.');
    if (cells.slice(headers.length).some(Boolean) || (separator === ',' && !isHeader && cells.some(cell => cell.includes('\t')))) {
      return invalid('Check the columns on row ' + line + '. ' + headingsHint);
    }
    if (isHeader && cells.some((cell, i) => cell && !headers[i])) {
      return invalid('A column on row ' + line + ' has no heading. Label it or remove it.');
    }
    const key = nameKey(name);
    const match = groups.get(key);
    if (match && !byStudent) return invalid('Row ' + line + ' repeats "' + name + '". Use a unique group name or a Group and Student table.');
    const group = match ?? { name, leader: '', members: [] };
    const leader = cells[leaderIndex] ?? '';
    if (leader && group.leader && nameKey(group.leader) !== nameKey(leader)) {
      return invalid('Row ' + line + ' gives ' + name + ' a different leader. Use one leader per group.');
    }
    if (leader) group.leader = leader;
    for (const index of students) {
      const cell = cells[index];
      if (!cell) continue;
      if (labels[index] === 'list') {
        const list = parseStudentNames(cell);
        if (list.error) return invalid('Check the student names on row ' + line + '. ' + list.error);
        group.members.push(...list.names);
      } else {
        group.members.push(cell);
      }
    }
    groups.set(key, group);
  }
  const parsed = Array.from(groups.values(), ({ name, leader, members }) => {
    const unique = people(leader, members);
    if (unique.length < members.length + Number(Boolean(leader))) repeated = true;
    return { name, leader: leader || undefined, members: unique };
  });
  const sizeError = checkSize(parsed);
  if (sizeError) return invalid(sizeError);
  const note = [
    ignored.some(Boolean) && 'Ignored columns include ' + ignored.filter(Boolean).join(', ') + '.',
    repeated && 'Repeated names count once per group. Add initials for different students with the same name.',
  ].filter(Boolean).join(' ');
  return { groups: parsed, note };
}

function checkSize(groups: RosterGroup[]) {
  if (groups.length > 1000) return 'Use up to 1,000 groups per class.';
  if (groups.some(g => (g.members?.length ?? 0) > 1000)) return 'Use up to 1,000 students per group.';
}

export function quoteCell(value: string) {
  return /[",\t\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

export function otherMembers(group: RosterGroup) {
  return (group.members ?? []).filter(member => nameKey(member) !== nameKey(group.leader ?? ''));
}

export function serializeRoster(groups: RosterGroup[]) {
  if (!groups.length) return '';
  const members = groups.map(otherMembers);
  const width = Math.max(1, ...members.map(row => row.length));
  const header = ['Group', 'Leader', ...Array.from({ length: width }, (_, i) => 'Member ' + (i + 1))];
  return [header, ...groups.map((group, i) => [group.name, group.leader ?? '', ...members[i]])]
    .map(row => row.map(quoteCell).join(',')).join('\n');
}

export interface GroupEntry {
  name: string;
  leader: string;
  students: string;
  editing: number | null;
}

export const emptyEntry: GroupEntry = { name: '', leader: '', students: '', editing: null };

export interface RosterDraft {
  raw: string;
  // null means editing the whole roster. A separate input makes a paste additive by default mid-class.
  extra: string | null;
  entry: GroupEntry;
}

export interface RosterPreview extends RosterResult {
  raw: string;
  field?: 'group-roster' | 'group-name' | 'group-members';
  entryIndex?: number;
}

export function hasEntry(entry: GroupEntry) {
  return entry.editing !== null || Boolean(entry.name.trim() || entry.leader.trim() || entry.students.trim());
}

// The preview and both save buttons resolve exactly the same draft, even on the other tab.
export function previewRoster(
  { raw, extra, entry }: RosterDraft,
  saved?: { raw: string; groups: RosterGroup[] },
): RosterPreview {
  // Keep a legacy class usable even if it predates the current heading or uniqueness rules.
  const parsed = parseRoster(raw);
  const base: RosterResult = saved?.raw === raw && saved.groups.length && parsed.error
    ? { groups: saved.groups, note: 'Keeping the saved groups. Use unique names when editing the full roster.' }
    : parsed;
  if (base.error) return { ...base, raw, field: 'group-roster' };
  const groups = [...base.groups];
  const notes = [base.note];
  if (extra?.trim()) {
    const pasted = parseRoster(extra);
    if (pasted.error) return { ...pasted, raw, field: 'group-roster' };
    const existing = new Set(groups.map(group => nameKey(group.name)));
    const duplicate = pasted.groups.find(group => existing.has(nameKey(group.name)));
    if (duplicate) {
      return { groups, raw, field: 'group-roster', error: '"' + duplicate.name + '" is already in this class. Paste only new groups or edit the full roster.' };
    }
    groups.push(...pasted.groups);
    notes.push(pasted.note);
  }
  let entryIndex: number | undefined;
  if (hasEntry(entry)) {
    const name = entry.name.trim();
    const leader = entry.leader.trim();
    if (!name) return { groups, raw, field: 'group-name', error: 'Enter a group name to include these students.' };
    if (groups.some((group, i) => i !== entry.editing && nameKey(group.name) === nameKey(name))) {
      return { groups, raw, field: 'group-name', error: 'This group name is already in the roster. Choose a different name.' };
    }
    const { names, error } = parseStudentNames(entry.students);
    if (error) return { groups, raw, field: 'group-members', error };
    const members = people(leader, names);
    if (members.length < names.length) notes.push('Repeated names count once per group.');
    entryIndex = entry.editing ?? groups.length;
    groups[entryIndex] = { name, leader: leader || undefined, members };
  }
  const sizeError = checkSize(groups);
  if (sizeError) return { ...invalid(sizeError), raw, field: hasEntry(entry) ? 'group-members' : 'group-roster' };
  const source = extra?.trim() || entryIndex !== undefined ? serializeRoster(groups) : raw;
  if (source.length > 500_000) return { ...invalid('The combined roster is too large to back up.'), raw, field: 'group-roster' };
  return { groups, raw: source, note: notes.filter(Boolean).join(' '), entryIndex };
}
