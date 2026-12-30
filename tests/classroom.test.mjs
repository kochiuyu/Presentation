import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyEntry, parseRoster, previewRoster, serializeRoster, quoteCell, otherMembers } from '../src/utils/roster.ts';
import { estimateClass, prepareSetup, savedRoster, validEstimate, keepHiddenDurations } from '../src/utils/classroom.ts';
import { createBackup, parseBackup, isFormLink } from '../src/utils/backup.ts';
import { clockStatus, formatTime } from '../src/types.ts';
import { INITIAL_STATE as defaults, upgradeDownload } from '../src/utils/storage.ts';

const sample = 'Group\tStudent\nBlue\tLee\nBlue\tZoe\nGreen\tAli\nGreen\tMax';
function read(raw) {
  const result = parseRoster(raw);
  assert.equal(result.error, undefined);
  return result.groups;
}
const example = read(sample);

test('one student per row groups repeated names, even when interleaved', () => {
  const csv = '\uFEFF Student Name,Group Name\r\nLee,Blue\r\nAli,Green\r\nZoe,Blue\r\nMax,Green\r\n';
  assert.deepEqual(read(csv), example);
  assert.deepEqual(example.map(g => [g.name, ...g.members]), [['Blue', 'Lee', 'Zoe'], ['Green', 'Ali', 'Max']]);
  const result = estimateClass(example, defaults);
  assert.equal(result.students, 4);
  assert.equal(result.total, 18);
  assert.deepEqual(result.rows.map(r => [r.pres, r.qa]), [[4, 5], [4, 5]]);
});

test('one row per group ignores topics, handles quotes and counts the leader once', () => {
  const text = 'Topic,Member 1,Group,Leader,Member 2\n"One,\nTwo",Zoe,Blue,Lee,lee\n"Topic ""B""","Wong, Kai",Green,Ali,';
  const groups = read(text);
  assert.deepEqual(groups.map(g => [g.name, g.leader, ...g.members]),
    [['Blue', 'Lee', 'Lee', 'Zoe'], ['Green', 'Ali', 'Ali', 'Wong, Kai']]);
  assert.match(parseRoster(text).note, /Topic/);
  assert.deepEqual(read(serializeRoster(groups)), groups);
});

test('plain names, CRLF, bilingual headings, empty columns and spaces', () => {
  assert.deepEqual(read('  Alpha \r\n \r\n Beta  ').map(g => g.name), ['Alpha', 'Beta']);
  const groups = read('組別\t組長\t組員1\t組員2\n紫組\t\t小華\t小明');
  assert.deepEqual(groups[0].members, ['小華', '小明']);
  assert.equal(groups[0].leader, undefined);
  assert.equal(read('Group\tLeader\tMember 1\nBlue\t\tZoe')[0].leader, undefined);
  assert.deepEqual(read('Group,Student,Student ID\nBlue,Sue,0123')[0].members, ['Sue']);
});

test('ambiguous columns, missing group cells and invalid quotes never become partial rosters', () => {
  for (const [raw, reason] of [
    ['Blue\tLee\nGreen\tAli', /headings/],
    ['Group,Person\nBlue,Lee', /headings/],
    ['Group,Student\nBlue,Lee\n,Zoe', /Row 3/],
    ['Group\tStudent\r\n\tLee', /Row 2/],
    ['Student,Group\nLee,Blue\nAli,', /Row 3/],
    ['Group,Leader,Member 1\nA,Sue,Jane\nA,Sam,Bill', /repeats/],
    ['Group,Student,Leader\nA,Lee,Sam\nA,Kai,Sue', /different leader/],
    ['Group,Student\nBlue,Lee,Zoe', /columns/],
    ['Group,Student\nBlue,"Zoe', /unclosed/],
    ['Group,Student', /row below/],
    ['Blue\nblue', /repeats/],
  ]) {
    assert.match(parseRoster(raw).error, reason, raw);
    assert.deepEqual(parseRoster(raw).groups, []);
  }
});

test('one save includes a guided draft, the next save does not duplicate it', () => {
  const entry = { ...emptyEntry, name: 'North', leader: 'Lee', students: 'Lee, Zoe\n"Ko, Kai"\t周' };
  const preview = previewRoster({ raw: '', extra: null, entry });
  assert.equal(preview.error, undefined);
  assert.deepEqual(preview.groups[0].members, ['Lee', 'Zoe', 'Ko, Kai', '周']);
  const repeated = previewRoster({ raw: preview.raw, extra: '', entry: emptyEntry });
  assert.deepEqual(repeated.groups, preview.groups);
  const edit = { ...entry, editing: 0, students: otherMembers(preview.groups[0]).map(quoteCell).join('\n') };
  assert.deepEqual(previewRoster({ raw: preview.raw, extra: null, entry: edit }).groups, preview.groups);
  assert.equal(previewRoster({ raw: '', extra: null, entry: { ...entry, name: '' } }).field, 'group-name');
});

test('pasted additions and manual drafts combine exactly once, with duplicate protection', () => {
  const draft = { raw: sample, extra: 'Gold', entry: { ...emptyEntry, name: 'Rose' } };
  const result = previewRoster(draft);
  assert.deepEqual(read(result.raw).map(g => g.name), ['Blue', 'Green', 'Gold', 'Rose']);
  assert.equal(previewRoster({ ...draft, extra: 'green' }).field, 'group-roster');
  assert.equal(previewRoster({ ...draft, extra: 'rose' }).field, 'group-name');
  assert.equal(previewRoster({ ...draft, extra: 'Group\tStudent\n\tMax' }).field, 'group-roster');
});

test('timing estimates follow fixed rules, proportional rules and the seven-person fallback', () => {
  const groups = [...example, { name: 'Unknown' }];
  const settings = { ...defaults, presTimingMode: 'fixed', presentationMinutes: 8, qaTimingMode: 'per_member', qaMinutesPerMember: 1.5 };
  const result = estimateClass(groups, settings);
  assert.equal(result.students, 4);
  assert.equal(result.usesDefault, true);
  assert.equal(result.total, 40.5);
  assert.equal(estimateClass(groups, { ...settings, qaTimingMode: 'fixed' }).usesDefault, false);
});

const active = {
  ...defaults, rawGroupInput: sample,
  currentGroup: { ...example[0], id: 'blue', presentedAt: '10:18' },
  currentRespondent: 'Zoe', answeredMembers: ['Lee', 'Zoe'],
  pendingGroups: [{ ...example[1], id: 'class-group-1' }],
};
active.presentedGroups = [active.currentGroup];
function setup(groups, overrides = {}) {
  const { courseTitle, peerEvalFormUrl, presTimingMode, presMinutesPerMember, presentationMinutes,
    qaTimingMode, qaMinutes, qaMinutesPerMember } = active;
  return { courseTitle, peerEvalFormUrl, presTimingMode, presMinutesPerMember, presentationMinutes,
    qaTimingMode, qaMinutes, qaMinutesPerMember, rawGroupInput: serializeRoster(groups), groups, ...overrides };
}

test('an extra group preserves both clocks, active object, responses, previous draws and pending order', () => {
  const proposal = [example[1], { name: 'Gold' }, { ...example[0], members: ['Zoe', 'Lee'] }];
  const change = prepareSetup(active, setup(proposal));
  assert.equal(change.replacing || change.resetClass || change.resetPres || change.resetQa, false);
  const state = change.next;
  assert.strictEqual(state.currentGroup, active.currentGroup);
  assert.strictEqual(state.presentedGroups, active.presentedGroups);
  assert.equal(state.currentRespondent, 'Zoe');
  assert.deepEqual(state.answeredMembers, ['Lee', 'Zoe']);
  assert.strictEqual(state.pendingGroups[0], active.pendingGroups[0]);
  assert.deepEqual(state.pendingGroups.map(g => g.name), ['Green', 'Gold']);
  assert.equal(new Set(savedRoster(state).groups.map(g => g.id)).size, 3);
  const backup = parseBackup(createBackup(state, 127, 316));
  assert.deepEqual(backup.clocks, { presSeconds: 127, qaSeconds: 316 });
  assert.deepEqual(savedRoster(backup.session).groups.map(g => g.name), ['Green', 'Gold', 'Blue']);
  assert.equal(prepareSetup(backup.session, setup(proposal)).next.pendingGroups.length, 2);
});

test('changed time rules affect only their own clock, a replacement is explicit', () => {
  const changed = prepareSetup(active, setup(example, { qaMinutes: 3 }));
  assert.equal(changed.resetPres, false);
  assert.equal(changed.resetQa, true);
  assert.strictEqual(changed.next.currentGroup, active.currentGroup);
  for (const groups of [[example[0]], [{ ...example[0], members: ['Kim'] }, example[1]], []]) {
    const change = prepareSetup(active, setup(groups));
    assert.equal(change.replacing && change.resetPres && change.resetQa, true);
    assert.equal(change.next.currentGroup, null);
    assert.equal(change.next.currentRespondent, null);
    assert.deepEqual(change.next.presentedGroups, []);
  }
});

test('legacy saved groups survive a changed importer and empty raw text', () => {
  for (const rawGroupInput of ['Blue\tLee\nGreen\tMax', '', 'Unknown']) {
    const saved = savedRoster({ ...active, rawGroupInput });
    assert.deepEqual(saved.groups.map(g => g.id), ['class-group-1', 'blue']);
    assert.deepEqual(read(saved.raw).map(g => g.name), ['Green', 'Blue']);
  }
});

test('a failed edit cannot leave a hidden invalid duration in the next backup', () => {
  for (const invalid of [0, 0.3, 101, NaN, Infinity]) {
    const settings = { ...defaults, presMinutesPerMember: invalid, qaMinutes: invalid };
    assert.equal(validEstimate(settings), false);
    const hidden = { ...settings, presTimingMode: 'fixed', qaTimingMode: 'per_member' };
    assert.equal(validEstimate(hidden), true);
    const restored = keepHiddenDurations(hidden, defaults);
    assert.equal(restored.presMinutesPerMember, 2);
    assert.equal(restored.qaMinutes, 5);
    assert.doesNotThrow(() => parseBackup(createBackup(restored, 56, 71)));
  }
  const changed = { ...defaults, qaMinutesPerMember: 1.5, presentationMinutes: 20 };
  assert.deepEqual(keepHiddenDurations(changed, defaults), changed);
});

test('a settings-only save keeps an earlier import, even if the new importer would have read it differently', () => {
  const legacy = { ...active, rawGroupInput: 'Blue\tLee\nGreen\tMax' };
  const editor = savedRoster(legacy);
  const result = prepareSetup(legacy, setup(editor.groups, { rawGroupInput: editor.raw, courseTitle: 'New title' }));
  assert.equal(result.next.courseTitle, 'New title');
  assert.equal(result.next.rawGroupInput, legacy.rawGroupInput);
  assert.strictEqual(result.next.currentGroup, active.currentGroup);
  assert.equal(result.resetClass || result.resetPres || result.resetQa, false);
});

test('the previous offline format gets stable group IDs, most recent first, and round trips through backup', () => {
  const old = {
    courseTitle: 'Example seminar', rawGroupInput: 'Blue\nGreen\nYellow\nRose',
    pendingGroups: [{ name: 'Yellow' }, { name: 'Rose' }],
    presentedGroups: [example[1], example[0]], currentGroup: example[0],
    currentRespondent: 'Lee', answeredMembers: ['Lee'],
    isQaProp: true, isPresProp: false, qaRate: 1, qaFixed: 6, presRate: 1.5, presFixed: 12,
    peerUrl: 'https://example.org/form', soundEnabled: false,
  };
  const migrated = upgradeDownload(old);
  assert.equal(migrated.currentGroup.id, migrated.presentedGroups[0].id);
  assert.equal(new Set(savedRoster(migrated).groups.map(g => g.id)).size, 4);
  assert.equal(migrated.presTimingMode, 'fixed');
  assert.equal(migrated.presentationMinutes, 12);
  assert.equal(migrated.qaTimingMode, 'per_member');
  assert.equal(migrated.qaMinutesPerMember, 1);
  assert.equal(migrated.soundEnabled, false);
  const result = parseBackup(createBackup(migrated, -17, 310));
  assert.deepEqual(result.session, JSON.parse(JSON.stringify(migrated)));
  assert.equal(result.session.currentRespondent, 'Lee');
  assert.deepEqual(result.clocks, { presSeconds: -17, qaSeconds: 310 });
  assert.equal(old.presentedGroups[0].name, example[1].name);
  assert.equal(upgradeDownload({ currentGroup: example[0] }).presentedGroups.length, 1);
});

test('multiple draws can be followed by a late group, another save and a backup', () => {
  const state = { ...active, presentedGroups: [active.currentGroup, active.pendingGroups[0]], pendingGroups: [] };
  const nextGroups = [...example, { name: 'Gold', members: ['Sue', 'Tim'] }];
  const result = prepareSetup(state, setup(nextGroups));
  assert.equal(result.replacing || result.resetPres || result.resetQa, false);
  assert.deepEqual(result.next.pendingGroups.map(g => g.name), ['Gold']);
  assert.deepEqual(result.next.presentedGroups, state.presentedGroups);
  assert.strictEqual(result.next.currentGroup, active.currentGroup);
  const again = prepareSetup(result.next, setup(nextGroups));
  assert.deepEqual(again.next.pendingGroups, result.next.pendingGroups);
  assert.deepEqual(parseBackup(createBackup(again.next, 0, -36)).session.answeredMembers, ['Lee', 'Zoe']);
});

test('a student name or pasted group remains text through editing, reload and backup', () => {
  const entry = {
    name: 'A < B & C "Class"', leader: 'Wong, Kay',
    students: '"Wong, Kay"\n</script><b>Example</b>\n+$3\n王明', editing: null,
  };
  const draft = previewRoster({ raw: '', extra: null, entry });
  assert.equal(draft.error, undefined);
  assert.equal(draft.groups[0].members.length, 4);
  const edited = previewRoster({ raw: draft.raw, extra: null, entry: { ...entry, editing: 0, name: 'Blue' } });
  assert.equal(edited.groups.length, 1);
  assert.equal(edited.groups[0].name, 'Blue');
  assert.deepEqual(read(edited.raw), edited.groups);
  const next = prepareSetup(defaults, setup(edited.groups)).next;
  const backup = parseBackup(createBackup(next, 480, 300));
  assert.deepEqual(savedRoster(backup.session).groups[0].members, edited.groups[0].members);
});

test('clocks show paused, ready, zero and overtime consistently', () => {
  assert.equal(clockStatus(180, false, 3), 'Ready');
  assert.equal(clockStatus(180, true, 3), 'Running');
  assert.equal(clockStatus(150, false, 3), 'Paused');
  assert.equal(clockStatus(0, true, 3), 'Time up');
  assert.equal(clockStatus(-30, false, 3), 'Overtime');
  assert.equal(formatTime(-30), '+00:30');
  assert.equal(formatTime(90), '01:30');
  assert.equal(formatTime(6001), '100:01');
});

test('backup and form validation reject invalid progress and non-web links', () => {
  const backup = JSON.parse(createBackup(active, 99, 80));
  for (const link of ['javascript:alert(1)', 'text', 'data:,hello', 'https:form', '   ']) {
    assert.equal(isFormLink(link), false);
    assert.throws(() => parseBackup(JSON.stringify({ ...backup, session: { ...active, peerEvalFormUrl: link } })));
  }
  assert.equal(isFormLink('https://example.org/form'), true);
  assert.equal(isFormLink('http://localhost/'), true);
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, clocks: { presSeconds: null, qaSeconds: 10 } })));
  assert.throws(() => parseBackup(JSON.stringify({ ...backup, session: { ...active, pendingGroups: [active.currentGroup] } })));
  assert.throws(() => parseBackup('{'));
});

test('a large paste counts every student and rejects an oversized group', () => {
  const rows = Array.from({ length: 1000 }, (_, i) => 'Team ' + (i % 100) + '\tStudent ' + i);
  const roster = read('Group\tStudent\n' + rows.join('\n'));
  assert.equal(roster.length, 100);
  assert.equal(estimateClass(roster, defaults).students, 1000);
  const tooMany = rows.map((row, i) => 'Blue\tP' + i);
  assert.match(parseRoster('Group\tStudent\n' + tooMany.join('\n') + '\nBlue\tLast').error, /1,000/);
});

test('a legacy misread spreadsheet is kept until the teacher approves its corrected preview', () => {
  const legacy = {
    ...defaults, rawGroupInput: sample,
    pendingGroups: ['Group', 'Student', 'Blue', 'Lee', 'Zoe', 'Green', 'Ali', 'Max'].map((name, id) => ({ name, id: String(id) })),
  };
  const editor = savedRoster(legacy);
  assert.equal(editor.groups.length, 8);
  assert.equal(editor.originalImport, sample);
  const same = previewRoster({ raw: editor.raw, extra: '', entry: emptyEntry }, editor);
  const saved = prepareSetup(legacy, setup(same.groups, { rawGroupInput: same.raw }), editor.raw);
  assert.equal(saved.replacing, false);
  assert.equal(saved.next.rawGroupInput, sample);
  const corrected = previewRoster({ raw: editor.originalImport, extra: null, entry: emptyEntry }, editor);
  assert.deepEqual(corrected.groups, example);
  const reviewed = prepareSetup(legacy, setup(corrected.groups, { rawGroupInput: corrected.raw }), editor.raw);
  assert.equal(reviewed.replacing, true);
  assert.equal(reviewed.next.pendingGroups.length, 2);
  assert.equal(savedRoster(reviewed.next).originalImport, undefined);
  assert.equal(legacy.pendingGroups.length, 8);
});

test('duplicate legacy display names do not force a reset or get merged when changing settings', () => {
  const session = {
    ...active,
    rawGroupInput: 'Group,Member 1\nBlue,Zoe\nBlue,Ali',
    pendingGroups: [{ id: 'other', name: 'Blue', members: ['Ali'] }],
  };
  const editor = savedRoster(session);
  const draft = previewRoster({ raw: editor.raw, extra: '', entry: emptyEntry }, editor);
  assert.equal(draft.groups.length, 2);
  assert.equal(draft.error, undefined);
  const saved = prepareSetup(session, setup(draft.groups, { rawGroupInput: draft.raw, qaMinutes: 3 }), editor.raw);
  assert.equal(saved.replacing || saved.resetClass || saved.resetPres, false);
  assert.equal(saved.resetQa, true);
  assert.equal(saved.next.currentGroup.id, 'blue');
  assert.equal(saved.next.pendingGroups[0].id, 'other');
  assert.equal(saved.next.rawGroupInput, session.rawGroupInput);
  assert.equal(saved.next.currentRespondent, 'Zoe');
});

test('a plain column tolerates trailing empty spreadsheet cells without shifting columns', () => {
  assert.deepEqual(read('Group\t\t\nBlue\t\t\nGreen\t').map(g => g.name), ['Blue', 'Green']);
  assert.deepEqual(read('Blue\t\nGreen\t').map(g => g.name), ['Blue', 'Green']);
  assert.match(parseRoster('Group\tStudent\nBlue\tLee\n\tZoe').error, /Row 3/);
});

test('standalone packaging preserves literal code and fails closed on extra dependencies', async () => {
  const { generateStandaloneHtml } = await import('../src/utils/exportHtml.ts');
  const page = '<html lang="en"><head><script type="module" src="/assets/app.js"></script><link rel="stylesheet" href="/assets/app.css"></head><body></body></html>';
  const js = 'const test = "$&</script>Test";';
  const css = 'a::after{content:"$&</style>"}';
  const file = generateStandaloneHtml(page, js, css);
  assert.ok(file.includes('data-standalone'));
  assert.ok(file.includes("default-src 'none'"));
  assert.equal(file.split('</script>').length, 2);
  assert.equal(file.split('</style>').length, 2);
  assert.ok(file.includes('$&<\\/script>Test'));
  assert.ok(file.includes('$&<\\/style>'));
  assert.doesNotMatch(file, /src=|href=/);
  assert.throws(() => generateStandaloneHtml(page + '<script src="extra.js"></script>', js, css));
  assert.throws(() => generateStandaloneHtml('<html></html>', js, css));
});
