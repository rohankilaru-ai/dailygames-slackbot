# Daily Games Slack Bot

A Slack bot that posts **daily puzzle threads** (Wordle, Connections, Statpad, Immaculate Grid) and tracks scores with per-channel leaderboards.

## Quick start (CLI)

Five commands to go from clone to a channel with daily posts:

```bash
git clone https://github.com/rohankilaru-ai/dailygames-slackbot.git
cd dailygames-slackbot
npm install
npm run setup          # creates .env, prompts for Slack tokens, runs doctor
```

In Slack (once per channel):

```
/invite @YourBotName
```

Register the channel and start the bot:

```bash
npm run channel:add -- #daily-games
npm start
```

### CLI reference

| Command | What it does |
|---------|----------------|
| `npm run setup` | Create `.env`, validate Slack tokens |
| `npm run doctor` | Check tokens, Slack auth, registered channels |
| `npm run channels` | List registered daily-game channels |
| `npm run channel:add -- #name` | Register a channel (name or `C01234…` ID) |
| `npm run channel:remove -- C01234` | Unregister a channel |
| `npm run channels:browse` | List Slack channels the bot token can see |

You can also run `npx dailygames <command>` after `npm install` (the `dailygames` binary is included).

**Adding another channel later:** invite the bot in Slack, then `npm run channel:add -- #other-channel` and restart the bot.

**Railway / Docker:** mount a volume on `./data` so channel registration and leaderboards survive redeploys. See [RAILWAY.md](RAILWAY.md).

---

## What it does

- **Daily posts (12:00 AM PT)** — Automatically posts score and discussion threads for Wordle, Connections: Sports Edition, Statpad (Baseball / NFL / NBA), and Immaculate Grid games.
- **Result tracking** — Users reply in threads with share text and `@mention` the bot. The bot parses Wordle, Connections, Statpad, and Immaculate shares.
- **Leaderboards** — Per-channel Wordle, Connections, Statpad, and Immaculate leaderboards (daily + overall).
- **Commands**
  - `/dailygame` — Links to today’s puzzles
  - `@bot help` — Full command list
  - `@bot leaderboard wordle` — Wordle overall leaderboard
  - `@bot post today` — Manually post today’s threads (testing)

### Per-channel behavior

- **Leaderboards and logged results are stored per channel.** Each channel has its own data; nothing merges across channels.
- **Auto-register:** When the bot is invited to a channel (`member_joined_channel`), it registers for daily posts automatically.
- **CLI / `.env` register:** `npm run channel:add` writes the channel ID to `DAILY_GAMES_CHANNEL_ID` in `.env` and to `data/leaderboard.json`.
- **Railway tip:** Set `DAILY_GAMES_CHANNEL_ID` in Railway variables *or* run `channel:add` locally and push env — without persistence, the channel list resets on redeploy unless `./data` is on a volume.

---

## Manual Slack app setup

If you prefer not to use the CLI wizard, create the Slack app yourself:

### 1. Create a Slack app

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From scratch**.
2. Name it (e.g. "Daily Games") and pick your workspace.

### 2. Enable Socket Mode

1. **Settings** → **Socket Mode** → turn **On**.
2. Create an **App-Level Token** with scope `connections:write`.
3. Copy the token (`xapp-…`) → `SLACK_APP_TOKEN` in `.env`.

### 3. Bot token and signing secret

**OAuth & Permissions** — add these **Bot Token Scopes**:

- `app_mentions:read`
- `chat:write`
- `channels:history`
- `channels:read` *(needed for `channels browse` and resolving `#channel-name`)*
- `im:history`
- `users:read`
- `commands`

**Install to Workspace** → copy Bot User OAuth Token (`xoxb-…`) → `SLACK_BOT_TOKEN`.

**Basic Information** → copy **Signing Secret** → `SLACK_SIGNING_SECRET`.

### 4. Slash command

**Slash Commands** → create `/dailygame` with description “Get today's daily game”.

### 5. Event subscriptions

**Event Subscriptions** → enable → subscribe to bot events:

- `app_mention`
- `member_joined_channel`

Then:

```bash
cp .env.example .env   # or: npm run setup
npm install
npm run doctor
npm run channel:add -- #your-channel
npm start
```

---

## Environment variables

| Variable | Description |
|----------|-------------|
| `SLACK_BOT_TOKEN` | Bot User OAuth Token (`xoxb-…`) |
| `SLACK_SIGNING_SECRET` | Signing Secret from app settings |
| `SLACK_APP_TOKEN` | App-Level Token for Socket Mode (`xapp-…`) |
| `SLACK_BOT_DISPLAY_NAME` | Optional. Set by `doctor`; used in help text |
| `DAILY_GAMES_CHANNEL_ID` | Optional. One channel ID or comma-separated list. Updated by `channel:add` |

---

## Troubleshooting

- **No daily posts:** Run `npm run doctor` and `npm run channels`. Ensure the bot is invited: `/invite @YourBotName`.
- **Channel list empty after Railway redeploy:** Mount a volume on `./data` and/or set `DAILY_GAMES_CHANNEL_ID` in Railway variables.
- **Ephemeral replies:** Leaderboard/help in the main channel reply ephemerally (only the requester sees them). In threads, replies are public in-thread.

See also [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

---

## Deploy 24/7

- **Railway:** [RAILWAY.md](RAILWAY.md)
- **Other hosts:** [DEPLOY.md](DEPLOY.md)

## License

MIT
