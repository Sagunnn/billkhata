// Task tracker (turned on in Settings): things you do some days a week, like teaching tuition 5
// days a week, ticked off when done. Counts this week against the target, this Nepali month, and
// the weeks in a row the target was met. Weeks run Sunday to Saturday, as in Nepal.
// Paid work: a task can have pay per day. Each ticked day earns it; payments you got are taken off
// the oldest days first, so the rest are the days still pending. A task can be ended (no more
// ticking) and stays listed while money is still to come.
// Pure functions; stored by useTasks (localStorage, in backups). Tests in tests/tasks.test.js.
import { addDaysAD, adToBs, bsDaysInMonth, bsToAd, BS_MONTHS, parseYmd, ymd } from './nepaliDate.js';

export const EMPTY_TASKS = { tasks: [], done: {}, paid: {} };
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const taskId = (now = new Date()) => `t${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const perWeekOf = (n) => Math.min(7, Math.max(1, Math.round(Number(n) || 1)));

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const amountOf = (n) => { const v = round2(String(n ?? '').replace(/[^\d.]/g, '')); return v > 0 && v < 1e9 ? v : 0; };

/** Pay per day over time: [{ from: '' (from the start) | 'YYYY-MM-DD', amount }], oldest first. */
function cleanRates(rates) {
  const list = (Array.isArray(rates) ? rates : [])
    .filter((r) => r && (r.from === '' || DAY.test(r.from)))
    .map((r) => ({ from: r.from, amount: amountOf(r.amount) }))
    .sort((a, b) => a.from.localeCompare(b.from));
  return list.filter((r, i) => i === list.length - 1 || r.from !== list[i + 1].from);
}

const cleanPayment = (p) => (p && typeof p.id === 'string' && DAY.test(p.date) && amountOf(p.amount)
  ? { id: p.id, amount: amountOf(p.amount), date: p.date, ...(typeof p.moneyId === 'string' ? { moneyId: p.moneyId } : {}) } : null);

function cleanTask(t) {
  return {
    id: t.id, name: String(t.name).trim().slice(0, 60), perWeek: perWeekOf(t.perWeek),
    createdAt: typeof t.createdAt === 'string' ? t.createdAt : '',
    rates: cleanRates(t.rates), endedOn: DAY.test(t.endedOn || '') ? t.endedOn : '',
  };
}

/**
 * A stored or backed-up value, tidied: tasks [{ id, name, perWeek 1–7, createdAt, rates, endedOn }],
 * done: { id: ['YYYY-MM-DD'] }, paid: { id: [{ id, amount, date, moneyId? }] }.
 */
export function cleanTasks(v) {
  if (!v || typeof v !== 'object') return { tasks: [], done: {}, paid: {} };
  const tasks = (Array.isArray(v.tasks) ? v.tasks : [])
    .filter((t) => t && typeof t.id === 'string' && String(t.name || '').trim())
    .map(cleanTask);
  const ids = new Set(tasks.map((t) => t.id));
  const done = {};
  for (const [id, days] of Object.entries(v.done && typeof v.done === 'object' ? v.done : {})) {
    if (ids.has(id) && Array.isArray(days)) done[id] = [...new Set(days.filter((d) => DAY.test(d)))].sort();
  }
  const paid = {};
  for (const [id, list] of Object.entries(v.paid && typeof v.paid === 'object' ? v.paid : {})) {
    if (!ids.has(id) || !Array.isArray(list)) continue;
    const seen = new Set();
    const ok = list.map(cleanPayment).filter((p) => p && !seen.has(p.id) && seen.add(p.id)).sort((a, b) => a.date.localeCompare(b.date));
    if (ok.length) paid[id] = ok;
  }
  return { tasks, done, paid };
}

/** Pay per day now (0: not paid work). */
export const rateOf = (task) => task.rates?.at(-1)?.amount || 0;

/** Pay for one day, by the rate that was set then. */
export function rateOn(task, day) {
  let r = 0;
  for (const x of task.rates || []) if (x.from <= day) r = x.amount;
  return r;
}

/**
 * A new pay per day. `from`: 'all' (also for days already ticked, e.g. to fix a typo) or the first
 * day it counts from (days before keep the old pay).
 */
function withRate(task, rate, from) {
  const amount = amountOf(rate);
  if (amount === rateOf(task)) return task.rates || [];
  if (from === 'all' || !task.rates?.length) return amount ? [{ from: '', amount }] : [];
  return [...task.rates.filter((r) => r.from < from), { from, amount }];
}

export function addTask(state, { name, perWeek, rate }, now = new Date()) {
  const n = String(name || '').trim();
  if (!n) throw new Error('Name the task.');
  if (state.tasks.some((t) => t.name.toLowerCase() === n.toLowerCase())) throw new Error(`You already have “${n}”.`);
  const amount = amountOf(rate);
  const task = { id: taskId(now), name: n.slice(0, 60), perWeek: perWeekOf(perWeek), createdAt: now.toISOString(), rates: amount ? [{ from: '', amount }] : [], endedOn: '' };
  return { ...state, tasks: [...state.tasks, task] };
}

/** Name, days a week and pay; `rateFrom` as in withRate ('all', or the day the new pay starts). */
export function updateTask(state, id, { name, perWeek, rate, rateFrom = 'all' }) {
  const n = String(name || '').trim();
  if (!n) throw new Error('Name the task.');
  if (state.tasks.some((t) => t.id !== id && t.name.toLowerCase() === n.toLowerCase())) throw new Error(`You already have “${n}”.`);
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === id
      ? { ...t, name: n.slice(0, 60), perWeek: perWeekOf(perWeek), rates: rate === undefined ? t.rates || [] : withRate(t, rate, rateFrom) }
      : t)),
  };
}

/** Ends a task on a day (no ticking after it); its days and payments stay. */
export function endTask(state, id, day) {
  if (!DAY.test(day)) return state;
  const last = (state.done[id] || []).at(-1) || '';
  return { ...state, tasks: state.tasks.map((t) => (t.id === id ? { ...t, endedOn: last > day ? last : day } : t)) };
}

export const reopenTask = (state, id) => ({ ...state, tasks: state.tasks.map((t) => (t.id === id ? { ...t, endedOn: '' } : t)) });

/** Removes a task, its ticks and payments; returns [state, removed] so Undo can put them back. */
export function removeTask(state, id) {
  const { [id]: days = [], ...done } = state.done;
  const { [id]: payments = [], ...paid } = state.paid || {};
  return [{ tasks: state.tasks.filter((t) => t.id !== id), done, paid }, { task: state.tasks.find((t) => t.id === id), days, payments }];
}

export function restoreTask(state, { task, days, payments = [] }) {
  if (!task || state.tasks.some((t) => t.id === task.id)) return state;
  return { tasks: [...state.tasks, task], done: { ...state.done, [task.id]: days }, paid: { ...state.paid, ...(payments.length ? { [task.id]: payments } : {}) } };
}

/** Money you got for a task (part of what's pending, all of it, or ahead). */
export function addPayment(state, id, { amount, date, moneyId }, now = new Date()) {
  const a = amountOf(amount);
  if (!a) throw new Error('Enter an amount above zero.');
  if (!DAY.test(date || '')) throw new Error('Pick the day you got it.');
  const p = { id: `p${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, amount: a, date, ...(moneyId ? { moneyId } : {}) };
  const list = [...(state.paid?.[id] || []), p].sort((x, y) => x.date.localeCompare(y.date));
  return [{ ...state, paid: { ...state.paid, [id]: list } }, p];
}

export function removePayment(state, id, paymentId) {
  const paid = { ...state.paid, [id]: (state.paid?.[id] || []).filter((p) => p.id !== paymentId) };
  if (!paid[id].length) delete paid[id];
  return { ...state, paid };
}

export function restorePayment(state, id, payment) {
  if (!payment || (state.paid?.[id] || []).some((p) => p.id === payment.id)) return state;
  return { ...state, paid: { ...state.paid, [id]: [...(state.paid?.[id] || []), payment].sort((x, y) => x.date.localeCompare(y.date)) } };
}

/**
 * Pay for a task: { rate, days, earned, paid, pending (below 0: paid ahead), pendingDays,
 * paidUpTo (the last day fully paid for), firstPending, payments }. Payments cover the oldest days
 * first; a day only partly covered still counts as pending.
 */
export function earnings(state, task) {
  const days = state.done[task.id] || [];
  const payments = state.paid?.[task.id] || [];
  const paid = round2(payments.reduce((s, p) => s + p.amount, 0));
  let earned = 0, paidUpTo = '', firstPending = '', pendingDays = 0;
  for (const d of days) {
    earned = round2(earned + rateOn(task, d));
    if (earned <= paid) paidUpTo = d;
    else { pendingDays++; firstPending ||= d; }
  }
  return { rate: rateOf(task), days: days.length, earned, paid, pending: round2(earned - paid), pendingDays, paidUpTo, firstPending, payments };
}

export const isDone = (state, id, day) => (state.done[id] || []).includes(day);

/** Ticks or unticks a day (never one in the future, or after the task ended). */
export function toggleDay(state, id, day, today) {
  if (!DAY.test(day) || (today && day > today)) return state;
  const ended = state.tasks.find((t) => t.id === id)?.endedOn;
  if (ended && day > ended) return state; // ended: no days after it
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
