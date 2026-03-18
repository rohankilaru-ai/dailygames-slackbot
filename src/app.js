require('dotenv').config();
const { App } = require('@slack/bolt');
const cron = require('node-cron');
const { DateTime } = require('luxon');
const fs = require('fs');
const path = require('path');

process.on('uncaughtException', (err) => {
  if (err?.message && err.message.includes('server explicit disconnect')) {
    console.warn('Ignoring Slack Socket Mode "server explicit disconnect" (Slack will reconnect).');
    return;
  }
  console.error('Uncaught exception:', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  const msg = reason && reason.message ? reason.message : String(reason);
  if (msg.includes && msg.includes('server explicit disconnect')) {
    console.warn('Ignoring Slack Socket Mode "server explicit disconnect" (unhandledRejection).');
    return;
  }
  console.error('Unhandled rejection:', msg);
});

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: true,
  appToken: process.env.SLACK_APP_TOKEN,
});

/** Optional. One channel ID or comma-separated list (e.g. C123,C456). Auto-register also happens on member_joined_channel. */
function getDailyChannelIdsFromEnv() {
  try {
    const raw = process.env.DAILY_GAMES_CHANNEL_ID;
    if (raw == null || raw === '') return [];
    return String(raw).split(',').map((id) => id.trim()).filter(Boolean);
  } catch (_) {
    return [];
  }
}
const DAILY_GAMES_CHANNEL_IDS = getDailyChannelIdsFromEnv();

const {
  getWordlePuzzleIdToday,
  getConnectionsPuzzleIdToday,
  getStatpadGameIdsToday,
  getImmaculateGridIdsToday,
} = require('./puzzleDates');

/** Safety: return { allowed: false, message } if parsed puzzle/grid is not today's (prevents past puzzles passed as today). */
function ensurePuzzleIsFromToday(parsed) {
  const todayWordle = getWordlePuzzleIdToday();
  const todayConn = getConnectionsPuzzleIdToday();
  const todayStatpad = getStatpadGameIdsToday();
  const todayImm = getImmaculateGridIdsToday();

  if (parsed.game === 'wordle') {
    if (parsed.puzzleId !== todayWordle) {
      return { allowed: false, message: `That doesn't look like today's Wordle. Today's is #${todayWordle} (Pacific).` };
    }
  } else if (parsed.game === 'connections') {
    if (parsed.puzzleId === 'unknown') return { allowed: true };
    if (parsed.puzzleId !== todayConn) {
      return { allowed: false, message: `That doesn't look like today's Sports Connections. Today's is puzzle #${todayConn} (Pacific).` };
    }
  } else if (parsed.game === 'statpadBaseball') {
    if (parsed.puzzleId !== todayStatpad.baseball) {
      return { allowed: false, message: `That doesn't look like today's Statpad Baseball. Today's is game #${todayStatpad.baseball} (Pacific).` };
    }
  } else if (parsed.game === 'statpadFootball') {
    if (parsed.puzzleId !== todayStatpad.football) {
      return { allowed: false, message: `That doesn't look like today's Statpad NFL. Today's is game #${todayStatpad.football} (Pacific).` };
    }
  } else if (parsed.game === 'statpadNba') {
    if (parsed.puzzleId !== todayStatpad.nba) {
      return { allowed: false, message: `That doesn't look like today's Statpad NBA. Today's is game #${todayStatpad.nba} (Pacific).` };
    }
  } else if (parsed.game === 'immaculateBaseball') {
    if (parsed.gridId !== todayImm.baseball) {
      return { allowed: false, message: `That doesn't look like today's Immaculate Baseball. Today's is grid #${todayImm.baseball} (Pacific).` };
    }
  } else if (parsed.game === 'immaculateBasketball') {
    if (parsed.gridId !== todayImm.basketball) {
      return { allowed: false, message: `That doesn't look like today's Immaculate Men's Basketball. Today's is grid #${todayImm.basketball} (Pacific).` };
    }
  } else if (parsed.game === 'immaculateFootball') {
    if (parsed.gridId !== todayImm.football) {
      return { allowed: false, message: `That doesn't look like today's Immaculate Football. Today's is grid #${todayImm.football} (Pacific).` };
    }
  } else if (parsed.game === 'immaculateFooty') {
    if (parsed.gridId !== todayImm.footy) {
      return { allowed: false, message: `That doesn't look like today's Immaculate Footy. Today's is grid #${todayImm.footy} (Pacific).` };
    }
  }
  return { allowed: true };
}

const DATA_FILE =
  process.env.LEADERBOARD_FILE ||
  path.join(__dirname, '..', 'data', 'leaderboard.json');

function emptyChannelData() {
  return {
    wordle: { perPuzzle: {}, perUser: {} },
    connections: { perPuzzle: {}, perUser: {} },
    statpadBaseball: { perPuzzle: {}, perUser: {} },
    statpadFootball: { perPuzzle: {}, perUser: {} },
    statpadNba: { perPuzzle: {}, perUser: {} },
    immaculateBaseball: { perGrid: {}, perUser: {} },
    immaculateBasketball: { perGrid: {}, perUser: {} },
    immaculateFootball: { perGrid: {}, perUser: {} },
    immaculateFooty: { perGrid: {}, perUser: {} },
  };
}

function loadData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      typeof parsed.channels === 'object' &&
      parsed.channels !== null &&
      !Array.isArray(parsed.channels) &&
      Array.isArray(parsed.dailyChannels)
    ) {
      return parsed;
    }
    const migrated = {
      channels: {},
      dailyChannels: [],
    };
    const legacy = emptyChannelData();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (parsed.wordle) legacy.wordle = parsed.wordle;
      if (parsed.connections) legacy.connections = parsed.connections;
      if (parsed.statpadBaseball) legacy.statpadBaseball = parsed.statpadBaseball;
      if (parsed.statpadFootball) legacy.statpadFootball = parsed.statpadFootball;
      if (parsed.statpadNba) legacy.statpadNba = parsed.statpadNba;
      if (parsed.immaculateBaseball) legacy.immaculateBaseball = parsed.immaculateBaseball;
      if (parsed.immaculateBasketball) legacy.immaculateBasketball = parsed.immaculateBasketball;
      if (parsed.immaculateFootball) legacy.immaculateFootball = parsed.immaculateFootball;
      if (parsed.immaculateFooty) legacy.immaculateFooty = parsed.immaculateFooty;
    }
    const targetId = DAILY_GAMES_CHANNEL_IDS[0] || '__legacy__';
    migrated.channels[targetId] = legacy;
    DAILY_GAMES_CHANNEL_IDS.forEach((id) => {
      if (!migrated.dailyChannels.includes(id)) migrated.dailyChannels.push(id);
    });
    return migrated;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('loadData failed:', err?.message || err);
    }
    return {
      channels: {},
      dailyChannels: [],
    };
  }
}

function getChannelData(channelId) {
  if (channelId == null || channelId === '') return null;
  if (!data.channels) data.channels = {};
  if (!data.channels[channelId]) {
    data.channels[channelId] = emptyChannelData();
  }
  return data.channels[channelId];
}

const BACKUP_DIR = path.join(path.dirname(DATA_FILE), 'backups');
const MAX_BACKUPS = 20;

function createBackup() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `leaderboard-${timestamp}.json`);
    fs.copyFileSync(DATA_FILE, backupFile);
    
    // Rotate old backups - keep only MAX_BACKUPS
    const backups = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('leaderboard-') && f.endsWith('.json'))
      .sort()
      .reverse();
    if (backups.length > MAX_BACKUPS) {
      backups.slice(MAX_BACKUPS).forEach(old => {
        fs.unlinkSync(path.join(BACKUP_DIR, old));
      });
    }
  } catch (err) {
    console.error('createBackup failed:', err?.message || err);
  }
}

function listBackups() {
  try {
    if (!fs.existsSync(BACKUP_DIR)) return [];
    return fs.readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith('leaderboard-') && f.endsWith('.json'))
      .sort()
      .reverse();
  } catch (err) {
    console.error('listBackups failed:', err?.message || err);
    return [];
  }
}

function restoreBackup(backupName) {
  try {
    const backupPath = path.join(BACKUP_DIR, backupName);
    if (!fs.existsSync(backupPath)) return { error: 'BACKUP_NOT_FOUND' };
    
    // Create a backup of current data before restoring
    createBackup();
    
    // Restore
    fs.copyFileSync(backupPath, DATA_FILE);
    return { success: true };
  } catch (err) {
    console.error('restoreBackup failed:', err?.message || err);
    return { error: err?.message || 'RESTORE_FAILED' };
  }
}

function saveData(payload) {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    // Create backup before saving new data
    createBackup();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('saveData failed:', err?.message || err);
    return false;
  }
}

let data = loadData();

/** One-time: remove mistaken Statpad Football game #25 entries (baseball was logged as football). */
function removeStatpadFootballPuzzle25(payload) {
  if (!payload || !payload.channels) return false;
  let changed = false;
  Object.keys(payload.channels).forEach((channelId) => {
    const ch = payload.channels[channelId];
    if (!ch?.statpadFootball?.perPuzzle) return;
    const puzzle25 = ch.statpadFootball.perPuzzle['25'];
    if (!puzzle25?.submissions) return;
    const userIds = Object.keys(puzzle25.submissions);
    userIds.forEach((userId) => {
      delete puzzle25.submissions[userId];
      changed = true;
      if (ch.statpadFootball.perUser?.[userId]) {
        delete ch.statpadFootball.perUser[userId].lastSubmissionDate;
      }
    });
    if (Object.keys(puzzle25.submissions).length === 0) {
      delete ch.statpadFootball.perPuzzle['25'];
    }
  });
  return changed;
}

/** One-time: fix Kian's Statpad Baseball #36 entry (percentile was 0, should be 70.9). */
function fixKianStatpadBaseball36(payload) {
  if (!payload || !payload.channels) return false;
  const KIAN_USER_ID = 'U05SYSNPJ1E';
  const PUZZLE_ID = '36';
  const CORRECT_PERCENTILE = 70.9;
  const CORRECT_GUESSES = 7;
  
  let changed = false;
  Object.keys(payload.channels).forEach((channelId) => {
    const ch = payload.channels[channelId];
    const puzzle36 = ch?.statpadBaseball?.perPuzzle?.[PUZZLE_ID];
    if (!puzzle36?.submissions?.[KIAN_USER_ID]) return;
    
    const sub = puzzle36.submissions[KIAN_USER_ID];
    if (sub.percentile !== CORRECT_PERCENTILE || sub.guesses !== CORRECT_GUESSES) {
      puzzle36.submissions[KIAN_USER_ID] = {
        ...sub,
        percentile: CORRECT_PERCENTILE,
        guesses: CORRECT_GUESSES,
      };
      changed = true;
    }
  });
  return changed;
}

try {
  if (removeStatpadFootballPuzzle25(data)) {
    saveData(data);
    console.log('Migrated: removed mistaken Statpad Football #25 entries.');
  }
  if (fixKianStatpadBaseball36(data)) {
    saveData(data);
    console.log('Migrated: fixed Kian Statpad Baseball #36 (percentile 0 -> 70.9).');
  }
  if (data.channels && data.dailyChannels && !data.dailyChannels.length && DAILY_GAMES_CHANNEL_IDS.length) {
    DAILY_GAMES_CHANNEL_IDS.forEach((channelId) => {
      if (!data.channels[channelId]) data.channels[channelId] = emptyChannelData();
      if (!data.dailyChannels.includes(channelId)) data.dailyChannels.push(channelId);
    });
    saveData(data);
  }
  if (process.env.PUZZLE_FALLBACK_DATE) {
    console.warn(
      `Puzzle date is pinned to PUZZLE_FALLBACK_DATE=${process.env.PUZZLE_FALLBACK_DATE}. ` +
      'Clear this variable in Railway to use the real current date so Statpad/Connections/Immaculate accept today\'s puzzles.',
    );
  }
} catch (err) {
  console.error('Startup init failed:', err?.message || err);
}

function stripMentions(text) {
  if (text == null || typeof text !== 'string') return '';
  return text.replace(/<@[^>]+>/g, '').trim();
}

/** Get plain text from Slack event.blocks as fallback when event.text is truncated (e.g. link unfurl). */
function getTextFromBlocks(blocks) {
  if (!blocks || !Array.isArray(blocks)) return '';
  const parts = [];
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.text && typeof block.text === 'object' && block.text.text) {
      parts.push(block.text.text);
    }
    if (block.elements && Array.isArray(block.elements)) {
      for (const el of block.elements) {
        if (el && el.text && typeof el.text === 'object' && el.text.text) parts.push(el.text.text);
      }
    }
  }
  return parts.join('\n');
}

async function sendEphemeral(client, event, text) {
  if (!event || !event.channel || !event.user) return;
  const msg = (text && String(text).trim()) ? String(text).trim() : ' ';
  try {
    await client.chat.postEphemeral({
      channel: event.channel,
      user: event.user,
      text: msg,
    });
  } catch (err) {
    console.error('sendEphemeral failed:', err?.message || err);
  }
}

/**
 * Reply in-thread or as ephemeral. In the else branch we must call sendEphemeral
 * only — never call replyToUser from here (would cause infinite recursion).
 */
/** Replace <@USER_ID> with display names so leaderboards don't ping. */
async function replaceMentionPingsWithNames(client, text) {
  if (!client || !text || typeof text !== 'string') return text;
  const ids = [...text.matchAll(/<@(U[A-Z0-9]+)>/g)].map((m) => m[1]);
  if (!ids.length) return text;
  const uniq = [...new Set(ids)];
  const nameMap = {};
  await Promise.all(
    uniq.map(async (userId) => {
      try {
        const r = await client.users.info({ user: userId });
        const u = r?.user;
        const name = u?.profile?.display_name || u?.real_name || u?.name || 'User';
        nameMap[userId] = name;
      } catch (_) {
        nameMap[userId] = 'User';
      }
    }),
  );
  return text.replace(/<@(U[A-Z0-9]+)>/g, (_, id) => nameMap[id] ?? 'User');
}

/** Same as replyToUser but replaces <@USER_ID> with display names so leaderboards don't ping. */
async function replyToUserLeaderboard(client, event, text) {
  const noPing = await replaceMentionPingsWithNames(client, text);
  await replyToUser(client, event, noPing);
}

async function replyToUser(client, event, text) {
  if (!event || !event.channel || !event.user) return;
  const msg = (text != null && String(text).trim()) ? String(text).trim() : ' ';
  try {
    if (event.thread_ts) {
      await client.chat.postMessage({
        channel: event.channel,
        thread_ts: event.thread_ts,
        text: msg,
      });
    } else {
      await sendEphemeral(client, event, msg);
    }
  } catch (err) {
    console.error('replyToUser failed:', err?.message || err);
  }
}

function getTodayPT() {
  return DateTime.now().setZone('America/Los_Angeles').toFormat('yyyy-LL-dd');
}

async function findResultInThread(event, client) {
  const rootTs = event.thread_ts || event.ts;
  if (!rootTs || !event.channel) return null;

  let resp;
  try {
    resp = await client.conversations.replies({
      channel: event.channel,
      ts: rootTs,
      limit: 50,
    });
  } catch (err) {
    console.error('findResultInThread conversations.replies failed:', err?.message || err);
    return null;
  }

  const messages = resp.messages || [];
  const currentTs = event.ts;
  const userId = event.user;
  if (!userId) return null;

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (!m || !m.text) continue;
    if (m.ts === currentTs) continue;
    if (parseFloat(m.ts) >= parseFloat(currentTs)) continue;
    if (m.user !== userId) continue;

    const cleaned = stripMentions(m.text);
    const parsed = parseGameResult(cleaned);
    if (parsed) {
      return parsed;
    }
  }

  return null;
}

function parseGameResult(text) {
  if (text == null || typeof text !== 'string') return null;
  text = text.trim();
  if (!text) return null;

  // Wordle
  const wordleMatch = text.match(/Wordle\s+([\d,]+)\s+([1-6X])\/6/i);
  if (wordleMatch) {
    const puzzleId = wordleMatch[1].replace(/,/g, '');
    const scoreToken = wordleMatch[2];
    const solved = scoreToken !== 'X';
    const attempts = solved ? parseInt(scoreToken, 10) : null;
    return {
      game: 'wordle',
      puzzleId,
      solved,
      attempts,
    };
  }

  // Sports Connections
  if (/Connections:\s*Sports Edition/i.test(text)) {
    const fail = /tough one! can you solve it\?/i.test(text);
    let puzzleId = null;
    const puzzleMatch = text.match(/puzzle\s*#\s*(\d+)/i);
    if (puzzleMatch) {
      puzzleId = puzzleMatch[1];
    } else if (fail) {
      // Failed shares often don't include a puzzle number; use sentinel so we can still record the attempt
      puzzleId = 'unknown';
    } else {
      return null;
    }
    const timeMatch = text.match(/^Time:\s*(\d+):(\d{2})(?::(\d{2}))?/im);
    let timeSeconds = null;
    let hasTimer = false;
    if (timeMatch) {
      hasTimer = true;
      const hasHours = Boolean(timeMatch[3]);
      let hours = 0;
      let minutes = 0;
      let seconds = 0;
      if (hasHours) {
        hours = parseInt(timeMatch[1], 10);
        minutes = parseInt(timeMatch[2], 10);
        seconds = parseInt(timeMatch[3], 10);
      } else {
        minutes = parseInt(timeMatch[1], 10);
        seconds = parseInt(timeMatch[2], 10);
      }
      timeSeconds = hours * 3600 + minutes * 60 + seconds;
    }
    return {
      game: 'connections',
      puzzleId,
      solved: !fail,
      timeSeconds,
      hasTimer,
    };
  }

  // Statpad (baseball, football/NFL, or NBA)
  if (/StatpadGame\s*#\s*\d+/i.test(text)) {
    const puzzleMatch = text.match(/StatpadGame\s*#\s*(\d+)/i);
    const puzzleId = puzzleMatch ? puzzleMatch[1] : null;
    const percentileMatch = text.match(/Percentile:\s*([\d.]+)\s*%?/i);
    const percentile = percentileMatch ? parseFloat(percentileMatch[1]) : null;
    const guessesMatch = text.match(/Guesses:\s*(\d+)/i);
    const guesses = guessesMatch ? parseInt(guessesMatch[1], 10) : null;
    const gameIds = getStatpadGameIdsToday();
    const hasBaseballEmoji = /⚾|:baseball:/i.test(text);
    const hasFootballEmoji = /🏈|:football:/i.test(text);
    const hasBasketballEmoji = /🏀|:basketball:/i.test(text);
    const hasTotalScore = /Total Score:/i.test(text);
    const hasNFLHint = /statpadgame\.com\/NFL/i.test(text) || /\bNFL\b/i.test(text);
    const hasNBAHint = /statpadgame\.com\/NBA/i.test(text) || /\bNBA\b/i.test(text) || /TrpDbl/i.test(text);
    const hasBaseballHint = /\bBA\b/i.test(text) || /\bSV\b/i.test(text);

    const pickStatpadGame = (preferBaseball, preferFootball, preferNba) => {
      if (preferNba) {
        const totalMatch = text.match(/Total Score:\s*(\d+)/i);
        const totalScore = totalMatch ? parseInt(totalMatch[1], 10) : null;
        return { game: 'statpadNba', puzzleId, totalScore, percentile, guesses };
      }
      if (preferBaseball) {
        if (/Average Score:/i.test(text)) {
          const avgMatch = text.match(/Average Score:\s*([.\d]+)[\s\S]*?BA/i);
          return {
            game: 'statpadBaseball',
            puzzleId,
            avg: avgMatch ? parseFloat(avgMatch[1]) : null,
            percentile,
            guesses,
          };
        }
        return { game: 'statpadBaseball', puzzleId, avg: null, percentile, guesses };
      }
      if (preferFootball) {
        const totalMatch = text.match(/Total Score:\s*(\d+)/i);
        const totalScore = totalMatch ? parseInt(totalMatch[1], 10) : null;
        return { game: 'statpadFootball', puzzleId, totalScore, percentile, guesses };
      }
      return null;
    };

    // 1) Match by today's game number
    if (puzzleId != null) {
      if (puzzleId === gameIds.nba) {
        const out = pickStatpadGame(false, false, true);
        if (out) return out;
      }
      if (puzzleId === gameIds.baseball) {
        const out = pickStatpadGame(true, false, false);
        if (out) return out;
      }
      if (puzzleId === gameIds.football) {
        const out = pickStatpadGame(false, true, false);
        if (out) return out;
      }
    }

    // 2) Classify by emoji (basketball 🏀/:basketball: vs baseball ⚾/:baseball: vs football 🏈/:football:)
    if (hasBasketballEmoji && !hasBaseballEmoji && !hasFootballEmoji) {
      const out = pickStatpadGame(false, false, true);
      if (out) return out;
    }
    if (hasBaseballEmoji && !hasFootballEmoji && !hasBasketballEmoji) {
      const out = pickStatpadGame(true, false, false);
      if (out) return out;
    }
    if (hasFootballEmoji && !hasBaseballEmoji && !hasBasketballEmoji) {
      const out = pickStatpadGame(false, true, false);
      if (out) return out;
    }

    // 3) Fallback: URL hints, stats, etc.
    if (hasNBAHint) {
      const totalMatch = text.match(/Total Score:\s*(\d+)/i);
      const totalScore = totalMatch ? parseInt(totalMatch[1], 10) : null;
      return { game: 'statpadNba', puzzleId, totalScore, percentile, guesses };
    }

    if (/Average Score:/i.test(text)) {
      const avgMatch = text.match(/Average Score:\s*([.\d]+)[\s\S]*?BA/i);
      const avg = avgMatch ? parseFloat(avgMatch[1]) : null;
      return { game: 'statpadBaseball', puzzleId, avg, percentile, guesses };
    }

    if (hasTotalScore) {
      const totalMatch = text.match(/Total Score:\s*(\d+)/i);
      const totalScore = totalMatch ? parseInt(totalMatch[1], 10) : null;
      if (hasBaseballHint) {
        return { game: 'statpadBaseball', puzzleId, avg: null, percentile, guesses };
      }
      if (hasNFLHint) {
        return { game: 'statpadFootball', puzzleId, totalScore, percentile, guesses };
      }
      return { game: 'statpadFootball', puzzleId, totalScore, percentile, guesses };
    }

    if (puzzleId != null) {
      if (hasNFLHint) return { game: 'statpadFootball', puzzleId, totalScore: null, percentile, guesses };
      return { game: 'statpadBaseball', puzzleId, avg: null, percentile, guesses };
    }
  }

  // Immaculate Grid / Footy (4 variants: Baseball, Basketball, Football, Footy)
  if (/Immaculate\s+Grid/i.test(text) || /Immaculate\s+Footy/i.test(text)) {
    const gridMatch = text.match(
      /(Immaculate\s+Grid(?:\s*\(Men's\))?|Immaculate\s+Footy)\s+(\d+)\s+([0-9X])\/9/i,
    );
    const rarityMatch = text.match(/Rarity:\s*([0-9.]+)/i);
    const rarity = rarityMatch ? parseFloat(rarityMatch[1]) : null;

    if (!gridMatch) {
      return null;
    }

    const label = gridMatch[1];
    const gridId = gridMatch[2];
    const guessesToken = gridMatch[3];
    const solved = guessesToken !== 'X';
    const guesses = guessesToken === 'X' ? null : parseInt(guessesToken, 10);

    let gameKey = 'immaculateBaseball';
    const gridIds = getImmaculateGridIdsToday();
    const matches = [];
    if (gridId === gridIds.baseball) matches.push('immaculateBaseball');
    if (gridId === gridIds.basketball) matches.push('immaculateBasketball');
    if (gridId === gridIds.football) matches.push('immaculateFootball');
    if (gridId === gridIds.footy) matches.push('immaculateFooty');
    if (matches.length === 1) {
      gameKey = matches[0];
    } else {
      const lower = text.toLowerCase();
      if (/immaculate\s+footy/i.test(text) || lower.includes('immaculate footy')) {
        gameKey = 'immaculateFooty';
      } else if (/Immaculate\s+Grid\s*\(Men's\)/i.test(label) || lower.includes('basketball/mens')) {
        gameKey = 'immaculateBasketball';
      } else if (lower.includes('immaculate grid') && (lower.includes('football') || lower.includes('nfl'))) {
        gameKey = 'immaculateFootball';
      } else if (lower.includes(':football:') || lower.includes('immaculate-grid/football')) {
        gameKey = 'immaculateFootball';
      } else if (lower.includes(':basketball:')) {
        gameKey = 'immaculateBasketball';
      } else if (lower.includes(':baseball:')) {
        gameKey = 'immaculateBaseball';
      }
    }

    return {
      game: gameKey,
      gridId,
      rarity,
      guesses,
      solved,
    };
  }

  return null;
}

function recordWordleResult(channelId, userId, info) {
  const { puzzleId, solved, attempts } = info;
  if (!puzzleId) return { error: 'NO_PUZZLE' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.wordle) ch.wordle = { perPuzzle: {}, perUser: {} };
  if (!ch.wordle.perUser) ch.wordle.perUser = {};
  if (!ch.wordle.perPuzzle) ch.wordle.perPuzzle = {};
  const today = getTodayPT();
  const perUser = ch.wordle.perUser[userId] || { solvedCount: 0 };
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perPuzzle = ch.wordle.perPuzzle[puzzleId] || { submissions: {} };
  if (perPuzzle.submissions[userId]) {
    ch.wordle.perPuzzle[puzzleId] = perPuzzle;
    return { alreadySubmitted: true };
  }

  perPuzzle.submissions[userId] = { solved, attempts: attempts || null };
  ch.wordle.perPuzzle[puzzleId] = perPuzzle;
  if (solved) perUser.solvedCount += 1;
  perUser.lastSubmissionDate = today;
  ch.wordle.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved };
}

function recordConnectionsResult(channelId, userId, info) {
  const { puzzleId, solved, timeSeconds, hasTimer } = info;
  if (!puzzleId) return { error: 'NO_PUZZLE' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.connections) ch.connections = { perPuzzle: {}, perUser: {} };
  if (!ch.connections.perUser) ch.connections.perUser = {};
  if (!ch.connections.perPuzzle) ch.connections.perPuzzle = {};
  const today = getTodayPT();
  const perUser = ch.connections.perUser[userId] || { solvedCount: 0 };
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perPuzzle = ch.connections.perPuzzle[puzzleId] || { submissions: {} };
  if (perPuzzle.submissions[userId]) {
    ch.connections.perPuzzle[puzzleId] = perPuzzle;
    return { alreadySubmitted: true };
  }

  perPuzzle.submissions[userId] = {
    solved,
    timeSeconds: hasTimer ? timeSeconds : null,
    hasTimer: Boolean(hasTimer),
  };
  ch.connections.perPuzzle[puzzleId] = perPuzzle;
  if (solved) perUser.solvedCount += 1;
  perUser.lastSubmissionDate = today;
  ch.connections.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved, hasTimer: Boolean(hasTimer) };
}

function recordStatpadBaseballResult(channelId, userId, info) {
  const { puzzleId, avg, percentile, guesses } = info;
  if (!puzzleId) return { error: 'NO_PUZZLE' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.statpadBaseball) ch.statpadBaseball = { perPuzzle: {}, perUser: {} };
  if (!ch.statpadBaseball.perUser) ch.statpadBaseball.perUser = {};
  if (!ch.statpadBaseball.perPuzzle) ch.statpadBaseball.perPuzzle = {};
  const today = getTodayPT();
  const perUser = ch.statpadBaseball.perUser[userId] || {};
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perPuzzle = ch.statpadBaseball.perPuzzle[puzzleId] || { submissions: {} };
  if (perPuzzle.submissions[userId]) {
    ch.statpadBaseball.perPuzzle[puzzleId] = perPuzzle;
    return { alreadySubmitted: true };
  }

  perPuzzle.submissions[userId] = { avg, percentile, guesses: guesses || null };
  ch.statpadBaseball.perPuzzle[puzzleId] = perPuzzle;
  perUser.lastSubmissionDate = today;
  ch.statpadBaseball.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false };
}

function recordStatpadFootballResult(channelId, userId, info) {
  const { puzzleId, totalScore, percentile, guesses } = info;
  if (!puzzleId) return { error: 'NO_PUZZLE' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.statpadFootball) ch.statpadFootball = { perPuzzle: {}, perUser: {} };
  if (!ch.statpadFootball.perUser) ch.statpadFootball.perUser = {};
  if (!ch.statpadFootball.perPuzzle) ch.statpadFootball.perPuzzle = {};
  const today = getTodayPT();
  const perUser = ch.statpadFootball.perUser[userId] || {};
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perPuzzle = ch.statpadFootball.perPuzzle[puzzleId] || { submissions: {} };
  if (perPuzzle.submissions[userId]) {
    ch.statpadFootball.perPuzzle[puzzleId] = perPuzzle;
    return { alreadySubmitted: true };
  }

  perPuzzle.submissions[userId] = { totalScore, percentile, guesses: guesses || null };
  ch.statpadFootball.perPuzzle[puzzleId] = perPuzzle;
  perUser.lastSubmissionDate = today;
  ch.statpadFootball.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false };
}

function recordStatpadNbaResult(channelId, userId, info) {
  const { puzzleId, totalScore, percentile, guesses } = info;
  if (!puzzleId) return { error: 'NO_PUZZLE' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.statpadNba) ch.statpadNba = { perPuzzle: {}, perUser: {} };
  if (!ch.statpadNba.perUser) ch.statpadNba.perUser = {};
  if (!ch.statpadNba.perPuzzle) ch.statpadNba.perPuzzle = {};
  const today = getTodayPT();
  const perUser = ch.statpadNba.perUser[userId] || {};
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perPuzzle = ch.statpadNba.perPuzzle[puzzleId] || { submissions: {} };
  if (perPuzzle.submissions[userId]) {
    ch.statpadNba.perPuzzle[puzzleId] = perPuzzle;
    return { alreadySubmitted: true };
  }

  perPuzzle.submissions[userId] = { totalScore, percentile, guesses: guesses || null };
  ch.statpadNba.perPuzzle[puzzleId] = perPuzzle;
  perUser.lastSubmissionDate = today;
  ch.statpadNba.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false };
}

function recordImmaculateBaseballResult(channelId, userId, info) {
  const { gridId, rarity, guesses, solved } = info;
  if (!gridId) return { error: 'NO_GRID' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.immaculateBaseball) ch.immaculateBaseball = { perGrid: {}, perUser: {} };
  if (!ch.immaculateBaseball.perUser) ch.immaculateBaseball.perUser = {};
  if (!ch.immaculateBaseball.perGrid) ch.immaculateBaseball.perGrid = {};
  const today = getTodayPT();
  const perUser = ch.immaculateBaseball.perUser[userId] || { solvedCount: 0 };
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perGrid = ch.immaculateBaseball.perGrid[gridId] || { submissions: {} };
  if (perGrid.submissions[userId]) {
    ch.immaculateBaseball.perGrid[gridId] = perGrid;
    return { alreadySubmitted: true };
  }

  perGrid.submissions[userId] = { rarity, guesses, solved };
  ch.immaculateBaseball.perGrid[gridId] = perGrid;
  if (solved) perUser.solvedCount += 1;
  perUser.lastSubmissionDate = today;
  ch.immaculateBaseball.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved };
}

function recordImmaculateBasketballResult(channelId, userId, info) {
  const { gridId, rarity, guesses, solved } = info;
  if (!gridId) return { error: 'NO_GRID' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.immaculateBasketball) ch.immaculateBasketball = { perGrid: {}, perUser: {} };
  if (!ch.immaculateBasketball.perUser) ch.immaculateBasketball.perUser = {};
  if (!ch.immaculateBasketball.perGrid) ch.immaculateBasketball.perGrid = {};
  const today = getTodayPT();
  const perUser = ch.immaculateBasketball.perUser[userId] || { solvedCount: 0 };
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perGrid = ch.immaculateBasketball.perGrid[gridId] || { submissions: {} };
  if (perGrid.submissions[userId]) {
    ch.immaculateBasketball.perGrid[gridId] = perGrid;
    return { alreadySubmitted: true };
  }

  perGrid.submissions[userId] = { rarity, guesses, solved };
  ch.immaculateBasketball.perGrid[gridId] = perGrid;
  if (solved) perUser.solvedCount += 1;
  perUser.lastSubmissionDate = today;
  ch.immaculateBasketball.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved };
}

function recordImmaculateFootballResult(channelId, userId, info) {
  const { gridId, rarity, guesses, solved } = info;
  if (!gridId) return { error: 'NO_GRID' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.immaculateFootball) ch.immaculateFootball = { perGrid: {}, perUser: {} };
  if (!ch.immaculateFootball.perUser) ch.immaculateFootball.perUser = {};
  if (!ch.immaculateFootball.perGrid) ch.immaculateFootball.perGrid = {};
  const today = getTodayPT();
  const perUser = ch.immaculateFootball.perUser[userId] || { solvedCount: 0 };
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perGrid = ch.immaculateFootball.perGrid[gridId] || { submissions: {} };
  if (perGrid.submissions[userId]) {
    ch.immaculateFootball.perGrid[gridId] = perGrid;
    return { alreadySubmitted: true };
  }

  perGrid.submissions[userId] = { rarity, guesses, solved };
  ch.immaculateFootball.perGrid[gridId] = perGrid;
  if (solved) perUser.solvedCount += 1;
  perUser.lastSubmissionDate = today;
  ch.immaculateFootball.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved };
}

function recordImmaculateFootyResult(channelId, userId, info) {
  const { gridId, rarity, guesses, solved } = info;
  if (!gridId) return { error: 'NO_GRID' };
  const ch = getChannelData(channelId);
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!ch.immaculateFooty) ch.immaculateFooty = { perGrid: {}, perUser: {} };
  if (!ch.immaculateFooty.perUser) ch.immaculateFooty.perUser = {};
  if (!ch.immaculateFooty.perGrid) ch.immaculateFooty.perGrid = {};
  const today = getTodayPT();
  const perUser = ch.immaculateFooty.perUser[userId] || { solvedCount: 0 };
  if (perUser.lastSubmissionDate === today) return { alreadySubmittedToday: true };

  const perGrid = ch.immaculateFooty.perGrid[gridId] || { submissions: {} };
  if (perGrid.submissions[userId]) {
    ch.immaculateFooty.perGrid[gridId] = perGrid;
    return { alreadySubmitted: true };
  }

  perGrid.submissions[userId] = { rarity, guesses, solved };
  ch.immaculateFooty.perGrid[gridId] = perGrid;
  if (solved) perUser.solvedCount += 1;
  perUser.lastSubmissionDate = today;
  ch.immaculateFooty.perUser[userId] = perUser;

  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved };
}

/** Assigns 1-based ranks; ties get the same rank (e.g. 1, 1, 3). */
function assignRanks(sortedEntries, getValue) {
  const limit = Math.max(0, sortedEntries.length);
  const result = [];
  let rank = 0;
  let lastValue = undefined;
  for (let i = 0; i < limit; i++) {
    const v = getValue(sortedEntries[i]);
    if (i === 0 || v !== lastValue) rank = i + 1;
    lastValue = v;
    result.push({ rank, entry: sortedEntries[i] });
  }
  return result;
}

/**
 * SCORING SYSTEM OVERVIEW:
 * - Wordle: Stars based on attempts (1 attempt = 6 stars, 6 attempts = 1 star, X = 0)
 * - Connections: Time-based (faster = better)
 * - Statpad: Percentile with tiny diminishing penalty for extra guesses beyond 5
 * - Immaculate: Lower rarity = better, with bonus for more correct answers (9/9)
 *
 * DIMINISHING PENALTY FORMULA (Statpad):
 *   penalty = 1.5 × √(extra_guesses)
 *   5 guesses = 0 penalty, 6 = -1.5 points, 7 = -2.1, 8 = -2.6, 9 = -3.0
 *   This rewards perfection but doesn't harshly punish near-perfect play.
 *
 * PARTICIPATION MULTIPLIER (Overall leaderboards):
 *   multiplier = 0.5 + 0.5 × min(1, games_played / 10)
 *   1 game = 55%, 5 games = 75%, 10+ games = 100%
 *   This rewards consistent players over one-hit wonders.
 */

function getParticipationMultiplier(gamesPlayed, threshold = 10) {
  const n = Math.max(0, gamesPlayed);
  return 0.5 + 0.5 * Math.min(1, n / threshold);
}

function buildWordleOverallLeaderboard(wordleData, limit = 10) {
  if (!wordleData) return [];
  const userStats = {};
  const perPuzzle = wordleData.perPuzzle || {};

  Object.values(perPuzzle).forEach((puzzle) => {
    if (!puzzle || !puzzle.submissions) return;
    Object.entries(puzzle.submissions).forEach(([userId, stats]) => {
      if (!userStats[userId]) userStats[userId] = { totalStars: 0, gamesPlayed: 0, solved: 0 };
      userStats[userId].gamesPlayed += 1;

      if (!stats || stats.solved !== true) {
        return;
      }

      const attempts = stats.attempts;
      if (!Number.isFinite(attempts) || attempts < 1 || attempts > 6) return;

      userStats[userId].solved += 1;
      const stars = 7 - attempts;
      userStats[userId].totalStars += stars;
    });
  });

  const entries = Object.entries(userStats)
    .filter(([, s]) => s.gamesPlayed > 0)
    .map(([userId, s]) => {
      const avgStars = s.solved > 0 ? s.totalStars / s.solved : 0;
      const multiplier = getParticipationMultiplier(s.gamesPlayed);
      const effectiveScore = avgStars * multiplier;
      return { userId, avgStars, effectiveScore, solved: s.solved, played: s.gamesPlayed };
    });

  entries.sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
    if (b.solved !== a.solved) return b.solved - a.solved;
    return (a.userId || '').localeCompare(b.userId || '');
  });

  const sliced = entries.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e.effectiveScore).map(({ rank, entry }) => {
    const starsDisplay = entry.avgStars.toFixed(1);
    const scoreDisplay = entry.effectiveScore.toFixed(1);
    return `${rank}. <@${entry.userId}> — ${scoreDisplay} pts (avg ${starsDisplay}★, ${entry.played} games)`;
  });
}

function getLatestPuzzleId(perPuzzle) {
  const ids = Object.keys(perPuzzle || {});
  if (!ids.length) return null;
  const num = (x) => {
    const n = parseInt(x, 10);
    return Number.isFinite(n) ? n : 0;
  };
  const numericIds = ids.filter((id) => Number.isFinite(parseInt(id, 10)));
  if (!numericIds.length) return null;
  return numericIds.sort((a, b) => num(b) - num(a))[0];
}

function buildConnectionsDailyLeaderboard(connectionsData, puzzleId, limit = 10) {
  if (!connectionsData || !connectionsData.perPuzzle) return [];
  const puzzle = connectionsData.perPuzzle[puzzleId];
  if (!puzzle) return [];

  const entries = Object.entries(puzzle.submissions || {}).filter(
    ([, s]) => s && s.solved && s.timeSeconds != null,
  );
  entries.sort((a, b) => (a[1].timeSeconds ?? 0) - (b[1].timeSeconds ?? 0));

  const sliced = entries.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e[1].timeSeconds ?? 0).map(({ rank, entry: [userId, stats] }) => {
    const ts = stats.timeSeconds ?? 0;
    const mins = Math.floor(ts / 60);
    const secs = ts % 60;
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
    return `${rank}. <@${userId}> — ${timeStr}`;
  });
}

/**
 * Connections Overall Leaderboard:
 * - Ranked by effective score (speed adjusted by participation)
 * - Converts time to a 0-100 score (faster = higher), then applies participation multiplier
 * - Shows effective score, average time, and solve count
 */
function buildConnectionsOverallSolvedLeaderboard(connectionsData, limit = 10) {
  if (!connectionsData || !connectionsData.perPuzzle) return [];

  const userStats = {};
  const puzzles = connectionsData.perPuzzle || {};

  Object.values(puzzles).forEach((puzzle) => {
    if (!puzzle || !puzzle.submissions) return;
    Object.entries(puzzle.submissions).forEach(([userId, stats]) => {
      if (!userStats[userId]) userStats[userId] = { totalTime: 0, solved: 0, played: 0 };
      userStats[userId].played += 1;

      if (stats && stats.solved && stats.timeSeconds != null) {
        userStats[userId].solved += 1;
        userStats[userId].totalTime += stats.timeSeconds;
      }
    });
  });

  const entries = Object.entries(userStats)
    .filter(([, s]) => s.solved > 0)
    .map(([userId, s]) => {
      const avgTime = s.totalTime / s.solved;
      const speedScore = Math.max(0, 100 - avgTime / 3);
      const multiplier = getParticipationMultiplier(s.played);
      const effectiveScore = speedScore * multiplier;
      return { userId, avgTime, speedScore, effectiveScore, solved: s.solved, played: s.played };
    });

  entries.sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
    if (b.solved !== a.solved) return b.solved - a.solved;
    return (a.userId || '').localeCompare(b.userId || '');
  });

  const sliced = entries.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e.effectiveScore).map(({ rank, entry }) => {
    const avgSecs = Math.round(entry.avgTime);
    const mins = Math.floor(avgSecs / 60);
    const secs = avgSecs % 60;
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
    const scoreDisplay = entry.effectiveScore.toFixed(1);
    return `${rank}. <@${entry.userId}> — ${scoreDisplay} pts (avg ${timeStr}, ${entry.played} games)`;
  });
}

/**
 * Statpad Score Calculation:
 * - Base score = percentile (0-100)
 * - Penalty for guesses beyond 5: penalty = 1.5 × √(extra_guesses)
 *   5 guesses = 0 penalty
 *   6 guesses = -1.5 points
 *   7 guesses = -2.1 points
 *   8 guesses = -2.6 points
 *   9 guesses = -3.0 points
 *   10 guesses = -3.4 points
 * Final score = percentile - penalty (minimum 0)
 */
function calculateStatpadScore(percentile, guesses) {
  if (percentile == null) return 0;
  const pct = Math.max(0, Math.min(100, percentile));
  let penalty = 0;
  if (guesses != null && guesses > 5) {
    const extra = guesses - 5;
    penalty = 1.5 * Math.sqrt(extra);
  }
  return Math.max(0, pct - penalty);
}

function buildStatpadDailyLeaderboard(perPuzzle, puzzleId, type, limit = 10) {
  const puzzle = (perPuzzle || {})[puzzleId];
  if (!puzzle) return [];

  const submissions = Object.entries(puzzle.submissions || {}).map(([userId, stats]) => {
    const pct = typeof stats?.percentile === 'number' ? stats.percentile : null;
    const guesses = Number.isFinite(stats?.guesses) ? stats.guesses : null;
    const score = calculateStatpadScore(pct, guesses);
    return { userId, percentile: pct, guesses, score };
  });

  submissions.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if ((b.percentile ?? 0) !== (a.percentile ?? 0)) return (b.percentile ?? 0) - (a.percentile ?? 0);
    return (a.userId || '').localeCompare(b.userId || '');
  });

  const sliced = submissions.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e.score).map(({ rank, entry }) => {
    const pctStr = entry.percentile != null ? `${entry.percentile.toFixed(1)}%` : 'n/a';
    const gStr = entry.guesses != null ? entry.guesses : '?';
    const scoreStr = entry.score.toFixed(1);
    return `${rank}. <@${entry.userId}> — ${pctStr}, ${gStr} guesses → score ${scoreStr}`;
  });
}

function buildStatpadOverallCompletionsLeaderboard(perPuzzle, type, limit = 10) {
  const puzzles = perPuzzle || {};
  const userStats = {};

  Object.keys(puzzles).forEach((puzzleId) => {
    const puzzle = puzzles[puzzleId];
    if (!puzzle || typeof puzzle.submissions !== 'object') return;

    Object.entries(puzzle.submissions || {}).forEach(([userId, stats]) => {
      if (!userStats[userId]) userStats[userId] = { totalScore: 0, gamesPlayed: 0 };
      userStats[userId].gamesPlayed += 1;

      const pct = typeof stats?.percentile === 'number' ? stats.percentile : null;
      const guesses = Number.isFinite(stats?.guesses) ? stats.guesses : null;
      const score = calculateStatpadScore(pct, guesses);
      userStats[userId].totalScore += score;
    });
  });

  const entries = Object.entries(userStats)
    .filter(([, s]) => s.gamesPlayed > 0)
    .map(([userId, s]) => {
      const avgScore = s.totalScore / s.gamesPlayed;
      const multiplier = getParticipationMultiplier(s.gamesPlayed);
      const effectiveScore = avgScore * multiplier;
      return { userId, avgScore, effectiveScore, gamesPlayed: s.gamesPlayed };
    });

  entries.sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
    if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
    return (a.userId || '').localeCompare(b.userId || '');
  });

  const sliced = entries.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e.effectiveScore).map(({ rank, entry }) => {
    const scoreStr = entry.effectiveScore.toFixed(1);
    const avgStr = entry.avgScore.toFixed(1);
    return `${rank}. <@${entry.userId}> — ${scoreStr} pts (avg ${avgStr}, ${entry.gamesPlayed} games)`;
  });
}

/**
 * Immaculate Grid Score Calculation:
 * - Lower rarity = better (rarity is the % of players who got your answers)
 * - More correct guesses = better (9/9 is perfect)
 * - Score = (100 - rarity) + (guesses × 2)
 *   Example: rarity 5, 9/9 = 95 + 18 = 113 (excellent)
 *   Example: rarity 15, 8/9 = 85 + 16 = 101 (very good)
 *   Example: rarity 30, 9/9 = 70 + 18 = 88 (good)
 */
function calculateImmaculateScore(rarity, guesses, solved) {
  if (!solved) return 0;
  const r = typeof rarity === 'number' ? Math.max(0, Math.min(100, rarity)) : 50;
  const g = typeof guesses === 'number' ? Math.max(0, Math.min(9, guesses)) : 0;
  return (100 - r) + (g * 2);
}

function buildImmaculateDailyLeaderboard(perGrid, gridId, limit = 10) {
  const grid = (perGrid || {})[gridId];
  if (!grid) return [];

  const submissions = Object.entries(grid.submissions || {}).map(([userId, stats]) => {
    const rarity = typeof stats?.rarity === 'number' ? stats.rarity : null;
    const guesses = typeof stats?.guesses === 'number' ? stats.guesses : null;
    const solved = stats?.solved === true;
    const score = calculateImmaculateScore(rarity, guesses, solved);
    return { userId, rarity, guesses, solved, score };
  });

  submissions.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if ((a.rarity ?? 999) !== (b.rarity ?? 999)) return (a.rarity ?? 999) - (b.rarity ?? 999);
    return (a.userId || '').localeCompare(b.userId || '');
  });

  const sliced = submissions.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e.score).map(({ rank, entry }) => {
    const rarityStr = entry.rarity != null ? entry.rarity.toFixed(1) : 'n/a';
    const guessesStr = entry.guesses != null ? `${entry.guesses}/9` : 'n/a';
    const scoreStr = entry.score.toFixed(0);
    return `${rank}. <@${entry.userId}> — ${guessesStr} correct, rarity ${rarityStr} → score ${scoreStr}`;
  });
}

function buildImmaculateOverallLeaderboard(gameData, limit = 10) {
  if (!gameData || typeof gameData !== 'object') return [];
  const perGrid = gameData.perGrid || {};
  const userStats = {};

  Object.values(perGrid).forEach((grid) => {
    if (!grid || !grid.submissions) return;
    Object.entries(grid.submissions || {}).forEach(([userId, stats]) => {
      if (!userStats[userId]) userStats[userId] = { totalScore: 0, gridsPlayed: 0, gridsSolved: 0 };
      userStats[userId].gridsPlayed += 1;

      const rarity = typeof stats?.rarity === 'number' ? stats.rarity : null;
      const guesses = typeof stats?.guesses === 'number' ? stats.guesses : null;
      const solved = stats?.solved === true;
      if (solved) userStats[userId].gridsSolved += 1;

      const score = calculateImmaculateScore(rarity, guesses, solved);
      userStats[userId].totalScore += score;
    });
  });

  const entries = Object.entries(userStats)
    .filter(([, s]) => s.gridsPlayed > 0)
    .map(([userId, s]) => {
      const avgScore = s.totalScore / s.gridsPlayed;
      const multiplier = getParticipationMultiplier(s.gridsPlayed);
      const effectiveScore = avgScore * multiplier;
      return { userId, avgScore, effectiveScore, gridsPlayed: s.gridsPlayed, gridsSolved: s.gridsSolved };
    });

  entries.sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
    if (b.gridsSolved !== a.gridsSolved) return b.gridsSolved - a.gridsSolved;
    return (a.userId || '').localeCompare(b.userId || '');
  });

  const sliced = entries.slice(0, Math.max(0, limit));
  return assignRanks(sliced, (e) => e.effectiveScore).map(({ rank, entry }) => {
    const scoreStr = entry.effectiveScore.toFixed(1);
    const avgStr = entry.avgScore.toFixed(1);
    return `${rank}. <@${entry.userId}> — ${scoreStr} pts (avg ${avgStr}, ${entry.gridsPlayed} games)`;
  });
}

function getDailyChannelsList() {
  const list = [...(data.dailyChannels || [])];
  DAILY_GAMES_CHANNEL_IDS.forEach((id) => {
    if (id && !list.includes(id)) list.push(id);
  });
  return list;
}

const DAILY_GAMES_LIST = [
  { title: 'Wordle', link: 'http://nytimes.com/games/wordle/index.html' },
  { title: 'Connections: Sports Edition', link: 'https://www.nytimes.com/athletic/connections-sports-edition/' },
  { title: 'Statpad Baseball', link: 'https://www.statpadgame.com/' },
  { title: 'Statpad NFL', link: 'https://www.statpadgame.com/NFL' },
  { title: 'Statpad NBA', link: 'https://www.statpadgame.com/NBA' },
  { title: 'Immaculate Grid (Baseball)', link: 'https://www.sports-reference.com/immaculate-grid/' },
  { title: "Immaculate Grid (Men's Basketball)", link: 'https://www.sports-reference.com/immaculate-grid/basketball/mens' },
  { title: 'Immaculate Grid (Football)', link: 'https://www.sports-reference.com/immaculate-grid/football' },
  { title: 'Immaculate Footy (Soccer)', link: 'https://www.sports-reference.com/immaculate-footy/' },
];

async function postDailyGames() {
  const channelIds = getDailyChannelsList();
  if (!channelIds.length) {
    console.warn(
      'No daily channels registered. Add the bot to a channel (e.g. /invite @YourBot) to start daily posts, or set DAILY_GAMES_CHANNEL_ID in .env.',
    );
    return 0;
  }

  const today = DateTime.now()
    .setZone('America/Los_Angeles')
    .toFormat('yyyy-LL-dd');

  const linksList = DAILY_GAMES_LIST.map(
    (g) => `• *${g.title}:* <${g.link}|Play>`,
  ).join('\n');

  const mainText = `*Daily puzzles — ${today}*\n\n${linksList}`;
  const opts = { unfurl_links: false, unfurl_media: false };

  for (const channelId of channelIds) {
    if (channelId === '__legacy__') continue;
    try {
      await app.client.chat.postMessage({
        channel: channelId,
        text: mainText,
        ...opts,
        blocks: [
          { type: 'section', text: { type: 'mrkdwn', text: `*Daily puzzles — ${today}*` } },
          { type: 'section', text: { type: 'mrkdwn', text: linksList } },
        ],
      });
      await app.client.chat.postMessage({
        channel: channelId,
        ...opts,
        text:
          ':clipboard: *Post your scores here*\n\nReply below and tag *@SAGBDailyPuzzles* with your result to log your score. You can paste your share (Wordle, Connections, Statpad, Immaculate) and say `log`, or paste the share and @SAGBDailyPuzzles in the same message. I\'ll detect which puzzle it is and update the leaderboard.',
        blocks: [
          {
            type: 'header',
            text: { type: 'plain_text', text: 'Post your scores here', emoji: true },
          },
          { type: 'divider' },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text:
                'Reply below and tag *@SAGBDailyPuzzles* with your result to log your score.\n\n' +
                '• Paste your share (Wordle, Connections, Statpad, or Immaculate) and say `log`, or\n' +
                '• Paste the share and @SAGBDailyPuzzles in the same message.\n\n' +
                "I'll detect which puzzle it is and update the leaderboard.",
            },
          },
        ],
      });
      for (const game of DAILY_GAMES_LIST) {
        await app.client.chat.postMessage({
          channel: channelId,
          text: `*${game.title} — discussion*`,
          ...opts,
        });
      }
      await app.client.chat.postMessage({
        channel: channelId,
        ...opts,
        text:
          ':trophy: *Leaderboards* — Reply in this thread and tag @SAGBDailyPuzzles with a command to see leaderboards. You can also use @SAGBDailyPuzzles help here. I\'ll reply in this thread (only you see leaderboard content).',
        blocks: [
          {
            type: 'header',
            text: { type: 'plain_text', text: 'Leaderboards', emoji: true },
          },
          { type: 'divider' },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text:
                'Reply in this thread and tag *@SAGBDailyPuzzles* with a command:\n\n' +
                '• `leaderboard wordle`\n' +
                '• `leaderboard sports connections`\n' +
                '• `leaderboard statpad` / `leaderboard statpad nfl` / `leaderboard statpad nba`\n' +
                '• `leaderboard immaculate baseball` (or basketball, football, footy)\n' +
                '• `leaderboard help` — how scoring works\n\n' +
                'You can also use *@SAGBDailyPuzzles help* here. I\'ll reply in this thread.',
            },
          },
        ],
      });
    } catch (err) {
      console.error(`postDailyGames failed for channel ${channelId}:`, err?.message || err);
    }
  }
  return channelIds.filter((id) => id !== '__legacy__').length;
}

cron.schedule(
  '0 3 * * *',
  () => {
    console.log('Posting daily game messages for new day (3 AM PT).');
    postDailyGames().catch((err) =>
      console.error('Error posting daily games', err),
    );
  },
  {
    timezone: 'America/Los_Angeles',
  },
);

app.event('member_joined_channel', async ({ event, context }) => {
  const botUserId = context?.botUserId;
  if (!botUserId || event.user !== botUserId) return;
  const channelId = event.channel;
  if (channelId == null || channelId === '') return;
  if (!data.dailyChannels) data.dailyChannels = [];
  if (!data.dailyChannels.includes(channelId)) {
    data.dailyChannels.push(channelId);
  }
  getChannelData(channelId);
  saveData(data);
});

app.command('/dailygame', async ({ ack, respond }) => {
  try {
    await ack();
  } catch (err) {
    console.error('/dailygame ack failed:', err?.message || err);
    return;
  }
  try {
    await respond({
      text:
        'Today’s puzzles:\n' +
        '- Wordle: http://nytimes.com/games/wordle/index.html\n' +
        '- Connections (Sports): https://www.nytimes.com/athletic/connections-sports-edition/\n' +
        '- Statpad Baseball: https://www.statpadgame.com/\n' +
        '- Statpad NFL: https://www.statpadgame.com/NFL',
    });
  } catch (err) {
    console.error('/dailygame respond failed:', err?.message || err);
  }
});

const LEADERBOARD_HELP = [
  '*How Leaderboard Scoring Works*',
  '',
  '*Wordle*',
  '• Stars: 1 guess = 6★, 2 = 5★, 3 = 4★, 4 = 3★, 5 = 2★, 6 = 1★',
  '• Your score = average stars across all games',
  '',
  '*Connections*',
  '• Speed score: 100 − (avg time in seconds ÷ 3)',
  '• Faster solves = higher score',
  '',
  '*Statpad (Baseball/NFL/NBA)*',
  '• Base score = your percentile (0-100)',
  '• Small penalty for extra guesses beyond 5:',
  '  5 guesses = 0 penalty (perfect!)',
  '  6 guesses = −1.5 pts, 7 = −2.1, 8 = −2.6, 9 = −3.0',
  '• Near-perfect play is barely penalized!',
  '',
  '*Immaculate Grid*',
  '• Score = (100 − rarity) + (correct answers × 2)',
  '• Lower rarity = better, more correct = better',
  '• Example: 9/9 with rarity 5 → 95 + 18 = 113 pts',
  '',
  '*Participation Bonus (Overall Leaderboards)*',
  '• Your score is multiplied by how many games you\'ve played:',
  '  1 game = 55%, 3 = 65%, 5 = 75%, 10+ = 100%',
  '• This rewards consistent players over one-hit wonders!',
  '• Example: 99 avg × 1 game = 54.5 pts',
  '           85 avg × 10 games = 85 pts (consistent player wins)',
].join('\n');

async function handleLeaderboardQuery(text, event, client) {
  const lower = (text || '').toLowerCase();
  if (lower.includes('help') || lower.includes('how') || lower.includes('scoring') || lower.includes('explain')) {
    await replyToUserLeaderboard(client, event, LEADERBOARD_HELP);
    return;
  }

  const channelId = event?.channel;
  if (channelId == null || channelId === '') {
    try {
      await replyToUser(client, event, 'I couldn’t determine the channel. Try again in a channel or thread.');
    } catch (_) {}
    return;
  }
  const ch = getChannelData(channelId);
  if (!ch) {
    try {
      await replyToUser(client, event, 'I couldn’t load this channel’s data. Try again.');
    } catch (_) {}
    return;
  }

  if (lower.includes('wordle')) {
    const overall = buildWordleOverallLeaderboard(ch.wordle);
    if (!overall.length) {
      await replyToUser(client, event, 'No Wordle results recorded yet in this channel.');
      return;
    }
    await replyToUserLeaderboard(
      client,
      event,
      '*Wordle overall leaderboard (most solved; ties = same rank):*\n' + overall.join('\n'),
    );
    return;
  }

  if (lower.includes('sports') && lower.includes('connection')) {
    const perPuzzle = (ch.connections && ch.connections.perPuzzle) || {};
    const latestId = getLatestPuzzleId(perPuzzle);
    const daily = latestId
      ? buildConnectionsDailyLeaderboard(ch.connections, latestId)
      : [];
    const overall = buildConnectionsOverallSolvedLeaderboard(ch.connections);

    let textOut = '';
    if (latestId && daily.length) {
      textOut += `*Connections daily leaderboard (puzzle #${latestId}, fastest times; ties = same rank):*\n${daily.join(
        '\n',
      )}\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Connections overall leaderboard (most solved; ties = same rank):*\n' +
        overall.join('\n');
    }

    if (!textOut) {
      textOut = 'No Sports Connections results recorded yet in this channel.';
    }

    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  if (lower.includes('immaculate') && lower.includes('baseball')) {
    const perGrid = (ch.immaculateBaseball && ch.immaculateBaseball.perGrid) || {};
    const latestId = getLatestPuzzleId(perGrid);
    const daily = latestId
      ? buildImmaculateDailyLeaderboard(perGrid, latestId)
      : [];
    const overall = buildImmaculateOverallLeaderboard(ch.immaculateBaseball || {});

    let textOut = '';
    if (latestId && daily.length) {
      textOut += `*Immaculate Baseball daily leaderboard (grid #${latestId}, lowest rarity = best; ties = same rank):*\n${daily.join(
        '\n',
      )}\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Immaculate Baseball overall leaderboard (quality + volume score; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Immaculate Baseball results recorded yet in this channel.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  if (
    lower.includes('immaculate') &&
    (lower.includes('basketball') || lower.includes("men's"))
  ) {
    const perGrid = (ch.immaculateBasketball && ch.immaculateBasketball.perGrid) || {};
    const latestId = getLatestPuzzleId(perGrid);
    const daily = latestId
      ? buildImmaculateDailyLeaderboard(perGrid, latestId)
      : [];
    const overall = buildImmaculateOverallLeaderboard(ch.immaculateBasketball || {});

    let textOut = '';
    if (latestId && daily.length) {
      textOut += `*Immaculate Men’s Basketball daily leaderboard (grid #${latestId}, lowest rarity = best; ties = same rank):*\n${daily.join(
        '\n',
      )}\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Immaculate Men’s Basketball overall leaderboard (quality + volume score; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Immaculate Men’s Basketball results recorded yet.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  if (
    lower.includes('immaculate') &&
    (lower.includes('football') || lower.includes('nfl'))
  ) {
    const perGrid = (ch.immaculateFootball && ch.immaculateFootball.perGrid) || {};
    const latestId = getLatestPuzzleId(perGrid);
    const daily = latestId
      ? buildImmaculateDailyLeaderboard(perGrid, latestId)
      : [];
    const overall = buildImmaculateOverallLeaderboard(ch.immaculateFootball || {});

    let textOut = '';
    if (latestId && daily.length) {
      textOut += `*Immaculate Football daily leaderboard (grid #${latestId}, lowest rarity = best; ties = same rank):*\n${daily.join(
        '\n',
      )}\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Immaculate Football overall leaderboard (quality + volume score; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Immaculate Football results recorded yet in this channel.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  if (
    lower.includes('immaculate') &&
    (lower.includes('footy') || lower.includes('soccer'))
  ) {
    const perGrid = (ch.immaculateFooty && ch.immaculateFooty.perGrid) || {};
    const latestId = getLatestPuzzleId(perGrid);
    const daily = latestId
      ? buildImmaculateDailyLeaderboard(perGrid, latestId)
      : [];
    const overall = buildImmaculateOverallLeaderboard(ch.immaculateFooty || {});

    let textOut = '';
    if (latestId && daily.length) {
      textOut += `*Immaculate Footy daily leaderboard (grid #${latestId}, lowest rarity = best; ties = same rank):*\n${daily.join(
        '\n',
      )}\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Immaculate Footy overall leaderboard (quality + volume score; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Immaculate Footy results recorded yet in this channel.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  const statpadNote =
    '_Ranked by percentile + guesses (5 guesses = baseline; more guesses slightly reduce score; stats like TDs/runs vary by puzzle). Ties show the same rank._';

  if (lower.includes('statpad') && lower.includes('nfl')) {
    const perPuzzle = (ch.statpadFootball && ch.statpadFootball.perPuzzle) || {};
    const todayId = getStatpadGameIdsToday().football;
    const daily = todayId
      ? buildStatpadDailyLeaderboard(perPuzzle, todayId, 'football')
      : [];
    const overall = buildStatpadOverallCompletionsLeaderboard(
      perPuzzle,
      'football',
    );

    let textOut = '';
    if (todayId && daily.length) {
      textOut += `*Statpad NFL daily leaderboard (game #${todayId}):*\n${statpadNote}\n${daily.join(
        '\n',
      )}\n\n`;
    } else if (todayId && !daily.length) {
      textOut += `*Statpad NFL daily leaderboard (game #${todayId}):*\n${statpadNote}\nNo submissions for today's game yet.\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Statpad NFL overall (most games completed; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Statpad NFL results recorded yet in this channel.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  if (lower.includes('statpad') && lower.includes('nba')) {
    const perPuzzle = (ch.statpadNba && ch.statpadNba.perPuzzle) || {};
    const todayId = getStatpadGameIdsToday().nba;
    const daily = todayId
      ? buildStatpadDailyLeaderboard(perPuzzle, todayId, 'nba')
      : [];
    const overall = buildStatpadOverallCompletionsLeaderboard(
      perPuzzle,
      'nba',
    );

    let textOut = '';
    if (todayId && daily.length) {
      textOut += `*Statpad NBA daily leaderboard (game #${todayId}):*\n${statpadNote}\n${daily.join(
        '\n',
      )}\n\n`;
    } else if (todayId && !daily.length) {
      textOut += `*Statpad NBA daily leaderboard (game #${todayId}):*\n${statpadNote}\nNo submissions for today's game yet.\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Statpad NBA overall (most games completed; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Statpad NBA results recorded yet in this channel.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  if (lower.includes('statpad')) {
    const perPuzzle = (ch.statpadBaseball && ch.statpadBaseball.perPuzzle) || {};
    const todayId = getStatpadGameIdsToday().baseball;
    const daily = todayId
      ? buildStatpadDailyLeaderboard(perPuzzle, todayId, 'baseball')
      : [];
    const overall = buildStatpadOverallCompletionsLeaderboard(
      perPuzzle,
      'baseball',
    );

    let textOut = '';
    if (todayId && daily.length) {
      textOut += `*Statpad Baseball daily leaderboard (game #${todayId}):*\n${statpadNote}\n${daily.join(
        '\n',
      )}\n\n`;
    } else if (todayId && !daily.length) {
      textOut += `*Statpad Baseball daily leaderboard (game #${todayId}):*\n${statpadNote}\nNo submissions for today's game yet.\n\n`;
    }
    if (overall.length) {
      textOut +=
        '*Statpad Baseball overall (most games completed; ties = same rank):*\n' +
        overall.join('\n');
    }
    if (!textOut) {
      textOut = 'No Statpad Baseball results recorded yet in this channel.';
    }
    await replyToUserLeaderboard(client, event, textOut);
    return;
  }

  await replyToUser(
    client,
    event,
    'I can show leaderboards for `wordle`, `sports connections`, `statpad`, `statpad nfl`, and `statpad nba`. For example: `@SAGBDailyPuzzles leaderboard sports connections`.',
  );
}

const HELP_RESPONSE = [
  '*SAGB Daily Puzzles — help*',
  '',
  'Leaderboards and logged results are *per channel* (each channel has its own).',
  '',
  '*Logging results*',
  '- Reply in a puzzle scores thread with your share (Wordle / Sports Connections / Statpad).',
  '- Then send `@SAGBDailyPuzzles log` in the same thread, or paste the share and mention together in one message.',
  '',
  '*Leaderboards*',
  '- `@SAGBDailyPuzzles leaderboard wordle` — overall Wordle (most solved).',
  '- `@SAGBDailyPuzzles leaderboard sports connections` — today’s Sports Connections fastest times + overall solved.',
  '- `@SAGBDailyPuzzles leaderboard statpad` — Statpad Baseball daily + overall avg.',
  '- `@SAGBDailyPuzzles leaderboard statpad nfl` — Statpad NFL daily + overall avg.',
  '- `@SAGBDailyPuzzles leaderboard statpad nba` — Statpad NBA daily + overall avg.',
  '- `@SAGBDailyPuzzles leaderboard immaculate baseball` — Immaculate Baseball daily + overall avg.',
  '- `@SAGBDailyPuzzles leaderboard immaculate basketball` — Immaculate Men’s Basketball daily + overall avg.',
  '- `@SAGBDailyPuzzles leaderboard immaculate football` — Immaculate Football daily + overall avg.',
  '- `@SAGBDailyPuzzles leaderboard immaculate footy` — Immaculate Footy (soccer) daily + overall avg.',
  '',
  '*How Scoring Works*',
  '• *Wordle*: Avg stars (1 guess = 6★, 2 = 5★, ..., 6 = 1★)',
  '• *Connections*: Speed score (faster = better)',
  '• *Statpad*: Percentile − small penalty for extra guesses',
  '• *Immaculate*: (100 − rarity) + (correct × 2)',
  '• *Participation bonus*: Play more to unlock your full score!',
  '  (1 game = 55%, 5 = 75%, 10+ = 100%)',
  '',
  '*Other*',
  '- `@SAGBDailyPuzzles post today` — manually post today’s puzzle + discussion threads.',
  '- `@SAGBDailyPuzzles post leaderboard hub` — create a dedicated thread to run leaderboard commands in.',
].join('\n');

app.event('app_mention', async ({ event, say, client }) => {
  try {
  console.log('[app_mention] received', event.channel, event.user, (event.text || '').slice(0, 50));
  let rawText = event?.text ?? '';
  if ((!rawText || rawText.length < 50) && event?.blocks?.length) {
    const fromBlocks = getTextFromBlocks(event.blocks);
    if (fromBlocks && fromBlocks.length > rawText.length) rawText = fromBlocks;
  }
  const cleaned = stripMentions(rawText);
  const trimmedLower = cleaned.trim().toLowerCase();

  if (/help\b/i.test(trimmedLower)) {
    await replyToUser(client, event, HELP_RESPONSE);
    return;
  }

  if (/leaderboard/i.test(cleaned)) {
    await handleLeaderboardQuery(cleaned, event, client);
    return;
  }

  if (/post leaderboard hub/i.test(trimmedLower)) {
    const channelId = event.channel;
    if (!channelId) {
      await replyToUser(client, event, "I couldn’t determine the channel. Try again in a channel.");
      return;
    }
    try {
      await client.chat.postMessage({
      channel: channelId,
      text:
        '*Leaderboard hub*\n' +
        'Reply in this thread with `@SAGBDailyPuzzles leaderboard ...` to see private leaderboards without cluttering the main channel.',
    });
      await replyToUser(
        client,
        event,
        'Created a Leaderboard hub in this channel. Reply in that thread with leaderboard commands.',
      );
    } catch (err) {
      console.error('post leaderboard hub failed:', err?.message || err);
      await replyToUser(client, event, "I couldn’t create the Leaderboard hub. Try again later.");
    }
    return;
  }

  if (/list backups/i.test(trimmedLower)) {
    const backups = listBackups();
    if (backups.length === 0) {
      await replyToUser(client, event, 'No backups found.');
    } else {
      const list = backups.slice(0, 10).map((b, i) => `${i + 1}. \`${b}\``).join('\n');
      await replyToUser(client, event, `*Available backups (newest first):*\n${list}\n\nTo restore: \`@SAGBDailyPuzzles restore backup <filename>\``);
    }
    return;
  }

  const restoreMatch = trimmedLower.match(/restore backup\s+(\S+)/i);
  if (restoreMatch) {
    const backupName = restoreMatch[1];
    const result = restoreBackup(backupName);
    if (result.success) {
      data = loadData();
      await replyToUser(client, event, `✅ Restored from backup: \`${backupName}\`. Data reloaded.`);
    } else if (result.error === 'BACKUP_NOT_FOUND') {
      await replyToUser(client, event, `❌ Backup not found: \`${backupName}\`. Use \`list backups\` to see available backups.`);
    } else {
      await replyToUser(client, event, `❌ Restore failed: ${result.error}`);
    }
    return;
  }

  if (/post (today|games)/i.test(cleaned)) {
    try {
      const numChannels = await postDailyGames();
      if (numChannels === 0) {
        await replyToUser(
          client,
          event,
          "No channels are registered for daily posts right now. On Railway (and after any deploy/restart) the list resets, so the only reliable fix is to set the channel ID in Railway:\n\n" +
            "1. In Slack: right‑click the channel → *View channel details* → copy the *Channel ID* (e.g. `C01234ABCD`).\n" +
            "2. In Railway: your service → *Variables* → add `DAILY_GAMES_CHANNEL_ID` = that channel ID (or several IDs comma‑separated, e.g. `C111,C222,C333`).\n" +
            "3. Redeploy. Then “post today” and the 3 AM daily run will post to that channel.",
        );
      } else {
        await replyToUser(
          client,
          event,
          `Posted daily game threads for today to ${numChannels} channel(s).`,
        );
      }
    } catch (err) {
      console.error('post today failed:', err?.message || err);
      await replyToUser(client, event, "I couldn’t post the daily threads. Try again later.");
    }
    return;
  }

  let parsed = parseGameResult(cleaned);
  if (!parsed) {
    parsed = await findResultInThread(event, client);
  }
  if (!parsed) {
    await replyToUser(
      client,
      event,
      'I could not detect a supported game result. Either:\n' +
        '• Paste your Wordle / Sports Connections / Statpad share *in the same message* where you @mention me, or\n' +
        '• Reply in the puzzle thread with your share, then send `@SAGBDailyPuzzles log` in the same thread and I will scan your earlier messages there.\n' +
        'You can also send `@SAGBDailyPuzzles help` to see all commands.',
    );
    return;
  }

  const channelId = event.channel;
  const userId = event.user;
  if (!channelId || !userId) {
    await replyToUser(client, event, "I couldn’t determine who or where you’re messaging from. Try again in a channel or thread.");
    return;
  }
  if (!getChannelData(channelId)) {
    await replyToUser(client, event, "I couldn’t load this channel’s data. Try again.");
    return;
  }
  const todayCheck = ensurePuzzleIsFromToday(parsed);
  if (!todayCheck.allowed) {
    await replyToUser(client, event, todayCheck.message);
    return;
  }

  let result;

  if (parsed.game === 'wordle') {
    result = recordWordleResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Wordle today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted a Wordle result for puzzle ${parsed.puzzleId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_PUZZLE') {
      await replyToUser(
        client,
        event,
        'I could not find a Wordle puzzle number in that message.',
      );
      return;
    }
    if (result.solved) {
      await replyToUser(
        client,
        event,
        `Recorded your Wordle ${parsed.puzzleId} result. Nice solve! I only count your first @mention for each puzzle.`,
      );
    } else {
      await replyToUser(
        client,
        event,
        `Recorded your Wordle ${parsed.puzzleId} attempt. This one didn’t get solved, but it still counts as a game played.`,
      );
    }
    return;
  }

  if (parsed.game === 'connections') {
    result = recordConnectionsResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Sports Connections today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted a Sports Connections result for puzzle #${parsed.puzzleId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_PUZZLE') {
      await replyToUser(
        client,
        event,
        'I could not find a Sports Connections puzzle number in that message.',
      );
      return;
    }
    const puzzleLabel = parsed.puzzleId === 'unknown' ? '' : ` puzzle #${parsed.puzzleId}`;
    if (result.solved) {
      if (result.hasTimer && parsed.timeSeconds != null) {
        const mins = Math.floor(parsed.timeSeconds / 60);
        const secs = parsed.timeSeconds % 60;
        const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
        await replyToUser(
          client,
          event,
          `Recorded your Sports Connections${puzzleLabel} result with time ${timeStr}. I only count your first @mention per puzzle.`,
        );
      } else {
        await replyToUser(
          client,
          event,
          `Recorded your Sports Connections${puzzleLabel} result. I only count your first @mention per puzzle.`,
        );
      }
    } else {
      await replyToUser(
        client,
        event,
        parsed.puzzleId === 'unknown'
          ? 'Recorded your Sports Connections attempt (not solved).'
          : `Recorded your Sports Connections puzzle #${parsed.puzzleId} attempt (not solved).`,
      );
    }
    return;
  }

  if (parsed.game === 'statpadBaseball') {
    result = recordStatpadBaseballResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Statpad Baseball today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted a Statpad Baseball result for game #${parsed.puzzleId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_PUZZLE') {
      await replyToUser(
        client,
        event,
        'I could not find a Statpad Baseball game number in that message.',
      );
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Statpad Baseball game #${parsed.puzzleId} result (percentile ${parsed.percentile ?? 'n/a'}%).`,
    );
    return;
  }

  if (parsed.game === 'statpadFootball') {
    result = recordStatpadFootballResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Statpad NFL today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted a Statpad NFL result for game #${parsed.puzzleId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_PUZZLE') {
      await replyToUser(
        client,
        event,
        'I could not find a Statpad NFL game number in that message.',
      );
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Statpad NFL game #${parsed.puzzleId} result (percentile ${parsed.percentile ?? 'n/a'}%).`,
    );
    return;
  }

  if (parsed.game === 'statpadNba') {
    result = recordStatpadNbaResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Statpad NBA today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted a Statpad NBA result for game #${parsed.puzzleId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_PUZZLE') {
      await replyToUser(
        client,
        event,
        'I could not find a Statpad NBA game number in that message.',
      );
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Statpad NBA game #${parsed.puzzleId} result (percentile ${parsed.percentile ?? 'n/a'}%).`,
    );
    return;
  }

  if (parsed.game === 'immaculateBaseball') {
    result = recordImmaculateBaseballResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Immaculate Baseball today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted an Immaculate Baseball result for grid #${parsed.gridId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_GRID') {
      await replyToUser(client, event, 'I could not find an Immaculate Baseball grid number in that message.');
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Immaculate Baseball grid #${parsed.gridId} (rarity ${parsed.rarity ?? 'n/a'}, ${parsed.guesses ?? 'n/a'} guesses).`,
    );
    return;
  }

  if (parsed.game === 'immaculateBasketball') {
    result = recordImmaculateBasketballResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Immaculate Men's Basketball today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted an Immaculate Men's Basketball result for grid #${parsed.gridId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_GRID') {
      await replyToUser(client, event, "I could not find an Immaculate Men's Basketball grid number in that message.");
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Immaculate Men's Basketball grid #${parsed.gridId} (rarity ${parsed.rarity ?? 'n/a'}, ${parsed.guesses ?? 'n/a'} guesses).`,
    );
    return;
  }

  if (parsed.game === 'immaculateFootball') {
    result = recordImmaculateFootballResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Immaculate Football today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted an Immaculate Football result for grid #${parsed.gridId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_GRID') {
      await replyToUser(client, event, 'I could not find an Immaculate Football grid number in that message.');
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Immaculate Football grid #${parsed.gridId} (rarity ${parsed.rarity ?? 'n/a'}, ${parsed.guesses ?? 'n/a'} guesses).`,
    );
    return;
  }

  if (parsed.game === 'immaculateFooty') {
    result = recordImmaculateFootyResult(channelId, userId, parsed);
    if (result.saveError) {
      await replyToUser(client, event, "Your result was recorded but failed to save. Please try again in a moment.");
      return;
    }
    if (result.alreadySubmittedToday) {
      await replyToUser(client, event, "You already submitted a result for Immaculate Footy today. Only one submission per game per day (Pacific time) is allowed.");
      return;
    }
    if (result.alreadySubmitted) {
      await replyToUser(
        client,
        event,
        `You already submitted an Immaculate Footy result for grid #${parsed.gridId}. I only count your first @mention.`,
      );
      return;
    }
    if (result.error === 'NO_GRID') {
      await replyToUser(client, event, 'I could not find an Immaculate Footy grid number in that message.');
      return;
    }
    await replyToUser(
      client,
      event,
      `Recorded your Immaculate Footy grid #${parsed.gridId} (rarity ${parsed.rarity ?? 'n/a'}, ${parsed.guesses ?? 'n/a'} guesses).`,
    );
    return;
  }

  if (!trimmedLower) {
    await replyToUser(
      client,
      event,
      'Hi! You can share a Wordle, Sports Connections, or Statpad result and @mention me to record it, or ask for a leaderboard (e.g. `leaderboard wordle`). Try `@SAGBDailyPuzzles help` for more.',
    );
    return;
  }

  await replyToUser(
    client,
    event,
    'I support Wordle, Sports Connections, and Statpad (baseball, NFL, NBA). Share a result with an @mention, or say `leaderboard wordle`, `leaderboard sports connections`, `leaderboard statpad`, `leaderboard statpad nfl`, or `leaderboard statpad nba`.',
  );
  } catch (err) {
    console.error('app_mention handler error:', err?.message || err, err?.stack);
    try {
      if (client && event) await replyToUser(client, event, "Something went wrong. Try again or say `@SAGBDailyPuzzles help`.");
    } catch (_) {}
  }
});

app.message(/^(hi|hello|hey)\s*dailygames?/i, async ({ message, say, client }) => {
  try {
    const text = `Hey <@${message.user}>! Share a game result and @mention me to log it, or ask me for a leaderboard.`;
    if (message.thread_ts) {
      await client.chat.postMessage({
        channel: message.channel,
        thread_ts: message.thread_ts,
        text,
      });
    } else {
      await say({ text });
    }
  } catch (err) {
    console.error('app.message (hi dailygames) failed:', err?.message || err);
  }
});

// DM: "help" and "leaderboard" (Slack often doesn't send app_mention in 1:1 DMs)
app.message(/help|leaderboard/i, async ({ message, client }) => {
  if (message.bot_id) return;
  const text = (message.text || '').trim();
  if (!text) return;
  try {
    const res = await client.conversations.info({ channel: message.channel });
    if (!res.ok || !res.channel || !res.channel.is_im) return;
  } catch (_) {
    return;
  }
  const event = { channel: message.channel, user: message.user, thread_ts: message.thread_ts };
  try {
    if (/help/i.test(text)) {
      await replyToUser(client, event, HELP_RESPONSE);
      return;
    }
    if (/leaderboard/i.test(text)) {
      await handleLeaderboardQuery(text, event, client);
    }
  } catch (err) {
    console.error('app.message (DM help/leaderboard) failed:', err?.message || err);
  }
});

function runTests() {
  let passed = 0;
  let failed = 0;
  function ok(cond, name) {
    if (cond) passed++;
    else { failed++; console.error('FAIL:', name); }
  }
  function same(a, b, name) {
    const eq = a === b || (typeof a === 'object' && a && b && JSON.stringify(a) === JSON.stringify(b));
    if (eq) passed++;
    else { failed++; console.error('FAIL:', name, 'got', a, 'expected', b); }
  }

  // ——— parseGameResult: null/undefined/empty/non-string ———
  if (parseGameResult(null) !== null) { failed++; console.error('FAIL: parseGameResult(null)'); } else passed++;
  if (parseGameResult(undefined) !== null) { failed++; console.error('FAIL: parseGameResult(undefined)'); } else passed++;
  if (parseGameResult('') !== null) { failed++; console.error('FAIL: parseGameResult(empty)'); } else passed++;
  if (parseGameResult(123) !== null) { failed++; console.error('FAIL: parseGameResult(123)'); } else passed++;
  if (parseGameResult('nonsense') !== null) { failed++; console.error('FAIL: parseGameResult(nonsense)'); } else passed++;

  // ——— parseGameResult: Wordle ———
  const w = parseGameResult('Wordle 1,718 5/6');
  ok(w && w.game === 'wordle' && w.puzzleId === '1718' && w.solved === true && w.attempts === 5, 'parseGameResult Wordle solved');
  const w2 = parseGameResult('  Wordle 1721 X/6  ');
  ok(w2 && w2.game === 'wordle' && w2.puzzleId === '1721' && w2.solved === false, 'parseGameResult Wordle fail');

  // ——— parseGameResult: Connections ———
  const c = parseGameResult('Connections: Sports Edition\nPuzzle #42\nTime: 1:23');
  ok(c && c.game === 'connections' && c.puzzleId === '42' && c.solved === true && c.hasTimer && c.timeSeconds === 83, 'parseGameResult Connections solved');
  const cWithHours = parseGameResult('Connections: Sports Edition\nPuzzle #1\nTime: 1:00:00');
  ok(cWithHours && cWithHours.timeSeconds === 3600, 'parseGameResult Connections time with hours');
  const cFail = parseGameResult('Connections: Sports Edition\nThis puzzle was a tough one! Can you solve it?\nPuzzle #99');
  ok(cFail && cFail.game === 'connections' && cFail.puzzleId === '99' && cFail.solved === false, 'parseGameResult Connections fail with puzzle #');
  const cNoNum = parseGameResult('Connections: Sports Edition\nThis puzzle was a tough one! Can you solve it?\n🟣🟢\nPlay: https://www.theathletic.com/connections/share');
  ok(cNoNum && cNoNum.game === 'connections' && cNoNum.puzzleId === 'unknown' && cNoNum.solved === false, 'parseGameResult Connections fail without puzzle #');

  // ——— parseGameResult: Statpad ———
  const sb = parseGameResult('StatpadGame #10\nAverage Score: .339 BA\nPercentile: 92.5%');
  ok(sb && sb.game === 'statpadBaseball' && sb.puzzleId === '10' && sb.percentile === 92.5 && sb.avg === 0.339, 'parseGameResult Statpad Baseball');
  const sf = parseGameResult('StatpadGame #999\nTotal Score: 164\nGuesses: 8\nPercentile: 54.4%');
  ok(sf && sf.game === 'statpadFootball' && sf.puzzleId === '999' && sf.percentile === 54.4 && sf.totalScore === 164, 'parseGameResult Statpad Football (no SV/BA, fallback)');
  const sfSpace = parseGameResult('StatpadGame #1\nPercentile: 50.0 %\nTotal Score: 100');
  ok(sfSpace && sfSpace.game === 'statpadFootball' && sfSpace.percentile === 50, 'parseGameResult Statpad Percentile with space before %');
  const sfFallback = parseGameResult('StatpadGame #7\nPercentile: 60%');
  ok(sfFallback && sfFallback.game === 'statpadBaseball' && sfFallback.puzzleId === '7' && sfFallback.percentile === 60, 'parseGameResult Statpad fallback (no Total/Average → Baseball)');
  const sbSV = parseGameResult('StatpadGame #25\nTotal Score: 3 SV 🔥\nGuesses: 9\nPercentile: 1.7%\nhttps://www.statpadgame.com/');
  ok(sbSV && sbSV.game === 'statpadBaseball' && sbSV.puzzleId === '25' && sbSV.percentile === 1.7, 'parseGameResult Statpad Baseball (Total Score + SV = saves)');
  const sfNFL = parseGameResult('StatpadGame #999\nTotal Score: 164\nPercentile: 54%\nhttps://www.statpadgame.com/NFL');
  ok(sfNFL && sfNFL.game === 'statpadFootball' && sfNFL.puzzleId === '999' && sfNFL.totalScore === 164, 'parseGameResult Statpad NFL (URL has /NFL)');
  const sbEmoji = parseGameResult('\u26BE\uFE0F:gem: StatpadGame #25 :baseball:\uFE0F:gem:\nPercentile: 54%');
  ok(sbEmoji && sbEmoji.game === 'statpadBaseball' && sbEmoji.puzzleId === '25', 'parseGameResult Statpad Baseball (baseball emoji)');
  const sfEmoji = parseGameResult(':football::gem: StatpadGame #8 :football::gem:\nPercentile: 50%');
  ok(sfEmoji && sfEmoji.game === 'statpadFootball' && sfEmoji.puzzleId === '8', 'parseGameResult Statpad NFL (football emoji)');
  const statpadIds = getStatpadGameIdsToday();
  ok(statpadIds.baseball != null && statpadIds.football != null && Number(statpadIds.baseball) > 0 && Number(statpadIds.football) > 0, 'getStatpadGameIdsToday returns positive ids');

  // ——— parseGameResult: Immaculate ———
  const ib = parseGameResult('Immaculate Grid 42 5/9\nRarity: 0.001');
  ok(ib && ib.game === 'immaculateBaseball' && ib.gridId === '42' && ib.rarity === 0.001 && ib.solved === true && ib.guesses === 5, 'parseGameResult Immaculate Baseball');
  const ibFail = parseGameResult('Immaculate Grid 10 X/9\nRarity: 0.5');
  ok(ibFail && ibFail.game === 'immaculateBaseball' && ibFail.solved === false && ibFail.guesses === null, 'parseGameResult Immaculate fail');

  // ——— stripMentions ———
  same(stripMentions(null), '', 'stripMentions null');
  same(stripMentions(undefined), '', 'stripMentions undefined');
  same(stripMentions(123), '', 'stripMentions number');
  same(stripMentions('  <@U123> hello  '), 'hello', 'stripMentions with mention');
  same(stripMentions('<@U0AKYKJLGFJ> leaderboard statpad'), 'leaderboard statpad', 'stripMentions real mention');

  // ——— getTextFromBlocks ———
  same(getTextFromBlocks(null), '', 'getTextFromBlocks null');
  same(getTextFromBlocks(undefined), '', 'getTextFromBlocks undefined');
  same(getTextFromBlocks([]), '', 'getTextFromBlocks empty');
  const blocks1 = [{ text: { text: 'StatpadGame #25\nPercentile: 54%' } }];
  same(getTextFromBlocks(blocks1), 'StatpadGame #25\nPercentile: 54%', 'getTextFromBlocks one block');

  // ——— getLatestPuzzleId ———
  same(getLatestPuzzleId(null), null, 'getLatestPuzzleId null');
  same(getLatestPuzzleId({}), null, 'getLatestPuzzleId empty');
  same(getLatestPuzzleId({ '1': {}, '2': {}, '10': {} }), '10', 'getLatestPuzzleId numeric sort');
  same(getLatestPuzzleId({ unknown: {} }), null, 'getLatestPuzzleId only unknown returns null');
  same(getLatestPuzzleId({ unknown: {}, '42': {} }), '42', 'getLatestPuzzleId mixed unknown and numeric');

  // ——— assignRanks ———
  const tied = [ { id: 'a', v: 10 }, { id: 'b', v: 10 }, { id: 'c', v: 5 } ];
  const ranked = assignRanks(tied, (e) => e.v);
  ok(ranked.length === 3 && ranked[0].rank === 1 && ranked[1].rank === 1 && ranked[2].rank === 3, 'assignRanks ties get same rank');
  ok(assignRanks([], (e) => e).length === 0, 'assignRanks empty');

  // ——— emptyChannelData ———
  const emptyCh = emptyChannelData();
  ok(emptyCh.wordle && emptyCh.wordle.perPuzzle && emptyCh.wordle.perUser, 'emptyChannelData wordle');
  ok(emptyCh.connections && emptyCh.connections.perPuzzle && emptyCh.connections.perUser, 'emptyChannelData connections');
  ok(emptyCh.statpadBaseball && emptyCh.statpadBaseball.perPuzzle && emptyCh.statpadBaseball.perUser, 'emptyChannelData statpadBaseball');
  ok(emptyCh.statpadFootball && emptyCh.statpadFootball.perPuzzle && emptyCh.statpadFootball.perUser, 'emptyChannelData statpadFootball');
  ok(emptyCh.immaculateBaseball && emptyCh.immaculateBaseball.perGrid && emptyCh.immaculateBaseball.perUser, 'emptyChannelData immaculateBaseball');
  ok(emptyCh.immaculateBasketball && emptyCh.immaculateBasketball.perGrid && emptyCh.immaculateBasketball.perUser, 'emptyChannelData immaculateBasketball');
  ok(emptyCh.immaculateFootball && emptyCh.immaculateFootball.perGrid && emptyCh.immaculateFootball.perUser, 'emptyChannelData immaculateFootball');
  ok(emptyCh.immaculateFooty && emptyCh.immaculateFooty.perGrid && emptyCh.immaculateFooty.perUser, 'emptyChannelData immaculateFooty');

  // ——— buildWordleOverallLeaderboard ———
  ok(Array.isArray(buildWordleOverallLeaderboard(null)), 'buildWordle overall null');
  ok(Array.isArray(buildWordleOverallLeaderboard({})), 'buildWordle overall empty');
  const wOverall = buildWordleOverallLeaderboard({
    perPuzzle: {
      1: { submissions: { U1: { solved: true, attempts: 3 } } },
      2: { submissions: { U1: { solved: true, attempts: 4 } } },
    },
  });
  ok(wOverall.length === 1 && wOverall[0].startsWith('1. <@U1>'), 'buildWordle one entry with score');

  // ——— buildConnectionsDailyLeaderboard / Overall ———
  ok(Array.isArray(buildConnectionsDailyLeaderboard(null, '1')), 'buildConnections daily null');
  ok(Array.isArray(buildConnectionsOverallSolvedLeaderboard(null)), 'buildConnections overall null');
  const connData = { perPuzzle: { 1: { submissions: { U1: { solved: true, timeSeconds: 90 } } } }, perUser: { U1: { solvedCount: 1 } } };
  ok(buildConnectionsDailyLeaderboard(connData, '1').length === 1, 'buildConnections daily one entry');

  // ——— buildStatpadDailyLeaderboard / buildStatpadOverallCompletionsLeaderboard ———
  ok(Array.isArray(buildStatpadDailyLeaderboard(null, '1', 'baseball')), 'buildStatpadDaily null');
  const statpadPuzzle = { 1: { submissions: { U1: { percentile: 80, guesses: 5 }, U2: { percentile: 90, guesses: 6 } } } };
  const dailyLb = buildStatpadDailyLeaderboard(statpadPuzzle, '1', 'baseball');
  ok(dailyLb.length === 2, 'buildStatpadDaily two entries');
  ok(buildStatpadOverallCompletionsLeaderboard(statpadPuzzle, 'baseball').length === 2, 'buildStatpadOverallCompletions two entries with scores');
  
  // ——— calculateStatpadScore diminishing penalty test ———
  ok(calculateStatpadScore(90, 5) === 90, 'Statpad: 5 guesses = no penalty');
  ok(Math.abs(calculateStatpadScore(90, 6) - 88.5) < 0.1, 'Statpad: 6 guesses = 1.5 penalty');
  ok(Math.abs(calculateStatpadScore(90, 9) - 87.0) < 0.1, 'Statpad: 9 guesses = 3.0 penalty');

  // ——— buildImmaculateDailyLeaderboard / buildImmaculateOverallLeaderboard ———
  ok(Array.isArray(buildImmaculateDailyLeaderboard(null, '1')), 'buildImmaculate daily null');
  ok(Array.isArray(buildImmaculateOverallLeaderboard(null)), 'buildImmaculate overall null');
  ok(Array.isArray(buildImmaculateOverallLeaderboard({})), 'buildImmaculate overall empty');
  const immGame = {
    perGrid: {
      1: { submissions: { U1: { rarity: 1, guesses: 4, solved: true } } },
      2: { submissions: { U1: { rarity: 0.5, guesses: 3, solved: true } } },
    },
  };
  ok(buildImmaculateOverallLeaderboard(immGame).length === 1, 'buildImmaculate overall one entry');

  // ——— getChannelData (structure only; uses global data) ———
  ok(typeof getChannelData('__test_nonexistent__') === 'object', 'getChannelData returns object for any id');
  const ch = getChannelData('__test_nonexistent__');
  ok(ch && ch.wordle && ch.statpadFootball && ch.statpadFootball.perUser && ch.statpadFootball.perPuzzle, 'getChannelData has full structure including statpad perUser/perPuzzle');
  ok(getChannelData(null) === null && getChannelData('') === null, 'getChannelData null/empty returns null');

  // ——— assignRanks tie-break display (Wordle two-way tie) ———
  const twoWay = [ { id: 'a', v: 5 }, { id: 'b', v: 5 } ];
  const twoRanked = assignRanks(twoWay, (e) => e.v);
  ok(twoRanked[0].rank === 1 && twoRanked[1].rank === 1, 'assignRanks two-way tie both rank 1');

  // ——— buildStatpadDailyLeaderboard sorts by score (percentile - penalty) desc ———
  const statpadSubs = { U1: { percentile: 50, guesses: 5 }, U2: { percentile: 90, guesses: 5 }, U3: { percentile: 90, guesses: 7 } };
  const dailyLines = buildStatpadDailyLeaderboard({ 1: { submissions: statpadSubs } }, '1', 'football');
  ok(dailyLines.length === 3 && dailyLines[0].includes('90.0%') && dailyLines[2].includes('50.0%'), 'buildStatpadDailyLeaderboard sorted by score');

  console.log(`Tests: ${passed} passed, ${failed} failed`);
  if (failed > 0) throw new Error(`${failed} tests failed`);
}

if (process.env.RUN_TESTS === '1') {
  try {
    runTests();
    process.exit(0);
  } catch (err) {
    console.error(err?.message || err);
    process.exit(1);
  }
} else {
  (async () => {
    try {
      await app.start();
      console.log('Daily Games Slack bot is running.');
    } catch (err) {
      console.error('Failed to start app:', err?.message || err);
      process.exitCode = 1;
    }
  })();
}
