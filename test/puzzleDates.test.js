'use strict';

const assert = require('assert');
const { DateTime } = require('luxon');
const {
  getMidnightPacificDate,
  get3amPacificGameDate,
  getWordlePuzzleIdToday,
  getConnectionsPuzzleIdToday,
  getStatpadGameIdsToday,
  getImmaculateGridIdsToday,
  TZ,
} = require('../src/puzzleDates');

function run(name, fn) {
  try {
    fn();
    console.log('  ok', name);
  } catch (err) {
    console.error('  FAIL', name, err.message);
    throw err;
  }
}

console.log('puzzleDates tests');

// ---- Midnight Pacific (Wordle / Connections) ----
run('getMidnightPacificDate uses wall-clock day of injected now', () => {
  const now = DateTime.fromISO('2026-03-10T14:00:00', { zone: TZ });
  const day = getMidnightPacificDate({ now });
  assert.strictEqual(day.toISODate(), '2026-03-10');
});

// ---- 3am Pacific game day (Statpad / Immaculate) ----
run('get3amPacificGameDate before 3am → previous calendar day', () => {
  const now = DateTime.fromISO('2026-03-10T01:00:00', { zone: TZ });
  const day = get3amPacificGameDate({ now });
  assert.strictEqual(day.toISODate(), '2026-03-09');
});

run('get3amPacificGameDate at or after 3am → that calendar day', () => {
  const noon = DateTime.fromISO('2026-03-10T12:00:00', { zone: TZ });
  assert.strictEqual(get3amPacificGameDate({ now: noon }).toISODate(), '2026-03-10');
  const exactly3 = DateTime.fromISO('2026-03-10T03:00:00', { zone: TZ });
  assert.strictEqual(get3amPacificGameDate({ now: exactly3 }).toISODate(), '2026-03-10');
});

run('get3amPacificGameDate 2am vs 4am same calendar day differ by one game day', () => {
  const now2 = DateTime.fromISO('2026-03-10T02:00:00', { zone: TZ });
  const now4 = DateTime.fromISO('2026-03-10T04:00:00', { zone: TZ });
  assert.strictEqual(get3amPacificGameDate({ now: now2 }).toISODate(), '2026-03-09');
  assert.strictEqual(get3amPacificGameDate({ now: now4 }).toISODate(), '2026-03-10');
});

// ---- Wordle ----
run('getWordlePuzzleIdToday uses midnight Pacific of injected now', () => {
  const now = DateTime.fromISO('2026-03-07T10:00:00', { zone: TZ });
  const id = getWordlePuzzleIdToday({ now });
  assert.ok(Number(id) >= 1720 && Number(id) <= 1730, 'Wordle id in expected range for March 2026');
});

run('getWordlePuzzleIdToday respects PUZZLE_OVERRIDE_WORDLE', () => {
  const env = { PUZZLE_OVERRIDE_WORDLE: '9999' };
  const id = getWordlePuzzleIdToday({ env });
  assert.strictEqual(id, '9999');
});

// ---- Connections ----
run('getConnectionsPuzzleIdToday Sports Edition #530 on 2026-03-07', () => {
  const now = DateTime.fromISO('2026-03-07T10:00:00', { zone: TZ });
  const id = getConnectionsPuzzleIdToday({ now });
  assert.strictEqual(id, '530');
});

// ---- Statpad ----
run('getStatpadGameIdsToday increments when game day advances', () => {
  const ids = getStatpadGameIdsToday({ now: DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ }) });
  const dayAfter = getStatpadGameIdsToday({ now: DateTime.fromISO('2026-03-08T04:00:00', { zone: TZ }) });
  assert.strictEqual(Number(dayAfter.baseball), Number(ids.baseball) + 1);
  assert.strictEqual(Number(dayAfter.football), Number(ids.football) + 1);
});

run('getStatpadGameIdsToday before 3am uses previous game day', () => {
  const now4am = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const now2am = DateTime.fromISO('2026-03-07T02:00:00', { zone: TZ });
  const ids4am = getStatpadGameIdsToday({ now: now4am });
  const ids2am = getStatpadGameIdsToday({ now: now2am });
  assert.strictEqual(Number(ids2am.baseball), Number(ids4am.baseball) - 1);
  assert.strictEqual(Number(ids2am.football), Number(ids4am.football) - 1);
});

// ---- Immaculate ----
run('getImmaculateGridIdsToday at 4am returns plausible grid ids', () => {
  const now = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const ids = getImmaculateGridIdsToday({ now });
  assert.ok(Number(ids.baseball) > 1000);
  assert.ok(Number(ids.basketball) > 900);
  assert.ok(Number(ids.football) > 900);
  assert.ok(Number(ids.footy) > 900);
});

run('getImmaculateGridIdsToday before 3am uses previous game day', () => {
  const now4am = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const now2am = DateTime.fromISO('2026-03-07T02:00:00', { zone: TZ });
  const ids4am = getImmaculateGridIdsToday({ now: now4am });
  const ids2am = getImmaculateGridIdsToday({ now: now2am });
  assert.strictEqual(Number(ids2am.baseball), Number(ids4am.baseball) - 1);
  assert.strictEqual(Number(ids2am.footy), Number(ids4am.footy) - 1);
});

// Pinned to Sports Reference for Pacific game date 2026-03-21.
run('getImmaculateGridIdsToday matches SR grid numbers for game date 2026-03-21', () => {
  const now = DateTime.fromISO('2026-03-21T12:00:00', { zone: TZ });
  const ids = getImmaculateGridIdsToday({ now });
  assert.strictEqual(ids.baseball, '1084');
  assert.strictEqual(ids.basketball, '971');
  assert.strictEqual(ids.football, '976');
  assert.strictEqual(ids.footy, '949');
});

// Calendar Mar 22 00:04 PT is before 3am → same game date as Mar 21 midday.
run('getImmaculateGridIdsToday before 3am uses previous calendar day as game date', () => {
  const now = DateTime.fromISO('2026-03-22T00:04:00', { zone: TZ });
  const ids = getImmaculateGridIdsToday({ now });
  const idsMar21 = getImmaculateGridIdsToday({
    now: DateTime.fromISO('2026-03-21T12:00:00', { zone: TZ }),
  });
  assert.strictEqual(ids.baseball, idsMar21.baseball);
  assert.strictEqual(ids.footy, idsMar21.footy);
});

console.log('All puzzleDates tests passed.\n');
