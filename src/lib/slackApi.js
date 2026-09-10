const { WebClient } = require('@slack/web-api');

const REQUIRED_BOT_SCOPES = [
  'app_mentions:read',
  'chat:write',
  'channels:history',
  'im:history',
  'users:read',
  'commands',
  'channels:read',
];

function getWebClient(token = process.env.SLACK_BOT_TOKEN) {
  if (!token) throw new Error('SLACK_BOT_TOKEN is not set');
  return new WebClient(token);
}

async function authTest(token) {
  const client = getWebClient(token);
  return client.auth.test();
}

async function fetchBotIdentity(token) {
  const client = getWebClient(token);
  const auth = await client.auth.test();
  let displayName = auth.user || 'Daily Games';
  try {
    const info = await client.users.info({ user: auth.user_id });
    displayName =
      info.user?.profile?.display_name ||
      info.user?.name ||
      info.user?.real_name ||
      displayName;
  } catch (_) {
    /* keep auth.user */
  }
  return {
    userId: auth.user_id,
    team: auth.team,
    teamId: auth.team_id,
    displayName,
    mention: `<@${auth.user_id}>`,
  };
}

async function listChannels(token, { types = 'public_channel,private_channel' } = {}) {
  const client = getWebClient(token);
  const channels = [];
  let cursor;
  do {
    const res = await client.conversations.list({
      types,
      limit: 200,
      cursor,
      exclude_archived: true,
    });
    channels.push(...(res.channels || []));
    cursor = res.response_metadata?.next_cursor;
  } while (cursor);
  return channels;
}

async function findChannelByName(name, token) {
  const needle = String(name).replace(/^#/, '').toLowerCase();
  const channels = await listChannels(token);
  const exact = channels.find((c) => (c.name || '').toLowerCase() === needle);
  if (exact) return exact;
  return channels.find((c) => (c.name || '').toLowerCase().includes(needle)) || null;
}

async function resolveChannelArg(arg, token) {
  const raw = String(arg || '').trim();
  if (!raw) return { error: 'Channel name or ID required' };
  if (/^C[A-Z0-9]+$/i.test(raw)) {
    return { channelId: raw.toUpperCase().startsWith('C') ? raw : raw, name: raw };
  }
  const channel = await findChannelByName(raw, token);
  if (!channel) return { error: `No channel found matching "${raw}"` };
  return { channelId: channel.id, name: channel.name, isPrivate: channel.is_private };
}

module.exports = {
  REQUIRED_BOT_SCOPES,
  getWebClient,
  authTest,
  fetchBotIdentity,
  listChannels,
  findChannelByName,
  resolveChannelArg,
};
