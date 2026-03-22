'use strict';

const assert = require('assert');
const { DateTime } = require('luxon');
const {
  getPuzzleFallbackDate,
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

// ---- Fallback date parsing ----
run('getPuzzleFallbackDate returns null when env empty', () => {
  assert.strictEqual(getPuzzleFallbackDate({ env: {} }), null);
  assert.strictEqual(getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: '' } }), null);
  assert.strictEqual(getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: '   ' } }), null);
});

run('getPuzzleFallbackDate returns null for invalid date', () => {
  assert.strictEqual(getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: 'not-a-date' } }), null);
  assert.strictEqual(getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: '2026-13-01' } }), null);
});

run('getPuzzleFallbackDate returns startOf day for valid YYYY-MM-DD', () => {
  const d = getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: '2026-03-10' } });
  assert(d != null);
  assert.strictEqual(d.toISODate(), '2026-03-10');
});

// ---- Midnight date: with fallback uses fallback; without uses now ----
run('getMidnightPacificDate uses fallback when set', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-15' };
  const day = getMidnightPacificDate({ env });
  assert.strictEqual(day.toISODate(), '2026-03-15');
});

run('getMidnightPacificDate uses now when no fallback', () => {
  const now = DateTime.fromISO('2026-03-10T14:00:00', { zone: TZ });
  const day = getMidnightPacificDate({ now, env: {} });
  assert.strictEqual(day.toISODate(), '2026-03-10');
});

// ---- 3am: with fallback, real time still applies ----
run('get3amPacificGameDate with fallback: before 3am → fallback - 1 day', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-10' };
  const now = DateTime.fromISO('2026-03-10T02:00:00', { zone: TZ });
  const day = get3amPacificGameDate({ now, env });
  assert.strictEqual(day.toISODate(), '2026-03-09');
});

run('get3amPacificGameDate with fallback: at 3am → fallback date', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-10' };
  const now = DateTime.fromISO('2026-03-10T03:00:00', { zone: TZ });
  const day = get3amPacificGameDate({ now, env });
  assert.strictEqual(day.toISODate(), '2026-03-10');
});

run('get3amPacificGameDate with fallback: after 3am → fallback date', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-10' };
  const now = DateTime.fromISO('2026-03-10T15:00:00', { zone: TZ });
  const day = get3amPacificGameDate({ now, env });
  assert.strictEqual(day.toISODate(), '2026-03-10');
});

run('get3amPacificGameDate without fallback: before 3am → yesterday', () => {
  const now = DateTime.fromISO('2026-03-10T01:00:00', { zone: TZ });
  const day = get3amPacificGameDate({ now, env: {} });
  assert.strictEqual(day.toISODate(), '2026-03-09');
});

run('get3amPacificGameDate without fallback: after 3am → today', () => {
  const now = DateTime.fromISO('2026-03-10T12:00:00', { zone: TZ });
  const day = get3amPacificGameDate({ now, env: {} });
  assert.strictEqual(day.toISODate(), '2026-03-10');
});

// ---- Wordle: epoch 2021-06-19, midnight boundary ----
run('getWordlePuzzleIdToday with fallback date 2026-03-07 gives id from epoch', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-07' };
  const now = DateTime.fromISO('2026-03-07T10:00:00', { zone: TZ });
  const id = getWordlePuzzleIdToday({ now, env });
  assert.ok(Number(id) >= 1720 && Number(id) <= 1730, 'Wordle id in expected range for March 2026');
});

run('getWordlePuzzleIdToday respects PUZZLE_OVERRIDE_WORDLE', () => {
  const env = { PUZZLE_OVERRIDE_WORDLE: '9999' };
  const id = getWordlePuzzleIdToday({ env });
  assert.strictEqual(id, '9999');
});

// ---- Connections: epoch 2023-06-12 ----
run('getConnectionsPuzzleIdToday with fallback date 2026-03-07', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-07' };
  const now = DateTime.fromISO('2026-03-07T10:00:00', { zone: TZ });
  const id = getConnectionsPuzzleIdToday({ now, env });
  assert.strictEqual(id, '530'); // Sports Edition puzzle #530 on 2026-03-07
});

// ---- Statpad: 3am boundary ----
run('getStatpadGameIdsToday with fallback at 4am uses fallback date', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-07' };
  const now = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const ids = getStatpadGameIdsToday({ now, env });
  const dayAfter = getStatpadGameIdsToday({ now: DateTime.fromISO('2026-03-08T04:00:00', { zone: TZ }), env: { PUZZLE_FALLBACK_DATE: '2026-03-08' } });
  assert.strictEqual(Number(dayAfter.baseball), Number(ids.baseball) + 1);
  assert.strictEqual(Number(dayAfter.football), Number(ids.football) + 1);
});

run('getStatpadGameIdsToday with fallback at 2am uses previous day (3am logic)', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-07' };
  const now4am = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const now2am = DateTime.fromISO('2026-03-07T02:00:00', { zone: TZ });
  const ids4am = getStatpadGameIdsToday({ now: now4am, env });
  const ids2am = getStatpadGameIdsToday({ now: now2am, env });
  assert.strictEqual(Number(ids2am.baseball), Number(ids4am.baseball) - 1, 'before 3am = yesterday');
  assert.strictEqual(Number(ids2am.football), Number(ids4am.football) - 1);
});

// ---- Immaculate: 3am boundary ----
run('getImmaculateGridIdsToday with fallback at 4am returns all four sports with ascending ids', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-07' };
  const now = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const ids = getImmaculateGridIdsToday({ now, env });
  assert.ok(Number(ids.baseball) > 1000);
  assert.ok(Number(ids.basketball) > 900);
  assert.ok(Number(ids.football) > 900);
  assert.ok(Number(ids.footy) > 900);
});

run('getImmaculateGridIdsToday with fallback at 2am uses previous day (3am logic)', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-07' };
  const now4am = DateTime.fromISO('2026-03-07T04:00:00', { zone: TZ });
  const now2am = DateTime.fromISO('2026-03-07T02:00:00', { zone: TZ });
  const ids4am = getImmaculateGridIdsToday({ now: now4am, env });
  const ids2am = getImmaculateGridIdsToday({ now: now2am, env });
  assert.strictEqual(Number(ids2am.baseball), Number(ids4am.baseball) - 1);
  assert.strictEqual(Number(ids2am.footy), Number(ids4am.footy) - 1);
});

// Pinned grid #s for Pacific game date 2026-03-21 (e.g. Sun Mar 22 12:04am PT = before 3am → still game date Mar 21).
run('getImmaculateGridIdsToday matches SR grid numbers for game date 2026-03-21', () => {
  const env = { PUZZLE_FALLBACK_DATE: '2026-03-21' };
  const now = DateTime.fromISO('2026-03-21T12:00:00', { zone: TZ });
  const ids = getImmaculateGridIdsToday({ now, env });
  assert.strictEqual(ids.baseball, '1084');
  assert.strictEqual(ids.basketball, '971');
  assert.strictEqual(ids.football, '976');
  assert.strictEqual(ids.footy, '949');
});

run('getImmaculateGridIdsToday before 3am uses previous calendar day as game date', () => {
  const now = DateTime.fromISO('2026-03-22T00:04:00', { zone: TZ });
  const ids = getImmaculateGridIdsToday({ now });
  const idsMar21 = getImmaculateGridIdsToday({
    now: DateTime.fromISO('2026-03-21T12:00:00', { zone: TZ }),
  });
  assert.strictEqual(ids.baseball, idsMar21.baseball);
  assert.strictEqual(ids.footy, idsMar21.footy);
});

// ---- Format: YYYY-MM-DD is the only supported format ----
run('PUZZLE_FALLBACK_DATE accepts YYYY-MM-DD', () => {
  const d = getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: '2026-12-25' } });
  assert(d != null);
  assert.strictEqual(d.toISODate(), '2026-12-25');
});

run('PUZZLE_FALLBACK_DATE with leading/trailing space trimmed', () => {
  const d = getPuzzleFallbackDate({ env: { PUZZLE_FALLBACK_DATE: '  2026-03-15  ' } });
  assert(d != null);
  assert.strictEqual(d.toISODate(), '2026-03-15');
});

console.log('All puzzleDates tests passed.\n');
