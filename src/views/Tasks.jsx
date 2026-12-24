// Task tracker (#/tasks; turned on in Settings): things you do some days a week, ticked off when
// done. Each task shows this week against its target, this Nepali month's count, weeks in a row
// the target was met, and a month calendar for days you forgot to tick. Paid work (pay per day)
// also shows what you earned, got and still have to get, with "Got paid" for part or all of it.
// A task can be ended; it then moves under "Ended" and stays there while money is pending.
import { useState } from 'react';
import { Banknote, CalendarDays, Check, ChevronLeft, ChevronRight, CircleStop, Flame, ListChecks, Pencil, Plus, RotateCcw, Trash } from 'lucide-react';
import { addPayment, addTask, earnings, endTask, monthGrid, monthOf, rateOf, removePayment, removeTask, reopenTask, restorePayment, restoreTask, shiftMonth, toggleDay, updateTask, weekOf, weekStreak, WEEKDAYS, isDone } from '../lib/tasks.js';
import { addEntry, defaultAccountId, entryId, removeEntry, restoreEntry } from '../lib/money.js';
import { money as fmt } from '../lib/format.js';
import { adToBs, BS_MONTHS, parseYmd, shortBS, todayAD } from '../lib/nepaliDate.js';
import { useStore } from '../store.jsx';
import { useTasks } from '../components/useTasks.js';
import { useToast } from '../components/Toast.jsx';
import { AccountPicker, AmountInput, useAccountsNow } from '../components/MoneySheets.jsx';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Segmented, Toggle } from '../components/ui.jsx';

const bsDay = (ad) => parseYmd(adToBs(ad) || '')?.d || '';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const amountText = (v) => String(v ?? '').replace(/[^\d.]/g, '');

/** 1–7 days a week, as chips. */
function PerWeek({ value, onChange, id }) {
  return (
    <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(n)} className="chip tap h-9 min-w-9 justify-center px-3">
          {n === 7 ? 'Every day' : n}
        </button>
      ))}
    </div>
  );
}

function TaskForm({ initial = { name: '', perWeek: 5 }, task, ticked = 0, today, onSave, onCancel, saveLabel }) {
  const key = initial.name || 'new';
  const oldRate = task ? rateOf(task) : 0;
  const [name, setName] = useState(initial.name);
  const [perWeek, setPerWeek] = useState(initial.perWeek);
  const [rate, setRate] = useState(oldRate ? String(oldRate) : '');
  const [rateFrom, setRateFrom] = useState('today');
  const [error, setError] = useState('');
  // A new pay on a task with days already paid at the old one: from today on, or a typo to fix?
  const askFrom = Boolean(task && oldRate && ticked && Number(rate || 0) !== oldRate);
  const save = (e) => {
    e?.preventDefault();
    try {
      onSave({ name, perWeek, rate, rateFrom: askFrom && rateFrom === 'today' ? today : 'all' });
      setName(''); setRate(''); setError('');
    } catch (err) { setError(err.message); }
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <div>
        <label htmlFor={`tk-name-${key}`} className="label">What do you do?</label>
        <input id={`tk-name-${key}`} className="input" value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Teach tuition, Gym, Read, Practise guitar…" autoComplete="off" />
      </div>
      <div>
        <p id={`tk-per-${key}`} className="label">Days a week</p>
        <PerWeek value={perWeek} onChange={setPerWeek} id={`tk-per-${key}`} />
      </div>
      <Field label="Pay per day (optional)" htmlFor={`tk-rate-${key}`} hint="For paid work, like tuition paid by the day. Leave it empty if it isn't paid.">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-nepali text-ink-3">रु</span>
          <input id={`tk-rate-${key}`} className="input num pl-9" inputMode="decimal" value={rate} onChange={(e) => setRate(amountText(e.target.value))} placeholder="500" autoComplete="off" />
        </div>
      </Field>
      {askFrom && (
        <div>
          <p className="label">The new pay counts</p>
          <Segmented value={rateFrom} onChange={setRateFrom} options={[{ value: 'today', label: 'From today on' }, { value: 'all', label: 'For all days' }]} />
          <p className="t-caption mt-1 text-ink-3">{rateFrom === 'today' ? `Days before today stay at ${fmt(oldRate)}.` : `All ${plural(ticked, 'day')} you ticked are counted at the new pay.`}</p>
        </div>
      )}
      {error && <p className="t-caption text-danger" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" icon={initial.name ? Check : Plus}>{saveLabel}</Button>
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

/** You got money for a task: part of what's pending, all of it, or more (ahead). */
function GotPaidSheet({ task, pay, today, onClose, update }) {
  const { money, setMoney } = useStore();
  const toast = useToast();
  const now = useAccountsNow();
  const pending = Math.max(0, pay.pending);
  const [amount, setAmount] = useState(pending ? String(pending) : '');
  const [date, setDate] = useState(today);
  const hasMoney = Boolean(money.setAt) && now.accounts.length > 0;
  const [toMoney, setToMoney] = useState(hasMoney);
  const [account, setAccount] = useState(defaultAccountId(money));
  const [error, setError] = useState('');
  const a = Number(amount || 0);
  const left = Math.round((pending - a) * 100) / 100;
  const save = (value = amount) => {
    try {
      const moneyId = hasMoney && toMoney ? entryId() : '';
      let added;
      update((s) => { const [next, p] = addPayment(s, task.id, { amount: value, date, moneyId }); added = p; return next; });
      if (moneyId) setMoney((m) => addEntry(m, { id: moneyId, kind: 'in', amount: value, account, source: task.name, note: `${task.name} pay`, date }));
      const rest = Math.round((pending - Number(value)) * 100) / 100;
      toast(rest > 0 ? `Got ${fmt(Number(value))}. ${fmt(rest)} left to get.` : rest < 0 ? `Got ${fmt(Number(value))}: ${fmt(-rest)} ahead.` : `Got ${fmt(Number(value))}. All paid up.`, 'success', {
        action: { label: 'Undo', run: () => { update((s) => removePayment(s, task.id, added.id)); if (moneyId) setMoney((m) => removeEntry(m, moneyId)); } },
      });
      onClose();
    } catch (e) { setError(e.message); }
  };
  return (
    <Modal open keepFooter onClose={onClose} size="md" title="Got paid" subtitle={`${task.name} · ${pending ? `${fmt(pending)} pending for ${plural(pay.pendingDays, 'day')}` : 'nothing pending'}`}
      footer={(
        <div className="flex w-full flex-col gap-2 sm:flex-row-reverse">
          <Button variant="primary" size="lg" icon={Check} className="w-full sm:flex-1" onClick={() => save()} disabled={!(a > 0)}>{a > 0 ? `Got ${fmt(a)}` : 'Enter the amount'}</Button>
          {pending > 0 && a !== pending && <Button size="lg" className="w-full sm:flex-1" onClick={() => save(pending)}>Paid all · {fmt(pending)}</Button>}
        </div>
      )}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(''); }} error={error} />
        {a > 0 && <p className={`t-label text-center ${left > 0 ? 'text-ink-2' : 'text-leaf'}`} role="status">{left > 0 ? `${fmt(left)} left to get after this` : left < 0 ? `${fmt(-left)} more than pending: counted ahead` : 'All paid up after this'}</p>}
        {pay.rate > 0 && pending > pay.rate && (
          <div className="flex flex-wrap justify-center gap-2">
            {[...new Set([1, 5, 10, 20, pay.pendingDays].filter((n) => n >= 1 && n <= pay.pendingDays))].map((n) => {
              const v = Math.min(pending, Math.round(n * pay.rate * 100) / 100);
              return <button key={n} type="button" className="chip tap" aria-pressed={a === v} onClick={() => setAmount(String(v))}>{n === pay.pendingDays ? 'All' : plural(n, 'day')} · {fmt(v)}</button>;
            })}
          </div>
        )}
        <Field label="Day you got it" htmlFor="tp-date"><input id="tp-date" type="date" className="input" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        {hasMoney && (
          <>
            <Toggle id="tp-money" checked={toMoney} onChange={setToMoney} label="Add it to Money in" description={`Shows as money in from “${task.name}”.`} />
            {toMoney && <AccountPicker label="Into" value={account} onChange={setAccount} accounts={now.accounts} />}
          </>
        )}
        <button type="submit" className="sr-only" aria-hidden="true" tabIndex={-1}>Save</button>
      </form>
    </Modal>
  );
}

/** Earned, got and pending for paid work; "Got paid"; the payments, each one removable. */
function PayBox({ state, task, today, update }) {
  const { setMoney } = useStore();
  const toast = useToast();
  const [paying, setPaying] = useState(false);
  const [list, setList] = useState(false);
  const pay = earnings(state, task);
  if (!pay.rate && !pay.payments.length) return null;
  const remove = (p) => {
    update((s) => removePayment(s, task.id, p.id));
    let gone;
    if (p.moneyId) setMoney((m) => { gone = (m.entries || []).find((x) => x.id === p.moneyId); return removeEntry(m, p.moneyId); });
    toast(`Removed ${fmt(p.amount)} you got.`, 'success', { action: { label: 'Undo', run: () => { update((s) => restorePayment(s, task.id, p)); if (gone) setMoney((m) => restoreEntry(m, gone)); } } });
  };
  return (
    <div className="mt-3 rounded-[14px] bg-sunken p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          {pay.pending > 0 ? (
            <p className="text-[17px] font-semibold text-ink"><span className="num font-nepali">{fmt(pay.pending)}</span> <span className="text-[15px] font-normal text-ink-2">to get · {plural(pay.pendingDays, 'day')}</span></p>
          ) : pay.pending < 0 ? (
            <p className="text-[17px] font-semibold text-leaf"><span className="num font-nepali">{fmt(-pay.pending)}</span> <span className="text-[15px] font-normal">paid ahead</span></p>
          ) : <p className="text-[17px] font-semibold text-leaf"><Check className="-mt-0.5 mr-1 inline size-4" />All paid up</p>}
          <p className="t-caption text-ink-2">
            Earned <b className="num font-nepali text-ink">{fmt(pay.earned)}</b> for {plural(pay.days, 'day')}{pay.rate ? (task.rates.length > 1 ? ` · ${fmt(pay.rate)} a day now` : ` at ${fmt(pay.rate)} a day`) : ''} · got <b className="num font-nepali text-ink">{fmt(pay.paid)}</b>
            {pay.pending > 0 && pay.firstPending && <> · pending from {shortBS(pay.firstPending)}</>}
          </p>
        </div>
        <Button size="sm" variant={pay.pending > 0 ? 'primary' : 'outline'} icon={Banknote} onClick={() => setPaying(true)}>Got paid</Button>
      </div>
      {pay.payments.length > 0 && (
        <>
          <button type="button" onClick={() => setList((v) => !v)} aria-expanded={list} className="t-label mt-2 font-medium text-brand hover:underline">{list ? 'Hide payments' : `Payments (${pay.payments.length})`}</button>
          {list && (
            <ul className="mt-1 divide-y divide-line">
              {[...pay.payments].reverse().map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-1.5">
                  <span className="t-label flex-1 text-ink-2">{shortBS(p.date)}{p.moneyId ? ' · in Money' : ''}</span>
                  <span className="num font-nepali text-[15px] font-semibold text-ink">{fmt(p.amount)}</span>
                  <button type="button" onClick={() => remove(p)} className="tap rounded-full p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${fmt(p.amount)} got on ${shortBS(p.date)}`}><Trash className="size-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {paying && <GotPaidSheet task={task} pay={pay} today={today} update={update} onClose={() => setPaying(false)} />}
    </div>
  );
}

/** A Nepali month of one task: tap a day to tick or untick it (not future days). */
function MonthCalendar({ state, task, today, onToggle }) {
  const now = parseYmd(adToBs(today));
  const [view, setView] = useState({ year: now.y, month: now.m });
  const grid = monthGrid(view.year, view.month);
  const count = grid.flat().filter((c) => c && isDone(state, task.id, c.ad)).length;
  const atNow = view.year === now.y && view.month === now.m;
  return (
    <div className="mt-3 rounded-[14px] border border-line p-3">
      <div className="mb-2 flex items-center gap-2">
        <button type="button" onClick={() => setView(shiftMonth(view.year, view.month, -1))} className="tap rounded-full p-1.5 text-ink-2 hover:bg-sunken" aria-label="Month before"><ChevronLeft className="size-5" /></button>
        <p className="flex-1 text-center text-[15px] font-semibold text-ink">{BS_MONTHS[view.month - 1]} {view.year} <span className="font-normal text-ink-3">· {count} day{count === 1 ? '' : 's'}</span></p>
        <button type="button" onClick={() => setView(shiftMonth(view.year, view.month, 1))} disabled={atNow} className="tap rounded-full p-1.5 text-ink-2 hover:bg-sunken disabled:opacity-30" aria-label="Month after"><ChevronRight className="size-5" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d) => <span key={d} className="t-caption text-ink-3">{d.slice(0, 2)}</span>)}
        {grid.flat().map((c, i) => {
          if (!c) return <span key={i} />;
          const on = isDone(state, task.id, c.ad);
          const future = c.ad > today || Boolean(task.endedOn && c.ad > task.endedOn);
          return (
            <button key={c.ad} type="button" disabled={future} aria-pressed={on} onClick={() => onToggle(c.ad)}
              aria-label={`${c.bs} ${BS_MONTHS[view.month - 1]}: ${on ? 'done' : 'not done'}`}
              className={`tap num flex aspect-square items-center justify-center rounded-[10px] text-[14px] ${on ? 'bg-leaf font-semibold text-white' : future ? 'text-ink-3/50' : 'text-ink hover:bg-sunken'} ${c.ad === today && !on ? 'ring-2 ring-inset ring-leaf/60' : ''}`}>
              {c.bs}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TaskCard({ state, task, today, update }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const ended = Boolean(task.endedOn);
  const week = weekOf(state, task, today);
  const month = monthOf(state, task, today);
  const streak = weekStreak(state, task, today);
  const toggle = (day) => update((s) => toggleDay(s, task.id, day, today));
  const remove = () => {
    let removed;
    update((s) => { const [next, r] = removeTask(s, task.id); removed = r; return next; });
    toast(`“${task.name}” deleted.`, 'success', { action: { label: 'Undo', run: () => update((s) => restoreTask(s, removed)) } });
  };
  const end = () => {
    update((s) => endTask(s, task.id, today));
    const pending = earnings(state, task).pending;
    toast(`“${task.name}” ended.${pending > 0 ? ` ${fmt(pending)} still to get: it stays under Ended.` : ''}`, 'success', { action: { label: 'Undo', run: () => update((s) => reopenTask(s, task.id)) } });
  };
  if (editing) {
    return (
      <Card className="p-4">
        <TaskForm initial={task} task={task} ticked={(state.done[task.id] || []).length} today={today} saveLabel="Save" onCancel={() => setEditing(false)}
          onSave={(v) => { update((s) => updateTask(s, task.id, v)); setEditing(false); }} />
      </Card>
    );
  }
  const total = (state.done[task.id] || []).length;
  return (
    <Card className={`p-4 ${ended ? 'bg-surface/70' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className={`truncate text-[17px] font-semibold ${ended ? 'text-ink-2' : 'text-ink'}`}>{task.name}</h2>
          {ended ? (
            <p className="t-label text-ink-2"><Badge className="mr-1.5">Ended {shortBS(task.endedOn)}</Badge>{plural(total, 'day')} in all</p>
          ) : (
            <p className={`t-label ${week.met ? 'text-leaf' : 'text-ink-2'}`}>
              {week.met ? <><Check className="-mt-0.5 mr-1 inline size-4" />Done for this week · {week.count} of {week.target}</> : `${week.count} of ${week.target} this week`}
            </p>
          )}
        </div>
        {!ended && <button type="button" onClick={() => setEditing(true)} className="tap rounded-full p-2 text-ink-3 hover:bg-sunken hover:text-ink" aria-label={`Edit ${task.name}`}><Pencil className="size-4" /></button>}
        <button type="button" onClick={remove} className="tap -mr-2 rounded-full p-2 text-ink-3 hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${task.name}`}><Trash className="size-4" /></button>
      </div>
      {!ended && (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
            <div className={`h-full rounded-full ${week.met ? 'bg-leaf' : 'bg-brand'}`} style={{ width: `${Math.min(100, (week.count / week.target) * 100)}%` }} />
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {week.days.map((d, i) => (
              <button key={d.day} type="button" disabled={d.future} aria-pressed={d.done} onClick={() => toggle(d.day)}
                aria-label={`${WEEKDAYS[i]} ${bsDay(d.day)}: ${d.done ? 'done, tap to undo' : d.future ? 'not yet' : 'tap when done'}`}
                className="tap flex flex-col items-center gap-1 rounded-[12px] py-1.5 disabled:opacity-40">
                <span className={`t-caption ${d.today ? 'font-semibold text-ink' : 'text-ink-3'}`}>{WEEKDAYS[i]}</span>
                <span className={`flex size-9 items-center justify-center rounded-full border-2 ${d.done ? 'border-leaf bg-leaf text-white' : d.today ? 'border-leaf/70 text-ink' : 'border-line-strong text-ink-3'}`}>
                  {d.done ? <Check className="size-5" strokeWidth={3} /> : <span className="num text-[12px]">{bsDay(d.day)}</span>}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <PayBox state={state} task={task} today={today} update={update} />
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {!ended && <span className="t-label text-ink-2"><b className="num text-ink">{month.count}</b> day{month.count === 1 ? '' : 's'} in {month.name}</span>}
        {!ended && streak > 0 && <span className="t-label inline-flex items-center gap-1 text-marigold-ink"><Flame className="size-4" />{streak} week{streak === 1 ? '' : 's'} in a row</span>}
        <span className="ml-auto inline-flex items-center gap-4">
          <button type="button" onClick={() => setCalendar((v) => !v)} aria-expanded={calendar} className="t-label inline-flex items-center gap-1 font-medium text-brand hover:underline">
            <CalendarDays className="size-4" />{calendar ? 'Hide calendar' : 'Calendar'}
          </button>
          {ended ? (
            <button type="button" onClick={() => update((s) => reopenTask(s, task.id))} className="t-label inline-flex items-center gap-1 font-medium text-brand hover:underline"><RotateCcw className="size-4" />Start again</button>
          ) : (
            <button type="button" onClick={end} className="t-label inline-flex items-center gap-1 font-medium text-ink-2 hover:text-ink hover:underline"><CircleStop className="size-4" />End task</button>
          )}
        </span>
      </div>
      {calendar && <MonthCalendar state={state} task={task} today={ended && task.endedOn < today ? task.endedOn : today} onToggle={toggle} />}
    </Card>
  );
}

export default function Tasks() {
  const { settings, setSettings } = useStore();
  const [state, update] = useTasks();
  const [adding, setAdding] = useState(false);
  const today = todayAD();
  if (!settings.tasksOn) {
    return (
      <Card>
        <EmptyState icon={ListChecks} title="The task tracker is off"
          action={<Button variant="primary" onClick={() => setSettings({ ...settings, tasksOn: true })}>Turn it on</Button>}>
          Track things you do some days a week, like teaching tuition 5 days a week, and tick them off when done. You can turn it off again in Settings.
        </EmptyState>
      </Card>
    );
  }
  const form = <TaskForm saveLabel="Add task" today={today} onCancel={state.tasks.length ? () => setAdding(false) : null} onSave={(v) => { update((s) => addTask(s, v)); setAdding(false); }} />;
  const active = state.tasks.filter((t) => !t.endedOn);
  const ended = state.tasks.filter((t) => t.endedOn);
  const pending = state.tasks.reduce((sum, t) => sum + Math.max(0, earnings(state, t).pending), 0);
  return (
    <div>
      <PageHeader title="Tasks" subtitle={pending > 0 ? `Tick what you did. ${fmt(pending)} still to get in all.` : 'Tick what you did. Weeks run Sunday to Saturday.'} />
      <div className="space-y-4">
        {!state.tasks.length && <Card className="p-4">{form}</Card>}
        {active.map((t) => <TaskCard key={t.id} state={state} task={t} today={today} update={update} />)}
        {state.tasks.length > 0 && (adding ? <Card className="p-4">{form}</Card> : <Button icon={Plus} className="w-full" onClick={() => setAdding(true)}>Add a task</Button>)}
        {ended.length > 0 && (
          <section aria-labelledby="tk-ended" className="space-y-3 pt-2">
            <h2 id="tk-ended" className="t-label font-semibold text-ink-2">Ended</h2>
            {ended.map((t) => <TaskCard key={t.id} state={state} task={t} today={today} update={update} />)}
          </section>
        )}
      </div>
    </div>
  );
}
