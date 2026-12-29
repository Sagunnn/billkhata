import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLIDAYS, HOLIDAY_BY_ID, OFFICIAL } from '../src/lib/holidays.js';
import { bsYearRange, holidaysIn, holidaysOn, isPublicHoliday, nextHolidays, ruleDays } from '../src/lib/calendar.js';
import { bsToAd } from '../src/lib/nepaliDate.js';

test('every holiday in the government lists is in the database', () => {
  for (const [year, days] of Object.entries(OFFICIAL)) {
    for (const [mmdd, ids] of Object.entries(days)) {
      assert.ok(bsToAd(`${year}-${mmdd}`), `${year}-${mmdd} is a real day`);
      for (const id of ids) assert.ok(HOLIDAY_BY_ID[id], `${year}-${mmdd}: ${id}`);
    }
  }
  assert.equal(new Set(HOLIDAYS.map((h) => h.id)).size, HOLIDAYS.length);
});

test('the rules give the same days as the government did in 2081, 2082 and 2083', () => {
  let checked = 0;
  for (const [year, days] of Object.entries(OFFICIAL)) {
    const range = bsYearRange(Number(year));
    for (const [mmdd, ids] of Object.entries(days)) {
      const want = bsToAd(`${year}-${mmdd}`);
      for (const id of ids) {
        const h = HOLIDAY_BY_ID[id];
        if (!h.rule) continue;
        const got = ruleDays(h.rule, range.from, range.to);
        if (h.rule.islamic) {
          // Set when the moon is seen: the tabular calendar is within a day.
          const off = Math.min(...got.map((d) => Math.abs(Date.parse(d) - Date.parse(want)) / 864e5));
          assert.ok(off <= 1, `${year} ${id}: ${got} vs ${want}`);
        } else assert.ok(got.includes(want), `${year} ${id}: ${got} vs ${want}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 120, `${checked} checked`);
});

test('a year: the notice where there is one, worked out where there is not', () => {
  const y83 = holidaysIn(2083);
  const dashami = y83.find((h) => h.id === 'vijaya-dashami');
  assert.deepEqual([dashami.ad, dashami.bs, dashami.official], ['2026-10-21', '2083-07-04', true]);
  const eid = y83.find((h) => h.id === 'eid-fitr'); // left for later in the notice: expected
  assert.equal(eid.official, false);
  assert.ok(y83.some((h) => h.id === 'kojagrat' && h.kind === 'festival'));
  // 2084 has no notice yet: Dashain and Tihar holidays are filled in.
  const y84 = holidaysIn(2084);
  assert.ok(y84.every((h) => !h.official));
  // Fixed dates are certain; moon-based ones are expected until the notice.
  assert.equal(y84.find((h) => h.id === 'constitution-day').exact, true);
  assert.equal(y84.find((h) => h.id === 'vijaya-dashami').exact, false);
  const dashain = y84.filter((h) => ['fulpati', 'maha-ashtami', 'maha-navami', 'vijaya-dashami', 'papankusha', 'dashain-bida'].includes(h.id)).map((h) => h.ad);
  const first = dashain.sort()[0], last = dashain.at(-1);
  assert.ok((Date.parse(last) - Date.parse(first)) / 864e5 >= 4);
  const tihar = y84.filter((h) => ['laxmi-puja', 'govardhan-puja', 'bhai-tika', 'tihar-bida'].includes(h.id));
  assert.ok(tihar.length >= 4);
  assert.ok(holidaysIn(1900).length === 0); // outside the calendar
});

test('one day, and the next days off', () => {
  assert.deepEqual(holidaysOn('2026-12-30').map((h) => h.id), ['tamu-lhosar']);
  assert.ok(isPublicHoliday(holidaysOn('2026-12-30')));
  assert.ok(!isPublicHoliday(holidaysOn('2026-12-31')));
  const next = nextHolidays('2026-12-29', 3);
  assert.deepEqual(next.map((n) => n.ad), ['2026-12-30', '2027-01-11', '2027-01-15']);
  assert.deepEqual(next[0].holidays.map((h) => h.id), ['tamu-lhosar']);
});
