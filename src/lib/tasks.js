// Task tracker (turned on in Settings): things you do some days a week, like teaching tuition 5
// days a week, ticked off when done. Counts this week against the target, this Nepali month, and
// the weeks in a row the target was met. Weeks run Sunday to Saturday, as in Nepal.
// Pure functions; stored by useTasks (localStorage, in backups). Tests in tests/tasks.test.js.
import { addDaysAD, adToBs, bsDaysInMonth, bsToAd, BS_MONTHS, parseYmd, ymd } from './nepaliDate.js';

export const EMPTY_TASKS = { tasks: [], done: {} };
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const taskId = (now = new Date()) => `t${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const perWeekOf = (n) => Math.min(7, Math.max(1, Math.round(Number(n) || 1)));

/** A stored or backed-up value, tidied: [{ id, name, perWeek 1–7, createdAt }], done: { id: ['YYYY-MM-DD'] }. */
export function cleanTasks(v) {
  if (!v || typeof v !== 'object') return { ...EMPTY_TASKS, done: {} };
  const tasks = (Array.isArray(v.tasks) ? v.tasks : [])
    .filter((t) => t && typeof t.id === 'string' && String(t.name || '').trim())
    .map((t) => ({ id: t.id, name: String(t.name).trim().slice(0, 60), perWeek: perWeekOf(t.perWeek), createdAt: typeof t.createdAt === 'string' ? t.createdAt : '' }));
  const ids = new Set(tasks.map((t) => t.id));
  const done = {};
  for (const [id, days] of Object.entries(v.done && typeof v.done === 'object' ? v.done : {})) {
    if (ids.has(id) && Array.isArray(days)) done[id] = [...new Set(days.filter((d) => DAY.test(d)))].sort();
  }
  return { tasks, done };
}

export function addTask(state, { name, perWeek }, now = new Date()) {
  const n = String(name || '').trim();
  if (!n) throw new Error('Name the task.');
  if (state.tasks.some((t) => t.name.toLowerCase() === n.toLowerCase())) throw new Error(`You already have “${n}”.`);
  return { ...state, tasks: [...state.tasks, { id: taskId(now), name: n.slice(0, 60), perWeek: perWeekOf(perWeek), createdAt: now.toISOString() }] };
}

export function updateTask(state, id, { name, perWeek }) {
  const n = String(name || '').trim();
  if (!n) throw new Error('Name the task.');
  if (state.tasks.some((t) => t.id !== id && t.name.toLowerCase() === n.toLowerCase())) throw new Error(`You already have “${n}”.`);
  return { ...state, tasks: state.tasks.map((t) => (t.id === id ? { ...t, name: n.slice(0, 60), perWeek: perWeekOf(perWeek) } : t)) };
}

/** Removes a task and its ticks; returns [state, removed] so Undo can put both back. */
export function removeTask(state, id) {
  const { [id]: days = [], ...done } = state.done;
  return [{ tasks: state.tasks.filter((t) => t.id !== id), done }, { task: state.tasks.find((t) => t.id === id), days }];
}

export function restoreTask(state, { task, days }) {
  if (!task || state.tasks.some((t) => t.id === task.id)) return state;
  return { tasks: [...state.tasks, task], done: { ...state.done, [task.id]: days } };
}

export const isDone = (state, id, day) => (state.done[id] || []).includes(day);

/** Ticks or unticks a day (never one in the future). */
export function toggleDay(state, id, day, today) {
  if (!DAY.test(day) || (today && day > today)) return state;
  const days = new Set(state.done[id] || []);
  if (days.has(day)) days.delete(day); else days.add(day);
  return { ...state, done: { ...state.done, [id]: [...days].sort() } };
}

/** The Sunday-to-Saturday week a day is in: 7 'YYYY-MM-DD' days. */
export function weekDays(day) {
  const p = parseYmd(day);
  const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  const sunday = addDaysAD(day, -dow);
  return Array.from({ length: 7 }, (_, i) => addDaysAD(sunday, i));
}

/** This week for one task: { count, target, met, days: [{ day, done, future, today }] }. */
export function weekOf(state, task, today) {
  const days = weekDays(today).map((day) => ({ day, done: isDone(state, task.id, day), future: day > today, today: day === today }));
  const count = days.filter((d) => d.done).length;
  return { count, target: task.perWeek, met: count >= task.perWeek, days };
}

/** The Nepali month a day is in: { year, month (1–12), name, count of days ticked in it }. */
export function monthOf(state, task, day) {
  const bs = parseYmd(adToBs(day) || '');
  if (!bs) return { year: 0, month: 0, name: '', count: 0 };
  const count = (state.done[task.id] || []).filter((d) => { const b = parseYmd(adToBs(d) || ''); return b && b.y === bs.y && b.m === bs.m; }).length;
  return { year: bs.y, month: bs.m, name: BS_MONTHS[bs.m - 1], count };
}

/**
 * Weeks in a row the target was met, up to now. This week counts once it's met; while it's still
 * going, the streak is the weeks before it (so it isn't broken by a week that hasn't ended).
 */
export function weekStreak(state, task, today) {
  const days = new Set(state.done[task.id] || []);
  const metIn = (anyDay) => weekDays(anyDay).filter((d) => days.has(d)).length >= task.perWeek;
  let n = metIn(today) ? 1 : 0;
  for (let d = addDaysAD(weekDays(today)[0], -1); n < 520; d = addDaysAD(d, -7)) {
    if (!metIn(d)) break;
    n++;
  }
  return n;
}

/**
 * A Nepali month as calendar rows, Sunday first: each cell { bs day, ad 'YYYY-MM-DD' } or null
 * (before the 1st / after the last).
 */
export function monthGrid(year, month) {
  const len = bsDaysInMonth(year, month);
  if (!len) return [];
  const first = bsToAd(ymd(year, month, 1));
  const p = parseYmd(first);
  const lead = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: len }, (_, i) => ({ bs: i + 1, ad: addDaysAD(first, i) }))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
}

/** The Nepali month before or after (year, month): { year, month }. */
export const shiftMonth = (year, month, by) => {
  const i = year * 12 + (month - 1) + by;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
};
