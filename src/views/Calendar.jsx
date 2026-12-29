// Nepali calendar (#/calendar): a BS month with the AD day, the tithi and the moon each day, public
// holidays and festivals, and malmas (adhik months). Tap a day for its tithi, the moon, sunrise
// and sunset in Kathmandu, and who gets the day off. Worked out on the device (panchang.js,
// calendar.js); holidays are the government's lists for 2081–2083 and worked out for other years.
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, Moon, Sunrise, Sunset } from 'lucide-react';
import { addDaysAD, adToBs, bsDaysInMonth, bsToAd, BS_MAX_YEAR, BS_MIN_YEAR, BS_MONTHS, formatAD, parseYmd, todayAD, ymd } from '../lib/nepaliDate.js';
import { monthGrid, shiftMonth, WEEKDAYS } from '../lib/tasks.js';
import { dayInfo, lunarDateText, lunarMonthAt, moonEvents, nepalTime, phaseName, tithiEnd, tithiName } from '../lib/panchang.js';
import { holidaysIn, isPublicHoliday } from '../lib/calendar.js';
import { Badge, Button, Card, PageHeader } from '../components/ui.jsx';

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (ad) => { const p = parseYmd(ad); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); };
const AD_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The moon as it looks: lit on the right while waxing, on the left while waning. */
export function MoonGlyph({ elongation, lit, size = 14, className = '' }) {
  const r = 10;
  const rx = Math.abs(1 - 2 * lit) * r;
  const sweep = lit > 0.5 ? 1 : 0; // the shadow's edge bulges out on a gibbous moon
  const waning = elongation > 180;
  return (
    <svg viewBox="-11 -11 22 22" width={size} height={size} className={className} aria-hidden="true">
      <circle r={r} className="fill-ink-3/25" />
      {lit > 0.02 && (lit > 0.98
        ? <circle r={r} className="fill-marigold" />
        : <path d={`M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx},${r} 0 0 ${sweep} 0,${-r}Z`} className="fill-marigold" transform={waning ? 'scale(-1,1)' : undefined} />)}
    </svg>
  );
}

const kindTone = (kind) => (kind === 'national' ? 'danger' : kind === 'festival' ? 'neutral' : 'info');

function HolidayRow({ h, showDay = false }) {
  return (
    <li className="flex items-start gap-3 py-2">
      {showDay && (
        <span className={`num w-10 shrink-0 text-center text-[20px] font-semibold leading-6 ${h.kind === 'national' ? 'text-danger' : 'text-ink'}`}>
          {parseYmd(h.bs).d}
          <span className="t-caption block font-normal text-ink-3">{WEEKDAYS[weekday(h.ad)]}</span>
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{h.en} <span className="font-nepali font-normal text-ink-2">{h.ne}</span></span>
        <span className="t-caption mt-0.5 flex flex-wrap items-center gap-1.5 text-ink-2">
          <Badge tone={kindTone(h.kind)}>{h.kind === 'national' ? 'Public holiday' : h.kind === 'festival' ? 'Festival' : 'Holiday'}</Badge>
          {h.who && <span>{h.who}</span>}
          {h.kind !== 'festival' && !h.official && !h.exact && <span className="text-ink-3">· expected{/Eid|Muhammad/.test(h.en) ? ', may move a day (set when the moon is seen)' : ''}</span>}
        </span>
      </span>
    </li>
  );
}

function DayDetails({ ad, holidays }) {
  const info = dayInfo(ad);
  const lunar = lunarDateText(info);
  const bs = parseYmd(adToBs(ad));
  const end = tithiEnd(info);
  const nextSunrise = dayInfo(addDaysAD(ad, 1)).sunrise;
  return (
    <Card className="p-4" aria-live="polite">
      <p className="t-label text-ink-2">{WEEKDAYS_LONG[weekday(ad)]} · {formatAD(ad)}</p>
      <h2 className="text-[20px] font-semibold text-ink">{BS_MONTHS[bs.m - 1]} {bs.d}, {bs.y}</h2>
      <div className="mt-3 flex items-center gap-3 rounded-[14px] bg-sunken p-3">
        <MoonGlyph elongation={info.elongation} lit={info.lit} size={40} />
        <div className="min-w-0">
          <p className="text-[16px] font-semibold text-ink">{lunar.en}</p>
          <p className="font-nepali text-[15px] text-ink-2">{lunar.ne}</p>
          {end && <p className="t-caption text-ink-2">{end.at < nextSunrise ? `${tithiName(info.tithi).short} until ${nepalTime(end.at)}, then ${tithiName(end.next).short}` : `${tithiName(info.tithi).short} all day`}</p>}
          <p className="t-caption text-ink-3">{phaseName(info.elongation)} · {Math.round(info.lit * 100)}% lit at sunrise</p>
        </div>
      </div>
      {info.adhik && <p className="t-label mt-2 text-marigold-ink">Malmas (Adhik {lunar.en.split(' ')[1]}): an extra lunar month. Weddings and new starts are put off; festivals wait for the month after.</p>}
      <p className="t-label mt-3 flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
        <span className="inline-flex items-center gap-1"><Sunrise className="size-4" />Sunrise {nepalTime(info.sunrise)}</span>
        <span className="inline-flex items-center gap-1"><Sunset className="size-4" />Sunset {nepalTime(info.sunset)}</span>
        <span className="text-ink-3">Kathmandu</span>
      </p>
      {holidays.length > 0 ? (
        <ul className="mt-2 divide-y divide-line">{holidays.map((h) => <HolidayRow key={h.id} h={h} />)}</ul>
      ) : weekday(ad) === 6 ? <p className="t-label mt-3 text-danger">Saturday: the weekly holiday.</p> : null}
    </Card>
  );
}

export default function Calendar() {
  const today = todayAD();
  const now = parseYmd(adToBs(today));
  const [view, setView] = useState({ year: now.y, month: now.m });
  const [picked, setPicked] = useState(today);
  const [festivals, setFestivals] = useState(true);
  const grid = useMemo(() => monthGrid(view.year, view.month), [view.year, view.month]);
  // The year's holidays, by AD day.
  const byDay = useMemo(() => {
    const map = new Map();
    for (const h of holidaysIn(view.year)) map.set(h.ad, [...(map.get(h.ad) || []), h]);
    return map;
  }, [view.year]);
  const cells = useMemo(() => grid.flat().filter(Boolean), [grid]);
  const first = cells[0]?.ad, last = cells.at(-1)?.ad;
  const days = useMemo(() => new Map(cells.map((c) => [c.ad, dayInfo(c.ad)])), [cells]);
  const events = useMemo(() => (first ? moonEvents(first, last) : []), [first, last]);
  const listFor = (ad) => (byDay.get(ad) || []).filter((h) => festivals || h.kind !== 'festival');
  const monthHolidays = cells.flatMap((c) => listFor(c.ad));
  // Malmas in this month: the whole extra month, from its first sunrise to its last.
  const malmas = useMemo(() => {
    const d = cells.map((c) => days.get(c.ad)).find((x) => x?.adhik);
    if (!d) return null;
    const m = lunarMonthAt(d.sunrise);
    const day = (date) => new Date(date.getTime() + 345 * 60000).toISOString().slice(0, 10);
    let from = day(m.start), to = day(m.end);
    if (!dayInfo(from).adhik) from = addDaysAD(from, 1);
    if (!dayInfo(to).adhik) to = addDaysAD(to, -1);
    return { name: lunarDateText(d).en.split(' ').slice(0, 2).join(' '), from, to };
  }, [cells, days]);
  const go = (by) => {
    const next = shiftMonth(view.year, view.month, by);
    if (next.year < BS_MIN_YEAR || next.year >= BS_MAX_YEAR) return;
    setView(next);
    setPicked(next.year === now.y && next.month === now.m ? today : bsToAd(ymd(next.year, next.month, 1)));
  };
  const goToday = () => { setView({ year: now.y, month: now.m }); setPicked(today); };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const adRange = first ? (() => {
    const a = parseYmd(first), b = parseYmd(last);
    return a.m === b.m ? `${AD_MONTHS[a.m - 1]} ${a.y}` : `${AD_MONTHS[a.m - 1]}${a.y !== b.y ? ` ${a.y}` : ''} – ${AD_MONTHS[b.m - 1]} ${b.y}`;
  })() : '';
  const isNow = view.year === now.y && view.month === now.m;
  const details = picked && cells.some((c) => c.ad === picked) ? <DayDetails ad={picked} holidays={listFor(picked)} /> : null;
  return (
    <div>
      <PageHeader title="Calendar" subtitle="Nepali months with tithi, the moon and public holidays." />
      {/* One grid: on phones the day you tapped comes right under the month; on wide screens it sits beside it. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <Card className="min-w-0 p-3 sm:p-4 lg:col-start-1">
            <div className="mb-3 flex items-center gap-2">
              <button type="button" onClick={() => go(-1)} className="tap rounded-full p-2 text-ink-2 hover:bg-sunken" aria-label="Month before"><ChevronLeft className="size-5" /></button>
              <div className="min-w-0 flex-1 text-center">
                <h2 className="text-[19px] font-semibold leading-6 text-ink">{BS_MONTHS[view.month - 1]} {view.year}</h2>
                <p className="t-caption text-ink-3">{adRange} · {bsDaysInMonth(view.year, view.month)} days</p>
              </div>
              <button type="button" onClick={() => go(1)} className="tap rounded-full p-2 text-ink-2 hover:bg-sunken" aria-label="Month after"><ChevronRight className="size-5" /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={`${BS_MONTHS[view.month - 1]} ${view.year}`}>
              {WEEKDAYS.map((d, i) => <span key={d} className={`t-caption pb-1 font-medium ${i === 6 ? 'text-danger' : 'text-ink-3'}`}>{d}</span>)}
              {grid.flat().map((c, i) => {
                if (!c) return <span key={`e${i}`} />;
                const info = days.get(c.ad);
                const hs = listFor(c.ad);
                const off = isPublicHoliday(hs) || weekday(c.ad) === 6;
                const special = hs.some((h) => h.kind !== 'national' && h.kind !== 'festival');
                const fest = hs.some((h) => h.kind === 'festival');
                const on = c.ad === picked;
                const isToday = c.ad === today;
                return (
                  <button key={c.ad} type="button" onClick={() => setPicked(c.ad)} aria-pressed={on}
                    aria-label={`${BS_MONTHS[view.month - 1]} ${c.bs}, ${formatAD(c.ad)}${info ? `, ${lunarDateText(info).en}` : ''}${hs.length ? `, ${hs.map((h) => h.en).join(', ')}` : ''}`}
                    className={`tap relative flex min-h-[62px] flex-col items-center rounded-[10px] px-0.5 pb-1 pt-1 sm:min-h-[76px] ${on ? 'bg-ink text-ink-inverse' : isToday ? 'bg-brand/10 ring-2 ring-inset ring-brand/50' : 'hover:bg-sunken'}`}>
                    <span className={`absolute right-1 top-0.5 num text-[10px] leading-3 ${on ? 'text-ink-inverse/70' : 'text-ink-3'}`}>{parseYmd(c.ad).d}</span>
                    <span className={`num mt-1.5 text-[18px] font-semibold leading-5 sm:text-[20px] ${on ? '' : off ? 'text-danger' : 'text-ink'}`}>{c.bs}</span>
                    {info && <MoonGlyph elongation={info.elongation} lit={info.lit} size={11} className="mt-1" />}
                    {info && <span className={`mt-0.5 w-full truncate font-nepali text-[9.5px] leading-3 sm:text-[11px] ${on ? 'text-ink-inverse/80' : 'text-ink-3'}`}>{info.shortNe}</span>}
                    {(hs.length > 0) && (
                      <span className="mt-auto flex gap-0.5 pt-0.5" aria-hidden="true">
                        {isPublicHoliday(hs) && <span className="size-1.5 rounded-full bg-danger" />}
                        {special && <span className="size-1.5 rounded-full bg-navy" />}
                        {fest && <span className="size-1.5 rounded-full bg-marigold" />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-2">
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-danger" />Public holiday</span>
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-navy" />Some people or places</span>
              <label className="inline-flex cursor-pointer items-center gap-1">
                <input type="checkbox" checked={festivals} onChange={(e) => setFestivals(e.target.checked)} className="size-3.5 accent-[var(--color-marigold)]" />
                <span className="size-2 rounded-full bg-marigold" />Festivals
              </label>
              {!isNow && <Button size="sm" variant="ghost" className="ml-auto" onClick={goToday}>Today</Button>}
            </div>
          </Card>
          {malmas && (
            <Card className="flex items-start gap-3 border-marigold/40 bg-marigold/10 p-4 lg:col-start-1">
              <Moon className="mt-0.5 size-5 shrink-0 text-marigold-ink" />
              <p className="t-label text-ink">
                <b>Malmas ({malmas.name})</b>: {formatAD(malmas.from)} – {formatAD(malmas.to)}. An extra lunar month, added
                when the sun doesn't move into a new sign between two new moons. Festivals wait for the month after.
              </p>
            </Card>
          )}
          {details && <div className="lg:sticky lg:top-4 lg:col-start-2 lg:row-span-4 lg:row-start-1">{details}</div>}
          <Card className="min-w-0 p-4 lg:col-start-1">
            <h2 className="text-[17px] font-semibold text-ink">This month</h2>
            {monthHolidays.length ? (
              <ul className="mt-1 divide-y divide-line">{monthHolidays.map((h) => <HolidayRow key={`${h.ad}-${h.id}`} h={h} showDay />)}</ul>
            ) : <p className="t-label mt-1 text-ink-3">No holidays this month other than Saturdays.</p>}
            {events.length > 0 && (
              <p className="t-caption mt-3 flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
                {events.map((e) => {
                  const bs = parseYmd(adToBs(new Date(e.at.getTime() + 345 * 60000).toISOString().slice(0, 10)));
                  return <span key={e.at.getTime()}>{e.kind === 'full' ? 'Full moon' : 'New moon'}: {BS_MONTHS[bs.m - 1]} {bs.d}, {nepalTime(e.at)}</span>;
                })}
              </p>
            )}
          </Card>
          <p className="t-caption flex gap-2 px-1 text-ink-3 lg:col-start-1">
            <Info className="mt-0.5 size-4 shrink-0" />
            <span>
              The tithi is the one at sunrise in Kathmandu, worked out on this phone. Holidays for 2081–2083 are the
              Ministry of Home Affairs lists; other years are worked out from the same rules and marked expected
              until the government announces them.
            </span>
          </p>
      </div>
    </div>
  );
}
