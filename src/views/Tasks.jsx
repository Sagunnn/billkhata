// Task tracker (#/tasks; turned on in Settings): things you do some days a week, ticked off when
// done. Each task shows this week against its target, this Nepali month's count, weeks in a row
// the target was met, and a month calendar for days you forgot to tick.
import { useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Flame, ListChecks, Pencil, Plus, Trash } from 'lucide-react';
import { addTask, monthGrid, monthOf, removeTask, restoreTask, shiftMonth, toggleDay, updateTask, weekOf, weekStreak, WEEKDAYS, isDone } from '../lib/tasks.js';
import { adToBs, BS_MONTHS, parseYmd, todayAD } from '../lib/nepaliDate.js';
import { useStore } from '../store.jsx';
import { useTasks } from '../components/useTasks.js';
import { useToast } from '../components/Toast.jsx';
import { Button, Card, EmptyState, PageHeader } from '../components/ui.jsx';

const bsDay = (ad) => parseYmd(adToBs(ad) || '')?.d || '';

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

function TaskForm({ initial = { name: '', perWeek: 5 }, onSave, onCancel, saveLabel }) {
  const [name, setName] = useState(initial.name);
  const [perWeek, setPerWeek] = useState(initial.perWeek);
  const [error, setError] = useState('');
  const save = (e) => {
    e?.preventDefault();
    try { onSave({ name, perWeek }); setName(''); setError(''); } catch (err) { setError(err.message); }
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <div>
        <label htmlFor={`tk-name-${initial.name || 'new'}`} className="label">What do you do?</label>
        <input id={`tk-name-${initial.name || 'new'}`} className="input" value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="Teach tuition, Gym, Read, Practise guitar…" autoComplete="off" />
      </div>
      <div>
        <p id={`tk-per-${initial.name || 'new'}`} className="label">Days a week</p>
        <PerWeek value={perWeek} onChange={setPerWeek} id={`tk-per-${initial.name || 'new'}`} />
      </div>
      {error && <p className="t-caption text-danger" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" icon={initial.name ? Check : Plus}>{saveLabel}</Button>
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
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
          const future = c.ad > today;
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
  const week = weekOf(state, task, today);
  const month = monthOf(state, task, today);
  const streak = weekStreak(state, task, today);
  const toggle = (day) => update((s) => toggleDay(s, task.id, day, today));
  const remove = () => {
    let removed;
    update((s) => { const [next, r] = removeTask(s, task.id); removed = r; return next; });
    toast(`“${task.name}” deleted.`, 'success', { action: { label: 'Undo', run: () => update((s) => restoreTask(s, removed)) } });
  };
  if (editing) {
    return (
      <Card className="p-4">
        <TaskForm initial={task} saveLabel="Save" onCancel={() => setEditing(false)} onSave={(v) => { update((s) => updateTask(s, task.id, v)); setEditing(false); }} />
      </Card>
    );
  }
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] font-semibold text-ink">{task.name}</h2>
          <p className={`t-label ${week.met ? 'text-leaf' : 'text-ink-2'}`}>
            {week.met ? <><Check className="-mt-0.5 mr-1 inline size-4" />Done for this week · {week.count} of {week.target}</> : `${week.count} of ${week.target} this week`}
          </p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="tap rounded-full p-2 text-ink-3 hover:bg-sunken hover:text-ink" aria-label={`Edit ${task.name}`}><Pencil className="size-4" /></button>
        <button type="button" onClick={remove} className="tap -mr-2 rounded-full p-2 text-ink-3 hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${task.name}`}><Trash className="size-4" /></button>
      </div>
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
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="t-label text-ink-2"><b className="num text-ink">{month.count}</b> day{month.count === 1 ? '' : 's'} in {month.name}</span>
        {streak > 0 && <span className="t-label inline-flex items-center gap-1 text-marigold-ink"><Flame className="size-4" />{streak} week{streak === 1 ? '' : 's'} in a row</span>}
        <button type="button" onClick={() => setCalendar((v) => !v)} aria-expanded={calendar} className="t-label ml-auto inline-flex items-center gap-1 font-medium text-brand hover:underline">
          <CalendarDays className="size-4" />{calendar ? 'Hide calendar' : 'Calendar'}
        </button>
      </div>
      {calendar && <MonthCalendar state={state} task={task} today={today} onToggle={toggle} />}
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
  const form = <TaskForm saveLabel="Add task" onCancel={state.tasks.length ? () => setAdding(false) : null} onSave={(v) => { update((s) => addTask(s, v)); setAdding(false); }} />;
  return (
    <div>
      <PageHeader title="Tasks" subtitle="Tick what you did. Weeks run Sunday to Saturday." />
      <div className="space-y-4">
        {!state.tasks.length && <Card className="p-4">{form}</Card>}
        {state.tasks.map((t) => <TaskCard key={t.id} state={state} task={t} today={today} update={update} />)}
        {state.tasks.length > 0 && (adding ? <Card className="p-4">{form}</Card> : <Button icon={Plus} className="w-full" onClick={() => setAdding(true)}>Add a task</Button>)}
      </div>
    </div>
  );
}
