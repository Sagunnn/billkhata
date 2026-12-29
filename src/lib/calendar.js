// The days of each holiday in a Nepali year: the government's list where there is one (OFFICIAL in
// holidays.js), otherwise worked out from each holiday's rule. Lunar days use panchang.js (the
// tithi in Kathmandu); Islamic days use the tabular Islamic calendar, and are marked expected
// because Nepal fixes them when the moon is seen. Tests: tests/holidays.test.js.
import { addDaysAD, adToBs, bsToAd, parseYmd, ymd, BS_MAX_YEAR, BS_MIN_YEAR } from './nepaliDate.js';
import { HOLIDAYS, HOLIDAY_BY_ID, OFFICIAL } from './holidays.js';
import { dayInfo, LUNAR_MONTHS, lunarMonths, nepalMidnight, tithiAt } from './panchang.js';

const adOf = (date) => new Date(date.getTime() + 345 * 60000).toISOString().slice(0, 10); // the day in Nepal

/** Holidays a year's notice left to be set later (shown from their rule, marked expected). */
export const PENDING = { 2081: ['basanta-panchami'], 2083: ['eid-fitr'] };

const DAY_MS = 86400000;

/** First and last AD day of a BS year, or null outside the calendar's years. */
export function bsYearRange(year) {
  if (year < BS_MIN_YEAR || year >= BS_MAX_YEAR) return null;
  const from = bsToAd(ymd(year, 1, 1));
  const next = bsToAd(ymd(year + 1, 1, 1));
  return from && next ? { from, to: addDaysAD(next, -1) } : null;
}

/** When a lunar rule's tithi has to be running on a day: sunrise, midday, the evening, or midnight. */
function momentOf(ad, at) {
  const info = dayInfo(ad);
  if (at === 'noon') return new Date((info.sunrise.getTime() + info.sunset.getTime()) / 2);
  if (at === 'afternoon') return new Date(info.sunrise.getTime() + (info.sunset.getTime() - info.sunrise.getTime()) * 0.7); // aparahna
  if (at === 'evening') return new Date(info.sunset.getTime() + 96 * 60000);
  if (at === 'night') return new Date(nepalMidnight(ad).getTime() + DAY_MS);
  return info.sunrise;
}

/**
 * The AD days a lunar rule falls on between two days. Each lunar month gives one: the day its
 * tithi is running at the rule's moment (the first such day, or the last with pick 'last'); if the
 * tithi never is (it starts and ends between two of those moments), the day it runs in.
 * Only the days of the right month are looked at, so a year takes milliseconds.
 */
export function lunarDays({ m, p, t, at = 'sunrise', pick = 'first' }, fromAd, toAd) {
  const want = p === 'S' ? t : 15 + t; // 1–30
  const pm = LUNAR_MONTHS.indexOf(m);
  const amanta = p === 'K' ? (pm + 11) % 12 : pm; // the Krishna half belongs to the month before, counted new moon to new moon
  const out = [];
  const months = lunarMonths(nepalMidnight(addDaysAD(fromAd, -35)), nepalMidnight(addDaysAD(toAd, 2)));
  for (const month of months) {
    if (month.adhik || month.month !== amanta) continue;
    // The tithi at a day's moment, with 0 before the month starts and 31 after it ends.
    const at_ = (ad) => { const w = momentOf(ad, at); return w < month.start ? 0 : w >= month.end ? 31 : tithiAt(w); };
    const hits = [];
    let between = '';
    for (let ad = addDaysAD(adOf(month.start), -1); ad <= addDaysAD(adOf(month.end), 1); ad = addDaysAD(ad, 1)) {
      const now = at_(ad);
      if (now === want) hits.push(ad);
      else if (now < want && !between && at_(addDaysAD(ad, 1)) > want) between = ad; // it starts and ends before the next one
    }
    const day = hits.length ? (pick === 'last' ? hits.at(-1) : hits[0]) : between;
    if (day && day >= fromAd && day <= toAd) out.push(day);
  }
  return out.sort();
}

/** Tabular Islamic calendar: an Islamic date as AD (Nepal has kept Eid on this day lately). */
export function islamicToAd(hy, hm, hd) {
  const jd = hd + Math.ceil(29.5 * (hm - 1)) + (hy - 1) * 354 + Math.floor((3 + 11 * hy) / 30) + 1948439.5 - 1;
  return new Date((jd - 2440587.5) * DAY_MS).toISOString().slice(0, 10);
}

function islamicDays([hm, hd], fromAd, toAd) {
  const y0 = Math.floor((parseYmd(fromAd).y - 622) * 33 / 32);
  const out = [];
  for (let hy = y0 - 1; hy <= y0 + 2; hy++) {
    const ad = islamicToAd(hy, hm, hd);
    if (ad >= fromAd && ad <= toAd) out.push(ad);
  }
  return out;
}

/** The AD days a holiday's rule gives between two days. */
export function ruleDays(rule, fromAd, toAd) {
  if (!rule) return [];
  if (rule.lunar) return lunarDays(rule.lunar, fromAd, toAd);
  if (rule.islamic) return islamicDays(rule.islamic, fromAd, toAd);
  const out = [];
  const y0 = parseYmd(fromAd).y;
  for (let y = y0 - 1; y <= y0 + 1; y++) {
    const ad = rule.ad ? ymd(y, rule.ad[0], rule.ad[1]) : bsToAd(ymd(y + 57, rule.bs[0], rule.bs[1]));
    if (ad && ad >= fromAd && ad <= toAd) out.push(ad);
  }
  return [...new Set(out)];
}

// `exact`: a fixed date (BS or AD), so it's certain even before the year's notice.
const entry = (id, ad, official) => {
  const h = HOLIDAY_BY_ID[id];
  return { ...h, ad, bs: adToBs(ad), official, exact: Boolean(h.rule?.bs || h.rule?.ad) };
};

/** Fills a holiday block (Dashain: Fulpati to Dwadashi; Tihar: Laxmi Puja to the day after Bhai Tika). */
function block(list, fromId, toId, extra, fillId) {
  const a = list.find((x) => x.id === fromId)?.ad;
  const b = list.find((x) => x.id === toId)?.ad;
  if (!a || !b) return;
  const end = addDaysAD(b, extra);
  for (let d = a; d <= end; d = addDaysAD(d, 1)) {
    if (!list.some((x) => x.ad === d && x.kind === 'national')) list.push(entry(fillId, d, false));
  }
}

const yearCache = new Map();
/**
 * Every holiday and festival in a BS year, by day: [{ id, en, ne, kind, who, ad, bs, official }].
 * `official`: the government's list gives that day; false: worked out (expected).
 */
export function holidaysIn(year) {
  if (yearCache.has(year)) return yearCache.get(year);
  const range = bsYearRange(year);
  if (!range) return [];
  const list = [];
  const official = OFFICIAL[year];
  if (official) {
    for (const [mmdd, ids] of Object.entries(official)) {
      const ad = bsToAd(`${year}-${mmdd}`);
      if (ad) for (const id of ids) list.push(entry(id, ad, true));
    }
    // Festivals (not days off), and holidays the notice left for later, from their rules.
    for (const h of HOLIDAYS) {
      if (h.kind === 'festival' || PENDING[year]?.includes(h.id)) {
        for (const ad of ruleDays(h.rule, range.from, range.to)) list.push(entry(h.id, ad, false));
      }
    }
  } else {
    for (const h of HOLIDAYS) for (const ad of ruleDays(h.rule, range.from, range.to)) list.push(entry(h.id, ad, false));
    // Dwadashi ends the Dashain holiday; the day after Bhai Tika ends Tihar's.
    const dwadashi = lunarDays({ m: 'Ashwin', p: 'S', t: 12 }, range.from, range.to)[0];
    if (dwadashi) list.push(entry('dashain-bida', dwadashi, false));
    block(list, 'fulpati', 'dashain-bida', 0, 'dashain-bida');
    block(list, 'laxmi-puja', 'bhai-tika', 1, 'tihar-bida');
  }
  list.sort((a, b) => a.ad.localeCompare(b.ad) || (a.kind === 'festival') - (b.kind === 'festival'));
  yearCache.set(year, list);
  return list;
}

/** Holidays and festivals on one AD day. */
export function holidaysOn(ad) {
  const bs = parseYmd(adToBs(ad) || '');
  return bs ? holidaysIn(bs.y).filter((h) => h.ad === ad) : [];
}

/** A day off for everyone (not a Saturday): a national public holiday. */
export const isPublicHoliday = (list) => list.some((h) => h.kind === 'national');

/** The next days off from a day on (today included): [{ ad, holidays }] for the next n days. */
export function nextHolidays(fromAd, n = 3, kinds = ['national']) {
  const out = [];
  const bs = parseYmd(adToBs(fromAd) || '');
  if (!bs) return out;
  for (let y = bs.y; y <= bs.y + 1 && out.length < n; y++) {
    for (const h of holidaysIn(y)) {
      if (h.ad < fromAd || !kinds.includes(h.kind)) continue;
      const last = out.at(-1);
      if (last?.ad === h.ad) last.holidays.push(h);
      else if (out.length < n) out.push({ ad: h.ad, holidays: [h] });
    }
  }
  return out;
}

