'use strict';

/**
 * Two “what day is it for puzzles?” clocks (both use America/Los_Angeles, DST-aware):
 *
 * 1) Midnight Pacific — Wordle, NYT Connections (Sports Edition)
 *    - Game day = calendar day in LA after local midnight.
 *    - Used by: getWordlePuzzleIdToday, getConnectionsPuzzleIdToday
 *
 * 2) 3:00 AM Pacific — Statpad, Immaculate Grid (all four)
 *    - Before 3am → still *yesterday’s* game day; from 3am → today’s game day.
 *    - Matches SR’s “new grid at 6am ET” in local Pacific terms.
 *    - Used by: getStatpadGameIdsToday, getImmaculateGridIdsToday
 *
 * Around midnight–3am Pacific, Wordle/Connections can be on calendar *day D* while Statpad/
 * Immaculate are still on game date *D−1* (until 3am). That is intentional, not a bug.
 */

const { DateTime } = require('luxon');

const TZ = 'America/Los_Angeles';

// Wordle numbering anchored so that 2026-03-07 is puzzle #1722.
const WORDLE_EPOCH = '2021-06-20';
/** Sports Edition numbering (puzzle #530 on 2026-03-07); distinct from main NYT Connections. */
const CONNECTIONS_EPOCH = '2024-09-24';
const STATPAD_BASEBALL_EPOCH = '2026-02-11';
const STATPAD_NFL_EPOCH = '2026-02-28';
const STATPAD_NBA_EPOCH = '2026-03-14';
// Immaculate: grid # = days since grid #1 + 1, using Pacific *game date* (3am PT rollover = when SR’s “6am ET” new grid goes live).
// Epochs tuned to match playable grid #s on sports-reference.com (baseball #1 ≈ Apr 3 2023; footy #1 = Aug 16 2023).
const IMMACULATE_BASEBALL_EPOCH = '2023-04-03';
const IMMACULATE_BASKETBALL_EPOCH = '2023-07-25';
const IMMACULATE_FOOTBALL_EPOCH = '2023-07-20';
const IMMACULATE_FOOTY_EPOCH = '2023-08-16';

/** @param {{ now?: import('luxon').DateTime }} opts */
function getMidnightPacificDate(opts = {}) {
  const now = opts.now ?? DateTime.now();
  return now.setZone(TZ).startOf('day');
}

/** @param {{ now?: import('luxon').DateTime }} opts */
function get3amPacificGameDate(opts = {}) {
  const now = (opts.now ?? DateTime.now()).setZone(TZ);
  const rollover = now.set({ hour: 3, minute: 0, second: 0, millisecond: 0 });
  const before3am = now < rollover;
  const gameDate = before3am ? now.minus({ days: 1 }) : now;
  return gameDate.startOf('day');
}

function daysSince(isoEpoch) {
  const epoch = DateTime.fromISO(isoEpoch, { zone: TZ }).startOf('day');
  return (dt) => Math.max(0, Math.floor(dt.diff(epoch, 'days').days));
}

/** @param {{ env?: NodeJS.ProcessEnv }} opts */
function puzzleOverride(key, opts = {}) {
  const env = opts.env ?? process.env;
  const raw = env[key];
  if (raw == null || String(raw).trim() === '') return null;
  return String(raw).trim();
}

/** @param {{ now?: import('luxon').DateTime, env?: NodeJS.ProcessEnv }} opts */
function getWordlePuzzleIdToday(opts = {}) {
  const override = puzzleOverride('PUZZLE_OVERRIDE_WORDLE', opts);
  if (override != null) return override;
  try {
    const day = getMidnightPacificDate(opts);
    const n = daysSince(WORDLE_EPOCH)(day) + 1;
    return String(n);
  } catch (err) {
    const fallback = puzzleOverride('PUZZLE_OVERRIDE_WORDLE', opts);
    return fallback != null ? fallback : '0';
  }
}

/** @param {{ now?: import('luxon').DateTime, env?: NodeJS.ProcessEnv }} opts */
function getConnectionsPuzzleIdToday(opts = {}) {
  const override = puzzleOverride('PUZZLE_OVERRIDE_CONNECTIONS', opts);
  if (override != null) return override;
  try {
    const day = getMidnightPacificDate(opts);
    const n = daysSince(CONNECTIONS_EPOCH)(day) + 1;
    return String(n);
  } catch (err) {
    const fallback = puzzleOverride('PUZZLE_OVERRIDE_CONNECTIONS', opts);
    return fallback != null ? fallback : '0';
  }
}

/** @param {{ now?: import('luxon').DateTime, env?: NodeJS.ProcessEnv }} opts */
function getStatpadGameIdsToday(opts = {}) {
  const overrideB = puzzleOverride('PUZZLE_OVERRIDE_STATPAD_BASEBALL', opts);
  const overrideF = puzzleOverride('PUZZLE_OVERRIDE_STATPAD_NFL', opts);
  const overrideN = puzzleOverride('PUZZLE_OVERRIDE_STATPAD_NBA', opts);
  if (overrideB != null && overrideF != null && overrideN != null) {
    return { baseball: overrideB, football: overrideF, nba: overrideN };
  }
  try {
    const day = get3amPacificGameDate(opts);
    const baseball = overrideB != null ? overrideB : String(daysSince(STATPAD_BASEBALL_EPOCH)(day) + 1);
    const football = overrideF != null ? overrideF : String(daysSince(STATPAD_NFL_EPOCH)(day) + 1);
    const nba = overrideN != null ? overrideN : String(daysSince(STATPAD_NBA_EPOCH)(day) + 1);
    return { baseball, football, nba };
  } catch (err) {
    return { baseball: overrideB ?? '0', football: overrideF ?? '0', nba: overrideN ?? '0' };
  }
}

/** @param {{ now?: import('luxon').DateTime, env?: NodeJS.ProcessEnv }} opts */
function getImmaculateGridIdsToday(opts = {}) {
  const o = {
    baseball: puzzleOverride('PUZZLE_OVERRIDE_IMMACULATE_BASEBALL', opts),
    basketball: puzzleOverride('PUZZLE_OVERRIDE_IMMACULATE_BASKETBALL', opts),
    football: puzzleOverride('PUZZLE_OVERRIDE_IMMACULATE_FOOTBALL', opts),
    footy: puzzleOverride('PUZZLE_OVERRIDE_IMMACULATE_FOOTY', opts),
  };
  const allOverridden = o.baseball != null && o.basketball != null && o.football != null && o.footy != null;
  if (allOverridden) return { baseball: o.baseball, basketball: o.basketball, football: o.football, footy: o.footy };
  try {
    const day = get3amPacificGameDate(opts);
    return {
      baseball: o.baseball ?? String(daysSince(IMMACULATE_BASEBALL_EPOCH)(day) + 1),
      basketball: o.basketball ?? String(daysSince(IMMACULATE_BASKETBALL_EPOCH)(day) + 1),
      football: o.football ?? String(daysSince(IMMACULATE_FOOTBALL_EPOCH)(day) + 1),
      footy: o.footy ?? String(daysSince(IMMACULATE_FOOTY_EPOCH)(day) + 1),
    };
  } catch (err) {
    return {
      baseball: o.baseball ?? '0',
      basketball: o.basketball ?? '0',
      football: o.football ?? '0',
      footy: o.footy ?? '0',
    };
  }
}

module.exports = {
  TZ,
  getMidnightPacificDate,
  get3amPacificGameDate,
  getWordlePuzzleIdToday,
  getConnectionsPuzzleIdToday,
  getStatpadGameIdsToday,
  getImmaculateGridIdsToday,
  daysSince,
};
