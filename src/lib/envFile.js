const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const ENV_PATH = path.join(ROOT, '.env');
const EXAMPLE_PATH = path.join(ROOT, '.env.example');

function readEnvFile(filePath = ENV_PATH) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    out[key] = value;
  }
  return out;
}

function writeEnvFile(values, filePath = ENV_PATH) {
  const existing = fs.existsSync(filePath) ? readEnvFile(filePath) : {};
  const merged = { ...existing, ...values };
  const exampleLines = fs.existsSync(EXAMPLE_PATH)
    ? fs.readFileSync(EXAMPLE_PATH, 'utf8').split('\n')
    : [];

  const keysWritten = new Set();
  const lines = [];

  for (const line of exampleLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
      lines.push(line);
      continue;
    }
    const key = trimmed.split('=')[0].trim();
    if (Object.prototype.hasOwnProperty.call(merged, key)) {
      lines.push(`${key}=${merged[key]}`);
      keysWritten.add(key);
    } else {
      lines.push(line);
    }
  }

  Object.keys(merged).forEach((key) => {
    if (!keysWritten.has(key)) lines.push(`${key}=${merged[key]}`);
  });

  fs.writeFileSync(filePath, `${lines.join('\n').trim()}\n`, 'utf8');
}

function setDailyGamesChannelIds(channelIds) {
  const unique = [...new Set(channelIds.filter(Boolean))];
  writeEnvFile({ DAILY_GAMES_CHANNEL_ID: unique.join(',') });
  return unique;
}

function appendDailyGamesChannelId(channelId) {
  const current = readEnvFile();
  const ids = (current.DAILY_GAMES_CHANNEL_ID || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ids.includes(channelId)) ids.push(channelId);
  return setDailyGamesChannelIds(ids);
}

function copyEnvExampleIfMissing() {
  if (fs.existsSync(ENV_PATH)) return false;
  if (!fs.existsSync(EXAMPLE_PATH)) {
    throw new Error('Missing .env.example');
  }
  fs.copyFileSync(EXAMPLE_PATH, ENV_PATH);
  return true;
}

module.exports = {
  ROOT,
  ENV_PATH,
  EXAMPLE_PATH,
  readEnvFile,
  writeEnvFile,
  setDailyGamesChannelIds,
  appendDailyGamesChannelId,
  copyEnvExampleIfMissing,
};
