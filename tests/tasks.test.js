import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPayment, addTask, cleanTasks, earnings, EMPTY_TASKS, endTask, isDone, rateOf, rateOn, removePayment, reopenTask, restorePayment, monthGrid, monthOf, removeTask, restoreTask, shiftMonth, toggleDay, updateTask, weekDays, weekOf, weekStreak } from '../src/lib/tasks.js';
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
  assert.deepEqual(clean, { tasks: [{ id: 'a', name: 'Run', perWeek: 1, createdAt: '', rates: [], endedOn: '' }], done: { a: ['2026-12-01'] }, paid: {} });
});

const tick = (s, id, days) => days.reduce((x, d) => toggleDay(x, id, d, today), s);

test('paid work: pay per day, money you got comes off the oldest days, the rest is pending', () => {
  let s = addTask(EMPTY_TASKS, { name: 'Tuition', perWeek: 5, rate: '500' }, at);
  const t = () => s.tasks[0];
  s = tick(s, t().id, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07']);
  let e = earnings(s, t());
  assert.deepEqual([e.rate, e.days, e.earned, e.paid, e.pending, e.pendingDays, e.paidUpTo], [500, 5, 2500, 0, 2500, 5, '']);
  let p;
  [s, p] = addPayment(s, t().id, { amount: 1200, date: today }, at); // part of it
  e = earnings(s, t());
  assert.deepEqual([e.paid, e.pending, e.pendingDays, e.paidUpTo, e.firstPending], [1200, 1300, 3, '2026-12-02', '2026-12-03']);
  [s] = addPayment(s, t().id, { amount: e.pending, date: today }, at); // paid all
  e = earnings(s, t());
  assert.deepEqual([e.pending, e.pendingDays, e.paidUpTo], [0, 0, '2026-12-07']);
  s = restorePayment(removePayment(s, t().id, p.id), t().id, p); // delete, then Undo
  assert.equal(earnings(s, t()).pending, 0);
  s = removePayment(s, t().id, p.id);
  assert.equal(earnings(s, t()).pending, 1200);
  assert.throws(() => addPayment(s, t().id, { amount: 0, date: today }), /above zero/);
  // Paid ahead: pending below zero.
  [s] = addPayment(s, t().id, { amount: 1700, date: today }, at);
  assert.equal(earnings(s, t()).pending, -500);
  // Not paid work: nothing earned.
  const free = addTask(EMPTY_TASKS, { name: 'Gym', perWeek: 3 }, at);
  assert.equal(rateOf(free.tasks[0]), 0);
});

test('a new pay per day: from a day on (older days keep the old pay), or for all days', () => {
  let s = addTask(EMPTY_TASKS, { name: 'Tuition', perWeek: 5, rate: 500 }, at);
  const id = s.tasks[0].id;
  s = tick(s, id, ['2026-12-01', '2026-12-02', '2026-12-08']);
  s = updateTask(s, id, { name: 'Tuition', perWeek: 5, rate: 600, rateFrom: '2026-12-08' });
  assert.deepEqual([rateOn(s.tasks[0], '2026-12-02'), rateOn(s.tasks[0], '2026-12-08'), rateOf(s.tasks[0])], [500, 600, 600]);
  assert.equal(earnings(s, s.tasks[0]).earned, 1600);
  s = updateTask(s, id, { name: 'Tuition', perWeek: 5, rate: 700, rateFrom: 'all' });
  assert.equal(earnings(s, s.tasks[0]).earned, 2100);
  s = updateTask(s, id, { name: 'Tuition', perWeek: 4 }); // pay left alone
  assert.equal(rateOf(s.tasks[0]), 700);
});

test('ending a task: no ticking after it, start again, kept through a backup; delete and Undo keep payments', () => {
  let s = addTask(EMPTY_TASKS, { name: 'Tuition', perWeek: 5, rate: 500 }, at);
  const id = s.tasks[0].id;
  s = tick(s, id, ['2026-12-01', '2026-12-02']);
  s = endTask(s, id, '2026-12-02');
  assert.equal(s.tasks[0].endedOn, '2026-12-02');
  assert.equal(toggleDay(s, id, '2026-12-03', today), s); // after it ended: no
  assert.ok(!isDone(toggleDay(s, id, '2026-12-01', today), id, '2026-12-01')); // before: still fixable
  assert.equal(endTask(s, id, '2026-11-30').tasks[0].endedOn, '2026-12-02'); // never before the last ticked day
  [s] = addPayment(s, id, { amount: 500, date: today, moneyId: 'm1' }, at);
  const back = cleanTasks(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s);
  assert.equal(back.paid[id][0].moneyId, 'm1');
  assert.equal(reopenTask(s, id).tasks[0].endedOn, '');
  const [gone, removed] = removeTask(s, id);
  assert.deepEqual(gone.paid, {});
  assert.deepEqual(restoreTask(gone, removed), s);
  // Older saved tasks (no pay, no end) still load.
  const old = cleanTasks({ tasks: [{ id: 'x', name: 'Read', perWeek: 3 }], done: { x: ['2026-12-01'] } });
  assert.deepEqual([old.tasks[0].rates, old.tasks[0].endedOn, old.paid], [[], '', {}]);
});
