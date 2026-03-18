#!/usr/bin/env node
'use strict';

/**
 * One-time fix: Remove mistaken Statpad Football game #25 entries (baseball was
 * submitted as football). Run from project root with the same LEADERBOARD_FILE
 * as the app (e.g. on Railway use the volume path).
 *
 * Usage:
 *   LEADERBOARD_FILE=data/leaderboard.json node scripts/fix-statpad-football-25.js
 * Optional: USER_ID=U0AJZA0BMEZ  (only remove this user from football #25; omit to remove all)
 */

const path = require('path');
const fs = require('fs');

const dataPath = process.env.LEADERBOARD_FILE || path.join(__dirname, '..', 'data', 'leaderboard.json');
const onlyUserId = process.env.USER_ID || null;

let data;
try {
  data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
} catch (err) {
  console.error('Failed to read', dataPath, err.message);
  process.exit(1);
}

const channels = data.channels || {};
let removed = 0;

Object.keys(channels).forEach((channelId) => {
  const ch = channels[channelId];
  if (!ch.statpadFootball || !ch.statpadFootball.perPuzzle) return;
  const perPuzzle = ch.statpadFootball.perPuzzle;
  const puzzle25 = perPuzzle['25'];
  if (!puzzle25 || !puzzle25.submissions) return;

  const subs = puzzle25.submissions;
  const toRemove = onlyUserId ? (subs[onlyUserId] ? [onlyUserId] : []) : Object.keys(subs);
  toRemove.forEach((userId) => {
    delete subs[userId];
    removed++;
    if (ch.statpadFootball.perUser && ch.statpadFootball.perUser[userId]) {
      delete ch.statpadFootball.perUser[userId].lastSubmissionDate;
    }
  });

  if (Object.keys(subs).length === 0) {
    delete perPuzzle['25'];
  }
});

try {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), 'utf8');
  console.log('Removed', removed, 'Statpad Football #25 submission(s). Saved to', dataPath);
} catch (err) {
  console.error('Failed to write', dataPath, err.message);
  process.exit(1);
}
