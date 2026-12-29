import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayInfo, lunarDateText, lunarMonths, LUNAR_MONTHS, moonEvents, nepalTime, phaseName, tithiEnd, tithiName } from '../src/lib/panchang.js';

test('new and full moons, in Nepal time', () => {
  const ev = moonEvents('2026-10-01', '2026-11-30').map((e) => `${e.kind} ${new Date(e.at.getTime() + 345 * 60000).toISOString().slice(0, 16)}`);
  assert.deepEqual(ev, ['new 2026-10-10T21:35', 'full 2026-10-26T09:57', 'new 2026-11-09T12:47', 'full 2026-11-24T20:39']);
});

test('the tithi at sunrise in Kathmandu, named as a Nepali patro does', () => {
  const d = dayInfo('2026-09-04'); // Krishna Janmashtami
  assert.equal(nepalTime(d.sunrise), '05:44');
  assert.deepEqual([d.tithi, d.paksha, d.short], [23, 'Krishna', 'Ashtami']);
  // The Krishna half takes the next month's name: Bhadra Krishna Ashtami (Shrawan, counted new moon to new moon).
  assert.deepEqual(lunarDateText(d), { en: 'Bhadra Krishna Ashtami', ne: 'भाद्र कृष्ण अष्टमी' });
  assert.equal(lunarDateText(dayInfo('2026-10-21')).en, 'Ashwin Shukla Dashami'); // Vijaya Dashami
  assert.equal(lunarDateText(dayInfo('2026-12-24')).en, 'Mangsir Purnima'); // Udhauli
  assert.equal(lunarDateText(dayInfo('2026-11-09')).en, 'Kartik Aunsi');
  assert.deepEqual(tithiName(15), { paksha: 'Shukla', short: 'Purnima', shortNe: 'पूर्णिमा', en: 'Purnima', ne: 'पूर्णिमा' });
  assert.equal(tithiName(30).short, 'Aunsi');
  assert.equal(phaseName(dayInfo('2026-12-24').elongation), 'Full moon');
  assert.ok(dayInfo('2026-12-24').lit > 0.97);
  assert.ok(dayInfo('2026-11-09').lit < 0.03);
});

test('malmas (adhik month): a lunar month the sun does not change sign in', () => {
  const adhik = lunarMonths(new Date('2020-01-01'), new Date('2030-12-31')).filter((m) => m.adhik)
    .map((m) => `${LUNAR_MONTHS[m.month]} ${new Date(m.start.getTime() + 345 * 60000).toISOString().slice(0, 10)}`);
  assert.deepEqual(adhik, ['Ashwin 2020-09-17', 'Shrawan 2023-07-18', 'Jestha 2026-05-17', 'Chaitra 2029-03-15']);
  // A day in it says so; festivals skip it (Buddha Jayanti 2026 was Baisakh Purnima, before it).
  assert.equal(lunarDateText(dayInfo('2026-05-25')).en, 'Adhik Jestha Shukla Dashami');
  assert.equal(lunarDateText(dayInfo('2026-06-01')).en, 'Adhik Jestha Krishna Pratipada'); // both halves keep the name
  assert.equal(lunarDateText(dayInfo('2026-06-20')).en, 'Jestha Shukla Shashthi'); // then the real Jestha
});

test('when the tithi changes: Maha Ashtami 2083 starts at 08:44 on Kartik 1', () => {
  const d = dayInfo('2026-10-18');
  assert.equal(tithiName(d.tithi).short, 'Saptami'); // at sunrise
  const end = tithiEnd(d);
  assert.deepEqual([nepalTime(end.at), tithiName(end.next).short], ['08:44', 'Ashtami']);
});
