#!/usr/bin/env node
'use strict';

require('dotenv').config();

const readline = require('readline');
const {
  copyEnvExampleIfMissing,
  writeEnvFile,
  readEnvFile,
  appendDailyGamesChannelId,
  ENV_PATH,
} = require('../src/lib/envFile');
const {
  ensureDataDirs,
  registerChannel,
  unregisterChannel,
  listRegisteredChannels,
  loadData,
  DATA_FILE,
} = require('../src/lib/dataStore');
const {
  authTest,
  fetchBotIdentity,
  resolveChannelArg,
  listChannels,
  REQUIRED_BOT_SCOPES,
} = require('../src/lib/slackApi');

const [,, command, subcommand, ...rest] = process.argv;

function printHelp() {
  console.log(`
Daily Games Slack Bot — setup CLI

Usage:
  dailygames setup                 Create .env, data dirs, validate Slack tokens
  dailygames doctor                Check tokens and Slack connectivity
  dailygames channels list         Show registered daily-game channels
  dailygames channels add <#name>  Register a channel (name or C01234… ID)
  dailygames channels remove <id>  Unregister a channel from daily posts
  dailygames channels browse       List Slack channels the bot token can see

Quick start:
  1. npm install
  2. npm run setup
  3. Invite the bot: /invite @YourBotName
  4. npm run channel:add -- #your-channel
  5. npm start

Docs: README.md
`);
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function cmdSetup() {
  const created = copyEnvExampleIfMissing();
  if (created) console.log(`Created ${ENV_PATH} from .env.example`);
  ensureDataDirs();
  console.log(`Data directory ready (${DATA_FILE})`);

  const env = readEnvFile();
  const prompts = [
    ['SLACK_BOT_TOKEN', 'Bot token (xoxb-…)', env.SLACK_BOT_TOKEN],
    ['SLACK_SIGNING_SECRET', 'Signing secret', env.SLACK_SIGNING_SECRET],
    ['SLACK_APP_TOKEN', 'App token for Socket Mode (xapp-…)', env.SLACK_APP_TOKEN],
  ];

  const updates = {};
  for (const [key, label, current] of prompts) {
    if (current && !current.includes('your-')) continue;
    const value = await ask(`${label}${current ? ` [${current}]` : ''}: `);
    if (value) updates[key] = value;
  }
  if (Object.keys(updates).length) writeEnvFile(updates);
  require('dotenv').config({ override: true });

  await cmdDoctor({ quiet: false });

  console.log('\nNext steps:');
  console.log('  1. In Slack: /invite @YourBot  (in each channel you want daily games)');
  console.log('  2. Register channel:  npm run channel:add -- #daily-games');
  console.log('  3. Start bot:           npm start');
  console.log('  4. Deploy (Railway):    see RAILWAY.md — mount a volume on ./data');
}

async function cmdDoctor({ quiet = false } = {}) {
  const log = quiet ? () => {} : console.log;
  const fail = (msg) => {
    console.error(`✗ ${msg}`);
    process.exitCode = 1;
  };
  const ok = (msg) => log(`✓ ${msg}`);

  const required = ['SLACK_BOT_TOKEN', 'SLACK_SIGNING_SECRET', 'SLACK_APP_TOKEN'];
  for (const key of required) {
    if (!process.env[key] || process.env[key].includes('your-')) {
      fail(`${key} is missing — run dailygames setup`);
      return;
    }
    ok(`${key} set`);
  }

  try {
    const identity = await fetchBotIdentity();
    ok(`Slack auth OK — team ${identity.team}, bot ${identity.displayName}`);
    writeEnvFile({ SLACK_BOT_DISPLAY_NAME: identity.displayName });
    log(`  Bot mention: ${identity.mention}`);
  } catch (err) {
    fail(`Slack auth failed: ${err.data?.error || err.message}`);
  }

  ok(`Recommended bot scopes: ${REQUIRED_BOT_SCOPES.join(', ')}`);
  ok(`Registered channels: ${listRegisteredChannels().length}`);
  ok(`Leaderboard file: ${DATA_FILE}`);
}

async function cmdChannelsList() {
  const ids = listRegisteredChannels();
  if (!ids.length) {
    console.log('No channels registered yet.');
    console.log('Run: dailygames channels add #your-channel');
    return;
  }
  const data = loadData();
  ids.forEach((id, i) => {
    const games = data.channels?.[id] ? Object.keys(data.channels[id]).length : 0;
    console.log(`${i + 1}. ${id}  (${games} game tracks initialized)`);
  });
}

async function cmdChannelsAdd(arg) {
  if (!arg) {
    console.error('Usage: dailygames channels add <#channel-name|C01234ABCD>');
    process.exitCode = 1;
    return;
  }
  const resolved = await resolveChannelArg(arg, process.env.SLACK_BOT_TOKEN);
  if (resolved.error) {
    console.error(resolved.error);
    process.exitCode = 1;
    return;
  }

  registerChannel(resolved.channelId);
  appendDailyGamesChannelId(resolved.channelId);

  console.log(`Registered #${resolved.name || resolved.channelId} (${resolved.channelId})`);
  console.log('Daily puzzle threads will post to this channel.');
  console.log('');
  console.log('If the bot is not in the channel yet, run in Slack:');
  console.log(`  /invite @${process.env.SLACK_BOT_DISPLAY_NAME || 'YourBot'}`);
  console.log('');
  console.log('Restart the bot (or redeploy) so it picks up the updated channel list.');
}

async function cmdChannelsRemove(arg) {
  if (!arg) {
    console.error('Usage: dailygames channels remove <channel-id>');
    process.exitCode = 1;
    return;
  }
  const channelId = arg.startsWith('C') ? arg : arg.replace(/^#/, '');
  unregisterChannel(channelId);
  console.log(`Removed ${channelId} from daily channel list.`);
  console.log('Update DAILY_GAMES_CHANNEL_ID in .env manually if needed.');
}

async function cmdChannelsBrowse() {
  const channels = await listChannels(process.env.SLACK_BOT_TOKEN);
  channels
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    .forEach((c) => {
      console.log(`${c.is_private ? '🔒' : '#'}${c.name}  ${c.id}`);
    });
}

async function main() {
  if (!command || command === 'help' || command === '-h' || command === '--help') {
    printHelp();
    return;
  }

  if (command === 'setup') return cmdSetup();
  if (command === 'doctor') return cmdDoctor();

  if (command === 'channels') {
    if (subcommand === 'list') return cmdChannelsList();
    if (subcommand === 'add') return cmdChannelsAdd(rest[0]);
    if (subcommand === 'remove') return cmdChannelsRemove(rest[0]);
    if (subcommand === 'browse') return cmdChannelsBrowse();
    console.error('Unknown channels subcommand. Try: list | add | remove | browse');
    process.exitCode = 1;
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(err?.data?.error || err.message || err);
  process.exit(1);
});
