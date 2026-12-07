import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTask, cleanTasks, EMPTY_TASKS, isDone, monthGrid, monthOf, removeTask, restoreTask, shiftMonth, toggleDay, updateTask, weekDays, weekOf, weekStreak } from '../src/lib/tasks.js';
import { adToBs, bsDaysInMonth } from '../src/lib/nepaliDate.js';

const today = '2026-12-09'; // a Wednesday
const at = new Date('2026-11-01T08:00:00Z');

test('a task: name, days a week, ticked off; never a future day', () => {
  let s = addTask(EMPTY_TASKS, { name: 'Teach tuition', perWeek: 5 }, at);
  const t = s.tasks[0];
  assert.deepEqual([t.name, t.perWeek], ['Teach tuition', 5]);
  assert.throws(() => addTask(s, { name: 'teach TUITION', perWeek: 3 }), /already have/);
  assert.throws(() => addTask(s, { name: '  ' }), /Name/);
  s = toggleDay(s, t.id, today, today);
  assert.ok(isDone(s, t.id, today));
  s = toggleDay(s, t.id, today, today); // tap again: undone
  assert.ok(!isDone(s, t.id, today));
  assert.equal(toggleDay(s, t.id, '2026-12-10', today), s); // tomorrow: no
  s = updateTask(s, t.id, { name: 'Tuition', perWeek: 9 });
  assert.deepEqual([s.tasks[0].name, s.tasks[0].perWeek], ['Tuition', 7]);
});

test('weeks run Sunday to Saturday; this week against the target', () => {
  assert.deepEqual(weekDays(today), ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  let s = addTask(EMPTY_TASKS, { name: 'Tuition', perWeek: 3 }, at);
  const t = s.tasks[0];
  for (const d of ['2026-12-06', '2026-12-08']) s = toggleDay(s, t.id, d, today);
  let w = weekOf(s, t, today);
  assert.deepEqual([w.count, w.target, w.met], [2, 3, false]);
  assert.deepEqual(w.days.map((d) => (d.future ? 'f' : d.done ? 'x' : d.today ? 't' : '.')).join(''), 'x.xtfff');
  s = toggleDay(s, t.id, today, today);
  w = weekOf(s, t, today);
  assert.equal(w.met, true);
});

test('this Nepali month, and weeks in a row the target was met', () => {
  let s = addTask(EMPTY_TASKS, { name: 'Gym', perWeek: 2 }, at);
  const t = s.tasks[0];
  // Met in the two weeks before this one; this week not yet (still going): streak 2.
  for (const d of ['2026-11-23', '2026-11-25', '2026-11-30', '2026-12-02']) s = toggleDay(s, t.id, d, today);
  assert.equal(weekStreak(s, t, today), 2);
  for (const d of ['2026-12-07', '2026-12-08']) s = toggleDay(s, t.id, d, today);
  assert.equal(weekStreak(s, t, today), 3); // this week met too
  // A missed week breaks it.
  assert.equal(weekStreak(toggleDay(s, t.id, '2026-11-30', today), t, today), 1);
  const m = monthOf(s, t, today);
  const bs = adToBs(today);
  assert.equal(`${m.year}-${String(m.month).padStart(2, '0')}`, bs.slice(0, 7));
  assert.ok(m.count >= 2 && m.count <= 6);
});

test('a Nepali month as a calendar, Sunday first', () => {
  const [y, mo] = adToBs(today).split('-').map(Number);
  const grid = monthGrid(y, mo);
  const cells = grid.flat().filter(Boolean);
  assert.equal(cells.length, bsDaysInMonth(y, mo));
  assert.ok(grid.every((row) => row.length === 7));
  assert.equal(adToBs(cells[0].ad).slice(-2), '01');
  assert.deepEqual(shiftMonth(2083, 12, 1), { year: 2084, month: 1 });
  assert.deepEqual(shiftMonth(2083, 1, -1), { year: 2082, month: 12 });
});

test('deleting a task can be undone; stored data is tidied', () => {
  let s = addTask(EMPTY_TASKS, { name: 'Read', perWeek: 7 }, at);
  const id = s.tasks[0].id;
  s = toggleDay(s, id, '2026-12-01', today);
  const [gone, removed] = removeTask(s, id);
  assert.deepEqual(gone, EMPTY_TASKS);
  assert.deepEqual(restoreTask(gone, removed), s);
  const clean = cleanTasks({ tasks: [{ id: 'a', name: ' Run ', perWeek: 0 }, { id: 'b', name: '' }, null], done: { a: ['2026-12-01', 'bad', '2026-12-01'], z: ['2026-12-01'] } });
  assert.deepEqual(clean, { tasks: [{ id: 'a', name: 'Run', perWeek: 1, createdAt: '' }], done: { a: ['2026-12-01'] } });
});
