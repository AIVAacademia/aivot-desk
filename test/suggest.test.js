const test = require('node:test');
const assert = require('node:assert');
const { candidates, nextSuggestion } = require('../src/suggest');
const { dayKey } = require('../src/util');

const now = new Date(2026, 11, 21, 16, 0).getTime();
const today = dayKey(new Date(now));
const base = () => ({
  notes: [], tasks: [], tipLog: {},
  habits: [{ id: 'agua', name: 'Tomar agua', goal: 8, log: { [today]: 1 } }],
  focusLog: { [today]: 20 }, settings: { focusGoal: 50 },
});
const ctx = (o = {}) => ({ now, timerMode: 'idle', activeMin: 10, lastKind: null, ...o });
const kinds = (d, c) => candidates(d, c).map((s) => s.kind);

test('pausa después de una hora seguida, y nunca durante un foco', () => {
  assert.ok(kinds(base(), ctx({ activeMin: 70 })).includes('break'));
  assert.ok(!kinds(base(), ctx({ activeMin: 30 })).includes('break'));
  assert.ok(!kinds(base(), ctx({ activeMin: 90, timerMode: 'focus' })).includes('break'));
  assert.strictEqual(nextSuggestion(base(), ctx({ activeMin: 70, lastKind: 'break' })).kind, 'break');
});

test('notas con fecha → recordatorio; notas que suenan a pendiente → tareas', () => {
  const d = base();
  d.notes = [
    { id: 'n1', text: 'Llamar al banco mañana a las 10', at: now - 3600000 },
    { id: 'n2', text: 'Idea: un video sobre atajos de Excel', at: now - 7200000 },
    { id: 'n3', text: 'Comprar tinta para la impresora', at: now - 7200000 },
  ];
  const c = candidates(d, ctx());
  const when = c.find((s) => s.kind === 'noteWhen');
  assert.strictEqual(when.ref, 'n1');
  assert.strictEqual(when.action.text, 'Llamar al banco');
  assert.strictEqual(new Date(when.action.at).getHours(), 10);
  assert.match(when.text, /mañana a las 10:00 a\. m\./);
  const task = c.find((s) => s.kind === 'noteTask');
  assert.strictEqual(task.ref, 'n1'); // la más nueva que empieza con un verbo
  d.notes[0].at = now - 60000; // recién escrita: todavía no
  assert.strictEqual(candidates(d, ctx()).find((s) => s.kind === 'noteTask').ref, 'n3');
});

test('agua atrasada, tarea vieja y meta de foco', () => {
  const d = base();
  d.tasks = [{ id: 't1', text: 'Enviar la tarea de Excel', done: false, at: now - 4 * 86400000 }];
  const k = kinds(d, ctx());
  assert.ok(k.includes('water'));
  assert.ok(k.includes('oldTask'));
  assert.ok(k.includes('goal'));
  d.habits[0].log[today] = 6;
  assert.ok(!kinds(d, ctx()).includes('water'));
});

test('«Ahora no» la calla y no repite el mismo tipo seguido', () => {
  const d = base();
  d.tasks = [{ id: 't1', text: 'Enviar', done: false, at: now - 4 * 86400000 }];
  const first = nextSuggestion(d, ctx());
  d.tipLog[first.id] = now + 86400000;
  const second = nextSuggestion(d, ctx({ lastKind: first.kind }));
  assert.notStrictEqual(second.id, first.id);
  assert.notStrictEqual(second.kind, first.kind);
  assert.strictEqual(nextSuggestion({ ...base(), habits: [], focusLog: {} }, ctx()), null);
});
