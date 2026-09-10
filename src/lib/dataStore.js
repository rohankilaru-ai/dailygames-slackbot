const fs = require('fs');
const path = require('path');

const DATA_FILE =
  process.env.LEADERBOARD_FILE ||
  path.join(__dirname, '..', '..', 'data', 'leaderboard.json');

const BACKUP_DIR = path.join(path.dirname(DATA_FILE), 'backups');
const MAX_BACKUPS = 20;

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

function parseEnvChannelIds(raw) {
  if (raw == null || raw === '') return [];
  return String(raw)
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function getEnvChannelIds() {
  return parseEnvChannelIds(process.env.DAILY_GAMES_CHANNEL_ID);
}

function createBackup() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `leaderboard-${timestamp}.json`);
    fs.copyFileSync(DATA_FILE, backupFile);

    const backups = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('leaderboard-') && f.endsWith('.json'))
      .sort()
      .reverse();
    if (backups.length > MAX_BACKUPS) {
      backups.slice(MAX_BACKUPS).forEach((old) => {
        fs.unlinkSync(path.join(BACKUP_DIR, old));
      });
    }
  } catch (err) {
    console.error('createBackup failed:', err?.message || err);
  }
}

function loadData() {
  const envChannelIds = getEnvChannelIds();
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
      return mergeEnvChannels(parsed, envChannelIds);
    }
    const migrated = { channels: {}, dailyChannels: [] };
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
    const targetId = envChannelIds[0] || '__legacy__';
    migrated.channels[targetId] = legacy;
    envChannelIds.forEach((id) => {
      if (!migrated.dailyChannels.includes(id)) migrated.dailyChannels.push(id);
    });
    return migrated;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('loadData failed:', err?.message || err);
    }
    return mergeEnvChannels({ channels: {}, dailyChannels: [] }, envChannelIds);
  }
}

function mergeEnvChannels(payload, envChannelIds) {
  const data = payload;
  if (!data.channels) data.channels = {};
  if (!Array.isArray(data.dailyChannels)) data.dailyChannels = [];
  envChannelIds.forEach((channelId) => {
    if (!data.channels[channelId]) data.channels[channelId] = emptyChannelData();
    if (!data.dailyChannels.includes(channelId)) data.dailyChannels.push(channelId);
  });
  return data;
}

function saveData(payload, { backup = true } = {}) {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (backup) createBackup();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('saveData failed:', err?.message || err);
    return false;
  }
}

function ensureChannelData(data, channelId) {
  if (channelId == null || channelId === '') return null;
  if (!data.channels) data.channels = {};
  if (!data.channels[channelId]) {
    data.channels[channelId] = emptyChannelData();
  }
  return data.channels[channelId];
}

function registerChannel(channelId, { persist = true } = {}) {
  if (!channelId || channelId === '__legacy__') {
    return { ok: false, error: 'Invalid channel ID' };
  }
  const data = loadData();
  if (!data.dailyChannels.includes(channelId)) {
    data.dailyChannels.push(channelId);
  }
  ensureChannelData(data, channelId);
  if (persist) saveData(data);
  return { ok: true, data, channelId };
}

function unregisterChannel(channelId, { persist = true } = {}) {
  const data = loadData();
  data.dailyChannels = (data.dailyChannels || []).filter((id) => id !== channelId);
  if (persist) saveData(data);
  return { ok: true, data };
}

function listRegisteredChannels(data = loadData()) {
  const ids = new Set([...(data.dailyChannels || []), ...getEnvChannelIds()]);
  ids.delete('__legacy__');
  return [...ids];
}

function listBackups() {
  try {
    if (!fs.existsSync(BACKUP_DIR)) return [];
    return fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('leaderboard-') && f.endsWith('.json'))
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
    createBackup();
    fs.copyFileSync(backupPath, DATA_FILE);
    return { success: true };
  } catch (err) {
    console.error('restoreBackup failed:', err?.message || err);
    return { error: err?.message || 'RESTORE_FAILED' };
  }
}

function ensureDataDirs() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

module.exports = {
  DATA_FILE,
  BACKUP_DIR,
  MAX_BACKUPS,
  emptyChannelData,
  loadData,
  saveData,
  createBackup,
  ensureChannelData,
  registerChannel,
  unregisterChannel,
  listRegisteredChannels,
  getEnvChannelIds,
  parseEnvChannelIds,
  listBackups,
  restoreBackup,
  ensureDataDirs,
};
