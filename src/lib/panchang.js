// Moon phase and tithi for any day, as a Nepali patro gives them: the tithi is the one running at
// sunrise in Kathmandu. The sun and moon come from astronomy-engine (accurate to about a minute
// of arc); everything here runs on the device, and only the Calendar page loads it.
//
// - Tithi: every 12° the moon gains on the sun is one tithi; 1–15 Shukla (waxing, ending at
//   Purnima), 16–30 Krishna (waning, ending at Aunsi, the new moon).
// - Lunar month: a month runs new moon to new moon (amanta) and is named by the sidereal sign the
//   sun is in when it starts (Meena → Chaitra, Mesha → Baisakh, …). A month the sun doesn't change
//   sign in is an adhik (extra) month, named like the one after it. Nepal names the Krishna half by
//   the month after (purnimanta), so Krishna Janmashtami is "Bhadra Krishna Ashtami".
// Tests in tests/panchang.test.js check it against the government's holiday lists.
import { Body, Illumination, MoonPhase, Observer, SearchMoonPhase, SearchRiseSet, SunPosition } from 'astronomy-engine';
import { parseYmd } from './nepaliDate.js';

export const KATHMANDU = new Observer(27.7172, 85.324, 1400);
const NPT = 345 * 60000; // Nepal is UTC+5:45
const DAY_MS = 86400000;

export const LUNAR_MONTHS = ['Chaitra', 'Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun'];
export const LUNAR_MONTHS_NE = ['चैत्र', 'वैशाख', 'ज्येष्ठ', 'आषाढ', 'श्रावण', 'भाद्र', 'आश्विन', 'कार्तिक', 'मार्ग', 'पौष', 'माघ', 'फाल्गुन'];
export const TITHIS = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];
export const TITHIS_NE = ['प्रतिपदा', 'द्वितीया', 'तृतीया', 'चतुर्थी', 'पञ्चमी', 'षष्ठी', 'सप्तमी', 'अष्टमी', 'नवमी', 'दशमी', 'एकादशी', 'द्वादशी', 'त्रयोदशी', 'चतुर्दशी'];

/** Midnight at the start of an AD day in Nepal, as a Date. */
export const nepalMidnight = (ad) => { const p = parseYmd(ad); return new Date(Date.UTC(p.y, p.m - 1, p.d) - NPT); };
/** 'HH:MM' in Nepal time. */
export const nepalTime = (date) => new Date(date.getTime() + NPT).toISOString().slice(11, 16);

/** How far the moon is ahead of the sun, 0–360°. */
export const elongation = (date) => MoonPhase(date);
/** Tithi 1–30 at a moment (1–15 Shukla, 16–29 Krishna, 30 Aunsi). */
export const tithiAt = (date) => Math.floor(elongation(date) / 12) + 1;

/** Lahiri ayanamsa (how far the sidereal zodiac has slipped from the seasons), in degrees. */
const ayanamsa = (date) => 23.85306 + ((date.getTime() - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY_MS)) * (50.2788 / 3600);
/** The sidereal sign (0 Mesha … 11 Meena) the sun is in. */
export const sunSign = (date) => Math.floor((((SunPosition(date).elon - ayanamsa(date)) % 360) + 360) % 360 / 30);

/** Tithi name: { en: 'Shukla Dashami', ne, paksha: 'Shukla'|'Krishna', short: 'Dashami' }. */
export function tithiName(t) {
  const paksha = t <= 15 ? 'Shukla' : 'Krishna';
  const i = (t - 1) % 15;
  const short = i === 14 ? (paksha === 'Shukla' ? 'Purnima' : 'Aunsi') : TITHIS[i];
  const shortNe = i === 14 ? (paksha === 'Shukla' ? 'पूर्णिमा' : 'औंसी') : TITHIS_NE[i];
  return { paksha, short, shortNe, en: i === 14 ? short : `${paksha} ${short}`, ne: i === 14 ? shortNe : `${paksha === 'Shukla' ? 'शुक्ल' : 'कृष्ण'} ${shortNe}` };
}

// New moons and their months, worked out once each.
const monthCache = new Map();
function newMoonBefore(date) {
  const back = elongation(date) / 12.19 + 2; // days since the last new moon, give or take
  return SearchMoonPhase(0, new Date(date.getTime() - back * DAY_MS), back + 1).date;
}
/** The lunar month a moment is in: { start, end, month 0–11 (amanta, Chaitra first), adhik }. */
export function lunarMonthAt(date) {
  const start = newMoonBefore(date);
  const key = Math.round(start.getTime() / 3600000);
  if (!monthCache.has(key)) {
    const end = SearchMoonPhase(0, new Date(start.getTime() + 20 * DAY_MS), 15).date;
    const s = sunSign(start);
    monthCache.set(key, { start, end, month: (s + 1) % 12, adhik: sunSign(end) === s });
  }
  return monthCache.get(key);
}

/** The lunar months that start between two moments (and the one running at the first): oldest first. */
export function lunarMonths(from, to) {
  const out = [];
  let m = lunarMonthAt(from);
  while (m.start < to) {
    out.push(m);
    m = lunarMonthAt(new Date(m.end.getTime() + 3600000));
  }
  return out;
}

const dayCache = new Map();
/**
 * One AD day in Kathmandu: sunrise, sunset, the tithi at sunrise (and in the evening and at
 * night, for festivals kept then), the month by Nepal's naming, and the moon.
 */
export function dayInfo(ad) {
  if (dayCache.has(ad)) return dayCache.get(ad);
  const midnight = nepalMidnight(ad);
  const sunrise = SearchRiseSet(Body.Sun, KATHMANDU, +1, midnight, 1)?.date || new Date(midnight.getTime() + 6 * 3600000);
  const sunset = SearchRiseSet(Body.Sun, KATHMANDU, -1, sunrise, 1)?.date || new Date(midnight.getTime() + 18 * 3600000);
  const tithi = tithiAt(sunrise);
  const lunar = lunarMonthAt(sunrise);
  // Krishna half: named by the next month (purnimanta). An adhik month (malmas) keeps its own
  // name for both halves: Adhik Jestha Shukla, then Adhik Jestha Krishna.
  const month = tithi > 15 && !lunar.adhik ? (lunar.month + 1) % 12 : lunar.month;
  const ill = Illumination(Body.Moon, sunrise);
  const info = {
    ad, sunrise, sunset, tithi,
    evening: tithiAt(new Date(sunset.getTime() + 96 * 60000)), // pradosh, about 1½ hours after sunset
    night: tithiAt(new Date(midnight.getTime() + DAY_MS)), // midnight
    amanta: lunar.month, month, adhik: lunar.adhik,
    elongation: elongation(sunrise), lit: ill.phase_fraction,
    ...tithiName(tithi),
  };
  dayCache.set(ad, info);
  return info;
}

/** When the day's tithi (the one at sunrise) ends, and the one after: { at: Date, next: 1–30 }. */
export function tithiEnd(info) {
  const hit = SearchMoonPhase((info.tithi * 12) % 360, info.sunrise, 3);
  return hit ? { at: hit.date, next: (info.tithi % 30) + 1 } : null;
}

/** "Kartik Shukla Dashami" (with "Adhik" in an extra month), in English and Nepali. */
export function lunarDateText(info) {
  const t = tithiName(info.tithi);
  return {
    en: `${info.adhik ? 'Adhik ' : ''}${LUNAR_MONTHS[info.month]} ${t.en}`,
    ne: `${info.adhik ? 'अधिक ' : ''}${LUNAR_MONTHS_NE[info.month]} ${t.ne}`,
  };
}

/** The phase by name, for the moon on a day: new, waxing crescent, first quarter, … */
export function phaseName(elong) {
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return names[Math.floor(((elong + 22.5) % 360) / 45)];
}

/** Exact new and full moons between two AD days (Nepal time): [{ at: Date, kind: 'new'|'full' }]. */
export function moonEvents(fromAd, toAd) {
  const end = nepalMidnight(toAd).getTime() + DAY_MS;
  const out = [];
  for (const kind of ['new', 'full']) {
    let t = nepalMidnight(fromAd);
    for (;;) {
      const hit = SearchMoonPhase(kind === 'new' ? 0 : 180, t, 40);
      if (!hit || hit.date.getTime() >= end) break;
      out.push({ at: hit.date, kind });
      t = new Date(hit.date.getTime() + DAY_MS);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
